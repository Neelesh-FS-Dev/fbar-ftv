import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { optionalAuth, requireStaff } from '../middleware/auth.js';
import { ApiError } from '../lib/apiError.js';
import { events as socket } from '../sockets/index.js';

const router = Router();

async function createRequest(
  tableNumber: string,
  type: 'CALL_WAITER' | 'REQUEST_BILL' | 'SHISHA_REFILL' | 'WATER_REFILL' | 'MUSIC_REQUEST' | 'CUSTOM',
  message: string | undefined,
  userId?: string
) {
  const table = await prisma.table.findUnique({ where: { number: tableNumber } });
  if (!table) throw ApiError.notFound('Table not found');
  const request = await prisma.tableRequest.create({
    data: { tableId: table.id, type, message, userId },
  });
  socket.requestNew({
    id: request.id,
    table: table.number,
    type: request.type,
    message: request.message,
    createdAt: request.createdAt,
  });
  return request;
}

const base = z.object({ tableNumber: z.string(), message: z.string().optional() });

router.post(
  '/waiter',
  optionalAuth,
  validate(base),
  asyncHandler(async (req, res) => {
    const r = await createRequest(req.body.tableNumber, 'CALL_WAITER', req.body.message, req.user?.sub);
    res.status(201).json(r);
  })
);

router.post(
  '/bill',
  optionalAuth,
  validate(base),
  asyncHandler(async (req, res) => {
    const r = await createRequest(req.body.tableNumber, 'REQUEST_BILL', req.body.message, req.user?.sub);
    res.status(201).json(r);
  })
);

router.post(
  '/custom',
  optionalAuth,
  validate(
    base.extend({
      type: z.enum(['SHISHA_REFILL', 'WATER_REFILL', 'MUSIC_REQUEST', 'CUSTOM']).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const r = await createRequest(req.body.tableNumber, req.body.type ?? 'CUSTOM', req.body.message, req.user?.sub);
    res.status(201).json(r);
  })
);

// GET /api/requests/active  (staff feed)
router.get(
  '/active',
  requireStaff,
  asyncHandler(async (_req, res) => {
    const requests = await prisma.tableRequest.findMany({
      where: { status: { in: ['NEW', 'IN_PROGRESS'] } },
      include: { table: { select: { number: true, zone: true } } },
      orderBy: { createdAt: 'asc' },
    });
    res.json(requests);
  })
);

// PATCH /api/requests/:id  (staff resolve)
router.patch(
  '/:id',
  requireStaff,
  validate(z.object({ status: z.enum(['NEW', 'IN_PROGRESS', 'RESOLVED']) })),
  asyncHandler(async (req, res) => {
    const request = await prisma.tableRequest.update({
      where: { id: req.params.id },
      data: { status: req.body.status, resolvedAt: req.body.status === 'RESOLVED' ? new Date() : null },
    });
    res.json(request);
  })
);

export default router;
