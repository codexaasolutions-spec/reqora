import { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import Reliability from '../components/Reliability.jsx';
import PriceHint from '../components/PriceHint.jsx';
import { ArrowLeft, Clock, MapPin, Trophy, Zap, AlertTriangle, Store, Check, MessageSquare, Bookmark, BookmarkCheck, Users, Sparkle } from 'lucide-react';
import api, { errMsg, money, dateFmt, img, label, budgetRange } from '../lib/api';
import useFetch from '../lib/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { State, Badge, Modal, Confirm, Field, Timeline, Empty, Tabs, Fact, Section } from '../components/ui';
import { Glyph } from '../components/Brand';
import { Stars, ReportButton } from './Products';
import { useStartChat } from './Messages';

function OfferForm({ request, initial, products, sourcing, onDone, endpoint, method = 'post', isSourcing }) {
  const toast = useToast();
  const [f, setF] = useState({ product: '', sourcingOffer: '', price: '', quantity: request.quantity, deliveryDays: '', description: '', ...initial });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const body = { ...f }; if (!body.product) delete body.product; if (!body.sourcingOffer) delete body.sourcingOffer;
      await api[method](endpoint, body); toast(method === 'post' ? 'Offer submitted' : 'Offer updated'); onDone();
    } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); }
  };
  const total = Number(f.price || 0) * Number(f.quantity || 0);
  const over = request.budget && total > request.budget;
  return (
    <form onSubmit={submit} className="space-y-5">
      {products && method === 'post' && <Field label="Product from your catalogue (optional)" hint="Linking a product checks and reserves stock when the buyer accepts."><select className="input" value={f.product} onChange={set('product')}><option value="">No catalogue product</option>{products.map((p) => <option key={p._id} value={p._id}>{p.name} - {p.stock} in stock</option>)}</select></Field>}
      {sourcing?.length > 0 && method === 'post' && <Field label="Supplier offer you selected (optional)"><select className="input" value={f.sourcingOffer} onChange={set('sourcingOffer')}><option value="">None</option>{sourcing.map((s) => <option key={s._id} value={s._id}>{s.supplier?.businessName} - {money(s.price)}</option>)}</select></Field>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={isSourcing ? 'Unit cost (Rs)' : 'Unit price (Rs)'}><input className="input" type="number" min="0" step="any" required value={f.price} onChange={set('price')} /></Field>
        <Field label="Quantity"><input className="input" type="number" min="1" required value={f.quantity} onChange={set('quantity')} /></Field>
        <Field label={isSourcing ? 'Lead time (days)' : 'Delivery (days)'}><input className="input" type="number" min="0" required value={f.deliveryDays} onChange={set('deliveryDays')} /></Field>
        <PriceHint name={`${request.title} ${request.brand || ''}`} category={request.category?._id || request.category} condition={request.condition} onUse={(v) => setF((x) => ({ ...x, price: v }))} />
      </div>
      <Field label={isSourcing ? 'Sourcing details and terms' : 'Offer description'}><textarea className="input" rows={3} value={f.description} onChange={set('description')} placeholder={isSourcing ? 'Origin, warranty, shipping route...' : 'Condition, warranty, what is included...'} /></Field>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-pearl px-4 py-3">
        <div><p className="tnum text-[10px] uppercase tracking-[.06em] text-ink-faint">{isSourcing ? 'Quote total' : 'Offer total'}</p><p className="font-serif text-2xl leading-none text-heading">{money(total)}</p></div>
        {!isSourcing && request.budget ? <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${over ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>{over ? 'Above buyer budget' : 'Within buyer budget'}</span> : null}
        <button className="btn-primary" disabled={busy}>{busy ? 'Saving...' : method === 'post' ? (isSourcing ? 'Submit sourcing offer' : 'Submit offer') : 'Save changes'}</button>
      </div>
    </form>
  );
}

const STEPS = [['open', 'Posted'], ['offers_received', 'Offers received'], ['supplier_sourcing', 'Escalated'], ['ordered', 'Ordered'], ['completed', 'Delivered']];
const STEP_AT = { open: 0, offers_received: 1, supplier_sourcing: 2, supplier_offers_received: 2, ordered: 3, completed: 4 };

function Progress({ status, escalated }) {
  if (status === 'cancelled') return <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-semibold text-rose-700"><AlertTriangle size={16} /> This request was cancelled.</div>;
  if (status === 'expired') return <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface-2 px-5 py-4 text-sm font-semibold text-slate"><Clock size={16} /> This request expired before an offer was accepted. Post it again if you still need it.</div>;
  const steps = STEPS.filter(([s]) => s !== 'supplier_sourcing' || escalated);
  const level = STEP_AT[status] ?? 0; let cur = 0;
  steps.forEach(([s], i) => { if (STEP_AT[s] <= level) cur = i; });
  return (
    <ol className="grid rounded-2xl border border-line bg-surface p-2 " style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map(([s, l], i) => {
        const done = i < cur || status === 'completed'; const now = i === cur && status !== 'completed';
        return (
          <li key={s} className={`relative flex flex-col items-center gap-1.5 rounded-xl px-1 py-3 text-center ${now ? 'bg-cobalt-50' : ''}`}>
            <span className={`grid h-7 w-7 place-items-center rounded-full text-[11px] font-semibold ${done ? 'bg-cobalt-100 text-cobalt-300' : now ? 'bg-cobalt text-white ring-4 ring-cobalt/10' : 'bg-ivory-200 text-ink-faint'}`}>{done ? <Check size={13} /> : i + 1}</span>
            <span className={`text-[11px] font-semibold sm:text-xs ${now ? 'text-cobalt-700' : done ? 'text-heading' : 'text-ink-faint'}`}>{l}</span>
          </li>);
      })}
    </ol>
  );
}

