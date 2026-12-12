import { useCallback, useEffect, useRef, useState } from 'react';
import { X, AlertTriangle, ChevronLeft, ChevronRight, RotateCw, Inbox } from 'lucide-react';
import { label } from '../lib/api';
import { CountUp, reduced, useIndicator } from './Motion';

const TONES = {
  green: 'bg-emerald-50 text-emerald-800 ring-emerald-600/15 [--dot:theme(colors.emerald.500)]',
  amber: 'bg-brass-light text-brass-dark ring-brass/25 [--dot:theme(colors.brass.DEFAULT)]',
  red: 'bg-rose-50 text-rose-700 ring-rose-600/15 [--dot:theme(colors.rose.500)]',
  gray: 'bg-surface-2 text-slate ring-graphite/10 [--dot:theme(colors.slate.light)]',
  blue: 'bg-cobalt-50 text-cobalt-700 ring-cobalt/20 [--dot:theme(colors.cobalt.DEFAULT)]',
};
const STATUS_TONE = {
  open: 'blue', offers_received: 'amber', supplier_sourcing: 'amber', supplier_offers_received: 'amber', ordered: 'green', completed: 'green', cancelled: 'red',
  pending: 'amber', accepted: 'green', rejected: 'red', withdrawn: 'gray', confirmed: 'blue', processing: 'blue', shipped: 'blue', out_for_delivery: 'blue', returned: 'gray', delivered: 'green',
  active: 'green', suspended: 'red', archived: 'gray', paid: 'green', awaiting_payment: 'amber', refunded: 'gray',
  not_started: 'gray', sourcing: 'blue', expired: 'gray', approved: 'green', requested: 'amber',
  under_review: 'amber', resolved_buyer: 'green', resolved_seller: 'green', closed: 'gray', actioned: 'red', dismissed: 'gray', open_case: 'amber',
};
export const Badge = ({ status, tone, children }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md ring-1 ring-inset px-2 py-1 text-[12px] font-medium ${TONES[tone || STATUS_TONE[status] || 'gray']}`}>
    <span className="h-1.5 w-1.5 rounded-full bg-[var(--dot)]" />{children || label(status)}
  </span>
);

export const PageHeader = ({ title, subtitle, action, eyebrow }) => (
  <div className="page-heading mb-8 flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0">
      {eyebrow && <p className="mb-1 text-[13px] text-ink-faint">{eyebrow}</p>}
      <h1 className="text-[28px] leading-tight sm:text-[32px]">{title}</h1>
      {subtitle && <p className="mt-1.5 max-w-2xl text-sm text-slate">{subtitle}</p>}
    </div>
    {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
  </div>
);

export const Loading = ({ rows = 4 }) => (
  <div className="space-y-3 py-2" aria-busy="true" aria-label="Loading">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-20" />)}</div>
    {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-12" style={{ opacity: 1 - i * 0.18 }} />)}
    <span className="sr-only">Loading...</span>
  </div>
);
export const ErrorBox = ({ message, onRetry }) => (
  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" role="alert">
    <span className="grid h-9 w-9 place-items-center rounded-lg bg-rose-100 text-rose-700"><AlertTriangle size={17} /></span>
    <span className="flex-1"><span className="block font-semibold">Something went wrong</span>{message}</span>
    {onRetry && <button className="btn-secondary btn-sm" onClick={onRetry}><RotateCw size={14} /> Retry</button>}
  </div>
);

export const Empty = ({ title, hint, action }) => (
  <div className="flex flex-col items-center rounded-xl border border-dashed border-line-strong px-6 py-14 text-center">
    <span className="mb-4 grid h-11 w-11 place-items-center rounded-lg border border-line bg-surface text-ink-faint"><Inbox size={20} /></span>
    <p className="text-base font-medium text-heading">{title}</p>
    {hint && <p className="mt-1.5 max-w-sm text-sm text-slate">{hint}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

// Wraps data states: loading / error / empty / content.
export function State({ f, empty, children, rows }) {
  if (f.loading && !f.data) return <Loading rows={rows} />;
  if (f.error) return <ErrorBox message={f.error} onRetry={f.reload} />;
  if (empty) return empty;
  return children;
}

export const Field = ({ label: l, hint, children }) => (
  <label className="block"><span className="label">{l}</span>{children}{hint && <span className="mt-1.5 block text-xs text-ink-faint">{hint}</span>}</label>
);

// Spring entrance; Escape, backdrop and the close button play a short exit before unmounting.
export function Modal({ title, onClose, children, wide }) {
  const [state, setState] = useState('open');
  const closing = useRef(false);
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (reduced()) { onClose(); return; }
    setState('closed'); setTimeout(onClose, 200);
  }, [onClose]);
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', h); const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = prev; };
  }, [close]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6" data-state={state} role="dialog" aria-modal="true" aria-label={title}>
      <div className="overlay-backdrop absolute inset-0" onClick={close} />
      <div data-state={state} className={`modal-panel relative max-h-[92vh] w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} overflow-y-auto rounded-t-xl border border-line bg-surface shadow-deep sm:rounded-xl`}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface px-6 py-4">
          <h3 className="text-lg">{title}</h3>
          <button onClick={close} className="grid h-8 w-8 place-items-center rounded-md text-slate transition-colors hover:bg-surface-2 hover:text-heading" aria-label="Close"><X size={17} /></button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function Confirm({ title, message, confirmLabel = 'Confirm', danger, onConfirm, onClose, busy }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm leading-relaxed text-slate">{message}</p>
      <div className="mt-6 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className={danger ? 'btn bg-rose-600 text-white hover:bg-rose-700' : 'btn-primary'} disabled={busy} onClick={onConfirm}>{busy ? 'Working...' : confirmLabel}</button>
      </div>
    </Modal>
  );
}

export const Pager = ({ page, pages, onChange }) => pages > 1 ? (
  <div className="mt-5 flex items-center justify-between gap-3 text-sm">
    <span className="tnum text-xs text-ink-faint">Page {page} of {pages}</span>
    <div className="flex gap-1.5">
      <button className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page"><ChevronLeft size={15} /> Prev</button>
      <button className="btn-secondary btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page">Next <ChevronRight size={15} /></button>
    </div>
  </div>
) : null;

// Responsive table: horizontally scrollable inside its own container.
export const Table = ({ head, children }) => (
  <div className="table-shell panel overflow-hidden">
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px]">
        <thead className="border-b border-line bg-ivory"><tr>{head.map((h, i) => <th key={i} className="th">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line [&>tr]:transition-colors [&>tr:hover]:bg-surface-2/50">{children}</tbody>
      </table>
    </div>
  </div>
);

export const Stat = ({ label: l, value, hint, tone, icon: Icon, accent }) => (
  <div data-accent={accent || undefined} className="stat-tile rounded-xl border border-line bg-surface p-5">
    <div className="flex items-center justify-between gap-2">
      <p className="text-[13px] text-slate">{l}</p>
      {Icon && <Icon size={16} className={accent ? 'text-cobalt-300' : 'text-ink-faint'} />}
    </div>
    <p className={`tnum mt-3 text-[30px] font-semibold leading-tight tracking-tight ${tone === 'warn' ? 'text-brass-dark' : 'text-heading'}`}>{value === undefined || value === null ? '-' : <CountUp value={value} />}</p>
    {hint && <p className="mt-1 line-clamp-2 text-xs text-ink-faint">{hint}</p>}
  </div>
);

export const Timeline = ({ items }) => (
  <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line-strong">
    {items.map((h, i) => {
      const last = i === items.length - 1;
      return (
        <li key={i} className="reveal-quick relative flex gap-4 text-sm" style={{ '--i': i }}>
          <span className={`relative z-10 mt-1 h-[11px] w-[11px] shrink-0 rounded-full border-2 ${last ? 'border-cobalt bg-cobalt' : 'border-line-strong bg-ivory'}`} />
          <div><p className={`font-medium ${last ? 'text-heading' : 'text-graphite'}`}>{label(h.status)}</p>{h.note && <p className="text-slate">{h.note}</p>}
            <p className="mt-0.5 text-xs text-ink-faint">{new Date(h.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p></div>
        </li>
      );
    })}
  </ol>
);

// Segmented tabs used for filters and view switches. A single white pill glides to the active option.
export function Tabs({ value, onChange, items }) {
  const ref = useRef(null);
  const box = useIndicator(ref, `${value}|${items.map((i) => i[2]).join()}`);
  return (
    <div ref={ref} className="no-scrollbar relative inline-flex max-w-full overflow-x-auto rounded-lg border border-line bg-surface-2 p-0.5" role="tablist">
      {box && <span aria-hidden="true" className="tab-indicator" data-instant={box.animate ? undefined : ''} style={{ width: box.w, height: box.h, transform: `translate3d(${box.x}px, ${box.y}px, 0)` }} />}
      {items.map(([v, l, n]) => (
        <button key={v} role="tab" aria-selected={value === v} onClick={() => onChange(v)}
          className={`relative z-[1] flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors duration-200 ${value === v ? 'text-heading' : 'text-slate hover:text-heading'}`}>
          {l}{n !== undefined && <span className={`tnum rounded px-1.5 text-[11px] transition-colors duration-200 ${value === v ? 'bg-cobalt-50 text-cobalt-700' : 'bg-surface text-ink-faint'}`}>{n}</span>}
        </button>
      ))}
    </div>
  );
}

// Key/value fact used in detail pages.
export const Fact = ({ k, v, strong }) => (
  <div><dt className="text-xs text-ink-faint">{k}</dt><dd className={`mt-1 ${strong ? 'tnum text-xl font-semibold text-heading' : 'text-sm font-medium text-heading'}`}>{v}</dd></div>
);

export const Section = ({ title, action, children, className = '' }) => (
  <section className={`panel ${className}`}>
    {title && <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4"><h2 className="text-[15px] font-semibold tracking-normal">{title}</h2>{action}</div>}
    <div className="p-5">{children}</div>
  </section>
);
