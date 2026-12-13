import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Search, FileText, MessageSquareQuote, Scale, Truck, Check, ShieldCheck, Lock, RotateCcw } from 'lucide-react';
import useFetch from '../lib/useFetch';
import { money, demoPhoto, dateFmt } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useT } from '../context/LangContext';
import { ProductCard, ProductCardSkeleton } from './Products';
import { HomeBanners } from './Stores';
import { CountUp, InView, Magnetic, Reveal, RevealImg, Stagger, useIndicator } from '../components/Motion';

// Demo photography (Cloudinary CDN).
const photo = (f) => demoPhoto(f);
const CAT_PIC = { electronics: 'laptop-silver', furniture: 'lounge-chair', 'sports-outdoor': 'dumbbells', 'home-appliances': 'coffee-station', fashion: 'running-shoes' };

export default function Home() {
  const products = useFetch('/products', { limit: 8, sort: 'newest' });
  const cats = useFetch('/categories');
  const community = useFetch('/public/community-requests');
  const stats = useFetch('/public/stats');
  return (
    <>
      <Hero stats={stats.data} />
      <HomeBanners />
      <Categories cats={cats} />
      <Featured products={products} />
      <Recommended />
      <HowItWorks />
      <Compare />
      <LiveDemand community={community} />
      <Roles />
      <Closing />
    </>
  );
}

const Container = ({ className = '', children }) => <div className={`mx-auto max-w-[1280px] px-5 sm:px-8 ${className}`}>{children}</div>;

const SectionHead = ({ eyebrow, title, action }) => (
  <Reveal className="flex flex-wrap items-end justify-between gap-6">
    <div>
      {eyebrow && <p className="lux-eyebrow">{eyebrow}</p>}
      <h2 className="lux-h2 mt-3">{title}</h2>
    </div>
    {action}
  </Reveal>
);
const MoreLink = ({ to, children }) => (
  <Link to={to} className="group inline-flex items-center gap-1.5 text-sm font-medium text-heading">
    <span className="lux-underline">{children}</span><ArrowRight size={15} className="transition-transform duration-300 group-hover:translate-x-0.5" />
  </Link>
);

/* ---------------------------------- Hero ---------------------------------- */
// Hero photograph (Unsplash licence, free to use): shopping on a phone in a turquoise-lit city at night.
const HERO_PHOTO = 'https://images.unsplash.com/photo-1568743478607-65089b6f6388?w=1920&q=75&auto=format&fit=crop';
const POPULAR = ['iPhone 13', 'Office chairs', 'Car parts', 'Gaming laptop'];

