import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Search, FileText, MessageSquareQuote, Scale, Truck, ShieldCheck, Lock, Activity, Receipt } from 'lucide-react';
import useFetch from '../lib/useFetch';
import { money, FILE_URL, dateFmt } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ProductCard, ProductCardSkeleton } from './Products';
import { CountUp, InView, Magnetic, Reveal, RevealImg, Stagger, useIndicator } from '../components/Motion';

// Demo photography (server/uploads/demo).
const photo = (f) => `${FILE_URL}/uploads/demo/${f}.jpg`;
const CAT_PIC = { electronics: 'laptop-silver', furniture: 'lounge-chair', 'sports-outdoor': 'dumbbells', 'home-appliances': 'coffee-station', fashion: 'running-shoes' };

export default function Home() {
  const products = useFetch('/products', { limit: 8, sort: 'newest' });
  const cats = useFetch('/categories');
  const community = useFetch('/public/community-requests');
  const stats = useFetch('/public/stats');
  return (
    <>
      <Hero stats={stats.data} cats={cats} />
      <Categories cats={cats} />
      <Featured products={products} />
      <HowItWorks />
      <Compare />
      <LiveDemand community={community} />
      <Roles />
      <Closing />
    </>
  );
}

const Container = ({ className = '', children }) => <div className={`mx-auto max-w-7xl px-5 lg:px-8 ${className}`}>{children}</div>;
const SectionHead = ({ title, sub, action }) => (
  <Reveal className="flex flex-wrap items-end justify-between gap-4">
    <div><h2 className="text-[28px] leading-tight sm:text-[32px]">{title}</h2>{sub && <p className="mt-2 max-w-xl text-slate">{sub}</p>}</div>
    {action}
  </Reveal>
);

