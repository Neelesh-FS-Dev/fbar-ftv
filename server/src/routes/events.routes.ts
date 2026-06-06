import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { ApiError } from '../lib/apiError.js';

const router = Router();

/** Compute availability + "selling fast"/"sold out" flags for a set of tiers. */
function tierAvailability(tiers: { quantity: number; sold: number }[]) {
  const total = tiers.reduce((s, t) => s + t.quantity, 0);
  const sold = tiers.reduce((s, t) => s + t.sold, 0);
  const pctSold = total ? sold / total : 0;
  return {
    total,
    sold,
    remaining: total - sold,
    sellingFast: pctSold >= 0.7 && pctSold < 1,
    soldOut: total > 0 && sold >= total,
  };
}

// GET /api/events  — public listing with filters
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { filter, category } = req.query as { filter?: string; category?: string };
    const now = new Date();

    const where: Record<string, unknown> = { status: 'PUBLISHED' };
    if (category) where.category = category;

    // time-window filters
    if (filter === 'week') {
      const weekEnd = new Date(now);
      weekEnd.setDate(now.getDate() + 7);
      where.startsAt = { gte: now, lte: weekEnd };
    } else if (filter === 'month') {
      const monthEnd = new Date(now);
      monthEnd.setMonth(now.getMonth() + 1);
      where.startsAt = { gte: now, lte: monthEnd };
    } else if (filter === 'past') {
      where.startsAt = { lt: now };
    } else {
      where.startsAt = { gte: now };
    }
    // category-shorthand filters
    if (filter === 'dj') where.category = 'DJ_NIGHT';
    if (filter === 'ladies') where.category = 'LADIES_NIGHT';
    if (filter === 'theme') where.category = 'THEME_PARTY';
    if (filter === 'live') where.category = 'LIVE_MUSIC';

    const events = await prisma.event.findMany({
      where,
      include: { tiers: true },
      orderBy: { startsAt: filter === 'past' ? 'desc' : 'asc' },
    });

    const data = events.map((e) => {
      const avail = tierAvailability(e.tiers);
      const minPrice = e.tiers.length ? Math.min(...e.tiers.map((t) => t.price)) : 0;
      return {
        id: e.id,
        name: e.name,
        slug: e.slug,
        category: e.category,
        flyerUrl: e.flyerUrl,
        videoUrl: e.videoUrl,
        startsAt: e.startsAt,
        doorsOpenAt: e.doorsOpenAt,
        performerName: e.performerName,
        performerPhoto: e.performerPhoto,
        dressCode: e.dressCode,
        ageRestriction: e.ageRestriction,
        featured: e.featured,
        fromPrice: minPrice,
        ...avail,
      };
    });
    res.json(data);
  })
);

// GET /api/events/featured
router.get(
  '/featured',
  asyncHandler(async (_req, res) => {
    const event = await prisma.event.findFirst({
      where: { status: 'PUBLISHED', featured: true, startsAt: { gte: new Date() } },
      include: { tiers: true },
      orderBy: { startsAt: 'asc' },
    });
    res.json(event);
  })
);

// GET /api/events/:id  (id or slug)
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const event = await prisma.event.findFirst({
      where: { OR: [{ id }, { slug: id }] },
      include: { tiers: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!event) throw ApiError.notFound('Event not found');

    const tiers = event.tiers.map((t) => ({
      ...t,
      remaining: t.quantity - t.sold,
      soldOut: t.sold >= t.quantity,
    }));
    res.json({ ...event, tiers, ...tierAvailability(event.tiers) });
  })
);

// GET /api/events/:id/availability — used for live polling fallback
router.get(
  '/:id/availability',
  asyncHandler(async (req, res) => {
    const tiers = await prisma.ticketTier.findMany({
      where: { eventId: req.params.id },
      select: { id: true, name: true, quantity: true, sold: true },
    });
    res.json(
      tiers.map((t) => ({
        id: t.id,
        name: t.name,
        remaining: t.quantity - t.sold,
        soldOut: t.sold >= t.quantity,
      }))
    );
  })
);

export default router;
