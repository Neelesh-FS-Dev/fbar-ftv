import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { ApiError } from '../lib/apiError.js';
import { sendOtp, verifyOtp } from '../services/otp.service.js';
import { signAccess, signRefresh, verifyRefresh } from '../lib/jwt.js';
import { applyCoins } from '../services/loyalty.service.js';

const router = Router();

const phoneSchema = z.string().regex(/^\+?[1-9]\d{7,14}$/, 'Invalid phone number');

router.post(
  '/send-otp',
  validate(z.object({ phone: phoneSchema })),
  asyncHandler(async (req, res) => {
    const { phone } = req.body as { phone: string };
    const result = await sendOtp(phone);
    res.json({ success: true, message: 'OTP sent', ...result });
  })
);

router.post(
  '/verify-otp',
  validate(
    z.object({
      phone: phoneSchema,
      code: z.string().length(6),
      name: z.string().min(1).optional(),
      email: z.string().email().optional(),
      referralCode: z.string().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { phone, code, name, email, referralCode } = req.body as {
      phone: string;
      code: string;
      name?: string;
      email?: string;
      referralCode?: string;
    };

    const ok = await verifyOtp(phone, code);
    if (!ok) throw ApiError.unauthorized('Invalid or expired OTP');

    let user = await prisma.user.findUnique({ where: { phone } });
    const isNew = !user;

    if (!user) {
      // Resolve referrer (if any) before creating.
      const referrer = referralCode
        ? await prisma.user.findUnique({ where: { referralCode } })
        : null;

      user = await prisma.user.create({
        data: { phone, name, email, referredById: referrer?.id },
      });

      // Signup + referral bonuses.
      await prisma.$transaction(async (tx) => {
        await applyCoins(tx, user!.id, 0, 'SIGNUP', 'Welcome to F Bar');
        if (referrer) {
          await applyCoins(tx, referrer.id, 50, 'REFERRAL', `Referred ${phone}`);
          await applyCoins(tx, user!.id, 50, 'REFERRAL', 'Joined via referral');
        }
      });
      user = await prisma.user.findUnique({ where: { id: user.id } });
    } else if (name || email) {
      user = await prisma.user.update({ where: { id: user.id }, data: { name, email } });
    }

    const payload = { sub: user!.id, role: user!.role, phone: user!.phone };
    const accessToken = signAccess(payload);
    const refreshToken = signRefresh(payload);

    res
      .cookie('refreshToken', refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 30 * 24 * 60 * 60 * 1000,
      })
      .json({
        success: true,
        isNew,
        accessToken,
        refreshToken,
        user: {
          id: user!.id,
          phone: user!.phone,
          name: user!.name,
          email: user!.email,
          role: user!.role,
          coins: user!.coins,
          tier: user!.tier,
          referralCode: user!.referralCode,
        },
      });
  })
);

router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const token = (req.cookies?.refreshToken as string) || (req.body?.refreshToken as string);
    if (!token) throw ApiError.unauthorized('No refresh token');
    try {
      const decoded = verifyRefresh(token);
      const payload = { sub: decoded.sub, role: decoded.role, phone: decoded.phone };
      res.json({ accessToken: signAccess(payload) });
    } catch {
      throw ApiError.unauthorized('Invalid refresh token');
    }
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.sub } });
    if (!user) throw ApiError.notFound('User not found');
    res.json({
      id: user.id,
      phone: user.phone,
      name: user.name,
      email: user.email,
      role: user.role,
      coins: user.coins,
      lifetimeCoins: user.lifetimeCoins,
      tier: user.tier,
      referralCode: user.referralCode,
      dateOfBirth: user.dateOfBirth,
    });
  })
);

router.post(
  '/logout',
  asyncHandler(async (_req, res) => {
    res.clearCookie('refreshToken').json({ success: true });
  })
);

export default router;
