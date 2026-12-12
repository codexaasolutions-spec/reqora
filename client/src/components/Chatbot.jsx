import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Bot, X, Send, RotateCcw, Loader2, ArrowUpRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import api, { money, label } from '../lib/api';

const UNAVAILABLE = 'AI unavailable right now. Please use the links below or try again later.';

export default function Chatbot() {
  const { user } = useAuth();
  return <ChatSession key={user?._id || 'guest'} user={user} />;
}

function ChatSession({ user }) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const panel = useRef(null); const input = useRef(null); const launcher = useRef(null); const end = useRef(null); const active = useRef(null);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    (input.current || panel.current?.querySelector('button'))?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
      if (event.key !== 'Tab') return;
      const items = [...panel.current.querySelectorAll('button:not(:disabled), a[href], textarea:not(:disabled)')];
      const first = items[0]; const last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', onKey); (before?.isConnected ? before : launcher.current)?.focus(); };
  }, [open]);
  useEffect(() => { if (open) end.current?.scrollIntoView({ block: 'nearest' }); }, [messages, busy, open]);

  const send = async (message = draft) => {
    const text = message.trim();
    if (!text || text.length > 1200 || busy || !user) return;
    const controller = new AbortController(); active.current = controller;
    const history = messages.filter((m) => m.available !== false).slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }));
    setMessages((old) => [...old.slice(-18), { role: 'user', content: text }]); setDraft(''); setBusy(true);
    try {
      const { data } = await api.post('/ai/chat', { message: text, history, language: lang }, { signal: controller.signal, timeout: 10000 });
      setMessages((old) => [...old, { role: 'assistant', content: data.reply, products: data.products || [], orders: data.orders || [], available: data.available }]);
    } catch (error) {
      if (controller.signal.aborted) return;
      const key = error.response?.status === 429 ? 'Too many messages. Please wait a minute and try again.' : error.response?.status === 401 ? 'Sign in to use the AI assistant.' : UNAVAILABLE;
      setMessages((old) => [...old, { role: 'assistant', content: t(key), available: false }]);
    } finally {
      if (active.current === controller) { active.current = null; setBusy(false); }
    }
  };
  const reset = () => { active.current?.abort(); active.current = null; setBusy(false); setMessages([]); setDraft(''); input.current?.focus(); };
  const close = () => setOpen(false);
  const prompts = ['Help me find a product', 'How do I post a request?', 'Show my latest orders'];

  return createPortal(<>
    <button ref={launcher} type="button" onClick={() => setOpen(true)} className="chatbot-launcher" aria-label={t('Open AI assistant')} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? 'reqora-assistant' : undefined}><Bot size={23} /><span className="hidden sm:inline">{t('Ask REQORA')}</span></button>
    {open && <div className="fixed inset-0 z-[70]" dir={lang === 'ur' ? 'rtl' : 'ltr'}>
      <div className="absolute inset-0 bg-black/20" onClick={close} aria-hidden="true" />
      <section id="reqora-assistant" ref={panel} role="dialog" aria-modal="true" aria-labelledby="assistant-title" className="chatbot-panel">
        <header className="flex shrink-0 items-center gap-3 border-b border-line p-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-ai-light text-ai"><Bot size={22} /></span>
          <div className="min-w-0 flex-1"><h2 id="assistant-title" className="text-sm font-semibold">{t('REQORA assistant')}</h2><p className="mt-0.5 text-[11px] text-ink-faint">{t('English, Urdu or Roman Urdu')}</p></div>
          <button className="btn-ghost p-2" type="button" onClick={reset} aria-label={t('Clear conversation')} title={t('Clear conversation')}><RotateCcw size={16} /></button>
          <button className="btn-ghost p-2" type="button" onClick={close} aria-label={t('Close assistant')}><X size={18} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4" role="log" aria-live="polite" aria-relevant="additions" aria-label={t('Assistant conversation')}>
          {!messages.length && <div className="py-4">
            <h3 className="text-xl">{t('How can I help?')}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate">{t('Find products, prepare requests and check your own orders.')}</p>
            <p className="mt-3 text-xs leading-relaxed text-ink-faint">{t('Messages are sent to the configured AI provider. Do not share passwords or payment details.')}</p>
            {!user ? <Link onClick={close} to="/login" className="btn-primary mt-5 w-full">{t('Sign in to use the AI assistant.')}</Link> : <div className="mt-5 grid gap-2">{prompts.map((prompt) => <button key={prompt} type="button" onClick={() => send(t(prompt))} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-3 text-start text-xs text-heading hover:border-ai">{t(prompt)}<ArrowUpRight size={14} className="shrink-0 text-ai" /></button>)}</div>}
          </div>}
          {messages.map((message, i) => <div key={i} className={`mb-4 flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[92%] rounded-xl p-3 text-sm ${message.role === 'user' ? 'bg-ai text-white' : 'border border-line bg-surface-2 text-ink'}`}>
              <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">{message.content}</p>
              {message.products?.map((product) => <Link key={product.id} to={product.link} onClick={close} className="mt-3 block rounded-lg border border-line bg-surface p-3 hover:border-ai"><p className="text-xs font-medium text-heading" dir="auto">{product.name}</p><p className="mt-1 text-sm font-semibold text-ai">{money(product.price)}</p><p className="mt-1 text-xs text-slate">{t('Stock')}: {product.stock}</p></Link>)}
              {message.orders?.map((order) => <Link key={order.id} to={order.link} onClick={close} className="mt-3 block rounded-lg border border-line bg-surface p-3 hover:border-ai"><p className="text-xs font-semibold text-heading">{order.orderNumber}</p><p className="mt-1 text-xs text-slate">{t('Order status')}: {t(label(order.status))}</p><p className="mt-1 text-xs text-slate">{t('Payment status')}: {t(label(order.paymentStatus))}</p><p className="mt-1 text-sm font-semibold text-ai">{money(order.total)}</p></Link>)}
            </div>
          </div>)}
          {busy && <p className="flex items-center gap-2 text-xs text-ink-faint" role="status"><Loader2 size={14} className="animate-spin" />{t('Thinking...')}</p>}
          <div ref={end} />
        </div>
        <footer className="shrink-0 border-t border-line bg-surface p-4">
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-xs"><Link to="/products" onClick={close} className="link">{t('Browse products')}</Link><Link to={user?.role === 'buyer' ? '/buyer/requests/new' : '/how-it-works'} onClick={close} className="link">{t('Request guidance')}</Link>{user && <Link to={`/${user.role}/orders`} onClick={close} className="link">{t('Orders')}</Link>}</div>
          {user && <form onSubmit={(event) => { event.preventDefault(); send(); }} className="flex items-end gap-2">
            <textarea ref={input} value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1200} rows={2} className="input min-h-0 resize-none" placeholder={t('Ask about REQORA...')} aria-label={t('Message the assistant')} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); } }} />
            <button disabled={busy || !draft.trim()} type="submit" className="btn bg-ai px-3 text-white hover:bg-ai-dark" aria-label={t('Send message')}><Send size={18} /></button>
          </form>}
          <p className="mt-2 text-[10px] leading-relaxed text-ink-faint">{t('AI can make mistakes. Verify details on the product or order page.')}</p>
        </footer>
      </section>
    </div>}
  </>, document.body);
}
