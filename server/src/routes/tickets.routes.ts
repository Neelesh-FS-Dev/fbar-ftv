import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ApiError } from '../lib/apiError.js';
import { verifyTicket } from '../lib/jwt.js';
import { ticketQrDataUrl, ticketPdf } from '../services/ticket.service.js';
import { events as socket } from '../sockets/index.js';

const router = Router();

// GET /api/tickets/:id/qr  — returns { qr: dataUrl } for the ticket owner
router.get(
  '/:id/qr',
  asyncHandler(async (req, res) => {
    const ticket = await prisma.ticket.findUnique({ where: { id: req.params.id } });
    if (!ticket) throw ApiError.notFound('Ticket not found');
    const qr = await ticketQrDataUrl({ id: ticket.id, code: ticket.code, eventId: ticket.eventId });
    res.json({ qr, status: ticket.status });
  })
);

// GET /api/tickets/:id/pdf
router.get(
  '/:id/pdf',
  asyncHandler(async (req, res) => {
    const ticket = await prisma.ticket.findUnique({
      where: { id: req.params.id },
      include: { event: true, tier: true, booking: true },
    });
    if (!ticket) throw ApiError.notFound('Ticket not found');
    const pdf = await ticketPdf({
      id: ticket.id,
      code: ticket.code,
      eventId: ticket.eventId,
      eventName: ticket.event.name,
      eventDate: ticket.event.startsAt,
      venue: 'F Bar by FTV, Koregaon Park',
      guestName: ticket.guestName,
      tierName: ticket.tier.name,
      inclusions: ticket.inclusions,
      reference: ticket.booking.reference,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="fbar-ticket-${ticket.booking.reference}.pdf"`);
    res.send(pdf);
  })
);

/**
 * POST /api/tickets/scan  (bouncer/admin)
 * Decodes the signed QR token, validates authenticity (offline-capable) and,
 * when online, checks DB status + marks the ticket used.
 */
router.post(
  '/scan',
  requireAuth,
  requireRole('BOUNCER', 'MANAGER', 'ADMIN'),
  validate(z.object({ token: z.string() })),
  asyncHandler(async (req, res) => {
    const { token } = req.body as { token: string };

    let decoded;
    try {
      decoded = verifyTicket(token);
    } catch {
      throw ApiError.badRequest('Invalid or tampered ticket');
    }

    const ticket = await prisma.ticket.findUnique({
      where: { id: decoded.t },
      include: { event: true, tier: true, booking: true },
    });
    if (!ticket || ticket.code !== decoded.c) throw ApiError.notFound('Ticket not found');

    const result = {
      guestName: ticket.guestName,
      tierName: ticket.tier.name,
      inclusions: ticket.inclusions,
      reference: ticket.booking.reference,
      eventName: ticket.event.name,
    };

    if (ticket.status === 'USED') {
      return res.status(409).json({ valid: false, reason: 'ALREADY_USED', checkedInAt: ticket.checkedInAt, ...result });
    }
    if (ticket.status === 'CANCELLED') {
      return res.status(409).json({ valid: false, reason: 'CANCELLED', ...result });
    }

    const updated = await prisma.ticket.update({
      where: { id: ticket.id },
      data: { status: 'USED', checkedInAt: new Date(), checkedInBy: req.user!.sub },
    });

    socket.ticketScanned({ ticketId: ticket.id, eventId: ticket.eventId, guestName: ticket.guestName });
    res.json({ valid: true, checkedInAt: updated.checkedInAt, ...result });
  })
);

export default router;
