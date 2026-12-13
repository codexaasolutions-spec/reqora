import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, ArrowRight, ChevronRight, Plus, AlertTriangle, Package, ShieldAlert, CheckCheck, Mail, Phone, MapPin, Building2, Scale, Wallet, Search } from 'lucide-react';
import api, { errMsg, money, dateFmt } from '../lib/api';
import useFetch from '../lib/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, State, Empty, Stat, Badge, Table, Field, Tabs, Pager, Section } from '../components/ui';
import { Ring, StackBar, Bars, Funnel } from '../components/Charts';
import { pushStatus, enablePush, disablePush } from '../lib/push';

const hello = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

// Overview header shared by every role.
const Band = ({ eyebrow, title, sub, children }) => (
  <div className="page-heading mb-8 flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0">
      <p className="text-[13px] text-ink-faint">{eyebrow}</p>
      <h1 className="mt-1 text-[28px] leading-tight sm:text-[32px]">{title}</h1>
      {sub && <p className="mt-1.5 max-w-xl text-sm text-slate">{sub}</p>}
    </div>
    {children && <div className="flex flex-wrap gap-2">{children}</div>}
  </div>
);
const ViewAll = ({ to, children = 'View all' }) => <Link to={to} className="text-[13px] font-medium text-cobalt-300 hover:text-heading">{children}</Link>;

const Recent = ({ items, to, empty, render }) => items?.length ? (
  <ul className="-my-2 divide-y divide-line">
    {items.map((r) => (
      <li key={r._id}><Link to={to(r)} className="group flex items-center justify-between gap-3 py-3">
        <span className="min-w-0"><span className="block truncate text-sm font-medium text-heading group-hover:text-cobalt-300">{render(r)}</span>
          <span className="text-xs text-ink-faint">{dateFmt(r.updatedAt || r.createdAt)}</span></span>
        <span className="flex shrink-0 items-center gap-2"><Badge status={r.status} /><ChevronRight size={15} className="text-ink-faint" /></span>
      </Link></li>
    ))}
  </ul>
) : <p className="py-6 text-center text-sm text-slate">{empty}</p>;

export function Overview() {
  const { user } = useAuth();
  const d = useFetch('/dashboard');
  const Comp = { buyer: BuyerOverview, seller: SellerOverview, supplier: SupplierOverview, admin: AdminOverview }[user.role];
  return <State f={d} rows={5}>{d.data && <Comp s={d.data.stats} recent={d.data.recent} user={user} />}</State>;
}

function BuyerOverview({ s, recent, user }) {
  const nav = useNavigate(); const [q, setQ] = useState('');
  return (
    <>
      <Band eyebrow="Buyer portal" title={`${hello()}, ${user.name.split(' ')[0]}`} sub="Post what you need and compare the offers sellers send you." />
      <form onSubmit={(e) => { e.preventDefault(); nav(`/buyer/requests/new${q.trim() ? `?title=${encodeURIComponent(q.trim())}` : ''}`); }} className="mb-6 flex items-center gap-2 rounded-xl border border-line bg-surface p-1.5 pl-4 focus-within:border-cobalt">
        <Plus size={17} className="shrink-0 text-ink-faint" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="What do you need? Start a new request…" aria-label="What do you need?" className="min-w-0 flex-1 bg-transparent py-2 text-sm text-heading placeholder:text-ink-faint focus:outline-none" />
        <button className="btn-primary py-2">New request</button>
      </form>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Awaiting your decision" value={s.awaitingDecision} hint="Requests with offers to review" accent icon={Scale} />
        <Stat label="Active requests" value={s.activeRequests} hint={`${s.totalRequests} posted in total`} />
        <Stat label="Active orders" value={s.activeOrders} hint="Being prepared or on the way" />
        <Stat label="Completed orders" value={s.completedOrders} hint="Received and confirmed" />
      </div>
      {s.awaitingDecision > 0 && <Link to="/buyer/requests?status=offers_received" className="mt-4 flex items-center justify-between rounded-xl border border-brass/30 bg-brass-light px-4 py-3 text-sm font-medium text-brass-dark">You have offers waiting for a decision <ArrowRight size={15} /></Link>}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <Section title="Request pipeline">
          <Funnel steps={[{ label: 'Total posted', value: s.totalRequests }, { label: 'Still active', value: s.activeRequests }, { label: 'Need decision', value: s.awaitingDecision, color: 'bg-brass' }, { label: 'Active orders', value: s.activeOrders, color: 'bg-emerald-500' }]} />
        </Section>
        <Section title="Recent requests" action={<ViewAll to="/buyer/requests" />}>
          <Recent items={recent} to={(r) => `/buyer/requests/${r._id}`} render={(r) => r.title} empty="No requests yet. Post your first one to start receiving offers." />
        </Section>
      </div>
    </>
  );
}

