import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { api, apiError } from '@/lib/api';
import { payAndVerify } from '@/lib/razorpay';
import type { EventDetail } from '@/lib/types';
import { useAuth } from '@/store/auth';
import { inr, fmtDateLong } from '@/lib/format';
import { PageLoader, Spinner, Stepper, Badge } from '@/components/ui';
import { getSocket } from '@/lib/socket';

const STEPS = ['Tickets', 'Details', 'Payment', 'Confirmed'];

export default function BookingFlow() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, openLogin } = useAuth();

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(0);

  const [qty, setQty] = useState<Record<string, number>>({});
  const [promo, setPromo] = useState('');
  const [promoResult, setPromoResult] = useState<{ discount: number; code: string } | null>(null);
  const [redeemCoins, setRedeemCoins] = useState(false);
  const [coins, setCoins] = useState(0);

  const [guest, setGuest] = useState({ name: '', phone: '', email: '', special: '' });
  const [guestList, setGuestList] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ reference: string; bookingId: string } | null>(null);
  const [tickets, setTickets] = useState<{ id: string; guestName: string; qr?: string }[]>([]);

  useEffect(() => {
    api
      .get(`/events/${id}`)
      .then((r) => setEvent(r.data))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (user) {
      setGuest((g) => ({ ...g, name: g.name || user.name || '', phone: g.phone || user.phone, email: g.email || user.email || '' }));
      api.get('/loyalty/profile').then((r) => setCoins(r.data.coins)).catch(() => {});
    }
  }, [user]);

  // Live availability updates
  useEffect(() => {
    if (!event) return;
    const s = getSocket();
    s.emit('join', `event:${event.id}`);
    const handler = (tiers: { id: string; remaining: number; soldOut: boolean }[]) => {
      setEvent((prev) =>
        prev ? { ...prev, tiers: prev.tiers.map((t) => { const u = tiers.find((x) => x.id === t.id); return u ? { ...t, remaining: u.remaining, soldOut: u.soldOut } : t; }) } : prev
      );
    };
    s.on('event:tickets_update', handler);
    return () => {
      s.emit('leave', `event:${event.id}`);
      s.off('event:tickets_update', handler);
    };
  }, [event?.id]);

  const items = useMemo(
    () => Object.entries(qty).filter(([, q]) => q > 0).map(([tierId, quantity]) => ({ tierId, quantity })),
    [qty]
  );
  const totalQty = items.reduce((s, i) => s + i.quantity, 0);

  const subtotal = useMemo(() => {
    if (!event) return 0;
    return items.reduce((sum, i) => sum + (event.tiers.find((t) => t.id === i.tierId)?.price ?? 0) * i.quantity, 0);
  }, [items, event]);

  const promoDiscount = promoResult?.discount ?? 0;
  const maxCoinDiscount = Math.floor(coins * 0.1);
  const coinDiscount = redeemCoins ? Math.min(maxCoinDiscount, Math.max(0, subtotal - promoDiscount)) : 0;
  const coinsToRedeem = redeemCoins ? Math.min(coins, Math.ceil(coinDiscount / 0.1)) : 0;
  const total = Math.max(0, subtotal - promoDiscount - coinDiscount);

  async function applyPromo() {
    setError('');
    try {
      const { data } = await api.post('/bookings/event/validate-promo', { code: promo, subtotal });
      setPromoResult({ discount: data.discount, code: data.promoCode });
    } catch (e) {
      setPromoResult(null);
      setError(apiError(e, 'Invalid promo'));
    }
  }

  async function submit() {
    if (!event) return;
    setSubmitting(true);
    setError('');
    try {
      const { data } = await api.post('/bookings/event', {
        eventId: event.id,
        items,
        guestName: guest.name,
        guestPhone: guest.phone,
        guestEmail: guest.email || undefined,
        specialRequest: guest.special || undefined,
        guestList: guestList.filter(Boolean),
        promoCode: promoResult?.code,
        redeemCoins: coinsToRedeem || undefined,
      });

      const payRes = await payAndVerify({
        paymentId: data.payment?.paymentId,
        order: data.payment?.order ?? { id: 'order_mock_free', amount: 0, currency: 'INR', keyId: '', mock: true },
        name: guest.name,
        contact: guest.phone,
        email: guest.email,
      });

      if (!payRes.success) throw new Error('Payment failed');

      // load booking + ticket QRs
      const booking = await api.get(`/bookings/event/${data.booking.id}`);
      const tks = booking.data.tickets ?? [];
      const withQr = await Promise.all(
        tks.map(async (t: any) => {
          try {
            const q = await api.get(`/tickets/${t.id}/qr`);
            return { id: t.id, guestName: t.guestName, qr: q.data.qr };
          } catch {
            return { id: t.id, guestName: t.guestName };
          }
        })
      );
      setTickets(withQr);
      setResult({ reference: data.booking.reference, bookingId: data.booking.id });
      setStep(3);
      confetti({ particleCount: 160, spread: 90, origin: { y: 0.6 }, colors: ['#c8a96e', '#8b0000', '#ffffff'] });
    } catch (e) {
      setError(apiError(e, 'Could not complete booking'));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoader />;
  if (!event) return <div className="p-20 text-center text-white/50">Event not found.</div>;

  return (
    <div className="mx-auto max-w-2xl px-5 py-8">
      {/* Stepper header */}
      <div className="mb-8 flex items-center justify-between">
        {STEPS.map((s, i) => (
          <div key={s} className="flex flex-1 items-center">
            <div className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${i <= step ? 'bg-[#c8a96e] text-black' : 'bg-white/10 text-white/40'}`}>
              {i + 1}
            </div>
            <span className={`ml-2 hidden text-sm sm:inline ${i <= step ? 'text-white' : 'text-white/40'}`}>{s}</span>
            {i < STEPS.length - 1 && <div className={`mx-2 h-px flex-1 ${i < step ? 'bg-[#c8a96e]' : 'bg-white/10'}`} />}
          </div>
        ))}
      </div>

      <div className="mb-6">
        <h1 className="font-display text-2xl text-white">{event.name}</h1>
        <p className="text-sm text-white/40">{fmtDateLong(event.startsAt)}</p>
      </div>

      {error && <p className="mb-4 rounded-lg bg-red-500/10 px-4 py-2 text-sm text-red-300">{error}</p>}

      {/* STEP 1: tickets */}
      {step === 0 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
          {event.tiers.map((t) => {
            const remaining = t.remaining ?? t.quantity - t.sold;
            const soldOut = t.soldOut ?? remaining <= 0;
            return (
              <div key={t.id} className={`card flex items-center justify-between p-4 ${soldOut ? 'opacity-50' : ''}`}>
                <div>
                  <p className="font-medium text-white">{t.name}</p>
                  <p className="text-sm text-[#e3c98f]">{t.price === 0 ? 'Free' : inr(t.price)}</p>
                  {t.inclusions.length > 0 && <p className="text-xs text-white/40">{t.inclusions.join(', ')}</p>}
                  {!soldOut && remaining < 20 && <Badge tone="red">Only {remaining} left</Badge>}
                </div>
                {soldOut ? (
                  <Badge tone="red">Sold Out</Badge>
                ) : (
                  <Stepper value={qty[t.id] ?? 0} onChange={(v) => setQty((q) => ({ ...q, [t.id]: Math.min(v, remaining) }))} max={Math.min(10, remaining)} />
                )}
              </div>
            );
          })}

          {/* Promo + coins */}
          <div className="card space-y-3 p-4">
            <div className="flex gap-2">
              <input className="input" placeholder="Promo code" value={promo} onChange={(e) => setPromo(e.target.value.toUpperCase())} />
              <button className="btn-ghost" onClick={applyPromo} disabled={!promo || subtotal === 0}>
                Apply
              </button>
            </div>
            {promoResult && <p className="text-sm text-green-400">Promo applied: −{inr(promoResult.discount)}</p>}
            {user && coins > 0 && (
              <label className="flex items-center justify-between text-sm text-white/70">
                <span>Redeem {coins} FTV coins (−{inr(maxCoinDiscount)})</span>
                <input type="checkbox" checked={redeemCoins} onChange={(e) => setRedeemCoins(e.target.checked)} className="h-4 w-4 accent-[#c8a96e]" />
              </label>
            )}
          </div>

          <Summary subtotal={subtotal} promo={promoDiscount} coins={coinDiscount} total={total} />
          <button className="btn-gold w-full" disabled={totalQty === 0} onClick={() => setStep(1)}>
            Continue
          </button>
        </motion.div>
      )}

      {/* STEP 2: details */}
      {step === 1 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
          {!user && (
            <button onClick={openLogin} className="w-full rounded-xl border border-[#c8a96e]/30 bg-[#c8a96e]/5 px-4 py-3 text-sm text-[#e3c98f]">
              Login to earn coins & save details — or continue as guest below
            </button>
          )}
          <input className="input" placeholder="Full name" value={guest.name} onChange={(e) => setGuest({ ...guest, name: e.target.value })} />
          <input className="input" placeholder="Phone (+91…)" value={guest.phone} onChange={(e) => setGuest({ ...guest, phone: e.target.value })} />
          <input className="input" placeholder="Email (for ticket PDF)" value={guest.email} onChange={(e) => setGuest({ ...guest, email: e.target.value })} />
          <textarea className="input" placeholder="Special requests (birthday table, anniversary, wheelchair access…)" value={guest.special} onChange={(e) => setGuest({ ...guest, special: e.target.value })} />

          {totalQty > 1 && (
            <div className="card p-4">
              <p className="mb-2 text-sm text-white/60">Guest list (optional)</p>
              {Array.from({ length: totalQty }).map((_, i) => (
                <input
                  key={i}
                  className="input mb-2"
                  placeholder={`Guest ${i + 1} name`}
                  value={guestList[i] ?? ''}
                  onChange={(e) => setGuestList((g) => { const n = [...g]; n[i] = e.target.value; return n; })}
                />
              ))}
            </div>
          )}

          <div className="flex gap-3">
            <button className="btn-ghost flex-1" onClick={() => setStep(0)}>Back</button>
            <button className="btn-gold flex-1" disabled={!guest.name || guest.phone.length < 8} onClick={() => setStep(2)}>
              Continue
            </button>
          </div>
        </motion.div>
      )}

      {/* STEP 3: payment */}
      {step === 2 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
          <div className="card p-5">
            <h3 className="mb-3 font-display text-lg text-white">Order Summary</h3>
            {items.map((i) => {
              const t = event.tiers.find((x) => x.id === i.tierId)!;
              return (
                <div key={i.tierId} className="flex justify-between py-1 text-sm text-white/70">
                  <span>{i.quantity}× {t.name}</span>
                  <span>{inr(t.price * i.quantity)}</span>
                </div>
              );
            })}
            <div className="my-3 h-px bg-white/10" />
            <Summary subtotal={subtotal} promo={promoDiscount} coins={coinDiscount} total={total} />
          </div>
          <p className="text-center text-xs text-white/40">🔒 Secured by Razorpay · UPI, Card, NetBanking, Wallet</p>
          <div className="flex gap-3">
            <button className="btn-ghost flex-1" onClick={() => setStep(1)} disabled={submitting}>Back</button>
            <button className="btn-gold flex-1" onClick={submit} disabled={submitting}>
              {submitting ? <Spinner /> : total === 0 ? 'Confirm (Free)' : `Pay ${inr(total)}`}
            </button>
          </div>
        </motion.div>
      )}

      {/* STEP 4: confirmation */}
      {step === 3 && result && (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-500/20 text-3xl">🎉</div>
          <h2 className="font-display text-3xl text-white">Booking Confirmed!</h2>
          <p className="mt-1 text-white/50">Reference</p>
          <p className="text-2xl font-bold text-[#e3c98f]">{result.reference}</p>

          <div className="mt-6 space-y-4">
            {tickets.map((t, i) => (
              <div key={t.id} className="card p-5">
                <p className="text-xs uppercase tracking-widest text-[#c8a96e]">Ticket {i + 1}</p>
                <p className="mb-3 font-medium text-white">{t.guestName}</p>
                {t.qr && <img src={t.qr} alt="ticket qr" className="mx-auto h-44 w-44 rounded-lg bg-white p-2" />}
                <a href={`/api/tickets/${t.id}/pdf`} target="_blank" rel="noreferrer" className="btn-ghost mt-3 w-full text-sm">
                  Download PDF
                </a>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <button
              className="btn-ghost"
              onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`I'm going to ${event.name}! 🎶 #FBarByFTV`)}`, '_blank')}
            >
              Share "I'm going" 🎟️
            </button>
            <button className="btn-gold" onClick={() => navigate('/events')}>
              Browse More Events
            </button>
          </div>
          <p className="mt-4 text-xs text-white/40">Ticket{tickets.length > 1 ? 's' : ''} sent to WhatsApp{guest.email ? ' & email' : ''}.</p>
        </motion.div>
      )}
    </div>
  );
}

function Summary({ subtotal, promo, coins, total }: { subtotal: number; promo: number; coins: number; total: number }) {
  return (
    <div className="space-y-1 text-sm">
      <Row label="Subtotal" value={inr(subtotal)} />
      {promo > 0 && <Row label="Promo discount" value={`−${inr(promo)}`} green />}
      {coins > 0 && <Row label="Coins redeemed" value={`−${inr(coins)}`} green />}
      <div className="my-1 h-px bg-white/10" />
      <div className="flex justify-between text-base font-semibold text-white">
        <span>Total</span>
        <span className="text-[#e3c98f]">{inr(total)}</span>
      </div>
    </div>
  );
}
function Row({ label, value, green }: { label: string; value: string; green?: boolean }) {
  return (
    <div className="flex justify-between text-white/60">
      <span>{label}</span>
      <span className={green ? 'text-green-400' : ''}>{value}</span>
    </div>
  );
}
