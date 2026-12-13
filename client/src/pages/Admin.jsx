import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Plus, Pencil, Trash2, Power, ShieldCheck, Ban, RotateCcw, ImagePlus, Check, X } from 'lucide-react';
import api, { errMsg, money, dateFmt, img } from '../lib/api';
import useFetch from '../lib/useFetch';
import { useToast } from '../context/ToastContext';
import { PageHeader, State, Empty, Badge, Table, Pager, Field, Modal, Confirm, Tabs, Section } from '../components/ui';
import { Glyph } from '../components/Brand';

const SearchBox = ({ value, onChange, placeholder = 'Search' }) => (
  <div className="relative min-w-[220px] flex-1 sm:max-w-xs"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
    <input className="input py-2 pl-9" placeholder={placeholder} aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} /></div>
);
const Toolbar = ({ children }) => <div className="mb-5 flex flex-wrap items-center gap-3">{children}</div>;
const Avatar = ({ name, role }) => {
  const c = { buyer: 'bg-cobalt', seller: 'bg-teal', supplier: 'bg-emerald-600', admin: 'bg-midnight' }[role] || 'bg-slate';
  return <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[11px] font-semibold text-white ${c}`}>{name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</span>;
};

const ROLE_COPY = { '': ['All users', 'Buyers, sellers and suppliers. Suspended users cannot log in.'], buyer: ['Buyers', 'People posting requests and placing orders.'], seller: ['Sellers', 'Businesses listing products and answering demand.'], supplier: ['Suppliers', 'Sourcing partners who fulfil escalated requests.'] };

export function AdminUsers() {
  const toast = useToast(); const [sp, setSp] = useSearchParams();
  const role = sp.get('role') || ''; const status = sp.get('status') || '';
  const [q, setQ] = useState(''); const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [role, status]);
  const d = useFetch('/admin/users', { q: q || undefined, role: role || undefined, status: status || undefined, page });
  const setParam = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n); };
  const set = async (u, s) => { try { await api.patch(`/admin/users/${u._id}/status`, { status: s }); toast(`${u.name} is now ${s}`); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } };
  const [title, sub] = ROLE_COPY[role] || ROLE_COPY[''];
  return (
    <>
      <PageHeader eyebrow="People" title={title} subtitle={sub} />
      <Toolbar>
        <Tabs value={status} onChange={(v) => setParam('status', v)} items={[['', 'Any status'], ['active', 'Active'], ['pending', 'Pending'], ['suspended', 'Suspended']]} />
        <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search name, email, business" />
        {!role && <select className="input w-auto py-2" aria-label="Role" value={role} onChange={(e) => setParam('role', e.target.value)}><option value="">All roles</option>{['buyer', 'seller', 'supplier', 'admin'].map((r) => <option key={r} value={r}>{r}</option>)}</select>}
      </Toolbar>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title="No users found" hint="Try a different search or filter." />}>
        <Table head={['User', 'Role', 'Business', 'Status', 'Joined', '']}>
          {d.data?.items.map((u) => (
            <tr key={u._id}>
              <td className="td"><div className="flex items-center gap-3"><Avatar name={u.name} role={u.role} /><div className="min-w-0"><p className="truncate font-semibold text-heading">{u.name}</p><p className="truncate text-xs text-ink-faint">{u.email}</p></div></div></td>
              <td className="td"><span className="rounded-md bg-ivory-200 px-2 py-1 tnum text-[10.5px] uppercase tracking-[.1em] text-slate">{u.role}</span></td>
              <td className="td text-slate">{u.businessName || '—'}</td><td className="td"><Badge status={u.status} /></td><td className="td tnum text-xs text-slate">{dateFmt(u.createdAt)}</td>
              <td className="td">{u.role !== 'admin' && <div className="flex justify-end gap-1.5">
                {u.status === 'pending' && <button className="btn-primary btn-sm" onClick={() => set(u, 'active')}><ShieldCheck size={13} /> Verify</button>}
                {u.status !== 'suspended' ? <button className="btn-danger btn-sm" onClick={() => set(u, 'suspended')}><Ban size={13} /> Suspend</button> : <button className="btn-secondary btn-sm" onClick={() => set(u, 'active')}><RotateCcw size={13} /> Reactivate</button>}</div>}</td></tr>))}
        </Table>
        <Pager page={page} pages={d.data?.pages} onChange={setPage} />
      </State>
    </>
  );
}

export function AdminProducts() {
  const toast = useToast();
  const [sp] = useSearchParams();
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [approval, setApproval] = useState(sp.get('approval') || ''); const [page, setPage] = useState(1);
  const d = useFetch('/admin/products', { q: q || undefined, status: status || undefined, approval: approval || undefined, page });
  const [rej, setRej] = useState(null);
  useEffect(() => { setApproval(sp.get('approval') || ''); setPage(1); }, [sp]);
  const decide = async (p, ok, reason) => { try { await api.patch(`/admin/products/${p._id}/approval`, { approval: ok ? 'approved' : 'rejected', reason }); toast(ok ? 'Product approved' : 'Product rejected'); setRej(null); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } };
  const set = async (p, s) => { try { await api.patch(`/admin/products/${p._id}/status`, { status: s }); toast(`Product ${s}`); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } };
  const [pic, setPic] = useState(null);
  const savePic = async () => { try { await api.patch(`/admin/products/${pic.p._id}/image`, { imageUrl: pic.url.trim() }); toast('Image updated'); setPic(null); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } };
  return (
    <>
      <PageHeader eyebrow="Marketplace" title="Product management" subtitle="Approve new listings, and suspend any that break marketplace rules." />
      <div className="mb-3"><Tabs value={approval} onChange={(v) => { setApproval(v); setPage(1); }} items={[['', 'All listings'], ['pending', 'Awaiting approval'], ['approved', 'Approved'], ['rejected', 'Rejected']]} /></div>
      <Toolbar><Tabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} items={[['', 'All'], ['active', 'Active'], ['suspended', 'Suspended'], ['archived', 'Archived']]} /><SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search products" /></Toolbar>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title="No products found" />}>
        <Table head={['Product', 'Seller', 'Category', 'Price', 'Stock', 'Status', '']}>
          {d.data?.items.map((p) => (
            <tr key={p._id}>
              <td className="td"><div className="flex items-center gap-3"><span className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-ivory-200 ring-1 ring-white/5">{p.image ? <img src={img(p.image)} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-ink-faint"><Glyph name="deliver" size={16} /></span>}</span>
                <Link to={`/products/${p._id}`} className="max-w-[240px] truncate font-semibold text-heading hover:text-cobalt-700">{p.name}</Link></div></td>
              <td className="td text-slate">{p.seller?.businessName || p.seller?.name}</td><td className="td text-slate">{p.category?.name}</td><td className="td font-serif text-lg text-heading">{money(p.price)}</td><td className="td">{p.stock}</td><td className="td"><div className="flex flex-col items-start gap-1"><Badge status={p.status} />{p.approval === 'pending' && <Badge tone="amber">Awaiting approval</Badge>}{p.approval === 'rejected' && <span title={p.rejectionReason}><Badge tone="red">Rejected</Badge></span>}</div></td>
              <td className="td"><div className="flex justify-end gap-2">{p.approval === 'pending' && <><button className="btn-primary btn-sm" onClick={() => decide(p, true)}><Check size={13} /> Approve</button><button className="btn-danger btn-sm" onClick={() => setRej({ p, reason: '' })}><X size={13} /> Reject</button></>}<button className="btn-secondary btn-sm" onClick={() => setPic({ p, url: p.image?.startsWith('http') ? p.image : '' })}><ImagePlus size={13} /> Image URL</button>{p.status === 'active' && <button className="btn-danger btn-sm" onClick={() => set(p, 'suspended')}><Ban size={13} /> Suspend</button>}{p.status === 'suspended' && <button className="btn-secondary btn-sm" onClick={() => set(p, 'active')}><RotateCcw size={13} /> Reinstate</button>}</div></td></tr>))}
        </Table>
        <Pager page={page} pages={d.data?.pages} onChange={setPage} />
      </State>
      {rej && <Modal title={`Reject "${rej.p.name}"`} onClose={() => setRej(null)}>
        <Field label="Reason (the seller sees this)"><textarea className="input" rows={3} value={rej.reason} onChange={(e) => setRej({ ...rej, reason: e.target.value })} placeholder="e.g. Photos do not show the actual product" /></Field>
        <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setRej(null)}>Cancel</button><button className="btn bg-rose-600 text-white hover:bg-rose-700" disabled={!rej.reason.trim()} onClick={() => decide(rej.p, false, rej.reason)}>Reject listing</button></div>
      </Modal>}
      {pic && <Modal title={`Image for ${pic.p.name}`} onClose={() => setPic(null)}>
        <Field label="Image URL" hint="https:// link, e.g. from Cloudinary"><input className="input" type="url" autoFocus placeholder="https://res.cloudinary.com/..." value={pic.url} onChange={(e) => setPic({ ...pic, url: e.target.value })} /></Field>
        {pic.url.trim().startsWith('https://') && <img src={img(pic.url.trim(), 600)} alt="" className="mt-4 aspect-square w-40 rounded-xl object-cover ring-1 ring-line" />}
        <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setPic(null)}>Cancel</button><button className="btn-primary" disabled={!pic.url.trim()} onClick={savePic}>Save</button></div>
      </Modal>}
    </>
  );
}

export function AdminCategories() {
  const toast = useToast();
  const d = useFetch('/admin/categories');
  const [name, setName] = useState(''); const [parent, setParent] = useState(''); const [edit, setEdit] = useState(null); const [del, setDel] = useState(null);
  const tops = (d.data?.items || []).filter((c) => !c.parent);
  const add = async (e) => { e.preventDefault(); try { await api.post('/admin/categories', { name, parent: parent || undefined }); setName(''); setParent(''); toast('Category added'); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } };
  const save = async () => { try { await api.patch(`/admin/categories/${edit._id}`, { name: edit.name, parent: edit.parent || '' }); setEdit(null); toast('Category saved'); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } };
  const toggle = async (c) => { try { await api.patch(`/admin/categories/${c._id}`, { active: !c.active }); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } };
  const remove = async () => { try { await api.delete(`/admin/categories/${del._id}`); toast('Category deleted'); } catch (x) { toast(errMsg(x), 'error'); } setDel(null); d.reload(); };
  return (
    <>
      <PageHeader eyebrow="Marketplace" title="Categories" subtitle="The taxonomy buyers browse and sellers list under." />
      <form onSubmit={add} className="mb-6 flex max-w-xl gap-2 rounded-2xl border border-line bg-surface p-2 "><input className="input border-transparent bg-transparent hover:border-transparent" required placeholder="New category name" aria-label="New category name" value={name} onChange={(e) => setName(e.target.value)} /><select className="input w-48 border-transparent bg-transparent" aria-label="Parent category" value={parent} onChange={(e) => setParent(e.target.value)}><option value="">Top-level</option>{tops.map((c) => <option key={c._id} value={c._id}>Under {c.name}</option>)}</select><button className="btn-primary"><Plus size={15} /> Add</button></form>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title="No categories" hint="Add one above." />}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {d.data?.items.map((c, i) => (
            <div key={c._id} className={`rounded-xl border bg-surface p-5  transition ${c.active ? 'border-line' : 'border-dashed border-line-strong opacity-70'}`}>
              <div className="flex items-start justify-between"><span className="tnum text-[11px] text-ink-faint">{String(i + 1).padStart(2, '0')}</span><Badge status={c.active ? 'active' : 'archived'}>{c.active ? 'Active' : 'Inactive'}</Badge></div>
              <p className="mt-4 font-serif text-[28px] leading-tight text-heading">{c.name}</p>{c.parentName && <p className="mt-1 text-xs text-slate">Subcategory of {c.parentName}</p>}
              <div className="mt-5 flex gap-1.5 border-t border-line pt-4">
                <button className="btn-secondary btn-sm" onClick={() => setEdit({ ...c })}><Pencil size={13} /> Edit</button>
                <button className="btn-secondary btn-sm" onClick={() => toggle(c)}><Power size={13} /> {c.active ? 'Deactivate' : 'Activate'}</button>
                <button className="btn-danger btn-sm ml-auto" onClick={() => setDel(c)} aria-label={`Delete ${c.name}`}><Trash2 size={13} /></button>
              </div>
            </div>))}
        </div>
      </State>
      {edit && <Modal title="Edit category" onClose={() => setEdit(null)}><Field label="Name"><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field><div className="mt-4"><Field label="Parent" hint="Subcategories are one level deep."><select className="input" value={edit.parent || ''} onChange={(e) => setEdit({ ...edit, parent: e.target.value })}><option value="">Top-level</option>{tops.filter((c) => c._id !== edit._id).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select></Field></div><div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></div></Modal>}
      {del && <Confirm danger title="Delete category" message={`Delete "${del.name}"? Categories in use cannot be deleted; deactivate them instead.`} confirmLabel="Delete" onClose={() => setDel(null)} onConfirm={remove} />}
    </>
  );
}

const REQ_STATUSES = [['', 'All'], ['open', 'Open'], ['offers_received', 'Offers'], ['supplier_sourcing', 'Sourcing'], ['supplier_offers_received', 'Supplier offers'], ['ordered', 'Ordered'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];

export function AdminRequests() {
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [page, setPage] = useState(1);
  const d = useFetch('/admin/requests', { q: q || undefined, status: status || undefined, page });
  return (
    <>
      <PageHeader eyebrow="Marketplace" title="Buyer requests" subtitle="Every request on the platform, with its live workflow status." />
      <Toolbar><Tabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} items={REQ_STATUSES} /><SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search requests" /></Toolbar>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title="No requests found" />}>
        <Table head={['Request', 'Buyer', 'Qty', 'Budget', 'Status', 'Posted']}>
          {d.data?.items.map((r) => (
            <tr key={r._id}><td className="td max-w-[300px]"><Link className="block truncate font-semibold text-heading hover:text-cobalt-700" to={`/admin/requests/${r._id}`}>{r.title}</Link></td><td className="td text-slate">{r.buyer?.name}</td><td className="td">{r.quantity}</td><td className="td">{r.budget ? money(r.budget) : '—'}</td><td className="td"><Badge status={r.status} /></td><td className="td tnum text-xs text-slate">{dateFmt(r.createdAt)}</td></tr>))}
        </Table>
        <Pager page={page} pages={d.data?.pages} onChange={setPage} />
      </State>
    </>
  );
}

export function AdminOffers() {
  const [status, setStatus] = useState(''); const [page, setPage] = useState(1);
  const d = useFetch('/admin/offers', { status: status || undefined, page });
  return (
    <>
      <PageHeader eyebrow="Marketplace" title="Offers" subtitle="Monitor seller offers across the marketplace." />
      <Toolbar><Tabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} items={[['', 'All'], ['pending', 'Pending'], ['accepted', 'Accepted'], ['rejected', 'Declined'], ['withdrawn', 'Withdrawn']]} /></Toolbar>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title="No offers found" />}>
        <Table head={['Request', 'Seller', 'Unit price', 'Qty', 'Total', 'Delivery', 'Status', 'Date']}>
          {d.data?.items.map((o) => (
            <tr key={o._id}><td className="td max-w-[240px]"><p className="truncate font-semibold text-heading">{o.request?.title}</p></td><td className="td text-slate">{o.seller?.businessName || o.seller?.name}</td><td className="td">{money(o.price)}</td><td className="td">{o.quantity}</td><td className="td font-serif text-lg text-heading">{money(o.price * o.quantity)}</td><td className="td">{o.deliveryDays} days</td><td className="td"><Badge status={o.status} /></td><td className="td tnum text-xs text-slate">{dateFmt(o.createdAt)}</td></tr>))}
        </Table>
        <Pager page={page} pages={d.data?.pages} onChange={setPage} />
      </State>
    </>
  );
}

// ---- AI settings: provider, model and key are managed here (no Railway variables needed). ----
// [id, label, models suggested in the dropdown, where to get a key]. "Load models" fetches the full live list from the provider.
const AI_PRESETS = [
  ['gemini', 'Google Gemini', ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'], 'Free tier. Key from aistudio.google.com'],
  ['groq', 'Groq', ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3-32b', 'moonshotai/kimi-k2-instruct'], 'Free tier. Key from console.groq.com'],
  ['openrouter', 'OpenRouter', ['meta-llama/llama-3.3-70b-instruct:free', 'deepseek/deepseek-chat-v3-0324:free', 'qwen/qwen3-235b-a22b:free', 'google/gemini-2.0-flash-exp:free', 'mistralai/mistral-small-3.2-24b-instruct:free'], 'Models ending in ":free" cost nothing. Key from openrouter.ai'],
  ['openai', 'OpenAI (ChatGPT)', ['gpt-5', 'gpt-5-mini', 'gpt-5-nano', 'gpt-4.1', 'gpt-4.1-mini', 'gpt-4.1-nano', 'gpt-4o', 'gpt-4o-mini'], 'Paid. Key from platform.openai.com'],
  ['xai', 'xAI (Grok)', ['grok-4', 'grok-4-fast', 'grok-3', 'grok-3-mini'], 'Key from console.x.ai'],
  ['anthropic', 'Anthropic (Claude)', ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-sonnet-5', 'claude-opus-5', 'claude-haiku-4-5'], 'Paid. Key from console.anthropic.com'],
  ['deepseek', 'DeepSeek', ['deepseek-chat', 'deepseek-reasoner'], 'Key from platform.deepseek.com'],
  ['mistral', 'Mistral', ['mistral-large-latest', 'mistral-medium-latest', 'mistral-small-latest', 'open-mistral-nemo'], 'Free tier available. Key from console.mistral.ai'],
  ['perplexity', 'Perplexity', ['sonar', 'sonar-pro', 'sonar-reasoning'], 'Key from perplexity.ai/settings/api'],
  ['together', 'Together AI', ['meta-llama/Llama-3.3-70B-Instruct-Turbo', 'Qwen/Qwen2.5-72B-Instruct-Turbo', 'deepseek-ai/DeepSeek-V3'], 'Key from api.together.ai'],
  ['ollama', 'Ollama (local)', ['llama3.2', 'llama3.1', 'qwen2.5', 'mistral', 'gemma3'], 'No key. The server must reach the Ollama URL (not your PC\'s localhost when hosted).'],
  ['lmstudio', 'LM Studio (local)', [], 'No key. Same note as Ollama.'],
  ['custom', 'Custom (OpenAI-compatible)', [], 'Any /v1 chat-completions API. Base URL required.'],
];
const MANUAL = '__manual__';
// Dropdown of suggested + live models, with "Other" for typing any model name by hand.
function ModelPicker({ label, hint, value, onChange, options, optional }) {
  const inList = !value || options.includes(value);
  const [manual, setManual] = useState(!inList);
  useEffect(() => { if (value && !options.includes(value)) setManual(true); }, [value, options]);
  return (
    <Field label={label} hint={hint}>
      <select className="input" value={manual ? MANUAL : value} onChange={(e) => { if (e.target.value === MANUAL) { setManual(true); } else { setManual(false); onChange(e.target.value); } }}>
        {optional ? <option value="">Same as the main model</option> : <option value="" disabled>— Choose a model —</option>}
        {options.map((m) => <option key={m} value={m}>{m}</option>)}
        <option value={MANUAL}>Other (type the model name)…</option>
      </select>
      {manual && <input className="input mt-2" value={value} onChange={(e) => onChange(e.target.value.trim())} placeholder="Exact model name, e.g. my-model-v2" spellCheck={false} autoFocus />}
    </Field>
  );
}
function AISettings() {
  const toast = useToast();
  const d = useFetch('/admin/ai');
  const [f, setF] = useState(null); const [key, setKey] = useState(''); const [busy, setBusy] = useState(''); const [test, setTest] = useState(null); const [live, setLive] = useState({ provider: '', models: [] });
  useEffect(() => { if (d.data) { setF(d.data.ai); setKey(''); } }, [d.data]);
  if (!f) return null;
  const preset = AI_PRESETS.find((p) => p[0] === f.provider);
  const local = ['ollama', 'lmstudio'].includes(f.provider);
  const body = (extra = {}) => ({ ...f, apiKey: key, timeoutMs: Number(f.timeoutMs) || 8000, ...extra });
  const save = async (extra) => {
    setBusy('save'); setTest(null);
    try { await api.put('/admin/ai', body(extra)); toast('AI settings saved'); d.reload(); } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(''); }
  };
  const loadModels = async () => {
    setBusy('models'); setTest(null);
    try { const { data } = await api.post('/admin/ai/models', body(), { timeout: 30000 }); setLive({ provider: f.provider, models: data.models }); setTest({ ok: data.ok, message: data.message }); } catch (e) { setTest({ ok: false, message: errMsg(e) }); } finally { setBusy(''); }
  };
  const options = [...new Set([...(preset?.[2] || []), ...(live.provider === f.provider ? live.models : [])])];
  const runTest = async () => {
    setBusy('test'); setTest(null);
    try { const { data } = await api.post('/admin/ai/test', body(), { timeout: 70000 }); setTest(data); } catch (e) { setTest({ ok: false, message: errMsg(e) }); } finally { setBusy(''); }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="mt-8 max-w-3xl">
      <Section title="AI assistant & request autofill">
        <p className="-mt-1 mb-4 text-sm text-slate">Choose any AI provider and paste its API key. Changes apply within 30 seconds, no redeploy needed. The key is stored encrypted and is never shown again in full.</p>
        <p className="mb-4 text-xs"><span className={`rounded-full px-2 py-0.5 font-semibold ${d.data.source === 'none' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{d.data.source === 'admin' ? (f.enabled ? 'Using these settings' : 'Turned off') : d.data.source === 'env' ? 'Using server environment variables (save here to override)' : 'AI is off: not configured'}</span></p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Provider" hint={preset?.[3]}><select className="input" value={f.provider} onChange={(e) => { const p = AI_PRESETS.find((x) => x[0] === e.target.value); setF({ ...f, provider: e.target.value, model: p?.[2]?.[0] || '', fastModel: '' }); setTest(null); }}>
            <option value="">— Choose —</option>{AI_PRESETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <div><ModelPicker key={`m-${f.provider}`} label="Model" hint="Pick from the list, press Load models for every model your key can use, or choose Other to type any name." value={f.model} onChange={(v) => setF({ ...f, model: v })} options={options} />
            <button type="button" className="mt-2 text-xs font-medium text-cobalt-300 hover:underline disabled:opacity-50" disabled={!!busy || !f.provider} onClick={loadModels}>{busy === 'models' ? 'Loading models…' : 'Load models from provider'}</button></div>
          {!local && <Field label="API key" hint={f.hasKey ? `Saved key ${f.keyHint}. Leave blank to keep it.` : f.keyUnreadable ? 'The saved key can no longer be read (server secret changed). Enter it again.' : 'Paste the key exactly as the provider gives it. Any format is accepted.'}>
            <input className="input" type="password" autoComplete="new-password" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder={f.hasKey ? f.keyHint : 'Paste API key'} /></Field>}
          <Field label="Base URL" hint={f.provider === 'custom' ? 'Required, e.g. https://my-llm.example.com/v1' : 'Optional. Only to use a different host (e.g. your Ollama server).'}><input className="input" value={f.baseUrl} onChange={(e) => setF({ ...f, baseUrl: e.target.value })} placeholder={f.provider === 'custom' ? 'https://…/v1' : 'Default'} /></Field>
          <ModelPicker key={`f-${f.provider}`} optional label="Fast model (optional)" hint="Cheaper model for request autofill." value={f.fastModel} onChange={(v) => setF({ ...f, fastModel: v })} options={options} />
          <Field label="Timeout (seconds)" hint="8 is fine for hosted APIs. Raise it for slow local models (max 60)."><input className="input" type="number" min="2" max="60" value={Math.round((Number(f.timeoutMs) || 8000) / 1000)} onChange={(e) => setF({ ...f, timeoutMs: Number(e.target.value) * 1000 })} /></Field>
        </div>
        <label className="mt-5 flex cursor-pointer items-center gap-2 text-sm font-medium text-heading"><input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> AI features on</label>
        <p className="mt-2 text-xs text-ink-faint">The chat assistant needs a model that supports tool (function) calling; most hosted models do. Without working AI, the site shows "AI unavailable" and everything else works normally.</p>
        {test && <p role="status" className={`mt-4 rounded-lg px-3 py-2 text-sm ${test.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{test.ok ? '✓ ' : '✕ '}{test.message}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {f.hasKey && <button type="button" className="btn-ghost text-rose-700" disabled={!!busy} onClick={() => { if (window.confirm('Remove the saved API key?')) save({ clearKey: true, apiKey: '' }); }}>Remove key</button>}
          <button type="button" className="btn-secondary" disabled={!!busy || !f.provider} onClick={runTest}>{busy === 'test' ? 'Testing…' : 'Test connection'}</button>
          <button className="btn-primary px-6" disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save AI settings'}</button>
        </div>
      </Section>
    </form>
  );
}

const Result = ({ r }) => (r ? <p role="status" className={`mt-4 rounded-lg px-3 py-2 text-sm ${r.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{r.ok ? '✓ ' : '✕ '}{r.message}</p> : null);
// Shared load/save/test plumbing for the settings sections below.
function useSettingsForm(path, key) {
  const toast = useToast();
  const d = useFetch(path);
  const [f, setF] = useState(null); const [secret, setSecret] = useState({}); const [busy, setBusy] = useState(''); const [result, setResult] = useState(null);
  useEffect(() => { if (d.data) { setF(d.data[key]); setSecret({}); } }, [d.data]);
  const run = async (name, fn, okMsg) => {
    setBusy(name); setResult(null);
    try { const { data } = await fn(); if (okMsg) { toast(okMsg); d.reload(); } if (data && 'ok' in data) setResult(data); return data; } catch (e) { if (okMsg) toast(errMsg(e), 'error'); else setResult({ ok: false, message: errMsg(e) }); } finally { setBusy(''); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return { d, f, setF, secret, setSecret, busy, result, run, set };
}

function PaymentSettings() {
  const { f, secret, setSecret, busy, result, run, set } = useSettingsForm('/admin/payments', 'payments');
  if (!f) return null;
  const body = (extra = {}) => ({ currency: f.currency, secretKey: secret.key || '', webhookSecret: secret.webhook || '', ...extra });
  const hook = `${window.location.origin}/api/payments/stripe/webhook`;
  return (
    <form onSubmit={(e) => { e.preventDefault(); run('save', () => api.put('/admin/payments', body()), 'Payment settings saved'); }} className="mt-8 max-w-3xl">
      <Section title="Card payments (Stripe)">
        <p className="-mt-1 mb-4 text-sm text-slate">Used when Online payments is set to Live. Buyers pay on Stripe's secure page, so card numbers never reach REQORA. A secret key starting with sk_test_ lets you try it with Stripe test cards. Keys are stored encrypted and never shown again.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Secret key" hint={f.hasSecret ? `Saved key ${f.secretHint}. Leave blank to keep it.` : f.secretUnreadable ? 'The saved key can no longer be read. Enter it again.' : 'From Stripe Dashboard → Developers → API keys.'}><input className="input" type="password" autoComplete="new-password" spellCheck={false} value={secret.key || ''} onChange={(e) => setSecret({ ...secret, key: e.target.value })} placeholder={f.hasSecret ? f.secretHint : 'sk_live_... or sk_test_...'} /></Field>
          <Field label="Currency" hint="3-letter code, e.g. pkr"><input className="input" value={f.currency} onChange={set('currency')} /></Field>
          <Field label="Webhook signing secret (recommended)" hint={f.hasWebhookSecret ? 'Saved. Leave blank to keep it.' : 'Records the payment even if the buyer closes the tab.'}><input className="input" type="password" autoComplete="new-password" value={secret.webhook || ''} onChange={(e) => setSecret({ ...secret, webhook: e.target.value })} placeholder="whsec_..." /></Field>
          <Field label="Webhook URL to add in Stripe" hint="Event: checkout.session.completed"><input className="input" readOnly value={hook} onFocus={(e) => e.target.select()} /></Field>
        </div>
        <Result r={result} />
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {f.hasSecret && <button type="button" className="btn-ghost text-rose-700" disabled={!!busy} onClick={() => { if (window.confirm('Remove the saved Stripe keys? Card payments stop working.')) run('save', () => api.put('/admin/payments', body({ clearSecret: true })), 'Stripe keys removed'); }}>Remove keys</button>}
          <button type="button" className="btn-secondary" disabled={!!busy} onClick={() => run('test', () => api.post('/admin/payments/test', body()))}>{busy === 'test' ? 'Checking…' : 'Test key'}</button>
          <button className="btn-primary px-6" disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save payment settings'}</button>
        </div>
      </Section>
    </form>
  );
}

function VectorSettings() {
  const { d, f, secret, setSecret, busy, result, run, set } = useSettingsForm('/admin/vector', 'vector');
  if (!f) return null;
  const body = (extra = {}) => ({ ...f, token: secret.token || '', ...extra });
  const c = d.data.counts; const ri = d.data.reindex;
  const indexJson = `{ "fields": [ { "type": "vector", "path": "embedding", "numDimensions": ${f.dimensions || 384}, "similarity": "cosine" } ] }`;
  return (
    <form onSubmit={(e) => { e.preventDefault(); run('save', () => api.put('/admin/vector', body()), 'Semantic search settings saved'); }} className="mt-8 max-w-3xl">
      <Section title="Semantic search (Python AI service + Atlas Vector Search)">
        <p className="-mt-1 mb-4 text-sm text-slate">The AI service (folder ai-service: FastAPI + Sentence Transformers) turns products, requests and help articles into vectors. Search, alternatives, recommendations, price suggestions, seller matching and the assistant then understand meaning, not just words. When it is off, everything falls back to keyword search.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="AI service URL" hint="e.g. https://reqora-ai.up.railway.app"><input className="input" value={f.url} onChange={set('url')} placeholder="https://..." /></Field>
          <Field label="Token" hint={f.hasToken ? 'Saved. Leave blank to keep it.' : 'The AI_SERVICE_TOKEN you set on the service (optional).'}><input className="input" type="password" autoComplete="new-password" value={secret.token || ''} onChange={(e) => setSecret({ token: e.target.value })} /></Field>
          <Field label="Atlas vector index name"><input className="input" value={f.index} onChange={set('index')} /></Field>
        </div>
        <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm font-medium text-heading"><input type="checkbox" checked={f.enabled} onChange={set('enabled')} /> Semantic search on</label>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">{[['products', 'Products'], ['requests', 'Requests'], ['help', 'Help articles']].map(([k, l]) => <div key={k} className="rounded-lg bg-surface-2 px-3 py-2 text-sm"><p className="text-xs text-ink-faint">{l} with vectors</p><p className="tnum font-semibold text-heading">{c[k].indexed} / {c[k].total}</p></div>)}</div>
        {ri.running ? <p className="mt-3 text-sm text-slate">Indexing… {ri.done} done{ri.failed ? `, ${ri.failed} failed` : ''}. Refresh to update.</p> : ri.finishedAt && <p className="mt-3 text-xs text-ink-faint">Last indexing: {ri.done} done{ri.failed ? `, ${ri.failed} failed (${ri.error})` : ''}.</p>}
        <details className="mt-4 text-sm"><summary className="cursor-pointer font-medium text-heading">Atlas setup (one time)</summary>
          <p className="mt-2 text-slate">In MongoDB Atlas: Atlas Search → Create index → Atlas Vector Search (JSON editor). Create an index named <b>{f.index}</b> on each collection <b>products</b>, <b>buyerrequests</b> and <b>helparticles</b> with:</p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-2 p-3 text-xs">{indexJson}</pre>
          <p className="mt-2 text-xs text-ink-faint">Until the indexes exist, REQORA compares the vectors itself (fine for a few thousand items).</p></details>
        <Result r={result} />
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={!!busy || !f.url} onClick={() => run('test', () => api.post('/admin/vector/test', body(), { timeout: 40000 }))}>{busy === 'test' ? 'Testing…' : 'Test connection'}</button>
          <button type="button" className="btn-secondary" disabled={!!busy || !d.data.vector.enabled || ri.running} onClick={() => run('index', () => api.post('/admin/vector/reindex', {}), 'Indexing started')}>Index everything</button>
          <button className="btn-primary px-6" disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save'}</button>
        </div>
      </Section>
    </form>
  );
}

function PushSettings() {
  const { f, busy, run, set } = useSettingsForm('/admin/push', 'push');
  if (!f) return null;
  return (
    <form onSubmit={(e) => { e.preventDefault(); run('save', () => api.put('/admin/push', { enabled: f.enabled, subject: f.subject }), 'Push settings saved'); }} className="mt-8 max-w-3xl">
      <Section title="Browser push notifications">
        <p className="-mt-1 mb-4 text-sm text-slate">Lets users get notifications on their phone or computer even when REQORA is closed. No outside account is needed: the security keys are created automatically. Each user turns it on for their device in Settings.</p>
        <Field label="Contact for push services (optional)" hint="mailto:you@example.com or your site address"><input className="input max-w-md" value={f.subject} onChange={set('subject')} placeholder="mailto:support@example.com" /></Field>
        <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm font-medium text-heading"><input type="checkbox" checked={f.enabled} onChange={set('enabled')} /> Push notifications on</label>
        <div className="mt-5 flex justify-end"><button className="btn-primary px-6" disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save push settings'}</button></div>
      </Section>
    </form>
  );
}

function SmsSettings() {
  const { f, secret, setSecret, busy, result, run, set } = useSettingsForm('/admin/sms', 'sms');
  if (!f) return null;
  const body = () => ({ ...f, token: secret.token || '', phone: secret.phone || '' });
  const twilio = f.provider !== 'webhook';
  return (
    <form onSubmit={(e) => { e.preventDefault(); run('save', () => api.put('/admin/sms', body()), 'SMS settings saved'); }} className="mt-8 max-w-3xl">
      <Section title="SMS notifications">
        <p className="-mt-1 mb-4 text-sm text-slate">Sends an SMS for new orders, accepted offers, order updates and payments to users who opt in and have a phone number. Use Twilio, or any SMS gateway that accepts a web request (REQORA sends JSON with "to" and "message").</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Provider"><select className="input" value={f.provider} onChange={set('provider')}><option value="twilio">Twilio</option><option value="webhook">Other gateway (web request)</option></select></Field>
          {twilio ? <>
            <Field label="Account SID"><input className="input" value={f.accountSid} onChange={set('accountSid')} placeholder="AC..." /></Field>
            <Field label="Sender number" hint="Your Twilio number, e.g. +1..."><input className="input" value={f.from} onChange={set('from')} /></Field>
          </> : <Field label="Gateway URL"><input className="input" value={f.url} onChange={set('url')} placeholder="https://sms.example.com/send" /></Field>}
          <Field label={twilio ? 'Auth token' : 'Bearer token (optional)'} hint={f.hasToken ? 'Saved. Leave blank to keep it.' : ''}><input className="input" type="password" autoComplete="new-password" value={secret.token || ''} onChange={(e) => setSecret({ ...secret, token: e.target.value })} /></Field>
          <Field label="Send test to" hint="Your number: 03xx xxxxxxx"><input className="input" value={secret.phone || ''} onChange={(e) => setSecret({ ...secret, phone: e.target.value })} /></Field>
        </div>
        <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm font-medium text-heading"><input type="checkbox" checked={f.enabled} onChange={set('enabled')} /> SMS notifications on</label>
        <Result r={result} />
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={!!busy} onClick={() => run('test', () => api.post('/admin/sms/test', body(), { timeout: 30000 }))}>{busy === 'test' ? 'Sending…' : 'Send test SMS'}</button>
          <button className="btn-primary px-6" disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save SMS settings'}</button>
        </div>
      </Section>
    </form>
  );
}

function EmailSettings() {
  const toast = useToast();
  const d = useFetch('/admin/email');
  const [f, setF] = useState(null); const [pass, setPass] = useState(''); const [busy, setBusy] = useState(''); const [test, setTest] = useState(null);
  useEffect(() => { if (d.data) { setF(d.data.email); setPass(''); } }, [d.data]);
  if (!f) return null;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const body = () => ({ ...f, port: Number(f.port) || 587, password: pass });
  const save = async () => { setBusy('save'); setTest(null); try { await api.put('/admin/email', body()); toast('Email settings saved'); d.reload(); } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(''); } };
  const runTest = async () => { setBusy('test'); setTest(null); try { const { data } = await api.post('/admin/email/test', body(), { timeout: 40000 }); setTest(data); } catch (e) { setTest({ ok: false, message: errMsg(e) }); } finally { setBusy(''); } };
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="mt-8 max-w-3xl">
      <Section title="Email notifications">
        <p className="-mt-1 mb-4 text-sm text-slate">Sends a copy of important notifications (offers, orders, request alerts) by email through any SMTP server. For Gmail use smtp.gmail.com, port 587 and an app password. Users can turn emails off in their settings.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="SMTP host"><input className="input" value={f.host} onChange={set('host')} placeholder="smtp.gmail.com" /></Field>
          <Field label="Port"><input className="input" type="number" value={f.port} onChange={set('port')} /></Field>
          <Field label="Username"><input className="input" autoComplete="off" value={f.user} onChange={set('user')} placeholder="you@example.com" /></Field>
          <Field label="Password" hint={f.hasPassword ? 'Saved. Leave blank to keep it.' : 'For Gmail, an app password.'}><input className="input" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder={f.hasPassword ? '••••••••' : ''} /></Field>
          <Field label="From address"><input className="input" value={f.from} onChange={set('from')} placeholder="REQORA <you@example.com>" /></Field>
          <Field label="Site URL" hint="Used for links in emails"><input className="input" value={f.siteUrl} onChange={set('siteUrl')} placeholder="https://reqora-production.up.railway.app" /></Field>
        </div>
        <div className="mt-5 flex flex-wrap gap-5">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-heading"><input type="checkbox" checked={f.secure} onChange={set('secure')} /> Use SSL (port 465)</label>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-heading"><input type="checkbox" checked={f.enabled} onChange={set('enabled')} /> Email notifications on</label>
        </div>
        {test && <p role="status" className={`mt-4 rounded-lg px-3 py-2 text-sm ${test.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{test.ok ? '✓ ' : '✕ '}{test.message}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={!!busy || !f.host} onClick={runTest}>{busy === 'test' ? 'Sending…' : 'Send test email to me'}</button>
          <button className="btn-primary px-6" disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save email settings'}</button>
        </div>
      </Section>
    </form>
  );
}

export function AdminHelp() {
  const toast = useToast();
  const d = useFetch('/admin/help-articles');
  const [edit, setEdit] = useState(null); const [del, setDel] = useState(null);
  const save = async () => {
    try { if (edit._id) await api.put(`/admin/help-articles/${edit._id}`, edit); else await api.post('/admin/help-articles', edit); setEdit(null); toast('Article saved'); d.reload(); } catch (x) { toast(errMsg(x), 'error'); }
  };
  const remove = async () => { try { await api.delete(`/admin/help-articles/${del._id}`); toast('Article deleted'); } catch (x) { toast(errMsg(x), 'error'); } setDel(null); d.reload(); };
  return (
    <>
      <PageHeader eyebrow="Assistant" title="Help articles" subtitle="FAQs and policies the REQORA Assistant searches before answering questions about how the site works." action={<button className="btn-primary" onClick={() => setEdit({ title: '', body: '', kind: 'faq', tags: '', active: true })}><Plus size={15} /> New article</button>} />
      <State f={d} empty={d.data && !d.data.items.length && <Empty title="No articles" hint="Add one above." />}>
        <div className="grid gap-4 md:grid-cols-2">
          {d.data?.items.map((a) => (
            <div key={a._id} className={`rounded-xl border bg-surface p-5 ${a.active ? 'border-line' : 'border-dashed border-line-strong opacity-70'}`}>
              <div className="flex items-start justify-between gap-2"><p className="font-semibold text-heading">{a.title}</p><Badge status={a.active ? 'active' : 'archived'}>{a.kind === 'policy' ? 'Policy' : 'FAQ'}</Badge></div>
              <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm text-slate">{a.body}</p>
              <div className="mt-4 flex gap-1.5 border-t border-line pt-3">
                <button className="btn-secondary btn-sm" onClick={() => setEdit({ ...a, tags: (a.tags || []).join(', ') })}><Pencil size={13} /> Edit</button>
                <button className="btn-danger btn-sm ml-auto" onClick={() => setDel(a)} aria-label={`Delete ${a.title}`}><Trash2 size={13} /></button>
              </div>
            </div>))}
        </div>
      </State>
      {edit && <Modal title={edit._id ? 'Edit article' : 'New article'} onClose={() => setEdit(null)}>
        <div className="space-y-4">
          <Field label="Title"><input className="input" maxLength={200} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
          <Field label="Answer"><textarea dir="auto" className="input" rows={7} maxLength={4000} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type"><select className="input" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })}><option value="faq">FAQ</option><option value="policy">Policy</option></select></Field>
            <Field label="Keywords" hint="Comma separated"><input className="input" value={edit.tags} onChange={(e) => setEdit({ ...edit, tags: e.target.value })} /></Field>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-heading"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active (the assistant can use it)</label>
        </div>
        <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary" disabled={!edit.title.trim() || !edit.body.trim()} onClick={save}>Save</button></div>
      </Modal>}
      {del && <Confirm danger title="Delete article" message={`Delete "${del.title}"?`} confirmLabel="Delete" onClose={() => setDel(null)} onConfirm={remove} />}
    </>
  );
}

const SOCIAL_FIELDS = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['x', 'X (Twitter)'], ['linkedin', 'LinkedIn'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram'], ['pinterest', 'Pinterest']];

export function AdminSettings() {
  const toast = useToast();
  const d = useFetch('/admin/settings'); const [f, setF] = useState(null);
  useEffect(() => { if (d.data) setF(d.data.settings); }, [d.data]);
  const [ask, setAsk] = useState(false);
  const save = async (e) => { e?.preventDefault(); setAsk(false); try { await api.put('/admin/settings', { ...f, commissionRate: Number(f.commissionRate), deliveryFee: Number(f.deliveryFee), requestValidityDays: Number(f.requestValidityDays), escalationHours: Number(f.escalationHours) }); toast('Settings saved'); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } };
  return (
    <>
      <PageHeader eyebrow="System" title="Platform settings" subtitle="Identity, commercial terms and onboarding rules for the whole marketplace." />
      <State f={d}>{f && (
        <form onSubmit={(e) => { e.preventDefault(); setAsk(true); }} className="max-w-3xl space-y-6">
          <Section title="Identity">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Platform name"><input className="input" value={f.platformName} onChange={(e) => setF({ ...f, platformName: e.target.value })} /></Field>
              <Field label="Support email"><input className="input" type="email" value={f.supportEmail} onChange={(e) => setF({ ...f, supportEmail: e.target.value })} /></Field>
            </div>
          </Section>
          <Section title="Contact & social links">
            <p className="-mt-1 mb-4 text-xs text-slate">Shown in the website footer. Leave a social link empty to hide its icon.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Support phone"><input className="input" type="tel" maxLength={40} value={f.supportPhone || ''} onChange={(e) => setF({ ...f, supportPhone: e.target.value })} /></Field>
              <Field label="Office address"><input className="input" maxLength={200} value={f.officeAddress || ''} onChange={(e) => setF({ ...f, officeAddress: e.target.value })} /></Field>
              {SOCIAL_FIELDS.map(([k, label]) => (
                <Field key={k} label={label}><input className="input" type="url" placeholder="https://" value={f.socialLinks?.[k] || ''} onChange={(e) => setF({ ...f, socialLinks: { ...f.socialLinks, [k]: e.target.value } })} /></Field>
              ))}
            </div>
          </Section>
          <Section title="Commercial">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Commission rate (%)" hint="Deducted from completed orders in seller and supplier earnings."><input className="input" type="number" min="0" max="100" value={f.commissionRate} onChange={(e) => setF({ ...f, commissionRate: e.target.value })} /></Field>
              <Field label="Delivery fee per seller (Rs)" hint="Added to catalogue orders at checkout."><input className="input" type="number" min="0" value={f.deliveryFee} onChange={(e) => setF({ ...f, deliveryFee: e.target.value })} /></Field>
            </div>
          </Section>
          <Section title="Online payments">
            <Field label="JazzCash, Easypaisa and card" hint="Test mode lets buyers try the online payment flow without real money. Live mode takes real card payments through Stripe (set the keys under Card payments below). JazzCash and Easypaisa need their own merchant accounts and are off in live mode."><select className="input max-w-sm" value={f.paymentMode} onChange={(e) => setF({ ...f, paymentMode: e.target.value })}><option value="test">Test mode (no real money)</option><option value="live">Live: card payments through Stripe</option><option value="off">Off (cash on delivery only)</option></select></Field>
          </Section>
          <Section title="Requests & escalation">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Request validity (days)" hint="Open requests expire after this."><input className="input" type="number" min="1" max="365" value={f.requestValidityDays} onChange={(e) => setF({ ...f, requestValidityDays: e.target.value })} /></Field>
              <Field label="Escalate to suppliers after (hours)" hint="Requests with no seller offer go to suppliers automatically."><input className="input" type="number" min="1" max="720" value={f.escalationHours} onChange={(e) => setF({ ...f, escalationHours: e.target.value })} /></Field>
            </div>
          </Section>
          <Section title="Listings">
            <label className="flex cursor-pointer items-start justify-between gap-6">
              <span><span className="block text-sm font-semibold text-heading">Require admin approval for new products</span><span className="mt-1 block text-xs text-slate">New listings stay hidden from the catalogue until approved on the Products page.</span></span>
              <span className="relative mt-1 inline-flex shrink-0"><input type="checkbox" className="peer sr-only" checked={!!f.requireProductApproval} onChange={(e) => setF({ ...f, requireProductApproval: e.target.checked })} />
                <span className="h-6 w-11 rounded-full bg-line-strong transition peer-checked:bg-cobalt" /><span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-surface shadow transition peer-checked:translate-x-5" /></span>
            </label>
          </Section>
          <Section title="Onboarding">
            <label className="flex cursor-pointer items-start justify-between gap-6">
              <span><span className="block text-sm font-semibold text-heading">Require admin verification for new sellers and suppliers</span><span className="mt-1 block text-xs text-slate">New business accounts are marked pending until you verify them on the Users page.</span></span>
              <span className="relative mt-1 inline-flex shrink-0"><input type="checkbox" className="peer sr-only" checked={!!f.requireVerification} onChange={(e) => setF({ ...f, requireVerification: e.target.checked })} />
                <span className="h-6 w-11 rounded-full bg-line-strong transition peer-checked:bg-cobalt" /><span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-surface shadow transition peer-checked:translate-x-5" /></span>
            </label>
          </Section>
          <div className="flex justify-end"><button className="btn-primary px-6">Save settings</button></div>
        </form>)}
        {ask && <Confirm title="Save platform settings?" message="Changes apply to the whole marketplace immediately: commission, delivery fees, request expiry and escalation timing." confirmLabel="Save" onClose={() => setAsk(false)} onConfirm={() => save()} />}
      <AISettings />
      <EmailSettings />
      <PaymentSettings />
      <VectorSettings />
      <PushSettings />
      <SmsSettings />
      </State>
    </>
  );
}
