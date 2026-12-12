import { useState, useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X, ArrowRight, Store, MapPin, ShieldCheck, Package, ChevronRight } from 'lucide-react';
import useFetch from '../lib/useFetch';
import { money, img } from '../lib/api';
import { State, Empty, Pager } from '../components/ui';
import { RevealImg, Stagger, usePresence } from '../components/Motion';

export const ProductCard = ({ p }) => {
  const low = p.stock > 0 && p.stock <= (p.lowStockThreshold ?? 5);
  return (
    <Link to={`/products/${p._id}`} className="catalog-card product-card group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-line-strong">
      <div className="product-image relative aspect-square overflow-hidden bg-surface-2">
        {p.image
          ? <RevealImg variant="soft" src={img(p.image)} alt={p.name} loading="lazy" decoding="async" className="object-contain p-3" />
          : <div className="grid h-full place-items-center"><Package size={36} className="text-line-strong" /></div>}
        {p.stock === 0 && <span className="absolute left-3 top-3 rounded-md bg-ivory/90 px-2 py-1 text-[11px] font-medium text-heading">Sold out</span>}
        {low && <span className="absolute left-3 top-3 rounded-md bg-ivory/90 px-2 py-1 text-[11px] font-medium text-brass-dark">Only {p.stock} left</span>}
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <p className="truncate text-xs text-ink-faint">{[p.brand, p.category?.name].filter(Boolean).join(' · ') || 'Product'}</p>
        <p className="mt-1 line-clamp-2 text-[14.5px] font-medium leading-snug text-heading">{p.name}</p>
        <div className="mt-auto flex flex-col items-start gap-2 border-t border-line pt-4">
          <p className="tnum text-[20px] font-semibold text-heading">{money(p.price)}</p>
          {p.seller?.businessName && <p className="truncate text-[11.5px] text-ink-faint">{p.seller.businessName}</p>}
        </div>
      </div>
    </Link>
  );
};
export const ProductCardSkeleton = () => <div className="overflow-hidden rounded-xl border border-line"><div className="skeleton aspect-square rounded-none" /><div className="p-4"><div className="skeleton h-3 w-1/3" /><div className="skeleton mt-2 h-4 w-4/5" /><div className="skeleton mt-4 h-5 w-1/3" /></div></div>;

