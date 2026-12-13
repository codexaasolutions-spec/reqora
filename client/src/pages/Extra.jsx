import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Wallet, TrendingUp, Cpu, User as UserIcon, Sparkles } from 'lucide-react';
import api, { errMsg, money, dateFmt, label } from '../lib/api';
import useFetch from '../lib/useFetch';
import { useToast } from '../context/ToastContext';
import { PageHeader, State, Empty, Stat, Badge, Table, Field, Tabs, Pager, Section, Modal, Confirm } from '../components/ui';
import { Bars, StackBar } from '../components/Charts';
import RequestCard from '../components/RequestCard';
import { Stagger } from '../components/Motion';
import { Stars } from './Products';

// ---------------- Buyer: community requests, saved and joined ----------------
export function BuyerCommunity() {
  const [sp, setSp] = useSearchParams(); const tab = sp.get('tab') || 'open';
  const [q, setQ] = useState(''); const [category, setCategory] = useState(''); const [page, setPage] = useState(1);
  const cats = useFetch('/categories');
  const d = useFetch('/requests/feed', { q: q || undefined, category: category || undefined, page, saved: tab === 'saved' || undefined, joined: tab === 'joined' || undefined });
  return (
    <>
      <PageHeader eyebrow="Community" title="Community requests" subtitle="See what other buyers are asking for. Join a request to combine demand, or save it to follow along."
        action={<Link to="/buyer/requests/new" className="btn-primary">Post a request</Link>} />
      <div className="mb-5"><Tabs value={tab} onChange={(v) => { setSp(v === 'open' ? {} : { tab: v }); setPage(1); }} items={[['open', 'Open requests'], ['saved', 'Saved'], ['joined', 'Joined']]} /></div>
      <div className="feed-toolbar mb-6 flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" /><input className="input border-transparent bg-transparent pl-10 hover:border-transparent" placeholder="Search requests" aria-label="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        <select className="input w-auto py-2" aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}><option value="">All categories</option>{cats.data?.items.map((c) => <option key={c._id} value={c._id}>{c.path || c.name}</option>)}</select>
      </div>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title={tab === 'saved' ? 'No saved requests' : tab === 'joined' ? 'You have not joined any requests' : 'No open requests right now'} hint={tab === 'open' ? 'New requests from other buyers appear here.' : 'Open a request and use Save or Join.'} />}>
        <Stagger replay={d.data?.items.map((r) => r._id).join()} step={45} className="grid gap-4 xl:grid-cols-2" itemClassName="[&>*]:h-full">{d.data?.items.map((r) => <RequestCard key={r._id} request={r} to={`/buyer/requests/${r._id}`} />)}</Stagger>
        <Pager page={page} pages={d.data?.pages} onChange={setPage} />
      </State>
    </>
  );
}

