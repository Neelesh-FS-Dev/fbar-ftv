import { useEffect, useState } from 'react';
import { api, apiError } from '@/lib/api';
import { inr, fmtDateTime } from '@/lib/format';
import dayjs from 'dayjs';
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts';
import { Spinner, Badge } from '@/components/ui';

const TABS = ['Dashboard', 'Events', 'Menu', 'Reservations', 'Analytics', 'CRM'] as const;
type Tab = (typeof TABS)[number];

export default function Admin() {
  const [tab, setTab] = useState<Tab>('Dashboard');
  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <h1 className="font-display text-3xl font-bold text-white">Admin</h1>
      <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto border-b border-white/10 pb-2">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`shrink-0 rounded-full px-4 py-1.5 text-sm ${tab === t ? 'bg-[#c8a96e] text-black' : 'text-white/60'}`}>
            {t}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {tab === 'Dashboard' && <Dashboard />}
        {tab === 'Events' && <Events />}
        {tab === 'Menu' && <MenuAdmin />}
        {tab === 'Reservations' && <Reservations />}
        {tab === 'Analytics' && <Analytics />}
        {tab === 'CRM' && <Crm />}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card p-4">
      <p className="text-xs uppercase tracking-widest text-white/40">{label}</p>
      <p className="mt-1 font-display text-2xl text-[#e3c98f]">{value}</p>
    </div>
  );
}

