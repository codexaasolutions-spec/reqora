import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ShieldCheck, Lock, Truck, FileText, MessageSquareQuote, Package, Activity, Search } from 'lucide-react';
import useFetch from '../lib/useFetch';
import { money, dateFmt, demoPhoto } from '../lib/api';
import { State, Empty, Tabs } from '../components/ui';
import RequestCard from '../components/RequestCard';
import { InView, Magnetic, RevealImg, Stagger } from '../components/Motion';

const Hero = ({ eyebrow, title, sub, children, pic }) => (
  <section className="border-b border-line">
    <div className={`mx-auto grid max-w-7xl items-center gap-10 px-5 py-14 lg:px-8 lg:py-16 ${pic ? 'lg:grid-cols-[1.15fr_1fr]' : ''}`}>
      <div>
        {eyebrow && <p className="hero-seq text-sm font-medium text-cobalt-300">{eyebrow}</p>}
        <h1 className="mt-3 max-w-3xl text-[34px] leading-[1.1] sm:text-[44px]"><span className="hero-line"><span className="text-balance" style={{ '--d': '90ms' }}>{title}</span></span></h1>
        {sub && <p className="hero-seq mt-4 max-w-xl text-[16.5px] leading-relaxed text-slate" style={{ '--d': '260ms' }}>{sub}</p>}
        {children && <div className="hero-seq mt-7 flex flex-wrap gap-3" style={{ '--d': '360ms' }}>{children}</div>}
      </div>
      {pic && <div className="relative hidden aspect-[4/3] overflow-hidden rounded-xl border border-line bg-surface-2 lg:block"><RevealImg src={demoPhoto(pic)} delay={60} parallax={12} fetchpriority="high" className="object-cover" /></div>}
    </div>
  </section>
);

const ROLE_TONE = { buyer: '#00838F', seller: '#0A7C86', supplier: '#15803D' };
const FLOWS = {
  buyer: [['Create a request', 'Title, description, quantity, budget, delivery city and an optional reference image.'], ['Receive offers', 'Independent sellers respond with their own price, quantity and delivery time.'], ['Compare side by side', 'Lowest total and fastest delivery are flagged; offers above budget are marked.'], ['Accept and track', 'Accepting creates an order automatically. Follow it until you confirm receipt.']],
  seller: [['List products', 'Manage catalogue, stock and low-stock alerts from Seller Studio.'], ['Answer demand', 'Browse open buyer requests and submit an offer, optionally linked to a catalogue product.'], ['Escalate to suppliers', 'If you cannot supply a request, escalate it and choose the sourcing offer that suits you.'], ['Fulfil orders', 'Move orders from confirmed to delivered and record payment status.']],
  supplier: [['See escalations', 'Requests no seller answered in time, or that a seller escalated, arrive in your opportunities.'], ['Submit a sourcing offer', 'Quote unit cost, quantity and lead time with your terms.'], ['Get selected', 'The buyer (or the seller who escalated) selects an offer and you are notified.'], ['Update fulfilment', 'Mark offers as sourcing, shipped and delivered as goods move.']],
};

export function HowItWorks() {
  const [role, setRole] = useState('buyer');
  return (
    <>
      <Hero eyebrow="How it works" title="One workflow, from request to delivery."
        sub="REQORA reverses the usual marketplace: demand comes first, and sellers and suppliers compete to meet it." pic="work-desk" />
      <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-2xl">Steps by role</h2>
          <Tabs value={role} onChange={setRole} items={[['buyer', 'Buyers'], ['seller', 'Sellers'], ['supplier', 'Suppliers']]} />
        </div>
        <InView as="ol" key={role} className="flow mt-8 grid gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-4">
          <li role="presentation" aria-hidden="true" className="flow-rail hidden md:block" style={{ top: 40, left: 41, right: 'calc(25% - 41px)' }}><span /></li>
          {FLOWS[role].map(([t, d], i) => (
            <li key={t} className="bg-ivory p-6">
              <span className="flow-node tnum grid h-8 w-8 place-items-center rounded-full border border-line-strong bg-ivory text-sm font-medium text-heading" style={{ '--i': i, '--node': ROLE_TONE[role] }}>{i + 1}</span>
              <div className="flow-step" style={{ '--i': i }}><h3 className="mt-5 text-base">{t}</h3><p className="mt-1.5 text-sm leading-relaxed text-slate">{d}</p></div>
            </li>
          ))}
        </InView>
        <div className="mt-8"><Magnetic><Link to={`/register?role=${role}`} className="btn-primary">Join as {role} <ArrowRight size={15} /></Link></Magnetic></div>
      </section>
      <section className="border-t border-line">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 md:grid-cols-3 lg:px-8">
          {[[ShieldCheck, 'About payments', 'Orders are cash on delivery. Online payment gateways are not connected yet, and sellers record payment status on each order.'], [Lock, 'Order snapshots', 'The accepted price and quantity are stored on the order and never change afterwards.'], [Truck, 'Supplier sourcing', 'Requests with no seller offer in time go to suppliers automatically, and the buyer chooses the offer.']].map(([Icon, t, d]) => (
            <div key={t}><Icon size={20} className="text-cobalt-300" /><h3 className="mt-4 text-base">{t}</h3><p className="mt-1.5 text-sm leading-relaxed text-slate">{d}</p></div>
          ))}
        </div>
      </section>
    </>
  );
}