// ---------------- Seller: analytics and demand insights ----------------
export function SellerInsights() {
  const d = useFetch('/dashboard/insights');
  const summary = useFetch('/dashboard/insights/summary');
  const x = d.data;
  return (
    <>
      <PageHeader eyebrow="Studio" title="Sales & demand insights" subtitle="How your store is doing, and what buyers are asking for." />
      <State f={d} rows={5}>{x && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Total sales" value={money(x.totalSales)} hint="All orders except cancelled" accent icon={TrendingUp} />
            <Stat label="Total orders" value={x.totalOrders} />
            <Stat label="Matching requests" value={x.matching.length} hint="Open requests in your categories" />
            <Stat label="Best seller" value={x.top[0]?.units ?? 0} hint={x.top[0] ? `${x.top[0].title} (units)` : 'No catalogue sales yet'} />
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Section title="Sales (Rs), last 6 months">
              {x.totalOrders ? <Bars items={x.months.map((m) => ({ label: m.month, value: m.total, color: 'bg-cobalt' }))} /> : <p className="text-sm text-slate">Not enough sales yet to show a trend.</p>}
            </Section>
            <Section title="Order status">
              {x.mix.length ? <StackBar segments={x.mix.map((m) => ({ label: label(m.status), value: m.count, color: { completed: 'bg-emerald-500', delivered: 'bg-emerald-400', cancelled: 'bg-rose-400', pending: 'bg-brass', shipped: 'bg-cobalt' }[m.status] || 'bg-mistblue-dark' }))} /> : <p className="text-sm text-slate">No orders yet.</p>}
            </Section>
            <Section title="Top products (catalogue sales)">
              {x.top.length ? <ul className="-my-2 divide-y divide-line">{x.top.map((t) => <li key={t.title} className="flex justify-between gap-3 py-2.5 text-sm"><span className="truncate text-heading">{t.title}</span><span className="tnum shrink-0 text-slate">{t.units} sold · {money(t.revenue)}</span></li>)}</ul> : <p className="text-sm text-slate">No catalogue sales yet.</p>}
            </Section>
            <Section title="What buyers requested (30 days)">
              {x.demand.length ? <ul className="-my-2 divide-y divide-line">{x.demand.map((t) => <li key={t.category} className="flex justify-between gap-3 py-2.5 text-sm"><span className="truncate text-heading">{t.category}{t.mine && <span className="ml-2 rounded bg-cobalt-50 px-1.5 text-[11px] text-cobalt-700">you sell here</span>}</span><span className="tnum shrink-0 text-slate">{t.requests} requests · {t.quantity} units{t.previous !== undefined && <span className={`ms-2 text-[11px] font-medium ${t.requests > t.previous ? 'text-green-700' : t.requests < t.previous ? 'text-red-600' : 'text-ink-faint'}`} title="Compared with the 30 days before">{t.requests > t.previous ? '▲' : t.requests < t.previous ? '▼' : '='} {t.previous} before</span>}</span></li>)}</ul> : <p className="text-sm text-slate">No requests in the last 30 days.</p>}
            </Section>
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Section title="Demand trends: top keywords (30 days)">
              {x.keywords?.length ? <ul className="-my-2 divide-y divide-line">{x.keywords.map((k) => <li key={k.keyword} className="flex justify-between gap-3 py-2 text-sm"><span className="truncate text-heading">{k.keyword}</span><span className="tnum shrink-0 text-slate">{k.requests} requests<span className={`ms-2 text-[11px] font-medium ${k.requests > k.previous ? 'text-green-700' : k.requests < k.previous ? 'text-red-600' : 'text-ink-faint'}`}>{k.requests > k.previous ? '▲' : k.requests < k.previous ? '▼' : '='} {k.previous} before</span></span></li>)}</ul> : <p className="text-sm text-slate">No requests in the last 30 days.</p>}
              <p className="mt-4 rounded-lg bg-surface-2 px-3 py-2 text-sm text-slate"><span className="tnum font-semibold text-heading">{x.unfilled ?? 0}</span> unfilled requests in your categories right now.</p>
            </Section>
            <Section title="Predicted demand next 30 days">
              {x.forecast?.length ? <ul className="-my-2 divide-y divide-line">{x.forecast.map((c) => { const max = Math.max(1, ...c.weeks); return <li key={c.category} className="py-2.5 text-sm">
                <div className="flex items-center justify-between gap-3"><span className="truncate text-heading">{c.category}</span>{c.next30 ? <span className="tnum shrink-0 font-semibold text-heading">{c.next30.low === c.next30.high ? c.next30.low : `${c.next30.low}–${c.next30.high}`} requests</span> : <span className="shrink-0 text-xs text-ink-faint">Not enough data yet</span>}</div>
                {c.next30 && <div className="mt-2 flex h-8 items-end gap-0.5" aria-label="Requests per week, last 12 weeks">{c.weeks.map((n, i) => <div key={i} title={`${11 - i ? `${11 - i} weeks ago` : 'This week'}: ${n}`} className="flex-1 rounded-t bg-ai/60" style={{ height: `${Math.max(6, (n / max) * 100)}%` }} />)}</div>}
              </li>; })}</ul> : <p className="text-sm text-slate">Not enough data yet. Add products to see demand in your categories.</p>}
              <p className="mt-3 text-xs text-ink-faint">Estimate based on past requests: a range between the 4-week moving average and the 8-week trend. Shown only for categories with 8+ weeks of history. Not a guarantee.</p>
            </Section>
          </div>
          {summary.data?.summary && <div className="mt-6 rounded-xl border border-ai/30 bg-ai-light/40 p-4"><p className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ai-dark"><Sparkles size={13} /> AI summary</p><p className="text-sm leading-relaxed text-heading">{summary.data.summary}</p><p className="mt-2 text-[11px] text-ink-faint">Written by AI from the numbers above. Check before acting.</p></div>}
          <Section className="mt-6" title="Open requests matching your categories" action={<Link to="/seller/requests" className="text-[13px] font-medium text-cobalt-300">All requests</Link>}>
            {x.matching.length ? <ul className="-my-2 divide-y divide-line">{x.matching.map((r) => <li key={r._id}><Link to={`/seller/requests/${r._id}`} className="flex justify-between gap-3 py-2.5 text-sm hover:text-cobalt-700"><span className="truncate font-medium text-heading">{r.title}</span><span className="tnum shrink-0 text-slate">{r.category?.name} · Qty {r.quantity}{r.budget ? ` · ${money(r.budget)}` : ''}</span></Link></li>)}</ul> : <p className="text-sm text-slate">No open requests in your categories right now.</p>}
          </Section>
        </>)}
      </State>
    </>
  );
}

