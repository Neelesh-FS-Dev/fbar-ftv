import { Router } from 'express';
import { z } from 'zod';
import { Parser as Json2csvParser } from 'json2csv';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAdmin } from '../middleware/auth.js';
import { ApiError } from '../lib/apiError.js';
import { slugify } from '../lib/ids.js';
import { upload, uploadBuffer } from '../config/cloudinary.js';
import { sendWhatsApp, sendEmail, notifyEventReminder } from '../services/notification.service.js';
import { applyCoins } from '../services/loyalty.service.js';

const router = Router();
router.use(requireAdmin);

// =================== DASHBOARD ===================
router.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);

    const [revenueAgg, activeTables, scanned, orders, requests] = await Promise.all([
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: { status: 'PAID', createdAt: { gte: start } },
      }),
      prisma.table.count({ where: { status: 'OCCUPIED' } }),
      prisma.ticket.count({ where: { status: 'USED', checkedInAt: { gte: start } } }),
      prisma.order.count({ where: { createdAt: { gte: start } } }),
      prisma.tableRequest.findMany({
        where: { status: { in: ['NEW', 'IN_PROGRESS'] } },
        include: { table: { select: { number: true } } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    res.json({
      revenueToday: revenueAgg._sum.amount ?? 0,
      activeTables,
      ticketsScanned: scanned,
      ordersToday: orders,
      liveRequests: requests,
    });
  })
);

// =================== EVENTS CRUD ===================
const tierInput = z.object({
  id: z.string().optional(),
  name: z.string(),
  type: z.enum(['GENERAL', 'COUPLE', 'STAG', 'VIP_TABLE', 'LADIES_FREE', 'EARLY_BIRD']).optional(),
  price: z.number().int().nonnegative(),
  quantity: z.number().int().nonnegative(),
  inclusions: z.array(z.string()).optional(),
  minSpend: z.number().int().optional(),
  drinksCount: z.number().int().optional(),
  isEarlyBird: z.boolean().optional(),
  earlyBirdEndsAt: z.string().optional(),
  tableZone: z.enum(['MAIN_FLOOR', 'TERRACE', 'BAR_SIDE', 'STAGE_VIEW']).optional(),
  sortOrder: z.number().int().optional(),
});

const eventInput = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  category: z.enum(['DJ_NIGHT', 'LADIES_NIGHT', 'THEME_PARTY', 'LIVE_MUSIC', 'SPECIAL']).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'CANCELLED', 'COMPLETED']).optional(),
  flyerUrl: z.string().optional(),
  videoUrl: z.string().optional(),
  galleryUrls: z.array(z.string()).optional(),
  startsAt: z.string(),
  doorsOpenAt: z.string().optional(),
  endsAt: z.string().optional(),
  performerName: z.string().optional(),
  performerBio: z.string().optional(),
  performerPhoto: z.string().optional(),
  performerSocial: z.record(z.string()).optional(),
  dressCode: z.string().optional(),
  dressCodeStrict: z.boolean().optional(),
  ageRestriction: z.number().int().optional(),
  ladiesFreeBefore: z.string().optional(),
  featured: z.boolean().optional(),
  tiers: z.array(tierInput).optional(),
});

function eventData(body: z.infer<typeof eventInput>) {
  return {
    name: body.name,
    description: body.description,
    category: body.category,
    status: body.status,
    flyerUrl: body.flyerUrl,
    videoUrl: body.videoUrl,
    galleryUrls: body.galleryUrls,
    startsAt: new Date(body.startsAt),
    doorsOpenAt: body.doorsOpenAt ? new Date(body.doorsOpenAt) : undefined,
    endsAt: body.endsAt ? new Date(body.endsAt) : undefined,
    performerName: body.performerName,
    performerBio: body.performerBio,
    performerPhoto: body.performerPhoto,
    performerSocial: body.performerSocial,
    dressCode: body.dressCode,
    dressCodeStrict: body.dressCodeStrict,
    ageRestriction: body.ageRestriction,
    ladiesFreeBefore: body.ladiesFreeBefore ? new Date(body.ladiesFreeBefore) : undefined,
    featured: body.featured,
  };
}

router.get(
  '/events',
  asyncHandler(async (_req, res) => {
    const events = await prisma.event.findMany({
      include: { tiers: true, _count: { select: { tickets: true, bookings: true } } },
      orderBy: { startsAt: 'desc' },
    });
    res.json(events);
  })
);