function Hero({ stats }) {
  const nav = useNavigate(); const { user } = useAuth(); const t = useT();
  const [q, setQ] = useState(''); const [mode, setMode] = useState('find');
  const tabsRef = useRef(null); const tab = useIndicator(tabsRef, mode);
  const submit = (e) => {
    e.preventDefault();
    if (mode === 'find') return nav(`/products${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
    if (user?.role === 'buyer') return nav(`/buyer/requests/new${q.trim() ? `?title=${encodeURIComponent(q.trim())}` : ''}`);
    nav('/register?role=buyer');
  };
  const requestLink = user?.role === 'buyer' ? '/buyer/requests/new' : '/register?role=buyer';

  return (
    <>
      <section className="lux-hero">
        <div className="hero-media" aria-hidden="true"><img src={HERO_PHOTO} alt="" fetchpriority="high" decoding="async" /></div>
        <div className="hero-shade" aria-hidden="true" />
        <div className="hero-lights" aria-hidden="true" />

        <Container className="relative flex flex-1 flex-col justify-center pb-10 pt-16 lg:pt-20">
          <div className="max-w-[640px]">
            <p className="hero-seq hero-eyebrow" style={{ '--d': '40ms' }}>{t('REQORA · The demand-first marketplace')}</p>
            <h1 className="lux-display mt-7">
              <span className="hero-line"><span style={{ '--d': '120ms' }}>{t('Ask once.')}</span></span>
              <span className="hero-line"><span className="hero-accent" style={{ '--d': '230ms' }}>{t('Let sellers compete.')}</span></span>
            </h1>
            <p className="hero-seq mt-6 max-w-[480px] text-[17px] leading-[1.65] text-white/75" style={{ '--d': '360ms' }}>
              {t('Post what you need, compare real offers and order with confidence.')}
            </p>

            <form onSubmit={submit} className="hero-seq mt-9 max-w-[560px]" style={{ '--d': '460ms' }}>
              <div ref={tabsRef} className="relative mb-4 inline-flex gap-6 text-[13px] font-semibold" role="tablist" aria-label="Search mode">
                {tab && <span aria-hidden="true" className="tab-underline" data-instant={tab.animate ? undefined : ''} style={{ width: tab.w, transform: `translateX(${tab.x}px)` }} />}
                {[['find', t('Shop products')], ['request', t('Request a product')]].map(([v, l]) => (
                  <button type="button" key={v} role="tab" aria-selected={mode === v} onClick={() => setMode(v)} className={`pb-2 transition-colors duration-200 ${mode === v ? 'text-white' : 'text-white/60 hover:text-white'}`}>{l}</button>
                ))}
              </div>
              <div className="lux-search">
                <span key={mode} className="icon-swap grid shrink-0 place-items-center text-ink-faint">{mode === 'find' ? <Search size={18} /> : <FileText size={18} />}</span>
                <input value={q} onChange={(e) => setQ(e.target.value)} aria-label={mode === 'find' ? 'Search products' : 'Describe what you need'}
                  placeholder={mode === 'find' ? t('Search laptops, sofas, sneakers…') : t('e.g. 20 ergonomic office chairs')} className="min-w-0 flex-1 bg-transparent py-3 text-[15px] text-heading placeholder:text-ink-faint focus:outline-none" />
                <button className="lux-btn-dark shrink-0">{mode === 'find' ? t('Search') : t('Continue')}</button>
              </div>
            </form>

            <div className="hero-seq mt-5 flex flex-wrap items-center gap-2" style={{ '--d': '520ms' }}>
              <span className="mr-1 text-[12.5px] text-white/60">{t('Popular')}:</span>
              {POPULAR.map((p) => <Link key={p} to={`/products?q=${encodeURIComponent(p)}`} className="hero-chip">{p}</Link>)}
            </div>

            <div className="hero-seq mt-9 flex flex-wrap gap-3" style={{ '--d': '600ms' }}>
              <Link to="/products" className="hero-btn hero-btn-solid">{t('Shop now')} <ArrowRight size={16} className="rtl-flip" /></Link>
              <Link to={requestLink} className="hero-btn hero-btn-outline">{t('Post a request')} <ArrowRight size={16} className="rtl-flip" /></Link>
            </div>
          </div>

          <div className="hero-seq mt-14 flex flex-wrap items-end justify-between gap-6" style={{ '--d': '700ms' }}>
            <dl className="flex divide-x divide-white/15">
              {[[t('Open requests'), stats?.requests], [t('Sellers'), stats?.sellers], [t('Products'), stats?.products]].map(([l, v]) => (
                <div key={l} className="px-6 first:pl-0">
                  <dd className="lux-num">{v === undefined ? '—' : <CountUp value={v} />}</dd>
                  <dt className="mt-1 text-[12px] uppercase tracking-[.14em] text-white/55">{l}</dt>
                </div>
              ))}
            </dl>
            <span className="hero-scroll hidden sm:inline-flex">{t('SCROLL')} <span aria-hidden="true" /></span>
          </div>
        </Container>
      </section>

      <div className="trust-strip">
        <Container className="flex flex-wrap items-center justify-center gap-x-10 gap-y-3 py-4 text-[13.5px] font-medium text-heading">
          {[[ShieldCheck, t('Verified sellers')], [Lock, t('Secure payments')], [Truck, t('Live order tracking')], [RotateCcw, t('7-day returns')]].map(([Icon, l]) => (
            <span key={l} className="inline-flex items-center gap-2"><Icon size={16} className="text-turquoise-ink" /> {l}</span>
          ))}
        </Container>
      </div>
    </>
  );
}

/* ------------------------------- Categories ------------------------------- */
function Categories({ cats }) {
  const items = (cats.data?.items || []).filter((c) => !c.parent);
  return (
    <section className="py-24 lg:py-36">
      <Container>
        <SectionHead eyebrow="Collections" title="Shop by category" action={<MoreLink to="/products">All products</MoreLink>} />
        <Stagger replay={items.map((c) => c._id).join()} step={70} className="ambient mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 lg:gap-5">
          {cats.loading && !items.length && [0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton aspect-[3/4] rounded-[22px]" />)}
          {items.map((c, i) => (
            <Link key={c._id} to={`/products?category=${c._id}`} className="cat-tile group sweep-hover relative block aspect-[3/4] overflow-hidden rounded-[22px] bg-surface-2">
              {CAT_PIC[c.slug] && <RevealImg src={photo(CAT_PIC[c.slug])} alt="" loading="lazy" decoding="async" delay={i * 50} className="object-cover" />}
              <span className="absolute inset-0 bg-gradient-to-t from-heading/70 via-heading/5 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between p-5">
                <span className="text-[15px] font-medium text-white">{c.name}</span>
                <span className="grid h-8 w-8 translate-y-1 place-items-center rounded-full bg-white/95 text-heading opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100"><ArrowUpRight size={15} /></span>
              </span>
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
    <section className="pb-28 lg:pb-40">
      <Container>
        <SectionHead eyebrow="Just in" title="New arrivals" action={<MoreLink to="/products">View all</MoreLink>} />
        <Stagger replay={items.map((p) => p._id).join()} step={60} className="ambient mt-12 grid grid-cols-2 gap-x-5 gap-y-12 lg:grid-cols-4 lg:gap-x-6">
          {products.loading && !items.length && Array.from({ length: 8 }, (_, i) => <ProductCardSkeleton key={i} />)}
          {items.map((p) => <ProductCard key={p._id} p={p} />)}
        </Stagger>
        {products.error && <p className="mt-6 text-sm text-rose-700">{products.error}</p>}
      </Container>
    </section>
  );
}

/* ------------------------------- Recommended ------------------------------ */
// Personal for signed-in buyers (from their requests and orders, semantic when the AI service is on), popular otherwise.
function Recommended() {
  const r = useFetch('/products/recommended', { limit: 8 });
  const items = r.data?.items || [];
  if (items.length < 4) return null;
  return (
    <section className="pb-28 lg:pb-40">
      <Container>
        <SectionHead eyebrow={r.data.reason} title={r.data.method === 'popular' ? 'Popular right now' : 'Recommended for you'} action={<MoreLink to="/products">View all</MoreLink>} />
        <div className="ambient mt-12 grid grid-cols-2 gap-x-5 gap-y-12 lg:grid-cols-4 lg:gap-x-6">{items.map((p) => <ProductCard key={p._id} p={p} />)}</div>
      </Container>
    </section>
  );
}

/* ------------------------------ How it works ------------------------------ */
function HowItWorks() {
  const steps = [
    [FileText, 'Post a request', 'Describe it once.', 'Buyer', '#00838F'],
    [MessageSquareQuote, 'Receive offers', 'Sellers quote their best.', 'Seller', '#0A7C86'],
    [Scale, 'Compare & accept', 'Pick the right deal.', 'Buyer', '#00838F'],
    [Truck, 'Sourced if needed', 'Suppliers fill the gap.', 'Supplier', '#15803D'],
  ];
  return (
    <section className="border-y border-line bg-white py-28 lg:py-40">
      <Container>
        <SectionHead eyebrow="How it works" title="From request to delivery" action={<MoreLink to="/how-it-works">The full workflow</MoreLink>} />
        <InView as="ol" className="flow relative mt-20 grid gap-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          <li role="presentation" aria-hidden="true" className="flow-rail hidden lg:block" style={{ top: 23, left: 24, right: 'calc(25% - 48px)' }}><span /></li>
          {steps.map(([Icon, t, d, who, tone], i) => (
            <li key={t}>
              <span className="flow-node grid h-12 w-12 place-items-center rounded-full border border-line bg-white text-cobalt" style={{ '--i': i, '--node': tone }}><Icon size={18} /></span>
              <div className="flow-step" style={{ '--i': i }}>
                <p className="mt-6 text-[12px] font-medium uppercase tracking-[.14em]" style={{ color: tone }}>{who}</p>
                <h3 className="mt-2 text-[19px] tracking-[-0.02em]">{t}</h3>
                <p className="mt-1.5 text-[15px] text-slate">{d}</p>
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
  const offers = [['TechNest Electronics', 148000, 2, true], ['GearPoint Sports', 152000, 5], ['HomeCraft Living', 157500, 4]];
  return (
    <section className="py-28 lg:py-40">
      <Container className="grid items-center gap-16 lg:grid-cols-[.85fr_1.15fr]">
        <Reveal>
          <p className="lux-eyebrow">Transparent by design</p>
          <h2 className="lux-h2 mt-3">Every offer,<br />side by side.</h2>
          <ul className="mt-10 space-y-4">
            {['Checked against your budget', 'One click to order', 'Tracked to your door'].map((t) => (
              <li key={t} className="flex items-center gap-3 text-[15px] text-heading"><span className="grid h-6 w-6 place-items-center rounded-full bg-cobalt-50 text-cobalt"><Check size={13} strokeWidth={2.5} /></span>{t}</li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={140} className="lux-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-7 py-6">
            <div><p className="text-[15px] font-medium text-heading">Laptop, i5 or better</p><p className="mt-1 text-[13px] text-ink-faint">Budget {money(160000)}</p></div>
            <span className="lux-pill">3 offers</span>
          </div>
          <ul className="divide-y divide-line">
            {offers.map(([n, price, days, best]) => (
              <li key={n} className={`flex items-center justify-between gap-4 px-7 py-5 ${best ? 'bg-cobalt-50/60' : ''}`}>
                <div className="min-w-0"><p className="truncate text-[15px] font-medium text-heading">{n}</p><p className="mt-0.5 text-[13px] text-ink-faint">{days} day delivery</p></div>
                <div className="flex items-center gap-3">
                  {best && <span className="hidden rounded-full bg-heading px-2.5 py-1 text-[11px] font-medium text-white sm:inline">Best offer</span>}
                  <p className="tnum text-[16px] font-semibold text-heading">{money(price)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Reveal>
      </Container>
    </section>
  );
}

/* ------------------------------ Live demand ------------------------------- */
function LiveDemand({ community }) {
  const items = community.data?.items?.slice(0, 4) || [];
  if (!community.loading && !items.length) return null;
  return (
    <section className="pb-28 lg:pb-40">
      <Container>
        <SectionHead eyebrow="Live now" title="What buyers want" action={<MoreLink to="/community">All requests</MoreLink>} />
        <div className="lux-card mt-12 overflow-hidden">
          {community.loading && !items.length && <div className="space-y-px">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-20 rounded-none" />)}</div>}
          <Stagger as="ul" itemAs="li" replay={items.map((r) => r._id).join()} step={70} className="divide-y divide-line">
            {items.map((r) => (
              <div key={r._id} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 px-7 py-6">
                <div className="min-w-0 flex-1"><p className="truncate text-[15px] font-medium text-heading">{r.title}</p><p className="mt-1 text-[13px] text-ink-faint">{r.category?.name || 'Open'} · {dateFmt(r.createdAt)}</p></div>
                <p className="tnum text-[15px] text-slate">Qty <span className="font-medium text-heading">{r.quantity}</span>{r.budget ? <span className="ml-5">Budget <span className="font-medium text-heading">{money(r.budget)}</span></span> : null}</p>
              </div>
            ))}
          </Stagger>
        </div>
      </Container>
    </section>
  );
}

/* ---------------------------------- Roles --------------------------------- */
function Roles() {
  const roles = [
    ['Buyers', 'Receive competing offers.', '/register?role=buyer', 'Start buying'],
    ['Sellers', 'Sell to demand that exists.', '/sellers', 'Start selling'],
    ['Suppliers', 'Source what others can’t.', '/suppliers', 'Start supplying'],
  ];
  return (
    <section className="pb-28 lg:pb-40">
      <Container>
        <Reveal className="lux-dark relative overflow-hidden rounded-[36px] px-7 py-16 sm:px-14 lg:py-20">
          <p className="lux-eyebrow !text-cobalt-200">One platform</p>
          <h2 className="lux-h2 mt-3 max-w-xl !text-white">Built for every side of trade.</h2>
          <div className="mt-14 grid gap-10 border-t border-white/10 pt-10 md:grid-cols-3">
            {roles.map(([t, d, to, cta]) => (
              <div key={t}>
                <h3 className="text-[20px] tracking-[-0.02em] !text-white">{t}</h3>
                <p className="mt-2 text-[15px] text-white/60">{d}</p>
                <Link to={to} className="group mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-white"><span className="lux-underline">{cta}</span><ArrowRight size={15} className="transition-transform duration-300 group-hover:translate-x-0.5" /></Link>
              </div>
            ))}
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

/* --------------------------------- Closing -------------------------------- */
function Closing() {
  return (
    <section className="pb-32 lg:pb-44">
      <Container>
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="lux-h2">Source smarter, starting today.</h2>
          <p className="mt-4 text-[17px] text-slate">Free for buyers, sellers and suppliers.</p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Magnetic><Link to="/register" className="lux-btn-dark lux-btn-lg">Create account</Link></Magnetic>
            <Magnetic strength={0.16}><Link to="/products" className="lux-btn-light lux-btn-lg">Explore marketplace</Link></Magnetic>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