/* ---------------------------------- Hero ---------------------------------- */
function Hero({ stats, cats }) {
  const nav = useNavigate(); const { user } = useAuth();
  const [q, setQ] = useState(''); const [mode, setMode] = useState('find');
  const tabsRef = useRef(null); const tab = useIndicator(tabsRef, mode);
  const submit = (e) => {
    e.preventDefault();
    if (mode === 'find') return nav(`/products${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
    if (user?.role === 'buyer') return nav(`/buyer/requests/new${q.trim() ? `?title=${encodeURIComponent(q.trim())}` : ''}`);
    nav('/register?role=buyer');
  };

  return (
    <section className="home-hero marketplace-hero border-b border-line">
      <Container className="py-6 lg:py-8">
        <div className="market-intro hero-seq mb-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate"><span>Discover products. Post requests. Compare offers.</span><Link to="/how-it-works" className="inline-flex items-center gap-1 text-cobalt-300">How sourcing works <ArrowRight size={12} /></Link></div>
        <div className="home-market-grid">
          <CategoryDirectory categories={cats.data?.items || []} />
        <div className="home-market-content grid items-center gap-8 p-6 sm:p-8 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="eyebrow hero-seq flex items-center gap-2" style={{ '--d': '40ms' }}><span className="h-1.5 w-1.5 rounded-full bg-cobalt" /> A better way to source</p>
          <h1 className="mt-4 text-[36px] leading-[1.12] sm:text-[44px]">
            <span className="hero-line"><span style={{ '--d': '120ms' }}>Find it. Request it.</span></span>
            <span className="hero-line"><span className="text-cobalt-300" style={{ '--d': '230ms' }}>Source it with confidence.</span></span>
          </h1>
          <p className="hero-seq mt-5 max-w-lg text-[15px] leading-relaxed text-slate" style={{ '--d': '380ms' }}>
            Discover products, connect with sellers, and compare competitive offers. From your first request to final delivery, source with confidence.
          </p>

          <form onSubmit={submit} className="hero-seq mt-6 max-w-xl" style={{ '--d': '480ms' }}>
            <div ref={tabsRef} className="relative mb-3 flex gap-1 text-sm" role="tablist" aria-label="Search mode">
              {tab && <span aria-hidden="true" className="tab-underline" data-instant={tab.animate ? undefined : ''} style={{ width: tab.w, transform: `translateX(${tab.x}px)` }} />}
              {[['find', 'Find a product'], ['request', 'Request a product']].map(([v, l]) => (
                <button type="button" key={v} role="tab" aria-selected={mode === v} onClick={() => setMode(v)} className={`rounded-md px-3 py-1.5 font-medium transition-colors ${mode === v ? 'bg-surface-2 text-heading' : 'text-slate hover:text-heading'}`}>{l}</button>
              ))}
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-line-strong bg-surface p-1.5 pl-4 transition-colors focus-within:border-cobalt">
              <span key={mode} className="icon-swap grid shrink-0 place-items-center">{mode === 'find' ? <Search size={18} className="text-ink-faint" /> : <FileText size={18} className="text-ink-faint" />}</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} aria-label={mode === 'find' ? 'Search products' : 'Describe what you need'}
                placeholder={mode === 'find' ? 'Search laptops, sofas, running shoes…' : 'e.g. 20 ergonomic office chairs'} className="min-w-0 flex-1 bg-transparent py-2.5 text-[15px] text-heading placeholder:text-ink-faint focus:outline-none" />
              <button className="btn-primary px-5 py-2.5">{mode === 'find' ? 'Search' : 'Continue'}</button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-faint">
              <span>Popular:</span>
              {['Laptop', 'Office chair', 'Espresso machine', 'Sneakers'].map((t) => <button type="button" key={t} onClick={() => setQ(t)} className="rounded-md border border-line px-2 py-1 text-slate transition-colors hover:border-line-strong hover:text-heading">{t}</button>)}
            </div>
          </form>

          <dl className="hero-seq mt-6 grid max-w-md grid-cols-3 gap-6 border-t border-line pt-5" style={{ '--d': '580ms' }}>
            {[['Open requests', stats?.requests], ['Sellers', stats?.sellers], ['Products', stats?.products]].map(([l, v]) => (
              <div key={l}><dt className="text-xs text-ink-faint">{l}</dt><dd className="tnum mt-1 text-2xl font-semibold text-heading">{v === undefined ? '—' : <CountUp value={v} />}</dd></div>
            ))}
          </dl>
        </div>

        {/* Real product photography */}
        <div className="hero-collection grid grid-cols-2 gap-4">
          <Tile src={photo('lounge-chair')} label="Furniture & living" className="row-span-2 min-h-[260px]" delay={40} parallax={14} priority />
          <Tile src={photo('laptop-silver')} label="Electronics" className="aspect-square" delay={100} parallax={8} priority />
          <Tile src={photo('running-shoes')} label="Fashion" className="aspect-square" delay={160} parallax={8} />
        </div>
        </div>
        </div>
      </Container>
    </section>
  );
}
function CategoryDirectory({ categories }) {
  return (
    <aside className="category-directory hidden lg:block" aria-label="Product categories">
      <p className="border-b border-line px-4 py-4 text-sm font-semibold text-heading">Browse categories</p>
      <div className="py-2">
        {categories.map((category) => (
          <Link key={category._id} to={`/products?category=${category._id}`} className="flex items-center justify-between px-4 py-3 text-[13px] text-slate hover:bg-surface-2 hover:text-heading">
            {category.name}<ArrowRight size={12} />
          </Link>
        ))}
      </div>
      <Link to="/products" className="flex items-center justify-between border-t border-line px-4 py-4 text-xs font-medium text-cobalt-300">All products <ArrowRight size={13} /></Link>
    </aside>
  );
}

const Tile = ({ src, label, className = '', delay = 0, parallax = 0, priority = false }) => (
  <Link to="/products" aria-label={`Explore ${label}`} className={`group relative overflow-hidden rounded-xl border border-line bg-surface-2 ${className}`}>
    <RevealImg src={src} alt={label} delay={delay} parallax={parallax} fetchpriority={priority ? 'high' : 'auto'} decoding="async" className="object-cover" />
    <span className="hero-seq absolute inset-x-0 bottom-0 flex items-center justify-between bg-ivory/95 px-4 py-3 text-xs font-medium text-heading" style={{ '--d': `${delay + 250}ms` }}>{label}<ArrowRight size={14} className="transition-transform duration-300 group-hover:translate-x-0.5" /></span>
  </Link>
);

/* ------------------------------- Categories ------------------------------- */
function Categories({ cats }) {
  const items = cats.data?.items || [];
  return (
    <section className="py-10 lg:py-12">
      <Container>
        <SectionHead title="Shop by category" action={<Link to="/products" className="btn-ghost">All products <ArrowRight size={15} /></Link>} />
        <Stagger replay={items.map((c) => c._id).join()} className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {cats.loading && !items.length && [0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton aspect-[4/3] rounded-xl" />)}
          {items.map((c, i) => (
            <Link key={c._id} to={`/products?category=${c._id}`} className="group overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-line-strong">
              <div className="relative aspect-[4/3] overflow-hidden bg-surface-2">
                {CAT_PIC[c.slug] && <RevealImg src={photo(CAT_PIC[c.slug])} alt="" loading="lazy" delay={i * 50} decoding="async" className="object-cover" />}
              </div>
              <div className="flex items-center justify-between px-4 py-3"><p className="text-sm font-medium text-heading">{c.name}</p><ArrowRight size={14} className="text-ink-faint transition duration-300 group-hover:translate-x-0.5 group-hover:text-heading" /></div>
            </Link>
          ))}
        </Stagger>
      </Container>
    </section>
  );
}

/* -------------------------------- Featured -------------------------------- */
function Featured({ products }) {
  const items = products.data?.items || [];
  return (
    <section className="pb-16 lg:pb-24">
      <Container>
        <SectionHead title="Discover the latest products" sub="Discover the latest additions from independent sellers." action={<Link to="/products" className="btn-ghost">View all <ArrowRight size={15} /></Link>} />
        <Stagger replay={items.map((p) => p._id).join()} step={60} className="mt-8 grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-4">
          {products.loading && !items.length && Array.from({ length: 8 }, (_, i) => <ProductCardSkeleton key={i} />)}
          {items.map((p) => <ProductCard key={p._id} p={p} />)}
        </Stagger>
        {products.error && <p className="mt-6 text-sm text-rose-700">{products.error}</p>}
      </Container>
    </section>
  );
}

/* ------------------------------ How it works ------------------------------ */
function HowItWorks() {
  const steps = [
    [FileText, 'Post a request', 'Describe the product, quantity and budget. No listing has to exist yet.'],
    [MessageSquareQuote, 'Receive offers', 'Sellers with relevant stock respond with their own price and delivery time.'],
    [Scale, 'Compare and accept', 'See every offer side by side and accept the one that suits you.'],
    [Truck, 'Sourced if needed', 'If no seller stocks it, the request is escalated to suppliers.'],
  ];
  const who = [['Buyer', '#1D4ED8'], ['Seller', '#0F766E'], ['Buyer', '#1D4ED8'], ['Supplier', '#15803D']];
  return (
    <section className="border-y border-line bg-surface/40 py-16 lg:py-24">
      <Container>
        <SectionHead title="From a request to the right offer" sub="One workflow from request to delivery, shared by buyers, sellers and suppliers." action={<Link to="/how-it-works" className="btn-ghost">Learn more <ArrowRight size={15} /></Link>} />
        <InView as="ol" className="flow mt-10 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          <li role="presentation" aria-hidden="true" className="flow-rail hidden lg:block" style={{ top: 42, left: 43, right: 'calc(25% - 43px)' }}><span /></li>
          {steps.map(([Icon, t, d], i) => (
            <li key={t} className="bg-ivory p-6">
              <span className="flow-node grid h-9 w-9 place-items-center rounded-lg border border-line bg-surface text-cobalt-300" style={{ '--i': i, '--node': who[i][1] }}><Icon size={17} /></span>
              <div className="flow-step" style={{ '--i': i }}>
                <p className="tnum mt-5 text-xs text-ink-faint">Step {i + 1} · <span className="font-medium" style={{ color: who[i][1] }}>{who[i][0]}</span></p>
                <h3 className="mt-1.5 text-base">{t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate">{d}</p>
              </div>
            </li>
          ))}
        </InView>
      </Container>
    </section>
  );
}

/* ------------------------------- Comparison ------------------------------- */
function Compare() {
  const offers = [['TechNest Electronics', 148000, 2, 'Lowest price · Fastest'], ['GearPoint Sports', 152000, 5], ['HomeCraft Living', 157500, 4]];
  return (
    <section className="py-16 lg:py-24">
      <Container className="grid items-center gap-12 lg:grid-cols-[.9fr_1.1fr]">
        <Reveal>
          <h2 className="text-[28px] leading-tight sm:text-[32px]">Every offer, side by side.</h2>
          <p className="mt-3 max-w-md text-slate">Offers are lined up against your budget with unit price, total and delivery time. The best options are flagged for you.</p>
          <ul className="mt-8 space-y-5">
            {[[Receipt, 'Budget check', 'Offers above your budget are marked before you accept.'], [Lock, 'One-step ordering', 'Accepting an offer creates the order and declines the rest.'], [Activity, 'Full timeline', 'Every status change is recorded from request to delivery.']].map(([Icon, t, d]) => (
              <li key={t} className="flex gap-3"><Icon size={18} className="mt-0.5 shrink-0 text-cobalt-300" /><div><p className="font-medium text-heading">{t}</p><p className="text-sm text-slate">{d}</p></div></li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={140} className="overflow-x-auto rounded-xl border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div><p className="font-medium text-heading">Laptop for coursework, i5 or better</p><p className="mt-0.5 text-xs text-ink-faint">Qty 1 · Budget Rs 160,000 · Lahore</p></div>
            <span className="rounded-md bg-surface-2 px-2 py-1 text-xs text-slate">3 offers</span>
          </div>
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line"><th className="th">Seller</th><th className="th text-right">Total</th><th className="th text-right">Delivery</th></tr></thead>
            <tbody className="divide-y divide-line">
              {offers.map(([n, price, days, flag]) => (
                <tr key={n} className={flag ? 'bg-cobalt-50/50' : ''}>
                  <td className="td"><p className="font-medium text-heading">{n}</p>{flag && <p className="mt-0.5 text-xs text-cobalt-300">{flag}</p>}</td>
                  <td className="td tnum text-right font-medium text-heading">{money(price)}</td>
                  <td className="td tnum text-right text-slate">{days} days</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-line px-5 py-3 text-xs text-ink-faint">Example data</p>
        </Reveal>
      </Container>
    </section>
  );
}

/* ------------------------------ Live demand ------------------------------- */
function LiveDemand({ community }) {
  const items = community.data?.items?.slice(0, 5) || [];
  return (
    <section className="border-t border-line py-16 lg:py-24">
      <Container>
        <SectionHead title="Open buyer requests" sub="Real demand on the platform right now. Sellers can respond with offers." action={<Link to="/community" className="btn-ghost">See all <ArrowRight size={15} /></Link>} />
        <div className="mt-8 overflow-hidden rounded-xl border border-line bg-surface">
          {community.loading && !items.length && <div className="space-y-px">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-16 rounded-none" />)}</div>}
          <Stagger as="ul" itemAs="li" replay={items.map((r) => r._id).join()} step={70} className="divide-y divide-line">
            {items.map((r) => (
              <div key={r._id} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-8">
                <div className="min-w-0"><p className="truncate font-medium text-heading">{r.title}</p><p className="mt-0.5 truncate text-sm text-slate">{r.description}</p></div>
                <p className="text-sm text-slate"><span className="text-ink-faint">Qty</span> <span className="tnum text-heading">{r.quantity}</span>{r.budget ? <> · <span className="text-ink-faint">Budget</span> <span className="tnum text-heading">{money(r.budget)}</span></> : null}</p>
                <p className="flex items-center gap-3 text-xs text-ink-faint"><span className="rounded-md bg-surface-2 px-2 py-0.5 text-slate">{r.category?.name || 'Open'}</span>{dateFmt(r.createdAt)}</p>
              </div>
            ))}
          </Stagger>
          {!community.loading && !items.length && <p className="px-5 py-8 text-sm text-slate">No open requests right now.</p>}
        </div>
      </Container>
    </section>
  );
}

/* ---------------------------------- Roles --------------------------------- */
function Roles() {
  const roles = [
    ['Buyers', 'Post what you need and receive competing offers instead of searching shop by shop.', '/register?role=buyer', 'Start buying'],
    ['Sellers', 'See real demand, answer it with your own stock, and escalate what you cannot supply.', '/sellers', 'Sell on REQORA'],
    ['Suppliers', 'Source products sellers cannot reach and track fulfilment end to end.', '/suppliers', 'Become a supplier'],
  ];
  const trust = [[ShieldCheck, 'Verified businesses'], [Lock, 'Order details fixed at acceptance'], [Activity, 'Tracked order status'], [Receipt, 'Transparent payment records']];
  return (
    <section className="border-t border-line py-16 lg:py-24">
      <Container>
        <SectionHead title="Built for every side of the trade" />
        <Stagger step={90} className="mt-8 grid gap-4 md:grid-cols-3">
          {roles.map(([t, d, to, cta]) => (
            <div key={t} className="flex h-full flex-col rounded-xl border border-line bg-surface p-6">
              <h3 className="text-lg">{t}</h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-slate">{d}</p>
              <Link to={to} className="group mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-cobalt-300 hover:text-heading">{cta} <ArrowRight size={14} className="transition-transform duration-300 group-hover:translate-x-0.5" /></Link>
            </div>
          ))}
        </Stagger>
        <Stagger as="ul" itemAs="li" step={70} className="mt-10 grid gap-4 border-t border-line pt-8 sm:grid-cols-2 lg:grid-cols-4">
          {trust.map(([Icon, t]) => <span key={t} className="flex items-center gap-3 text-sm text-slate"><Icon size={17} className="text-ink-faint" />{t}</span>)}
        </Stagger>
      </Container>
    </section>
  );
}

/* --------------------------------- Closing -------------------------------- */
function Closing() {
  return (
    <section className="pb-20">
      <Container>
        <Reveal className="flex flex-col items-start justify-between gap-6 rounded-xl border border-line bg-surface px-6 py-10 sm:px-10 lg:flex-row lg:items-center">
          <div><h2 className="text-[26px] leading-tight sm:text-[30px]">Your next opportunity starts here.</h2><p className="mt-2 text-slate">Create a free account as a buyer, seller or supplier.</p></div>
          <div className="flex flex-wrap gap-3"><Magnetic><Link to="/register" className="btn-primary px-5 py-3">Create account</Link></Magnetic><Magnetic strength={0.16}><Link to="/products" className="btn-secondary px-5 py-3">Browse marketplace</Link></Magnetic></div>
        </Reveal>
      </Container>
    </section>
  );
}
