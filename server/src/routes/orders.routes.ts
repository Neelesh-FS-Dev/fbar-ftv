import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { optionalAuth, requireAuth, requireStaff } from '../middleware/auth.js';
import { ApiError } from '../lib/apiError.js';
import { events as socket } from '../sockets/index.js';
import { applyCoins, coinsEarned } from '../services/loyalty.service.js';

const router = Router();

const orderSchema = z.object({
  tableNumber: z.string(),
  items: z
    .array(
      z.object({
        menuItemId: z.string(),
        quantity: z.number().int().min(1),
        instructions: z.string().optional(),
      })
    )
    .min(1),
  paymentMethod: z.enum(['RAZORPAY', 'CASH', 'TAB']).optional(),
  splitCount: z.number().int().min(1).optional(),
  note: z.string().optional(),
});

// POST /api/orders  — place an in-venue order from a table
router.post(
  '/',
  optionalAuth,
  validate(orderSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof orderSchema>;
    const table = await prisma.table.findUnique({ where: { number: body.tableNumber } });
    if (!table) throw ApiError.notFound('Table not found');

    const menuItems = await prisma.menuItem.findMany({
      where: { id: { in: body.items.map((i) => i.menuItemId) } },
    });
    const byId = new Map(menuItems.map((m) => [m.id, m]));

    let subtotal = 0;
    const itemData = body.items.map((line) => {
      const mi = byId.get(line.menuItemId);
      if (!mi) throw ApiError.badRequest('Invalid menu item');
      if (!mi.available) throw ApiError.conflict(`${mi.name} is currently unavailable`);
      const price = mi.price;
      subtotal += price * line.quantity;
      return { menuItemId: mi.id, name: mi.name, price, quantity: line.quantity, instructions: line.instructions };
    });

    const order = await prisma.order.create({
      data: {
        tableId: table.id,
        userId: req.user?.sub,
        paymentMethod: body.paymentMethod ?? 'TAB',
        splitCount: body.splitCount ?? 1,
        note: body.note,
        subtotal,
        total: subtotal,
        items: { create: itemData },
      },
      include: { items: true, table: true },
    });

    // mark the table occupied
    if (table.status !== 'OCCUPIED') {
      await prisma.table.update({ where: { id: table.id }, data: { status: 'OCCUPIED' } });
      socket.tableStatus({ tableId: table.id, number: table.number, status: 'OCCUPIED' });
    }

    socket.orderPlaced({
      id: order.id,
      table: table.number,
      status: order.status,
      items: order.items,
      total: order.total,
      createdAt: order.createdAt,
    });

    res.status(201).json(order);
  })
);

// GET /api/orders/table/:number  — running tab for a table
router.get(
  '/table/:number',
  asyncHandler(async (req, res) => {
    const table = await prisma.table.findUnique({ where: { number: req.params.number } });
    if (!table) throw ApiError.notFound('Table not found');
    const orders = await prisma.order.findMany({
      where: { tableId: table.id, status: { not: 'CANCELLED' } },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
    const tab = orders.filter((o) => !o.paid).reduce((s, o) => s + o.total, 0);
    res.json({ table: { number: table.number, status: table.status }, orders, runningTab: tab });
  })
);

// GET /api/orders/queue  — bartender/kitchen queue (staff)
router.get(
  '/queue',
  requireStaff,
  asyncHandler(async (req, res) => {
    const status = (req.query.status as string)?.split(',') ?? ['RECEIVED', 'PREPARING', 'READY'];
    const orders = await prisma.order.findMany({
      where: { status: { in: status as never } },
      include: { items: true, table: { select: { number: true } } },
      orderBy: { createdAt: 'asc' },
    });
    res.json(orders);
  })
);

// PATCH /api/orders/:id/status  — staff updates order status
router.patch(
  '/:id/status',
  requireStaff,
  validate(z.object({ status: z.enum(['RECEIVED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED']) })),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.update({
      where: { id: req.params.id },
      data: { status: req.body.status },
      include: { table: true },
    });
    socket.orderStatus(order.table.number, { orderId: order.id, status: order.status });
    res.json(order);
  })
);

// POST /api/orders/:id/pay  — settle an order; award loyalty if logged in
router.post(
  '/:id/pay',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const order = await prisma.$transaction(async (tx) => {
      const o = await tx.order.findUnique({ where: { id: req.params.id } });
      if (!o) throw ApiError.notFound('Order not found');
      if (o.paid) return o;
      const updated = await tx.order.update({ where: { id: o.id }, data: { paid: true } });
      if (o.userId) {
        const user = await tx.user.findUniqueOrThrow({ where: { id: o.userId } });
        const earned = coinsEarned(o.total, user.tier);
        if (earned > 0) await applyCoins(tx, o.userId, earned, 'EARN_SPEND', `Order ${o.id}`);
      }
      return updated;
    });
    res.json({ success: true, order });
  })
);

export default router;
