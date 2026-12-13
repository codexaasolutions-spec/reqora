import { Link } from 'react-router-dom';
import { ArrowUpRight, MapPin, Package, CalendarDays, Users, Tag } from 'lucide-react';
import { Badge } from './ui';
import { dateFmt, budgetRange, label } from '../lib/api';

export default function RequestCard({ request: r, to, sourcing = false }) {
  const Tag = to ? Link : 'article';
  return (
    <Tag {...(to ? { to } : {})} className="request-card group">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-3 text-[11px] font-medium uppercase tracking-wider text-ink-faint">{r.category?.name || 'General request'}</p>
          <h3 className="line-clamp-2 text-[18px] leading-snug text-heading group-hover:text-cobalt-300">{r.title}</h3>
        </div>
        <div className="shrink-0 text-right"><p className="text-[10px] uppercase tracking-wider text-ink-faint">{sourcing ? 'Buyer budget' : 'Budget'}</p><p className="tnum mt-1 text-lg font-semibold text-heading">{budgetRange(r)}</p></div>
      </div>
      <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate">{r.description}</p>
      {sourcing && r.escalation?.note && <p className="mt-3 line-clamp-2 border-l-2 border-brass pl-3 text-xs text-brass-dark">Seller note: {r.escalation.note}</p>}
      {r.match?.reasons?.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5" aria-label={`Match ${r.match.score} out of 100`}>
        <span className="rounded-full bg-ai px-2 py-0.5 text-[10.5px] font-semibold text-white" title="40 category · 25 brand · 20 similar listing · 15 stock">Match {r.match.score}/100</span>
        {r.match.reasons.map((x) => <span key={x} className="rounded-full bg-ai-light px-2 py-0.5 text-[10.5px] font-medium text-ai-dark">{x}</span>)}
      </div>}
      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate">
        <span className="inline-flex items-center gap-1.5"><Package size={13} /> Quantity {r.quantity}</span>
        {r.brand && <span className="inline-flex items-center gap-1.5">Brand: {r.brand}</span>}
        {r.condition && r.condition !== 'any' && <span className="inline-flex items-center gap-1.5">{label(r.condition)}</span>}
        {r.deliveryCity && <span className="inline-flex items-center gap-1.5"><MapPin size={13} />{r.deliveryCity}</span>}
        <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} />{dateFmt(r.createdAt)}{r.expiresAt && ` · until ${dateFmt(r.expiresAt)}`}</span>
        {r.offerCount !== undefined && <span className="inline-flex items-center gap-1.5"><Tag size={13} />{r.offerCount} {r.offerCount === 1 ? 'offer' : 'offers'}</span>}
        {r.participantCount > 0 && <span className="inline-flex items-center gap-1.5"><Users size={13} />{r.participantCount + 1} buyers · {r.totalQuantity} units</span>}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <div className="flex flex-wrap gap-2"><Badge status={r.status} />{r.myOfferStatus && <Badge tone="blue">Your offer: {r.myOfferStatus}</Badge>}{r.joined && <Badge tone="green">Joined</Badge>}{r.saved && <Badge tone="gray">Saved</Badge>}</div>
        {to && <span className="inline-flex items-center gap-1 text-xs font-medium text-cobalt-300">View request <ArrowUpRight size={14} /></span>}
      </div>
    </Tag>
  );
}
