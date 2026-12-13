import { useState, useEffect } from 'react';
import { Link, useParams, useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { Search, SlidersHorizontal, X, ArrowRight, Store, MapPin, ShieldCheck, Package, ChevronRight, Star, Minus, Plus, ShoppingCart, MessageSquare, Flag, CheckCircle2, Truck, Wallet, RotateCcw } from 'lucide-react';
import useFetch from '../lib/useFetch';
import api, { money, img, errMsg, dateFmt, label } from '../lib/api';
import { State, Empty, Pager, Modal, Field } from '../components/ui';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useT } from '../context/LangContext';
import Reliability from '../components/Reliability.jsx';
import { EMPTY_PRODUCT_FILTERS, readProductFilters, writeProductFilters } from '../lib/productFilters';

export const Stars = ({ value = 0, size = 13 }) => (
  <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} className={i <= Math.round(value) ? 'fill-brass text-brass' : 'text-line-strong'} />)}
  </span>
);

// Report a product, request or user to the admins.
export function ReportButton({ type, id, className = '' }) {
  const { user } = useAuth(); const toast = useToast();
  const [open, setOpen] = useState(false); const [f, setF] = useState({ reason: '', details: '' }); const [busy, setBusy] = useState(false);
  if (!user) return null;
  const submit = async () => { setBusy(true); try { await api.post('/reports', { targetType: type, target: id, ...f }); toast('Thanks. An admin will review this.'); setOpen(false); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); } };
  return (<>
    <button className={`inline-flex items-center gap-1.5 text-xs font-medium text-ink-faint hover:text-rose-700 ${className}`} onClick={() => setOpen(true)}><Flag size={13} /> Report</button>
    {open && <Modal title={`Report this ${type}`} onClose={() => setOpen(false)}>
      <Field label="Reason"><select className="input" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}><option value="">Choose a reason</option>{['Prohibited or illegal item', 'Misleading information', 'Spam or duplicate', 'Suspected fraud', 'Offensive content', 'Other'].map((x) => <option key={x}>{x}</option>)}</select></Field>
      <div className="mt-4"><Field label="Details (optional)"><textarea className="input" rows={3} value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} /></Field></div>
      <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={busy || !f.reason} onClick={submit}>Send report</button></div>
    </Modal>}
  </>);
}
import { RevealImg, Stagger, usePresence } from '../components/Motion';

// Gallery-style product tile: photo first, then name, maker and price. No borders, no clutter.
export const ProductCard = ({ p }) => {
  const low = p.stock > 0 && p.stock <= (p.lowStockThreshold ?? 5);
  return (
    <Link to={`/products/${p._id}`} className="product-tile group block">
      <div className="sweep-hover relative aspect-[4/5] overflow-hidden rounded-[20px] bg-[#EDF1F3]">
        {p.image
          ? <RevealImg variant="soft" src={img(p.image, 800, '4:5')} alt={p.name} loading="lazy" decoding="async" className="object-cover" />
          : <div className="grid h-full place-items-center"><Package size={36} className="text-line-strong" /></div>}
        {(p.stock === 0 || low) && <span className={`absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium shadow-sm ${p.stock === 0 ? 'text-heading' : 'text-brass-dark'}`}>{p.stock === 0 ? 'Sold out' : `Only ${p.stock} left`}</span>}
        <span className="product-tile__cta">View product <ArrowRight size={13} /></span>
      </div>
      <div className="mt-4 flex items-start justify-between gap-4 px-0.5">
        <div className="min-w-0">
          <p className="truncate text-[14.5px] font-medium text-heading">{p.name}</p>
          <p className="mt-1 truncate text-[13px] text-ink-faint">{p.brand || p.category?.name || p.seller?.businessName || 'REQORA seller'}</p>
          {p.rating?.count > 0 && <p className="mt-1 flex items-center gap-1 text-[12px] text-slate"><Stars value={p.rating.avg} size={11} /> <span className="tnum">({p.rating.count})</span></p>}
        </div>
        <p className="tnum shrink-0 text-[14.5px] font-semibold text-heading">{money(p.price)}</p>
      </div>
    </Link>
  );
};
export const ProductCardSkeleton = () => <div><div className="skeleton aspect-[4/5] rounded-[20px]" /><div className="mt-4 flex justify-between gap-4"><div className="flex-1"><div className="skeleton h-4 w-4/5" /><div className="skeleton mt-2 h-3 w-1/3" /></div><div className="skeleton h-4 w-16" /></div></div>;

