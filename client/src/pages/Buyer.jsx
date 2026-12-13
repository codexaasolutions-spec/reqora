import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, ImagePlus, X, MapPin, ArrowUpRight, Search, Check, ArrowLeft, ArrowRight, Sparkles, Loader2 } from 'lucide-react';
import api, { errMsg, money, dateFmt, budgetRange } from '../lib/api';
import useFetch from '../lib/useFetch';
import { useToast } from '../context/ToastContext';
import { PageHeader, State, Empty, Badge, Field, Pager, Tabs } from '../components/ui';
import { Glyph } from '../components/Brand';
import { useT } from '../context/LangContext';

const REQ_TABS = [['', 'All'], ['open', 'Open'], ['offers_received', 'Offers received'], ['supplier_sourcing', 'Sourcing'], ['supplier_offers_received', 'Supplier offers'], ['ordered', 'Ordered'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];

export function MyRequests() {
  const [sp, setSp] = useSearchParams();
  const status = sp.get('status') || ''; const [page, setPage] = useState(1);
  const d = useFetch('/requests/mine', { status: status || undefined, page });
  const setStatus = (v) => { setSp(v ? { status: v } : {}); setPage(1); };
  return (
    <>
      <PageHeader eyebrow="Sourcing" title="My requests" subtitle="Everything you have asked the market for, and where each request stands."
        action={<Link to="/buyer/requests/new" className="btn-primary"><Plus size={16} /> New request</Link>} />
      <div className="mb-5"><Tabs value={status} onChange={setStatus} items={REQ_TABS} /></div>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title={status ? 'No requests with this status' : 'No requests yet'} hint="Describe what you need and sellers will send offers." action={<Link to="/buyer/requests/new" className="btn-primary">Create a request</Link>} />}>
        <div className="grid gap-3">
          {d.data?.items.map((r) => (
            <Link key={r._id} to={`/buyer/requests/${r._id}`} className="group grid items-center gap-4 rounded-xl border border-line bg-surface p-5  transition  hover:border-cobalt/25  sm:grid-cols-[1fr_auto_auto_auto]">
              <div className="min-w-0">
                <div className="flex items-center gap-2"><Badge status={r.status} /><span className="tnum text-[11px] text-ink-faint">{dateFmt(r.createdAt)}</span></div>
                <p className="mt-2 truncate text-[15px] font-semibold text-heading group-hover:text-cobalt-700">{r.title}</p>
              </div>
              <Metric k="Qty" v={r.quantity} />
              <Metric k="Budget" v={budgetRange(r)} />
              <div className="flex items-center gap-3 sm:justify-end">
                <span className={`flex min-w-[96px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold ${r.pendingOffers ? 'bg-cobalt text-white' : 'bg-ivory-200 text-slate'}`}><Glyph name="offers" size={15} />{r.pendingOffers || 0} {r.pendingOffers === 1 ? 'offer' : 'offers'}</span>
                <ArrowUpRight size={16} className="hidden text-ink-faint transition group-hover:text-cobalt sm:block" />
              </div>
            </Link>))}
        </div>
        <Pager page={page} pages={d.data?.pages} onChange={setPage} />
      </State>
    </>
  );
}
const Metric = ({ k, v }) => <div className="sm:min-w-[110px] sm:text-right"><p className="tnum text-[10px] uppercase tracking-[.06em] text-ink-faint">{k}</p><p className="mt-0.5 text-sm font-semibold text-heading">{v}</p></div>;

const STEPS = ['Describe', 'Budget & specs', 'Images', 'Review'];

