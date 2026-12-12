import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Camera, Tag, Layers } from 'lucide-react';
import api, { img, money } from '../lib/api';

// Header search with suggestions while typing (products, categories, brands) and a link to photo search.
export default function SearchBox() {
  const nav = useNavigate();
  const [q, setQ] = useState(''); const [data, setData] = useState(null); const [open, setOpen] = useState(false); const [at, setAt] = useState(-1);
  const box = useRef(null);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setData(null); return undefined; }
    const t = setTimeout(() => api.get('/products/suggest', { params: { q: term }, silent: true }).then((r) => { setData(r.data); setAt(-1); }).catch(() => {}), 200);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const off = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', off); return () => document.removeEventListener('mousedown', off);
  }, []);
  const rows = data ? [
    ...data.products.map((p) => ({ key: `p${p._id}`, to: `/products/${p._id}`, p })),
    ...data.categories.map((c) => ({ key: `c${c._id}`, to: `/products?category=${c._id}`, icon: Layers, text: c.name, sub: 'Category' })),
    ...data.brands.map((b) => ({ key: `b${b}`, to: `/products?brand=${encodeURIComponent(b)}`, icon: Tag, text: b, sub: 'Brand' })),
  ] : [];
  const go = (to) => { setOpen(false); setQ(''); nav(to); };
  const submit = (e) => { e.preventDefault(); if (at >= 0 && rows[at]) return go(rows[at].to); go(`/products${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`); };
  const key = (e) => {
    if (!rows.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt((at + 1) % rows.length); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setAt((at - 1 + rows.length) % rows.length); }
    if (e.key === 'Escape') setOpen(false);
  };
  const show = open && q.trim().length >= 2 && data;
  return (
    <div ref={box} className="relative">
      <form role="search" onSubmit={submit} className="lux-header-search">
        <button className="grid shrink-0 place-items-center text-ink-faint transition-colors hover:text-heading" aria-label="Submit marketplace search"><Search size={16} /></button>
        <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={key} aria-label="Search marketplace" placeholder="Search" autoComplete="off"
          role="combobox" aria-expanded={!!show} aria-controls="search-suggestions" aria-activedescendant={at >= 0 && rows[at] ? `sg-${rows[at].key}` : undefined}
          className="min-w-0 flex-1 bg-transparent py-2 text-[13.5px] text-heading outline-none placeholder:text-ink-faint" />
        <Link to="/image-search" className="grid shrink-0 place-items-center text-ink-faint transition-colors hover:text-heading" aria-label="Search by photo" title="Search by photo"><Camera size={16} /></Link>
      </form>
      {show && (
        <ul id="search-suggestions" role="listbox" className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] min-w-[300px] overflow-auto rounded-xl border border-line bg-white py-1.5 shadow-lg">
          {rows.length === 0 && <li className="px-4 py-3 text-sm text-slate">No matches. Press Enter to search, or <Link to={`/buyer/requests/new?title=${encodeURIComponent(q.trim())}`} onClick={() => setOpen(false)} className="font-medium text-cobalt-700 hover:underline">post a request</Link>.</li>}
          {rows.map((r, i) => (
            <li key={r.key} id={`sg-${r.key}`} role="option" aria-selected={i === at}>
              <button type="button" onMouseEnter={() => setAt(i)} onClick={() => go(r.to)} className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm ${i === at ? 'bg-surface-2' : ''}`}>
                {r.p ? <>
                  <span className="h-9 w-9 shrink-0 overflow-hidden rounded-md bg-surface-2">{r.p.image && <img src={img(r.p.image, 80, '1:1')} alt="" className="h-full w-full object-cover" />}</span>
                  <span className="min-w-0 flex-1 truncate text-heading">{r.p.name}</span><span className="tnum shrink-0 text-xs text-slate">{money(r.p.price)}</span>
                </> : <>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-surface-2 text-ink-faint"><r.icon size={15} /></span>
                  <span className="min-w-0 flex-1 truncate text-heading">{r.text}</span><span className="shrink-0 text-xs text-ink-faint">{r.sub}</span>
                </>}
              </button>
            </li>))}
        </ul>)}
    </div>
  );
}
