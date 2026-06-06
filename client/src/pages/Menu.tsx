import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, apiError } from '@/lib/api';
import type { MenuCategory, MenuItem } from '@/lib/types';
import { useCart } from '@/store/cart';
import { useTable } from '@/store/table';
import { inr } from '@/lib/format';
import { PageLoader, Badge, Stepper, Spinner } from '@/components/ui';
import { getSocket } from '@/lib/socket';

export default function Menu() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [happyHour, setHappyHour] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeCat, setActiveCat] = useState('');
  const [search, setSearch] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [bestOnly, setBestOnly] = useState(false);

  const cart = useCart();
  const table = useTable();

  useEffect(() => {
    api
      .get('/menu')
      .then((r) => {
        setCategories(r.data.categories);
        setHappyHour(r.data.happyHour);
        setActiveCat(r.data.categories[0]?.id ?? '');
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    return categories
      .map((c) => ({
        ...c,
        items: c.items.filter(
          (i) =>
            (!search || i.name.toLowerCase().includes(search.toLowerCase())) &&
            (!vegOnly || i.isVeg) &&
            (!bestOnly || i.isBestseller)
        ),
      }))
      .filter((c) => c.items.length > 0);
  }, [categories, search, vegOnly, bestOnly]);

  if (loading) return <PageLoader />;

  return (
    <div className="mx-auto max-w-3xl px-5 py-8 pb-28">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-4xl font-bold text-white">Menu</h1>
          {table.number ? (
            <p className="text-sm text-[#c8a96e]">Table {table.number}</p>
          ) : (
            <p className="text-sm text-white/40">Browsing — scan your table QR to order</p>
          )}
        </div>
        {happyHour && <Badge tone="gold">🍸 Happy Hour live!</Badge>}
      </div>

      {/* Search + filters */}
      <div className="sticky top-[57px] z-30 -mx-5 mt-4 bg-black/80 px-5 py-3 backdrop-blur-xl">
        <input className="input" placeholder="Search menu…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="mt-3 flex gap-2">
          <FilterChip on={vegOnly} onClick={() => setVegOnly((v) => !v)}>Veg only</FilterChip>
          <FilterChip on={bestOnly} onClick={() => setBestOnly((v) => !v)}>Bestsellers</FilterChip>
        </div>
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
          {categories.map((c) => (
            <a
              key={c.id}
              href={`#cat-${c.id}`}
              onClick={() => setActiveCat(c.id)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs ${activeCat === c.id ? 'border-[#c8a96e] text-[#e3c98f]' : 'border-white/10 text-white/60'}`}
            >
              {c.name}
            </a>
          ))}
        </div>
      </div>

      {/* Items */}
      <div className="mt-4 space-y-8">
        {filtered.map((c) => (
          <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-44">
            <h2 className="mb-3 font-display text-2xl text-white">{c.name}</h2>
            <div className="space-y-3">
              {c.items.map((i) => (
                <MenuRow key={i.id} item={i} onAdd={() => cart.add(i)} />
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Table requests */}
      {table.number && <TableRequests tableNumber={table.number} />}

      {/* Cart FAB */}
      {cart.count() > 0 && (
        <button onClick={() => cart.toggle(true)} className="btn-gold fixed bottom-20 left-1/2 z-40 -translate-x-1/2 shadow-2xl md:bottom-6">
          {cart.count()} item{cart.count() > 1 ? 's' : ''} · {inr(cart.total())} · View Cart
        </button>
      )}

      <CartDrawer />
    </div>
  );
}

function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`rounded-full border px-3 py-1 text-xs ${on ? 'border-[#c8a96e] bg-[#c8a96e]/10 text-[#e3c98f]' : 'border-white/10 text-white/60'}`}>
      {children}
    </button>
  );
}

function MenuRow({ item, onAdd }: { item: MenuItem; onAdd: () => void }) {
  return (
    <div className="card flex items-center gap-3 p-3">
      {item.photoUrl && !item.photoUrl.startsWith('data:') && (
        <img src={item.photoUrl} alt={item.name} className="h-20 w-20 rounded-lg object-cover" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {item.isVeg ? <span className="text-green-500">●</span> : <span className="text-red-500">●</span>}
          <p className="truncate font-medium text-white">{item.name}</p>
          {item.isBestseller && <Badge tone="gold">★</Badge>}
        </div>
        {item.description && <p className="truncate text-xs text-white/40">{item.description}</p>}
        <div className="mt-1 flex items-center gap-2">
          {item.happyHourActive ? (
            <>
              <span className="font-semibold text-[#e3c98f]">{inr(item.effectivePrice)}</span>
              <span className="text-xs text-white/30 line-through">{inr(item.price)}</span>
            </>
          ) : (
            <span className="font-semibold text-[#e3c98f]">{inr(item.price)}</span>
          )}
          {item.alcoholPercent ? <span className="text-[10px] text-white/30">{item.alcoholPercent}% ABV</span> : null}
        </div>
      </div>
      <button onClick={onAdd} className="btn-ghost px-4 py-1.5 text-sm">Add</button>
    </div>
  );
}

function CartDrawer() {
  const cart = useCart();
  const table = useTable();
  const [placing, setPlacing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [split, setSplit] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!table.number) return;
    const s = getSocket();
    s.emit('join', `table:${table.number}`);
    const handler = (p: { orderId: string; status: string }) => {
      if (p.orderId === orderId) setStatus(p.status);
    };
    s.on('order:status_update', handler);
    return () => { s.off('order:status_update', handler); };
  }, [table.number, orderId]);

  async function placeOrder(method: 'TAB' | 'CASH' | 'RAZORPAY') {
    if (!table.number) { setError('Scan your table QR to place an order'); return; }
    setPlacing(true);
    setError('');
    try {
      const { data } = await api.post('/orders', {
        tableNumber: table.number,
        items: cart.lines.map((l) => ({ menuItemId: l.item.id, quantity: l.quantity, instructions: l.instructions })),
        paymentMethod: method,
        splitCount: split,
      });
      setOrderId(data.id);
      setStatus(data.status);
      cart.clear();
    } catch (e) {
      setError(apiError(e, 'Could not place order'));
    } finally {
      setPlacing(false);
    }
  }

  const statusFlow = ['RECEIVED', 'PREPARING', 'READY', 'SERVED'];

  return (
    <AnimatePresence>
      {cart.open && (
        <motion.div className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => cart.toggle(false)}>
          <motion.div className="card max-h-[85vh] w-full overflow-y-auto rounded-b-none p-5" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-2xl text-white">Your Order</h2>
              <button onClick={() => cart.toggle(false)} className="text-white/40">✕</button>
            </div>

            {status ? (
              <div className="py-6 text-center">
                <p className="font-display text-xl text-white">Order {status === 'SERVED' ? 'Served 🎉' : 'Placed!'}</p>
                <div className="mt-5 flex items-center justify-between">
                  {statusFlow.map((s, i) => (
                    <div key={s} className="flex flex-1 flex-col items-center">
                      <div className={`flex h-8 w-8 items-center justify-center rounded-full text-xs ${statusFlow.indexOf(status) >= i ? 'bg-[#c8a96e] text-black' : 'bg-white/10 text-white/40'}`}>{i + 1}</div>
                      <span className="mt-1 text-[10px] text-white/50">{s}</span>
                    </div>
                  ))}
                </div>
                <button className="btn-ghost mt-6" onClick={() => { setStatus(null); cart.toggle(false); }}>Order More</button>
              </div>
            ) : cart.lines.length === 0 ? (
              <p className="py-10 text-center text-white/40">Your cart is empty</p>
            ) : (
              <>
                <div className="space-y-3">
                  {cart.lines.map((l) => (
                    <div key={l.item.id} className="flex items-center gap-3">
                      <div className="flex-1">
                        <p className="text-sm text-white">{l.item.name}</p>
                        <p className="text-xs text-[#e3c98f]">{inr(l.item.effectivePrice * l.quantity)}</p>
                        <input
                          className="mt-1 w-full rounded border border-white/10 bg-black/40 px-2 py-1 text-xs text-white/70"
                          placeholder="Special instructions…"
                          value={l.instructions ?? ''}
                          onChange={(e) => cart.setInstructions(l.item.id, e.target.value)}
                        />
                      </div>
                      <Stepper value={l.quantity} onChange={(v) => cart.setQty(l.item.id, v)} />
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex items-center justify-between text-sm text-white/60">
                  <span>Split bill between</span>
                  <Stepper value={split} onChange={(v) => setSplit(Math.max(1, v))} min={1} max={20} />
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-4">
                  <span className="text-white/60">Total {split > 1 && `(${inr(Math.ceil(cart.total() / split))}/person)`}</span>
                  <span className="font-display text-2xl text-[#e3c98f]">{inr(cart.total())}</span>
                </div>

                {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
                {!table.number && <p className="mt-2 text-xs text-amber-400">Scan your table QR to place the order.</p>}

                <div className="mt-4 grid grid-cols-3 gap-2">
                  <button className="btn-ghost text-sm" disabled={placing || !table.number} onClick={() => placeOrder('TAB')}>Add to Tab</button>
                  <button className="btn-ghost text-sm" disabled={placing || !table.number} onClick={() => placeOrder('CASH')}>Cash</button>
                  <button className="btn-gold text-sm" disabled={placing || !table.number} onClick={() => placeOrder('RAZORPAY')}>{placing ? <Spinner /> : 'Pay Now'}</button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function TableRequests({ tableNumber }: { tableNumber: string }) {
  const [sent, setSent] = useState('');
  const [song, setSong] = useState('');

  async function req(type: string, message?: string) {
    try {
      const path = type === 'CALL_WAITER' ? '/requests/waiter' : type === 'REQUEST_BILL' ? '/requests/bill' : '/requests/custom';
      await api.post(path, { tableNumber, type: ['CALL_WAITER', 'REQUEST_BILL'].includes(type) ? undefined : type, message });
      setSent(type);
      setTimeout(() => setSent(''), 2000);
    } catch { /* ignore */ }
  }

  return (
    <section className="mt-10">
      <h2 className="mb-3 font-display text-2xl text-white">Need Something?</h2>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-ghost text-sm" onClick={() => req('CALL_WAITER')}>{sent === 'CALL_WAITER' ? 'Waiter coming ✓' : 'Call Waiter'}</button>
        <button className="btn-ghost text-sm" onClick={() => req('REQUEST_BILL')}>{sent === 'REQUEST_BILL' ? 'Requested ✓' : 'Request Bill'}</button>
        <button className="btn-ghost text-sm" onClick={() => req('SHISHA_REFILL')}>{sent === 'SHISHA_REFILL' ? 'On its way ✓' : 'Shisha Refill'}</button>
        <button className="btn-ghost text-sm" onClick={() => req('WATER_REFILL')}>{sent === 'WATER_REFILL' ? 'On its way ✓' : 'Water Refill'}</button>
      </div>
      <div className="mt-3 flex gap-2">
        <input className="input" placeholder="Request a song for the DJ…" value={song} onChange={(e) => setSong(e.target.value)} />
        <button className="btn-ghost" onClick={() => { req('MUSIC_REQUEST', song); setSong(''); }} disabled={!song}>Send</button>
      </div>
    </section>
  );
}