function Dashboard() {
  const [data, setData] = useState<any>(null);
  useEffect(() => { api.get('/admin/dashboard').then((r) => setData(r.data)); }, []);
  if (!data) return <Spinner />;
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Revenue Today" value={inr(data.revenueToday)} />
        <Stat label="Active Tables" value={data.activeTables} />
        <Stat label="Tickets Scanned" value={data.ticketsScanned} />
        <Stat label="Orders Today" value={data.ordersToday} />
      </div>
      <h2 className="mb-3 mt-8 font-display text-xl text-white">Live Requests</h2>
      <div className="space-y-2">
        {data.liveRequests.length === 0 && <p className="text-sm text-white/40">All clear.</p>}
        {data.liveRequests.map((r: any) => (
          <div key={r.id} className="card flex justify-between p-3 text-sm">
            <span className="text-white">{r.type} — Table {r.table?.number}</span>
            <span className="text-white/40">{dayjs(r.createdAt).format('h:mm A')}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Events() {
  const [events, setEvents] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', startsAt: '', flyerUrl: '', performerName: '', category: 'DJ_NIGHT', description: '', dressCode: 'Smart Casual' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function load() { api.get('/admin/events').then((r) => setEvents(r.data)); }
  useEffect(load, []);

  async function create() {
    setSaving(true); setError('');
    try {
      await api.post('/admin/events', {
        ...form,
        status: 'PUBLISHED',
        startsAt: new Date(form.startsAt).toISOString(),
        tiers: [
          { name: 'General Entry', type: 'GENERAL', price: 500, quantity: 200, inclusions: ['1 drink'] },
          { name: 'Couple Entry', type: 'COUPLE', price: 800, quantity: 80, inclusions: ['2 drinks'] },
          { name: 'VIP Table', type: 'VIP_TABLE', price: 1000, quantity: 6, minSpend: 5000, inclusions: ['Bottle'] },
        ],
      });
      setShowForm(false);
      setForm({ name: '', startsAt: '', flyerUrl: '', performerName: '', category: 'DJ_NIGHT', description: '', dressCode: 'Smart Casual' });
      load();
    } catch (e) { setError(apiError(e)); } finally { setSaving(false); }
  }

  async function remind(id: string) {
    const { data } = await api.post(`/admin/events/${id}/remind`);
    alert(`Reminders sent to ${data.sent} ticket holders`);
  }

  return (
    <div>
      <div className="mb-4 flex justify-between">
        <h2 className="font-display text-xl text-white">Events</h2>
        <button className="btn-gold px-4 py-1.5 text-sm" onClick={() => setShowForm((s) => !s)}>{showForm ? 'Cancel' : '+ New Event'}</button>
      </div>

      {showForm && (
        <div className="card mb-6 space-y-3 p-5">
          {error && <p className="text-sm text-red-400">{error}</p>}
          <input className="input" placeholder="Event name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <label className="block text-xs text-white/40">Starts at</label>
          <input className="input" type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
          <input className="input" placeholder="Performer / DJ name" value={form.performerName} onChange={(e) => setForm({ ...form, performerName: e.target.value })} />
          <input className="input" placeholder="Flyer image URL" value={form.flyerUrl} onChange={(e) => setForm({ ...form, flyerUrl: e.target.value })} />
          <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {['DJ_NIGHT', 'LADIES_NIGHT', 'THEME_PARTY', 'LIVE_MUSIC', 'SPECIAL'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <textarea className="input" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <p className="text-xs text-white/40">Default tiers (General / Couple / VIP) will be created — edit later.</p>
          <button className="btn-gold w-full" onClick={create} disabled={saving || !form.name || !form.startsAt}>{saving ? <Spinner /> : 'Create Event'}</button>
        </div>
      )}

      <div className="space-y-3">
        {events.map((e) => {
          const sold = e.tiers.reduce((s: number, t: any) => s + t.sold, 0);
          const cap = e.tiers.reduce((s: number, t: any) => s + t.quantity, 0);
          return (
            <div key={e.id} className="card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-white">{e.name}</p>
                  <p className="text-xs text-white/40">{fmtDateTime(e.startsAt)} · {e.status}</p>
                </div>
                <Badge tone={e.status === 'PUBLISHED' ? 'green' : 'default'}>{e.status}</Badge>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-gradient-to-r from-[#c8a96e] to-[#e3c98f]" style={{ width: `${cap ? (sold / cap) * 100 : 0}%` }} />
              </div>
              <p className="mt-1 text-xs text-white/40">{sold}/{cap} sold</p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <a className="btn-ghost px-3 py-1" href={`/api/admin/events/${e.id}/guestlist.csv`} target="_blank" rel="noreferrer">Export CSV</a>
                <button className="btn-ghost px-3 py-1" onClick={() => remind(e.id)}>Send Reminder</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MenuAdmin() {
  const [cats, setCats] = useState<any[]>([]);
  function load() { api.get('/menu').then((r) => setCats(r.data.categories)); }
  useEffect(load, []);

  async function toggle(id: string, available: boolean) {
    await api.patch(`/menu/items/${id}/availability`, { available: !available });
    load();
  }

  return (
    <div className="space-y-6">
      {cats.map((c) => (
        <div key={c.id}>
          <h3 className="mb-2 font-display text-lg text-white">{c.name}</h3>
          <div className="space-y-2">
            {c.items.map((i: any) => (
              <div key={i.id} className="card flex items-center justify-between p-3">
                <div>
                  <p className="text-white">{i.name} {i.isBestseller && '★'}</p>
                  <p className="text-xs text-[#e3c98f]">{inr(i.price)}{i.happyHourPrice ? ` · HH ${inr(i.happyHourPrice)}` : ''}</p>
                </div>
                <button onClick={() => toggle(i.id, i.available)} className={`rounded-full px-3 py-1 text-xs ${i.available ? 'bg-green-500/20 text-green-300' : 'bg-red-500/20 text-red-300'}`}>
                  {i.available ? 'Available' : '86 / Unavailable'}
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Reservations() {
  const [list, setList] = useState<any[]>([]);
  function load() { api.get('/admin/reservations').then((r) => setList(r.data)); }
  useEffect(load, []);
  async function setStatus(id: string, status: string) {
    await api.patch(`/admin/reservations/${id}`, { status });
    load();
  }
  return (
    <div className="space-y-2">
      {list.length === 0 && <p className="text-sm text-white/40">No reservations.</p>}
      {list.map((r) => (
        <div key={r.id} className="card flex items-center justify-between p-4">
          <div>
            <p className="text-white">{r.guestName} · {r.partySize} guests</p>
            <p className="text-xs text-white/40">{dayjs(r.date).format('MMM D')} {r.timeSlot} · {r.tableType} · {r.occasion}</p>
            {r.specialRequest && <p className="text-xs text-[#c8a96e]">"{r.specialRequest}"</p>}
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={r.status === 'CONFIRMED' ? 'green' : r.status === 'REJECTED' ? 'red' : 'gold'}>{r.status}</Badge>
            {r.status === 'PENDING' && (
              <>
                <button className="rounded-full bg-green-500/20 px-3 py-1 text-xs text-green-300" onClick={() => setStatus(r.id, 'CONFIRMED')}>Approve</button>
                <button className="rounded-full bg-red-500/20 px-3 py-1 text-xs text-red-300" onClick={() => setStatus(r.id, 'REJECTED')}>Reject</button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function Analytics() {
  const [revenue, setRevenue] = useState<any>(null);
  const [top, setTop] = useState<any[]>([]);
  const [peak, setPeak] = useState<any[]>([]);
  const [loyalty, setLoyalty] = useState<any>(null);

  useEffect(() => {
    api.get('/admin/analytics/revenue', { params: { period: 'month' } }).then((r) => setRevenue(r.data));
    api.get('/admin/analytics/top-items').then((r) => setTop(r.data));
    api.get('/admin/analytics/peak-hours').then((r) => setPeak(r.data));
    api.get('/admin/analytics/loyalty').then((r) => setLoyalty(r.data));
  }, []);

  return (
    <div className="space-y-8">
      <div className="card p-5">
        <h3 className="mb-3 font-display text-lg text-white">Revenue (30 days) · {revenue ? inr(revenue.total) : '…'}</h3>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={revenue?.series ?? []}>
            <defs>
              <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#c8a96e" stopOpacity={0.6} />
                <stop offset="100%" stopColor="#c8a96e" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#222" />
            <XAxis dataKey="date" stroke="#666" fontSize={11} tickFormatter={(d) => dayjs(d).format('M/D')} />
            <YAxis stroke="#666" fontSize={11} />
            <Tooltip contentStyle={{ background: '#161616', border: '1px solid #333' }} formatter={(v) => inr(Number(v))} />
            <Area type="monotone" dataKey="amount" stroke="#c8a96e" fill="url(#g)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="card p-5">
          <h3 className="mb-3 font-display text-lg text-white">Top Items</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={top} layout="vertical">
              <XAxis type="number" stroke="#666" fontSize={11} />
              <YAxis type="category" dataKey="name" stroke="#666" fontSize={10} width={90} />
              <Tooltip contentStyle={{ background: '#161616', border: '1px solid #333' }} />
              <Bar dataKey="quantity" fill="#c8a96e" radius={4} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h3 className="mb-3 font-display text-lg text-white">Peak Hours</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={peak}>
              <XAxis dataKey="hour" stroke="#666" fontSize={11} />
              <YAxis stroke="#666" fontSize={11} />
              <Tooltip contentStyle={{ background: '#161616', border: '1px solid #333' }} />
              <Bar dataKey="count" fill="#8b0000" radius={4} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {loyalty && (
        <div className="card p-5">
          <h3 className="mb-3 font-display text-lg text-white">Loyalty Members · {loyalty.total}</h3>
          <div className="flex flex-wrap gap-4">
            {loyalty.byTier.map((t: any) => (
              <div key={t.tier} className="text-center">
                <p className="font-display text-2xl text-[#e3c98f]">{t.count}</p>
                <p className="text-xs text-white/40">{t.tier}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Crm() {
  const [segment, setSegment] = useState('all');
  const [customers, setCustomers] = useState<any[]>([]);
  const [channel, setChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentMsg, setSentMsg] = useState('');

  function load() { api.get('/admin/crm/customers', { params: { segment } }).then((r) => setCustomers(r.data)); }
  useEffect(load, [segment]);

  async function broadcast() {
    setSending(true);
    try {
      const { data } = await api.post('/admin/crm/broadcast', { channel, segment, message });
      setSentMsg(`Sent to ${data.sent} customers`);
      setMessage('');
    } catch (e) { setSentMsg(apiError(e)); } finally { setSending(false); }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        {['all', 'birthday', 'inactive', 'gold', 'platinum'].map((s) => (
          <button key={s} onClick={() => setSegment(s)} className={`rounded-full border px-4 py-1.5 text-sm ${segment === s ? 'border-[#c8a96e] bg-[#c8a96e]/10 text-[#e3c98f]' : 'border-white/10 text-white/60'}`}>
            {s === 'inactive' ? 'Not visited 30d+' : s === 'birthday' ? 'Birthdays' : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      <div className="card mb-6 space-y-3 p-5">
        <h3 className="font-display text-lg text-white">Broadcast Campaign</h3>
        <div className="flex gap-2">
          {(['whatsapp', 'email'] as const).map((c) => (
            <button key={c} onClick={() => setChannel(c)} className={`rounded-full px-4 py-1.5 text-sm ${channel === c ? 'bg-[#c8a96e] text-black' : 'border border-white/10 text-white/60'}`}>{c}</button>
          ))}
        </div>
        <textarea className="input" placeholder="Message to send…" value={message} onChange={(e) => setMessage(e.target.value)} />
        <button className="btn-gold w-full" onClick={broadcast} disabled={sending || !message}>{sending ? <Spinner /> : `Send to ${segment} via ${channel}`}</button>
        {sentMsg && <p className="text-sm text-green-400">{sentMsg}</p>}
      </div>

      <h3 className="mb-2 font-display text-lg text-white">Customers ({customers.length})</h3>
      <div className="space-y-2">
        {customers.slice(0, 50).map((c) => (
          <div key={c.id} className="card flex items-center justify-between p-3 text-sm">
            <div>
              <p className="text-white">{c.name ?? 'Guest'} · {c.phone}</p>
              <p className="text-xs text-white/40">{c.tier} · {c.coins} coins</p>
            </div>
            <Badge tone="gold">{c.tier}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
}
