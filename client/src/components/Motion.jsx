import { useEffect, useRef, useState } from 'react';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Reveals children when they scroll into view. Dependency-free (IntersectionObserver).
export function Reveal({ as: Tag = 'div', delay = 0, y = 10, className = '', children, ...rest }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(reduced());
  useEffect(() => {
    if (shown || !ref.current) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [shown]);
  return (
    <Tag ref={ref} className={className} {...rest}
      style={{ ...rest.style, opacity: shown ? 1 : 0, transform: shown ? 'none' : `translateY(${y}px)`, transition: `opacity .5s ease-out ${Math.min(delay, 200)}ms, transform .5s ease-out ${Math.min(delay, 200)}ms` }}>
      {children}
    </Tag>
  );
}

// Pointer parallax: returns a ref and a {x,y} offset in [-1,1]. Throttled with rAF.
export function usePointerParallax() {
  const ref = useRef(null);
  const [p, setP] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const el = ref.current; if (!el || reduced() || window.matchMedia('(pointer: coarse)').matches) return;
    let raf = 0;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setP({ x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 }));
    };
    const leave = () => setP({ x: 0, y: 0 });
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
  }, []);
  return [ref, p];
}

// Scroll-linked offset for subtle vertical parallax of decorative layers.
export function useScrollY(max = 600) {
  const [y, setY] = useState(0);
  useEffect(() => {
    if (reduced()) return;
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setY(Math.min(window.scrollY, max))); };
    window.addEventListener('scroll', on, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', on); };
  }, [max]);
  return y;
}

// Counts up to a number once visible.
export function CountUp({ value, duration = 1200 }) {
  const [n, setN] = useState(reduced() ? value : 0);
  const ref = useRef(null);
  useEffect(() => {
    if (reduced() || typeof value !== 'number') { setN(value); return; }
    let raf = 0, start = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return; io.disconnect();
      const tick = (t) => { start ||= t; const k = Math.min(1, (t - start) / duration); setN(Math.round(value * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    });
    if (ref.current) io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value, duration]);
  return <span ref={ref}>{typeof value === 'number' ? n.toLocaleString('en-PK') : value}</span>;
}
