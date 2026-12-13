import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight, MapPin, Wallet, CheckCircle2, Store, Lock, XCircle, FlaskConical, Smartphone, CreditCard, Banknote } from 'lucide-react';
import api, { errMsg, money, img } from '../lib/api';
import useFetch from '../lib/useFetch';
import { useCart, lineKey } from '../context/CartContext';
import { useT } from '../context/LangContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Empty, Field, State } from '../components/ui';

const Wrap = ({ title, children }) => (
  <div className="mx-auto max-w-6xl px-5 py-10 lg:px-8">
    <h1 className="mb-8 text-[30px] leading-tight sm:text-[36px]">{title}</h1>
    {children}
  </div>
);

// Groups cart lines by seller: each seller ships (and charges delivery) separately.
const groupBySeller = (items) => Object.values(items.reduce((acc, i) => {
  (acc[i.seller] ||= { seller: i.seller, sellerName: i.sellerName, items: [] }).items.push(i);
  return acc;
}, {}));

function useTotals(items) {
  const s = useFetch('/public/settings');
  const fee = Number(s.data?.deliveryFee ?? 0);
  const groups = groupBySeller(items);
  const subtotal = items.reduce((t, i) => t + i.price * i.quantity, 0);
  const delivery = fee * groups.length;
  return { groups, subtotal, delivery, fee, total: subtotal + delivery, paymentMode: s.data?.paymentMode, cardLive: !!s.data?.cardLive };
}

const Summary = ({ t, children }) => { const tr = useT(); return (
  <aside className="panel h-fit space-y-3 p-5 lg:sticky lg:top-24">
    <h2 className="text-[15px] font-semibold">Order summary</h2>
    <div className="flex justify-between text-sm"><span className="text-slate">{tr('Subtotal')}</span><span className="tnum font-medium text-heading">{money(t.subtotal)}</span></div>
    <div className="flex justify-between text-sm"><span className="text-slate">Delivery ({t.groups.length} {t.groups.length === 1 ? 'seller' : 'sellers'} × {money(t.fee)})</span><span className="tnum font-medium text-heading">{money(t.delivery)}</span></div>
    <div className="flex justify-between border-t border-line pt-3"><span className="font-semibold text-heading">{tr('Total')}</span><span className="tnum text-lg font-semibold text-heading">{money(t.total)}</span></div>
    {children}
  </aside>
); };

