import { useEffect, useRef, useState } from 'react';
import { api, apiError } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { getSocket } from '@/lib/socket';
import { inr } from '@/lib/format';
import dayjs from 'dayjs';
import { Badge, Spinner } from '@/components/ui';

const REQ_LABEL: Record<string, string> = {
  CALL_WAITER: '🙋 Call Waiter', REQUEST_BILL: '🧾 Request Bill', SHISHA_REFILL: '💨 Shisha Refill',
  WATER_REFILL: '💧 Water Refill', MUSIC_REQUEST: '🎵 Song Request', CUSTOM: '✏️ Request',
};

export default function Staff() {
  const { user } = useAuth();
  const role = user?.role ?? 'GUEST';
  const isAll = ['ADMIN', 'MANAGER'].includes(role);
  const [tab, setTab] = useState<'waiter' | 'bartender' | 'bouncer'>(
    role === 'BARTENDER' ? 'bartender' : role === 'BOUNCER' ? 'bouncer' : 'waiter'
  );

  const tabs: { key: typeof tab; label: string; show: boolean }[] = [
    { key: 'waiter', label: 'Waiter', show: isAll || role === 'WAITER' },
    { key: 'bartender', label: 'Bartender', show: isAll || role === 'BARTENDER' },
    { key: 'bouncer', label: 'Entry / Bouncer', show: isAll || role === 'BOUNCER' },
  ];

  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <h1 className="font-display text-3xl font-bold text-white">Staff Panel</h1>
      <div className="mt-4 flex gap-2 border-b border-white/10 pb-2">
        {tabs.filter((t) => t.show).map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`rounded-full px-4 py-1.5 text-sm ${tab === t.key ? 'bg-[#c8a96e] text-black' : 'text-white/60'}`}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {tab === 'waiter' && <WaiterView />}
        {tab === 'bartender' && <BartenderView />}
        {tab === 'bouncer' && <BouncerView />}
      </div>
    </div>
  );
}

