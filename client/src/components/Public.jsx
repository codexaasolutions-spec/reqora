import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ArrowRight, Search, FilePlus2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Logo } from './Brand';
import { Magnetic, RouteTransition, usePresence } from './Motion';

export { Logo };

const LINKS = [['/products', 'Marketplace'], ['/community', 'Live demand'], ['/how-it-works', 'How it works'], ['/sellers', 'For sellers'], ['/suppliers', 'For suppliers']];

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
  const home = user ? `/${user.role}` : '/login';
  useEffect(() => setOpen(false), [pathname]);

  return (
    <div className="public-shell flex min-h-screen flex-col bg-ivory">
      <ScrollToTop />
      <header className="market-header sticky top-0 z-40 border-b border-line bg-ivory">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4 lg:px-8">
          <Link to="/" aria-label="REQORA home"><Logo /></Link>
          <div className="order-3 w-full lg:order-none lg:w-auto lg:flex-1"><MarketplaceSearch /></div>
          <div className="ml-auto hidden items-center gap-2 lg:flex">
            {user ? <Link to={home} className="btn-secondary">My workspace <ArrowRight size={15} /></Link>
              : <><Link to="/login" className="btn-ghost">Sign in</Link><Magnetic><Link to="/register" className="btn-primary">Create account</Link></Magnetic></>}
          </div>
          <button className="ml-auto grid h-10 w-10 place-items-center rounded-lg border border-line text-heading lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={19} /></button>
        </div>
        <div className="border-t border-line/60">
          <nav className="no-scrollbar mx-auto flex max-w-7xl items-center gap-6 overflow-x-auto px-5 lg:px-8" aria-label="Main">
            {LINKS.map(([to, t]) => <NavLink key={to} to={to} className={({ isActive }) => `market-nav-link ${isActive ? 'is-active' : ''}`}>{t}</NavLink>)}
            <Link to={user?.role === 'buyer' ? '/buyer/requests/new' : '/register?role=buyer'} className="market-nav-link ml-auto flex items-center gap-2 text-cobalt-300"><FilePlus2 size={14} /> Post a request</Link>
          </nav>
        </div>
      </header>

      {menuMounted && (
        <div className="fixed inset-0 z-50 lg:hidden" data-state={menuState} role="dialog" aria-modal="true" aria-label="Menu">
          <div className="overlay-backdrop absolute inset-0" onClick={() => setOpen(false)} />
          <div className="drawer-from-right absolute inset-y-0 right-0 flex w-[86%] max-w-sm flex-col border-l border-line bg-surface shadow-deep">
            <div className="flex h-16 items-center justify-between border-b border-line px-5"><Logo />
              <button onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-lg border border-line" aria-label="Close menu"><X size={18} /></button></div>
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
      <Footer />
    </div>
  );
}

function MarketplaceSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  return <form role="search" onSubmit={(event) => { event.preventDefault(); navigate(`/products${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`); }} className="market-search flex items-center rounded-lg border border-line-strong bg-surface pl-4">
    <Search size={18} className="shrink-0 text-ink-faint" />
    <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search marketplace" placeholder="Search products, brands and more" className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm text-heading outline-none placeholder:text-ink-faint" />
    <button className="m-1 rounded-md bg-cobalt px-4 py-2 text-sm font-medium text-white hover:bg-cobalt-600" aria-label="Submit marketplace search"><Search size={18} /></button>
  </form>;
}

function Footer() {
  const cols = [
    ['Marketplace', [['/products', 'All products'], ['/community', 'Live demand'], ['/how-it-works', 'How it works']]],
    ['Join', [['/register?role=buyer', 'Buy on REQORA'], ['/sellers', 'Sell on REQORA'], ['/suppliers', 'Supply & source']]],
    ['Account', [['/login', 'Sign in'], ['/register', 'Create account']]],
  ];
  return (
    <footer className="border-t border-line bg-ivory">
      <div className="mx-auto max-w-7xl px-5 py-14 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_2fr]">
          <div>
            <Logo />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-slate">A demand-driven marketplace. Buyers post what they need, sellers compete with offers, and suppliers source what nobody stocks.</p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {cols.map(([t, items]) => (
              <div key={t}><p className="text-sm font-semibold text-heading">{t}</p>
                <ul className="mt-4 space-y-3">{items.map(([to, l]) => <li key={l}><Link to={to} className="text-sm text-slate transition-colors hover:text-heading">{l}</Link></li>)}</ul></div>
            ))}
          </div>
        </div>
        <div className="mt-14 flex flex-col gap-2 border-t border-line pt-6 text-xs text-ink-faint sm:flex-row sm:justify-between">
          <p>&copy; {new Date().getFullYear()} REQORA. All rights reserved.</p>
          <p>Built around your business.</p>
        </div>
      </div>
    </footer>
  );
}