// ---------------- Seller / supplier: earnings and payouts ----------------
export function Payouts() {
  const toast = useToast();
  const d = useFetch('/payouts'); const s = d.data?.summary;
  const [amount, setAmount] = useState(''); const [busy, setBusy] = useState(false);
  const request = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.post('/payouts', { amount: Number(amount) }); toast('Payout requested'); setAmount(''); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader eyebrow="Finance" title="Earnings & payouts" subtitle="Completed orders, platform commission and your payout history." />
      <State f={d} rows={4}>{s && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Available balance" value={money(s.available)} accent icon={Wallet} />
            <Stat label="Completed sales" value={money(s.gross)} hint={`${s.completedOrders} completed orders`} />
            <Stat label="Commission" value={money(s.commission)} hint="Deducted by the platform" />
            <Stat label="Paid out" value={money(s.paidOut)} hint={s.requested ? `${money(s.requested)} requested` : undefined} />
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-[340px_1fr]">
            <Section title="Request a payout">
              <form onSubmit={request} className="space-y-4">
                <Field label="Amount (Rs)" hint={`Up to ${money(s.available)}`}><input className="input" type="number" min="1" max={s.available} required value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
                <button className="btn-primary w-full" disabled={busy || !s.available}>Request payout</button>
                <p className="text-xs text-ink-faint">An admin reviews and pays requests manually. Balance comes from orders the buyer has confirmed received.</p>
              </form>
            </Section>
            <Section title="Payout history">
              {d.data.items.length ? <Table head={['Requested', 'Amount', 'Status', 'Note']}>{d.data.items.map((p) => <tr key={p._id}><td className="td tnum text-xs">{dateFmt(p.createdAt)}</td><td className="td tnum font-medium">{money(p.amount)}</td><td className="td"><Badge status={p.status} /></td><td className="td text-xs text-slate">{p.note || (p.paidAt ? `Paid ${dateFmt(p.paidAt)}` : '—')}</td></tr>)}</Table> : <p className="text-sm text-slate">No payouts yet.</p>}
            </Section>
          </div>
          <Section className="mt-6" title="Recent completed orders">
            {d.data.orders.length ? <Table head={['Order', 'Item', 'Sale', 'Commission', 'Net']}>{d.data.orders.map((o) => <tr key={o._id}><td className="td tnum text-[13px]">{o.orderNumber}</td><td className="td max-w-[240px] truncate">{o.item?.title}</td><td className="td tnum">{money(o.subtotal ?? o.total)}</td><td className="td tnum text-slate">− {money(o.commission || 0)}</td><td className="td tnum font-medium">{money((o.subtotal ?? o.total) - (o.commission || 0))}</td></tr>)}</Table> : <p className="text-sm text-slate">Completed orders will appear here.</p>}
          </Section>
        </>)}
      </State>
    </>
  );
}

