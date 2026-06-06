import type { ReactNode } from 'react';

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <div
      className={`h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-[#c8a96e] ${className}`}
    />
  );
}

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-white/50">
      <Spinner className="h-8 w-8" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function Badge({
  children,
  tone = 'default',
}: {
  children: ReactNode;
  tone?: 'default' | 'gold' | 'red' | 'green' | 'veg';
}) {
  const tones: Record<string, string> = {
    default: 'border-white/15 text-white/70',
    gold: 'border-[#c8a96e]/40 bg-[#c8a96e]/10 text-[#e3c98f]',
    red: 'border-red-500/40 bg-red-500/10 text-red-300',
    green: 'border-green-500/40 bg-green-500/10 text-green-300',
    veg: 'border-green-600/50 text-green-400',
  };
  return <span className={`chip border ${tones[tone]}`}>{children}</span>;
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 20,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 text-lg text-white/80 transition hover:border-[#c8a96e] disabled:opacity-30"
        disabled={value <= min}
      >
        −
      </button>
      <span className="w-6 text-center font-semibold tabular-nums">{value}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 text-lg text-white/80 transition hover:border-[#c8a96e] disabled:opacity-30"
        disabled={value >= max}
      >
        +
      </button>
    </div>
  );
}

export function EmptyState({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="card flex flex-col items-center justify-center gap-2 p-12 text-center">
      <p className="font-display text-xl text-white/80">{title}</p>
      {subtitle && <p className="text-sm text-white/40">{subtitle}</p>}
    </div>
  );
}
