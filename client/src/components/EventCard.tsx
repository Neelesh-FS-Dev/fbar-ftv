import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import type { EventSummary } from '@/lib/types';
import { fmtDate, fmtTime, categoryLabel, inr } from '@/lib/format';
import { Badge } from './ui';

export function EventCard({ event }: { event: EventSummary }) {
  return (
    <motion.div
      whileHover={{ y: -6 }}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
      className="card group overflow-hidden"
    >
      <Link to={`/events/${event.slug || event.id}`} className="block">
        <div className="relative aspect-[3/4] overflow-hidden">
          {event.flyerUrl ? (
            <img
              src={event.flyerUrl}
              alt={event.name}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#8b0000]/40 to-black">
              <span className="font-display text-2xl text-[#c8a96e]/40">F BAR</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />

          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            <Badge tone="gold">{categoryLabel[event.category] ?? event.category}</Badge>
            {event.sellingFast && <Badge tone="red">Selling Fast 🔥</Badge>}
          </div>
          {event.soldOut && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60">
              <span className="rotate-[-8deg] rounded-md border-2 border-red-500 px-4 py-1 font-display text-xl font-bold text-red-400">
                SOLD OUT
              </span>
            </div>
          )}

          <div className="absolute bottom-0 left-0 right-0 p-4">
            <p className="text-xs uppercase tracking-wide text-[#c8a96e]">
              {fmtDate(event.startsAt)} · {fmtTime(event.startsAt)}
            </p>
            <h3 className="mt-1 font-display text-xl font-bold leading-tight text-white">{event.name}</h3>
            {event.performerName && <p className="mt-0.5 text-sm text-white/60">{event.performerName}</p>}
            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm text-white/70">
                From <span className="font-semibold text-[#e3c98f]">{inr(event.fromPrice)}</span>
              </span>
              <span className="btn-gold px-4 py-1.5 text-xs">{event.soldOut ? 'View' : 'Book Now'}</span>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
