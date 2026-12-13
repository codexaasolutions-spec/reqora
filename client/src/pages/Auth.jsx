import { useState } from 'react';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight, AlertCircle, ShieldCheck, Star, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../lib/api';
import { Logo } from '../components/Brand';
import { Field } from '../components/ui';

// Sign-in: a frosted glass card floating over a dark stage of drifting turquoise light.
// The card tilts a little and a spotlight follows the pointer.
const CenterShell = ({ title, sub, eyebrow, children }) => {
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    e.currentTarget.style.setProperty('--mx', `${x * 100}%`); e.currentTarget.style.setProperty('--my', `${y * 100}%`);
    e.currentTarget.style.setProperty('--rx', `${(0.5 - y) * 5}deg`); e.currentTarget.style.setProperty('--ry', `${(x - 0.5) * 7}deg`);
  };
  const leave = (e) => { e.currentTarget.style.setProperty('--rx', '0deg'); e.currentTarget.style.setProperty('--ry', '0deg'); };
  return (
    <div className="auth-stage relative flex items-center justify-center overflow-hidden px-5 py-16 lg:min-h-[calc(100vh-64px)]">
      <span className="auth-blob auth-blob-1" /><span className="auth-blob auth-blob-2" /><span className="auth-blob auth-blob-3" />
      <span className="auth-grid" />
      {Array.from({ length: 14 }, (_, i) => <span key={i} className="auth-spark" style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.9) % 9}s`, animationDuration: `${9 + (i % 5) * 2}s` }} />)}
      <div className="relative w-full max-w-[440px]">
        <div className="glass-card" onMouseMove={move} onMouseLeave={leave}>
          <div className="relative">
            <div className="glass-in mb-7 flex justify-center" style={{ '--d': '.15s' }}><Logo tone="light" /></div>
            <div className="text-center">
              {eyebrow && <p className="glass-in mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-turquoise" style={{ '--d': '.25s' }}><span className="auth-pulse" />{eyebrow}</p>}
              <h1 className="glass-in text-[30px] font-bold leading-tight tracking-tight text-white" style={{ '--d': '.32s' }}>{title}</h1>
              <p className="glass-in mb-7 mt-2 text-white/60" style={{ '--d': '.4s' }}>{sub}</p>
            </div>
            <div className="glass-in" style={{ '--d': '.5s' }}>{children}</div>
          </div>
        </div>
        <p className="glass-in mt-6 flex items-center justify-center gap-2 text-xs text-white/50" style={{ '--d': '.7s' }}><ShieldCheck size={14} className="text-turquoise" />Encrypted sign-in. We never share your details.</p>
      </div>
    </div>
  );
};

const Shell = ({ title, sub, eyebrow, children, aside }) => (
  <div className="mx-auto grid max-w-7xl gap-10 px-5 py-10 lg:min-h-[calc(100vh-64px)] lg:grid-cols-[1fr_1.05fr] lg:px-8">
    <div className="flex items-center justify-center lg:order-2">
      <div className="w-full max-w-md">
        {eyebrow && <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-cobalt"><span className="h-1.5 w-1.5 rounded-full bg-cobalt" />{eyebrow}</p>}
        <h1 className="text-[32px] font-bold leading-tight tracking-tight">{title}</h1>
        <p className="mb-8 mt-2 text-slate">{sub}</p>
        {children}
        <p className="mt-6 flex items-center justify-center gap-2 text-xs text-ink-faint"><ShieldCheck size={14} className="text-cobalt" />Encrypted sign-in. We never share your details.</p>
      </div>
    </div>
    <aside className="auth-panel relative hidden overflow-hidden rounded-[28px] p-10 text-white lg:flex lg:flex-col">
      <Logo tone="light" />
      <div className="relative mt-auto">{aside}</div>
    </aside>
  </div>
);

// The live marketplace preview on the dark panel: one request and the offers it is getting.
const LivePreview = () => (
  <div className="relative mb-10 space-y-3">
    <div className="auth-card max-w-sm">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.12em] text-white/50"><span>Buyer request</span><span className="flex items-center gap-1.5 text-turquoise"><span className="auth-pulse" />Live</span></div>
      <p className="mt-2 text-[15px] font-semibold">Wireless headphones, noise cancelling</p>
      <p className="mt-1 text-sm text-white/60">Budget Rs 25,000 · Lahore</p>
    </div>
    {[['TechHub Store', 'Rs 22,500', '4.9', '1.2s'], ['Audio Point', 'Rs 23,900', '4.7', '2.4s']].map(([n, p, r, d], i) => (
      <div key={n} className="auth-card auth-offer ml-10 flex max-w-sm items-center justify-between" style={{ animationDelay: `${0.4 + i * 0.5}s` }}>
        <div><p className="text-sm font-semibold">{n}</p><p className="mt-0.5 flex items-center gap-1 text-xs text-white/55"><Star size={11} className="fill-turquoise text-turquoise" />{r} · offered</p></div>
        <span className="rounded-full bg-turquoise/15 px-3 py-1 text-sm font-semibold text-turquoise">{p}</span>
      </div>))}
  </div>
);

const Points = ({ items }) => (
  <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 text-sm text-white/70">
    {items.map((t) => <li key={t} className="flex items-center gap-2"><CheckCircle2 size={15} className="text-turquoise" />{t}</li>)}
  </ul>
);

const Password = ({ value, onChange, autoComplete }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input className="input pr-11" type={show ? 'text' : 'password'} required autoComplete={autoComplete} value={value} onChange={onChange} />
      <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-slate hover:bg-surface-2 hover:text-heading" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
    </div>
  );
};
const ErrorLine = ({ err }) => err ? <p className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700" role="alert"><AlertCircle size={15} />{err}</p> : null;

export function Login() {
  const { login } = useAuth(); const nav = useNavigate(); const loc = useLocation();
  const [f, setF] = useState({ email: '', password: '' }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const u = await login(f.email, f.password);
      const from = loc.state?.from; const back = from && (from.startsWith(`/${u.role}`) || (u.role === 'buyer' && (from === '/checkout' || from === '/cart' || from.startsWith('/products/')))); nav(back ? from : `/${u.role}`);
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <CenterShell eyebrow="Welcome back" title="Sign in to REQORA" sub="Pick up where you left off: your requests, offers and orders.">
      <form onSubmit={submit} className="space-y-5">
        <Field label="Email address"><input className="input" type="email" required autoComplete="email" placeholder="you@company.com" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password"><Password autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <ErrorLine err={err} />
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Signing in...' : <>Sign in <ArrowRight size={16} /></>}</button>
      </form>
      <p className="mt-7 border-t border-white/10 pt-6 text-center text-sm text-white/60">New to REQORA? <Link to="/register" className="font-semibold text-turquoise underline-offset-4 hover:underline">Create an account</Link></p>
    </CenterShell>
  );
}

const ROLES = [['buyer', 'request', 'Buyer', 'Request & compare'], ['seller', 'offers', 'Seller', 'List & respond'], ['supplier', 'source', 'Supplier', 'Source & fulfil']];

export function Register() {
  const { register } = useAuth(); const nav = useNavigate(); const [sp] = useSearchParams();
  const initial = ['buyer', 'seller', 'supplier'].includes(sp.get('role')) ? sp.get('role') : 'buyer';
  const [f, setF] = useState({ role: initial, name: '', email: '', phone: '', password: '', businessName: '', businessDescription: '', city: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const biz = f.role !== 'buyer';
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (f.password.length < 8) return setErr('Password must be at least 8 characters');
    setBusy(true);
    try { const u = await register(f); nav(`/${u.role}`); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  const strength = Math.min(4, [f.password.length >= 8, /[A-Z]/.test(f.password), /\d/.test(f.password), /[^A-Za-z0-9]/.test(f.password)].filter(Boolean).length);
  return (
    <Shell eyebrow="Join REQORA" title="Create your account" sub="Choose how you want to use REQORA. You can always create another account later."
      aside={<>
        <LivePreview />
        <p className="max-w-md text-[26px] font-bold leading-snug">Buyers post what they need. Sellers compete to supply it.</p>
        <p className="mt-3 max-w-md text-white/60">And when nobody stocks it, suppliers source it for you.</p>
        <Points items={['Free to join', 'Verified sellers', 'Secure payments', 'Live offers']} />
      </>}>
      <div className="mb-6 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Account type">
        {ROLES.map(([r, , t, s]) => (
          <button type="button" key={r} role="radio" aria-checked={f.role === r} onClick={() => setF({ ...f, role: r })}
            className={`rounded-lg border p-3 text-left transition-colors ${f.role === r ? 'border-cobalt bg-cobalt-50' : 'border-line bg-surface hover:border-line-strong'}`}>
            <span className="flex items-center justify-between"><span className="text-sm font-medium text-heading">{t}</span><span className={`h-3.5 w-3.5 rounded-full border ${f.role === r ? 'border-[4px] border-cobalt' : 'border-line-strong'}`} /></span>
            <span className="mt-1 block text-[11.5px] text-ink-faint">{s}</span>
          </button>))}
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><input className="input" required value={f.name} onChange={set('name')} /></Field>
          <Field label="Phone"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
        </div>
        <Field label="Email address"><input className="input" type="email" required autoComplete="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Password">
          <Password autoComplete="new-password" value={f.password} onChange={set('password')} />
          <span className="mt-2 flex gap-1" aria-hidden="true">{[0, 1, 2, 3].map((i) => <span key={i} className={`h-1 flex-1 rounded-full transition ${i < strength ? (strength >= 3 ? 'bg-emerald-500' : 'bg-brass') : 'bg-line'}`} />)}</span>
          <span className="mt-1.5 block text-xs text-ink-faint">At least 8 characters</span>
        </Field>
        {biz && <div className="space-y-4 rounded-lg border border-line bg-surface p-4">
          <p className="text-sm font-medium text-heading">Business details</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name"><input className="input" required value={f.businessName} onChange={set('businessName')} /></Field>
            <Field label="City"><input className="input" value={f.city} onChange={set('city')} /></Field>
          </div>
          <Field label="Business description"><textarea className="input" rows={2} value={f.businessDescription} onChange={set('businessDescription')} /></Field>
        </div>}
        <ErrorLine err={err} />
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Creating account...' : <>Create {f.role} account <ArrowRight size={16} /></>}</button>
      </form>
      <p className="mt-8 border-t border-line pt-6 text-center text-sm text-slate">Already registered? <Link to="/login" className="link">Sign in</Link></p>
    </Shell>
  );
}
