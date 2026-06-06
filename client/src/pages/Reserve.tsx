import { useState } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import dayjs from 'dayjs';
import { api, apiError } from '@/lib/api';
import { payAndVerify } from '@/lib/razorpay';
import { useAuth } from '@/store/auth';
import { inr } from '@/lib/format';
import { Spinner, Badge } from '@/components/ui';

const SLOTS = ['19:00', '20:00', '21:00', '22:00', '23:00'];
const OCCASIONS = ['CASUAL', 'BIRTHDAY', 'ANNIVERSARY', 'CORPORATE', 'DATE_NIGHT', 'BACHELOR'] as const;
const OCC_LABEL: Record<string, string> = {
  CASUAL: 'Just Chilling', BIRTHDAY: 'Birthday', ANNIVERSARY: 'Anniversary',
  CORPORATE: 'Corporate', DATE_NIGHT: 'Date Night', BACHELOR: 'Bachelor',
};
const ADDONS = ['Cake', 'Decoration', 'Balloon setup'];
const TYPE_LABEL: Record<string, string> = { REGULAR: 'Regular', BAR_SEATING: 'Bar Seating', TERRACE: 'Terrace', VIP: 'VIP' };

const next30 = Array.from({ length: 30 }, (_, i) => dayjs().add(i, 'day'));