const SORTS = [['newest', 'Newest'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['rating', 'Top rated']];
const EMPTY_F = EMPTY_PRODUCT_FILTERS;

export default function Products() {
  const [params, setParams] = useSearchParams();
  const f = readProductFilters(params);
  const [draft, setDraft] = useState(f);
  // The URL owns applied filters; Back/Forward, refresh and shared links restore the whole selection.
  useEffect(() => { setDraft(readProductFilters(params)); }, [params]);
  const [drawer, setDrawer] = useState(false);
  const [drawerMounted, drawerState] = usePresence(drawer, 260);
  const cats = useFetch('/categories');
  const list = useFetch('/products', { ...f, inStock: f.inStock || undefined, brand: f.brand || undefined, minRating: f.minRating || undefined, condition: f.condition || undefined });
  const brands = useFetch('/products/brands', { category: f.category || undefined });
  const commit = (next) => { setDraft(next); setParams(writeProductFilters(next, params)); };
  const apply = (e, over) => { e?.preventDefault(); commit({ ...draft, ...over, page: 1 }); setDrawer(false); };
  const reset = () => commit({ ...EMPTY_F });
  const catName = cats.data?.items.find((c) => c._id === f.category)?.name;
  const activeFilters = [f.category && ['category', catName || 'Category'], f.minPrice && ['minPrice', `From Rs ${f.minPrice}`], f.maxPrice && ['maxPrice', `Up to Rs ${f.maxPrice}`], f.inStock && ['inStock', 'In stock'], f.brand && ['brand', f.brand], f.minRating && ['minRating', `${f.minRating}★ & up`], f.condition && ['condition', label(f.condition)]].filter(Boolean);

  const filters = (
    <form onSubmit={apply} className="space-y-8">
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-[.06em] text-ink-faint">Category</p>
        <div className="space-y-0.5">
          {[{ _id: '', name: 'All categories' }, ...(cats.data?.items || [])].map((c) => (
            <button type="button" key={c._id} onClick={() => apply(null, { category: c._id })}
              className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${draft.category === c._id ? 'bg-surface-2 font-medium text-heading' : 'text-slate hover:bg-surface hover:text-heading'}`}>
              {c.path || c.name}{draft.category === c._id && <span className="h-1.5 w-1.5 rounded-full bg-cobalt" />}
            </button>))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-[.06em] text-ink-faint">Price (Rs)</p>
        <div className="flex items-center gap-2"><input className="input" type="number" min="0" placeholder="Min" aria-label="Minimum price" value={draft.minPrice} onChange={(e) => setDraft({ ...draft, minPrice: e.target.value })} /><span className="text-ink-faint">–</span><input className="input" type="number" min="0" placeholder="Max" aria-label="Maximum price" value={draft.maxPrice} onChange={(e) => setDraft({ ...draft, maxPrice: e.target.value })} /></div>
      </div>
      {brands.data?.items.length > 0 && <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-[.06em] text-ink-faint">Brand</p>
        <select className="input" aria-label="Brand" value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })}><option value="">All brands</option>{brands.data.items.map((b) => <option key={b}>{b}</option>)}</select>
      </div>}
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-[.06em] text-ink-faint">Rating</p>
        <select className="input" aria-label="Minimum rating" value={draft.minRating} onChange={(e) => setDraft({ ...draft, minRating: e.target.value })}><option value="">Any rating</option>{[4, 3, 2].map((n) => <option key={n} value={n}>{n} stars & up</option>)}</select>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-[.06em] text-ink-faint">Condition</p>
        <select className="input" aria-label="Condition" value={draft.condition} onChange={(e) => setDraft({ ...draft, condition: e.target.value })}><option value="">Any condition</option><option value="new">New</option><option value="used">Used</option><option value="refurbished">Refurbished</option></select>
      </div>
      <label className="flex cursor-pointer items-center justify-between text-sm font-medium text-heading">In stock only
        <span className="relative inline-flex"><input type="checkbox" className="peer sr-only" checked={draft.inStock} onChange={(e) => setDraft({ ...draft, inStock: e.target.checked })} />
          <span className="h-5 w-9 rounded-full bg-line-strong transition-colors peer-checked:bg-cobalt" /><span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-4" /></span>
      </label>
      <div className="flex gap-2 border-t border-line pt-6"><button className="btn-primary flex-1">Apply</button><button type="button" className="btn-ghost" onClick={reset}>Reset</button></div>
    </form>
  );

  return (
    <>
      <section className="border-b border-line">
        <div className="mx-auto max-w-7xl px-5 pb-8 pt-12 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow mb-3">Discover. Compare. Source.</p>
              <h1 className="text-[34px] leading-tight sm:text-[40px]">Marketplace</h1>
              <p className="mt-2 max-w-xl text-slate">Live stock from independent sellers. Can&apos;t find the exact spec? Post a request and let sellers compete.</p>
            </div>
            <Link to="/buyer/requests/new" className="btn-secondary">Post a request <ArrowRight size={15} /></Link>
          </div>
          <form onSubmit={apply} className="mt-8 flex max-w-2xl items-center gap-2 rounded-lg border border-line bg-surface p-1.5 pl-3.5 transition-colors focus-within:border-cobalt">
            <Search size={17} className="shrink-0 text-ink-faint" />
            <input className="min-w-0 flex-1 bg-transparent py-2 text-sm text-heading placeholder:text-ink-faint focus:outline-none" placeholder="Search by product, brand or description" aria-label="Search products" value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
            <button className="btn-primary py-2">Search</button>
          </form>
          <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto lg:hidden">
            {[{ _id: '', name: 'All' }, ...(cats.data?.items || [])].map((c) => (
              <button key={c._id} onClick={() => apply(null, { category: c._id })} className={`shrink-0 rounded-md border px-3 py-1.5 text-[13px] font-medium transition-colors ${f.category === c._id ? 'border-cobalt bg-cobalt text-white' : 'border-line text-slate hover:text-heading'}`}>{c.path || c.name}</button>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[220px_1fr]">
          <aside className="hidden lg:block"><div className="catalog-filters sticky top-40 border-r border-line pr-6"><h2 className="mb-6 flex items-center gap-2 text-sm font-semibold"><SlidersHorizontal size={15} /> Refine results</h2>{filters}</div></aside>
          <div>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm text-slate"><span className="tnum font-semibold text-heading">{list.data?.total ?? '—'}</span> products{f.q && <> for &ldquo;<span className="font-medium text-heading">{f.q}</span>&rdquo;</>}</p>
                {activeFilters.map(([k, l]) => <button key={k} onClick={() => apply(null, { [k]: k === 'inStock' ? false : '' })} className="flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-xs font-medium text-heading hover:border-line-strong">{l} <X size={12} className="text-ink-faint" /></button>)}
              </div>
              <div className="flex items-center gap-2">
                <button className="btn-secondary py-2 lg:hidden" onClick={() => setDrawer(true)}><SlidersHorizontal size={15} /> Filters</button>
                <select className="input w-auto py-2" aria-label="Sort" value={f.sort} onChange={(e) => apply(null, { sort: e.target.value })}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </div>
            </div>
            <State f={{ ...list, loading: list.loading && !list.data }} empty={list.data && !list.data.items.length && <>
              <Empty title="Nothing matches yet" hint="Try different filters, or post a request and let sellers come to you." action={<Link to={`/buyer/requests/new${f.q ? `?title=${encodeURIComponent(f.q)}` : ''}`} className="btn-primary">Post a request</Link>} />
              {list.data.alternatives?.items?.length > 0 && <div className="mt-10"><h2 className="text-lg text-heading">You might like these instead</h2><p className="mt-1 text-sm text-slate">{list.data.alternatives.method === 'semantic' ? 'Products with a similar meaning to your search.' : 'Products that share some words with your search.'}</p>
                <div className="ambient mt-6 grid grid-cols-2 gap-x-5 gap-y-7 xl:grid-cols-3">{list.data.alternatives.items.map((p) => <ProductCard key={p._id} p={p} />)}</div></div>}
            </>}>
              <Stagger replay={list.data?.items.map((p) => p._id).join()} step={45} className={`ambient grid grid-cols-2 gap-x-5 gap-y-7 transition-opacity duration-300 xl:grid-cols-3 ${list.loading ? 'opacity-60' : ''}`}>{list.data?.items.map((p) => <ProductCard key={p._id} p={p} />)}</Stagger>
              <Pager page={f.page} pages={list.data?.pages} onChange={(page) => commit({ ...f, page })} />
              <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-6">
                <div><p className="font-medium text-heading">Can&apos;t find the product you&apos;re looking for?</p><p className="mt-1 text-sm text-slate">Post a request and sellers will send you offers.</p></div>
                <Link to={`/buyer/requests/new${f.q ? `?title=${encodeURIComponent(f.q)}` : ''}`} className="btn-primary">Post a request <ArrowRight size={15} /></Link>
              </div>
            </State>
          </div>
        </div>
      </div>

      {drawerMounted && (
        <div className="fixed inset-0 z-50 lg:hidden" data-state={drawerState} role="dialog" aria-modal="true" aria-label="Filters">
          <div className="overlay-backdrop absolute inset-0" onClick={() => setDrawer(false)} />
          <div className="drawer-from-left absolute inset-y-0 left-0 w-[86%] max-w-sm overflow-y-auto border-r border-line bg-surface p-5">
            <div className="mb-6 flex items-center justify-between"><h2 className="text-xl">Filters</h2><button onClick={() => setDrawer(false)} className="grid h-9 w-9 place-items-center rounded-lg border border-line" aria-label="Close filters"><X size={17} /></button></div>
            {filters}
          </div>
        </div>
      )}
    </>
  );
}

// Main photo plus gallery: thumbnails switch the photo, clicking it opens a full-screen view.
function Gallery({ p }) {
  const photos = [p.image, ...(p.gallery || [])].filter(Boolean);
  const [i, setI] = useState(0); const [zoom, setZoom] = useState(false);
  useEffect(() => { setI(0); }, [p._id]);
  useEffect(() => {
    if (!zoom) return undefined;
    const key = (e) => { if (e.key === 'Escape') setZoom(false); if (e.key === 'ArrowRight') setI((n) => (n + 1) % photos.length); if (e.key === 'ArrowLeft') setI((n) => (n - 1 + photos.length) % photos.length); };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [zoom, photos.length]);
  if (!photos.length) return <div className="relative aspect-square overflow-hidden rounded-2xl border border-line bg-surface-2"><div className="grid h-full place-items-center"><Package size={64} className="text-line-strong" /></div></div>;
  const cur = photos[Math.min(i, photos.length - 1)];
  return (
    <div>
      <button type="button" onClick={() => setZoom(true)} aria-label="View larger photo" className="relative block aspect-square w-full cursor-zoom-in overflow-hidden rounded-2xl border border-line bg-surface-2">
        <RevealImg key={cur} variant="mask" src={img(cur)} alt={p.name} fetchpriority="high" className="object-contain p-6" />
      </button>
      {photos.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {photos.map((u, n) => <button key={u} type="button" onClick={() => setI(n)} aria-label={`Photo ${n + 1}`} className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border bg-surface-2 transition ${n === i ? 'border-heading ring-1 ring-heading' : 'border-line opacity-70 hover:opacity-100'}`}><img src={img(u, 160, '1:1')} alt="" className="h-full w-full object-cover" /></button>)}
        </div>
      )}
      {zoom && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4" onClick={() => setZoom(false)} role="dialog" aria-modal="true">
          <img src={img(cur, 1600)} alt={p.name} className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
          <button type="button" onClick={() => setZoom(false)} aria-label="Close" className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"><X size={20} /></button>
          {photos.length > 1 && <>
            <button type="button" aria-label="Previous photo" onClick={(e) => { e.stopPropagation(); setI((n) => (n - 1 + photos.length) % photos.length); }} className="absolute left-4 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"><ChevronRight size={20} className="rotate-180" /></button>
            <button type="button" aria-label="Next photo" onClick={(e) => { e.stopPropagation(); setI((n) => (n + 1) % photos.length); }} className="absolute right-4 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"><ChevronRight size={20} /></button>
            <span className="absolute bottom-4 left-1/2 -translate-x-1/2 text-sm text-white/80">{i + 1} / {photos.length}</span>
          </>}
        </div>
      )}
    </div>
  );
}