export default function RequestDetail() {
  const { id } = useParams(); const { user } = useAuth(); const toast = useToast(); const nav = useNavigate();
  const d = useFetch(`/requests/${id}`);
  const role = user.role; const req = d.data?.request; const isOwner = d.data?.isOwner;
  const isEscalator = role === 'seller' && req?.escalation?.seller && String(req.escalation.seller) === String(user._id);
  const offers = useFetch(`/requests/${id}/offers`, {}, !!req && (isOwner || role === 'seller' || role === 'admin'));
  const autoSourcing = !!req?.escalation?.at && !req?.escalation?.seller;
  const sOffers = useFetch(`/requests/${id}/sourcing-offers`, {}, !!req && (isEscalator || role === 'supplier' || role === 'admin' || (isOwner && autoSourcing)));
  const startChat = useStartChat();
  const alts = useFetch(`/requests/${id}/alternatives`, {}, !!req && isOwner && ['open', 'offers_received', 'supplier_sourcing', 'supplier_offers_received'].includes(req.status));
  const chat = async (kind, oid) => { try { await startChat(kind, oid); } catch (x) { toast(errMsg(x), 'error'); } };
  const [sort, setSort] = useState('recommended'); const [joinQty, setJoinQty] = useState(1);
  const products = useFetch('/products/mine', {}, role === 'seller');
  const accepted = useFetch('/sourcing-offers/accepted/mine', {}, role === 'seller');
  const [modal, setModal] = useState(null); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const [address, setAddress] = useState(user.address || '');
  const [view, setView] = useState('compare');
  const refresh = () => { d.reload(); offers.reload(); sOffers.reload(); setModal(null); };
  const act = async (fn, ok) => { setBusy(true); try { const r = await fn(); toast(ok); return r; } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); } };

  const open = req && ['open', 'offers_received'].includes(req.status);
  const sourcingOpen = req && ['supplier_sourcing', 'supplier_offers_received'].includes(req.status);
  const myOffer = role === 'seller' ? offers.data?.items.find((o) => o.status === 'pending') : null;
  const mySourcing = role === 'supplier' ? sOffers.data?.items.find((o) => o.status === 'pending') : null;
  // Recommended = relevance 25%, total price 30%, delivery time 20%, seller reliability 25% (new sellers count as 60/100).
  const raw = offers.data?.items || [];
  const pendingRaw = raw.filter((o) => o.status === 'pending');
  const lo = Math.min(...pendingRaw.map((o) => o.price * o.quantity)); const hi = Math.max(...pendingRaw.map((o) => o.price * o.quantity));
  const dlo = Math.min(...pendingRaw.map((o) => o.deliveryDays)); const dhi = Math.max(...pendingRaw.map((o) => o.deliveryDays));
  const norm = (v, a, b) => (b > a ? (b - v) / (b - a) : 1);
  const rel = (o) => (typeof o.relevance === 'number' ? o.relevance : 1);
  const relia = (o) => (o.sellerReliability?.score ?? 60) / 100;
  const parts = (o) => ({ rv: 25 * rel(o), pr: 30 * norm(o.price * o.quantity, lo, hi), dl: 20 * norm(o.deliveryDays, dlo, dhi), rt: 25 * relia(o) });
  const score = (o) => { const x = parts(o); return x.rv + x.pr + x.dl + x.rt; };
  const SORTERS = { recommended: (a, b) => score(b) - score(a), price: (a, b) => a.price * a.quantity - b.price * b.quantity, delivery: (a, b) => a.deliveryDays - b.deliveryDays, rating: (a, b) => (b.sellerRating?.avg || 0) - (a.sellerRating?.avg || 0) };
  const list = [...raw].sort((a, b) => (a.status === 'pending') !== (b.status === 'pending') ? (a.status === 'pending' ? -1 : 1) : SORTERS[sort](a, b));
  const pendingList = list.filter((o) => o.status === 'pending');
  const recommended = pendingList.length > 1 ? [...pendingList].sort(SORTERS.recommended)[0] : null;
  const whyRecommended = (o) => [o.price * o.quantity === lo && 'lowest total', o.deliveryDays === dlo && 'fastest delivery', o.sellerReliability?.score >= 85 && 'very reliable seller', o.relevance >= 0.85 && 'closely matches your request'].filter(Boolean).join(', ') || 'best balance of price, delivery time and seller rating';
  const cheapest = pendingList.length ? Math.min(...pendingList.map((o) => o.price * o.quantity)) : null;
  const fastest = pendingList.length ? Math.min(...pendingList.map((o) => o.deliveryDays)) : null;
  const maxTotal = list.length ? Math.max(...list.map((o) => o.price * o.quantity), req?.budget || 0) : 1;
  const maxDays = list.length ? Math.max(...list.map((o) => o.deliveryDays), 1) : 1;
  const backTo = isOwner || role !== 'buyer' ? { buyer: '/buyer/requests', seller: '/seller/requests', supplier: '/supplier/requests', admin: '/admin/requests' }[role] : '/buyer/community';
  const toggleSave = () => act(() => api.post(`/requests/${id}/save`), req.saved ? 'Removed from saved' : 'Saved. You will see it under Saved requests.').then(() => d.reload());
  const canDecide = (o) => isOwner && o.status === 'pending' && (open || sourcingOpen);
  const showCompare = (isOwner || role === 'admin') && list.length > 1;

  const offerActions = (o) => (<>
    {canDecide(o) && <><button className="btn-primary btn-sm" onClick={() => setModal({ type: 'accept', offer: o })}>Select offer</button><button className="btn-secondary btn-sm" onClick={() => setModal({ type: 'reject', offer: o })}>Decline</button></>}
    {(isOwner || role === 'seller') && o.status !== 'withdrawn' && <button className="btn-ghost btn-sm" onClick={() => chat('offer', o._id)} aria-label="Chat"><MessageSquare size={13} /> Chat</button>}
    {role === 'seller' && o.status === 'pending' && <><button className="btn-secondary btn-sm" onClick={() => setModal({ type: 'edit', offer: o })}>Edit</button><button className="btn-danger btn-sm" onClick={() => setModal({ type: 'withdraw', offer: o })}>Withdraw</button></>}
  </>);

  return (
    <State f={d}>{req && (
      <>
        <Link to={backTo} className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-slate transition hover:text-heading"><ArrowLeft size={15} /> Back</Link>
        <header className="request-detail-heading mb-6">
          <div className="flex flex-wrap items-center gap-2"><Badge status={req.status} /><span className="tnum text-[11px] text-ink-faint">Posted {dateFmt(req.createdAt)}{isOwner || role === 'admin' ? '' : ` by ${req.buyer?.name || 'a buyer'}`}</span></div>
          <h1 className="mt-3 max-w-4xl text-[36px] leading-[1.04] text-heading sm:text-[46px]">{req.title}</h1>
        </header>
        <div className="mb-6"><Progress status={req.status} escalated={!!req.escalation?.seller} /></div>

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0 space-y-6">
            <section className="request-detail-panel panel overflow-hidden">
              <div className={`grid ${req.image ? 'md:grid-cols-[1fr_240px]' : ''}`}>
                <div className="p-6">
                  <p dir="auto" className="whitespace-pre-line leading-relaxed text-slate">{req.description}</p>
                  {req.specs && <div className="mt-4 rounded-xl bg-surface-2 p-4"><p className="text-xs font-medium uppercase tracking-[.06em] text-ink-faint">Specifications</p><p dir="auto" className="mt-1.5 whitespace-pre-line text-sm text-heading">{req.specs}</p></div>}
                  <dl className="mt-6 grid grid-cols-2 gap-5 border-t border-line pt-5 sm:grid-cols-4">
                    <Fact k="Quantity" v={req.quantity} strong /><Fact k="Budget" v={budgetRange(req)} strong />
                    <Fact k="Category" v={req.category?.name || '—'} /><Fact k="Deliver to" v={req.deliveryCity || '—'} />
                    <Fact k="Preferred brand" v={req.brand || 'Any'} /><Fact k="Condition" v={label(req.condition || 'any') === 'Any' ? 'Any' : label(req.condition)} />
                    {req.expiresAt && <Fact k={req.status === 'expired' ? 'Expired' : 'Open until'} v={dateFmt(req.expiresAt)} />}
                    {req.participantCount > 0 && <Fact k="Group demand" v={`${req.totalQuantity} units · ${req.participantCount + 1} buyers`} />}
                  </dl>
                </div>
                {req.image && <div className="relative min-h-[200px] border-t border-line bg-ivory-200 md:border-l md:border-t-0"><img src={img(req.image)} alt="Reference" className="absolute inset-0 h-full w-full object-cover" /></div>}
              </div>
              {req.escalation?.auto && <p className="flex gap-2 border-t border-line bg-surface-2 px-6 py-3 text-sm text-slate"><Glyph name="route" size={16} />No seller made an offer in time, so this request was sent to suppliers automatically.</p>}
              {sourcingOpen && req.escalation?.note && !req.escalation?.auto && <p className="flex gap-2 border-t border-brass/20 bg-brass-light/60 px-6 py-3 text-sm text-brass-dark"><Glyph name="route" size={16} /><span><span className="font-semibold">Sourcing note:</span> {req.escalation.note}</span></p>}
            </section>

            {(isOwner || role === 'admin' || role === 'seller') && (
              <section>
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <div><p className="eyebrow">{role === 'seller' ? 'Your response' : 'Offer comparison'}</p><h2 className="mt-1 text-[30px] leading-none text-heading">{role === 'seller' ? 'Your offer' : `${list.length} ${list.length === 1 ? 'offer' : 'offers'}`}</h2></div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(isOwner || role === 'admin') && list.length > 1 && <select className="input w-auto py-2 text-sm" aria-label="Sort offers" value={sort} onChange={(e) => setSort(e.target.value)}><option value="recommended">Recommended</option><option value="price">Lowest price</option><option value="delivery">Fastest delivery</option><option value="rating">Highest seller rating</option></select>}
                    {showCompare && <Tabs value={view} onChange={setView} items={[['compare', 'Compare'], ['cards', 'Details']]} />}
                  </div>
                </div>
                {(isOwner || role === 'admin') && pendingList.length > 1 && <details className="mb-4 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
                  <summary className="cursor-pointer font-medium text-heading">Why this order?</summary>
                  <p className="mt-2 text-xs text-slate">Recommended = 25 points for relevance to your request (product match, brand, condition, quantity), 30 for total price, 20 for delivery time and 25 for seller reliability. The cheapest and fastest offers get full price and delivery points; new sellers count as 60/100 reliability.</p>
                  <div className="mt-3 overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-start text-ink-faint"><th className="py-1 pe-3 text-start font-medium">Seller</th><th className="py-1 pe-3 text-end font-medium">Relevance /25</th><th className="py-1 pe-3 text-end font-medium">Price /30</th><th className="py-1 pe-3 text-end font-medium">Delivery /20</th><th className="py-1 pe-3 text-end font-medium">Reliability /25</th><th className="py-1 text-end font-medium">Total</th></tr></thead>
                    <tbody>{[...pendingList].sort(SORTERS.recommended).map((o) => { const x = parts(o); return (
                      <tr key={o._id} className="border-t border-line"><td className="py-1.5 pe-3 text-heading">{o.seller?.businessName || o.seller?.name}{o.relevanceReasons?.length > 0 && <span className="block text-[10.5px] text-ink-faint">{o.relevanceReasons.join(' · ')}</span>}</td><td className="tnum py-1.5 pe-3 text-end">{x.rv.toFixed(1)}</td><td className="tnum py-1.5 pe-3 text-end">{x.pr.toFixed(1)}</td><td className="tnum py-1.5 pe-3 text-end">{x.dl.toFixed(1)}</td><td className="tnum py-1.5 pe-3 text-end">{x.rt.toFixed(1)}{o.sellerReliability?.level === 'new' && <span className="text-ink-faint"> (new)</span>}</td><td className="tnum py-1.5 text-end font-semibold text-heading">{(x.rv + x.pr + x.dl + x.rt).toFixed(1)}</td></tr>); })}</tbody></table></div>
                </details>}
                <State f={offers} empty={offers.data && !list.length && <Empty title={role === 'seller' ? 'You have not made an offer' : 'No offers yet'} hint={role === 'seller' ? 'Submit an offer below.' : 'Sellers will see your request and respond. You will be notified.'} />}>
                  {showCompare && view === 'compare' ? (
                    <div className="request-detail-panel panel overflow-hidden">
                      <div className="hidden overflow-x-auto md:block">
                        <table className="w-full min-w-[760px]">
                          <thead className="border-b border-line bg-ivory-100/70"><tr>{['Seller', 'Unit price', 'Qty', 'Total vs budget', 'Delivery', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
                          <tbody className="divide-y divide-line">
                            {list.map((o) => {
                              const total = o.price * o.quantity; const best = o.status === 'pending' && total === cheapest && pendingList.length > 1; const quick = o.status === 'pending' && o.deliveryDays === fastest && pendingList.length > 1;
                              const over = req.budget && total > req.budget;
                              return (
                                <tr key={o._id} className={`align-top transition ${best ? 'bg-cobalt-50/50' : ''} ${o.status !== 'pending' ? 'opacity-60' : ''}`}>
                                  <td className="td"><p className="font-semibold text-heading">{o.seller?.businessName || o.seller?.name}</p><p className="text-xs text-ink-faint">{o.seller?.city || ''}{o.product ? ` · ${o.product.name}` : ''}</p>
                                    {o.sellerRating?.count > 0 && <p className="mt-1 flex items-center gap-1 text-[11px] text-slate"><Stars value={o.sellerRating.avg} size={10} /> {o.sellerRating.avg} ({o.sellerRating.count})</p>}<Reliability r={o.sellerReliability} />
                                    <div className="mt-2 flex flex-wrap gap-1">{recommended?._id === o._id && <span className="inline-flex items-center gap-1 rounded-full bg-heading px-2 py-0.5 text-[10.5px] font-semibold text-white"><Sparkle size={11} /> Recommended</span>}{best && <span className="inline-flex items-center gap-1 rounded-full bg-cobalt px-2 py-0.5 text-[10.5px] font-semibold text-white"><Trophy size={11} /> Lowest</span>}{quick && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800"><Zap size={11} /> Fastest</span>}{o.edited && o.status === 'pending' && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10.5px] font-semibold text-slate">Edited</span>}{o.status !== 'pending' && <Badge status={o.status} />}</div></td>
                                  <td className="td">{money(o.price)}</td>
                                  <td className="td">{o.quantity}{o.quantity !== req.quantity && <span className="block text-[11px] text-brass-dark">asked {req.quantity}</span>}</td>
                                  <td className="td w-[220px]"><p className="font-serif text-xl leading-none text-heading">{money(total)}</p>
                                    <div className="relative mt-2 h-1.5 rounded-full bg-ivory-200"><div className={`h-full rounded-full ${over ? 'bg-rose-400' : best ? 'bg-cobalt' : 'bg-mistblue-dark'}`} style={{ width: `${(total / maxTotal) * 100}%` }} />
                                      {req.budget ? <span className="absolute -top-1 h-3.5 w-px bg-midnight" style={{ left: `${(req.budget / maxTotal) * 100}%` }} title="Budget" /> : null}</div>
                                    {req.budget ? <p className={`mt-1 text-[11px] font-semibold ${over ? 'text-rose-700' : 'text-emerald-700'}`}>{over ? `${money(total - req.budget)} over budget` : 'Within budget'}</p> : null}</td>
                                  <td className="td w-[150px]"><p className="flex items-center gap-1 font-semibold"><Clock size={13} className="text-slate" />{o.deliveryDays} days</p>
                                    <div className="mt-2 h-1.5 rounded-full bg-ivory-200"><div className={`h-full rounded-full ${quick ? 'bg-emerald-500' : 'bg-mistblue-dark'}`} style={{ width: `${(o.deliveryDays / maxDays) * 100}%` }} /></div></td>
                                  <td className="td"><div className="flex justify-end gap-1.5">{offerActions(o)}</div></td>
                                </tr>);
                            })}
                          </tbody>
                        </table>
                      </div>
                      {/* Phones: the same comparison as stacked cards instead of a wide table. */}
                      <ul className="divide-y divide-line md:hidden">{list.map((o) => {
                        const total = o.price * o.quantity; const best = o.status === 'pending' && total === cheapest && pendingList.length > 1; const quick = o.status === 'pending' && o.deliveryDays === fastest && pendingList.length > 1;
                        const over = req.budget && total > req.budget;
                        return (
                          <li key={o._id} className={`p-4 ${best ? 'bg-cobalt-50/50' : ''} ${o.status !== 'pending' ? 'opacity-60' : ''}`}>
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0"><p className="truncate font-semibold text-heading">{o.seller?.businessName || o.seller?.name}</p>
                                {o.sellerRating?.count > 0 ? <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate"><Stars value={o.sellerRating.avg} size={10} /> {o.sellerRating.avg} ({o.sellerRating.count})</p> : <p className="mt-0.5 text-[11px] text-ink-faint">No seller reviews yet</p>}<Reliability r={o.sellerReliability} /></div>
                              <p className="tnum shrink-0 font-serif text-xl leading-none text-heading">{money(total)}</p>
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1">{recommended?._id === o._id && <span className="inline-flex items-center gap-1 rounded-full bg-heading px-2 py-0.5 text-[10.5px] font-semibold text-white"><Sparkle size={11} /> Recommended</span>}{best && <span className="inline-flex items-center gap-1 rounded-full bg-cobalt px-2 py-0.5 text-[10.5px] font-semibold text-white"><Trophy size={11} /> Lowest</span>}{quick && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800"><Zap size={11} /> Fastest</span>}{o.edited && o.status === 'pending' && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10.5px] font-semibold text-slate">Edited</span>}{o.status !== 'pending' && <Badge status={o.status} />}</div>
                            <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                              <div><dt className="text-ink-faint">Unit price</dt><dd className="tnum font-medium text-heading">{money(o.price)}</dd></div>
                              <div><dt className="text-ink-faint">Quantity</dt><dd className="tnum font-medium text-heading">{o.quantity}{o.quantity !== req.quantity && <span className="text-brass-dark"> (asked {req.quantity})</span>}</dd></div>
                              <div><dt className="text-ink-faint">Delivery</dt><dd className="tnum font-medium text-heading">{o.deliveryDays} days</dd></div>
                            </dl>
                            {req.budget ? <p className={`mt-2 text-[11px] font-semibold ${over ? 'text-rose-700' : 'text-emerald-700'}`}>{over ? `${money(total - req.budget)} over budget` : 'Within budget'}</p> : null}
                            <div className="mt-3 flex flex-wrap gap-1.5">{offerActions(o)}</div>
                          </li>);
                      })}</ul>
                      {req.budget ? <p className="hidden items-center gap-2 border-t border-line px-5 py-3 text-xs text-slate md:flex"><span className="h-3 w-px bg-midnight" /> Marker shows your budget of {money(req.budget)}</p> : null}
                    </div>
                  ) : (
                    <div className="space-y-3">{list.map((o) => {
                      const total = o.price * o.quantity; const within = req.budget ? total <= req.budget * 1 : null;
                      const best = o.status === 'pending' && total === cheapest && pendingList.length > 1;
                      return (
                        <article key={o._id} className={`rounded-xl border bg-surface p-5  ${best ? 'border-cobalt/40 ring-4 ring-cobalt/5' : 'border-line'}`}>
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-cobalt text-white"><Store size={18} /></span>
                              <div><p className="font-semibold text-heading">{o.seller?.businessName || o.seller?.name}</p><p className="flex items-center gap-1 text-xs text-ink-faint">{o.seller?.city && <><MapPin size={11} />{o.seller.city}</>}{o.product && <> · {o.product.name}{o.product.condition ? ` (${label(o.product.condition)})` : ''}</>}</p>
                                {o.sellerRating?.count > 0 ? <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate"><Stars value={o.sellerRating.avg} size={10} /> {o.sellerRating.avg} seller rating ({o.sellerRating.count})</p> : role !== 'seller' && <p className="mt-0.5 text-[11px] text-ink-faint">New seller, no reviews yet</p>}{role !== 'seller' && <Reliability r={o.sellerReliability} />}{o.relevanceReasons?.length > 0 && role !== 'seller' && <p className="mt-1 text-[10.5px] text-ink-faint">Matches: {o.relevanceReasons.join(' · ')}</p>}</div></div>
                            <Badge status={o.status} />
                          </div>
                          <dl className="mt-5 grid grid-cols-2 gap-4 rounded-xl bg-pearl p-4 sm:grid-cols-4">
                            <Fact k="Unit price" v={money(o.price)} /><Fact k="Quantity" v={<>{o.quantity}{o.quantity !== req.quantity && <span className="text-brass-dark"> (asked {req.quantity})</span>}</>} />
                            <Fact k="Total" v={<>{money(total)}{within === false && <span className="block text-xs text-rose-700">Over budget</span>}</>} /><Fact k="Delivery" v={`${o.deliveryDays} days`} />
                          </dl>
                          {o.description && <p dir="auto" className="mt-4 text-sm text-slate">{o.description}</p>}
                          {recommended?._id === o._id && <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-xs text-slate"><span className="font-semibold text-heading">Recommended:</span> {whyRecommended(o)}.</p>}
                          {o.status === 'pending' && pendingList.length > 1 && <p className="mt-3 flex gap-2 text-xs">{total === cheapest && <span className="inline-flex items-center gap-1 rounded-full bg-cobalt-50 px-2.5 py-1 font-semibold text-cobalt-700"><Trophy size={11} /> Lowest total</span>}{o.deliveryDays === fastest && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800"><Zap size={11} /> Fastest delivery</span>}</p>}
                          {(canDecide(o) || isOwner || (role === 'seller' && o.status === 'pending')) && <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">{offerActions(o)}</div>}
                        </article>);
                    })}</div>
                  )}
                </State>
              </section>)}

            {role === 'seller' && open && !myOffer && (
              <Section title="Submit an offer"><OfferForm request={req} products={products.data?.items} sourcing={accepted.data?.items.filter((s) => String(s.request?._id) === id)} endpoint={`/requests/${id}/offers`} onDone={refresh} /></Section>)}

            {(isOwner || role === 'admin') && autoSourcing && (
              <section>
                <p className="eyebrow">Supplier escalation</p><h2 className="mb-4 mt-1 text-[30px] leading-none text-heading">Supplier offers</h2>
                <State f={sOffers} empty={sOffers.data && !sOffers.data.items.length && <Empty title="No supplier offers yet" hint="Suppliers have been notified and can quote on your request." />}>
                  <div className="grid gap-3 md:grid-cols-2">{sOffers.data?.items.map((s) => (
                    <article key={s._id} className="rounded-xl border border-line bg-surface p-5">
                      <div className="flex items-start justify-between gap-2"><div><p className="font-semibold text-heading">{s.supplier?.businessName || s.supplier?.name}</p><p className="text-xs text-ink-faint">Supplier{s.supplier?.city ? ` · ${s.supplier.city}` : ''}</p></div><Badge status={s.status} /></div>
                      <dl className="mt-4 grid grid-cols-3 gap-3"><Fact k="Unit price" v={money(s.price)} /><Fact k="Quantity" v={s.quantity} /><Fact k="Delivery" v={`${s.deliveryDays} days`} /></dl>
                      <p className="mt-3 text-sm font-semibold text-heading">Total {money(s.price * s.quantity)}</p>
                      {s.description && <p dir="auto" className="mt-2 text-sm text-slate">{s.description}</p>}
                      {isOwner && <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                        {s.status === 'pending' && sourcingOpen && <button className="btn-primary btn-sm" onClick={() => setModal({ type: 'acceptSourcing', offer: s })}>Select offer</button>}
                        <button className="btn-ghost btn-sm" onClick={() => chat('sourcing', s._id)}><MessageSquare size={13} /> Chat</button></div>}
                    </article>))}</div>
                </State>
              </section>)}

            {role === 'seller' && isEscalator && (
              <section>
                <p className="eyebrow">Supplier sourcing</p><h2 className="mb-4 mt-1 text-[30px] leading-none text-heading">Supplier offers</h2>
                <State f={sOffers} empty={sOffers.data && !sOffers.data.items.length && <Empty title="No supplier offers yet" hint="Suppliers have been notified." />}>
                  <div className="grid gap-3 md:grid-cols-2">{sOffers.data?.items.map((s) => (
                    <article key={s._id} className="rounded-xl border border-line bg-surface p-5 ">
                      <div className="flex items-start justify-between gap-2"><p className="font-semibold text-heading">{s.supplier?.businessName}</p><span className="flex gap-1.5"><Badge status={s.status} />{s.status === 'accepted' && <Badge status={s.fulfillment} />}</span></div>
                      <dl className="mt-4 grid grid-cols-3 gap-3"><Fact k="Unit cost" v={money(s.price)} /><Fact k="Quantity" v={s.quantity} /><Fact k="Lead time" v={`${s.deliveryDays} days`} /></dl>
                      {s.description && <p className="mt-3 text-sm text-slate">{s.description}</p>}
                      {s.status === 'pending' && <div className="mt-4 flex gap-2 border-t border-line pt-4"><button className="btn-primary btn-sm" onClick={() => setModal({ type: 'select', offer: s })}>Select supplier</button><button className="btn-secondary btn-sm" onClick={() => setModal({ type: 'srej', offer: s })}>Decline</button></div>}
                    </article>))}</div>
                </State>
                {open && sOffers.data?.items.some((s) => s.status === 'accepted') && <p className="mt-3 rounded-xl bg-cobalt-50 p-4 text-sm text-cobalt-700">You selected a supplier. Submit your offer to the buyer above and link the supplier offer.</p>}
              </section>)}

            {role === 'supplier' && (
              <Section title="Your sourcing offer">
                {sOffers.data?.items.map((s) => <div key={s._id} className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-pearl p-4 text-sm"><span><span className="font-serif text-xl text-heading">{money(s.price)}</span> × {s.quantity} · {s.deliveryDays} days lead time</span><span className="flex items-center gap-2">{s.status !== 'withdrawn' && <button className="btn-ghost btn-sm" onClick={() => chat('sourcing', s._id)}><MessageSquare size={13} /> Chat with {req.escalation?.seller ? 'seller' : 'buyer'}</button>}<Badge status={s.status} /></span></div>)}
                {sourcingOpen && !mySourcing && <OfferForm isSourcing request={req} endpoint={`/requests/${id}/sourcing-offers`} onDone={refresh} />}
                {sourcingOpen && !sOffers.data?.items.length && <button className="btn-ghost mt-3 text-rose-700" disabled={busy} onClick={async () => { await act(() => api.post(`/requests/${id}/decline`), 'Opportunity declined'); nav('/supplier/requests'); }}>Decline this request</button>}
                {!sourcingOpen && !sOffers.data?.items.length && <p className="text-sm text-slate">This request is no longer open for sourcing offers.</p>}
              </Section>)}
            {alts.data?.items?.length > 0 && (
              <Section title="Already listed: may fit your request" action={<span className="text-xs text-ink-faint">{alts.data.method === 'semantic' ? 'Matched by meaning' : 'Matched by keywords'}</span>}>
                <p className="-mt-1 mb-4 text-sm text-slate">You can buy one of these now instead of waiting for offers.</p>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{alts.data.items.map((p) => (
                  <Link key={p._id} to={`/products/${p._id}`} className="group overflow-hidden rounded-xl border border-line bg-surface transition hover:border-line-strong">
                    <div className="aspect-[4/3] overflow-hidden bg-surface-2">{p.image && <img src={img(p.image)} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />}</div>
                    <div className="p-3"><p className="truncate text-sm font-medium text-heading">{p.name}</p><p className="tnum mt-0.5 text-sm text-heading">{money(p.price)}</p><p className="truncate text-[11px] text-ink-faint">{p.seller?.businessName || p.seller?.name}</p></div>
                  </Link>))}</div>
              </Section>)}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            {isOwner && req.order && <Link to={`/buyer/orders/${req.order}`} className="btn-primary w-full py-3">View order &amp; tracking</Link>}
            {role === 'buyer' && !isOwner && (
              <div className="panel space-y-4 p-5">
                <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-[15px] text-heading"><Users size={16} /> Shared request</h3><span className="tnum text-xs text-slate">{req.participantCount + 1} buyers · {req.totalQuantity} units</span></div>
                <p className="text-sm text-slate">Need the same item? Join to add your quantity to this request. Combined demand can attract better offers. You still place and pay for your own order.</p>
                {req.joined ? (
                  <>
                    <p className="rounded-lg bg-cobalt-50 px-3 py-2 text-sm text-cobalt-700">You joined with {req.joined.quantity} {req.joined.quantity === 1 ? 'unit' : 'units'}.</p>
                    {req.joined.order ? <Link to={`/buyer/orders/${req.joined.order}`} className="btn-primary w-full">View your order</Link>
                      : req.groupOffer ? <button className="btn-primary w-full" onClick={() => setModal({ type: 'groupOrder' })}>Order at {money(req.groupOffer.price)} each</button>
                      : open && <button className="btn-secondary w-full" disabled={busy} onClick={async () => { await act(() => api.post(`/requests/${id}/leave`), 'You left this request'); d.reload(); }}>Leave group</button>}
                    {!req.joined.order && !req.groupOffer && req.status === 'ordered' && <p className="text-xs text-ink-faint">The request owner chose an offer that is no longer available for group orders.</p>}
                  </>
                ) : open ? (
                  <div className="flex gap-2"><input className="input w-24" type="number" min="1" value={joinQty} onChange={(e) => setJoinQty(e.target.value)} aria-label="Your quantity" /><button className="btn-primary flex-1" disabled={busy || joinQty < 1} onClick={async () => { await act(() => api.post(`/requests/${id}/join`, { quantity: Number(joinQty) }), 'You joined this request'); d.reload(); }}>Join request</button></div>
                ) : <p className="text-xs text-ink-faint">This request is no longer open to join.</p>}
                <button className="btn-ghost w-full" disabled={busy} onClick={toggleSave}>{req.saved ? <><BookmarkCheck size={15} /> Saved</> : <><Bookmark size={15} /> Save for alerts</>}</button>
              </div>)}
            {isOwner && req.participantCount > 0 && <div className="panel p-5 text-sm text-slate"><p className="flex items-center gap-2 font-medium text-heading"><Users size={15} /> {req.participantCount} {req.participantCount === 1 ? 'buyer has' : 'buyers have'} joined</p><p className="mt-1">Total demand is {req.totalQuantity} units. When you select an offer, members can order on the same terms.</p></div>}
            {role === 'seller' && req.participantCount > 0 && <div className="panel p-5 text-sm text-slate"><p className="flex items-center gap-2 font-medium text-heading"><Users size={15} /> Group demand: {req.totalQuantity} units</p><p className="mt-1">{req.participantCount} more {req.participantCount === 1 ? 'buyer wants' : 'buyers want'} this. Your offer price also applies to their orders if the owner selects it.</p></div>}
            {role === 'seller' && open && (
              <div className="relative overflow-hidden rounded-xl border border-teal-100 bg-teal-50 p-5">
                <span className="relative text-teal"><Glyph name="route" size={26} /></span>
                <p className="relative mt-3 font-serif text-2xl text-heading">Can&apos;t supply this?</p>
                <p className="relative mt-1 text-sm text-slate">Escalate it so suppliers can source it. You choose the supplier and quote the buyer.</p>
                <button className="btn-teal relative mt-4 w-full" onClick={() => setModal({ type: 'escalate' })}>Escalate to suppliers</button>
              </div>)}
            {(isOwner || role === 'admin') && req.statusHistory?.length > 0 && <div className="panel p-5"><h3 className="mb-4 text-[15px] text-heading">Status history</h3><Timeline items={req.statusHistory} /></div>}
            {isOwner && ['open', 'offers_received', 'supplier_sourcing', 'supplier_offers_received'].includes(req.status) && <button className="btn-ghost w-full" disabled={busy} onClick={() => act(() => api.post(`/requests/${id}/alert`, { on: !req.alert }), req.alert ? 'Alerts turned off' : 'We will notify you when a matching product is listed').then(() => d.reload())}>{req.alert ? <><BookmarkCheck size={15} /> Alerts on: matching products</> : <><Bookmark size={15} /> Alert me when a matching product is listed</>}</button>}
            {isOwner && !['ordered', 'completed', 'cancelled', 'expired'].includes(req.status) && <button className="btn-danger w-full" onClick={() => setModal({ type: 'cancelReq' })}>Cancel request</button>}
            {role === 'admin' && !['ordered', 'completed', 'cancelled', 'expired'].includes(req.status) && <button className="btn-danger w-full" onClick={() => setModal({ type: 'adminCancel' })}>Cancel request (admin)</button>}
            {!isOwner && role !== 'admin' && <div className="text-center"><ReportButton type="request" id={id} /></div>}
          </aside>
        </div>

        {modal?.type === 'accept' && (
          <Modal title="Accept this offer" onClose={() => setModal(null)}>
            <div className="mb-5 rounded-xl border border-line bg-pearl p-4"><p className="tnum text-[10px] uppercase tracking-[.06em] text-ink-faint">Order total</p><p className="font-serif text-3xl text-heading">{money(modal.offer.price * modal.offer.quantity)}</p><p className="mt-1 text-sm text-slate">with {modal.offer.seller?.businessName}. Other pending offers will be declined.</p></div>
            <Field label="Delivery address"><textarea className="input" rows={3} required value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
            <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn-primary" disabled={busy || !address.trim()} onClick={async () => { const r = await act(() => api.post(`/offers/${modal.offer._id}/accept`, { shippingAddress: address }), 'Order created'); if (r) nav(`/buyer/orders/${r.data.order._id}`); }}>Confirm and create order</button></div>
          </Modal>)}
        {modal?.type === 'acceptSourcing' && (
          <Modal title="Select this supplier offer" onClose={() => setModal(null)}>
            <div className="mb-5 rounded-xl border border-line bg-pearl p-4"><p className="tnum text-[10px] uppercase tracking-[.06em] text-ink-faint">Order total</p><p className="font-serif text-3xl text-heading">{money(modal.offer.price * modal.offer.quantity)}</p><p className="mt-1 text-sm text-slate">with {modal.offer.supplier?.businessName}. Cash on delivery. Other offers will be declined.</p></div>
            <Field label="Delivery address"><textarea className="input" rows={3} required value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
            <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn-primary" disabled={busy || !address.trim()} onClick={async () => { const r = await act(() => api.post(`/sourcing-offers/${modal.offer._id}/accept`, { shippingAddress: address }), 'Order created'); if (r) nav(`/buyer/orders/${r.data.order._id}`); }}>Confirm and create order</button></div>
          </Modal>)}
        {modal?.type === 'groupOrder' && req.groupOffer && (
          <Modal title="Order on the group's terms" onClose={() => setModal(null)}>
            <div className="mb-5 rounded-xl border border-line bg-pearl p-4"><p className="tnum text-[10px] uppercase tracking-[.06em] text-ink-faint">Your order</p><p className="font-serif text-3xl text-heading">{money(req.groupOffer.price * req.joined.quantity)}</p><p className="mt-1 text-sm text-slate">{req.joined.quantity} × {money(req.groupOffer.price)} from {req.groupOffer.seller?.businessName || req.groupOffer.seller?.name}, delivery in about {req.groupOffer.deliveryDays} days. Cash on delivery.</p></div>
            <Field label="Delivery address"><textarea className="input" rows={3} required value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
            <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn-primary" disabled={busy || !address.trim()} onClick={async () => { const r = await act(() => api.post(`/requests/${id}/group-order`, { shippingAddress: address }), 'Order placed'); if (r) nav(`/buyer/orders/${r.data.order._id}`); }}>Place order</button></div>
          </Modal>)}
        {modal?.type === 'reject' && <Confirm danger title="Decline offer" message="The seller will be notified that this offer was declined." confirmLabel="Decline offer" busy={busy} onClose={() => setModal(null)} onConfirm={async () => { await act(() => api.post(`/offers/${modal.offer._id}/reject`), 'Offer declined'); refresh(); }} />}
        {modal?.type === 'withdraw' && <Confirm danger title="Withdraw offer" message="The buyer will no longer see this offer." confirmLabel="Withdraw" busy={busy} onClose={() => setModal(null)} onConfirm={async () => { await act(() => api.post(`/offers/${modal.offer._id}/withdraw`), 'Offer withdrawn'); refresh(); }} />}
        {modal?.type === 'cancelReq' && <Confirm danger title="Cancel request" message="Pending offers will be declined. This cannot be undone." confirmLabel="Cancel request" busy={busy} onClose={() => setModal(null)} onConfirm={async () => { await act(() => api.post(`/requests/${id}/cancel`), 'Request cancelled'); refresh(); }} />}
        {modal?.type === 'adminCancel' && <Confirm danger title="Cancel request" message="The buyer will be notified." confirmLabel="Cancel request" busy={busy} onClose={() => setModal(null)} onConfirm={async () => { await act(() => api.post(`/admin/requests/${id}/cancel`, {}), 'Request cancelled'); refresh(); }} />}
        {modal?.type === 'select' && <Confirm title="Select this supplier" message="Other pending supplier offers will be declined. You can then submit your own offer to the buyer." confirmLabel="Select supplier" busy={busy} onClose={() => setModal(null)} onConfirm={async () => { await act(() => api.post(`/sourcing-offers/${modal.offer._id}/select`), 'Supplier selected'); refresh(); }} />}
        {modal?.type === 'srej' && <Confirm danger title="Decline supplier offer" message="The supplier will be notified." confirmLabel="Decline" busy={busy} onClose={() => setModal(null)} onConfirm={async () => { await act(() => api.post(`/sourcing-offers/${modal.offer._id}/reject`), 'Offer declined'); refresh(); }} />}
        {modal?.type === 'escalate' && (
          <Modal title="Escalate to suppliers" onClose={() => setModal(null)}>
            <Field label="What do suppliers need to know?" hint="For example: item not stocked, needs import, brand or specification."><textarea className="input" rows={4} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn-amber" disabled={busy || !note.trim()} onClick={async () => { await act(() => api.post(`/requests/${id}/escalate`, { note }), 'Request escalated'); refresh(); }}>Escalate</button></div>
          </Modal>)}
        {modal?.type === 'edit' && <Modal title="Edit offer" onClose={() => setModal(null)}><OfferForm request={req} method="patch" initial={{ price: modal.offer.price, quantity: modal.offer.quantity, deliveryDays: modal.offer.deliveryDays, description: modal.offer.description }} endpoint={`/offers/${modal.offer._id}`} onDone={refresh} /></Modal>}
      </>)}
    </State>
  );
}

