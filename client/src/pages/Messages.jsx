import { useEffect, useRef, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ImagePlus, Send, Search, MessageSquare, Package, Tag, ShoppingBag, X, AlertCircle, Clock, Check, CheckCheck, RotateCw } from 'lucide-react';
import api, { errMsg, img } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../lib/realtime';
import { PageHeader, Empty, Loading, ErrorBox } from '../components/ui';

const CTX_ICON = { product: Package, offer: Tag, sourcing: Tag, order: ShoppingBag };
const time = (d) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const nameOf = (u) => u?.businessName || u?.name || 'User';
const ago = (d) => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : time(d); };
const presenceText = (u) => (u?.online ? 'Online' : u?.lastSeen ? `Last seen ${ago(u.lastSeen)}` : 'Offline');
const Dot = ({ on }) => <span className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white ${on ? 'bg-emerald-500' : 'bg-line-strong'}`} aria-hidden="true" />;
// Live presence changes for people you chat with: { [userId]: { online, lastSeen } }.
function usePresence() {
  const [map, setMap] = useState({});
  useRealtime('presence', (p) => setMap((m) => ({ ...m, [p.user]: { online: p.online, lastSeen: p.lastSeen } })));
  return (u) => (u ? { ...u, ...(map[String(u._id)] || {}) } : u);
}

// Starts (or reopens) a conversation linked to a product, offer, supplier offer or order, then opens it.
export function useStartChat() {
  const nav = useNavigate(); const { user } = useAuth();
  return async (kind, id) => {
    const { data } = await api.post('/chats', { kind, id });
    nav(`/${user.role}/messages/${data.conversation._id}`);
  };
}

function contextLink(c, role) {
  if (!c) return null;
  if (c.kind === 'product') return `/products/${c.ref}`;
  if (c.kind === 'order') return `/${role}/orders/${c.ref}`;
  if (c.link) return role === 'seller' && c.kind === 'sourcing' ? `/seller/escalations/${c.link}` : `/${role}/requests/${c.link}`;
  return null;
}

export default function Messages() {
  const { id } = useParams(); const { user } = useAuth(); const nav = useNavigate();
  const [list, setList] = useState(null); const [err, setErr] = useState(''); const [q, setQ] = useState('');
  const loadList = useCallback(() => api.get('/chats', { silent: true }).then((r) => { setList(r.data.items); setErr(''); }).catch((e) => setErr(errMsg(e))), []);
  // Live updates arrive over the socket; a slow poll is kept as a fallback if the socket drops.
  useEffect(() => { loadList(); const t = setInterval(loadList, 30000); return () => clearInterval(t); }, [loadList]);
  useRealtime('message', () => loadList());
  const live = usePresence();
  const shown = (list || []).filter((c) => !q || `${nameOf(c.other)} ${c.context?.title || ''}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader eyebrow="Inbox" title="Messages" subtitle="Conversations linked to your products, offers and orders." />
      <div className="panel grid h-[calc(100vh-260px)] min-h-[480px] overflow-hidden md:grid-cols-[300px_1fr]">
        <div className={`flex min-h-0 flex-col border-r border-line ${id ? 'hidden md:flex' : 'flex'}`}>
          <div className="border-b border-line p-3"><div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" /><input className="input py-2 pl-9" placeholder="Search conversations" aria-label="Search conversations" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {err && <div className="p-3"><ErrorBox message={err} onRetry={loadList} /></div>}
            {!list && !err && <div className="p-3"><Loading rows={3} /></div>}
            {list && !shown.length && <p className="p-6 text-center text-sm text-slate">{list.length ? 'No conversations match.' : 'No conversations yet. Start one from a product, an offer or an order.'}</p>}
            {shown.map((c) => {
              const Icon = CTX_ICON[c.context?.kind] || MessageSquare;
              return (
                <Link key={c._id} to={`/${user.role}/messages/${c._id}`} className={`flex gap-3 border-b border-line px-4 py-3 transition-colors hover:bg-surface-2 ${c._id === id ? 'bg-cobalt-50/60' : ''}`}>
                  <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-3 text-[12px] font-semibold text-heading">{nameOf(c.other).slice(0, 2).toUpperCase()}<Dot on={live(c.other)?.online} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium text-heading">{nameOf(c.other)}</span><span className="shrink-0 text-[11px] text-ink-faint">{time(c.lastAt)}</span></span>
                    <span className="flex items-center gap-1 truncate text-[12px] text-ink-faint"><Icon size={11} />{c.context?.title}</span>
                    <span className="flex items-center justify-between gap-2"><span className="truncate text-[13px] text-slate">{c.lastText || 'No messages yet'}</span>{c.unread > 0 && <span className="tnum rounded-full bg-cobalt px-1.5 text-[11px] font-medium text-white">{c.unread}</span>}</span>
                  </span>
                </Link>);
            })}
          </div>
        </div>
        <div className={`min-h-0 ${id ? 'flex' : 'hidden md:flex'} flex-col`}>
          {id ? <Thread key={id} id={id} live={live} onBack={() => nav(`/${user.role}/messages`)} onSent={loadList} /> : <div className="m-auto p-6"><Empty title="Select a conversation" hint="Messages are limited to people linked through a product, offer or order." /></div>}
        </div>
      </div>
    </>
  );
}

