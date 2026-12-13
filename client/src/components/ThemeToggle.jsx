// Light / dark switch. The choice is saved in the browser; with no choice saved the site follows the device setting.
import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

const root = () => document.documentElement;
export function applyTheme(dark) { root().classList.toggle('dark-site', dark); }

export default function ThemeToggle({ className = '' }) {
  const [dark, setDark] = useState(() => root().classList.contains('dark-site'));
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const follow = (e) => { if (!localStorage.getItem('reqora-theme')) { applyTheme(e.matches); setDark(e.matches); } };
    mq.addEventListener?.('change', follow);
    return () => mq.removeEventListener?.('change', follow);
  }, []);
  const flip = () => {
    const next = !dark;
    root().classList.add('theme-anim'); applyTheme(next); setDark(next);
    localStorage.setItem('reqora-theme', next ? 'dark' : 'light');
    setTimeout(() => root().classList.remove('theme-anim'), 450);
  };
  return (
    <button type="button" onClick={flip} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}
      className={`theme-toggle grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-heading hover:border-line-strong ${className}`}>
      <span key={dark ? 'd' : 'l'} className="icon-swap grid place-items-center">{dark ? <Sun size={17} /> : <Moon size={17} />}</span>
    </button>
  );
}
