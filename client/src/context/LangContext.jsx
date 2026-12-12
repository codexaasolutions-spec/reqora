import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import UR from '../lib/ur';

// Interface language. English text is the key; Urdu comes from lib/ur.js and anything not translated stays English.
// Urdu also switches the page to right-to-left.
const Ctx = createContext({ lang: 'en', t: (s) => s, setLang: () => {} });
const KEY = 'reqora_lang';

export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => (localStorage.getItem(KEY) === 'ur' ? 'ur' : 'en'));
  useEffect(() => {
    localStorage.setItem(KEY, lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
  }, [lang]);
  const t = useCallback((s) => (lang === 'ur' && UR[s]) || s, [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useLang = () => useContext(Ctx);
export const useT = () => useContext(Ctx).t;

// Small toggle used in the headers.
export function LangSwitch({ className = '' }) {
  const { lang, setLang } = useLang();
  return (
    <button type="button" onClick={() => setLang(lang === 'ur' ? 'en' : 'ur')} lang={lang === 'ur' ? 'en' : 'ur'}
      className={`grid h-10 shrink-0 place-items-center rounded-full border border-line px-3 text-[13px] font-medium text-heading hover:border-line-strong ${className}`}
      aria-label={lang === 'ur' ? 'Switch to English' : 'اردو میں دیکھیں'} title={lang === 'ur' ? 'English' : 'اردو'}>
      {lang === 'ur' ? 'EN' : 'اردو'}
    </button>
  );
}
