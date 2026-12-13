// REQORA brand: a plain monogram and wordmark. No decorative illustrations.
export function Mark({ size = 30, tone = 'dark' }) {
  const bg = tone === 'dark' ? '#111111' : tone === 'accent' ? '#00B1C0' : '#FFFFFF';
  const fg = tone === 'dark' ? '#00B1C0' : '#111111';
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill={bg} />
      <path d="M11 23V9h6.5a4.5 4.5 0 0 1 0 9H11m6-.2L22 23" fill="none" stroke={fg} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ sub, tone }) {
  return (
    <span className="flex items-center gap-2.5">
      <Mark tone={tone} />
      <span className="leading-none">
        <span className="brand-word block text-[16px] font-bold tracking-[.14em] text-heading">REQORA</span>
        {sub && <span className="mt-1 block text-[11px] font-medium text-ink-faint">{sub}</span>}
      </span>
    </span>
  );
}

// Retired decorative visuals. Kept as empty components so any remaining import renders nothing.
export const GlobeNetwork = () => null;
export const NetworkMesh = () => null;

const GLYPHS = {
  request: <><rect x="4" y="3.5" width="13" height="17" rx="2.5" /><path d="M7.5 8h6M7.5 11.5h6M7.5 15h3.5" /><circle cx="18.5" cy="17.5" r="3" /><path d="M20.6 19.6 22 21" /></>,
  offers: <><path d="M3 18.5h18" /><rect x="4.5" y="11" width="3.6" height="7.5" rx="1" /><rect x="10.2" y="6.5" width="3.6" height="12" rx="1" /><rect x="15.9" y="9" width="3.6" height="9.5" rx="1" /><circle cx="12" cy="3.6" r="1.4" /></>,
  compare: <><circle cx="7" cy="12" r="4.2" /><circle cx="17" cy="12" r="4.2" /><path d="M12 5v14" strokeDasharray="1.5 2.5" /></>,
  source: <><path d="M4 21V10l6 3V7l6 3V4h4v17H4Z" /><path d="M8 17h1m4 0h1m3 0h1" /></>,
  deliver: <><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z" /><path d="M3 7.5 12 12l9-4.5M12 12v9" /></>,
  shield: <><path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6L12 3Z" /><path d="m8.8 12 2.2 2.2 4.4-4.4" /></>,
  pulse: <><path d="M3 12h4l2.2-5.5 4 11 2.3-5.5H21" /></>,
  ledger: <><rect x="4" y="3.5" width="16" height="17" rx="2.5" /><path d="M8 3.5v17M11.5 8.5H16M11.5 12H16M11.5 15.5h2.5" /></>,
  route: <><circle cx="5.5" cy="18" r="2.2" /><circle cx="18.5" cy="6" r="2.2" /><path d="M7.6 17.2C13 15.5 9.5 9 16.4 6.9" strokeDasharray="2 2.4" /></>,
  spark: <><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" /></>,
};
export function Glyph({ name, size = 22, className = '' }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{GLYPHS[name]}</svg>;
}
