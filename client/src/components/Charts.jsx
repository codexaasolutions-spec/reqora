// Small dependency-free visualisations built from live dashboard figures.
// Each one grows from zero the first time it scrolls into view, then glides between values on refresh.
import { useRef } from 'react';
import { CountUp, useInView } from './Motion';

const GROW = 'cubic-bezier(.22,1,.36,1)';
const grow = (i, prop = 'width', ms = 900) => ({ transition: `${prop} ${ms}ms ${GROW} ${120 + i * 80}ms` });

export function Ring({ value, size = 120, stroke = 10, label, tone = '#1D4ED8', track = '#E7E5E4', children }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const ref = useRef(null); const on = useInView(ref);
  return (
    <div ref={ref} className="relative inline-grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${label || 'Progress'}: ${Math.round(pct)}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - (on ? pct : 0) / 100)} style={{ transition: `stroke-dashoffset 1300ms ${GROW} 150ms` }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

// Horizontal stacked composition bar with legend.
export function StackBar({ segments, dark }) {
  const total = segments.reduce((a, s) => a + (s.value || 0), 0) || 1;
  const ref = useRef(null); const on = useInView(ref);
  return (
    <div ref={ref}>
      <div className={`flex h-3 overflow-hidden rounded-full ${dark ? 'bg-white/10' : 'bg-ivory-200'}`}>
        {segments.map((s, i) => <div key={s.label} className={`${s.color} h-full first:rounded-l-full last:rounded-r-full`} style={{ width: on ? `${((s.value || 0) / total) * 100}%` : '0%', ...grow(i) }} title={`${s.label}: ${s.value}`} />)}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {segments.map((s) => (
          <div key={s.label}><p className={`flex items-center gap-1.5 text-xs ${dark ? 'text-white/60' : 'text-slate'}`}><span className={`h-2 w-2 rounded-full ${s.color}`} />{s.label}</p>
            <p className={`tnum mt-1 font-serif text-2xl leading-none ${dark ? 'text-white' : 'text-heading'}`}><CountUp value={s.value ?? 0} /></p></div>
        ))}
      </div>
    </div>
  );
}

// Vertical bars comparing a handful of figures.
export function Bars({ items, height = 140 }) {
  const max = Math.max(1, ...items.map((i) => i.value || 0));
  const ref = useRef(null); const on = useInView(ref);
  return (
    <div ref={ref} className="flex items-end gap-3" style={{ height }}>
      {items.map((i, n) => (
        <div key={i.label} className="flex flex-1 flex-col items-center gap-2">
          <span className="font-mono text-[11px] text-graphite"><CountUp value={i.value ?? 0} /></span>
          <div className="relative w-full flex-1 overflow-hidden rounded-t-lg bg-ivory-200/70">
            <div className={`absolute inset-x-0 bottom-0 rounded-t-lg ${i.color || 'bg-cobalt'}`} style={{ height: on ? `${((i.value || 0) / max) * 100}%` : '0%', ...grow(n, 'height') }} />
          </div>
          <span className="text-center text-[11px] leading-tight text-slate">{i.label}</span>
        </div>
      ))}
    </div>
  );
}

// Multi-step progress rail (e.g. fulfilment funnel).
export function Funnel({ steps }) {
  const max = Math.max(1, ...steps.map((s) => s.value || 0));
  const ref = useRef(null); const on = useInView(ref);
  return (
    <div ref={ref} className="space-y-3">
      {steps.map((s, i) => (
        <div key={s.label} className="grid grid-cols-[110px_1fr_40px] items-center gap-3 text-sm">
          <span className="truncate text-slate">{s.label}</span>
          <div className="h-2.5 overflow-hidden rounded-full bg-ivory-200"><div className={`h-full rounded-full ${s.color || (i === 0 ? 'bg-midnight' : 'bg-cobalt')}`} style={{ width: on ? `${((s.value || 0) / max) * 100}%` : '0%', ...grow(i) }} /></div>
          <span className="text-right font-mono text-xs text-graphite"><CountUp value={s.value ?? 0} /></span>
        </div>
      ))}
    </div>
  );
}
