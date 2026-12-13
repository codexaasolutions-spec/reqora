// Site-wide motion layer, mounted once: smooth scrolling, scroll reveals, tilt and spotlight on
// product and category tiles, magnetic buttons and hero parallax.
// Everything is skipped when the visitor prefers reduced motion, and touch screens skip the pointer effects.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { reduced } from './Motion';

const TILES = '.product-tile, .cat-tile';
const MAGNETIC = '.btn-primary, .hero-btn, .lux-btn-dark, .lux-btn-lg';

export default function FX() {
  const { pathname } = useLocation();

  // Smooth scroll. Dialogs, drawers and scrollable panels keep their own native scrolling.
  useEffect(() => {
    if (reduced()) return;
    const lenis = new Lenis({
      duration: 1.1, smoothWheel: true,
      prevent: (node) => !!node.closest?.('[role="dialog"], .overflow-y-auto, .overflow-auto, textarea, [data-lenis-prevent]'),
    });
    window.__lenis = lenis;
    let id = requestAnimationFrame(function raf(t) { lenis.raf(t); id = requestAnimationFrame(raf); });
    return () => { cancelAnimationFrame(id); lenis.destroy(); delete window.__lenis; };
  }, []);

  // New page starts at the top.
  useEffect(() => { window.__lenis?.scrollTo(0, { immediate: true }); }, [pathname]);

  // Sections fade and lift in as they scroll into view.
  useEffect(() => {
    if (reduced() || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('fx-in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    const scan = () => document.querySelectorAll('#main-content section:not(.lux-hero):not(.fx-seen)').forEach((el) => {
      el.classList.add('fx-seen', 'fx-reveal'); io.observe(el);
    });
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.getElementById('main-content') || document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [pathname]);

  // Pointer effects: tilt and spotlight, magnetic pull, hero parallax.
  useEffect(() => {
    if (reduced() || !window.matchMedia('(pointer: fine)').matches) return;
    let mx = 0, my = 0;
    let lastTile = null, lastMag = null;

    const move = (e) => {
      mx = e.clientX; my = e.clientY;
      const t = e.target instanceof Element ? e.target : null;

      const tile = t?.closest(TILES);
      if (lastTile && lastTile !== tile) { lastTile.style.removeProperty('--tx'); lastTile.style.removeProperty('--ty'); }
      if (tile) {
        const r = tile.getBoundingClientRect(); const x = (mx - r.left) / r.width, y = (my - r.top) / r.height;
        tile.style.setProperty('--sx', `${x * 100}%`); tile.style.setProperty('--sy', `${y * 100}%`);
        tile.style.setProperty('--tx', `${(0.5 - y) * 6}deg`); tile.style.setProperty('--ty', `${(x - 0.5) * 8}deg`);
      }
      lastTile = tile;

      const mag = t?.closest(MAGNETIC);
      if (lastMag && lastMag !== mag) lastMag.style.removeProperty('translate');
      if (mag) {
        const r = mag.getBoundingClientRect();
        const dx = Math.max(-8, Math.min(8, (mx - r.left - r.width / 2) * 0.25)), dy = Math.max(-6, Math.min(6, (my - r.top - r.height / 2) * 0.3));
        mag.style.translate = `${dx}px ${dy}px`;
      }
      lastMag = mag;

      const hero = t?.closest('.lux-hero');
      if (hero) {
        const r = hero.getBoundingClientRect();
        hero.style.setProperty('--px', `${((mx - r.left) / r.width - 0.5) * -18}px`);
        hero.style.setProperty('--py', `${((my - r.top) / r.height - 0.5) * -12}px`);
      }
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
    };
  }, []);

  return null;
}