// ---------------- Seller: reviews ----------------
export function SellerReviews() {
  const toast = useToast(); const d = useFetch('/reviews/mine'); const [reply, setReply] = useState(null);
  const save = async () => { try { await api.post(`/reviews/${reply._id}/reply`, { reply: reply.text }); toast('Reply posted'); setReply(null); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } };
  const items = d.data?.items || []; const avg = items.length ? (items.reduce((s, r) => s + r.rating, 0) / items.length).toFixed(1) : null;
  return (
    <>
      <PageHeader eyebrow="Reputation" title="Reviews" subtitle={avg ? `Average ${avg}/5 from ${items.length} verified ${items.length === 1 ? 'buyer' : 'buyers'}.` : 'Reviews from buyers who received their orders.'} />
      <State f={d} empty={d.data && !items.length && <Empty title="No reviews yet" hint="Buyers can review after their order is delivered." />}>
        <div className="panel divide-y divide-line">{items.map((r) => (
          <div key={r._id} className="p-5">
            <div className="flex flex-wrap items-center gap-2"><Stars value={r.rating} /><span className="text-sm font-medium text-heading">{r.buyer?.name}</span><span className="text-xs text-ink-faint">{r.product?.name ? `${r.product.name} · ` : ''}{dateFmt(r.createdAt)}</span></div>
            {r.comment && <p dir="auto" className="mt-2 text-sm text-slate">{r.comment}</p>}
            {r.sellerReply ? <p className="mt-3 rounded-lg bg-surface-2 p-3 text-sm text-slate"><span className="font-medium text-heading">Your reply: </span>{r.sellerReply}</p>
              : <button className="btn-ghost btn-sm mt-2" onClick={() => setReply({ _id: r._id, text: '' })}>Reply</button>}
          </div>))}</div>
      </State>
      {reply && <Modal title="Reply to review" onClose={() => setReply(null)}><Field label="Your reply (shown publicly)"><textarea className="input" rows={4} value={reply.text} onChange={(e) => setReply({ ...reply, text: e.target.value })} /></Field>
        <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setReply(null)}>Cancel</button><button className="btn-primary" disabled={!reply.text.trim()} onClick={save}>Post reply</button></div></Modal>}
    </>
  );
}

// ---------------- Admin: disputes ----------------
const DISPUTE_TABS = [['', 'All'], ['open', 'Open'], ['under_review', 'Under review'], ['resolved_buyer', 'For buyer'], ['resolved_seller', 'For seller'], ['closed', 'Closed']];
export function AdminDisputes() {
  const toast = useToast(); const [status, setStatus] = useState('open');
  const d = useFetch('/admin/disputes', { status: status || undefined });
  const [open, setOpen] = useState(null); const [decision, setDecision] = useState({ status: 'resolved_buyer', resolution: '' }); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  const update = async (body) => { setBusy(true); try { await api.patch(`/admin/disputes/${open._id}`, body); toast('Dispute updated'); setOpen(null); setConfirm(false); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); } };
  return (
    <>
      <PageHeader eyebrow="Trust & safety" title="Disputes" subtitle="Problems buyers raised on shipped or delivered orders." />
      <div className="mb-5"><Tabs value={status} onChange={setStatus} items={DISPUTE_TABS} /></div>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title="No disputes here" />}>
        <Table head={['Case', 'Order', 'Buyer', 'Seller', 'Reason', 'Status', 'Opened', '']}>
          {d.data?.items.map((x) => (
            <tr key={x._id}><td className="td tnum text-xs">#{x._id.slice(-6).toUpperCase()}</td><td className="td"><Link className="tnum text-[13px] text-cobalt hover:underline" to={`/admin/orders/${x.order?._id}`}>{x.order?.orderNumber}</Link><p className="max-w-[160px] truncate text-xs text-ink-faint">{money(x.order?.total)}</p></td>
              <td className="td text-sm">{x.buyer?.name}</td><td className="td text-sm">{x.seller?.businessName || x.seller?.name}</td><td className="td max-w-[200px] truncate text-sm">{x.reason}</td><td className="td"><Badge status={x.status} /></td><td className="td tnum text-xs">{dateFmt(x.createdAt)}</td>
              <td className="td"><button className="btn-secondary btn-sm" onClick={() => { setOpen(x); setDecision({ status: 'resolved_buyer', resolution: '' }); }}>Open case</button></td></tr>))}
        </Table>
      </State>
      {open && (
        <Modal wide title={`Dispute · order ${open.order?.orderNumber}`} onClose={() => setOpen(null)}>
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4"><div><dt className="text-xs text-ink-faint">Buyer</dt><dd>{open.buyer?.name}<br /><span className="text-xs text-slate">{open.buyer?.email}</span></dd></div><div><dt className="text-xs text-ink-faint">Seller</dt><dd>{open.seller?.businessName || open.seller?.name}<br /><span className="text-xs text-slate">{open.seller?.email}</span></dd></div><div><dt className="text-xs text-ink-faint">Order</dt><dd>{money(open.order?.total)} · {label(open.order?.status)}</dd></div><div><dt className="text-xs text-ink-faint">Payment</dt><dd>{label(open.order?.paymentStatus)}</dd></div></dl>
          <p className="mt-4 text-sm"><span className="font-medium text-heading">Reason:</span> {open.reason}</p>
          <h4 className="mt-5 text-sm font-semibold">Statements & case history</h4>
          <ol className="mt-2 max-h-64 space-y-2 overflow-y-auto">{open.entries.map((e, i) => <li key={i} className="rounded-lg border border-line p-3 text-sm"><p className="text-xs text-ink-faint"><span className="font-medium capitalize text-heading">{e.role}</span> · {new Date(e.at).toLocaleString('en-GB')}</p>{e.text && <p className="mt-1 whitespace-pre-line text-slate">{e.text}</p>}{e.image && <a className="text-xs text-cobalt underline" href={e.image} target="_blank" rel="noreferrer">View evidence</a>}</li>)}</ol>
          {['open', 'under_review'].includes(open.status) ? (
            <div className="mt-5 space-y-3 border-t border-line pt-5">
              {open.status === 'open' && <button className="btn-secondary btn-sm" disabled={busy} onClick={() => update({ status: 'under_review' })}>Mark under review</button>}
              <Field label="Decision"><select className="input" value={decision.status} onChange={(e) => setDecision({ ...decision, status: e.target.value })}><option value="resolved_buyer">Resolve for buyer (records a refund)</option><option value="resolved_seller">Resolve for seller</option><option value="closed">Close without action</option></select></Field>
              <Field label="Resolution (both parties see this)"><textarea className="input" rows={3} value={decision.resolution} onChange={(e) => setDecision({ ...decision, resolution: e.target.value })} /></Field>
              <div className="flex justify-end"><button className="btn-primary" disabled={!decision.resolution.trim()} onClick={() => setConfirm(true)}>Record decision</button></div>
            </div>) : open.resolution && <p className="mt-5 rounded-lg bg-surface-2 p-3 text-sm"><span className="font-medium">Decision:</span> {open.resolution}</p>}
        </Modal>)}
      {confirm && <Confirm title="Record this decision?" message={`${label(decision.status)}. Both parties will be notified${decision.status === 'resolved_buyer' ? ' and the order payment will be marked refunded' : ''}. This cannot be undone.`} busy={busy} onClose={() => setConfirm(false)} onConfirm={() => update(decision)} />}
    </>
  );
}

