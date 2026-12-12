import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, MapPin, Truck, Mail, Phone, Store, User, MessageSquare, Star, Scale, ImagePlus, FileText } from 'lucide-react';
import api, { errMsg, money, dateFmt, img, label } from '../lib/api';
import useFetch from '../lib/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { State, Badge, Timeline, Confirm, Field, Fact, Section, Modal } from '../components/ui';
import { useStartChat } from './Messages';
import { NetworkMesh } from '../components/Brand';
import { useInView } from '../components/Motion';

const NEXT = { pending: 'confirmed', confirmed: 'processing', processing: 'shipped', shipped: 'delivered' };
const TRACK = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'completed'];
const TRACK_LABEL = { pending: 'Placed', confirmed: 'Confirmed', processing: 'Packed', shipped: 'Shipped', delivered: 'Delivered', completed: 'Received' };
const NEXT_LABEL = { confirmed: 'Confirm order', processing: 'Mark as packed', shipped: 'Mark as shipped', delivered: 'Mark as delivered' };
const PAY = { cod: 'Cash on delivery', jazzcash: 'JazzCash', easypaisa: 'Easypaisa', card: 'Card' };

// Shipment-style tracker across the order lifecycle.
// The rail fills from the start on first view, and each completed stop lights up as the line reaches it.
function Tracker({ status }) {
  const ref = useRef(null); const on = useInView(ref);
  if (status === 'cancelled') return <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">This order was cancelled.</p>;
  const at = TRACK.indexOf(status);
  const reached = (i) => on && i <= at;
  const lit = (i) => ({ transitionDelay: on ? `${150 + (at > 0 ? (i / at) * 1000 : 0)}ms` : '0ms' });
  return (
    <div ref={ref} className="relative">
      <div className="absolute left-0 right-0 top-[15px] h-[2px] rounded-full bg-line" />
      <div className="absolute left-0 top-[15px] h-[2px] rounded-full bg-cobalt" style={{ width: on ? `${(at / (TRACK.length - 1)) * 100}%` : '0%', transition: 'width 1150ms cubic-bezier(.65,0,.35,1) 150ms' }} />
      <ol className="relative grid grid-cols-6">
        {TRACK.map((s, i) => (
          <li key={s} className="flex flex-col items-center gap-2 text-center">
            <span style={lit(i)} className={`grid h-8 w-8 place-items-center rounded-full border-2 text-[11px] font-semibold transition-[background-color,border-color,color,box-shadow] duration-500 ${reached(i) && i < at ? 'border-cobalt bg-cobalt text-white' : reached(i) && i === at ? 'border-cobalt-300 bg-cobalt-50 text-heading ring-4 ring-cobalt/10' : 'border-line-strong bg-surface text-ink-faint'}`}>{i < at ? <Check size={14} /> : i === at && s === 'shipped' ? <Truck size={14} /> : i + 1}</span>
            <span className={`text-[10.5px] font-semibold sm:text-xs ${i <= at ? 'text-heading' : 'text-ink-faint'}`}>{TRACK_LABEL[s]}</span>
          </li>))}
      </ol>
    </div>
  );
}

