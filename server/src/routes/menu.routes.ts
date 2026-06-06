import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAdmin } from '../middleware/auth.js';
import { upload, uploadBuffer } from '../config/cloudinary.js';
import { slugify } from '../lib/ids.js';

const router = Router();

/** Is the venue currently in happy hour? Stored as a Setting { start, end } HH:mm. */
async function happyHourActive(): Promise<boolean> {
  const setting = await prisma.setting.findUnique({ where: { key: 'happyHour' } });
  if (!setting) return false;
  const { start, end, enabled } = setting.value as { start: string; end: string; enabled: boolean };
  if (!enabled) return false;
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const toMin = (s: string) => Number(s.split(':')[0]) * 60 + Number(s.split(':')[1]);
  return cur >= toMin(start) && cur <= toMin(end);
}

// ---- Public ----------------------------------------------------------------
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const [categories, hh] = await Promise.all([
      prisma.menuCategory.findMany({
        where: { active: true },
        orderBy: { sortOrder: 'asc' },
        include: {
          items: {
            where: { available: true },
            orderBy: { sortOrder: 'asc' },
          },
        },
      }),
      happyHourActive(),
    ]);

    // Apply happy hour pricing on the fly.
    const data = categories.map((c) => ({
      ...c,
      items: c.items.map((i) => ({
        ...i,
        effectivePrice: hh && i.happyHourPrice ? i.happyHourPrice : i.price,
        happyHourActive: hh && i.happyHourPrice != null,
      })),
    }));
    res.json({ happyHour: hh, categories: data });
  })
);

router.get(
  '/specials',
  asyncHandler(async (_req, res) => {
    const items = await prisma.menuItem.findMany({
      where: { isSpecial: true, available: true },
      include: { category: true },
    });
    res.json(items);
  })
);

// ---- Admin: categories -----------------------------------------------------
const categorySchema = z.object({
  name: z.string().min(1),
  icon: z.string().optional(),
  sortOrder: z.number().int().optional(),
  active: z.boolean().optional(),
});

router.post(
  '/categories',
  requireAdmin,
  validate(categorySchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof categorySchema>;
    const cat = await prisma.menuCategory.create({
      data: { ...body, slug: slugify(body.name) },
    });
    res.status(201).json(cat);
  })
);

router.put(
  '/categories/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const cat = await prisma.menuCategory.update({ where: { id: req.params.id }, data: req.body });
    res.json(cat);
  })
);

router.delete(
  '/categories/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    await prisma.menuCategory.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  })
);

// ---- Admin: items ----------------------------------------------------------
const itemSchema = z.object({
  categoryId: z.string(),
  name: z.string().min(1),
  description: z.string().optional(),
  price: z.coerce.number().int().nonnegative(),
  photoUrl: z.string().optional(),
  isVeg: z.coerce.boolean().optional(),
  alcoholPercent: z.coerce.number().optional(),
  isBestseller: z.coerce.boolean().optional(),
  isSpecial: z.coerce.boolean().optional(),
  available: z.coerce.boolean().optional(),
  happyHourPrice: z.coerce.number().int().optional(),
  sortOrder: z.coerce.number().int().optional(),
});

router.post(
  '/items',
  requireAdmin,
  upload.single('photo'),
  asyncHandler(async (req, res) => {
    const body = itemSchema.parse(req.body);
    let photoUrl = body.photoUrl;
    if (req.file) photoUrl = await uploadBuffer(req.file.buffer, 'fbar/menu');
    const item = await prisma.menuItem.create({ data: { ...body, photoUrl } });
    res.status(201).json(item);
  })
);

router.put(
  '/items/:id',
  requireAdmin,
  upload.single('photo'),
  asyncHandler(async (req, res) => {
    const body = itemSchema.partial().parse(req.body);
    let photoUrl = body.photoUrl;
    if (req.file) photoUrl = await uploadBuffer(req.file.buffer, 'fbar/menu');
    const item = await prisma.menuItem.update({
      where: { id: req.params.id },
      data: { ...body, ...(photoUrl ? { photoUrl } : {}) },
    });
    res.json(item);
  })
);

router.patch(
  '/items/:id/availability',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const item = await prisma.menuItem.update({
      where: { id: req.params.id },
      data: { available: !!req.body.available },
    });
    res.json(item);
  })
);

router.delete(
  '/items/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    await prisma.menuItem.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  })
);

export default router;