// ---------------- Admin: flagged activity ----------------
export function AdminFlags() {
  const toast = useToast(); const [status, setStatus] = useState('open'); const [source, setSource] = useState('');
  const d = useFetch('/admin/reports', { status: status || undefined, source: source || undefined });
  const [act, setAct] = useState(null); const [busy, setBusy] = useState(false);
  const targetLink = (r) => ({ request: `/admin/requests/${r.target}`, product: `/products/${r.target}`, order: `/admin/orders/${r.target}`, user: `/admin/users?q=${encodeURIComponent(r.targetTitle || '')}` }[r.targetType]);
  const ENFORCE = { product: 'Suspend the product', user: 'Suspend the account', request: 'Remove (cancel) the request', order: null };
  const submit = async () => { setBusy(true); try { await api.patch(`/admin/reports/${act.r._id}`, { status: act.status, note: act.note, enforce: act.enforce }); toast('Flag updated'); setAct(null); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); } };
  return (
    <>
      <PageHeader eyebrow="Trust & safety" title="Flagged activity" subtitle="User reports and automatic system flags. A flag is not a confirmed violation until you act on it." />
      <div className="mb-5 flex flex-wrap gap-3"><Tabs value={status} onChange={setStatus} items={[['open', 'Needs review'], ['actioned', 'Actioned'], ['dismissed', 'Dismissed'], ['', 'All']]} /><Tabs value={source} onChange={setSource} items={[['', 'All sources'], ['user', 'User reports'], ['system', 'System flags']]} /></div>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title="Nothing flagged" hint="Reports from users and system checks appear here." />}>
        <Table head={['Type', 'Item', 'Reason', 'Source', 'Status', 'Date', '']}>
          {d.data?.items.map((r) => (
            <tr key={r._id}><td className="td"><span className="rounded-md bg-surface-2 px-2 py-1 text-[11px] uppercase tracking-[.06em] text-slate">{r.targetType}</span></td>
              <td className="td max-w-[220px]"><Link to={targetLink(r)} className="block truncate font-medium text-heading hover:text-cobalt-700">{r.targetTitle || 'View item'}</Link></td>
              <td className="td max-w-[240px] text-sm"><p className="truncate">{r.reason}</p>{r.details && <p className="truncate text-xs text-ink-faint">{r.details}</p>}</td>
              <td className="td text-xs">{r.source === 'system' ? <span className="inline-flex items-center gap-1 text-brass-dark"><Cpu size={12} /> System</span> : <span className="inline-flex items-center gap-1 text-slate"><UserIcon size={12} /> {r.reporter?.name} ({r.reporter?.role})</span>}</td>
              <td className="td"><Badge status={r.status} /></td><td className="td tnum text-xs">{dateFmt(r.createdAt)}</td>
              <td className="td">{r.status === 'open' && <div className="flex justify-end gap-1.5"><button className="btn-danger btn-sm" onClick={() => setAct({ r, status: 'actioned', note: '', enforce: !!ENFORCE[r.targetType] })}>Take action</button><button className="btn-secondary btn-sm" onClick={() => setAct({ r, status: 'dismissed', note: '', enforce: false })}>Dismiss</button></div>}</td></tr>))}
        </Table>
      </State>
      {act && (
        <Modal title={act.status === 'dismissed' ? 'Dismiss flag' : 'Confirm violation'} onClose={() => setAct(null)}>
          <p className="text-sm text-slate">{act.r.targetTitle} · {act.r.reason}</p>
          {act.status === 'actioned' && ENFORCE[act.r.targetType] && <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={act.enforce} onChange={(e) => setAct({ ...act, enforce: e.target.checked })} /> {ENFORCE[act.r.targetType]}</label>}
          <div className="mt-4"><Field label="Internal note"><textarea className="input" rows={3} value={act.note} onChange={(e) => setAct({ ...act, note: e.target.value })} /></Field></div>
          <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setAct(null)}>Cancel</button><button className={act.status === 'dismissed' ? 'btn-primary' : 'btn bg-rose-600 text-white hover:bg-rose-700'} disabled={busy} onClick={submit}>{act.status === 'dismissed' ? 'Dismiss' : 'Confirm'}</button></div>
        </Modal>)}
    </>
  );
}

