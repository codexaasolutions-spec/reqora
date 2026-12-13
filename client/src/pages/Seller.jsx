import { useState, useEffect } from 'react';
import PriceHint from '../components/PriceHint.jsx';
import { Link } from 'react-router-dom';
import { Plus, Search, LayoutGrid, Rows3, Pencil, Trash2, ImagePlus, ArrowUpRight, X } from 'lucide-react';
import api, { errMsg, money, dateFmt, img } from '../lib/api';
import useFetch from '../lib/useFetch';
import { useToast } from '../context/ToastContext';
import { PageHeader, State, Empty, Badge, Table, Modal, Confirm, Field, Tabs } from '../components/ui';
import { Glyph } from '../components/Brand';

function ProductForm({ product, cats, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ name: product?.name || '', description: product?.description || '', category: product?.category?._id || '', brand: product?.brand || '', price: product?.price ?? '', stock: product?.stock ?? '', lowStockThreshold: product?.lowStockThreshold ?? 5, sku: product?.sku || '', condition: product?.condition || 'new' });
  const [file, setFile] = useState(null); const [url, setUrl] = useState(''); const [busy, setBusy] = useState(false); const [preview, setPreview] = useState(product?.image ? img(product.image) : '');
  useEffect(() => { if (!file) return undefined; const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u); }, [file]);
  // Gallery: photos already saved that the seller keeps, plus new files to upload (5 in all).
  const [keep, setKeep] = useState(product?.gallery || []); const [extra, setExtra] = useState([]);
  const [extraUrls, setExtraUrls] = useState([]);
  useEffect(() => { const u = extra.map((x) => URL.createObjectURL(x)); setExtraUrls(u); return () => u.forEach(URL.revokeObjectURL); }, [extra]);
  const room = 5 - keep.length - extra.length;
  const addExtra = (e) => { const picked = [...e.target.files].slice(0, Math.max(0, room)); if (e.target.files.length > picked.length) toast('A product can have up to 5 extra photos', 'error'); setExtra([...extra, ...picked]); e.target.value = ''; };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  // Option groups are edited as "Colour" + "Black, Blue, Red"; specs as label/value rows.
  const [variants, setVariants] = useState((product?.variants || []).map((v) => ({ name: v.name, options: v.options.join(', ') })));
  const [specs, setSpecs] = useState(product?.specs?.length ? product.specs.map((x) => ({ ...x })) : []);
  const [returnPolicy, setReturnPolicy] = useState(product?.returnPolicy || '');
  const editRow = (list, setList, i, k) => (e) => setList(list.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const fd = new FormData(); Object.entries(f).forEach(([k, v]) => v !== '' && fd.append(k, v)); if (file) fd.append('image', file); else if (url.trim()) fd.append('imageUrl', url.trim());
      fd.append('variants', JSON.stringify(variants.map((v) => ({ name: v.name.trim(), options: v.options.split(',').map((o) => o.trim()).filter(Boolean) })).filter((v) => v.name && v.options.length)));
      fd.append('specs', JSON.stringify(specs.filter((x) => x.label.trim() && x.value.trim())));
      fd.append('returnPolicy', returnPolicy.trim());
      extra.forEach((x) => fd.append('gallery', x)); if (product) fd.append('keepGallery', JSON.stringify(keep));
      product ? await api.put(`/products/${product._id}`, fd) : await api.post('/products', fd);
      toast(product ? 'Product updated' : 'Product added'); onDone();
    } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="grid gap-6 sm:grid-cols-[180px_1fr]">
      <label className="group relative block aspect-square cursor-pointer overflow-hidden rounded-2xl border border-dashed border-line-strong bg-pearl transition hover:border-cobalt">
        {preview ? <img src={preview} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-slate"><ImagePlus size={22} className="text-cobalt" />Upload image</span>}
        {preview && <span className="absolute inset-x-2 bottom-2 rounded-lg bg-ivory/95 text-heading py-1 text-center text-[11px] font-semibold opacity-0 transition group-hover:opacity-100">Change image</span>}
        <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { setFile(e.target.files[0] || null); setUrl(''); }} />
      </label>
      <div className="sm:col-start-1 sm:row-start-2">
        <p className="mb-2 text-xs font-semibold text-heading">More photos <span className="font-normal text-slate">({keep.length + extra.length}/5)</span></p>
        <div className="grid grid-cols-3 gap-2">
          {keep.map((u) => <span key={u} className="relative aspect-square overflow-hidden rounded-xl bg-pearl ring-1 ring-line"><img src={img(u, 160, '1:1')} alt="" className="h-full w-full object-cover" /><button type="button" aria-label="Remove photo" onClick={() => setKeep(keep.filter((k) => k !== u))} className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-ivory/95 text-heading shadow"><X size={12} /></button></span>)}
          {extraUrls.map((u, i) => <span key={u} className="relative aspect-square overflow-hidden rounded-xl bg-pearl ring-1 ring-line"><img src={u} alt="" className="h-full w-full object-cover" /><button type="button" aria-label="Remove photo" onClick={() => setExtra(extra.filter((_, j) => j !== i))} className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-ivory/95 text-heading shadow"><X size={12} /></button></span>)}
          {room > 0 && <label className="grid aspect-square cursor-pointer place-items-center rounded-xl border border-dashed border-line-strong bg-pearl text-cobalt transition hover:border-cobalt"><Plus size={16} /><input className="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={addExtra} /></label>}
        </div>
      </div>
      <div className="space-y-4">
        <Field label="Product name"><input className="input" required value={f.name} onChange={set('name')} /></Field>
        <Field label="Or image URL" hint="Paste an https:// image link (e.g. Cloudinary)"><input className="input" type="url" placeholder="https://res.cloudinary.com/..." value={url} onChange={(e) => { setUrl(e.target.value); setFile(null); setPreview(e.target.value.trim() || (product?.image ? img(product.image) : '')); }} /></Field>
        <Field label="Description"><textarea className="input" rows={3} value={f.description} onChange={set('description')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category"><select className="input" required value={f.category} onChange={set('category')}><option value="">Select</option>{cats?.map((c) => <option key={c._id} value={c._id}>{c.path || c.name}</option>)}</select></Field>
          <Field label="Brand"><input className="input" value={f.brand} onChange={set('brand')} /></Field>
          <Field label="Price (Rs)"><input className="input" type="number" min="0" step="any" required value={f.price} onChange={set('price')} /></Field>
          <PriceHint name={f.name} category={f.category} condition={f.condition} onUse={(v) => setF((x) => ({ ...x, price: v }))} />
          <Field label="Stock"><input className="input" type="number" min="0" step="1" required value={f.stock} onChange={set('stock')} /></Field>
          <Field label="Low stock alert at" hint="Flags the product in your studio"><input className="input" type="number" min="0" value={f.lowStockThreshold} onChange={set('lowStockThreshold')} /></Field>
          <Field label="SKU (optional)"><input className="input" value={f.sku} onChange={set('sku')} placeholder="e.g. HP-840-G5-16" /></Field>
          <Field label="Condition"><select className="input" value={f.condition} onChange={set('condition')}><option value="new">New</option><option value="used">Used</option><option value="refurbished">Refurbished</option></select></Field>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold text-heading">Options <span className="font-normal text-slate">(e.g. Colour, Size)</span></p>{variants.length < 3 && <button type="button" className="btn-ghost btn-sm" onClick={() => setVariants([...variants, { name: '', options: '' }])}><Plus size={13} /> Add option</button>}</div>
          {variants.length === 0 && <p className="text-xs text-slate">No options. Buyers order the product as listed.</p>}
          <div className="space-y-2">{variants.map((v, i) => (
            <div key={i} className="grid grid-cols-[110px_1fr_auto] gap-2">
              <input className="input" placeholder="Colour" aria-label="Option name" value={v.name} onChange={editRow(variants, setVariants, i, 'name')} />
              <input className="input" placeholder="Black, Blue, Red" aria-label="Choices, separated by commas" value={v.options} onChange={editRow(variants, setVariants, i, 'options')} />
              <button type="button" className="grid h-11 w-11 place-items-center rounded-lg border border-line text-slate hover:text-rose-700" aria-label="Remove option" onClick={() => setVariants(variants.filter((_, j) => j !== i))}><X size={15} /></button>
            </div>))}</div>
          {variants.length > 0 && <p className="mt-1.5 text-xs text-slate">Separate choices with commas. All choices share the same price and stock.</p>}
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold text-heading">Specifications</p><button type="button" className="btn-ghost btn-sm" onClick={() => setSpecs([...specs, { label: '', value: '' }])}><Plus size={13} /> Add row</button></div>
          {specs.length === 0 && <p className="text-xs text-slate">Add details like RAM, screen size, material or warranty.</p>}
          <div className="space-y-2">{specs.map((x, i) => (
            <div key={i} className="grid grid-cols-[140px_1fr_auto] gap-2">
              <input className="input" placeholder="RAM" aria-label="Specification name" value={x.label} onChange={editRow(specs, setSpecs, i, 'label')} />
              <input className="input" placeholder="16 GB DDR4" aria-label="Specification value" value={x.value} onChange={editRow(specs, setSpecs, i, 'value')} />
              <button type="button" className="grid h-11 w-11 place-items-center rounded-lg border border-line text-slate hover:text-rose-700" aria-label="Remove row" onClick={() => setSpecs(specs.filter((_, j) => j !== i))}><X size={15} /></button>
            </div>))}</div>
        </div>
        <Field label="Return policy (optional)" hint="Shown on the product page, e.g. 7-day return if the item is unused and in its box"><textarea className="input" rows={2} maxLength={600} value={returnPolicy} onChange={(e) => setReturnPolicy(e.target.value)} /></Field>
        {product?.approval === 'rejected' && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Rejected: {product.rejectionReason}. Saving your changes sends it for review again.</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-4"><button className="btn-primary" disabled={busy}>{busy ? 'Saving...' : product ? 'Save changes' : 'Add product'}</button></div>
      </div>
    </form>
  );
}

const StockBar = ({ p }) => {
  const low = p.stock <= p.lowStockThreshold; const pct = Math.min(100, (p.stock / Math.max(p.lowStockThreshold * 4, 1)) * 100);
  return (
    <div className="w-28"><div className="flex items-center justify-between text-xs"><span className={`font-semibold ${p.stock === 0 ? 'text-rose-700' : low ? 'text-brass-dark' : 'text-heading'}`}>{p.stock}</span>{low && <span className="font-semibold text-brass-dark">{p.stock === 0 ? 'Out' : 'Low'}</span>}</div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ivory-200"><div className={`h-full rounded-full ${p.stock === 0 ? 'bg-rose-500' : low ? 'bg-brass' : 'bg-emerald-500'}`} style={{ width: `${Math.max(pct, p.stock ? 6 : 0)}%` }} /></div></div>
  );
};

export function SellerProducts() {
  const toast = useToast();
  const d = useFetch('/products/mine'); const cats = useFetch('/categories');
  const [modal, setModal] = useState(null); const [busy, setBusy] = useState(false);
  const [view, setView] = useState('table'); const [tab, setTab] = useState('all'); const [q, setQ] = useState('');
  const close = () => { setModal(null); d.reload(); };
  const del = async () => { setBusy(true); try { const { data } = await api.delete(`/products/${modal.p._id}`); toast(data.message); close(); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); } };
  const items = d.data?.items || [];
  const low = items.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold); const out = items.filter((p) => p.stock === 0);
  const review = items.filter((p) => p.approval === 'pending' || p.approval === 'rejected');
  const shown = (tab === 'low' ? low : tab === 'out' ? out : tab === 'review' ? review : items).filter((p) => !q || `${p.name} ${p.brand || ''}`.toLowerCase().includes(q.toLowerCase()));
  const value = items.reduce((a, p) => a + p.price * p.stock, 0);
  return (
    <>
      <PageHeader eyebrow="Catalogue" title="Products & inventory" subtitle="Listings buyers can discover, and stock your offers can reserve." action={<button className="btn-primary" onClick={() => setModal({ type: 'form' })}><Plus size={16} /> Add product</button>} />
      {d.data && items.length > 0 && (
        <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
          {[['Listings', items.length], ['Units in stock', items.reduce((a, p) => a + p.stock, 0).toLocaleString()], ['Inventory value', money(value)], ['Need restock', low.length + out.length]].map(([k, v], i) => (
            <div key={k} className="bg-surface p-5"><p className="tnum text-[10px] uppercase tracking-[.06em] text-ink-faint">{k}</p><p className={`mt-2 font-serif text-[28px] leading-none ${i === 3 && v ? 'text-brass-dark' : 'text-heading'}`}>{v}</p></div>))}
        </div>)}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onChange={setTab} items={[['all', 'All', items.length], ['low', 'Low stock', low.length], ['out', 'Out of stock', out.length], ['review', 'Awaiting approval', review.length]]} />
        <div className="flex items-center gap-2">
          <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" /><input className="input w-56 py-2 pl-9" placeholder="Search catalogue" aria-label="Search catalogue" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="flex rounded-lg border border-line bg-ivory-100 p-1">{[['table', Rows3], ['grid', LayoutGrid]].map(([v, I]) => <button key={v} onClick={() => setView(v)} className={`grid h-8 w-8 place-items-center rounded-md ${view === v ? 'bg-surface text-heading ' : 'text-slate'}`} aria-label={`${v} view`} aria-pressed={view === v}><I size={15} /></button>)}</div>
        </div>
      </div>
      <State f={d} empty={d.data && !items.length && <Empty title="Your studio is empty" hint="Add products so buyers can find them and so offers can reserve stock." action={<button className="btn-primary" onClick={() => setModal({ type: 'form' })}>Add your first product</button>} />}>
        {!shown.length ? <Empty title="Nothing matches" hint="Try another filter or search term." /> : view === 'table' ? (
          <Table head={['Product', 'Category', 'Price', 'Stock', 'Status', '']}>
            {shown.map((p) => (
              <tr key={p._id}>
                <td className="td"><div className="flex items-center gap-3">
                  <span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-ivory-200 ring-1 ring-white/5">{p.image ? <img src={img(p.image)} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-ink-faint"><Glyph name="deliver" size={18} /></span>}</span>
                  <div className="min-w-0"><p className="max-w-[260px] truncate font-semibold text-heading">{p.name}</p><p className="text-xs text-ink-faint">{[p.brand, p.sku && `SKU ${p.sku}`].filter(Boolean).join(' · ')}</p></div></div></td>
                <td className="td text-slate">{p.category?.name}</td><td className="td font-serif text-lg text-heading">{money(p.price)}</td>
                <td className="td"><StockBar p={p} /></td><td className="td"><div className="flex flex-col items-start gap-1"><Badge status={p.status} />{p.approval === 'pending' && <Badge tone="amber">Awaiting approval</Badge>}{p.approval === 'rejected' && <span title={p.rejectionReason}><Badge tone="red">Rejected</Badge></span>}</div></td>
                <td className="td"><div className="flex justify-end gap-1.5"><button className="btn-secondary btn-sm" onClick={() => setModal({ type: 'form', p })}><Pencil size={13} /> Edit</button><button className="btn-danger btn-sm" onClick={() => setModal({ type: 'del', p })} aria-label={`Delete ${p.name}`}><Trash2 size={13} /></button></div></td></tr>))}
          </Table>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {shown.map((p) => (
              <div key={p._id} className="group overflow-hidden rounded-xl border border-line bg-surface  transition ">
                <div className="relative aspect-[4/3] overflow-hidden bg-ivory-200">{p.image ? <img src={img(p.image)} alt="" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" /> : <span className="grid h-full place-items-center text-ink-faint"><Glyph name="deliver" size={30} /></span>}
                  <span className="absolute left-3 top-3"><Badge status={p.status} /></span></div>
                <div className="p-4"><p className="truncate font-semibold text-heading">{p.name}</p><p className="mt-1 font-serif text-xl text-heading">{money(p.price)}</p>
                  <div className="mt-3 flex items-end justify-between gap-2"><StockBar p={p} /><div className="flex gap-1"><button className="btn-secondary btn-sm" onClick={() => setModal({ type: 'form', p })} aria-label="Edit"><Pencil size={13} /></button><button className="btn-danger btn-sm" onClick={() => setModal({ type: 'del', p })} aria-label="Delete"><Trash2 size={13} /></button></div></div></div>
              </div>))}
          </div>
        )}
      </State>
      {modal?.type === 'form' && <Modal wide title={modal.p ? 'Edit product' : 'Add product'} onClose={() => setModal(null)}><ProductForm product={modal.p} cats={cats.data?.items} onDone={close} /></Modal>}
      {modal?.type === 'del' && <Confirm danger title="Delete product" message={`Delete "${modal.p.name}"? If it is referenced by offers it will be archived instead.`} confirmLabel="Delete" busy={busy} onClose={() => setModal(null)} onConfirm={del} />}
    </>
  );
}

export function SellerOffers() {
  const d = useFetch('/offers/mine'); const [tab, setTab] = useState('');
  const items = d.data?.items || []; const count = (s) => items.filter((o) => o.status === s).length;
  const shown = items.filter((o) => !tab || o.status === tab);
  return (
    <>
      <PageHeader eyebrow="Demand" title="My offers" subtitle="Every offer you have sent. Open a request to edit or withdraw a pending offer." action={<Link to="/seller/requests" className="btn-primary">Find buyer requests</Link>} />
      <div className="mb-5"><Tabs value={tab} onChange={setTab} items={[['', 'All', items.length], ['pending', 'Pending', count('pending')], ['accepted', 'Accepted', count('accepted')], ['rejected', 'Declined', count('rejected')], ['withdrawn', 'Withdrawn', count('withdrawn')]]} /></div>
      <State f={d} empty={d.data && !shown.length && <Empty title={tab ? 'No offers with this status' : 'No offers yet'} hint="Browse buyer requests and submit your first offer." action={<Link to="/seller/requests" className="btn-primary">Browse requests</Link>} />}>
        <Table head={['Request', 'Unit price', 'Qty', 'Total', 'Delivery', 'Status', 'Submitted']}>
          {shown.map((o) => (
            <tr key={o._id}><td className="td max-w-[260px]"><Link className="block truncate font-semibold text-heading hover:text-cobalt-700" to={`/seller/requests/${o.request?._id}`}>{o.request?.title}</Link></td>
              <td className="td">{money(o.price)}</td><td className="td">{o.quantity}</td><td className="td font-serif text-lg text-heading">{money(o.price * o.quantity)}</td><td className="td">{o.deliveryDays} days</td><td className="td"><Badge status={o.status} /></td><td className="td tnum text-xs text-slate">{dateFmt(o.createdAt)}</td></tr>))}
        </Table>
      </State>
    </>
  );
}

export function Escalations() {
  const d = useFetch('/requests/escalated/mine');
  return (
    <>
      <PageHeader eyebrow="Demand" title="Supplier sourcing" subtitle="Requests you escalated to suppliers. Open one to choose a supplier offer, then quote the buyer." />
      <State f={d} empty={d.data && !d.data.items.length && <Empty title="Nothing escalated" hint="Open a buyer request you cannot supply and choose Escalate to suppliers." action={<Link to="/seller/requests" className="btn-primary">Browse requests</Link>} />}>
        <div className="grid gap-4 md:grid-cols-2">
          {d.data?.items.map((r) => (
            <Link key={r._id} to={`/seller/escalations/${r._id}`} className="group relative overflow-hidden rounded-xl border border-line bg-surface p-6  transition  ">
              <div className="flex items-start justify-between gap-3"><Badge status={r.status} /><span className="grid h-9 w-9 place-items-center rounded-full bg-ivory-100 text-slate transition group-hover:bg-cobalt group-hover:text-white"><ArrowUpRight size={15} /></span></div>
              <p className="mt-4 text-lg font-semibold text-heading">{r.title}</p>
              {r.escalation?.note && <p className="mt-2 line-clamp-2 border-l-2 border-brass pl-3 text-sm text-slate">{r.escalation.note}</p>}
              <p className="mt-4 flex items-center gap-2 tnum text-[11px] text-ink-faint"><Glyph name="route" size={14} className="text-brass" /> Escalated {dateFmt(r.escalation?.at)}</p>
            </Link>))}
        </div>
      </State>
    </>
  );
}