export default function OrderDetail() {
  const { id } = useParams(); const { user } = useAuth(); const toast = useToast();
  const d = useFetch(`/orders/${id}`); const o = d.data?.order; const dispute = d.data?.dispute;
  const fulfiller = user.role === 'seller' || user.role === 'supplier';
  const startChat = useStartChat();
  const [review, setReview] = useState(null); const [disp, setDisp] = useState(null); const [entry, setEntry] = useState(''); const [entryFile, setEntryFile] = useState(null);
  const [confirm, setConfirm] = useState(null); const [busy, setBusy] = useState(false); const [tracking, setTracking] = useState('');
  const run = async (fn, ok) => { setBusy(true); try { await fn(); toast(ok); setConfirm(null); d.reload(); return true; } catch (x) { toast(errMsg(x), 'error'); return false; } finally { setBusy(false); } };
  const party = fulfiller ? { icon: User, label: 'Buyer', name: o?.buyer?.name, email: o?.buyer?.email, phone: o?.buyer?.phone } : { icon: Store, label: 'Seller', name: o?.seller?.businessName || o?.seller?.name, email: o?.seller?.email, phone: o?.seller?.phone };
  return (
    <State f={d}>{o && (
      <>
        <Link to={`/${user.role}/orders`} className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-slate transition hover:text-heading"><ArrowLeft size={15} /> All orders</Link>
        <section className="relative mb-6 overflow-hidden rounded-xl border border-cobalt-50 bg-white p-6 sm:p-8">
                    <NetworkMesh className="pointer-events-none absolute -right-16 -top-10 h-64 w-[460px] opacity-25" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div><p className="tnum text-[11px] uppercase tracking-[.18em] text-cobalt-300">Order {o.orderNumber}</p><h1 className="mt-2 max-w-2xl text-[34px] leading-[1.05] sm:text-[42px]">{o.item.title}</h1>
              <p className="mt-2 text-sm text-slate">Placed {dateFmt(o.createdAt)} · {o.kind === 'product' ? 'Catalogue purchase' : o.kind === 'sourcing' ? 'Supplier offer' : 'Accepted offer'}
                {o.request && <> · <Link className="text-cobalt-300 hover:underline" to={`/${user.role === 'supplier' ? 'supplier' : user.role}/requests/${o.request}`}>View request</Link></>}</p></div>
            <div className="flex gap-2"><Badge status={o.paymentStatus} /><Badge status={o.status} /></div>
          </div>
          <div className="relative mt-8"><Tracker status={o.status} /></div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6">
            <Section title="Order summary" action={<button className="btn-ghost btn-sm" onClick={() => window.print()}><FileText size={13} /> Invoice</button>}>
              {o.items?.length ? (
                <ul className="-mt-1 divide-y divide-line">{o.items.map((i) => (
                  <li key={String(i.product)} className="flex items-center gap-4 py-3">
                    <Link to={`/products/${i.product}`} className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-2">{i.image && <img src={img(i.image, 200, '1:1')} alt="" className="h-full w-full object-cover" />}</Link>
                    <div className="min-w-0 flex-1"><Link to={`/products/${i.product}`} className="truncate font-medium text-heading hover:text-cobalt-700">{i.title}</Link>{i.variant && <p className="text-xs text-slate">{i.variant}</p>}<p className="tnum text-xs text-ink-faint">{i.quantity} × {money(i.unitPrice)}</p></div>
                    <span className="tnum font-medium text-heading">{money(i.quantity * i.unitPrice)}</span>
                    {user.role === 'buyer' && ['delivered', 'completed'].includes(o.status) && !i.reviewed && <button className="btn-secondary btn-sm" onClick={() => setReview({ product: i.product, title: i.title, rating: 5, comment: '' })}><Star size={13} /> Review</button>}
                  </li>))}</ul>
              ) : <dl className="grid grid-cols-3 gap-5"><Fact k="Unit price" v={money(o.item.unitPrice)} /><Fact k="Quantity" v={o.item.quantity} /><Fact k="Total" v={money(o.total)} strong /></dl>}
              <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
                <div className="flex justify-between"><dt className="text-slate">Subtotal</dt><dd className="tnum">{money(o.subtotal ?? o.total)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate">Delivery</dt><dd className="tnum">{o.deliveryFee ? money(o.deliveryFee) : 'Included'}</dd></div>
                <div className="flex justify-between font-semibold text-heading"><dt>Total</dt><dd className="tnum">{money(o.total)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate">Payment method</dt><dd>{PAY[o.paymentMethod || 'cod']}{o.payment?.test && <span className="ml-1.5 rounded bg-brass-light px-1.5 text-[10.5px] text-brass-dark">test mode</span>}</dd></div>
                {o.payment?.ref && <div className="flex justify-between"><dt className="text-slate">Payment reference</dt><dd className="tnum">{o.payment.ref}</dd></div>}
                {fulfiller && o.commission ? <div className="flex justify-between"><dt className="text-slate">Platform commission</dt><dd className="tnum">− {money(o.commission)}</dd></div> : null}
              </dl>
              {o.item.description && <p dir="auto" className="mt-5 border-t border-line pt-4 text-sm text-slate">{o.item.description}</p>}
              {user.role === 'buyer' && o.kind !== 'product' && ['delivered', 'completed'].includes(o.status) && !o.reviewed && <button className="btn-secondary mt-4" onClick={() => setReview({ rating: 5, comment: '', title: o.item.title })}><Star size={14} /> Review this order</button>}
              {o.reviewed && user.role === 'buyer' && <p className="mt-4 text-xs text-emerald-700">Thanks, your review was posted.</p>}
            </Section>
            {dispute && (
              <Section title="Dispute" action={<Badge status={dispute.status}>{label(dispute.status)}</Badge>}>
                <p className="text-sm"><span className="font-medium text-heading">Reason:</span> {dispute.reason}</p>
                {dispute.resolution && <p className="mt-2 rounded-lg bg-surface-2 p-3 text-sm"><span className="font-medium text-heading">Decision:</span> {dispute.resolution}</p>}
                <ol className="mt-4 space-y-3">{dispute.entries.map((e, i) => (
                  <li key={i} className="rounded-lg border border-line p-3 text-sm"><p className="text-xs text-ink-faint"><span className="font-medium capitalize text-heading">{e.role}</span> · {e.by?.businessName || e.by?.name} · {new Date(e.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                    {e.text && <p dir="auto" className="mt-1 whitespace-pre-line text-slate">{e.text}</p>}{e.image && <a href={img(e.image, 1600)} target="_blank" rel="noreferrer"><img src={img(e.image, 400)} alt="Evidence" className="mt-2 max-h-40 rounded-lg" /></a>}</li>))}</ol>
                {['open', 'under_review'].includes(dispute.status) && (
                  <div className="mt-4 space-y-2">
                    <textarea dir="auto" className="input" rows={2} placeholder="Add a statement or evidence" value={entry} onChange={(e) => setEntry(e.target.value)} />
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate"><ImagePlus size={14} />{entryFile ? entryFile.name : 'Attach photo'}<input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={(e) => setEntryFile(e.target.files[0] || null)} /></label>
                      <button className="btn-primary btn-sm" disabled={busy || (!entry.trim() && !entryFile)} onClick={() => { const fd = new FormData(); if (entry.trim()) fd.append('text', entry.trim()); if (entryFile) fd.append('image', entryFile); run(() => api.post(`/disputes/${dispute._id}/entries`, fd), 'Statement added').then((ok) => { if (ok) { setEntry(''); setEntryFile(null); } }); }}>Add statement</button>
                    </div>
                  </div>)}
              </Section>)}
            <div className="grid gap-6 md:grid-cols-2">
              <Section title="Delivery">
                <p className="flex gap-2 whitespace-pre-line text-sm text-graphite"><MapPin size={16} className="mt-0.5 shrink-0 text-cobalt" />{o.shippingAddress}</p>
                {o.trackingNote && <div className="mt-4 rounded-xl bg-cobalt-50 p-3 text-sm text-cobalt-700"><p className="flex items-center gap-1.5 font-semibold"><Truck size={14} /> Tracking note</p><p className="mt-1">{o.trackingNote}</p></div>}
              </Section>
              <Section title={party.label}>
                <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-cobalt text-white"><party.icon size={18} /></span><p className="font-semibold text-heading">{party.name}</p></div>
                <div className="mt-4 space-y-2 text-sm text-slate">{party.email && <p className="flex items-center gap-2"><Mail size={14} className="text-cobalt" />{party.email}</p>}{party.phone && <p className="flex items-center gap-2"><Phone size={14} className="text-cobalt" />{party.phone}</p>}</div>
              </Section>
            </div>
          </div>
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            {(user.role === 'buyer' || fulfiller) && <button className="btn-secondary w-full" onClick={() => startChat('order', o._id).catch((x) => toast(errMsg(x), 'error'))}><MessageSquare size={15} /> {user.role === 'buyer' ? `Contact ${o.seller?.role === 'supplier' ? 'supplier' : 'seller'}` : 'Message buyer'}</button>}
            {fulfiller && !['delivered', 'completed', 'cancelled'].includes(o.status) && (
              <div className="panel space-y-3 p-5"><h3 className="text-[15px] text-heading">Manage order</h3>
                {NEXT[o.status] === 'shipped' || o.status === 'processing' ? <Field label="Tracking note (optional)"><input className="input" value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="Courier and tracking number" /></Field> : null}
                {NEXT[o.status] && <button className="btn-primary w-full" disabled={busy} onClick={() => run(() => api.patch(`/orders/${id}/status`, { status: NEXT[o.status], trackingNote: tracking || undefined }), `Order updated: ${TRACK_LABEL[NEXT[o.status]]}`)}>{NEXT_LABEL[NEXT[o.status]]}</button>}
                {o.status !== 'shipped' && <button className="btn-danger w-full" onClick={() => setConfirm('seller-cancel')}>Cancel order</button>}
              </div>)}
            {fulfiller && o.status !== 'cancelled' && (
              <div className="panel p-5"><Field label="Payment status (recorded manually)"><select className="input" value={o.paymentStatus} onChange={(e) => run(() => api.patch(`/orders/${id}/payment`, { paymentStatus: e.target.value }), 'Payment status updated')}><option value="awaiting_payment">Awaiting payment</option><option value="paid">Paid</option><option value="refunded">Refunded</option></select></Field></div>)}
            {user.role === 'buyer' && o.status === 'delivered' && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5"><p className="font-semibold text-emerald-900">Has your order arrived?</p><p className="mt-1 text-sm text-emerald-800">Confirm receipt to complete the order.</p><button className="btn-primary mt-4 w-full" disabled={busy} onClick={() => run(() => api.post(`/orders/${id}/complete`), 'Order completed')}>Confirm I received it</button></div>}
            {user.role === 'buyer' && ['pending', 'failed'].includes(o.payment?.status) && o.status !== 'cancelled' && (
              <div className="rounded-xl border border-cobalt/20 bg-cobalt-50/60 p-5"><p className="font-semibold text-heading">{o.payment.status === 'failed' ? 'Payment failed' : 'Payment pending'}</p><p className="mt-1 text-sm text-slate">Complete your {PAY[o.paymentMethod]} payment of {money(o.total)}.</p><Link to={`/pay?orders=${o._id}`} className="btn-primary mt-4 w-full">Pay now</Link></div>)}
            {user.role === 'buyer' && o.status === 'pending' && <button className="btn-danger w-full" onClick={() => setConfirm('buyer-cancel')}>Cancel order</button>}
            {user.role === 'buyer' && !dispute && ['shipped', 'delivered', 'completed'].includes(o.status) && <button className="btn-ghost w-full" onClick={() => setDisp({ reason: '', details: '' })}><Scale size={15} /> Report a problem</button>}
            <div className="panel p-5"><h3 className="mb-4 text-[15px] text-heading">Status timeline</h3><Timeline items={o.statusHistory} /></div>
          </aside>
        </div>
        {review && (
          <Modal title={`Review: ${review.title}`} onClose={() => setReview(null)}>
            <p className="label">Your rating</p>
            <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" onClick={() => setReview({ ...review, rating: n })} aria-label={`${n} stars`}><Star size={28} className={n <= review.rating ? 'fill-brass text-brass' : 'text-line-strong'} /></button>)}</div>
            <div className="mt-4"><Field label="Your review (optional)"><textarea dir="auto" className="input" rows={4} value={review.comment} onChange={(e) => setReview({ ...review, comment: e.target.value })} placeholder="What did you like or dislike?" /></Field></div>
            <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setReview(null)}>Cancel</button>
              <button className="btn-primary" disabled={busy} onClick={() => run(() => api.post('/reviews', { order: o._id, product: review.product, rating: review.rating, comment: review.comment }), 'Review posted').then((ok) => ok && setReview(null))}>Post review</button></div>
          </Modal>)}
        {disp && (
          <Modal title="Report a problem with this order" onClose={() => setDisp(null)}>
            <p className="mb-4 text-sm text-slate">An admin reviews the case with you and the seller. Message the seller first if it can be sorted out directly.</p>
            <Field label="What went wrong?"><select className="input" value={disp.reason} onChange={(e) => setDisp({ ...disp, reason: e.target.value })}><option value="">Choose a reason</option>{['Item not received', 'Item not as described', 'Damaged or defective', 'Wrong item or quantity', 'Refund not received', 'Other'].map((x) => <option key={x}>{x}</option>)}</select></Field>
            <div className="mt-4"><Field label="Details"><textarea dir="auto" className="input" rows={4} value={disp.details} onChange={(e) => setDisp({ ...disp, details: e.target.value })} /></Field></div>
            <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setDisp(null)}>Cancel</button>
              <button className="btn-primary" disabled={busy || !disp.reason} onClick={() => run(() => api.post('/disputes', { order: o._id, ...disp }), 'Dispute opened').then((ok) => ok && setDisp(null))}>Open dispute</button></div>
          </Modal>)}
        {confirm && <Confirm danger title="Cancel order" message={o.kind === 'product' ? 'Reserved stock is returned to the seller.' : 'Reserved stock is returned and the request reopens for new offers.'} confirmLabel="Cancel order" busy={busy} onClose={() => setConfirm(null)}
          onConfirm={() => run(() => (confirm === 'buyer-cancel' ? api.post(`/orders/${id}/cancel`) : api.patch(`/orders/${id}/status`, { status: 'cancelled' })), 'Order cancelled')} />}
      </>)}
    </State>
  );
}
