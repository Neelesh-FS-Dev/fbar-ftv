import { Server as IOServer } from 'socket.io';
import type { Server as HttpServer } from 'http';
import { env } from '../config/env.js';

let io: IOServer | null = null;

/**
 * Socket rooms:
 *  - table:<number>   customer table view (order status)
 *  - event:<id>       live ticket counts on booking page
 *  - staff:waiter     waiter dashboard
 *  - staff:bartender  bartender dashboard
 *  - staff:admin      admin dashboards (checkins, floor map, feeds)
 */
export function initSockets(server: HttpServer) {
  io = new IOServer(server, {
    cors: { origin: env.clientUrl, credentials: true },
  });

  io.on('connection', (socket) => {
    socket.on('join', (room: string) => {
      if (typeof room === 'string') socket.join(room);
    });
    socket.on('leave', (room: string) => {
      if (typeof room === 'string') socket.leave(room);
    });
  });

  console.log('✅ Socket.io ready');
  return io;
}

export function getIO(): IOServer | null {
  return io;
}

/** Safe emit helper — no-ops if sockets aren't initialised. */
export function emit(room: string, event: string, payload: unknown) {
  io?.to(room).emit(event, payload);
}

// Typed convenience emitters matching the spec's socket events
export const events = {
  ticketsUpdate: (eventId: string, payload: unknown) =>
    emit(`event:${eventId}`, 'event:tickets_update', payload),
  orderPlaced: (order: unknown) => {
    emit('staff:waiter', 'order:placed', order);
    emit('staff:bartender', 'order:placed', order);
    emit('staff:admin', 'order:placed', order);
  },
  orderStatus: (tableNumber: string, payload: unknown) =>
    emit(`table:${tableNumber}`, 'order:status_update', payload),
  requestNew: (payload: unknown) => {
    emit('staff:waiter', 'request:new', payload);
    emit('staff:admin', 'request:new', payload);
  },
  ticketScanned: (payload: unknown) => emit('staff:admin', 'ticket:scanned', payload),
  tableStatus: (payload: unknown) => emit('staff:admin', 'table:status_change', payload),
};