const SORTS = [['newest', 'Newest'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low']];

export default function Products() {
  const [params] = useSearchParams();
  const [f, setF] = useState({ q: params.get('q') || '', category: params.get('category') || '', minPrice: '', maxPrice: '', sort: 'newest', inStock: false, page: 1 });
  const [draft, setDraft] = useState(f);
  const [drawer, setDrawer] = useState(false);
  const [drawerMounted, drawerState] = usePresence(drawer, 260);
  const cats = useFetch('/categories');
  const list = useFetch('/products', { ...f, inStock: f.inStock || undefined });
  useEffect(() => { const n = { ...f, q: params.get('q') || '', category: params.get('category') || '', page: 1 }; setF(n); setDraft(n); }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const apply = (e, over) => { e?.preventDefault(); const n = { ...draft, ...over, page: 1 }; setDraft(n); setF(n); setDrawer(false); };
  const reset = () => { const n = { q: '', category: '', minPrice: '', maxPrice: '', sort: 'newest', inStock: false, page: 1 }; setDraft(n); setF(n); };
  const catName = cats.data?.items.find((c) => c._id === f.category)?.name;
  const activeFilters = [f.category && ['category', catName || 'Category'], f.minPrice && ['minPrice', `From Rs ${f.minPrice}`], f.maxPrice && ['maxPrice', `Up to Rs ${f.maxPrice}`], f.inStock && ['inStock', 'In stock']].filter(Boolean);

  const filters = (
    <form onSubmit={apply} className="space-y-8">
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-[.06em] text-ink-faint">Category</p>
        <div className="space-y-0.5">
          {[{ _id: '', name: 'All categories' }, ...(cats.data?.items || [])].map((c) => (
            <button type="button" key={c._id} onClick={() => apply(null, { category: c._id })}
              className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${draft.category === c._id ? 'bg-surface-2 font-medium text-heading' : 'text-slate hover:bg-surface hover:text-heading'}`}>
              {c.name}{draft.category === c._id && <span className="h-1.5 w-1.5 rounded-full bg-cobalt" />}
            </button>))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-[.06em] text-ink-faint">Price (Rs)</p>
        <div className="flex items-center gap-2"><input className="input" type="number" min="0" placeholder="Min" aria-label="Minimum price" value={draft.minPrice} onChange={(e) => setDraft({ ...draft, minPrice: e.target.value })} /><span className="text-ink-faint">–</span><input className="input" type="number" min="0" placeholder="Max" aria-label="Maximum price" value={draft.maxPrice} onChange={(e) => setDraft({ ...draft, maxPrice: e.target.value })} /></div>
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
            <Link to="/register?role=buyer" className="btn-secondary">Post a request <ArrowRight size={15} /></Link>
          </div>
          <form onSubmit={apply} className="mt-8 flex max-w-2xl items-center gap-2 rounded-lg border border-line bg-surface p-1.5 pl-3.5 transition-colors focus-within:border-cobalt">
            <Search size={17} className="shrink-0 text-ink-faint" />
            <input className="min-w-0 flex-1 bg-transparent py-2 text-sm text-heading placeholder:text-ink-faint focus:outline-none" placeholder="Search by product, brand or description" aria-label="Search products" value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
            <button className="btn-primary py-2">Search</button>
          </form>
          <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto lg:hidden">
            {[{ _id: '', name: 'All' }, ...(cats.data?.items || [])].map((c) => (
              <button key={c._id} onClick={() => apply(null, { category: c._id })} className={`shrink-0 rounded-md border px-3 py-1.5 text-[13px] font-medium transition-colors ${f.category === c._id ? 'border-cobalt bg-cobalt text-white' : 'border-line text-slate hover:text-heading'}`}>{c.name}</button>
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
            <State f={{ ...list, loading: list.loading && !list.data }} empty={list.data && !list.data.items.length && <Empty title="Nothing matches yet" hint="Try different filters, or post a request and let sellers come to you." action={<Link to="/register?role=buyer" className="btn-primary">Post a request</Link>} />}>
              <Stagger replay={list.data?.items.map((p) => p._id).join()} step={45} className={`grid grid-cols-2 gap-x-5 gap-y-7 transition-opacity duration-300 xl:grid-cols-3 ${list.loading ? 'opacity-60' : ''}`}>{list.data?.items.map((p) => <ProductCard key={p._id} p={p} />)}</Stagger>
              <Pager page={f.page} pages={list.data?.pages} onChange={(page) => setF({ ...f, page })} />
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

export function ProductDetail() {
  const { id } = useParams();
  const d = useFetch(`/products/${id}`);
  const p = d.data?.product;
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
            <div className="relative aspect-square overflow-hidden rounded-2xl border border-line bg-surface-2">
              {p.image ? <RevealImg variant="mask" src={img(p.image)} alt={p.name} fetchpriority="high" className="object-contain p-6" /> : <div className="grid h-full place-items-center"><Package size={64} className="text-line-strong" /></div>}
            </div>
            <div className="product-summary">
              <p className="text-sm text-ink-faint">{[p.brand, p.category?.name].filter(Boolean).join(' · ')}</p>
              <h1 className="mt-2 text-[30px] leading-tight sm:text-[36px]">{p.name}</h1>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <p className="tnum text-[30px] font-semibold text-heading">{money(p.price)}</p>
                <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${p.stock === 0 ? 'bg-rose-50 text-rose-700' : low ? 'bg-brass-light text-brass-dark' : 'bg-emerald-50 text-emerald-700'}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${p.stock === 0 ? 'bg-rose-500' : low ? 'bg-brass' : 'bg-emerald-500'}`} />{p.stock === 0 ? 'Out of stock' : low ? `Only ${p.stock} left` : `${p.stock} in stock`}</span>
              </div>
              {p.description && <p className="mt-6 whitespace-pre-line leading-relaxed text-slate">{p.description}</p>}

              <dl className="mt-8 divide-y divide-line border-y border-line text-sm">
                {[['Brand', p.brand || '—'], ['Category', p.category?.name || '—'], ['Availability', p.stock > 0 ? 'Ready to ship' : 'On request']].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-3"><dt className="text-ink-faint">{k}</dt><dd className="truncate font-medium text-heading">{v}</dd></div>))}
              </dl>

              <div className="mt-6 flex items-center gap-4 rounded-xl border border-line bg-surface p-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-surface-2 text-heading"><Store size={19} /></span>
                <div className="min-w-0 flex-1"><p className="text-xs text-ink-faint">Sold by</p>
                  <p className="truncate font-medium text-heading">{p.seller?.businessName || p.seller?.name}</p>
                  {p.seller?.city && <p className="flex items-center gap-1 text-xs text-slate"><MapPin size={11} /> {p.seller.city}</p>}</div>
                <span className="hidden items-center gap-1 text-xs font-medium text-emerald-700 sm:flex"><ShieldCheck size={14} /> Registered seller</span>
              </div>

              <div className="mt-6 rounded-xl border border-line bg-surface p-5">
                <p className="font-medium text-heading">Need a different quantity or a better price?</p>
                <p className="mt-1 text-sm text-slate">Post a request and sellers, including this one, can send you competing offers.</p>
                <Link to="/register?role=buyer" className="btn-primary mt-4">Post a request <ArrowRight size={15} /></Link>
              </div>
              <p className="mt-4 flex items-center gap-2 text-xs text-ink-faint"><Package size={13} /> Payments are arranged directly with the seller (for example cash on delivery or bank transfer).</p>
            </div>
          </div>
          {d.data.related.length > 0 && (
            <section className="mt-20 border-t border-line pt-12">
              <div className="mb-6 flex items-end justify-between"><h2 className="text-2xl">Related products</h2>
                <Link to={`/products?category=${p.category?._id}`} className="hidden items-center gap-1 text-sm font-medium text-cobalt-300 hover:text-heading sm:flex">More in {p.category?.name} <ArrowRight size={14} /></Link></div>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{d.data.related.map((r) => <ProductCard key={r._id} p={{ ...r, category: r.category?.name ? r.category : p.category }} />)}</div>
            </section>)}
        </>)}
      </State>
    </div>
  );
}
