import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, matchPath } from 'react-router-dom';
import { Bot, X, Minus, Send, ArrowUpRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import api from '../lib/api';

// Floating REQORA Assistant. Answers come from the server, which only states facts returned by database tools.
const KEY = 'reqora_assistant';
const UNAVAILABLE = 'The assistant is unavailable right now. You can search products or post a request.';
const CHIPS = ['Help me find a product', 'Help me write a request', 'Track my order', 'How does REQORA work?', 'Help me compare offers'];
const load = () => { try { const v = JSON.parse(sessionStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };

export default function Assistant() {
  const { user } = useAuth();
  // A new account starts a new conversation.
  return <AssistantSession key={user?._id || 'guest'} />;
}

function AssistantSession() {
  const { t, lang } = useLang();
  const nav = useNavigate(); const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(load);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const panel = useRef(null); const input = useRef(null); const launcher = useRef(null); const end = useRef(null); const active = useRef(null);

  useEffect(() => { sessionStorage.setItem(KEY, JSON.stringify(messages.slice(-30))); }, [messages]);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => { if (open) end.current?.scrollIntoView({ block: 'nearest' }); }, [messages, busy, open]);
  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    input.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false); return; }
      if (e.key !== 'Tab' || !panel.current) return;
      const items = [...panel.current.querySelectorAll('button:not(:disabled), textarea:not(:disabled), a[href]')];
      const first = items[0]; const last = items.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); (before?.isConnected ? before : launcher.current)?.focus(); };
  }, [open]);

  const send = async (text = draft) => {
    const content = text.trim().slice(0, 1000);
    if (!content || busy) return;
    const next = [...messages, { role: 'user', content }];
    setMessages(next); setDraft(''); setBusy(true);
    const controller = new AbortController(); active.current = controller;
    try {
      const history = next.filter((m) => !m.failed).slice(-12).map(({ role, content: c }) => ({ role, content: c.slice(0, 1000) }));
      const { data } = await api.post('/ai/chat', { messages: history }, { signal: controller.signal, timeout: 30000 });
      setMessages((old) => [...old, { role: 'assistant', content: data.reply, links: data.links || [], failed: data.available === false }]);
    } catch (e) {
      if (controller.signal.aborted) return;
      const msg = e.response?.status === 429 ? 'Too many messages. Please wait a few minutes and try again.' : UNAVAILABLE;
      setMessages((old) => [...old, { role: 'assistant', content: t(msg), links: [{ label: 'Search products', url: '/products' }, { label: 'Post a request', url: '/buyer/requests/new' }], failed: true }]);
    } finally {
      if (active.current === controller) { active.current = null; setBusy(false); }
    }
  };
  const go = (url) => { if (window.matchMedia('(max-width: 639px)').matches) setOpen(false); nav(url); };
  const endChat = () => { active.current?.abort(); active.current = null; setBusy(false); setMessages([]); setDraft(''); setOpen(false); };

  // Stay clear of the phone tab bar and the product page's sticky "Buy now" bar.
  const onProduct = !!matchPath('/products/:id', pathname);
  const lift = onProduct ? 'bottom-36' : 'bottom-20';

  return <>
    {!open && <button ref={launcher} type="button" onClick={() => setOpen(true)} aria-label={t('Open REQORA Assistant')} aria-haspopup="dialog"
      className={`fixed end-4 ${lift} z-40 grid h-14 w-14 place-items-center rounded-full bg-ai text-white shadow-lg shadow-ai/30 transition hover:bg-ai-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ai lg:bottom-6 lg:end-6`}>
      <Bot size={24} />{messages.length > 0 && <span className="absolute end-1 top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-400" aria-hidden="true" />}
    </button>}
    {open && <section ref={panel} role="dialog" aria-modal="true" aria-labelledby="assistant-title" dir={lang === 'ur' ? 'rtl' : 'ltr'}
      className="fixed inset-x-0 bottom-0 z-[60] flex h-[85dvh] flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-2xl sm:inset-x-auto sm:bottom-20 sm:end-4 sm:h-[600px] sm:max-h-[calc(100dvh-6rem)] sm:w-[400px] sm:rounded-2xl lg:bottom-6 lg:end-6">
      <header className="flex shrink-0 items-center gap-3 border-b border-line bg-ai px-4 py-3 text-white">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15"><Bot size={20} /></span>
        <div className="min-w-0 flex-1"><h2 id="assistant-title" className="text-sm font-semibold text-white">{t('REQORA Assistant')}</h2><p className="text-[11px] text-white/75">{t('English, Urdu or Roman Urdu')}</p></div>
        <button type="button" onClick={() => setOpen(false)} className="rounded-md p-1.5 hover:bg-white/15" aria-label={t('Minimise assistant')} title={t('Minimise assistant')}><Minus size={18} /></button>
        <button type="button" onClick={endChat} className="rounded-md p-1.5 hover:bg-white/15" aria-label={t('Close and clear chat')} title={t('Close and clear chat')}><X size={18} /></button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4" role="log" aria-live="polite" aria-relevant="additions" aria-label={t('Assistant conversation')}>
        <Bubble>{t('Hi! I can find products, help you write a request, track your orders and explain how REQORA works. How can I help?')}</Bubble>
        {!messages.length && <div className="mb-4 flex flex-wrap gap-2">{CHIPS.map((c) => <button key={c} type="button" onClick={() => send(t(c))} className="rounded-full border border-ai/40 bg-ai-light/40 px-3 py-1.5 text-xs font-medium text-ai-dark hover:bg-ai-light">{t(c)}</button>)}</div>}
        {messages.map((m, i) => m.role === 'user'
          ? <div key={i} className="mb-3 flex justify-end"><p dir="auto" className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-ee-sm bg-ai px-3 py-2 text-sm text-white">{m.content}</p></div>
          : <Bubble key={i}>{m.content}{m.links?.length > 0 && <span className="mt-2 flex flex-col gap-1.5">{m.links.map((l) => <button key={l.url} type="button" onClick={() => go(l.url)} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-start text-xs font-medium text-heading hover:border-ai"><span dir="auto" className="truncate">{t(l.label)}</span><ArrowUpRight size={14} className="shrink-0 text-ai rtl-flip" /></button>)}</span>}</Bubble>)}
        {busy && <div className="mb-3 flex" role="status" aria-label={t('Assistant is typing')}><span className="flex gap-1 rounded-2xl rounded-es-sm bg-surface-2 px-3 py-3">{[0, 150, 300].map((d) => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-faint" style={{ animationDelay: `${d}ms` }} />)}</span></div>}
        <div ref={end} />
      </div>

      <footer className="shrink-0 border-t border-line p-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2">
          <textarea ref={input} dir="auto" rows={1} maxLength={1000} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('Type your message…')} aria-label={t('Message the assistant')}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
            className="input max-h-28 min-h-[42px] resize-none py-2.5" />
          <button type="submit" disabled={busy || !draft.trim()} className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-lg bg-ai text-white hover:bg-ai-dark disabled:opacity-40" aria-label={t('Send message')}><Send size={17} className="rtl-flip" /></button>
        </form>
        <p className="mt-2 text-[10.5px] text-ink-faint">{t('AI can make mistakes. Check details on the product or order page.')}</p>
      </footer>
    </section>}
  </>;
}

function Bubble({ children }) {
  return <div className="mb-3 flex"><div dir="auto" className="max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-es-sm bg-surface-2 px-3 py-2 text-sm text-ink">{children}</div></div>;
}