// "Fill details with AI": suggestions from the title and description; the buyer ticks what to apply. Never submits.
const CONDITION_LABEL = { any: 'Any condition', new: 'New', used: 'Used', refurbished: 'Refurbished' };
function AIFill({ text, onApply }) {
  const t = useT();
  const [state, setState] = useState('idle'); const [rows, setRows] = useState(null); const [pick, setPick] = useState({});
  const run = async () => {
    setState('busy'); setRows(null);
    try {
      const { data } = await api.post('/ai/extract-request', { text }, { timeout: 30000 });
      if (!data.ok) { setState('off'); return; }
      const fx = data.fields;
      const list = [
        fx.title && ['title', 'Title', fx.title, fx.title],
        fx.category && ['category', 'Category', fx.categoryName, fx.category],
        fx.brand && ['brand', 'Brand', fx.brand, fx.brand],
        fx.condition && ['condition', 'Condition', t(CONDITION_LABEL[fx.condition]), fx.condition],
        fx.quantity && ['quantity', 'Quantity', fx.quantity, fx.quantity],
        fx.minBudget && ['minBudget', 'Minimum budget', money(fx.minBudget), fx.minBudget],
        fx.maxBudget && ['budget', 'Maximum budget', money(fx.maxBudget), fx.maxBudget],
        fx.specs?.length && ['specs', 'Specifications', fx.specs.join(', '), fx.specs.join('\n')],
        fx.deliveryCity && ['deliveryCity', 'Delivery city', fx.deliveryCity, fx.deliveryCity],
      ].filter(Boolean);
      if (!list.length) { setState('empty'); return; }
      setRows(list); setPick(Object.fromEntries(list.map((r) => [r[0], true]))); setState('done');
    } catch { setState('off'); }
  };
  const apply = () => { onApply(Object.fromEntries(rows.filter((r) => pick[r[0]]).map((r) => [r[0], r[3]]))); setState('idle'); setRows(null); };
  return (
    <div className="rounded-xl border border-ai/30 bg-ai-light/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate">{t('Wrote a description? AI can fill the other fields for you to check.')}</p>
        <button type="button" disabled={state === 'busy' || text.trim().length < 5} onClick={run} className="btn bg-ai px-3 py-1.5 text-xs text-white hover:bg-ai-dark disabled:opacity-50">
          {state === 'busy' ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} {t('Fill details with AI')}</button>
      </div>
      <div aria-live="polite">
        {state === 'busy' && <p className="mt-2 text-xs text-ai-dark">{t('Understanding your request…')}</p>}
        {state === 'off' && <p className="mt-2 text-xs text-slate">{t('AI is unavailable right now. Fill the details yourself.')}</p>}
        {state === 'empty' && <p className="mt-2 text-xs text-slate">{t('AI could not find extra details. Add more to the description or fill the fields yourself.')}</p>}
        {state === 'done' && <div className="mt-3 space-y-1.5">
          <p className="text-xs font-semibold text-ai-dark">{t('AI suggestions')}</p>
          {rows.map(([k, l, shown]) => <label key={k} className="flex cursor-pointer items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-[#7C3AED]" checked={!!pick[k]} onChange={(e) => setPick({ ...pick, [k]: e.target.checked })} /><span><span className="text-ink-faint">{t(l)}:</span> <span className="text-heading" dir="auto">{String(shown)}</span></span></label>)}
          <div className="flex gap-2 pt-2"><button type="button" onClick={apply} className="btn bg-ai px-3 py-1.5 text-xs text-white hover:bg-ai-dark">{t('Apply')}</button><button type="button" onClick={() => { setState('idle'); setRows(null); }} className="btn-ghost px-3 py-1.5 text-xs">{t('Dismiss')}</button></div>
          <p className="text-[11px] text-ink-faint">{t('Check each value before posting. AI suggestions can be wrong.')}</p>
        </div>}
      </div>
    </div>
  );
}

