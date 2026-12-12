import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ImagePlus, Info, X } from 'lucide-react';
import api, { img, money, errMsg } from '../lib/api';

// Photo search without AI: it compares colours and overall layout of the photo with product photos.
// It does not recognise objects, so results are "looks similar", not "is the same product".
const SIZE = 32;
function load(src, cross) {
  return new Promise((resolve, reject) => {
    const im = new Image(); if (cross) im.crossOrigin = 'anonymous';
    im.onload = () => resolve(im); im.onerror = reject; im.src = src;
  });
}
function features(im) {
  const c = document.createElement('canvas'); c.width = SIZE; c.height = SIZE;
  const g = c.getContext('2d', { willReadFrequently: true });
  // Centre square crop so shapes line up the same way as the square product thumbnails.
  const s = Math.min(im.naturalWidth || im.width, im.naturalHeight || im.height);
  g.drawImage(im, ((im.naturalWidth || im.width) - s) / 2, ((im.naturalHeight || im.height) - s) / 2, s, s, 0, 0, SIZE, SIZE);
  const px = g.getImageData(0, 0, SIZE, SIZE).data; // throws on a cross-origin image without CORS
  const hist = new Float32Array(64); const gray = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const r = px[i * 4], gg = px[i * 4 + 1], b = px[i * 4 + 2];
    hist[(r >> 6) * 16 + (gg >> 6) * 4 + (b >> 6)] += 1 / (SIZE * SIZE);
    gray[i] = 0.299 * r + 0.587 * gg + 0.114 * b;
  }
  // Difference hash on a 9x8 grid of averaged cells.
  const cell = (x, y) => { let t = 0; const w = SIZE / 9, h = SIZE / 8; let n = 0; for (let yy = Math.floor(y * h); yy < Math.floor((y + 1) * h); yy += 1) for (let xx = Math.floor(x * w); xx < Math.floor((x + 1) * w); xx += 1) { t += gray[yy * SIZE + xx]; n += 1; } return t / (n || 1); };
  const bits = []; for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) bits.push(cell(x, y) > cell(x + 1, y));
  return { hist, bits };
}
function similarity(a, b) {
  let inter = 0; for (let i = 0; i < 64; i += 1) inter += Math.min(a.hist[i], b.hist[i]);
  let same = 0; for (let i = 0; i < 64; i += 1) if (a.bits[i] === b.bits[i]) same += 1;
  return 0.6 * inter + 0.4 * (same / 64);
}

export default function ImageSearch() {
  const [file, setFile] = useState(null); const [preview, setPreview] = useState('');
  const [state, setState] = useState('idle'); const [results, setResults] = useState([]); const [error, setError] = useState('');
  useEffect(() => { if (!file) { setPreview(''); return undefined; } const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u); }, [file]);
  const pick = (e) => {
    const x = e.target.files[0]; e.target.value = '';
    if (!x) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(x.type) || x.size > 8 * 1024 * 1024) { setError('Use a JPG, PNG or WebP photo up to 8 MB.'); return; }
    setError(''); setResults([]); setState('idle'); setFile(x);
  };
  useEffect(() => {
    if (!preview) return undefined;
    let stop = false;
    (async () => {
      setState('working');
      try {
        const mine = features(await load(preview, false));
        const { data } = await api.get('/products/visual');
        const scored = [];
        // Compare in small batches so the page stays responsive.
        for (let i = 0; i < data.items.length && !stop; i += 12) {
          const batch = await Promise.all(data.items.slice(i, i + 12).map(async (p) => {
            try { return { p, s: similarity(mine, features(await load(img(p.image, 96, '1:1'), true))) }; } catch { return null; }
          }));
          scored.push(...batch.filter(Boolean));
        }
        if (stop) return;
        setResults(scored.sort((a, b) => b.s - a.s).slice(0, 12)); setState('done');
      } catch (x) { if (!stop) { setError(errMsg(x)); setState('idle'); } }
    })();
    return () => { stop = true; };
  }, [preview]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 lg:px-8">
      <h1 className="text-[30px] leading-tight sm:text-[36px]">Search by photo</h1>
      <p className="mt-2 max-w-2xl text-slate">Upload a photo and we show products whose photos look similar in colour and shape.</p>
      <p className="mt-3 flex max-w-2xl items-start gap-2 rounded-lg bg-surface-2 p-3 text-sm text-slate"><Info size={16} className="mt-0.5 shrink-0" />This compares how photos look. It does not recognise what the item is, so check each result. If nothing matches, post a request with your photo.</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[280px_1fr]">
        <div>
          {preview ? (
            <div className="relative aspect-square overflow-hidden rounded-2xl border border-line bg-surface-2">
              <img src={preview} alt="Your photo" className="h-full w-full object-contain" />
              <button type="button" onClick={() => { setFile(null); setResults([]); setState('idle'); }} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white shadow" aria-label="Remove photo"><X size={15} /></button>
            </div>
          ) : (
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line-strong bg-surface-2 p-6 text-center transition hover:border-cobalt">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-white text-cobalt"><Camera size={22} /></span>
              <span className="text-sm font-semibold text-heading">Upload or take a photo</span><span className="text-xs text-ink-faint">JPG, PNG or WebP</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={pick} />
            </label>)}
          {preview && <label className="btn-secondary mt-3 w-full cursor-pointer"><ImagePlus size={15} /> Try another photo<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} /></label>}
          {error && <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        </div>
        <div>
          {state === 'idle' && !preview && <p className="text-sm text-slate">Results appear here.</p>}
          {state === 'working' && <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton aspect-square rounded-xl" />)}</div>}
          {state === 'done' && (results.length ? (
            <>
              <p className="mb-4 text-sm text-slate">Closest looking products</p>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{results.map(({ p }) => (
                <Link key={p._id} to={`/products/${p._id}`} className="group">
                  <div className="aspect-square overflow-hidden rounded-xl bg-surface-2"><img src={img(p.image, 400, '1:1')} alt={p.name} className="h-full w-full object-cover transition group-hover:scale-105" /></div>
                  <p className="mt-2 line-clamp-2 text-sm font-medium text-heading">{p.name}</p><p className="tnum text-sm text-slate">{money(p.price)}</p>
                </Link>))}</div>
            </>
          ) : <p className="text-sm text-slate">No products to compare with yet.</p>)}
          {state === 'done' && <div className="mt-8 rounded-xl border border-line p-5"><p className="font-medium text-heading">Not what you wanted?</p><p className="mt-1 text-sm text-slate">Post a request and attach your photo. Sellers will send offers.</p><Link to="/buyer/requests/new" className="btn-secondary mt-4">Post a request</Link></div>}
        </div>
      </div>
    </div>
  );
}