export default function Reserve() {
  const { user } = useAuth();
  const [date, setDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [slot, setSlot] = useState('21:00');
  const [partySize, setPartySize] = useState(2);
  const [occasion, setOccasion] = useState<string>('CASUAL');
  const [addOns, setAddOns] = useState<string[]>([]);
  const [special, setSpecial] = useState('');
  const [tableType, setTableType] = useState('REGULAR');

  const [avail, setAvail] = useState<{ types: { type: string; available: number }[]; weekend: boolean } | null>(null);
  const [guest, setGuest] = useState({ name: user?.name ?? '', phone: user?.phone ?? '', email: user?.email ?? '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ reference: string } | null>(null);

  async function checkAvailability() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/reservations/availability', { params: { date, timeSlot: slot, partySize } });
      setAvail(data);
    } catch (e) {
      setError(apiError(e));
    } finally {
      setLoading(false);
    }
  }

  async function reserve() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/reservations', {
        guestName: guest.name, guestPhone: guest.phone, guestEmail: guest.email || undefined,
        date, timeSlot: slot, partySize, occasion, tableType, specialRequest: special || undefined, addOns,
      });
      if (data.requiresPayment) {
        const res = await payAndVerify({ paymentId: data.payment.paymentId, order: data.payment.order, name: guest.name, contact: guest.phone, email: guest.email });
        if (!res.success) throw new Error('Payment failed');
      }
      setDone({ reference: data.reservation.reference });
      confetti({ particleCount: 140, spread: 80, colors: ['#c8a96e', '#8b0000', '#fff'] });
    } catch (e) {
      setError(apiError(e, 'Could not reserve'));
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="mx-auto max-w-md px-5 py-16 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-500/20 text-3xl">✨</div>
        <h2 className="font-display text-3xl text-white">Table Reserved!</h2>
        <p className="mt-2 text-white/50">Your reference</p>
        <p className="text-2xl font-bold text-[#e3c98f]">{done.reference}</p>
        <p className="mt-4 text-sm text-white/50">Confirmation sent via WhatsApp{guest.email ? ' & email' : ''}. Show your reference at check-in.</p>
        <a className="btn-gold mt-6 inline-flex" href="/">Back Home</a>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      <h1 className="font-display text-4xl font-bold text-white">Reserve a Table</h1>
      <p className="text-white/40">Pick your night at F Bar by FTV, Koregaon Park</p>
      {error && <p className="mt-4 rounded-lg bg-red-500/10 px-4 py-2 text-sm text-red-300">{error}</p>}

      {/* Date */}
      <section className="mt-6">
        <label className="mb-2 block text-sm text-white/60">Date</label>
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-2">
          {next30.map((d) => {
            const v = d.format('YYYY-MM-DD');
            return (
              <button key={v} onClick={() => setDate(v)} className={`flex w-16 shrink-0 flex-col items-center rounded-xl border py-2 ${date === v ? 'border-[#c8a96e] bg-[#c8a96e]/10' : 'border-white/10'}`}>
                <span className="text-[11px] text-white/40">{d.format('ddd')}</span>
                <span className="text-lg font-semibold text-white">{d.format('D')}</span>
                <span className="text-[10px] text-white/40">{d.format('MMM')}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Slot + party */}
      <section className="mt-6 grid grid-cols-2 gap-4">
        <div>
          <label className="mb-2 block text-sm text-white/60">Time</label>
          <div className="flex flex-wrap gap-2">
            {SLOTS.map((s) => (
              <button key={s} onClick={() => setSlot(s)} className={`rounded-lg border px-3 py-2 text-sm ${slot === s ? 'border-[#c8a96e] bg-[#c8a96e]/10 text-[#e3c98f]' : 'border-white/10 text-white/60'}`}>
                {dayjs(`2020-01-01 ${s}`).format('h A')}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="mb-2 block text-sm text-white/60">Party size</label>
          <select className="input" value={partySize} onChange={(e) => setPartySize(Number(e.target.value))}>
            {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n} {n === 20 ? '+' : ''} guest{n > 1 ? 's' : ''}</option>
            ))}
          </select>
        </div>
      </section>

      {/* Occasion */}
      <section className="mt-6">
        <label className="mb-2 block text-sm text-white/60">Occasion</label>
        <div className="flex flex-wrap gap-2">
          {OCCASIONS.map((o) => (
            <button key={o} onClick={() => setOccasion(o)} className={`rounded-full border px-4 py-1.5 text-sm ${occasion === o ? 'border-[#c8a96e] bg-[#c8a96e]/10 text-[#e3c98f]' : 'border-white/10 text-white/60'}`}>
              {OCC_LABEL[o]}
            </button>
          ))}
        </div>
      </section>

      {/* Add-ons */}
      <section className="mt-6">
        <label className="mb-2 block text-sm text-white/60">Add-ons (extra charge at venue)</label>
        <div className="flex flex-wrap gap-2">
          {ADDONS.map((a) => {
            const on = addOns.includes(a);
            return (
              <button key={a} onClick={() => setAddOns((p) => on ? p.filter((x) => x !== a) : [...p, a])} className={`rounded-full border px-4 py-1.5 text-sm ${on ? 'border-[#c8a96e] bg-[#c8a96e]/10 text-[#e3c98f]' : 'border-white/10 text-white/60'}`}>
                {a}
              </button>
            );
          })}
        </div>
      </section>

      <textarea className="input mt-6" placeholder="Special requests" value={special} onChange={(e) => setSpecial(e.target.value)} />

      <button className="btn-ghost mt-4 w-full" onClick={checkAvailability} disabled={loading}>
        {loading ? <Spinner /> : 'Check Availability'}
      </button>

      {/* Availability */}
      {avail && (
        <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-6">
          {avail.weekend && <Badge tone="gold">Weekend — ₹500 refundable deposit applies</Badge>}
          <div className="mt-3 grid grid-cols-2 gap-3">
            {avail.types.map((t) => (
              <button
                key={t.type}
                disabled={t.available === 0}
                onClick={() => setTableType(t.type)}
                className={`card p-4 text-left transition ${tableType === t.type ? 'ring-2 ring-[#c8a96e]' : ''} ${t.available === 0 ? 'opacity-40' : ''}`}
              >
                <p className="font-medium text-white">{TYPE_LABEL[t.type]}</p>
                <p className="text-sm text-white/40">{t.available > 0 ? `${t.available} available` : 'Unavailable'}</p>
              </button>
            ))}
          </div>

          <div className="mt-6 space-y-3">
            <input className="input" placeholder="Full name" value={guest.name} onChange={(e) => setGuest({ ...guest, name: e.target.value })} />
            <input className="input" placeholder="Phone (+91…)" value={guest.phone} onChange={(e) => setGuest({ ...guest, phone: e.target.value })} />
            <input className="input" placeholder="Email (optional)" value={guest.email} onChange={(e) => setGuest({ ...guest, email: e.target.value })} />
          </div>

          <button className="btn-gold mt-4 w-full" onClick={reserve} disabled={loading || !guest.name || guest.phone.length < 8}>
            {loading ? <Spinner /> : avail.weekend ? `Reserve & Pay ${inr(500)} Deposit` : 'Confirm Reservation'}
          </button>
        </motion.section>
      )}
    </div>
  );
}
