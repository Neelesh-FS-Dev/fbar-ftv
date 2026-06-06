import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { optionalAuth, requireAdmin } from '../middleware/auth.js';
import { ApiError } from '../lib/apiError.js';
import { createOrder, verifySignature, verifyWebhook, refund } from '../services/payment.service.js';
import { makeTicketCode } from '../lib/ids.js';
import { applyCoins, coinsEarned } from '../services/loyalty.service.js';
import { ticketPdf } from '../services/ticket.service.js';
import { notifyEventBooking, notifyReservation } from '../services/notification.service.js';

const router = Router();

// Generic create-order (used by reservation deposits & ad-hoc flows)
router.post(
  '/create',
  optionalAuth,
  validate(z.object({ amount: z.number().int().positive(), purpose: z.string().optional() })),
  asyncHandler(async (req, res) => {
    const { amount } = req.body as { amount: number };
    const order = await createOrder(amount);
    res.json(order);
  })
);

/**
 * Confirm an event booking after successful payment:
 *  - mark payment PAID, booking CONFIRMED
 *  - generate one Ticket per seat (with signed QR codes)
 *  - redeem + earn loyalty coins (logged-in users)
 *  - fire confirmation email (PDF) + WhatsApp
 */
async function confirmEventBooking(paymentId: string) {
  const data = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: { eventBooking: { include: { event: true } } },
    });
    if (!payment || !payment.eventBooking) throw ApiError.notFound('Payment/booking not found');
    const booking = payment.eventBooking;
    if (booking.status === 'CONFIRMED') return { booking, tickets: [], skip: true };

    const plan = (payment.notes as { ticketRows?: { tierId: string; tierName: string; inclusions: string[]; guestName: string }[] })?.ticketRows ?? [];

    // Create tickets
    const tickets = [];
    for (const row of plan) {
      const code = makeTicketCode();
      const t = await tx.ticket.create({
        data: {
          code,
          bookingId: booking.id,
          eventId: booking.eventId,
          tierId: row.tierId,
          userId: booking.userId,
          guestName: row.guestName,
          inclusions: row.inclusions,
        },
      });
      tickets.push(t);
    }

    // Loyalty: redeem then earn
    let coinsEarnedTotal = 0;
    if (booking.userId) {
      if (booking.coinsRedeemed > 0) {
        await applyCoins(tx, booking.userId, -booking.coinsRedeemed, 'REDEEM', `Booking ${booking.reference}`);
      }
      const user = await tx.user.findUniqueOrThrow({ where: { id: booking.userId } });
      coinsEarnedTotal = coinsEarned(booking.total, user.tier);
      if (coinsEarnedTotal > 0) {
        await applyCoins(tx, booking.userId, coinsEarnedTotal, 'EARN_EVENT', `Booking ${booking.reference}`);
      }
    }

    await tx.payment.update({ where: { id: payment.id }, data: { status: 'PAID' } });
    const updated = await tx.eventBooking.update({
      where: { id: booking.id },
      data: { status: 'CONFIRMED', coinsEarned: coinsEarnedTotal },
      include: { event: true },
    });
    if (booking.promoCode) {
      await tx.promoCode.updateMany({ where: { code: booking.promoCode }, data: { uses: { increment: 1 } } });
    }
    return { booking: updated, tickets, skip: false };
  });

  if (data.skip) return data.booking;

  // Side effects outside the transaction (PDF + notifications).
  try {
    const first = data.tickets[0];
    let pdf: Buffer | undefined;
    if (first) {
      pdf = await ticketPdf({
        id: first.id,
        code: first.code,
        eventId: data.booking.eventId,
        eventName: data.booking.event.name,
        eventDate: data.booking.event.startsAt,
        venue: 'F Bar by FTV, Koregaon Park',
        guestName: data.booking.guestName,
        tierName: first.inclusions.length ? 'Entry' : 'Entry',
        inclusions: first.inclusions,
        reference: data.booking.reference,
      });
    }
    await notifyEventBooking({
      to: { email: data.booking.guestEmail, phone: data.booking.guestPhone },
      guestName: data.booking.guestName,
      eventName: data.booking.event.name,
      eventDate: data.booking.event.startsAt,
      reference: data.booking.reference,
      ticketCount: data.tickets.length,
      pdf,
    });
  } catch (e) {
    console.warn('Notification failed (non-fatal):', (e as Error).message);
  }
  return data.booking;
}

