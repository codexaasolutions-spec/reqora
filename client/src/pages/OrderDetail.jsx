import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, MapPin, Truck, Mail, Phone, Store, User } from 'lucide-react';
import api, { errMsg, money, dateFmt } from '../lib/api';
import useFetch from '../lib/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { State, Badge, Timeline, Confirm, Field, Fact, Section } from '../components/ui';
import { NetworkMesh } from '../components/Brand';
import { useInView } from '../components/Motion';

const NEXT = { pending: 'confirmed', confirmed: 'processing', processing: 'shipped', shipped: 'delivered' };
const TRACK = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'completed'];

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
            <span className={`text-[10.5px] font-semibold capitalize sm:text-xs ${i <= at ? 'text-heading' : 'text-ink-faint'}`}>{s}</span>
          </li>))}
      </ol>
    </div>
  );
}

export default function OrderDetail() {
  const { id } = useParams(); const { user } = useAuth(); const toast = useToast();
  const d = useFetch(`/orders/${id}`); const o = d.data?.order;
  const [confirm, setConfirm] = useState(null); const [busy, setBusy] = useState(false); const [tracking, setTracking] = useState('');
  const run = async (fn, ok) => { setBusy(true); try { await fn(); toast(ok); setConfirm(null); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); } };
  const party = user.role === 'seller' ? { icon: User, label: 'Buyer', name: o?.buyer?.name, email: o?.buyer?.email, phone: o?.buyer?.phone } : { icon: Store, label: 'Seller', name: o?.seller?.businessName || o?.seller?.name, email: o?.seller?.email, phone: o?.seller?.phone };
  return (
    <State f={d}>{o && (
      <>
        <Link to={`/${user.role}/orders`} className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-slate transition hover:text-heading"><ArrowLeft size={15} /> All orders</Link>
        <section className="relative mb-6 overflow-hidden rounded-xl border border-cobalt-50 bg-gradient-to-br from-cobalt-50 via-white to-teal-50 p-6 sm:p-8">
                    <NetworkMesh className="pointer-events-none absolute -right-16 -top-10 h-64 w-[460px] opacity-25" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div><p className="tnum text-[11px] uppercase tracking-[.18em] text-cobalt-300">Order {o.orderNumber}</p><h1 className="mt-2 max-w-2xl text-[34px] leading-[1.05] sm:text-[42px]">{o.item.title}</h1><p className="mt-2 text-sm text-slate">Placed {dateFmt(o.createdAt)}</p></div>
            <div className="flex gap-2"><Badge status={o.paymentStatus} /><Badge status={o.status} /></div>
          </div>
          <div className="relative mt-8"><Tracker status={o.status} /></div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6">
            <Section title="Order summary">
              <dl className="grid grid-cols-3 gap-5"><Fact k="Unit price" v={money(o.item.unitPrice)} /><Fact k="Quantity" v={o.item.quantity} /><Fact k="Total" v={money(o.total)} strong /></dl>
              {o.item.description && <p className="mt-5 border-t border-line pt-4 text-sm text-slate">{o.item.description}</p>}
              <p className="mt-4 tnum text-[11px] text-ink-faint">Price and quantity are a snapshot of the accepted offer and do not change later.</p>
            </Section>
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
            {user.role === 'seller' && !['delivered', 'completed', 'cancelled'].includes(o.status) && (
              <div className="panel space-y-3 p-5"><h3 className="text-[15px] text-heading">Manage order</h3>
                {NEXT[o.status] === 'shipped' || o.status === 'processing' ? <Field label="Tracking note (optional)"><input className="input" value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="Courier and tracking number" /></Field> : null}
                {NEXT[o.status] && <button className="btn-primary w-full" disabled={busy} onClick={() => run(() => api.patch(`/orders/${id}/status`, { status: NEXT[o.status], trackingNote: tracking || undefined }), `Order marked ${NEXT[o.status]}`)}>Mark as {NEXT[o.status]}</button>}
                {o.status !== 'shipped' && <button className="btn-danger w-full" onClick={() => setConfirm('seller-cancel')}>Cancel order</button>}
              </div>)}
            {user.role === 'seller' && o.status !== 'cancelled' && (
              <div className="panel p-5"><Field label="Payment status (recorded manually)"><select className="input" value={o.paymentStatus} onChange={(e) => run(() => api.patch(`/orders/${id}/payment`, { paymentStatus: e.target.value }), 'Payment status updated')}><option value="awaiting_payment">Awaiting payment</option><option value="paid">Paid</option><option value="refunded">Refunded</option></select></Field></div>)}
            {user.role === 'buyer' && o.status === 'delivered' && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5"><p className="font-semibold text-emerald-900">Has your order arrived?</p><p className="mt-1 text-sm text-emerald-800">Confirm receipt to complete the order.</p><button className="btn-primary mt-4 w-full" disabled={busy} onClick={() => run(() => api.post(`/orders/${id}/complete`), 'Order completed')}>Confirm I received it</button></div>}
            {user.role === 'buyer' && o.status === 'pending' && <button className="btn-danger w-full" onClick={() => setConfirm('buyer-cancel')}>Cancel order</button>}
            <div className="panel p-5"><h3 className="mb-4 text-[15px] text-heading">Status timeline</h3><Timeline items={o.statusHistory} /></div>
          </aside>
        </div>
        {confirm && <Confirm danger title="Cancel order" message="Reserved stock is returned and the request reopens for new offers." confirmLabel="Cancel order" busy={busy} onClose={() => setConfirm(null)}
          onConfirm={() => run(() => (confirm === 'buyer-cancel' ? api.post(`/orders/${id}/cancel`) : api.patch(`/orders/${id}/status`, { status: 'cancelled' })), 'Order cancelled')} />}
      </>)}
    </State>
  );
}
