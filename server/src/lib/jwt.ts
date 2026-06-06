import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { Role } from '@prisma/client';

export interface AccessPayload {
  sub: string; // user id
  role: Role;
  phone: string;
}

export interface TicketPayload {
  t: string; // ticket id
  c: string; // ticket code
  e: string; // event id
}

export function signAccess(payload: AccessPayload) {
  return jwt.sign(payload, env.jwt.accessSecret, { expiresIn: env.jwt.accessExpires } as jwt.SignOptions);
}

export function signRefresh(payload: AccessPayload) {
  return jwt.sign(payload, env.jwt.refreshSecret, { expiresIn: env.jwt.refreshExpires } as jwt.SignOptions);
}

export function verifyAccess(token: string): AccessPayload {
  return jwt.verify(token, env.jwt.accessSecret) as AccessPayload;
}

export function verifyRefresh(token: string): AccessPayload {
  return jwt.verify(token, env.jwt.refreshSecret) as AccessPayload;
}

/**
 * Tickets carry a signed JWT so a bouncer can validate them OFFLINE — the
 * signature proves authenticity without a DB round-trip. The DB is the source
 * of truth for "already used", checked when online.
 */
export function signTicket(payload: TicketPayload) {
  return jwt.sign(payload, env.jwt.ticketSecret, { expiresIn: '60d' } as jwt.SignOptions);
}

export function verifyTicket(token: string): TicketPayload {
  return jwt.verify(token, env.jwt.ticketSecret) as TicketPayload;
}
