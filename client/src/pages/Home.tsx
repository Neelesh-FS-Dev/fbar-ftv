import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { api } from '@/lib/api';
import type { EventSummary } from '@/lib/types';
import { EventCard } from '@/components/EventCard';
import { fmtDateLong, fmtTime, inr } from '@/lib/format';
import { PageLoader } from '@/components/ui';

export default function Home() {
  const [featured, setFeatured] = useState<EventSummary | null>(null);
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/events/featured'), api.get('/events')])
      .then(([f, e]) => {
        setFeatured(f.data);
        setEvents(e.data);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader />;

  return (
    <div>
      {/* HERO */}
      <section className="relative flex min-h-[88vh] items-center overflow-hidden">
        {featured?.videoUrl ? (
          <video
            className="absolute inset-0 h-full w-full object-cover"
            src={featured.videoUrl}
            autoPlay
            muted
            loop
            playsInline
          />
        ) : (
          <img
            src={featured?.flyerUrl ?? 'https://images.unsplash.com/photo-1566417713940-fe7c737a9ef2?w=1600'}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/30" />

        <div className="relative mx-auto w-full max-w-6xl px-5">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="max-w-2xl"
          >
            <p className="mb-3 text-sm uppercase tracking-[0.3em] text-[#c8a96e]">Koregaon Park · Pune</p>
            <h1 className="font-display text-5xl font-extrabold leading-[1.05] text-white sm:text-7xl">
              The Night <span className="gold-text">Belongs</span> to You
            </h1>
            <p className="mt-5 max-w-lg text-lg text-white/70">
              Premium nights, world-class DJs and an FTV experience like no other. Book your table or grab tickets to
              the next big night.
            </p>

            {featured && (
              <div className="mt-8 rounded-2xl border border-[#c8a96e]/20 bg-black/40 p-5 backdrop-blur-md">
                <p className="text-xs uppercase tracking-widest text-[#c8a96e]">Next Up</p>
                <h3 className="mt-1 font-display text-2xl text-white">{featured.name}</h3>
                <p className="text-sm text-white/60">
                  {fmtDateLong(featured.startsAt)} · {fmtTime(featured.startsAt)}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link to={`/events/${featured.slug || featured.id}`} className="btn-gold">
                    Book Tickets · from {inr(featured.fromPrice)}
                  </Link>
                  <Link to="/reserve" className="btn-ghost">
                    Reserve a Table
                  </Link>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* UPCOMING */}
      <section className="mx-auto max-w-6xl px-5 py-16">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <h2 className="font-display text-3xl font-bold text-white">Upcoming Events</h2>
            <p className="text-white/40">The hottest nights at F Bar</p>
          </div>
          <Link to="/events" className="text-sm text-[#c8a96e] hover:underline">
            View all →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          {events.slice(0, 4).map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
        </div>
      </section>

      {/* EXPERIENCE STRIP */}
      <section className="border-y border-white/5 bg-[#0d0d0d] py-16">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 sm:grid-cols-3">
          {[
            { t: 'World-Class DJs', d: 'Resident & touring artists every weekend.' },
            { t: 'VIP Tables', d: 'Bottle service with the best views in the house.' },
            { t: 'FTV Coins', d: 'Earn on every spend, redeem for rewards.' },
          ].map((f) => (
            <div key={f.t} className="text-center">
              <h3 className="font-display text-xl text-[#c8a96e]">{f.t}</h3>
              <p className="mt-2 text-sm text-white/50">{f.d}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
