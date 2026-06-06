import type { Request, Response, NextFunction } from 'express';
import type { Role } from '@prisma/client';
import { verifyAccess, type AccessPayload } from '../lib/jwt.js';
import { ApiError } from '../lib/apiError.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AccessPayload;
    }
  }
}

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  if (req.cookies?.accessToken) return req.cookies.accessToken as string;
  return null;
}

/** Attaches req.user if a valid token is present, but does not require it. */
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (token) {
    try {
      req.user = verifyAccess(token);
    } catch {
      /* ignore — treated as guest */
    }
  }
  next();
}

/** Requires a valid access token. */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized('Authentication required');
  try {
    req.user = verifyAccess(token);
    next();
  } catch {
    throw ApiError.unauthorized('Invalid or expired token');
  }
}

/**
 * Requires the authenticated user to hold one of the given roles. Self-contained:
 * it decodes the token itself (if a preceding auth middleware hasn't already),
 * so `requireAdmin` / `requireStaff` work standalone on a route.
 */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      const token = extractToken(req);
      if (!token) throw ApiError.unauthorized('Authentication required');
      try {
        req.user = verifyAccess(token);
      } catch {
        throw ApiError.unauthorized('Invalid or expired token');
      }
    }
    if (!roles.includes(req.user.role)) throw ApiError.forbidden('Insufficient permissions');
    next();
  };
}

export const requireStaff = requireRole('WAITER', 'BARTENDER', 'BOUNCER', 'MANAGER', 'ADMIN');
export const requireAdmin = requireRole('MANAGER', 'ADMIN');
