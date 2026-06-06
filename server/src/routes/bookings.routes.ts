import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { ApiError } from '../lib/apiError.js';
import { makeReference } from '../lib/ids.js';
import { createOrder } from '../services/payment.service.js';
import { coinsToRupees, coinsEarned } from '../services/loyalty.service.js';
import { events as socket } from '../sockets/index.js';

const router = Router();

// ---- Promo validation ------------------------------------------------------
async function resolvePromo(code: string | undefined, subtotal: number) {
  if (!code) return { discount: 0, promoCode: undefined as string | undefined };
  const promo = await prisma.promoCode.findUnique({ where: { code: code.toUpperCase() } });
  if (!promo || !promo.active) throw ApiError.badRequest('Invalid promo code');
  if (promo.expiresAt && promo.expiresAt < new Date()) throw ApiError.badRequest('Promo code expired');
  if (promo.maxUses && promo.uses >= promo.maxUses) throw ApiError.badRequest('Promo code fully redeemed');
  if (subtotal < promo.minOrder) throw ApiError.badRequest(`Minimum order ₹${promo.minOrder} for this code`);

  let discount = 0;
  if (promo.percentOff) discount += Math.floor((subtotal * promo.percentOff) / 100);
  if (promo.amountOff) discount += promo.amountOff;
  discount = Math.min(discount, subtotal);
  return { discount, promoCode: promo.code };
}

router.post(
  '/event/validate-promo',
  validate(z.object({ code: z.string(), subtotal: z.number().int().nonnegative() })),
  asyncHandler(async (req, res) => {
    const { code, subtotal } = req.body as { code: string; subtotal: number };
    const { discount, promoCode } = await resolvePromo(code, subtotal);
    res.json({ valid: true, discount, promoCode });
  })
);

// ---- Create an event booking (Step 1-3 of the flow) ------------------------
const createBookingSchema = z.object({
  eventId: z.string(),
  items: z
    .array(z.object({ tierId: z.string(), quantity: z.number().int().min(1).max(20) }))
    .min(1),
  guestName: z.string().min(1),
  guestPhone: z.string().min(8),
  guestEmail: z.string().email().optional(),
  specialRequest: z.string().optional(),
  guestList: z.array(z.string()).optional(),
  promoCode: z.string().optional(),
  redeemCoins: z.number().int().nonnegative().optional(),
  tableId: z.string().optional(),
});

