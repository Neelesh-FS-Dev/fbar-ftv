import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { ApiError } from '../lib/apiError.js';
import { TIER_THRESHOLDS, coinsToRupees, tierBonusPct } from '../services/loyalty.service.js';

const router = Router();

// GET /api/loyalty/profile
router.get(
  '/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.sub } });
    const nextTier = [...TIER_THRESHOLDS].reverse().find((t) => t.min > user.lifetimeCoins);
    res.json({
      coins: user.coins,
      lifetimeCoins: user.lifetimeCoins,
      tier: user.tier,
      tierBonusPct: tierBonusPct(user.tier),
      redeemValueInr: coinsToRupees(user.coins),
      referralCode: user.referralCode,
      nextTier: nextTier
        ? { tier: nextTier.tier, coinsNeeded: nextTier.min - user.lifetimeCoins, at: nextTier.min }
        : null,
      tiers: TIER_THRESHOLDS,
    });
  })
);

// GET /api/loyalty/history
router.get(
  '/history',
  requireAuth,
  asyncHandler(async (req, res) => {
    const txns = await prisma.loyaltyTransaction.findMany({
      where: { userId: req.user!.sub },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(txns);
  })
);

// POST /api/loyalty/redeem — validate a redemption amount (actual redeem happens at checkout)
router.post(
  '/redeem',
  requireAuth,
  validate(z.object({ coins: z.number().int().positive() })),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.sub } });
    const coins = req.body.coins as number;
    if (coins > user.coins) throw ApiError.badRequest('Not enough coins');
    res.json({ coins, valueInr: coinsToRupees(coins), remaining: user.coins - coins });
  })
);

export default router;