export function CreateRequest() {
  const nav = useNavigate(); const toast = useToast(); const [sp] = useSearchParams();
  const cats = useFetch('/categories');
  // Prefill from a link (e.g. the assistant's draft); the buyer still reviews everything and submits.
  const [f, setF] = useState(() => {
    const g = (k, max = 2000) => (sp.get(k) || '').slice(0, max);
    const q = Number(sp.get('quantity'));
    return { title: g('title', 160), description: g('description'), category: g('category', 40), quantity: Number.isInteger(q) && q > 0 ? q : 1, minBudget: g('minBudget', 12), budget: g('budget', 12), deliveryCity: g('deliveryCity', 80), brand: g('brand', 80), condition: ['any', 'new', 'used', 'refurbished'].includes(sp.get('condition')) ? sp.get('condition') : 'any', specs: g('specs') };
  });
  const [file, setFile] = useState(null); const [preview, setPreview] = useState(''); const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [step]);
  useEffect(() => { if (!file) { setPreview(''); return undefined; } const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u); }, [file]);
  const pick = (e) => {
    const x = e.target.files[0]; if (!x) return setFile(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(x.type) || x.size > 3 * 1024 * 1024) { toast('Use a JPG, PNG or WebP image up to 3 MB', 'error'); e.target.value = ''; return; }
    setFile(x);
  };
  const submit = async (e) => {
    e.preventDefault();
    // Steps 1-3 only move forward; the request is posted from the review step.
    if (step === 1 && (!f.title.trim() || !f.description.trim())) { toast('Add a title and a description', 'error'); return; }
    if (step === 2 && !(Number(f.quantity) >= 1)) { toast('Quantity must be at least 1', 'error'); return; }
    if (f.minBudget && f.budget && Number(f.minBudget) > Number(f.budget)) { toast('Minimum budget cannot be more than the maximum budget', 'error'); return; }
    if (step < 4) { setStep(step + 1); return; }
    setBusy(true);
    try {
      const fd = new FormData(); Object.entries(f).forEach(([k, v]) => v !== '' && fd.append(k, v)); if (file) fd.append('image', file);
      const { data } = await api.post('/requests', fd); toast('Request posted. Sellers will be notified.'); nav(`/buyer/requests/${data.request._id}`);
    } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); }
  };
  const catName = cats.data?.items.find((c) => c._id === f.category)?.name;
  const filled = [f.title, f.description, f.quantity, f.budget || f.minBudget, f.deliveryCity, f.category, f.brand, f.specs].filter(Boolean).length;

  return (
    <>
      <PageHeader eyebrow="Sourcing" title="Request a quotation" subtitle="Tell sellers what you need. The more detail you give, the sharper the offers." />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <form onSubmit={submit} className="rfq-form panel space-y-8 p-6 sm:p-8">
          <ol className="flex items-center gap-2" aria-label="Steps">{STEPS.map((t, i) => (
            <li key={t} className="flex flex-1 items-center gap-2">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${i + 1 < step ? 'bg-cobalt text-white' : i + 1 === step ? 'bg-cobalt-50 text-heading ring-2 ring-cobalt' : 'bg-ivory-200 text-ink-faint'}`} aria-current={i + 1 === step ? 'step' : undefined}>{i + 1 < step ? <Check size={13} /> : i + 1}</span>
              <span className={`hidden text-xs font-semibold sm:block ${i + 1 <= step ? 'text-heading' : 'text-ink-faint'}`}>{t}</span>
              {i < STEPS.length - 1 && <span className={`h-px flex-1 ${i + 1 < step ? 'bg-cobalt' : 'bg-line'}`} />}
            </li>))}</ol>
          {step === 1 && <Step n="01" t="Describe your product">
            <Field label="Request title"><input className="input text-base" required maxLength={160} placeholder="e.g. Dell laptop, i5, 16GB RAM" value={f.title} onChange={set('title')} /></Field>
            <Field label="Describe what you need" hint="Write in English, Urdu or Roman Urdu. Say what it is for and anything that matters to you."><textarea dir="auto" className="input" rows={4} required value={f.description} onChange={set('description')} placeholder="e.g. Office ke liye laptop chahiye, battery achi ho, warranty ke sath" /></Field>
            <AIFill text={`${f.title}\n${f.description}`.trim().slice(0, 2000)} onApply={(v) => setF((old) => ({ ...old, ...v }))} />
            <div role="group" aria-label="Category"><span className="label">Category</span>
              <div className="flex flex-wrap gap-2">
                {[{ _id: '', name: 'Not sure' }, ...(cats.data?.items || [])].map((c) => (
                  <button type="button" key={c._id} onClick={() => setF({ ...f, category: c._id })} className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition ${f.category === c._id ? 'border-cobalt bg-cobalt text-white' : 'border-line bg-pearl text-slate hover:border-line-strong'}`}>{c.path || c.name}</button>))}
              </div>
            </div>
          </Step>}
          {step === 2 && <Step n="02" t="Budget & specifications">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Preferred brand" hint="Optional"><input dir="auto" className="input" maxLength={80} placeholder="e.g. Dell, HP, any" value={f.brand} onChange={set('brand')} /></Field>
              <Field label="Condition"><select className="input" value={f.condition} onChange={set('condition')}><option value="any">Any condition</option><option value="new">New</option><option value="used">Used</option><option value="refurbished">Refurbished</option></select></Field>
            </div>
            <Field label="Specifications" hint="Optional · one per line, e.g. RAM: 16GB, Colour: black, Size: 15 inch"><textarea dir="auto" className="input" rows={3} maxLength={2000} value={f.specs} onChange={set('specs')} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Minimum budget (Rs)" hint="Optional · total for all units"><input className="input" type="number" min="0" value={f.minBudget} onChange={set('minBudget')} /></Field>
              <Field label="Maximum budget (Rs)" hint="Optional · total for all units"><input className="input" type="number" min="0" value={f.budget} onChange={set('budget')} /></Field>
              <Field label="Quantity"><input className="input" type="number" min="1" required value={f.quantity} onChange={set('quantity')} /></Field>
              <Field label="Delivery city"><input className="input" value={f.deliveryCity} onChange={set('deliveryCity')} /></Field>
            </div>
          </Step>}
          {step === 3 && <Step n="03" t="Reference image" sub="Optional · JPG, PNG or WebP up to 3 MB">
            {preview ? (
              <div className="relative h-48 w-full overflow-hidden rounded-2xl border border-line bg-ivory-200">
                <img src={preview} alt="Reference preview" className="h-full w-full object-contain" />
                <button type="button" onClick={() => setFile(null)} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-surface shadow-lift" aria-label="Remove image"><X size={15} /></button>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong bg-pearl px-6 py-10 text-center transition hover:border-cobalt hover:bg-cobalt-50/40">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface text-cobalt "><ImagePlus size={20} /></span>
                <span className="text-sm font-semibold text-heading">Click to upload a reference photo</span><span className="text-xs text-ink-faint">Helps sellers match exactly what you want</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} />
              </label>)}
          </Step>}
          {step === 4 && <Step n="04" t="Review and publish" sub="Check the details. Go back to change anything.">
            <dl className="divide-y divide-line rounded-xl border border-line text-sm">
              {[['Title', f.title], ['Description', f.description], ['Category', catName || 'Not sure'], ['Brand', f.brand || 'Any'], ['Condition', f.condition === 'any' ? 'Any condition' : f.condition[0].toUpperCase() + f.condition.slice(1)], ['Specifications', f.specs || '—'], ['Quantity', f.quantity], ['Budget', budgetRange({ minBudget: Number(f.minBudget) || 0, budget: Number(f.budget) || 0 })], ['Delivery city', f.deliveryCity || '—'], ['Reference image', file ? file.name : 'None']].map(([k, v]) => (
                <div key={k} className="grid grid-cols-[120px_1fr] gap-3 px-4 py-3"><dt className="text-ink-faint">{k}</dt><dd dir="auto" className="whitespace-pre-line break-words text-heading">{v}</dd></div>))}
            </dl>
          </Step>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
            {step > 1 ? <button type="button" className="btn-secondary" onClick={() => setStep(step - 1)}><ArrowLeft size={15} /> Back</button> : <p className="text-xs text-ink-faint">Step 1 of 4</p>}
            {step < 4 ? <button className="btn-primary px-6 py-3">{step === 3 && !file ? 'Skip' : 'Next'} <ArrowRight size={15} /></button>
              : <button className="btn-primary px-6 py-3" disabled={busy}>{busy ? 'Posting...' : 'Post request'}</button>}
          </div>
        </form>

        <aside className="rfq-preview lg:sticky lg:top-24 lg:self-start">
          <p className="mb-3 tnum text-[10.5px] uppercase tracking-[.16em] text-ink-faint">Live preview · what sellers see</p>
          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            <div className="relative h-40 bg-cobalt-50">
              {preview ? <img src={preview} alt="" className="h-full w-full object-cover opacity-90" /> : <div className="hairline-grid-dark grid h-full place-items-center text-cobalt-300"><Glyph name="request" size={40} /></div>}
              <span className="absolute left-4 top-4"><Badge status="open" /></span>
            </div>
            <div className="p-5">
              <p className="tnum text-[10px] uppercase tracking-[.06em] text-cobalt">{catName || 'Uncategorised'}</p>
              <p className="mt-1.5 font-serif text-2xl leading-tight text-heading">{f.title || 'Your request title'}</p>
              <p className="mt-2 line-clamp-3 text-sm text-slate">{f.description || 'Your description and specifications will appear here.'}</p>
              <div className="mt-4 grid grid-cols-3 divide-x divide-line rounded-xl border border-line bg-pearl text-center">
                <div className="p-3"><p className="tnum text-[9.5px] uppercase tracking-[.12em] text-ink-faint">Qty</p><p className="mt-0.5 text-sm font-semibold">{f.quantity || '—'}</p></div>
                <div className="p-3"><p className="tnum text-[9.5px] uppercase tracking-[.12em] text-ink-faint">Budget</p><p className="mt-0.5 truncate text-sm font-semibold">{budgetRange({ minBudget: Number(f.minBudget) || 0, budget: Number(f.budget) || 0 })}</p></div>
                <div className="p-3"><p className="tnum text-[9.5px] uppercase tracking-[.12em] text-ink-faint">City</p><p className="mt-0.5 flex items-center justify-center gap-1 truncate text-sm font-semibold"><MapPin size={11} />{f.deliveryCity || '—'}</p></div>
              </div>
            </div>
          </div>
          <div className="mt-4 rounded-2xl border border-line bg-pearl p-4">
            <div className="flex items-center justify-between text-xs"><span className="font-semibold text-heading">Request detail</span><span className="tnum text-ink-faint">{filled}/8</span></div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ivory-200"><div className="h-full rounded-full bg-cobalt transition-all duration-500" style={{ width: `${(filled / 8) * 100}%` }} /></div>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate"><Search size={12} /> Detailed requests receive more accurate offers.</p>
          </div>
        </aside>
      </div>
    </>
  );
}

const Step = ({ n, t, sub, children }) => (
  <section className="grid gap-4 sm:grid-cols-[56px_1fr]">
    <span className="tnum text-sm text-cobalt sm:pt-0.5">{n}</span>
    <div className="space-y-4"><div><h2 className="font-display text-lg font-semibold text-heading">{t}</h2>{sub && <p className="text-xs text-ink-faint">{sub}</p>}</div>{children}</div>
  </section>
);
