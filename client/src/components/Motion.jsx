// REQORA motion system. Dependency-free and built on transform/opacity/clip-path only.
// Every effect checks prefers-reduced-motion, and pointer effects stay off on touch devices.
import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { onApiActivity } from '../lib/api';

export const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const finePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

/* ------------------------------------------------------------------ in view */
// Content must never stay hidden. Three independent triggers reveal an element:
// 1) it is already on screen when it mounts, 2) a shared IntersectionObserver, 3) a scroll check as a backup.
const watchers = new Map();
let sharedIO = null; let scrollBound = false; let scrollRaf = 0;
const onScreen = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < (window.innerHeight || 800) && r.width + r.height > 0; };
const fire = (el) => { const fn = watchers.get(el); if (!fn) return; watchers.delete(el); sharedIO?.unobserve(el); fn(); };
function scrollCheck() { scrollRaf = 0; watchers.forEach((_, el) => { if (onScreen(el)) fire(el); }); }
function observe(el, cb) {
  watchers.set(el, cb);
  if (typeof IntersectionObserver !== 'undefined') {
    sharedIO ||= new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) fire(e.target); }), { rootMargin: '0px 0px -6% 0px', threshold: 0 });
    sharedIO.observe(el);
  }
  if (!scrollBound) {
    scrollBound = true;
    const on = () => { if (!scrollRaf) scrollRaf = requestAnimationFrame(scrollCheck); };
    window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on);
  }
  return () => { watchers.delete(el); sharedIO?.unobserve(el); };
}

// True once the element has entered the viewport (immediately when motion is reduced or when already visible).
export function useInView(ref) {
  const [inView, setInView] = useState(reduced);
  useEffect(() => {
    const el = ref.current;
    if (inView || !el) return undefined;
    if (onScreen(el)) { setInView(true); return undefined; }
    return observe(el, () => setInView(true));
  }, [inView, ref]);
  return inView;
}

/* ------------------------------------------------------------------ reveals */
// Fades and lifts its content into place when it scrolls into view.
export function Reveal({ as: Tag = 'div', delay = 0, className = '', style, children, ...rest }) {
  const ref = useRef(null); const on = useInView(ref);
  return <Tag ref={ref} className={`reveal ${on ? 'is-in' : ''} ${className}`} style={{ ...style, '--d': `${delay}ms` }} {...rest}>{children}</Tag>;
}

// Adds "is-in" to `className` once visible; children style themselves from that (used by the workflow rail).
export function InView({ as: Tag = 'div', className = '', children, ...rest }) {
  const ref = useRef(null); const on = useInView(ref);
  return <Tag ref={ref} className={`${className} ${on ? 'is-in' : ''}`} {...rest}>{children}</Tag>;
}

// Staggers its direct children in sequence. Change `replay` to run the entrance again (for example after filtering).
export function Stagger({ as: Tag = 'div', itemAs: Item = 'div', itemClassName = '', step = 55, className = '', children, replay, ...rest }) {
  const ref = useRef(null); const on = useInView(ref);
  let i = 0;
  const items = Children.map(children, (c) => (c ? <Item className={`stagger-item ${itemClassName}`} style={{ '--i': Math.min(i++, 11), '--step': `${step}ms` }}>{c}</Item> : c));
  return <Tag key={replay} ref={ref} className={`stagger ${on ? 'is-in' : ''} ${className}`} {...rest}>{items}</Tag>;
}

// Image that reveals when both loaded and visible. variant "mask" wipes up behind a clip, "soft" fades and settles.
export function RevealImg({ variant = 'mask', className = '', wrapClassName = '', delay = 0, parallax = 0, ...img }) {
  const wrap = useRef(null); const inner = useRef(null); const el = useRef(null);
  const on = useInView(wrap);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { if (el.current?.complete && el.current.naturalWidth) setLoaded(true); }, [img.src]);
  // Safety net: once on screen, a photo is shown within 2.5s even if its load event was missed.
  useEffect(() => { if (!on || loaded) return undefined; const t = setTimeout(() => setLoaded(true), 2500); return () => clearTimeout(t); }, [on, loaded]);
  useParallax(wrap, inner, parallax);
  return (
    <span ref={wrap} className={`img-reveal img-reveal--${variant} ${on && loaded ? 'is-in' : ''} ${wrapClassName}`} style={{ '--d': `${delay}ms` }}>
      <span ref={inner} className="img-reveal__inner">
        <img ref={el} {...img} alt={img.alt ?? ''} onLoad={(e) => { setLoaded(true); img.onLoad?.(e); }} onError={() => setLoaded(true)} className={className} />
      </span>
    </span>
  );
}

/* ----------------------------------------------------------------- parallax */
// Very subtle scroll parallax: moves `target` by up to `strength` px relative to `frame`. Desktop only, writes transforms directly.
export function useParallax(frameRef, targetRef, strength = 0) {
  useEffect(() => {
    const frame = frameRef.current, target = targetRef.current;
    if (!strength || !frame || !target || reduced() || !finePointer() || window.innerWidth < 1024) return undefined;
    let raf = 0, visible = false;
    const update = () => {
      raf = 0;
      const r = frame.getBoundingClientRect(), vh = window.innerHeight;
      const p = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2)));
      target.style.setProperty('--py', `${(p * strength).toFixed(2)}px`);
    };
    const onScroll = () => { if (visible && !raf) raf = requestAnimationFrame(update); };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) onScroll(); });
    io.observe(frame);
    target.classList.add('has-parallax');
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { io.disconnect(); cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); target.classList.remove('has-parallax'); target.style.removeProperty('--py'); };
  }, [frameRef, targetRef, strength]);
}