function WaiterView() {
  const [requests, setRequests] = useState<any[]>([]);

  function load() {
    api.get('/requests/active').then((r) => setRequests(r.data)).catch(() => {});
  }
  useEffect(() => {
    load();
    const s = getSocket();
    s.emit('join', 'staff:waiter');
    s.on('request:new', load);
    return () => { s.off('request:new', load); };
  }, []);

  async function resolve(id: string) {
    await api.patch(`/requests/${id}`, { status: 'RESOLVED' });
    load();
  }

  return (
    <div>
      <h2 className="mb-3 font-display text-xl text-white">Incoming Requests ({requests.length})</h2>
      <div className="space-y-2">
        {requests.length === 0 && <p className="text-sm text-white/40">No active requests 🎉</p>}
        {requests.map((r) => (
          <div key={r.id} className="card flex items-center justify-between p-4">
            <div>
              <p className="text-white">{REQ_LABEL[r.type] ?? r.type} — <b>Table {r.table?.number}</b></p>
              {r.message && <p className="text-sm text-white/50">"{r.message}"</p>}
              <p className="text-xs text-white/30">{dayjs(r.createdAt).format('h:mm A')}</p>
            </div>
            <button className="btn-gold px-4 py-1.5 text-sm" onClick={() => resolve(r.id)}>Resolve</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function BartenderView() {
  const [orders, setOrders] = useState<any[]>([]);

  function load() {
    api.get('/orders/queue').then((r) => setOrders(r.data)).catch(() => {});
  }
  useEffect(() => {
    load();
    const s = getSocket();
    s.emit('join', 'staff:bartender');
    s.on('order:placed', load);
    return () => { s.off('order:placed', load); };
  }, []);

  async function setStatus(id: string, status: string) {
    await api.patch(`/orders/${id}/status`, { status });
    load();
  }

  const next: Record<string, string> = { RECEIVED: 'PREPARING', PREPARING: 'READY', READY: 'SERVED' };

  return (
    <div>
      <h2 className="mb-3 font-display text-xl text-white">Order Queue ({orders.length})</h2>
      <div className="space-y-3">
        {orders.length === 0 && <p className="text-sm text-white/40">No pending orders.</p>}
        {orders.map((o) => (
          <div key={o.id} className="card p-4">
            <div className="flex items-center justify-between">
              <p className="font-medium text-white">Table {o.table?.number}</p>
              <Badge tone={o.status === 'READY' ? 'green' : 'gold'}>{o.status}</Badge>
            </div>
            <ul className="mt-2 space-y-1 text-sm text-white/70">
              {o.items.map((it: any) => (
                <li key={it.id}>{it.quantity}× {it.name}{it.instructions && <span className="text-white/40"> — {it.instructions}</span>}</li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between">
              <span className="text-sm text-[#e3c98f]">{inr(o.total)}</span>
              {next[o.status] && (
                <button className="btn-gold px-4 py-1.5 text-sm" onClick={() => setStatus(o.id, next[o.status])}>
                  Mark {next[o.status]}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BouncerView() {
  const [token, setToken] = useState('');
  const [result, setResult] = useState<any>(null);
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const s = getSocket();
    s.emit('join', 'staff:admin');
  }, []);

  async function validate(tok: string) {
    setLoading(true);
    try {
      const { data } = await api.post('/tickets/scan', { token: tok });
      setResult({ ok: true, ...data });
    } catch (e: any) {
      setResult({ ok: false, ...(e?.response?.data ?? { reason: apiError(e) }) });
    } finally {
      setLoading(false);
    }
  }

  async function startCamera() {
    if (!('BarcodeDetector' in window)) {
      alert('Live camera scanning is not supported in this browser. Paste the ticket token below instead.');
      return;
    }
    setScanning(true);
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
    }
    // @ts-ignore
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    const tick = async () => {
      if (!videoRef.current || !scanning) return;
      try {
        const codes = await detector.detect(videoRef.current);
        if (codes.length) {
          stopCamera(stream);
          validate(codes[0].rawValue);
          return;
        }
      } catch { /* ignore */ }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function stopCamera(stream?: MediaStream) {
    setScanning(false);
    const s = stream ?? (videoRef.current?.srcObject as MediaStream | null);
    s?.getTracks().forEach((t) => t.stop());
  }

  return (
    <div>
      <h2 className="mb-3 font-display text-xl text-white">Ticket Scanner</h2>

      {scanning ? (
        <div className="card overflow-hidden p-0">
          <video ref={videoRef} className="aspect-square w-full object-cover" />
          <button className="btn-ghost m-3" onClick={() => stopCamera()}>Stop</button>
        </div>
      ) : (
        <button className="btn-gold w-full" onClick={startCamera}>📷 Scan QR with Camera</button>
      )}

      <div className="mt-4">
        <p className="mb-2 text-xs text-white/40">Or paste ticket token manually</p>
        <textarea className="input" rows={2} value={token} onChange={(e) => setToken(e.target.value)} placeholder="eyJ…" />
        <button className="btn-ghost mt-2 w-full" onClick={() => validate(token)} disabled={!token || loading}>
          {loading ? <Spinner /> : 'Validate'}
        </button>
      </div>

      {result && (
        <div className={`card mt-5 border-2 p-5 text-center ${result.ok ? 'border-green-500' : 'border-red-500'}`}>
          <p className={`font-display text-2xl ${result.ok ? 'text-green-400' : 'text-red-400'}`}>
            {result.ok ? '✓ Valid Entry' : result.reason === 'ALREADY_USED' ? '✕ Already Used' : '✕ Invalid'}
          </p>
          {result.guestName && (
            <div className="mt-3 text-left">
              <p className="text-white"><b>{result.guestName}</b></p>
              <p className="text-sm text-white/60">{result.tierName} · {result.eventName}</p>
              {result.inclusions?.length > 0 && <p className="text-sm text-[#c8a96e]">Includes: {result.inclusions.join(', ')}</p>}
              <p className="text-xs text-white/40">Ref {result.reference}</p>
              {result.checkedInAt && <p className="text-xs text-amber-400">Checked in {dayjs(result.checkedInAt).format('h:mm A')}</p>}
            </div>
          )}
          <button className="btn-ghost mt-4" onClick={() => { setResult(null); setToken(''); }}>Scan Next</button>
        </div>
      )}
    </div>
  );
}
