import { Router } from 'express';
import { z } from 'zod';
import QRCode from 'qrcode';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAdmin, requireStaff } from '../middleware/auth.js';
import { ApiError } from '../lib/apiError.js';
import { env } from '../config/env.js';
import { events as socket } from '../sockets/index.js';

const router = Router();

// GET /api/table/:number/verify  — scanned-QR entry point validation
router.get(
  '/:number/verify',
  asyncHandler(async (req, res) => {
    const table = await prisma.table.findUnique({ where: { number: req.params.number } });
    if (!table) throw ApiError.notFound('Table not found');
    res.json({
      valid: true,
      table: { number: table.number, zone: table.zone, type: table.type, capacity: table.capacity },
    });
  })
);

// GET /api/table  — floor map (staff)
router.get(
  '/',
  requireStaff,
  asyncHandler(async (_req, res) => {
    const tables = await prisma.table.findMany({
      include: { waiter: { select: { id: true, name: true } } },
      orderBy: { number: 'asc' },
    });
    res.json(tables);
  })
);

// ---- Admin CRUD ------------------------------------------------------------
const tableSchema = z.object({
  number: z.string().min(1),
  type: z.enum(['REGULAR', 'BAR_SEATING', 'TERRACE', 'VIP']).optional(),
  zone: z.enum(['MAIN_FLOOR', 'TERRACE', 'BAR_SIDE', 'STAGE_VIEW']).optional(),
  capacity: z.number().int().min(1).optional(),
  posX: z.number().optional(),
  posY: z.number().optional(),
  minSpend: z.number().int().optional(),
});

router.post(
  '/',
  requireAdmin,
  validate(tableSchema),
  asyncHandler(async (req, res) => {
    const table = await prisma.table.create({ data: req.body });
    res.status(201).json(table);
  })
);

router.put(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const table = await prisma.table.update({ where: { id: req.params.id }, data: req.body });
    socket.tableStatus({ tableId: table.id, number: table.number, status: table.status });
    res.json(table);
  })
);

router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    await prisma.table.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  })
);

// POST /api/table/:id/qr  — returns a PNG data URL for the table's QR
router.post(
  '/:id/qr',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const table = await prisma.table.findUnique({ where: { id: req.params.id } });
    if (!table) throw ApiError.notFound('Table not found');
    const url = `${env.clientUrl}/t/${table.number}?k=${table.qrCode}`;
    const qr = await QRCode.toDataURL(url, { width: 512, margin: 2 });
    res.json({ number: table.number, url, qr });
  })
);

// PATCH /api/table/:id/assign-waiter
router.patch(
  '/:id/assign-waiter',
  requireAdmin,
  validate(z.object({ waiterId: z.string().nullable() })),
  asyncHandler(async (req, res) => {
    const table = await prisma.table.update({
      where: { id: req.params.id },
      data: { waiterId: req.body.waiterId },
    });
    res.json(table);
  })
);

export default router;
