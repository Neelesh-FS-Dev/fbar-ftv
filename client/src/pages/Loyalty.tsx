import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { inr, tierColor, tierLabel } from '@/lib/format';
import dayjs from 'dayjs';
import { PageLoader } from '@/components/ui';

interface Profile {
  coins: number;
  lifetimeCoins: number;
  tier: string;
  tierBonusPct: number;
  redeemValueInr: number;
  referralCode: string;
  nextTier: { tier: string; coinsNeeded: number; at: number } | null;
  tiers: { tier: string; min: number; bonusPct: number }[];
}

const REASON_LABEL: Record<string, string> = {
  SIGNUP: 'Welcome bonus', EARN_SPEND: 'Earned on spend', EARN_EVENT: 'Event booking',
  REDEEM: 'Redeemed', REFERRAL: 'Referral bonus', BIRTHDAY: 'Birthday gift', ADJUSTMENT: 'Adjustment',
};

export default function Loyalty() {
  const { user, openLogin } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [history, setHistory] = useState<{ id: string; amount: number; reason: string; note?: string; createdAt: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    Promise.all([api.get('/loyalty/profile'), api.get('/loyalty/history')])
      .then(([p, h]) => { setProfile(p.data); setHistory(h.data); })
      .finally(() => setLoading(false));
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <h1 className="font-display text-4xl text-white">FTV Coins</h1>
        <p className="mt-3 text-white/50">Login to earn coins on every spend and unlock VIP perks.</p>
        <button className="btn-gold mt-6" onClick={openLogin}>Login to view</button>
      </div>
    );
  }
  if (loading || !profile) return <PageLoader />;

  const pctToNext = profile.nextTier
    ? Math.min(100, Math.round((profile.lifetimeCoins / profile.nextTier.at) * 100))
    : 100;

  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      {/* Balance card */}
      <div className="card relative overflow-hidden p-6">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full" style={{ background: `radial-gradient(circle, ${tierColor[profile.tier]}33, transparent)` }} />
        <p className="text-xs uppercase tracking-widest text-white/40">Balance</p>
        <p className="font-display text-5xl font-bold text-[#e3c98f]">{profile.coins}</p>
        <p className="text-sm text-white/50">coins · worth {inr(profile.redeemValueInr)}</p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1">
          <span style={{ color: tierColor[profile.tier] }}>●</span>
          <span className="text-sm font-semibold text-white">{tierLabel[profile.tier]}</span>
          {profile.tierBonusPct > 0 && <span className="text-xs text-[#c8a96e]">+{profile.tierBonusPct}% bonus</span>}
        </div>
      </div>

      {/* Progress to next tier */}
      {profile.nextTier && (
        <div className="card mt-4 p-5">
          <div className="flex justify-between text-sm text-white/60">
            <span>{tierLabel[profile.tier]}</span>
            <span>{tierLabel[profile.nextTier.tier]}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-[#c8a96e] to-[#e3c98f]" style={{ width: `${pctToNext}%` }} />
          </div>
          <p className="mt-2 text-xs text-white/40">{profile.nextTier.coinsNeeded} coins to {tierLabel[profile.nextTier.tier]}</p>
        </div>
      )}

      {/* Referral */}
      <div className="card mt-4 p-5">
        <h3 className="font-display text-lg text-white">Refer & Earn</h3>
        <p className="text-sm text-white/50">Share your code — you both get 50 coins.</p>
        <div className="mt-3 flex gap-2">
          <code className="flex-1 rounded-lg border border-white/10 bg-black/40 px-4 py-2 font-mono text-[#e3c98f]">{profile.referralCode}</code>
          <button className="btn-ghost" onClick={() => { navigator.clipboard.writeText(profile.referralCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
            {copied ? 'Copied ✓' : 'Copy'}
          </button>
        </div>
      </div>

      {/* Tiers */}
      <div className="card mt-4 p-5">
        <h3 className="mb-3 font-display text-lg text-white">Tiers & Perks</h3>
        <div className="space-y-2 text-sm">
          {[...profile.tiers].reverse().map((t) => (
            <div key={t.tier} className={`flex items-center justify-between rounded-lg px-3 py-2 ${t.tier === profile.tier ? 'bg-[#c8a96e]/10' : ''}`}>
              <span className="flex items-center gap-2"><span style={{ color: tierColor[t.tier] }}>●</span>{tierLabel[t.tier]}</span>
              <span className="text-white/40">{t.min}+ coins {t.bonusPct > 0 && `· +${t.bonusPct}%`}</span>
            </div>
          ))}
        </div>
      </div>

      {/* History */}
      <div className="mt-6">
        <h3 className="mb-3 font-display text-lg text-white">History</h3>
        <div className="space-y-2">
          {history.length === 0 && <p className="text-sm text-white/40">No transactions yet.</p>}
          {history.map((h) => (
            <div key={h.id} className="flex items-center justify-between rounded-lg border border-white/5 px-4 py-2">
              <div>
                <p className="text-sm text-white">{REASON_LABEL[h.reason] ?? h.reason}</p>
                <p className="text-xs text-white/40">{dayjs(h.createdAt).format('MMM D, h:mm A')}</p>
              </div>
              <span className={`font-semibold ${h.amount >= 0 ? 'text-green-400' : 'text-red-400'}`}>{h.amount >= 0 ? '+' : ''}{h.amount}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
