import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { ApiError } from '../lib/apiError.js';
import { makeReference } from '../lib/ids.js';
import { createOrder } from '../services/payment.service.js';
import { notifyReservation } from '../services/notification.service.js';

const router = Router();

const TIME_SLOTS = ['19:00', '20:00', '21:00', '22:00', '23:00'];

async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await prisma.setting.findUnique({ where: { key } });
  return (s?.value as T) ?? fallback;
}

function isWeekend(date: Date) {
  const d = date.getDay();
  return d === 5 || d === 6 || d === 0; // Fri/Sat/Sun
}

// GET /api/reservations/availability?date=YYYY-MM-DD&timeSlot=21:00&partySize=4
router.get(
  '/availability',
  asyncHandler(async (req, res) => {
    const { date, timeSlot, partySize } = req.query as Record<string, string>;
    if (!date) throw ApiError.badRequest('date is required');
    const day = new Date(date);
    const start = new Date(day.setHours(0, 0, 0, 0));
    const end = new Date(day.setHours(23, 59, 59, 999));

    const tables = await prisma.table.findMany();
    const reservations = await prisma.reservation.findMany({
      where: {
        date: { gte: start, lte: end },
        ...(timeSlot ? { timeSlot } : {}),
        status: { in: ['PENDING', 'CONFIRMED'] },
      },
    });

    const reservedTableIds = new Set(reservations.map((r) => r.tableId).filter(Boolean));
    const size = Number(partySize ?? 1);

    const byType = (['REGULAR', 'BAR_SEATING', 'TERRACE', 'VIP'] as const).map((type) => {
      const matching = tables.filter(
        (t) => t.type === type && t.capacity >= size && !reservedTableIds.has(t.id)
      );
      return { type, available: matching.length, tables: matching.map((t) => ({ id: t.id, number: t.number, capacity: t.capacity, zone: t.zone })) };
    });

    res.json({ timeSlots: TIME_SLOTS, types: byType, weekend: isWeekend(new Date(date)) });
  })
);

const createSchema = z.object({
  guestName: z.string().min(1),
  guestPhone: z.string().min(8),
  guestEmail: z.string().email().optional(),
  date: z.string(),
  timeSlot: z.string(),
  partySize: z.number().int().min(1).max(30),
  occasion: z.enum(['BIRTHDAY', 'ANNIVERSARY', 'CORPORATE', 'DATE_NIGHT', 'BACHELOR', 'CASUAL']).optional(),
  tableType: z.enum(['REGULAR', 'BAR_SEATING', 'TERRACE', 'VIP']).optional(),
  tableId: z.string().optional(),
  specialRequest: z.string().optional(),
  addOns: z.array(z.string()).optional(),
});

router.post(
  '/',
  optionalAuth,
  validate(createSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createSchema>;
    const date = new Date(body.date);
    const depositConfig = await getSetting<number>('weekendDeposit', 500);
    const depositAmount = isWeekend(date) ? depositConfig : 0;

    const reservation = await prisma.reservation.create({
      data: {
        reference: makeReference('RSV'),
        userId: req.user?.sub,
        guestName: body.guestName,
        guestPhone: body.guestPhone,
        guestEmail: body.guestEmail,
        date,
        timeSlot: body.timeSlot,
        partySize: body.partySize,
        occasion: body.occasion ?? 'CASUAL',
        tableType: body.tableType ?? 'REGULAR',
        tableId: body.tableId,
        specialRequest: body.specialRequest,
        addOns: body.addOns ?? [],
        depositAmount,
        status: depositAmount > 0 ? 'PENDING' : 'CONFIRMED',
      },
    });

    // Weekend → require deposit payment.
    if (depositAmount > 0) {
      const order = await createOrder(depositAmount, reservation.reference);
      const payment = await prisma.payment.create({
        data: {
          provider: order.mock ? 'MOCK' : 'RAZORPAY',
          purpose: 'RESERVATION_DEPOSIT',
          status: 'CREATED',
          amount: depositAmount,
          providerOrderId: order.id,
          userId: req.user?.sub,
          reservationId: reservation.id,
        },
      });
      return res.status(201).json({
        reservation: { id: reservation.id, reference: reservation.reference, status: reservation.status },
        requiresPayment: true,
        payment: { paymentId: payment.id, order },
      });
    }

    // No deposit → confirm + notify immediately.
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
    res.status(201).json({
      reservation: { id: reservation.id, reference: reservation.reference, status: reservation.status },
      requiresPayment: false,
    });
  })
);

router.get(
  '/my',
  requireAuth,
  asyncHandler(async (req, res) => {
    const reservations = await prisma.reservation.findMany({
      where: { userId: req.user!.sub },
      include: { table: true },
      orderBy: { date: 'desc' },
    });
    res.json(reservations);
  })
);

router.get(
  '/:reference',
  asyncHandler(async (req, res) => {
    const reservation = await prisma.reservation.findUnique({
      where: { reference: req.params.reference },
      include: { table: true },
    });
    if (!reservation) throw ApiError.notFound('Reservation not found');
    res.json(reservation);
  })
);

export default router;