export default function Cart() {
  const { items, update, remove } = useCart(); const tr = useT();
  const t = useTotals(items);
  return (
    <Wrap title={tr('Your cart')}>
      {!items.length ? <Empty title="Your cart is empty" hint="Browse the marketplace, or post a request if you can't find what you need." action={<Link to="/products" className="btn-primary">Shop products</Link>} /> : (
        <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6">
            {t.groups.map((g) => (
              <section key={g.seller} className="panel overflow-hidden">
                <p className="flex items-center gap-2 border-b border-line px-5 py-3 text-sm font-medium text-heading"><Store size={15} className="text-ink-faint" /> {g.sellerName}</p>
                <ul className="divide-y divide-line">{g.items.map((i) => (
                  <li key={lineKey(i)} className="flex gap-4 p-5">
                    <Link to={`/products/${i.product}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-surface-2">{i.image && <img src={img(i.image, 300, '1:1')} alt="" className="h-full w-full object-cover" />}</Link>
                    <div className="min-w-0 flex-1">
                      <Link to={`/products/${i.product}`} className="line-clamp-2 font-medium text-heading hover:text-cobalt-700">{i.name}</Link>
                      {i.variantLabel && <p className="mt-0.5 text-xs text-slate">{i.variantLabel}</p>}<p className="tnum mt-1 text-sm text-slate">{money(i.price)} each</p>
                      <div className="mt-3 flex items-center gap-3">
                        <div className="inline-flex items-center rounded-lg border border-line">
                          <button className="grid h-9 w-9 place-items-center text-slate hover:text-heading disabled:opacity-40" disabled={i.quantity <= 1} onClick={() => update(lineKey(i), i.quantity - 1)} aria-label="Decrease quantity"><Minus size={14} /></button>
                          <span className="tnum w-8 text-center text-sm font-medium">{i.quantity}</span>
                          <button className="grid h-9 w-9 place-items-center text-slate hover:text-heading disabled:opacity-40" disabled={i.stock && i.quantity >= i.stock} onClick={() => update(lineKey(i), i.quantity + 1)} aria-label="Increase quantity"><Plus size={14} /></button>
                        </div>
                        <button className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline" onClick={() => remove(lineKey(i))}><Trash2 size={13} /> Remove</button>
                      </div>
                    </div>
                    <p className="tnum shrink-0 font-semibold text-heading">{money(i.price * i.quantity)}</p>
                  </li>))}</ul>
              </section>))}
          </div>
          <Summary t={t}><Link to="/checkout" className="btn-primary w-full py-3">{tr('Proceed to checkout')} <ArrowRight size={15} className="rtl-flip" /></Link></Summary>
        </div>)}
    </Wrap>
  );
}

const METHODS = [['cod', 'Cash on delivery', Banknote], ['jazzcash', 'JazzCash', Smartphone], ['easypaisa', 'Easypaisa', Smartphone], ['card', 'Debit / credit card', CreditCard]];
const METHOD_NAME = { cod: 'Cash on delivery', jazzcash: 'JazzCash', easypaisa: 'Easypaisa', card: 'Card' };

export function Checkout() {
  const { items, clear } = useCart(); const tr = useT(); const { user } = useAuth(); const toast = useToast(); const loc = useLocation(); const nav = useNavigate();
  const t = useTotals(items);
  const [city, setCity] = useState(user?.city || '');
  const [address, setAddress] = useState(user?.address ? `${user.address}${user.city ? `, ${user.city}` : ''}` : '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [method, setMethod] = useState('cod'); const [busy, setBusy] = useState(false); const [done, setDone] = useState(null);

  if (done) return (
    <Wrap title="Order placed">
      <div className="panel max-w-2xl p-8">
        <CheckCircle2 size={36} className="text-emerald-600" />
        <p className="mt-4 text-lg font-semibold text-heading">Thank you. Your {done.length === 1 ? 'order has' : `${done.length} orders have`} been placed.</p>
        <p className="mt-1 text-sm text-slate">Each seller ships separately. Pay in cash when your parcel arrives.</p>
        <ul className="mt-6 divide-y divide-line rounded-xl border border-line">{done.map((o) => (
          <li key={o._id}><Link to={`/buyer/orders/${o._id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-surface-2"><span><span className="tnum font-medium text-cobalt">{o.orderNumber}</span> · {o.item.title}</span><span className="tnum font-semibold text-heading">{money(o.total)}</span></Link></li>))}</ul>
        <div className="mt-6 flex gap-2"><Link to="/buyer/orders" className="btn-primary">Track orders</Link><Link to="/products" className="btn-secondary">Continue shopping</Link></div>
      </div>
    </Wrap>
  );
  if (!items.length) return <Wrap title="Checkout"><Empty title="Your cart is empty" action={<Link to="/products" className="btn-primary">Shop products</Link>} /></Wrap>;
  if (!user) return <Wrap title="Checkout"><Empty title="Sign in to check out" hint="Your cart is saved on this device." action={<Link to="/login" state={{ from: loc.pathname }} className="btn-primary">Sign in</Link>} /></Wrap>;
  if (user.role !== 'buyer') return <Wrap title="Checkout"><Empty title="Checkout is for buyer accounts" hint="Sign in with a buyer account to place orders." /></Wrap>;

  const place = async () => {
    if (!address.trim()) return toast('Enter a delivery address', 'error');
    if (!city.trim()) return toast('Enter your delivery city', 'error');
    setBusy(true);
    try {
      const { data } = await api.post('/orders/checkout', { items: items.map((i) => ({ product: i.product, quantity: i.quantity, variant: i.variant || {} })), shippingAddress: `${address.trim()}${phone.trim() ? `\nPhone: ${phone.trim()}` : ''}`, paymentMethod: method, city: city.trim() });
      clear();
      if (method !== 'cod') nav(`/pay?orders=${data.orders.map((o) => o._id).join(',')}`);
      else { setDone(data.orders); window.scrollTo(0, 0); }
    } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); }
  };

  return (
    <Wrap title={tr('Checkout')}>
      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="panel p-6">
            <h2 className="mb-4 flex items-center gap-2 text-[15px] font-semibold"><span className="tnum grid h-6 w-6 place-items-center rounded-full bg-cobalt-50 text-xs text-cobalt">1</span><MapPin size={15} /> Delivery address</h2>
            <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
              <Field label="Full address"><textarea className="input" rows={3} required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House, street, area, city" /></Field>
              <Field label="City" hint="Some sellers deliver only to certain cities"><input className="input" required value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Sahiwal" /></Field>
              <Field label="Phone"><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03xx xxxxxxx" /></Field>
            </div>
          </section>
          <section className="panel p-6">
            <h2 className="mb-4 flex items-center gap-2 text-[15px] font-semibold"><span className="tnum grid h-6 w-6 place-items-center rounded-full bg-cobalt-50 text-xs text-cobalt">2</span><Wallet size={15} /> Payment method</h2>
            <div className="grid gap-2 sm:grid-cols-2">{METHODS.map(([v, l, Icon]) => {
              const on = v === 'cod' || t.paymentMode === 'test' || (v === 'card' && t.cardLive);
              return (
                <label key={v} className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${!on ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${method === v ? 'border-cobalt bg-cobalt-50/50' : 'border-line'}`}>
                  <span className="flex items-center gap-2.5"><input type="radio" name="pay" value={v} disabled={!on} checked={method === v} onChange={() => setMethod(v)} /><Icon size={16} className="text-ink-faint" />{l}</span>
                  {!on ? <span className="text-[11px] text-ink-faint">Not available</span> : v !== 'cod' && (t.paymentMode === 'test' ? <span className="rounded bg-brass-light px-1.5 py-0.5 text-[10.5px] font-medium text-brass-dark">Test mode</span> : <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10.5px] font-medium text-emerald-700">Secure</span>)}
                </label>);
            })}</div>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-faint"><Lock size={12} /> {method === 'cod' ? 'Pay in cash when your parcel arrives.' : t.paymentMode === 'live' ? 'You pay on Stripe\'s secure card page. REQORA never sees your card number.' : 'Online payments run in test mode: no real money is charged and no card or wallet details are collected.'}</p>
          </section>
          <section className="panel p-6">
            <h2 className="mb-4 flex items-center gap-2 text-[15px] font-semibold"><span className="tnum grid h-6 w-6 place-items-center rounded-full bg-cobalt-50 text-xs text-cobalt">3</span><ShoppingBag size={15} /> Review items</h2>
            {t.groups.map((g) => (
              <div key={g.seller} className="mb-4 last:mb-0">
                <p className="mb-2 text-xs font-medium uppercase tracking-[.06em] text-ink-faint">{g.sellerName} · ships separately</p>
                <ul className="divide-y divide-line rounded-xl border border-line">{g.items.map((i) => (
                  <li key={lineKey(i)} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span className="min-w-0 truncate text-heading">{i.name}{i.variantLabel && <span className="text-slate"> ({i.variantLabel})</span>} <span className="text-ink-faint">× {i.quantity}</span></span><span className="tnum shrink-0 font-medium">{money(i.price * i.quantity)}</span></li>))}</ul>
              </div>))}
          </section>
        </div>
        <Summary t={t}>
          <button className="btn-primary w-full py-3" disabled={busy} onClick={place}>{busy ? 'Placing order...' : method === 'cod' ? `Place order · ${money(t.total)}` : `Continue to ${METHOD_NAME[method]} · ${money(t.total)}`}</button>
          <p className="text-xs text-ink-faint">Stock and prices are confirmed when you place the order.</p>
        </Summary>
      </div>
    </Wrap>
  );
}

// Online payment step. In test mode the buyer chooses the outcome; nothing is charged and no payment details are entered.
export function Pay() {
  const [sp] = useSearchParams(); const toast = useToast(); const { user } = useAuth(); const loc = useLocation();
  const ids = (sp.get('orders') || '').split(',').filter(Boolean);
  const d = useFetch('/orders', { limit: 50 }, !!user && user.role === 'buyer');
  const [busy, setBusy] = useState(false); const [result, setResult] = useState(null);
  const st = useFetch('/public/settings'); const live = st.data?.paymentMode === 'live';
  // Back from Stripe: confirm with the server (it checks the payment with Stripe) once.
  const sessionId = sp.get('session_id'); const confirmed = useRef(false);
  useEffect(() => {
    if (!sessionId || !user || confirmed.current) return;
    confirmed.current = true; setBusy(true);
    api.post('/orders/pay/stripe/confirm', { sessionId }).then(({ data }) => { setResult(data); if (data.outcome !== 'paid') toast('The card payment did not go through. You can try again.', 'error'); })
      .catch((x) => toast(errMsg(x), 'error')).finally(() => setBusy(false));
  }, [sessionId, user]);
  const payCard = async () => {
    setBusy(true);
    try { const { data } = await api.post('/orders/pay/stripe', { orders: ids }); window.location.href = data.url; } catch (x) { toast(errMsg(x), 'error'); setBusy(false); }
  };
  if (!user) return <Wrap title="Payment"><Empty title="Sign in to pay" action={<Link to="/login" state={{ from: loc.pathname + loc.search }} className="btn-primary">Sign in</Link>} /></Wrap>;
  const orders = (result?.orders || d.data?.items || []).filter((o) => ids.includes(o._id));
  const total = orders.reduce((s, o) => s + o.total, 0);
  const method = orders[0]?.paymentMethod;
  const paid = orders.length > 0 && orders.every((o) => o.paymentStatus === 'paid');
  const pay = async (outcome) => {
    setBusy(true);
    try { const { data } = await api.post('/orders/pay', { orders: ids, outcome }); setResult(data); if (data.outcome === 'failed') toast('Payment failed. You can try again.', 'error'); }
    catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); }
  };
  return (
    <Wrap title="Payment">
      <State f={d}>{d.data && (!orders.length ? <Empty title="Nothing to pay" hint="These orders were not found." action={<Link to="/buyer/orders" className="btn-primary">My orders</Link>} /> : (
        <div className="panel max-w-xl p-7">
          {paid ? (<>
            <CheckCircle2 size={36} className="text-emerald-600" />
            <p className="mt-4 text-lg font-semibold text-heading">Payment received</p>
            <p className="mt-1 text-sm text-slate">{money(total)} paid with {METHOD_NAME[method]}{result?.ref ? ` · ref ${result.ref}` : ''}. The {orders.length === 1 ? 'seller has' : 'sellers have'} been notified.</p>
            {orders.some((o) => o.payment?.test) && <p className="mt-2 inline-flex items-center gap-1.5 rounded bg-brass-light px-2 py-1 text-xs text-brass-dark"><FlaskConical size={12} /> Test mode: no real money was charged.</p>}
            <ul className="mt-6 divide-y divide-line rounded-xl border border-line">{orders.map((o) => <li key={o._id}><Link to={`/buyer/orders/${o._id}`} className="flex justify-between gap-3 px-4 py-3 text-sm hover:bg-surface-2"><span><span className="tnum font-medium text-cobalt">{o.orderNumber}</span> · {o.item.title}</span><span className="tnum font-semibold">{money(o.total)}</span></Link></li>)}</ul>
            <div className="mt-6 flex gap-2"><Link to="/buyer/orders" className="btn-primary">Track orders</Link><Link to="/products" className="btn-secondary">Continue shopping</Link></div>
          </>) : (<>
            <p className="text-sm text-slate">Pay with</p>
            <p className="mt-1 text-2xl font-semibold text-heading">{METHOD_NAME[method]}</p>
            <p className="tnum mt-4 text-[34px] font-semibold text-heading">{money(total)}</p>
            <p className="text-sm text-slate">{orders.length} {orders.length === 1 ? 'order' : 'orders'}: {orders.map((o) => o.orderNumber).join(', ')}</p>
            {result?.outcome === 'failed' && <p className="mt-4 flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"><XCircle size={15} /> The payment did not go through. Try again, or cancel the order and choose cash on delivery.</p>}
            {sp.get('cancelled') && !result && <p className="mt-4 rounded-lg bg-surface-2 px-3 py-2 text-sm text-slate">You left the card page before paying. You can try again.</p>}
            {live && method === 'card' ? (<>
              <p className="mt-6 flex items-center gap-1.5 text-sm text-slate"><Lock size={14} /> You will pay on Stripe's secure page. REQORA never sees your card number.</p>
              <div className="mt-4 flex gap-2"><button className="btn-primary flex-1" disabled={busy} onClick={payCard}>{busy ? (sessionId ? 'Checking payment...' : 'Opening card page...') : `Pay ${money(total)} by card`}</button></div>
            </>) : (<>
            <div className="mt-6 rounded-xl border border-brass/30 bg-brass-light/60 p-4 text-sm text-brass-dark">
              <p className="flex items-center gap-1.5 font-semibold"><FlaskConical size={15} /> Test mode</p>
              <p className="mt-1">The {METHOD_NAME[method]} gateway is not connected to a live merchant account yet. Choose the result to continue. No money moves and no details are collected.</p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <button className="btn-primary flex-1" disabled={busy} onClick={() => pay('paid')}>{busy ? 'Processing...' : `Pay ${money(total)}`}</button>
              <button className="btn-secondary" disabled={busy} onClick={() => pay('failed')}>Simulate failure</button>
            </div>
            </>)}
            <Link to="/buyer/orders" className="mt-4 inline-block text-xs text-slate hover:text-heading">Pay later from My orders</Link>
          </>)}
        </div>))}
      </State>
    </Wrap>
  );
}