router.post(
  '/events',
  validate(eventInput),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof eventInput>;
    const event = await prisma.event.create({
      data: {
        ...eventData(body),
        slug: `${slugify(body.name)}-${Date.now().toString(36)}`,
        tiers: body.tiers
          ? {
              create: body.tiers.map((t) => ({
                name: t.name,
                type: t.type ?? 'GENERAL',
                price: t.price,
                quantity: t.quantity,
                inclusions: t.inclusions ?? [],
                minSpend: t.minSpend,
                drinksCount: t.drinksCount ?? 0,
                isEarlyBird: t.isEarlyBird ?? false,
                earlyBirdEndsAt: t.earlyBirdEndsAt ? new Date(t.earlyBirdEndsAt) : undefined,
                tableZone: t.tableZone,
                sortOrder: t.sortOrder ?? 0,
              })),
            }
          : undefined,
      },
      include: { tiers: true },
    });
    res.status(201).json(event);
  })
);

router.put(
  '/events/:id',
  validate(eventInput.partial()),
  asyncHandler(async (req, res) => {
    const body = req.body as Partial<z.infer<typeof eventInput>>;
    // Update scalar fields; tiers handled separately to avoid wiping sold counts.
    const { tiers, ...rest } = body;
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(eventData(rest as z.infer<typeof eventInput>))) {
      if (v !== undefined) data[k] = v;
    }
    const event = await prisma.event.update({ where: { id: req.params.id }, data });

    if (tiers) {
      for (const t of tiers) {
        if (t.id) {
          await prisma.ticketTier.update({
            where: { id: t.id },
            data: { name: t.name, price: t.price, quantity: t.quantity, inclusions: t.inclusions ?? [] },
          });
        } else {
          await prisma.ticketTier.create({
            data: {
              eventId: event.id,
              name: t.name,
              type: t.type ?? 'GENERAL',
              price: t.price,
              quantity: t.quantity,
              inclusions: t.inclusions ?? [],
            },
          });
        }
      }
    }
    const fresh = await prisma.event.findUnique({ where: { id: event.id }, include: { tiers: true } });
    res.json(fresh);
  })
);

router.post(
  '/events/:id/flyer',
  upload.single('flyer'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw ApiError.badRequest('No file');
    const url = await uploadBuffer(req.file.buffer, 'fbar/events');
    const event = await prisma.event.update({ where: { id: req.params.id }, data: { flyerUrl: url } });
    res.json({ flyerUrl: event.flyerUrl });
  })
);

router.delete(
  '/events/:id',
  asyncHandler(async (req, res) => {
    await prisma.event.update({ where: { id: req.params.id }, data: { status: 'CANCELLED' } });
    res.json({ success: true });
  })
);

// Ticket sales per tier (progress bars)
router.get(
  '/events/:id/sales',
  asyncHandler(async (req, res) => {
    const tiers = await prisma.ticketTier.findMany({ where: { eventId: req.params.id } });
    const revenue = await prisma.payment.aggregate({
      _sum: { amount: true },
      where: { status: 'PAID', eventBooking: { eventId: req.params.id } },
    });
    res.json({
      revenue: revenue._sum.amount ?? 0,
      tiers: tiers.map((t) => ({
        id: t.id,
        name: t.name,
        price: t.price,
        sold: t.sold,
        quantity: t.quantity,
        pct: t.quantity ? Math.round((t.sold / t.quantity) * 100) : 0,
        revenue: t.sold * t.price,
      })),
    });
  })
);

// Check-in dashboard: scanned vs total
router.get(
  '/events/:id/checkins',
  asyncHandler(async (req, res) => {
    const [total, used, recent] = await Promise.all([
      prisma.ticket.count({ where: { eventId: req.params.id, status: { not: 'CANCELLED' } } }),
      prisma.ticket.count({ where: { eventId: req.params.id, status: 'USED' } }),
      prisma.ticket.findMany({
        where: { eventId: req.params.id, status: 'USED' },
        orderBy: { checkedInAt: 'desc' },
        take: 25,
        select: { guestName: true, checkedInAt: true },
      }),
    ]);
    res.json({ total, used, pending: total - used, recent });
  })
);