// ---------------- Admin: payouts ----------------
export function AdminPayouts() {
  const toast = useToast(); const [status, setStatus] = useState('requested');
  const d = useFetch('/admin/payouts', { status: status || undefined });
  const [c, setC] = useState(null); const [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { await api.patch(`/admin/payouts/${c.p._id}`, { status: c.status }); toast(`Payout ${c.status}`); setC(null); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); } };
  return (
    <>
      <PageHeader eyebrow="Finance" title="Payouts" subtitle="Withdrawal requests from sellers and suppliers. Pay them outside the platform, then mark them paid." />
      <div className="mb-5"><Tabs value={status} onChange={setStatus} items={[['requested', 'Requested'], ['paid', 'Paid'], ['rejected', 'Rejected'], ['', 'All']]} /></div>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title="No payouts here" />}>
        <Table head={['Account', 'Amount', 'Status', 'Requested', '']}>
          {d.data?.items.map((p) => (
            <tr key={p._id}><td className="td"><p className="font-medium text-heading">{p.seller?.businessName || p.seller?.name}</p><p className="text-xs capitalize text-ink-faint">{p.seller?.role} · {p.seller?.email}</p></td><td className="td tnum font-medium">{money(p.amount)}</td><td className="td"><Badge status={p.status} /></td><td className="td tnum text-xs">{dateFmt(p.createdAt)}</td>
              <td className="td">{p.status === 'requested' && <div className="flex justify-end gap-1.5"><button className="btn-primary btn-sm" onClick={() => setC({ p, status: 'paid' })}>Mark paid</button><button className="btn-secondary btn-sm" onClick={() => setC({ p, status: 'rejected' })}>Reject</button></div>}</td></tr>))}
        </Table>
      </State>
      {c && <Confirm danger={c.status === 'rejected'} title={c.status === 'paid' ? 'Mark payout as paid' : 'Reject payout'} message={`${money(c.p.amount)} to ${c.p.seller?.businessName || c.p.seller?.name}. ${c.status === 'paid' ? 'Only do this after the money has been sent.' : 'The amount returns to their available balance.'}`} confirmLabel={c.status === 'paid' ? 'Mark paid' : 'Reject'} busy={busy} onClose={() => setC(null)} onConfirm={go} />}
    </>
  );
}

