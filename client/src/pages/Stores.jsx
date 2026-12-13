import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MapPin, ShieldCheck, Store as StoreIcon, ImagePlus, Trash2, Plus, Pencil, ExternalLink, Flag, ArrowRight } from 'lucide-react';
import api, { errMsg, img, dateFmt, label } from '../lib/api';
import useFetch from '../lib/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, State, Empty, Badge, Field, Modal, Confirm, Tabs } from '../components/ui';
import { ProductCard, Stars } from './Products';

// ---------------- Public seller storefront ----------------
export function Store() {
  const { id } = useParams();
  const d = useFetch(`/stores/${id}`);
  const [cat, setCat] = useState('');
  const s = d.data?.store;
  const products = d.data?.products || [];
  const cats = [...new Map(products.filter((p) => p.category).map((p) => [p.category._id, p.category.name])).entries()];
  const shown = cat ? products.filter((p) => p.category?._id === cat) : products;
  return (
    <div className="mx-auto max-w-7xl px-5 py-8 lg:px-8">
      <State f={d}>{s && (
        <>
          <div className="relative h-40 overflow-hidden rounded-2xl bg-surface-2 sm:h-56">
            {s.store.banner ? <img src={img(s.store.banner, 1600)} alt="" className="h-full w-full object-cover" /> : <div className="hairline-grid-dark h-full w-full" />}
          </div>
          <div className="-mt-10 flex flex-wrap items-end gap-5 px-2 sm:px-6">
            <span className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl border-4 border-white bg-surface-3 text-2xl font-semibold text-heading shadow">
              {s.store.logo ? <img src={img(s.store.logo, 200, '1:1')} alt={`${s.businessName} logo`} className="h-full w-full object-cover" /> : s.businessName.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1 pb-1">
              <h1 className="text-[28px] leading-tight sm:text-[34px]">{s.businessName}</h1>
              {s.store.tagline && <p dir="auto" className="mt-1 text-slate">{s.store.tagline}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate">
                {d.data.rating.count ? <span className="flex items-center gap-1.5"><Stars value={d.data.rating.avg} /> <span className="tnum">{d.data.rating.avg} · {d.data.rating.count} reviews</span></span> : <span>No reviews yet</span>}
                {s.city && <span className="flex items-center gap-1"><MapPin size={13} /> {s.city}</span>}
                {s.verified && <span className="flex items-center gap-1 text-emerald-700"><ShieldCheck size={14} /> Verified seller</span>}
                <span>Selling since {dateFmt(s.createdAt)}</span>
              </div>
            </div>
          </div>
          {s.businessDescription && <p dir="auto" className="mt-6 max-w-3xl whitespace-pre-line text-slate">{s.businessDescription}</p>}

          <section className="mt-12">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><h2 className="text-2xl">Products <span className="tnum text-base font-normal text-ink-faint">({products.length})</span></h2>
              {cats.length > 1 && <Tabs value={cat} onChange={setCat} items={[['', 'All'], ...cats.map(([k, v]) => [k, v])]} />}</div>
            {shown.length ? <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{shown.map((p) => <ProductCard key={p._id} p={p} />)}</div>
              : <Empty title="No products listed yet" hint="Post a request and this seller can send you an offer." action={<Link to="/buyer/requests/new" className="btn-secondary">Post a request</Link>} />}
          </section>

          {d.data.reviews.length > 0 && (
            <section className="mt-16 border-t border-line pt-10">
              <h2 className="text-2xl">Recent reviews</h2>
              <ul className="mt-6 grid gap-4 md:grid-cols-2">{d.data.reviews.map((rv) => (
                <li key={rv._id} className="rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-center gap-2"><Stars value={rv.rating} /><span className="text-sm font-medium text-heading">{rv.buyer?.name || 'Buyer'}</span><span className="text-xs text-ink-faint">{dateFmt(rv.createdAt)}</span></div>
                  {rv.product && <Link to={`/products/${rv.product._id}`} className="mt-1 block truncate text-xs text-cobalt-700 hover:underline">{rv.product.name}</Link>}
                  {rv.comment && <p dir="auto" className="mt-2 text-sm text-slate">{rv.comment}</p>}
                </li>))}</ul>
            </section>)}
        </>)}
      </State>
    </div>
  );
}

// ---------------- Seller: storefront settings ----------------
export function StorefrontSettings() {
  const { user, setUser } = useAuth(); const toast = useToast();
  const [f, setF] = useState({ tagline: user.store?.tagline || '', businessDescription: user.businessDescription || '', deliveryCities: (user.store?.deliveryCities || []).join(', '), deliveryDays: user.store?.deliveryDays ?? '' });
  const [store, setStore] = useState(user.store || {}); const [busy, setBusy] = useState('');
  const sync = (st) => { setStore(st.store); setUser({ ...user, store: st.store, businessDescription: st.businessDescription }); };
  const save = async (e) => {
    e.preventDefault(); setBusy('text');
    try { const { data } = await api.patch('/stores/me', f); sync(data.store); toast('Storefront saved'); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(''); }
  };
  const upload = async (slot, file, remove) => {
    if (file && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 3 * 1024 * 1024)) return toast('Use a JPG, PNG or WebP image up to 3 MB', 'error');
    setBusy(slot);
    try { const fd = new FormData(); if (file) fd.append('image', file); if (remove) fd.append('remove', 'true'); const { data } = await api.post(`/stores/me/${slot}`, fd); sync(data.store); toast(remove ? 'Image removed' : 'Image updated'); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(''); }
  };
  const ImageSlot = ({ slot, title, hint, className }) => (
    <div>
      <p className="label">{title}</p>
      <div className={`relative overflow-hidden rounded-xl border border-dashed border-line-strong bg-surface-2 ${className}`}>
        {store[slot] ? <img src={img(store[slot], slot === 'logo' ? 300 : 1400, slot === 'logo' ? '1:1' : undefined)} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-ink-faint"><ImagePlus size={22} /></span>}
      </div>
      <p className="mt-1.5 text-xs text-slate">{hint}</p>
      <div className="mt-2 flex gap-2">
        <label className="btn-secondary btn-sm cursor-pointer">{busy === slot ? 'Uploading...' : store[slot] ? 'Change' : 'Upload'}<input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={!!busy} onChange={(e) => { const x = e.target.files[0]; e.target.value = ''; if (x) upload(slot, x); }} /></label>
        {store[slot] && <button type="button" className="btn-ghost btn-sm" disabled={!!busy} onClick={() => upload(slot, null, true)}><Trash2 size={13} /> Remove</button>}
      </div>
    </div>
  );
  return (
    <>
      <PageHeader eyebrow="Account" title="Storefront" subtitle="How your shop looks to buyers." action={<Link to={`/store/${user._id}`} className="btn-secondary" target="_blank" rel="noreferrer"><ExternalLink size={15} /> View my store</Link>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div className="panel space-y-6 p-6">
          <ImageSlot slot="logo" title="Logo" hint="Square image works best." className="h-28 w-28" />
          <ImageSlot slot="banner" title="Cover banner" hint="Wide image, about 1600 × 400." className="h-32 w-full" />
        </div>
        <form onSubmit={save} className="panel space-y-4 p-6">
          <Field label="Tagline" hint="One line under your shop name"><input dir="auto" className="input" maxLength={140} value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} placeholder="e.g. Genuine laptops with 6-month warranty" /></Field>
          <Field label="About your shop"><textarea dir="auto" className="input" rows={6} maxLength={1000} value={f.businessDescription} onChange={(e) => setF({ ...f, businessDescription: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
            <Field label="Delivery zones" hint="Cities you deliver to, separated by commas. Leave empty to deliver across Pakistan."><input className="input" value={f.deliveryCities} onChange={(e) => setF({ ...f, deliveryCities: e.target.value })} placeholder="e.g. Sahiwal, Okara, Lahore" /></Field>
            <Field label="Usual delivery (days)"><input className="input" type="number" min={0} max={60} value={f.deliveryDays} onChange={(e) => setF({ ...f, deliveryDays: e.target.value })} placeholder="e.g. 3" /></Field>
          </div>
          <p className="text-xs text-slate">Your shop name, city and contact details come from your Business profile.</p>
          <div className="flex justify-end"><button className="btn-primary" disabled={busy === 'text'}>{busy === 'text' ? 'Saving...' : 'Save storefront'}</button></div>
        </form>
      </div>
    </>
  );
}

// ---------------- Home page banners ----------------
export function HomeBanners() {
  const d = useFetch('/banners');
  const items = d.data?.items || [];
  const [i, setI] = useState(0);
  useEffect(() => { if (items.length < 2) return undefined; const t = setInterval(() => setI((n) => (n + 1) % items.length), 6000); return () => clearInterval(t); }, [items.length]);
  if (!items.length) return null;
  const b = items[i % items.length];
  const inner = (
    <div className="relative h-44 overflow-hidden rounded-2xl bg-surface-2 sm:h-56">
      <img src={img(b.image, 1600)} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/25 to-transparent" />
      <div className="relative flex h-full max-w-lg flex-col justify-center p-6 text-white sm:p-10">
        <p dir="auto" className="text-2xl font-semibold leading-tight sm:text-3xl">{b.title}</p>
        {b.subtitle && <p dir="auto" className="mt-2 text-sm text-white/85 sm:text-base">{b.subtitle}</p>}
        {b.link && <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold">Explore <ArrowRight size={15} /></span>}
      </div>
    </div>
  );
  return (
    <section className="mx-auto max-w-[1280px] px-5 pt-12 sm:px-8" aria-label="Featured">
      {b.link ? (b.link.startsWith('/') ? <Link to={b.link}>{inner}</Link> : <a href={b.link} target="_blank" rel="noreferrer">{inner}</a>) : inner}
      {items.length > 1 && <div className="mt-3 flex justify-center gap-1.5">{items.map((x, n) => <button key={x._id} type="button" onClick={() => setI(n)} aria-label={`Banner ${n + 1}`} className={`h-1.5 rounded-full transition-all ${n === i % items.length ? 'w-6 bg-heading' : 'w-1.5 bg-line-strong'}`} />)}</div>}
    </section>
  );
}

// ---------------- Admin: banners ----------------
export function AdminBanners() {
  const toast = useToast(); const d = useFetch('/banners/all');
  const [edit, setEdit] = useState(null); const [del, setDel] = useState(null); const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const fd = new FormData();
      ['title', 'subtitle', 'link', 'order'].forEach((k) => fd.append(k, edit[k] ?? ''));
      fd.append('active', String(edit.active));
      if (edit.file) fd.append('image', edit.file); else if (edit.imageUrl?.trim()) fd.append('imageUrl', edit.imageUrl.trim());
      edit._id ? await api.put(`/banners/${edit._id}`, fd) : await api.post('/banners', fd);
      toast('Banner saved'); setEdit(null); d.reload();
    } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); }
  };
  const toggle = async (b) => { try { const fd = new FormData(); fd.append('active', String(!b.active)); await api.put(`/banners/${b._id}`, fd); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } };
  return (
    <>
      <PageHeader eyebrow="Marketplace" title="Home banners" subtitle="Featured banners shown on the home page, in order. Up to 6 active banners are shown." action={<button className="btn-primary" onClick={() => setEdit({ title: '', subtitle: '', link: '', order: 0, active: true })}><Plus size={15} /> New banner</button>} />
      <State f={d} empty={d.data && !d.data.items.length && <Empty title="No banners yet" hint="Add one to feature a category, a sale or a message on the home page." />}>
        <div className="grid gap-4 md:grid-cols-2">{d.data?.items.map((b) => (
          <article key={b._id} className="panel overflow-hidden">
            <div className="relative h-36 bg-surface-2"><img src={img(b.image, 900)} alt="" className="h-full w-full object-cover" /><span className="absolute left-3 top-3"><Badge status={b.active ? 'active' : 'archived'}>{b.active ? 'Showing' : 'Hidden'}</Badge></span></div>
            <div className="p-4">
              <p className="font-semibold text-heading">{b.title}</p>{b.subtitle && <p className="text-sm text-slate">{b.subtitle}</p>}
              <p className="mt-1 text-xs text-ink-faint">Order {b.order}{b.link ? ` · links to ${b.link}` : ' · no link'}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-secondary btn-sm" onClick={() => setEdit({ ...b })}><Pencil size={13} /> Edit</button>
                <button className="btn-ghost btn-sm" onClick={() => toggle(b)}>{b.active ? 'Hide' : 'Show'}</button>
                <button className="btn-danger btn-sm" onClick={() => setDel(b)}><Trash2 size={13} /> Delete</button>
              </div>
            </div>
          </article>))}</div>
      </State>
      {edit && (
        <Modal title={edit._id ? 'Edit banner' : 'New banner'} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="space-y-4">
            <Field label="Title"><input dir="auto" className="input" required maxLength={80} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
            <Field label="Subtitle (optional)"><input dir="auto" className="input" maxLength={160} value={edit.subtitle || ''} onChange={(e) => setEdit({ ...edit, subtitle: e.target.value })} /></Field>
            <Field label="Link (optional)" hint="A page here such as /products?category=… or an https:// address"><input className="input" value={edit.link || ''} onChange={(e) => setEdit({ ...edit, link: e.target.value })} /></Field>
            <Field label={edit._id ? 'Replace image (optional)' : 'Image'} hint="Wide image, about 1600 × 500"><input type="file" className="input" accept="image/jpeg,image/png,image/webp" onChange={(e) => setEdit({ ...edit, file: e.target.files[0] || null })} /></Field>
            <Field label="Or image URL"><input className="input" type="url" placeholder="https://res.cloudinary.com/..." value={edit.imageUrl || ''} onChange={(e) => setEdit({ ...edit, imageUrl: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Order" hint="Lower shows first"><input className="input" type="number" value={edit.order} onChange={(e) => setEdit({ ...edit, order: e.target.value })} /></Field>
              <label className="mt-7 flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Show on home page</label>
            </div>
            <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? 'Saving...' : 'Save banner'}</button></div>
          </form>
        </Modal>)}
      {del && <Confirm danger title="Delete banner" message={`"${del.title}" will be removed from the home page and its image deleted.`} confirmLabel="Delete" busy={busy} onClose={() => setDel(null)}
        onConfirm={async () => { setBusy(true); try { await api.delete(`/banners/${del._id}`); toast('Banner deleted'); setDel(null); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); } }} />}
    </>
  );
}

// ---------------- Admin: reported community requests ----------------
export function AdminRequestModeration() {
  const toast = useToast(); const [tab, setTab] = useState('open');
  const d = useFetch('/admin/moderation/requests', { status: tab });
  const [act, setAct] = useState(null); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { await api.post(`/admin/moderation/requests/${act.item.request._id}`, { action: act.action, note }); toast(act.action === 'dismiss' ? 'Reports dismissed' : 'Request removed'); setAct(null); setNote(''); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); }
  };
  const TITLES = { dismiss: 'Dismiss reports', remove: 'Remove request', remove_suspend: 'Remove request and suspend buyer' };
  return (
    <>
      <PageHeader eyebrow="Trust & safety" title="Reported requests" subtitle="Community requests that users reported. A report is not a confirmed violation until you act on it." />
      <div className="mb-5"><Tabs value={tab} onChange={setTab} items={[['open', 'Needs review'], ['closed', 'Reviewed']]} /></div>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title={tab === 'open' ? 'Nothing to review' : 'No reviewed reports'} hint="Reported requests appear here." />}>
        <div className="space-y-4">{d.data?.items.map((it) => {
          const rq = it.request;
          return (
            <article key={rq._id} className="panel p-5">
              <div className="flex flex-wrap items-start gap-4">
                {rq.image && <img src={img(rq.image, 200, '1:1')} alt="" className="h-20 w-20 rounded-lg object-cover" />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><Badge status={rq.status} /><span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700"><Flag size={11} /> {it.reports.length} {it.reports.length === 1 ? 'report' : 'reports'}</span><span className="text-xs text-ink-faint">Posted {dateFmt(rq.createdAt)}</span></div>
                  <Link to={`/admin/requests/${rq._id}`} className="mt-1.5 block text-lg font-semibold text-heading hover:text-cobalt-700">{rq.title}</Link>
                  <p dir="auto" className="mt-1 line-clamp-3 text-sm text-slate">{rq.description}</p>
                  <p className="mt-2 text-xs text-ink-faint">By {rq.buyer?.name} ({rq.buyer?.email}){rq.buyer?.status === 'suspended' ? ' · account suspended' : ''}{rq.category ? ` · ${rq.category.name}` : ''}</p>
                </div>
              </div>
              <ul className="mt-4 space-y-2 border-t border-line pt-4">{it.reports.map((r) => (
                <li key={r._id} className="rounded-lg bg-surface-2 p-3 text-sm"><p><span className="font-medium text-heading">{r.reason}</span> <span className="text-xs text-ink-faint">· {r.source === 'system' ? 'System flag' : `${r.reporter?.name || 'User'} (${r.reporter?.role || '—'})`} · {dateFmt(r.createdAt)}</span>{r.status !== 'open' && <> · <Badge status={r.status}>{label(r.status)}</Badge></>}</p>
                  {r.details && <p dir="auto" className="mt-1 text-slate">{r.details}</p>}{r.note && <p className="mt-1 text-xs text-slate">Admin note: {r.note}</p>}</li>))}</ul>
              {tab === 'open' && (
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button className="btn-secondary btn-sm" onClick={() => setAct({ item: it, action: 'dismiss' })}>Dismiss</button>
                  <button className="btn-danger btn-sm" onClick={() => setAct({ item: it, action: 'remove' })}>Remove request</button>
                  <button className="btn-danger btn-sm" onClick={() => setAct({ item: it, action: 'remove_suspend' })}>Remove and suspend buyer</button>
                </div>)}
            </article>);
        })}</div>
      </State>
      {act && (
        <Modal title={TITLES[act.action]} onClose={() => setAct(null)}>
          <p className="text-sm text-slate">{act.action === 'dismiss' ? 'The request stays up and the reports are closed.' : `The request is closed and pending offers are declined. The buyer is told the reason.${act.action === 'remove_suspend' ? ' The buyer’s account is also suspended.' : ''}`}</p>
          <div className="mt-4"><Field label={act.action === 'dismiss' ? 'Note (optional)' : 'Reason shown to the buyer'}><textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
          <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setAct(null)}>Cancel</button>
            <button className={act.action === 'dismiss' ? 'btn-primary' : 'btn-danger'} disabled={busy || (act.action !== 'dismiss' && !note.trim())} onClick={run}>{busy ? 'Working...' : TITLES[act.action]}</button></div>
        </Modal>)}
    </>
  );
}