function SellerOverview({ s, recent, user }) {
  return (
    <>
      <Band eyebrow="Seller studio" title={user.businessName || user.name} sub="Your catalogue, buyer demand and fulfilment.">
        <Link to="/seller/products" className="btn-secondary"><Plus size={15} /> Add product</Link>
        <Link to="/seller/insights" className="btn-secondary">Insights</Link>
        <Link to="/seller/requests" className="btn-primary">Answer requests <ArrowRight size={15} /></Link>
      </Band>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Paid revenue" value={money(s.paidRevenue)} hint="Orders marked as paid" accent icon={Wallet} />
        <Stat label="Open requests" value={s.openRequests} hint="Demand you can answer" />
        <Stat label="Active products" value={s.activeProducts} />
        <Stat label="Active orders" value={s.activeOrders} />
        <Stat label="Completed" value={s.completedOrders} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Section title="Offer acceptance">
          <div className="flex items-center gap-5">
            <Ring value={s.acceptanceRate ?? 0} size={104} label="Offer acceptance"><p className="tnum text-xl font-semibold text-heading">{s.acceptanceRate === null ? '—' : `${s.acceptanceRate}%`}</p></Ring>
            <div className="text-sm text-slate"><p>{s.acceptanceRate === null ? 'Submit your first offer to start tracking.' : `${s.acceptedOffers} of ${s.totalOffers} offers accepted.`}</p>
              <p className="mt-2"><span className="tnum font-medium text-heading">{s.pendingOffers}</span> pending</p></div>
          </div>
        </Section>
        <Section title="Inventory alerts" action={<ViewAll to="/seller/products">Manage</ViewAll>}>
          {s.lowStock?.length ? <ul className="-my-2 divide-y divide-line">{s.lowStock.map((p) => (
            <li key={p._id || p.name} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="flex min-w-0 items-center gap-2 text-heading"><AlertTriangle size={14} className="shrink-0 text-brass-dark" /><span className="truncate">{p.name}</span></span><span className="tnum shrink-0 text-xs text-brass-dark">{p.stock ?? 'low'} left</span></li>))}</ul>
            : <p className="flex items-center gap-2 text-sm text-slate"><Package size={15} className="text-emerald-500" /> All products are above their low-stock threshold.</p>}
        </Section>
        <Section title="Recent orders" action={<ViewAll to="/seller/orders" />}>
          <Recent items={recent} to={(r) => `/seller/orders/${r._id}`} render={(r) => <>{r.orderNumber} <span className="font-normal text-slate">· {money(r.total)}</span></>} empty="Orders appear when a buyer accepts one of your offers." />
        </Section>
      </div>
    </>
  );
}

function SupplierOverview({ s, recent, user }) {
  const done = s.acceptedOffers ? Math.round((s.completed / s.acceptedOffers) * 100) : 0;
  return (
    <>
      <Band eyebrow="Supplier hub" title={user.businessName || user.name} sub="Requests sellers could not supply, waiting for your quote.">
        <Link to="/supplier/offers?tab=accepted" className="btn-secondary">Accepted work</Link>
        <Link to="/supplier/requests" className="btn-primary">Browse opportunities <ArrowRight size={15} /></Link>
      </Band>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Open opportunities" value={s.availableRequests} hint="Escalated by sellers" accent icon={Search} />
        <Stat label="Pending quotes" value={s.pendingOffers} />
        <Stat label="In fulfilment" value={s.pendingFulfillment} />
        <Stat label="Active orders" value={s.activeOrders} hint="Orders from accepted offers" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Section title="Quote & fulfilment flow">
          <Bars items={[{ label: 'Pending quotes', value: s.pendingOffers, color: 'bg-brass' }, { label: 'Accepted', value: s.acceptedOffers, color: 'bg-cobalt' }, { label: 'In fulfilment', value: s.pendingFulfillment, color: 'bg-mistblue-dark' }, { label: 'Delivered', value: s.completed, color: 'bg-emerald-500' }]} />
        </Section>
        <Section title="Fulfilment completion">
          <div className="flex items-center gap-5">
            <Ring value={done} size={104} tone="#15803D" label="Fulfilment completion"><p className="tnum text-xl font-semibold text-heading">{done}%</p></Ring>
            <p className="text-sm text-slate">{s.completed} of {s.acceptedOffers} accepted offers delivered.</p>
          </div>
        </Section>
      </div>
      <Section className="mt-6" title="Recent sourcing offers" action={<ViewAll to="/supplier/offers" />}>
        <Recent items={recent} to={(r) => `/supplier/requests/${r.request?._id}`} render={(r) => <>{r.request?.title || 'Request'} <span className="font-normal text-slate">· {money(r.price)} × {r.quantity}</span></>} empty="Submit a sourcing offer on an open opportunity to see it here." />
      </Section>
    </>
  );
}

