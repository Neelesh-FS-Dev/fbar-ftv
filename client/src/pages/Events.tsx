import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { EventSummary } from '@/lib/types';
import { EventCard } from '@/components/EventCard';
import { PageLoader, EmptyState } from '@/components/ui';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'dj', label: 'DJ Night' },
  { key: 'ladies', label: 'Ladies Night' },
  { key: 'theme', label: 'Theme Party' },
  { key: 'live', label: 'Live Music' },
];

export default function Events() {
  const [filter, setFilter] = useState('all');
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [past, setPast] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get('/events', { params: filter === 'all' ? {} : { filter } })
      .then((r) => setEvents(r.data))
      .finally(() => setLoading(false));
  }, [filter]);

  useEffect(() => {
    api.get('/events', { params: { filter: 'past' } }).then((r) => setPast(r.data));
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="font-display text-4xl font-bold text-white">Events</h1>
      <p className="text-white/40">Discover what's happening at F Bar by FTV</p>

      <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm transition ${
              filter === f.key
                ? 'border-[#c8a96e] bg-[#c8a96e]/10 text-[#e3c98f]'
                : 'border-white/10 text-white/60 hover:border-white/30'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <PageLoader />
      ) : events.length === 0 ? (
        <div className="mt-8">
          <EmptyState title="No events found" subtitle="Try a different filter or check back soon." />
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          {events.map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
        </div>
      )}

      {past.length > 0 && (
        <section className="mt-16">
          <h2 className="font-display text-2xl font-bold text-white">Past Events</h2>
          <div className="no-scrollbar mt-5 flex gap-4 overflow-x-auto pb-2">
            {past.map((e) => (
              <div key={e.id} className="w-40 shrink-0 opacity-70 grayscale transition hover:opacity-100 hover:grayscale-0">
                <div className="aspect-[3/4] overflow-hidden rounded-xl">
                  {e.flyerUrl ? (
                    <img src={e.flyerUrl} alt={e.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-white/5 text-xs text-white/30">
                      {e.name}
                    </div>
                  )}
                </div>
                <p className="mt-2 truncate text-xs text-white/60">{e.name}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