function Thread({ id, live, onBack, onSent }) {
  const { user } = useAuth();
  const [conv, setConv] = useState(null); const [msgs, setMsgs] = useState([]); const [err, setErr] = useState('');
  const [text, setText] = useState(''); const [file, setFile] = useState(null); const [preview, setPreview] = useState('');
  const [failed, setFailed] = useState(null);
  const end = useRef(null); const last = useRef(null);

  const load = useCallback(async (initial) => {
    try {
      const { data } = await api.get(`/chats/${id}`, { silent: true, params: !initial && last.current ? { after: last.current } : {} });
      setConv(data.conversation); setErr('');
      if (data.messages.length) {
        last.current = data.messages[data.messages.length - 1].createdAt;
        setMsgs((m) => (initial ? data.messages : [...m, ...data.messages.filter((x) => !m.some((y) => y._id === x._id))]));
      }
    } catch (e) { setErr(errMsg(e)); }
  }, [id]);
  useEffect(() => { load(true); const t = setInterval(() => load(false), 20000); return () => clearInterval(t); }, [load]);
  // New message in this conversation: fetch it (which also marks it read).
  useRealtime('message', (p) => { if (p.conversation === id) load(false); });
  // The other person opened the chat: my messages are now seen.
  useRealtime('read', (p) => { if (p.conversation === id) setMsgs((m) => m.map((x) => (String(x.sender) === String(user._id) ? { ...x, read: true } : x))); });
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);
  useEffect(() => { if (!file) { setPreview(''); return undefined; } const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u); }, [file]);

  const pickFile = (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 3 * 1024 * 1024) { setFailed('Only JPG, PNG or WebP images up to 3 MB can be attached.'); return; }
    setFailed(null); setFile(f);
  };
  // Messages show at once as "Sending"; they become "Sent" (or "Failed" with Retry) when the server answers.
  const deliver = async (tmp) => {
    setMsgs((m) => m.map((x) => (x._id === tmp._id ? { ...x, state: 'sending' } : x)));
    try {
      const fd = new FormData(); if (tmp.text) fd.append('text', tmp.text); if (tmp.file) fd.append('image', tmp.file);
      const { data } = await api.post(`/chats/${id}/messages`, fd, { silent: true });
      setMsgs((m) => { const rest = m.filter((x) => x._id !== data.message._id); return rest.map((x) => (x._id === tmp._id ? data.message : x)); });
      last.current = data.message.createdAt; onSent();
      if (tmp.localImage) URL.revokeObjectURL(tmp.localImage);
    } catch (x) { setMsgs((m) => m.map((y) => (y._id === tmp._id ? { ...y, state: 'failed', error: errMsg(x) } : y))); }
  };
  const send = (e) => {
    e?.preventDefault();
    if (!text.trim() && !file) return;
    setFailed(null);
    const tmp = { _id: `tmp-${Date.now()}`, sender: user._id, text: text.trim(), file, localImage: file ? URL.createObjectURL(file) : null, createdAt: new Date().toISOString(), state: 'sending' };
    setMsgs((m) => [...m, tmp]); setText(''); setFile(null);
    deliver(tmp);
  };
  const discard = (tmp) => { setMsgs((m) => m.filter((x) => x._id !== tmp._id)); if (tmp.localImage) URL.revokeObjectURL(tmp.localImage); };

  if (err && !conv) return <div className="p-4"><ErrorBox message={err} onRetry={() => load(true)} /></div>;
  if (!conv) return <div className="p-4"><Loading rows={3} /></div>;
  const link = contextLink(conv.context, user.role); const Icon = CTX_ICON[conv.context?.kind] || MessageSquare;
  const other = live(conv.other);
  return (
    <>
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <button className="grid h-9 w-9 place-items-center rounded-lg border border-line md:hidden" onClick={onBack} aria-label="Back to conversations"><ArrowLeft size={16} /></button>
        <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-3 text-[11px] font-semibold text-heading">{nameOf(other).slice(0, 2).toUpperCase()}<Dot on={other?.online} /></span>
        <div className="min-w-0 flex-1"><p className="truncate font-medium text-heading">{nameOf(other)} <span className="text-xs font-normal capitalize text-ink-faint">· {other?.role}</span> <span className={`text-xs font-normal ${other?.online ? 'text-emerald-700' : 'text-ink-faint'}`}>· {presenceText(other)}</span></p>
          {link ? <Link to={link} className="flex items-center gap-1 truncate text-xs text-cobalt-300 hover:underline"><Icon size={12} />{conv.context?.title}</Link> : <p className="truncate text-xs text-ink-faint">{conv.context?.title}</p>}</div>
      </div>
      {err && <p className="flex items-center gap-1.5 bg-brass-light px-4 py-2 text-xs text-brass-dark"><AlertCircle size={13} /> Connection problem. Retrying…</p>}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-surface-2/40 px-4 py-4">
        {!msgs.length && <p className="py-10 text-center text-sm text-slate">Say hello. Keep payments and personal details on the platform.</p>}
        {msgs.map((m) => {
          const mine = String(m.sender) === String(user._id);
          const status = m.state === 'sending' ? <><Clock size={11} /> Sending</> : m.state === 'failed' ? <><AlertCircle size={11} /> Failed</> : m.read ? <><CheckCheck size={12} /> Seen</> : <><Check size={12} /> Sent</>;
          return (
            <div key={m._id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
              <div dir="auto" className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${mine ? `rounded-br-md text-white ${m.state === 'failed' ? 'bg-rose-600' : m.state === 'sending' ? 'bg-cobalt/70' : 'bg-cobalt'}` : 'rounded-bl-md border border-line bg-surface text-heading'}`}>
                {(m.image || m.localImage) && (m.localImage ? <img src={m.localImage} alt="Attachment" className="mb-1.5 max-h-60 rounded-lg" /> : <a href={img(m.image, 1600)} target="_blank" rel="noreferrer"><img src={img(m.image, 600)} alt="Attachment" className="mb-1.5 max-h-60 rounded-lg" /></a>)}
                {m.text && <p className="whitespace-pre-line break-words">{m.text}</p>}
                <p className={`mt-1 flex items-center justify-end gap-1 text-[10.5px] ${mine ? 'text-white/75' : 'text-ink-faint'}`}>{time(m.createdAt)}{mine && <> · {status}</>}</p>
              </div>
              {m.state === 'failed' && <p className="mt-1 flex items-center gap-2 text-[11px] text-rose-700">{m.error} <button type="button" className="inline-flex items-center gap-1 font-semibold hover:underline" onClick={() => deliver(m)}><RotateCw size={11} /> Retry</button><button type="button" className="font-semibold hover:underline" onClick={() => discard(m)}>Delete</button></p>}
            </div>);
        })}
        <div ref={end} />
      </div>
      {failed && <p className="flex items-center gap-1.5 border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700"><AlertCircle size={13} />{failed}</p>}
      {preview && <div className="flex items-center gap-3 border-t border-line px-4 py-2"><img src={preview} alt="" className="h-14 w-14 rounded-lg object-cover" /><button className="text-xs text-rose-700" onClick={() => setFile(null)}><X size={13} className="inline" /> Remove</button></div>}
      <form onSubmit={send} className="flex items-end gap-2 border-t border-line p-3">
        <label className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-line text-slate hover:text-heading" aria-label="Attach image"><ImagePlus size={18} /><input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={pickFile} /></label>
        <textarea dir="auto" rows={1} className="input min-h-[44px] flex-1 resize-none" placeholder="Write a message" aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e); }} />
        <button className="btn-primary h-11" disabled={!text.trim() && !file} aria-label="Send"><Send size={16} /><span className="hidden sm:inline">Send</span></button>
      </form>
    </>
  );
}
