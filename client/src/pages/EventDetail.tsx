import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '@/lib/api';
import type { EventDetail as TEventDetail } from '@/lib/types';
import { fmtDateLong, fmtTime, categoryLabel, inr } from '@/lib/format';
import { PageLoader, Badge } from '@/components/ui';

function googleCalUrl(e: TEventDetail) {
  const start = new Date(e.startsAt);
  const end = e.endsAt ? new Date(e.endsAt) : new Date(start.getTime() + 4 * 3600 * 1000);
  const f = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.name,
    dates: `${f(start)}/${f(end)}`,
    details: e.description ?? '',
    location: 'F Bar by FTV, Koregaon Park, Pune',
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

export default function EventDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState<TEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/events/${id}`)
      .then((r) => setEvent(r.data))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <PageLoader />;
  if (!event) return <div className="p-20 text-center text-white/50">Event not found.</div>;

  const shareUrl = window.location.href;
  function share(channel: 'whatsapp' | 'copy') {
    if (channel === 'whatsapp') {
      window.open(`https://wa.me/?text=${encodeURIComponent(`Join me at ${event!.name}! ${shareUrl}`)}`, '_blank');
    } else {
      navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }

  return (
    <div>
      {/* Hero flyer */}
      <div className="relative h-[60vh] w-full overflow-hidden">
        <img src={event.flyerUrl ?? ''} alt={event.name} className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 mx-auto max-w-4xl px-5 pb-8">
          <div className="mb-3 flex flex-wrap gap-2">
            <Badge tone="gold">{categoryLabel[event.category] ?? event.category}</Badge>
            <Badge tone="red">{event.ageRestriction}+</Badge>
            {event.sellingFast && <Badge tone="red">Selling Fast 🔥</Badge>}
            {event.soldOut && <Badge tone="red">Sold Out</Badge>}
          </div>
          <h1 className="font-display text-4xl font-extrabold text-white sm:text-5xl">{event.name}</h1>
          <p className="mt-2 text-lg text-[#e3c98f]">
            {fmtDateLong(event.startsAt)} · Doors {event.doorsOpenAt ? fmtTime(event.doorsOpenAt) : fmtTime(event.startsAt)}
          </p>
        </div>
      </div>

      <div className="mx-auto grid max-w-4xl gap-8 px-5 py-10 lg:grid-cols-[1fr_360px]">
        {/* Left column */}
        <div className="space-y-8">
          {event.description && (
            <section>
              <h2 className="mb-2 font-display text-2xl text-white">About</h2>
              <p className="leading-relaxed text-white/70">{event.description}</p>
            </section>
          )}

          {event.performerName && (
            <section className="card flex items-center gap-4 p-5">
              {event.performerPhoto && (
                <img src={event.performerPhoto} alt={event.performerName} className="h-20 w-20 rounded-full object-cover" />
              )}
              <div>
                <p className="text-xs uppercase tracking-widest text-[#c8a96e]">Performing</p>
                <h3 className="font-display text-xl text-white">{event.performerName}</h3>
                <p className="text-sm text-white/50">{event.performerBio}</p>
              </div>
            </section>
          )}

          <section className="grid grid-cols-2 gap-4">
            <div className="card p-4">
              <p className="text-xs uppercase tracking-widest text-white/40">Dress Code</p>
              <p className="mt-1 text-white">{event.dressCode ?? 'Smart Casual'}</p>
              <p className="text-xs text-white/40">{event.dressCodeStrict ? 'Strictly enforced' : 'Suggested'}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs uppercase tracking-widest text-white/40">Venue</p>
              <p className="mt-1 text-white">F Bar by FTV</p>
              <p className="text-xs text-white/40">Koregaon Park, Pune</p>
            </div>
          </section>

          {/* Share + calendar */}
          <div className="flex flex-wrap gap-3">
            <button onClick={() => share('whatsapp')} className="btn-ghost text-sm">
              Share on WhatsApp
            </button>
            <button onClick={() => share('copy')} className="btn-ghost text-sm">
              {copied ? 'Link Copied ✓' : 'Copy Link'}
            </button>
            <a href={googleCalUrl(event)} target="_blank" rel="noreferrer" className="btn-ghost text-sm">
              Add to Calendar
            </a>
          </div>
        </div>

        {/* Right column — tickets */}
        <aside className="space-y-3">
          <div className="card sticky top-20 p-5">
            <h3 className="mb-4 font-display text-xl text-white">Tickets</h3>
            <div className="space-y-3">
              {event.tiers.map((t) => {
                const remaining = t.remaining ?? t.quantity - t.sold;
                const soldOut = t.soldOut ?? remaining <= 0;
                return (
                  <div
                    key={t.id}
                    className={`rounded-xl border p-3 ${soldOut ? 'border-white/5 opacity-50' : 'border-white/10'}`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-white">{t.name}</p>
                        {t.inclusions.length > 0 && (
                          <p className="text-xs text-white/40">Includes {t.inclusions.join(', ')}</p>
                        )}
                        {t.minSpend && <p className="text-xs text-[#c8a96e]">Min spend {inr(t.minSpend)}</p>}
                      </div>
                      <span className="font-semibold text-[#e3c98f]">{t.price === 0 ? 'Free' : inr(t.price)}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-white/40">
                      {soldOut ? 'Sold out' : remaining < 20 ? `Only ${remaining} left` : 'Available'}
                    </p>
                  </div>
                );
              })}
            </div>
            <button
              onClick={() => navigate(`/events/${event.slug || event.id}/book`)}
              className="btn-gold mt-5 w-full"
              disabled={event.soldOut}
            >
              {event.soldOut ? 'Sold Out' : 'Book Tickets'}
            </button>
            <Link to="/reserve" className="mt-2 block text-center text-xs text-white/40 hover:text-white/70">
              Or reserve a table →
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