async function confirmReservation(paymentId: string) {
  const reservation = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: { reservation: true },
    });
    if (!payment || !payment.reservation) throw ApiError.notFound('Reservation not found');
    await tx.payment.update({ where: { id: payment.id }, data: { status: 'PAID' } });
    return tx.reservation.update({
      where: { id: payment.reservation.id },
      data: { status: 'CONFIRMED' },
    });
  });
  try {
    await notifyReservation({
      to: { email: reservation.guestEmail, phone: reservation.guestPhone },
      guestName: reservation.guestName,
      date: reservation.date,
      timeSlot: reservation.timeSlot,
      partySize: reservation.partySize,
      reference: reservation.reference,
    });
  } catch (e) {
    console.warn('Reservation notify failed:', (e as Error).message);
  }
  return reservation;
}

// POST /api/payments/verify
router.post(
  '/verify',
  validate(
    z.object({
      paymentId: z.string(),
      razorpayOrderId: z.string().optional(),
      razorpayPaymentId: z.string().optional(),
      razorpaySignature: z.string().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { paymentId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body as {
      paymentId: string;
      razorpayOrderId?: string;
      razorpayPaymentId?: string;
      razorpaySignature?: string;
    };

    const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw ApiError.notFound('Payment not found');

    // Non-free payments must verify their signature.
    if (payment.amount > 0) {
      const ok = verifySignature(
        razorpayOrderId ?? payment.providerOrderId ?? '',
        razorpayPaymentId ?? '',
        razorpaySignature ?? ''
      );
      if (!ok) {
        await prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
        throw ApiError.badRequest('Payment signature verification failed');
      }
      await prisma.payment.update({
        where: { id: payment.id },
        data: { providerPaymentId: razorpayPaymentId, providerSignature: razorpaySignature },
      });
    }

    if (payment.purpose === 'EVENT_TICKET') {
      const booking = await confirmEventBooking(payment.id);
      return res.json({ success: true, type: 'event', bookingId: booking.id, reference: booking.reference });
    }
    if (payment.purpose === 'RESERVATION_DEPOSIT') {
      const reservation = await confirmReservation(payment.id);
      return res.json({ success: true, type: 'reservation', reference: reservation.reference });
    }
    res.json({ success: true });
  })
);

// POST /api/payments/refund  (admin)
router.post(
  '/refund',
  requireAdmin,
  validate(z.object({ paymentId: z.string(), amount: z.number().int().positive().optional() })),
  asyncHandler(async (req, res) => {
    const { paymentId, amount } = req.body as { paymentId: string; amount?: number };
    const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw ApiError.notFound('Payment not found');
    const result = await refund(payment.providerPaymentId ?? 'pay_mock', amount);
    await prisma.payment.update({
      where: { id: payment.id },
      data: { status: 'REFUNDED', refundId: (result as { id: string }).id },
    });
    res.json({ success: true, refund: result });
  })
);

// Razorpay webhook (raw body parsed in app.ts for this path)
router.post(
  '/webhook',
  asyncHandler(async (req, res) => {
    const signature = req.headers['x-razorpay-signature'] as string;
    const raw = (req as unknown as { rawBody?: string }).rawBody ?? JSON.stringify(req.body);
    if (!verifyWebhook(raw, signature)) return res.status(400).json({ error: 'Invalid signature' });
    // Best-effort confirmation on payment.captured
    const event = req.body as { event?: string; payload?: { payment?: { entity?: { order_id?: string } } } };
    if (event.event === 'payment.captured') {
      const orderId = event.payload?.payment?.entity?.order_id;
      if (orderId) {
        const payment = await prisma.payment.findFirst({ where: { providerOrderId: orderId } });
        if (payment && payment.status !== 'PAID') {
          if (payment.purpose === 'EVENT_TICKET') await confirmEventBooking(payment.id);
          if (payment.purpose === 'RESERVATION_DEPOSIT') await confirmReservation(payment.id);
        }
      }
    }
    res.json({ received: true });
  })
);

export { confirmEventBooking };
export default router;