/* ----------------------------------------------------------------- magnetic */
// Refined magnetic pull for a few desktop CTAs. The label drifts slightly further than the button for depth.
export function Magnetic({ children, strength = 0.22, max = 7, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced() || !finePointer()) return undefined;
    let raf = 0;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      const x = Math.max(-max, Math.min(max, (e.clientX - (r.left + r.width / 2)) * strength));
      const y = Math.max(-max, Math.min(max, (e.clientY - (r.top + r.height / 2)) * strength * 1.2));
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { el.style.setProperty('--mx', `${x.toFixed(2)}px`); el.style.setProperty('--my', `${y.toFixed(2)}px`); el.dataset.magnet = 'on'; });
    };
    const leave = () => { cancelAnimationFrame(raf); el.style.setProperty('--mx', '0px'); el.style.setProperty('--my', '0px'); el.dataset.magnet = 'off'; };
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
  }, [strength, max]);
  return <span ref={ref} className={`magnetic ${className}`}>{children}</span>;
}

/* ------------------------------------------------------------------ numbers */
const fmt = (n, decimals) => n.toLocaleString('en-PK', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
const easeOutExpo = (k) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k));

// Counts to `value` once visible, and glides from the old to the new figure when it changes.
// Accepts numbers or formatted strings such as "Rs 148,000" or "64%"; anything else renders unchanged.
export function CountUp({ value, duration = 1100 }) {
  const parsed = parseFigure(value);
  const ref = useRef(null); const on = useInView(ref);
  const [n, setN] = useState(() => (parsed && !reduced() ? 0 : parsed?.num ?? 0));
  const from = useRef(n);
  const target = parsed?.num;
  useEffect(() => {
    if (target === undefined) return undefined;
    if (!on || reduced()) { if (reduced()) setN(target); return undefined; }
    let raf = 0, start = 0; const a = from.current;
    const tick = (t) => {
      start ||= t; const k = Math.min(1, (t - start) / duration);
      const v = a + (target - a) * easeOutExpo(k); from.current = v; setN(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, on, duration]);
  if (!parsed) return <span ref={ref}>{value}</span>;
  return <span ref={ref}><span className="sr-only">{value}</span><span aria-hidden="true">{parsed.pre}{fmt(parsed.decimals ? n : Math.round(n), parsed.decimals)}{parsed.post}</span></span>;
}
function parseFigure(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return { pre: '', post: '', num: v, decimals: Number.isInteger(v) ? 0 : 1 };
  if (typeof v !== 'string') return null;
  const m = v.match(/^(\D*?)(\d[\d,]*(?:\.\d+)?)(\D*)$/);
  if (!m) return null;
  const raw = m[2].replace(/,/g, '');
  return { pre: m[1], post: m[3], num: Number(raw), decimals: raw.includes('.') ? raw.split('.')[1].length : 0 };
}

/* ----------------------------------------------------------------- presence */
// Keeps an element mounted while it animates out. Returns [mounted, state] where state is "open" or "closed".
export function usePresence(open, exitMs = 200) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) { setMounted(true); return undefined; }
    const t = setTimeout(() => setMounted(false), reduced() ? 0 : exitMs);
    return () => clearTimeout(t);
  }, [open, exitMs]);
  // Mounting and "open" arrive in the same render, so an entering panel never shows its exit frame.
  return [open || mounted, open ? 'open' : 'closed'];
}

/* ------------------------------------------------------------ page and route */
// Plays a short entrance whenever the path changes. Query-string changes (filters, tabs) do not remount the page.
export function RouteTransition({ children, className = '' }) {
  const { pathname } = useLocation();
  return <div key={pathname} className={`route-enter ${className}`}>{children}</div>;
}

// Thin progress bar at the top of the viewport while API requests are in flight.
// Waits 180ms before showing so fast responses never flash.
export function TopProgress() {
  const [p, setP] = useState(0); const [visible, setVisible] = useState(false);
  const timers = useRef({});
  const clear = () => { clearTimeout(timers.current.show); clearInterval(timers.current.trickle); clearTimeout(timers.current.hide); };
  const onChange = useCallback((busy) => {
    clear();
    if (busy) {
      timers.current.show = setTimeout(() => {
        setVisible(true); setP(0.12);
        timers.current.trickle = setInterval(() => setP((v) => (v < 0.85 ? v + (0.9 - v) * 0.12 : v)), 260);
      }, 180);
    } else {
      setP((v) => (v > 0 ? 1 : 0));
      timers.current.hide = setTimeout(() => { setVisible(false); setP(0); }, 320);
    }
  }, []);
  useEffect(() => { const off = onApiActivity(onChange); return () => { off(); clear(); }; }, [onChange]);
  return <div className="top-progress" data-visible={visible || undefined} aria-hidden="true"><span style={{ transform: `scaleX(${p})` }} /></div>;
}

/* ---------------------------------------------------------- sliding indicator */
// Measures the active tab so a single indicator can glide between options. The first placement never animates.
export function useIndicator(containerRef, activeKey) {
  const [box, setBox] = useState(null);
  const placed = useRef(false);
  const measure = useCallback(() => {
    const c = containerRef.current; const el = c?.querySelector('[aria-selected="true"]');
    if (!el) { setBox(null); return; }
    setBox({ x: el.offsetLeft, w: el.offsetWidth, h: el.offsetHeight, y: el.offsetTop, animate: placed.current });
    placed.current = true;
  }, [containerRef]);
  useLayoutEffect(() => { measure(); }, [activeKey, measure]);
  useEffect(() => {
    const c = containerRef.current; if (!c || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => { placed.current = false; measure(); });
    ro.observe(c); return () => ro.disconnect();
  }, [containerRef, measure]);
  return box;
}