router.post(
  '/event',
  optionalAuth,
  validate(createBookingSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createBookingSchema>;
    const userId = req.user?.sub;

    const booking = await prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({ where: { id: body.eventId } });
      if (!event || event.status !== 'PUBLISHED') throw ApiError.badRequest('Event not available');

      // Lock + validate each tier's availability, build line items.
      let subtotal = 0;
      const ticketRows: { tierId: string; tierName: string; inclusions: string[]; guestName: string }[] = [];

      for (const line of body.items) {
        const tier = await tx.ticketTier.findUnique({ where: { id: line.tierId } });
        if (!tier || tier.eventId !== event.id) throw ApiError.badRequest('Invalid ticket tier');
        if (tier.sold + line.quantity > tier.quantity) {
          throw ApiError.conflict(`${tier.name}: only ${tier.quantity - tier.sold} left`);
        }
        subtotal += tier.price * line.quantity;
        // hold the seats
        await tx.ticketTier.update({
          where: { id: tier.id },
          data: { sold: { increment: line.quantity } },
        });
        for (let i = 0; i < line.quantity; i++) {
          ticketRows.push({
            tierId: tier.id,
            tierName: tier.name,
            inclusions: tier.inclusions,
            guestName: body.guestList?.[ticketRows.length] || body.guestName,
          });
        }
      }

      // Promo
      const { discount: promoDiscount, promoCode } = await resolvePromo(body.promoCode, subtotal);

      // Coins redemption (logged-in only)
      let coinsRedeemed = 0;
      let coinDiscount = 0;
      if (userId && body.redeemCoins) {
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
        coinsRedeemed = Math.min(body.redeemCoins, user.coins);
        coinDiscount = Math.min(coinsToRupees(coinsRedeemed), subtotal - promoDiscount);
        // recompute coins actually needed for the capped discount
      }

      const total = Math.max(0, subtotal - promoDiscount - coinDiscount);

      const created = await tx.eventBooking.create({
        data: {
          reference: makeReference('FB'),
          eventId: event.id,
          userId,
          guestName: body.guestName,
          guestPhone: body.guestPhone,
          guestEmail: body.guestEmail,
          specialRequest: body.specialRequest,
          guestList: body.guestList ?? [],
          status: 'PENDING',
          subtotal,
          discount: promoDiscount + coinDiscount,
          coinsRedeemed,
          promoCode,
          total,
          tableId: body.tableId,
        },
      });

      // Stash the planned tickets in notes via a Payment record later; for now
      // store ticket rows on the booking's guestList is insufficient, so we
      // create placeholder tickets in PENDING booking? We create tickets only
      // on confirmation. Persist the plan in a Setting-less way: re-derive at
      // confirm from booking lines. Simplest: store as JSON on payment notes.
      return { created, total, ticketRows, eventId: event.id, eventName: event.name };
    });

    // Live seat update
    const tiers = await prisma.ticketTier.findMany({
      where: { eventId: booking.eventId },
      select: { id: true, quantity: true, sold: true },
    });
    socket.ticketsUpdate(
      booking.eventId,
      tiers.map((t) => ({ id: t.id, remaining: t.quantity - t.sold, soldOut: t.sold >= t.quantity }))
    );

    // Create payment order (Razorpay or mock). Free bookings skip payment.
    let payment = null;
    if (booking.total > 0) {
      const order = await createOrder(booking.total, booking.created.reference);
      const pay = await prisma.payment.create({
        data: {
          provider: order.mock ? 'MOCK' : 'RAZORPAY',
          purpose: 'EVENT_TICKET',
          status: 'CREATED',
          amount: booking.total,
          providerOrderId: order.id,
          userId,
          eventBookingId: booking.created.id,
          notes: { ticketRows: booking.ticketRows },
        },
      });
      payment = { paymentId: pay.id, order };
    } else {
      // free — store plan for confirmation
      await prisma.payment.create({
        data: {
          provider: 'MOCK',
          purpose: 'EVENT_TICKET',
          status: 'PAID',
          amount: 0,
          userId,
          eventBookingId: booking.created.id,
          notes: { ticketRows: booking.ticketRows, free: true },
        },
      });
    }

    res.status(201).json({
      booking: {
        id: booking.created.id,
        reference: booking.created.reference,
        total: booking.total,
        status: booking.created.status,
      },
      payment,
      requiresPayment: booking.total > 0,
    });
  })
);

// GET /api/bookings/event/:id
router.get(
  '/event/:id',
  asyncHandler(async (req, res) => {
    const booking = await prisma.eventBooking.findUnique({
      where: { id: req.params.id },
      include: {
        event: { select: { name: true, startsAt: true, flyerUrl: true } },
        tickets: { include: { tier: { select: { name: true } } } },
      },
    });
    if (!booking) throw ApiError.notFound('Booking not found');
    res.json(booking);
  })
);

// GET /api/bookings/my  — authed customer's bookings
router.get(
  '/my',
  requireAuth,
  asyncHandler(async (req, res) => {
    const bookings = await prisma.eventBooking.findMany({
      where: { userId: req.user!.sub },
      include: { event: { select: { name: true, startsAt: true, flyerUrl: true } }, tickets: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(bookings);
  })
);

// POST /api/bookings/event/:id/cancel
router.post(
  '/event/:id/cancel',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.eventBooking.findUnique({
        where: { id: req.params.id },
        include: { tickets: true },
      });
      if (!booking) throw ApiError.notFound('Booking not found');
      if (booking.userId !== req.user!.sub && !['ADMIN', 'MANAGER'].includes(req.user!.role)) {
        throw ApiError.forbidden();
      }
      if (booking.status === 'CANCELLED') return booking;

      // release seats
      const counts = new Map<string, number>();
      for (const tkt of booking.tickets) counts.set(tkt.tierId, (counts.get(tkt.tierId) ?? 0) + 1);
      for (const [tierId, n] of counts) {
        await tx.ticketTier.update({ where: { id: tierId }, data: { sold: { decrement: n } } });
      }
      await tx.ticket.updateMany({ where: { bookingId: booking.id }, data: { status: 'CANCELLED' } });
      return tx.eventBooking.update({ where: { id: booking.id }, data: { status: 'CANCELLED' } });
    });
    res.json({ success: true, booking: result });
  })
);

export default router;