export function ProductDetail() {
  const tr = useT();
  const { id } = useParams(); const { user } = useAuth(); const cart = useCart(); const toast = useToast(); const nav = useNavigate(); const loc = useLocation();
  const d = useFetch(`/products/${id}`);
  const p = d.data?.product;
  const settings = useFetch('/public/settings');
  const fee = settings.data?.settings?.deliveryFee ?? settings.data?.deliveryFee;
  const testPay = (settings.data?.settings?.paymentMode ?? settings.data?.paymentMode) === 'test';
  const [qty, setQty] = useState(1);
  const [choice, setChoice] = useState({});
  useEffect(() => { setChoice({}); setQty(1); }, [id]);
  const canBuy = !user || user.role === 'buyer';
  const missing = (p?.variants || []).find((g) => !choice[g.name]);
  const addToCart = (go) => {
    if (missing) { toast(`Choose a ${missing.name.toLowerCase()} first`, 'error'); document.getElementById('product-options')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const picked = Object.fromEntries((p.variants || []).map((g) => [g.name, choice[g.name]]));
    cart.add(p, qty, picked); if (go) nav('/checkout'); else toast(`${p.name} added to cart`);
  };
  const chat = async () => {
    if (!user) return nav('/login', { state: { from: loc.pathname } });
    try { const { data } = await api.post('/chats', { kind: 'product', id: p._id }); nav(`/buyer/messages/${data.conversation._id}`); } catch (x) { toast(errMsg(x), 'error'); }
  };
  const low = p && p.stock > 0 && p.stock <= (p.lowStockThreshold ?? 5);
  return (
    <div className="catalog-detail mx-auto max-w-7xl px-5 py-8 lg:px-8">
      <State f={d}>{p && (
        <>
          <nav className="mb-8 flex flex-wrap items-center gap-1.5 text-xs text-ink-faint" aria-label="Breadcrumb">
            <Link to="/products" className="hover:text-heading">Marketplace</Link><ChevronRight size={12} />
            {p.category && <><Link to={`/products?category=${p.category._id}`} className="hover:text-heading">{p.category.name}</Link><ChevronRight size={12} /></>}
            <span className="truncate text-slate">{p.name}</span>
          </nav>
          <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
            <Gallery p={p} />
            <div className="product-summary">
              <p className="text-sm text-ink-faint">{[p.brand, p.category?.name].filter(Boolean).join(' · ')}</p>
              <h1 className="mt-2 text-[30px] leading-tight sm:text-[36px]">{p.name}</h1>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <p className="tnum text-[30px] font-semibold text-heading">{money(p.price)}</p>
                <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${p.stock === 0 ? 'bg-rose-50 text-rose-700' : low ? 'bg-brass-light text-brass-dark' : 'bg-emerald-50 text-emerald-700'}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${p.stock === 0 ? 'bg-rose-500' : low ? 'bg-brass' : 'bg-emerald-500'}`} />{p.stock === 0 ? 'Out of stock' : low ? `Only ${p.stock} left` : `${p.stock} in stock`}</span>
              </div>
              {p.rating?.count > 0 && <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-sm text-slate hover:text-heading"><Stars value={p.rating.avg} /> <span className="tnum">{p.rating.avg} · {p.rating.count} {p.rating.count === 1 ? 'review' : 'reviews'}</span></a>}
              {p.description && <p className="mt-6 whitespace-pre-line leading-relaxed text-slate">{p.description}</p>}

              {p.variants?.length > 0 && (
                <div id="product-options" className="mt-8 space-y-5">{p.variants.map((g) => (
                  <fieldset key={g.name}>
                    <legend className="mb-2 text-sm text-slate">{g.name}{choice[g.name] && <>: <span className="font-medium text-heading">{choice[g.name]}</span></>}</legend>
                    <div className="flex flex-wrap gap-2">{g.options.map((o) => (
                      <button key={o} type="button" aria-pressed={choice[g.name] === o} onClick={() => setChoice({ ...choice, [g.name]: o })}
                        className={`min-h-[44px] rounded-lg border px-4 text-sm font-medium transition ${choice[g.name] === o ? 'border-heading bg-heading text-white' : 'border-line bg-surface text-heading hover:border-heading'}`}>{o}</button>))}</div>
                  </fieldset>))}</div>)}

              {canBuy && p.stock > 0 && (
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center rounded-lg border border-line bg-surface">
                    <button className="grid h-11 w-11 place-items-center text-slate hover:text-heading disabled:opacity-40" disabled={qty <= 1} onClick={() => setQty(qty - 1)} aria-label="Decrease quantity"><Minus size={15} /></button>
                    <span className="tnum w-10 text-center font-medium">{qty}</span>
                    <button className="grid h-11 w-11 place-items-center text-slate hover:text-heading disabled:opacity-40" disabled={qty >= p.stock} onClick={() => setQty(qty + 1)} aria-label="Increase quantity"><Plus size={15} /></button>
                  </div>
                  <button className="btn-secondary h-11 flex-1 sm:flex-none" onClick={() => addToCart(false)}><ShoppingCart size={16} /> {tr('Add to cart')}</button>
                  <button className="btn-primary h-11 flex-1 sm:flex-none" onClick={() => addToCart(true)}>{tr('Buy now')}</button>
                </div>)}
              {p.stock === 0 && <p className="mt-8 rounded-xl border border-line bg-surface-2 p-4 text-sm text-slate">This item is out of stock. Post a request below and sellers can offer it to you.</p>}

              <dl className="mt-8 divide-y divide-line border-y border-line text-sm">
                {[['Brand', p.brand || '—'], ['Condition', label(p.condition || 'new')], ['Category', p.category?.name || '—'], ['SKU', p.sku || '—']].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-3"><dt className="text-ink-faint">{k}</dt><dd className="truncate font-medium text-heading">{v}</dd></div>))}
              </dl>

              <div className="mt-6 flex items-center gap-4 rounded-xl border border-line bg-surface p-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-surface-2 text-heading"><Store size={19} /></span>
                <div className="min-w-0 flex-1"><p className="text-xs text-ink-faint">{tr('Sold by')}</p>
                  <Link to={`/store/${p.seller?._id}`} className="block truncate font-medium text-heading hover:text-cobalt-700">{p.seller?.businessName || p.seller?.name}</Link>
                  {p.seller?.city && <p className="flex items-center gap-1 text-xs text-slate"><MapPin size={11} /> {p.seller.city}</p>}</div>
                <div className="text-right">
                  <span className="hidden items-center justify-end gap-1 text-xs font-medium text-emerald-700 sm:flex"><ShieldCheck size={14} /> Registered seller</span>
                  <p className="mt-1 text-xs text-slate">{d.data.sellerRating?.count ? <>Seller rating <span className="tnum font-medium text-heading">{d.data.sellerRating.avg}/5</span> ({d.data.sellerRating.count})</> : 'No seller reviews yet'}</p>
                  <Reliability r={d.data.sellerReliability} />
                </div>
              </div>
              {(!user || user.role === 'buyer') && <button className="btn-ghost mt-3" onClick={chat}><MessageSquare size={15} /> {tr('Chat with seller')}</button>}

              <div className="mt-6 rounded-xl border border-line bg-surface p-5">
                <p className="font-medium text-heading">Need a different quantity or a better price?</p>
                <p className="mt-1 text-sm text-slate">Post a request and sellers, including this one, can send you competing offers.</p>
                <Link to={`/buyer/requests/new?title=${encodeURIComponent(p.name)}`} className="btn-secondary mt-4">Post a request <ArrowRight size={15} /></Link>
              </div>
              <div className="mt-4 flex justify-end"><ReportButton type="product" id={p._id} /></div>
            </div>
          </div>
          <div className="mt-20 grid gap-10 border-t border-line pt-12 lg:grid-cols-2">
            <section>
              <h2 className="text-2xl">{tr('Specifications')}</h2>
              {p.specs?.length ? (
                <table className="mt-6 w-full text-sm"><tbody className="divide-y divide-line border-y border-line">{p.specs.map((x, i) => (
                  <tr key={i}><th scope="row" className="w-2/5 py-3 pr-4 text-left font-normal text-ink-faint">{x.label}</th><td dir="auto" className="py-3 font-medium text-heading">{x.value}</td></tr>))}</tbody></table>
              ) : <p className="mt-4 text-sm text-slate">The seller has not added specifications. Use chat to ask about details.</p>}
            </section>
            <section>
              <h2 className="text-2xl">{tr('Delivery & returns')}</h2>
              <ul className="mt-6 space-y-4 text-sm">
                <li className="flex gap-3"><Truck size={18} className="mt-0.5 shrink-0 text-ink-faint" /><div><p className="font-medium text-heading">Delivery</p><p className="text-slate">Ships from the seller{p.seller?.city ? ` in ${p.seller.city}` : ''}. {p.seller?.store?.deliveryCities?.length ? <>Delivers only to {p.seller.store.deliveryCities.join(', ')}. </> : 'Delivers across Pakistan. '}{p.seller?.store?.deliveryDays ? <>Usually arrives in about {p.seller.store.deliveryDays} days. </> : ''}{fee !== undefined ? <>Delivery fee <span className="tnum font-medium text-heading">{money(fee)}</span> per seller, shown again at checkout.</> : 'The delivery fee is shown at checkout.'}</p></div></li>
                <li className="flex gap-3"><Wallet size={18} className="mt-0.5 shrink-0 text-ink-faint" /><div><p className="font-medium text-heading">Payment</p><p className="text-slate">Cash on delivery{testPay ? '. JazzCash, Easypaisa and card run in test mode only.' : '.'}</p></div></li>
                <li className="flex gap-3"><RotateCcw size={18} className="mt-0.5 shrink-0 text-ink-faint" /><div><p className="font-medium text-heading">Returns</p><p dir="auto" className="whitespace-pre-line text-slate">{p.returnPolicy || 'This seller has not set a return policy. Ask in chat before you buy.'}</p></div></li>
                <li className="flex gap-3"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-ink-faint" /><div><p className="font-medium text-heading">If something goes wrong</p><p className="text-slate">After delivery you can open a dispute from your order and an admin will review it.</p></div></li>
              </ul>
            </section>
          </div>
          <section id="reviews" className="mt-20 border-t border-line pt-12">
            <h2 className="text-2xl">{tr('Customer reviews')}</h2>
            {d.data.reviews.length ? (
              <div className="mt-8 grid gap-10 lg:grid-cols-[260px_1fr]">
                <div>
                  <p className="tnum text-5xl font-semibold text-heading">{p.rating?.avg || 0}</p><Stars value={p.rating?.avg} size={16} /><p className="mt-1 text-sm text-slate">{p.rating?.count} {p.rating?.count === 1 ? 'review' : 'reviews'}</p>
                  <div className="mt-5 space-y-2">{d.data.distribution.map((x) => (
                    <div key={x.star} className="flex items-center gap-2 text-xs"><span className="tnum w-6 text-slate">{x.star}★</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-brass" style={{ width: `${p.rating?.count ? (x.count / p.rating.count) * 100 : 0}%` }} /></div><span className="tnum w-6 text-right text-ink-faint">{x.count}</span></div>))}</div>
                </div>
                <ul className="divide-y divide-line">{d.data.reviews.map((rv) => (
                  <li key={rv._id} className="py-5 first:pt-0">
                    <div className="flex flex-wrap items-center gap-2"><Stars value={rv.rating} /><span className="text-sm font-medium text-heading">{rv.buyer?.name || 'Buyer'}</span><span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700"><CheckCircle2 size={12} /> Verified purchase</span><span className="text-xs text-ink-faint">{dateFmt(rv.createdAt)}</span></div>
                    {rv.comment && <p dir="auto" className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate">{rv.comment}</p>}
                    {rv.sellerReply && <p className="mt-3 rounded-lg bg-surface-2 p-3 text-sm text-slate"><span className="font-medium text-heading">Seller reply: </span>{rv.sellerReply}</p>}
                  </li>))}</ul>
              </div>
            ) : <p className="mt-4 text-sm text-slate">No reviews yet. Only buyers who received this product can review it.</p>}
          </section>
          {d.data.related.length > 0 && (
            <section className="mt-20 border-t border-line pt-12">
              <div className="mb-6 flex items-end justify-between"><h2 className="text-2xl">{tr('Related products')}</h2>
                <Link to={`/products?category=${p.category?._id}`} className="hidden items-center gap-1 text-sm font-medium text-cobalt-300 hover:text-heading sm:flex">More in {p.category?.name} <ArrowRight size={14} /></Link></div>
              <div className="ambient grid grid-cols-2 gap-4 lg:grid-cols-4">{d.data.related.map((r) => <ProductCard key={r._id} p={{ ...r, category: r.category?.name ? r.category : p.category }} />)}</div>
            </section>)}
          {canBuy && p.stock > 0 && (
            <div className="fixed inset-x-0 bottom-16 z-30 border-t border-line bg-ivory/95 px-4 py-3 backdrop-blur lg:hidden">
              <div className="mx-auto flex max-w-md items-center gap-3">
                <div className="min-w-0 flex-1"><p className="tnum font-semibold text-heading">{money(p.price)}</p><p className="truncate text-xs text-slate">{missing ? `Choose ${missing.name.toLowerCase()}` : `Qty ${qty}`}</p></div>
                <button className="btn-secondary h-11 px-3" onClick={() => addToCart(false)} aria-label="Add to cart"><ShoppingCart size={17} /></button>
                <button className="btn-primary h-11" onClick={() => addToCart(true)}>{tr('Buy now')}</button>
              </div>
            </div>)}
          {canBuy && p.stock > 0 && <div className="h-20 lg:hidden" aria-hidden="true" />}
        </>)}
      </State>
    </div>
  );
}