// Export guest list as CSV
router.get(
  '/events/:id/guestlist.csv',
  asyncHandler(async (req, res) => {
    const tickets = await prisma.ticket.findMany({
      where: { eventId: req.params.id, status: { not: 'CANCELLED' } },
      include: { tier: true, booking: true },
    });
    const rows = tickets.map((t) => ({
      guestName: t.guestName,
      tier: t.tier.name,
      reference: t.booking.reference,
      phone: t.booking.guestPhone,
      email: t.booking.guestEmail ?? '',
      status: t.status,
      checkedInAt: t.checkedInAt?.toISOString() ?? '',
    }));
    const csv = new Json2csvParser().parse(rows.length ? rows : [{ guestName: '', tier: '', reference: '' }]);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="guestlist-${req.params.id}.csv"`);
    res.send(csv);
  })
);

// Send reminder to ticket holders
router.post(
  '/events/:id/remind',
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) throw ApiError.notFound('Event not found');
    const bookings = await prisma.eventBooking.findMany({
      where: { eventId: event.id, status: 'CONFIRMED' },
      select: { guestPhone: true, guestEmail: true },
    });
    let sent = 0;
    for (const b of bookings) {
      await notifyEventReminder({ phone: b.guestPhone, email: b.guestEmail }, event.name, event.startsAt);
      sent++;
    }
    res.json({ success: true, sent });
  })
);

// =================== RESERVATIONS ===================
router.get(
  '/reservations',
  asyncHandler(async (req, res) => {
    const { from, to, status } = req.query as Record<string, string>;
    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (from || to) {
      where.date = {};
      if (from) (where.date as Record<string, Date>).gte = new Date(from);
      if (to) (where.date as Record<string, Date>).lte = new Date(to);
    }
    const reservations = await prisma.reservation.findMany({
      where,
      include: { table: true, user: { select: { name: true, phone: true } } },
      orderBy: { date: 'asc' },
    });
    res.json(reservations);
  })
);

router.patch(
  '/reservations/:id',
  validate(
    z.object({
      status: z.enum(['PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED']).optional(),
      tableId: z.string().nullable().optional(),
      date: z.string().optional(),
      timeSlot: z.string().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const data: Record<string, unknown> = { ...req.body };
    if (req.body.date) data.date = new Date(req.body.date);
    const reservation = await prisma.reservation.update({ where: { id: req.params.id }, data });
    res.json(reservation);
  })
);

// =================== ANALYTICS ===================
router.get(
  '/analytics/revenue',
  asyncHandler(async (req, res) => {
    const period = (req.query.period as string) ?? 'week';
    const now = new Date();
    const from = new Date(now);
    if (period === 'today') from.setHours(0, 0, 0, 0);
    else if (period === 'week') from.setDate(now.getDate() - 7);
    else if (period === 'month') from.setMonth(now.getMonth() - 1);

    const payments = await prisma.payment.findMany({
      where: { status: 'PAID', createdAt: { gte: from } },
      select: { amount: true, createdAt: true, purpose: true },
    });

    // bucket by day
    const byDay = new Map<string, number>();
    for (const p of payments) {
      const key = p.createdAt.toISOString().slice(0, 10);
      byDay.set(key, (byDay.get(key) ?? 0) + p.amount);
    }
    const byPurpose = payments.reduce<Record<string, number>>((acc, p) => {
      acc[p.purpose] = (acc[p.purpose] ?? 0) + p.amount;
      return acc;
    }, {});

    res.json({
      total: payments.reduce((s, p) => s + p.amount, 0),
      series: [...byDay.entries()].map(([date, amount]) => ({ date, amount })).sort((a, b) => a.date.localeCompare(b.date)),
      byPurpose,
    });
  })
);

router.get(
  '/analytics/top-items',
  asyncHandler(async (_req, res) => {
    const grouped = await prisma.orderItem.groupBy({
      by: ['name'],
      _sum: { quantity: true, price: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: 10,
    });
    res.json(
      grouped.map((g) => ({ name: g.name, quantity: g._sum.quantity ?? 0, revenue: (g._sum.price ?? 0) }))
    );
  })
);

router.get(
  '/analytics/events',
  asyncHandler(async (_req, res) => {
    const events = await prisma.event.findMany({
      where: { status: { in: ['PUBLISHED', 'COMPLETED'] } },
      include: { tiers: true },
      orderBy: { startsAt: 'desc' },
      take: 12,
    });
    const data = await Promise.all(
      events.map(async (e) => {
        const rev = await prisma.payment.aggregate({
          _sum: { amount: true },
          where: { status: 'PAID', eventBooking: { eventId: e.id } },
        });
        const sold = e.tiers.reduce((s, t) => s + t.sold, 0);
        const cap = e.tiers.reduce((s, t) => s + t.quantity, 0);
        return { id: e.id, name: e.name, startsAt: e.startsAt, sold, capacity: cap, revenue: rev._sum.amount ?? 0 };
      })
    );
    res.json(data);
  })
);

router.get(
  '/analytics/peak-hours',
  asyncHandler(async (_req, res) => {
    const orders = await prisma.order.findMany({ select: { createdAt: true } });
    const buckets = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0 }));
    for (const o of orders) buckets[o.createdAt.getHours()].count++;
    res.json(buckets);
  })
);

router.get(
  '/analytics/loyalty',
  asyncHandler(async (_req, res) => {
    const byTier = await prisma.user.groupBy({ by: ['tier'], _count: { _all: true } });
    const total = await prisma.user.count({ where: { role: 'CUSTOMER' } });
    res.json({ total, byTier: byTier.map((t) => ({ tier: t.tier, count: t._count._all })) });
  })
);

// =================== CRM ===================
router.get(
  '/crm/customers',
  asyncHandler(async (req, res) => {
    const { segment } = req.query as { segment?: string };
    const where: Record<string, unknown> = { role: 'CUSTOMER' };

    if (segment === 'birthday') {
      // Birthdays this month — filtered in JS (month component).
      const users = await prisma.user.findMany({ where, orderBy: { createdAt: 'desc' } });
      const month = new Date().getMonth();
      return res.json(users.filter((u) => u.dateOfBirth && u.dateOfBirth.getMonth() === month));
    }
    if (segment === 'inactive') {
      // No bookings/orders in 30 days
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 30);
      const active = await prisma.eventBooking.findMany({
        where: { createdAt: { gte: cutoff }, userId: { not: null } },
        select: { userId: true },
        distinct: ['userId'],
      });
      const activeIds = new Set(active.map((a) => a.userId));
      const users = await prisma.user.findMany({ where, orderBy: { createdAt: 'desc' } });
      return res.json(users.filter((u) => !activeIds.has(u.id)));
    }

    const users = await prisma.user.findMany({ where, orderBy: { lifetimeCoins: 'desc' }, take: 500 });
    res.json(users);
  })
);

router.post(
  '/crm/broadcast',
  validate(
    z.object({
      channel: z.enum(['whatsapp', 'email']),
      segment: z.enum(['all', 'birthday', 'inactive', 'gold', 'platinum']).optional(),
      subject: z.string().optional(),
      message: z.string().min(1),
    })
  ),
  asyncHandler(async (req, res) => {
    const { channel, segment, subject, message } = req.body as {
      channel: 'whatsapp' | 'email';
      segment?: string;
      subject?: string;
      message: string;
    };
    const where: Record<string, unknown> = { role: 'CUSTOMER' };
    if (segment === 'gold') where.tier = 'GOLD';
    if (segment === 'platinum') where.tier = 'PLATINUM';
    const users = await prisma.user.findMany({ where });

    let sent = 0;
    for (const u of users) {
      if (channel === 'whatsapp') {
        await sendWhatsApp(u.phone, message);
        sent++;
      } else if (channel === 'email' && u.email) {
        await sendEmail({ to: u.email, subject: subject ?? 'F Bar by FTV', html: `<p>${message}</p>` });
        sent++;
      }
    }
    res.json({ success: true, sent });
  })
);

router.post(
  '/crm/adjust-coins',
  validate(z.object({ userId: z.string(), amount: z.number().int(), note: z.string().optional() })),
  asyncHandler(async (req, res) => {
    const { userId, amount, note } = req.body as { userId: string; amount: number; note?: string };
    const result = await prisma.$transaction((tx) => applyCoins(tx, userId, amount, 'ADJUSTMENT', note));
    res.json({ success: true, ...result });
  })
);

// =================== PROMO CODES ===================
router.get(
  '/promos',
  asyncHandler(async (_req, res) => {
    res.json(await prisma.promoCode.findMany({ orderBy: { createdAt: 'desc' } }));
  })
);

router.post(
  '/promos',
  validate(
    z.object({
      code: z.string().min(2),
      description: z.string().optional(),
      percentOff: z.number().int().optional(),
      amountOff: z.number().int().optional(),
      maxUses: z.number().int().optional(),
      minOrder: z.number().int().optional(),
      expiresAt: z.string().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const b = req.body as Record<string, unknown>;
    const promo = await prisma.promoCode.create({
      data: {
        code: String(b.code).toUpperCase(),
        description: b.description as string | undefined,
        percentOff: b.percentOff as number | undefined,
        amountOff: b.amountOff as number | undefined,
        maxUses: b.maxUses as number | undefined,
        minOrder: (b.minOrder as number) ?? 0,
        expiresAt: b.expiresAt ? new Date(b.expiresAt as string) : undefined,
      },
    });
    res.status(201).json(promo);
  })
);

// =================== SETTINGS ===================
router.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    res.json(await prisma.setting.findMany());
  })
);

router.put(
  '/settings/:key',
  asyncHandler(async (req, res) => {
    const setting = await prisma.setting.upsert({
      where: { key: req.params.key },
      create: { key: req.params.key, value: req.body.value },
      update: { value: req.body.value },
    });
    res.json(setting);
  })
);

export default router;
