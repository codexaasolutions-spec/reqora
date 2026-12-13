import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ArrowRight, Search, ShoppingCart, Home, Store, Users, User, Mail, Phone, MapPin, Banknote, Lock } from 'lucide-react';
import useFetch from '../lib/useFetch';
import { SocialLinks } from './SocialIcons';
import BottomNav from './BottomNav';
import Assistant from './Assistant';
import SearchBox from './SearchBox';
import { useT, LangSwitch } from '../context/LangContext';
import ThemeToggle from './ThemeToggle';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { Logo } from './Brand';
import { Magnetic, RouteTransition, usePresence } from './Motion';

export { Logo };

const LINKS = [['/products', 'Shop'], ['/community', 'Live demand'], ['/how-it-works', 'How it works'], ['/sellers', 'Sell'], ['/suppliers', 'Supply']];

export function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export function PublicLayout() {
  const { user } = useAuth(); const t = useT();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [menuMounted, menuState] = usePresence(open, 260);
  const [scrolled, setScrolled] = useState(false);
  const home = user ? `/${user.role}` : '/login';
  const cart = useCart(); const showCart = !user || user.role === 'buyer';
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <div className="public-shell flex min-h-screen flex-col bg-ivory">
      <ScrollToTop />
      <header className={`lux-header sticky top-0 z-40 ${scrolled ? 'is-scrolled' : ''} ${pathname === '/' && !scrolled && !open ? 'on-dark' : ''}`}>
        <div className="mx-auto flex h-[72px] max-w-[1280px] items-center gap-8 px-5 sm:px-8">
          <Link to="/" aria-label="REQORA home" className="shrink-0"><Logo /></Link>
          <nav className="hidden items-center gap-7 lg:flex" aria-label="Main">
            {LINKS.map(([to, l]) => <NavLink key={to} to={to} className={({ isActive }) => `lux-nav ${isActive ? 'is-active' : ''}`}>{t(l)}</NavLink>)}
          </nav>
          <div className="ml-auto hidden w-full max-w-[260px] md:block"><MarketplaceSearch /></div>
          {showCart && <Link to="/cart" className="relative ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-heading md:ml-0" aria-label={`Cart, ${cart.count} items`}><ShoppingCart size={17} />{cart.count > 0 && <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-cobalt px-1 text-[10px] font-medium text-white">{cart.count}</span>}</Link>}
          <ThemeToggle className="hidden sm:grid" />
          <LangSwitch className="hidden sm:grid" />
          <div className="hidden shrink-0 items-center gap-5 lg:flex">
            {user ? <Link to={home} className="lux-btn-dark">{t('Workspace')} <ArrowRight size={15} className="rtl-flip" /></Link>
              : <><Link to="/login" className="lux-nav">{t('Sign in')}</Link><Magnetic><Link to="/register" className="lux-btn-dark">{t('Get started')}</Link></Magnetic></>}
          </div>
          <button className={`${showCart ? '' : 'ml-auto md:ml-0'} grid h-10 w-10 place-items-center rounded-full border border-line text-heading lg:hidden`} onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={18} /></button>
        </div>
      </header>

      {menuMounted && (
        <div className="fixed inset-0 z-50 lg:hidden" data-state={menuState} role="dialog" aria-modal="true" aria-label="Menu">
          <div className="overlay-backdrop absolute inset-0" onClick={() => setOpen(false)} />
          <div className="drawer-from-right absolute inset-y-0 right-0 flex w-[86%] max-w-sm flex-col border-l border-line bg-surface shadow-deep">
            <div className="flex h-16 items-center justify-between border-b border-line px-5"><Logo />
              <button onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-lg border border-line" aria-label="Close menu"><X size={18} /></button></div>
            <div className="px-5 pt-5"><MarketplaceSearch /></div>
            <nav className="flex flex-col p-3">
              {LINKS.map(([to, l]) => (
                <NavLink key={to} to={to} className={({ isActive }) => `rounded-lg px-3 py-3 text-[15px] font-medium ${isActive ? 'bg-surface-2 text-heading' : 'text-slate hover:bg-surface-2 hover:text-heading'}`}>{t(l)}</NavLink>
              ))}
              <div className="flex items-center justify-between px-3 py-3 text-[15px] font-medium text-slate">{t('Language')} <span className="flex items-center gap-2"><ThemeToggle /><LangSwitch /></span></div>
            </nav>
            <div className="mt-auto grid gap-2 border-t border-line p-5">
              {user ? <Link to={home} className="btn-primary py-3">{t('Open dashboard')}</Link>
                : <><Link to="/register" className="btn-primary py-3">{t('Create account')}</Link><Link to="/login" className="btn-secondary py-3">{t('Sign in')}</Link></>}
            </div>
          </div>
        </div>
      )}

      <a href="#main-content" className="skip-link">Skip to content</a>
      <main id="main-content" className="flex-1"><RouteTransition><Outlet /></RouteTransition></main>
      <div className="pb-16 lg:pb-0"><Footer /></div>
      <BottomNav items={[
        ['/', 'Home', Home, 0, true],
        ['/products', 'Shop', Store],
        ['/community', 'Requests', Users],
        ...(showCart ? [['/cart', 'Cart', ShoppingCart, cart.count]] : []),
        [user ? home : '/login', user ? 'Account' : 'Sign in', User, 0, true],
      ]} />
      <Assistant />
    </div>
  );
}

const MarketplaceSearch = SearchBox;

function Footer() {
  const tr = useT(); const { user } = useAuth();
  const s = useFetch('/public/settings').data || {};
  const email = s.supportEmail; const phone = s.supportPhone;
  const cols = [
    ['Marketplace', [['/products', 'All products'], ['/community', 'Live demand'], ['/image-search', 'Search by photo'], ['/how-it-works', 'How it works']]],
    ['For business', [['/sellers', 'Sell on REQORA'], ['/suppliers', 'Supply & source'], ['/register?role=seller', 'Open a seller account'], ['/register?role=supplier', 'Become a supplier']]],
    ['Your account', user ? [[`/${user.role}`, 'Dashboard'], ...(user.role === 'buyer' ? [['/buyer/orders', 'Track my orders'], ['/buyer/requests', 'My requests']] : []), ...(user.role !== 'admin' ? [[`/${user.role}/messages`, 'Messages']] : [])]
      : [['/login', 'Sign in'], ['/register', 'Create account'], ['/cart', 'Cart']]],
    ['Help', [['/how-it-works', 'Buying with requests'], ['/sellers', 'Selling guide'], ...(email ? [[`mailto:${email}`, 'Contact support']] : [])]],
  ];
  const post = user?.role === 'buyer' ? '/buyer/requests/new' : '/register?role=buyer';
  return (
    <footer className="site-footer">
      <div className="site-footer__cta">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-5 py-12 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="hero-eyebrow">{tr('Can’t find it?')}</p>
            <p className="mt-3 max-w-xl font-display text-[26px] font-semibold leading-tight tracking-[-.02em] text-white sm:text-[32px]">{tr('Post a request and let sellers compete for your order.')}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to={post} className="hero-btn hero-btn-solid">{tr('Post a request')} <ArrowRight size={16} className="rtl-flip" /></Link>
            <Link to="/sellers" className="hero-btn hero-btn-outline">{tr('Start selling')}</Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_2.4fr]">
          <div>
            <Link to="/" aria-label="REQORA home" className="inline-block"><Logo tone="accent" /></Link>
            <p className="mt-5 max-w-sm text-[14.5px] leading-relaxed text-white/60">{tr('REQORA is a demand-first marketplace: buyers post what they need, sellers compete with offers and suppliers source what no one has in stock.')}</p>
            <ul className="mt-7 space-y-3.5 text-[14px]">
              {email && <li><a href={`mailto:${email}`} className="footer-contact"><Mail size={16} /> {email}</a></li>}
              {phone && <li><a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="footer-contact"><Phone size={16} /> <span dir="ltr">{phone}</span></a></li>}
              {s.officeAddress && <li className="footer-contact"><MapPin size={16} /> {s.officeAddress}</li>}
            </ul>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-4">
            {cols.map(([t, items]) => (
              <div key={t}>
                <p className="text-[12px] font-bold uppercase tracking-[.18em] text-white">{tr(t)}</p>
                <ul className="mt-5 space-y-3">
                  {items.map(([to, l]) => <li key={l}>{to.startsWith('mailto:') ? <a href={to} className="footer-link">{tr(l)}</a> : <Link to={to} className="footer-link">{tr(l)}</Link>}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-8 border-t border-white/10 pt-10 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="mb-4 text-[12px] font-bold uppercase tracking-[.18em] text-white/50">{tr('Follow us')}</p>
            <SocialLinks links={s.socialLinks} />
          </div>
          <div>
            <p className="mb-4 text-[12px] font-bold uppercase tracking-[.18em] text-white/50 lg:text-right">{tr('Payment methods')}</p>
            <ul className="flex flex-wrap gap-2 lg:justify-end">
              <li className="pay-chip"><Banknote size={15} /> {tr('Cash on delivery')}</li>
              <li className="pay-chip"><span className="pay-visa">VISA</span></li>
              <li className="pay-chip"><span className="pay-mc" aria-label="Mastercard"><i /><i /></span></li>
              <li className="pay-chip"><Lock size={14} /> {tr('Secure checkout')}</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-3 px-5 py-6 text-[13px] text-white/45 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>&copy; {new Date().getFullYear()} REQORA. {tr('All rights reserved.')}</p>
          <div className="flex items-center gap-5">
            <Link to="/how-it-works" className="hover:text-white">{tr('How it works')}</Link>
            <Link to="/community" className="hover:text-white">{tr('Live demand')}</Link>
            <span>{tr('Made in Pakistan')}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
