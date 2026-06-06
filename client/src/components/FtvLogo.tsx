export function FtvLogo({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span className="font-display text-xl font-extrabold tracking-[0.18em] text-[#c8a96e] sm:text-2xl">
        F&nbsp;BAR
      </span>
      <span className="hidden text-[10px] font-light uppercase tracking-[0.3em] text-white/60 sm:inline">
        by FTV
      </span>
    </div>
  );
}
