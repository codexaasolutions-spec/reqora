import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ArrowRight, Search, ShoppingCart, Home, Store, Users, User } from 'lucide-react';
import BottomNav from './BottomNav';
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
  const { user } = useAuth();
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
      <header className={`lux-header sticky top-0 z-40 ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="mx-auto flex h-[72px] max-w-[1280px] items-center gap-8 px-5 sm:px-8">
          <Link to="/" aria-label="REQORA home" className="shrink-0"><Logo /></Link>
          <nav className="hidden items-center gap-7 lg:flex" aria-label="Main">
            {LINKS.map(([to, t]) => <NavLink key={to} to={to} className={({ isActive }) => `lux-nav ${isActive ? 'is-active' : ''}`}>{t}</NavLink>)}
          </nav>
          <div className="ml-auto hidden w-full max-w-[260px] md:block"><MarketplaceSearch /></div>
          {showCart && <Link to="/cart" className="relative ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-heading md:ml-0" aria-label={`Cart, ${cart.count} items`}><ShoppingCart size={17} />{cart.count > 0 && <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-cobalt px-1 text-[10px] font-medium text-white">{cart.count}</span>}</Link>}
          <div className="hidden shrink-0 items-center gap-5 lg:flex">
            {user ? <Link to={home} className="lux-btn-dark">Workspace <ArrowRight size={15} /></Link>
              : <><Link to="/login" className="lux-nav">Sign in</Link><Magnetic><Link to="/register" className="lux-btn-dark">Get started</Link></Magnetic></>}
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
              {LINKS.map(([to, t]) => (
                <NavLink key={to} to={to} className={({ isActive }) => `rounded-lg px-3 py-3 text-[15px] font-medium ${isActive ? 'bg-surface-2 text-heading' : 'text-slate hover:bg-surface-2 hover:text-heading'}`}>{t}</NavLink>
              ))}
            </nav>
            <div className="mt-auto grid gap-2 border-t border-line p-5">
              {user ? <Link to={home} className="btn-primary py-3">Open dashboard</Link>
                : <><Link to="/register" className="btn-primary py-3">Create account</Link><Link to="/login" className="btn-secondary py-3">Sign in</Link></>}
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
    </div>
  );
}

function MarketplaceSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  return <form role="search" onSubmit={(event) => { event.preventDefault(); navigate(`/products${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`); }} className="lux-header-search">
    <button className="grid shrink-0 place-items-center text-ink-faint transition-colors hover:text-heading" aria-label="Submit marketplace search"><Search size={16} /></button>
    <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search marketplace" placeholder="Search" className="min-w-0 flex-1 bg-transparent py-2 text-[13.5px] text-heading outline-none placeholder:text-ink-faint" />
  </form>;
}

function Footer() {
  const cols = [
    ['Marketplace', [['/products', 'All products'], ['/community', 'Live demand'], ['/how-it-works', 'How it works']]],
    ['Join', [['/register?role=buyer', 'Buy on REQORA'], ['/sellers', 'Sell on REQORA'], ['/suppliers', 'Supply & source']]],
    ['Account', [['/login', 'Sign in'], ['/register', 'Create account']]],
  ];
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 lg:py-20">
        <div className="grid gap-14 lg:grid-cols-[1.4fr_2fr]">
          <div>
            <Logo />
            <p className="mt-5 max-w-xs text-[15px] leading-relaxed text-slate">The demand-first marketplace.</p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {cols.map(([t, items]) => (
              <div key={t}><p className="text-sm font-semibold text-heading">{t}</p>
                <ul className="mt-5 space-y-3.5">{items.map(([to, l]) => <li key={l}><Link to={to} className="text-[14px] text-slate transition-colors hover:text-heading">{l}</Link></li>)}</ul></div>
            ))}
          </div>
        </div>
        <div className="mt-16 flex flex-col gap-2 border-t border-line pt-8 text-[13px] text-ink-faint sm:flex-row sm:justify-between">
          <p>&copy; {new Date().getFullYear()} REQORA</p>
          <p>Made for modern trade.</p>
        </div>
      </div>
    </footer>
  );
}
