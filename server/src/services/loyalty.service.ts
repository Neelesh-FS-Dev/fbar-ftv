import type { LoyaltyTier, LoyaltyReason, Prisma } from '@prisma/client';
import { env } from '../config/env.js';

export const TIER_THRESHOLDS: { tier: LoyaltyTier; min: number; bonusPct: number }[] = [
  { tier: 'PLATINUM', min: 10000, bonusPct: 15 },
  { tier: 'GOLD', min: 5000, bonusPct: 10 },
  { tier: 'SILVER', min: 1000, bonusPct: 5 },
  { tier: 'BRONZE', min: 0, bonusPct: 0 },
];

export function tierForCoins(lifetimeCoins: number): LoyaltyTier {
  return TIER_THRESHOLDS.find((t) => lifetimeCoins >= t.min)!.tier;
}

export function tierBonusPct(tier: LoyaltyTier): number {
  return TIER_THRESHOLDS.find((t) => t.tier === tier)!.bonusPct;
}

/** Base coins for an amount spent (₹100 = 10 coins), before tier bonus. */
export function baseCoinsForSpend(amountInr: number): number {
  return Math.floor((amountInr / 100) * env.loyalty.coinsPer100);
}

/** Coins earned including the member's tier bonus. */
export function coinsEarned(amountInr: number, tier: LoyaltyTier): number {
  const base = baseCoinsForSpend(amountInr);
  return Math.floor(base * (1 + tierBonusPct(tier) / 100));
}

/** Rupee value of coins when redeeming (100 coins = ₹10). */
export function coinsToRupees(coins: number): number {
  return Math.floor(coins * env.loyalty.redeemValue);
}

export function rupeesToCoins(rupees: number): number {
  return Math.ceil(rupees / env.loyalty.redeemValue);
}

/**
 * Award/deduct coins inside an existing transaction. Recomputes lifetimeCoins,
 * balance and tier. `amount` may be negative (redeem).
 */
export async function applyCoins(
  tx: Prisma.TransactionClient,
  userId: string,
  amount: number,
  reason: LoyaltyReason,
  note?: string
) {
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
  const newBalance = Math.max(0, user.coins + amount);
  const newLifetime = amount > 0 ? user.lifetimeCoins + amount : user.lifetimeCoins;
  const newTier = tierForCoins(newLifetime);

  await tx.user.update({
    where: { id: userId },
    data: { coins: newBalance, lifetimeCoins: newLifetime, tier: newTier },
  });
  await tx.loyaltyTransaction.create({ data: { userId, amount, reason, note } });
  return { balance: newBalance, tier: newTier };
}