export function Community() {
  const d = useFetch('/public/community-requests');
  return (
    <>
      <Hero eyebrow="Live demand" title="What buyers are asking for right now."
        sub="Open requests from across the marketplace. Buyer identities and addresses stay private.">
        <Link to="/register?role=seller" className="btn-primary">Respond as a seller <ArrowRight size={15} /></Link>
        <Link to="/register?role=buyer" className="btn-secondary">Post your own request</Link>
      </Hero>
      <section className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
        <State f={d} empty={d.data && !d.data.items.length && <Empty title="No open requests" hint="Be the first to post a request." action={<Link to="/register?role=buyer" className="btn-primary">Post a request</Link>} />}>
          <Stagger step={60} className="grid gap-4 md:grid-cols-2" itemClassName="[&>*]:h-full">{d.data?.items.map((r) => <RequestCard key={r._id} request={r} />)}</Stagger>
        </State>
      </section>
    </>
  );
}

const ROLE_PAGES = {
  seller: {
    eyebrow: 'For sellers', title: 'Sell to demand that already exists.', pic: 'headphones',
    sub: 'Stop guessing what will sell. See exactly what buyers are asking for, respond with your stock, and turn offers into tracked orders.',
    points: [[MessageSquareQuote, 'Real buyer requests', 'Browse open requests filtered by category and answer them with a competitive offer.'], [Package, 'Inventory that reserves itself', 'Link an offer to a catalogue product and stock is checked and reserved on acceptance.'], [Truck, 'Supplier escalation', 'Cannot supply something? Escalate it to suppliers and choose the offer that suits you.'], [Activity, 'Performance at a glance', 'Track offer acceptance, active orders, low stock and paid revenue in one place.']],
    checks: ['Free to join', 'Your own pricing', 'Order status timeline', 'Manual payment records'],
  },
  supplier: {
    eyebrow: 'For suppliers', title: 'Source what the market can\u2019t find.', pic: 'washing-machine',
    sub: 'When sellers cannot stock a request, it becomes a sourcing opportunity. Quote it, get selected, and manage fulfilment from one hub.',
    points: [[Search, 'Qualified opportunities', 'Every opportunity is a real buyer request that sellers could not fill.'], [FileText, 'Quote on your terms', 'Submit unit cost, quantity and lead time, and withdraw while it is still pending.'], [Check, 'Clear selection', 'The buyer, or the seller who escalated, selects one offer; you are notified the moment it happens.'], [Truck, 'Fulfilment tracking', 'Move accepted work from sourcing to shipped to delivered.']],
    checks: ['Escalated demand only', 'Direct seller relationships', 'Lead-time based quotes', 'Fulfilment status'],
  },
};

export function RoleLanding({ role }) {
  const c = ROLE_PAGES[role];
  return (
    <>
      <Hero eyebrow={c.eyebrow} title={c.title} sub={c.sub} pic={c.pic}>
        <Link to={`/register?role=${role}`} className="btn-primary">Create a {role} account <ArrowRight size={15} /></Link>
        <Link to="/how-it-works" className="btn-secondary">See the workflow</Link>
      </Hero>
      <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8">
        <Stagger step={80} className="grid gap-4 sm:grid-cols-2">
          {c.points.map(([Icon, t, d]) => (
            <div key={t} className="h-full rounded-xl border border-line bg-surface p-6">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-surface-2 text-cobalt-300"><Icon size={18} /></span>
              <h3 className="mt-5 text-base">{t}</h3><p className="mt-1.5 text-sm leading-relaxed text-slate">{d}</p>
            </div>
          ))}
        </Stagger>
        <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-3 border-t border-line pt-8">{c.checks.map((t) => <li key={t} className="flex items-center gap-2 text-sm text-slate"><Check size={15} className="text-cobalt-300" />{t}</li>)}</ul>
      </section>
    </>
  );
}

export function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-5 py-20 text-center">
      <p className="tnum text-sm font-medium text-cobalt-300">404</p>
      <h1 className="mt-3 text-[32px] leading-tight">Page not found</h1>
      <p className="mt-3 text-slate">The page you are looking for does not exist or has moved.</p>
      <div className="mt-8 flex gap-3"><Link to="/" className="btn-primary">Back home</Link><Link to="/products" className="btn-secondary">Marketplace</Link></div>
    </div>
  );
}