function AdminOverview({ s, recent }) {
  const activePct = s.requests ? Math.round((s.activeRequests / s.requests) * 100) : 0;
  return (
    <>
      <Band eyebrow="Admin console" title="Platform overview" sub="Live figures across users, catalogue, demand and orders.">
        <Link to="/admin/users" className="btn-secondary">Manage users</Link>
      </Band>
      {[[s.pendingApprovals, 'product listings awaiting approval', '/admin/products?approval=pending'], [s.openDisputes, 'open disputes', '/admin/disputes'], [s.openFlags, 'flagged items to review', '/admin/flags'], [s.pendingPayouts, 'payout requests', '/admin/payouts']].filter(([n]) => n > 0).map(([n, t, to]) => (
        <Link key={to} to={to} className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-brass/30 bg-brass-light px-4 py-3 text-sm font-medium text-brass-dark"><span className="flex items-center gap-2.5"><ShieldAlert size={16} />{n} {t}</span><ArrowRight size={15} /></Link>))}
      {s.pendingVerification > 0 && (
        <Link to="/admin/users?status=pending" className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-brass/30 bg-brass-light px-4 py-3 text-sm font-medium text-brass-dark">
          <span className="flex items-center gap-2.5"><ShieldAlert size={16} />{s.pendingVerification} business {s.pendingVerification === 1 ? 'account is' : 'accounts are'} awaiting verification</span><ArrowRight size={15} /></Link>)}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        <Stat label="Order value" value={money(s.orderValue)} accent icon={Wallet} />
        <Stat label="Users" value={s.users} />
        <Stat label="Products" value={s.products} />
        <Stat label="Requests" value={s.requests} hint={`${s.activeRequests} active`} />
        <Stat label="Offers" value={s.offers} />
        <Stat label="Active orders" value={s.activeOrders} hint={`${s.completedOrders} completed`} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        <Stat label="Platform revenue" value={money(s.platformRevenue)} hint="Commission on completed orders" />
        <Stat label="Verified sellers" value={s.verifiedSellers} />
        <Stat label="Verified suppliers" value={s.verifiedSuppliers} />
        <Stat label="Fulfilled requests" value={s.fulfilledRequests} />
        <Stat label="Open disputes" value={s.openDisputes} tone={s.openDisputes ? 'warn' : undefined} />
        <Stat label="Flagged items" value={s.openFlags} tone={s.openFlags ? 'warn' : undefined} />
      </div>
      {s.months && <Section className="mt-6" title="Requests and orders, last 6 months">
        <div className="grid gap-6 md:grid-cols-2"><div><p className="mb-2 text-xs text-ink-faint">Requests</p><Bars items={s.months.map((m) => ({ label: m.month, value: m.requests, color: 'bg-cobalt' }))} /></div><div><p className="mb-2 text-xs text-ink-faint">Orders</p><Bars items={s.months.map((m) => ({ label: m.month, value: m.orders, color: 'bg-emerald-500' }))} /></div></div>
      </Section>}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Section title="User composition" className="lg:col-span-2">
          <StackBar segments={[{ label: 'Buyers', value: s.buyers, color: 'bg-cobalt' }, { label: 'Sellers', value: s.sellers, color: 'bg-brass' }, { label: 'Suppliers', value: s.suppliers, color: 'bg-emerald-500' }]} />
          <div className="mt-6 flex flex-wrap gap-2">{[['buyer', 'Buyers'], ['seller', 'Sellers'], ['supplier', 'Suppliers']].map(([r, l]) => <Link key={r} to={`/admin/users?role=${r}`} className="btn-secondary btn-sm">{l} <ArrowRight size={13} /></Link>)}</div>
        </Section>
        <Section title="Demand health">
          <div className="flex items-center gap-5"><Ring value={activePct} size={104} label="Active requests"><p className="tnum text-xl font-semibold text-heading">{activePct}%</p></Ring>
            <p className="text-sm text-slate"><span className="tnum font-medium text-heading">{s.activeRequests}</span> of {s.requests} requests are still active.</p></div>
        </Section>
      </div>
      <DemandPrediction />
      <Section className="mt-6" title="Latest buyer requests" action={<ViewAll to="/admin/requests" />}>
        <Recent items={recent} to={(r) => `/admin/requests/${r._id}`} render={(r) => r.title} empty="No requests on the platform yet." />
      </Section>
    </>
  );
}

// Admin: platform-wide demand prediction (weekly history, next-30-days range, unmet demand and supply gaps).
function DemandPrediction() {
  const d = useFetch('/admin/insights/demand');
  const x = d.data;
  const range = (f) => (f ? `${f.low}–${f.high}` : '—');
  const wk = (weeks) => weeks.map((n, i) => ({ label: i === weeks.length - 1 ? 'This wk' : `${weeks.length - 1 - i}w`, value: n, color: 'bg-cobalt' }));
  return (
    <Section className="mt-6" title="Demand prediction" action={x && <span className="text-xs text-ink-faint">{x.unmetTotal} unmet requests in the last 90 days</span>}>
      <State f={d}>{x && (<>
        <div className="grid gap-6 md:grid-cols-2">
          <div><p className="mb-2 text-xs text-ink-faint">Requests per week (12 weeks) · next 30 days: <span className="tnum font-semibold text-heading">{range(x.totals.requests.next30)}</span></p><Bars items={wk(x.totals.requests.weeks)} height={110} /></div>
          <div><p className="mb-2 text-xs text-ink-faint">Orders per week (12 weeks) · next 30 days: <span className="tnum font-semibold text-heading">{range(x.totals.orders.next30)}</span></p><Bars items={wk(x.totals.orders.weeks).map((b) => ({ ...b, color: 'bg-brass' }))} height={110} /></div>
        </div>
        {!x.enoughHistory && <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-xs text-slate">Forecasts appear once there are 8 weeks of request history. Weekly counts are shown meanwhile.</p>}
        {x.categories.length > 0 && <div className="mt-6 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-xs text-ink-faint">
          <th className="py-1.5 pe-3 text-start font-medium">Category</th><th className="py-1.5 pe-3 text-end font-medium">Last 4 weeks</th><th className="py-1.5 pe-3 text-end font-medium">Change</th><th className="py-1.5 pe-3 text-end font-medium">Next 30 days</th><th className="py-1.5 pe-3 text-end font-medium">Open requests</th><th className="py-1.5 pe-3 text-end font-medium">In-stock listings</th><th className="py-1.5 text-end font-medium">Unmet (90d)</th></tr></thead>
          <tbody>{x.categories.map((c) => <tr key={c.category} className="border-t border-line">
            <td className="py-2 pe-3 text-heading">{c.category}{c.gap && <span className="ms-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700">Needs sellers</span>}</td>
            <td className="tnum py-2 pe-3 text-end">{c.last4}</td>
            <td className={`tnum py-2 pe-3 text-end ${c.change > 0 ? 'text-emerald-700' : c.change < 0 ? 'text-rose-700' : 'text-slate'}`}>{c.change == null ? '—' : `${c.change > 0 ? '+' : ''}${c.change}%`}</td>
            <td className="tnum py-2 pe-3 text-end font-medium text-heading">{range(c.next30)}</td>
            <td className="tnum py-2 pe-3 text-end">{c.open}</td><td className="tnum py-2 pe-3 text-end">{c.listings}</td><td className="tnum py-2 text-end">{c.unmet}</td></tr>)}</tbody></table></div>}
        {x.unmetKeywords.length > 0 && <div className="mt-5"><p className="text-xs text-ink-faint">Most asked for but never offered (recruit sellers for these)</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{x.unmetKeywords.map((k) => <span key={k.word} className="rounded-full bg-surface-2 px-2.5 py-1 text-xs text-heading">{k.word} <span className="tnum text-ink-faint">×{k.n}</span></span>)}</div></div>}
        <p className="mt-4 text-[11px] text-ink-faint">{x.method}</p>
      </>)}</State>
    </Section>
  );
}

// Notification type -> inbox category.
const N_CAT = {
  new_request: 'requests', request: 'requests', request_cancelled: 'requests', escalated: 'requests', sourcing_request: 'requests',
  new_offer: 'offers', offer_accepted: 'offers', offer_rejected: 'offers', sourcing_offer: 'offers', sourcing_accepted: 'offers', sourcing_rejected: 'offers', sourcing_update: 'offers',
  order_update: 'orders', payment_update: 'orders', new_order: 'orders', dispute: 'orders', review: 'orders', payout: 'orders',
  message: 'messages',
};
const N_TABS = [['all', 'All'], ['unread', 'Unread'], ['requests', 'Requests'], ['offers', 'Offers'], ['orders', 'Orders'], ['messages', 'Messages'], ['system', 'System']];
const catOf = (n) => N_CAT[n.type] || 'system';

export function Notifications() {
  const [tab, setTab] = useState('all');
  const d = useFetch('/notifications');
  const read = async (n) => { if (!n.read) { await api.post(`/notifications/${n._id}/read`).catch(() => {}); d.reload(); } };
  const all = async () => { await api.post('/notifications/read-all'); d.reload(); };
  const list = d.data?.items || [];
  const items = list.filter((n) => tab === 'all' || (tab === 'unread' ? !n.read : catOf(n) === tab));
  return (
    <>
      <PageHeader eyebrow="Inbox" title="Notifications" subtitle="Offers, orders and request updates across your account."
        action={d.data?.unread > 0 && <button className="btn-secondary" onClick={all}><CheckCheck size={15} /> Mark all read</button>} />
      {d.data && <div className="mb-5"><Tabs value={tab} onChange={setTab} items={N_TABS.map(([v, l]) => [v, l, v === 'all' ? list.length : v === 'unread' ? d.data.unread : list.filter((n) => catOf(n) === v).length])} /></div>}
      <State f={d} empty={d.data && !items.length && <Empty title={tab === 'unread' ? 'You are all caught up' : tab === 'all' ? 'No notifications' : 'Nothing in this category'} hint="You will be notified about offers, orders and requests here." />}>
        <div className="notification-inbox panel divide-y divide-line overflow-hidden">{items.map((n) => {
          const body = (
            <div className="notification-row flex items-start gap-4 p-5">
              <span className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-lg ${n.read ? 'bg-surface-2 text-ink-faint' : 'bg-cobalt-50 text-cobalt-300'}`}><Bell size={16} /></span>
              <div className="min-w-0 flex-1"><p className={`text-sm ${n.read ? 'text-slate' : 'font-medium text-heading'}`}>{n.message}</p><p className="mt-1 text-xs text-ink-faint">{new Date(n.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p></div>
              {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-cobalt" aria-label="Unread" />}
            </div>);
          return n.link ? <Link key={n._id} to={n.link} onClick={() => read(n)} className="block transition-colors hover:bg-surface-2/50">{body}</Link> : <div key={n._id} onClick={() => read(n)} className="cursor-default">{body}</div>;
        })}</div>
      </State>
    </>
  );
}

export function Profile() {
  const { user, setUser } = useAuth(); const toast = useToast();
  const [f, setF] = useState({ name: user.name, phone: user.phone || '', address: user.address || '', city: user.city || '', businessName: user.businessName || '', businessDescription: user.businessDescription || '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [push, setPush] = useState('…'); const [pushBusy, setPushBusy] = useState(false);
  useEffect(() => { pushStatus().then(setPush).catch(() => setPush('unsupported')); }, []);
  const togglePush = async () => {
    setPushBusy(true);
    try { if (push === 'on') { await disablePush(); setPush('off'); toast('Push notifications turned off on this device'); } else { await enablePush(); setPush('on'); toast('Push notifications on for this device'); } }
    catch (x) { toast(x.message || errMsg(x), 'error'); } finally { setPushBusy(false); }
  };
  const [prefs, setPrefs] = useState({ requests: true, offers: true, orders: true, messages: true, email: true, sms: false, ...(user.notifyPrefs || {}) });
  const togglePref = async (k) => {
    const next = { ...prefs, [k]: !prefs[k] }; setPrefs(next);
    try { const { data } = await api.patch('/auth/me', { notifyPrefs: next }); setUser(data.user); toast('Notification preferences saved'); } catch (x) { setPrefs(prefs); toast(errMsg(x), 'error'); }
  };
  const PREFS = [['requests', 'Requests', 'New matching requests, escalations, expiry'], ['offers', 'Offers', 'New, accepted and declined offers'], ['orders', 'Orders & payments', 'Order status, payments, disputes, reviews'], ['messages', 'Messages', 'New chat messages'], ['email', 'Email copies', 'Also email me important notifications (not chat messages)'], ['sms', 'SMS', `Text me about orders and payments${user.phone ? ` at ${user.phone}` : ' (add a phone number to your profile first)'}`]];
  const biz = user.role === 'seller' || user.role === 'supplier';
  const save = async (e) => { e.preventDefault(); try { const { data } = await api.patch('/auth/me', f); setUser(data.user); toast('Profile saved'); } catch (x) { toast(errMsg(x), 'error'); } };
  const change = async (e) => { e.preventDefault(); try { await api.post('/auth/change-password', pw); setPw({ currentPassword: '', newPassword: '' }); toast('Password updated'); } catch (x) { toast(errMsg(x), 'error'); } };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const initials = (user.businessName || user.name).split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <>
      <PageHeader eyebrow="Account" title={biz ? 'Business profile' : 'Profile & settings'} subtitle="Manage how you appear to others on REQORA." />
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-4">
          <div className="panel p-6">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-3 text-lg font-semibold text-heading">{initials}</span>
            <p className="mt-4 text-lg font-semibold text-heading">{user.businessName || user.name}</p>
            <p className="mt-0.5 text-sm capitalize text-slate">{user.role}{biz ? ` · ${user.name}` : ''}</p>
            <div className="mt-3"><Badge status={user.status} /></div>
          </div>
          <div className="panel space-y-3 p-5 text-sm">
            <p className="flex items-center gap-2.5 text-slate"><Mail size={15} className="text-ink-faint" /><span className="truncate">{user.email}</span></p>
            {user.phone && <p className="flex items-center gap-2.5 text-slate"><Phone size={15} className="text-ink-faint" />{user.phone}</p>}
            {user.city && <p className="flex items-center gap-2.5 text-slate"><MapPin size={15} className="text-ink-faint" />{user.city}</p>}
            {biz && <p className="flex items-center gap-2.5 text-slate"><Building2 size={15} className="text-ink-faint" />Business account</p>}
          </div>
        </aside>
        <div className="space-y-6">
          <Section title="Details">
            <form onSubmit={save} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name"><input className="input" required value={f.name} onChange={set('name')} /></Field>
                <Field label="Phone"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
                <Field label="City"><input className="input" value={f.city} onChange={set('city')} /></Field>
                {biz && <Field label="Business name"><input className="input" required value={f.businessName} onChange={set('businessName')} /></Field>}
              </div>
              {user.role === 'buyer' && <Field label="Default delivery address"><textarea className="input" rows={2} value={f.address} onChange={set('address')} /></Field>}
              {biz && <Field label="Business description"><textarea className="input" rows={3} value={f.businessDescription} onChange={set('businessDescription')} /></Field>}
              <div className="flex justify-end"><button className="btn-primary">Save changes</button></div>
            </form>
          </Section>
          <Section title="Notification preferences">
            <ul className="-my-2 divide-y divide-line">{PREFS.map(([k, l, h]) => (
              <li key={k} className="flex items-center justify-between gap-6 py-3">
                <span><span className="block text-sm font-medium text-heading">{l}</span><span className="block text-xs text-slate">{h}</span></span>
                <label className="relative inline-flex shrink-0 cursor-pointer"><input type="checkbox" className="peer sr-only" checked={prefs[k]} onChange={() => togglePref(k)} aria-label={l} />
                  <span className="h-6 w-11 rounded-full bg-line-strong transition peer-checked:bg-cobalt" /><span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-surface shadow transition peer-checked:translate-x-5" /></label>
              </li>))}</ul>
            <div className="mt-2 flex items-center justify-between gap-6 border-t border-line pt-4"><span><span className="block text-sm font-medium text-heading">Push on this device</span><span className="block text-xs text-slate">{push === 'unsupported' ? 'This browser does not support push notifications.' : 'Get notifications even when REQORA is closed.'}</span></span>
              {push !== 'unsupported' && <button type="button" className="btn-secondary btn-sm shrink-0" disabled={pushBusy || push === '…'} onClick={togglePush}>{push === 'on' ? 'Turn off' : 'Turn on'}</button>}</div>
            <p className="mt-3 text-xs text-ink-faint">Account and security notices are always sent.</p>
          </Section>
          <Section title="Security">
            <form onSubmit={change} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <Field label="Current password"><input className="input" type="password" required autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
              <Field label="New password"><input className="input" type="password" required minLength={8} autoComplete="new-password" placeholder="At least 8 characters" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
              <button className="btn-dark">Update password</button>
            </form>
          </Section>
        </div>
      </div>
    </>
  );
}

const ORDER_TABS = [['', 'All'], ['pending', 'Pending'], ['confirmed', 'Confirmed'], ['processing', 'Processing'], ['shipped', 'Shipped'], ['out_for_delivery', 'Out for delivery'], ['delivered', 'Delivered'], ['completed', 'Completed'], ['returned', 'Returned'], ['cancelled', 'Cancelled']];

export function Orders() {
  const { user } = useAuth();
  const [status, setStatus] = useState(''); const [page, setPage] = useState(1);
  const d = useFetch('/orders', { status: status || undefined, page });
  const base = `/${user.role}/orders`;
  const who = user.role === 'buyer' ? 'Seller' : user.role === 'admin' ? 'Buyer → Seller' : 'Buyer';
  const [q, setQ] = useState('');
  return (
    <>
      <PageHeader eyebrow={user.role === 'buyer' ? 'Purchases' : user.role === 'admin' ? 'Marketplace' : 'Fulfilment'} title={user.role === 'admin' ? 'All orders' : user.role === 'buyer' ? 'Orders & tracking' : 'Orders'}
        subtitle={user.role === 'buyer' ? 'Follow every order from confirmation to delivery.' : user.role === 'seller' ? 'Move orders forward and record payment status.' : 'Every order created on the platform.'} />
      <div className="mb-5 flex flex-wrap items-center gap-3"><Tabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} items={ORDER_TABS} />
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" /><input className="input py-2 pl-9" placeholder="Search order number or item" aria-label="Search orders" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title="No orders here" hint={user.role === 'buyer' ? 'Buy from the marketplace, or select an offer on one of your requests.' : 'Orders appear when a buyer buys from you or selects your offer.'} />}>
        <Table head={['Order', 'Item', who, 'Total', 'Payment', 'Status', 'Date']}>
          {d.data?.items.filter((o) => !q || `${o.orderNumber} ${o.item.title}`.toLowerCase().includes(q.toLowerCase())).map((o) => (
            <tr key={o._id}>
              <td className="td"><Link className="tnum text-[13px] font-medium text-cobalt hover:underline" to={`${base}/${o._id}`}>{o.orderNumber}</Link></td>
              <td className="td max-w-[220px]"><Link to={`${base}/${o._id}`} className="block truncate font-semibold text-heading hover:text-cobalt-700">{o.item.title}</Link><span className="text-xs text-ink-faint">Qty {o.item.quantity}</span></td>
              <td className="td text-slate">{user.role === 'buyer' ? o.seller?.businessName || o.seller?.name : user.role === 'admin' ? `${o.buyer?.name || '—'} → ${o.seller?.businessName || o.seller?.name || '—'}` : o.buyer?.name}</td>
              <td className="td tnum font-medium text-heading">{money(o.total)}</td>
              <td className="td"><Badge status={o.paymentStatus} /></td><td className="td"><Badge status={o.status} /></td><td className="td tnum text-xs text-slate">{dateFmt(o.createdAt)}</td></tr>))}
        </Table>
        <Pager page={page} pages={d.data?.pages} onChange={setPage} />
      </State>
    </>
  );
}
