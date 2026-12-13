import { useState, useEffect, useRef } from 'react';
import { Link, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { BookOpen, LayoutDashboard, FilePlus2, FileText, ShoppingBag, Bell, User, Package, Inbox, Tag, Users, Settings, Layers, LogOut, Menu, X, Store, Boxes, ClipboardList, Handshake, ChevronDown, ExternalLink, UserRound, Building2, Factory, CheckCircle2, Search, MessageSquare, ShoppingCart, BarChart3, Wallet, Star, Scale, Flag, ShieldCheck, Palette, Image as ImageIcon, MessageSquareWarning } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useRealtime } from '../lib/realtime';
import api from '../lib/api';
import { Logo } from './Brand';
import { RouteTransition, usePresence } from './Motion';
import { ScrollToTop } from './Public';
import BottomNav from './BottomNav';
import Assistant from './Assistant';
import { useT, LangSwitch } from '../context/LangContext';
import ThemeToggle from './ThemeToggle';

// Five most-used destinations per role for the phone tab bar.
const MOBILE = {
  buyer: [['/buyer', 'Home', LayoutDashboard, 'exact'], ['/products', 'Shop', Store], ['/buyer/requests', 'Requests', FileText], ['/buyer/messages', 'Messages', MessageSquare, 'chat'], ['/buyer/profile', 'Account', User]],
  seller: [['/seller', 'Home', LayoutDashboard, 'exact'], ['/seller/products', 'Products', Package], ['/seller/requests', 'Requests', Inbox], ['/seller/messages', 'Messages', MessageSquare, 'chat'], ['/seller/orders', 'Orders', ShoppingBag]],
  supplier: [['/supplier', 'Home', LayoutDashboard, 'exact'], ['/supplier/requests', 'Requests', Inbox], ['/supplier/offers', 'Offers', Tag], ['/supplier/messages', 'Messages', MessageSquare, 'chat'], ['/supplier/orders', 'Orders', ShoppingBag]],
  admin: [['/admin', 'Home', LayoutDashboard, 'exact'], ['/admin/users', 'Users', Users], ['/admin/products', 'Products', Package], ['/admin/disputes', 'Disputes', Scale], ['/admin/notifications', 'Alerts', Bell, 'notes']],
};

// Each role gets its own product identity and information architecture.
const ROLES = {
  buyer: {
    name: 'Buyer Portal', accent: 'bg-cobalt', dot: 'bg-cobalt-300',
    groups: [
      ['Workspace', [['/buyer', 'Overview', LayoutDashboard, true]]],
      ['Sourcing', [['/buyer/requests/new', 'Create request', FilePlus2, true], ['/buyer/requests', 'My requests', FileText], ['/buyer/community', 'Community requests', Users]]],
      ['Purchases', [['/products', 'Shop products', Store], ['/cart', 'Cart', ShoppingCart], ['/buyer/orders', 'Orders & tracking', ShoppingBag]]],
      ['Account', [['/buyer/messages', 'Messages', MessageSquare], ['/buyer/notifications', 'Notifications', Bell], ['/buyer/profile', 'Profile & settings', User]]],
    ],
    cta: ['/buyer/requests/new', 'New request'],
  },
  seller: {
    name: 'Seller Studio', accent: 'bg-teal', dot: 'bg-teal',
    groups: [
      ['Studio', [['/seller', 'Overview', LayoutDashboard, true]]],
      ['Catalogue', [['/seller/products', 'Products & inventory', Package]]],
      ['Demand', [['/seller/requests', 'Matching requests', Inbox], ['/seller/offers', 'My offers', Tag], ['/seller/escalations', 'Supplier sourcing', Handshake], ['/seller/insights', 'Sales & insights', BarChart3]]],
      ['Fulfilment', [['/seller/orders', 'Orders', ShoppingBag], ['/seller/reviews', 'Reviews', Star], ['/seller/payouts', 'Earnings & payouts', Wallet]]],
      ['Account', [['/seller/messages', 'Messages', MessageSquare], ['/seller/notifications', 'Notifications', Bell], ['/seller/storefront', 'Storefront', Palette], ['/seller/profile', 'Business profile', Store]]],
    ],
    cta: ['/seller/products', 'Manage catalogue'],
  },
  supplier: {
    name: 'Supplier Hub', accent: 'bg-emerald-600', dot: 'bg-emerald-500',
    groups: [
      ['Hub', [['/supplier', 'Overview', LayoutDashboard, true]]],
      ['Sourcing', [['/supplier/requests', 'Escalated requests', Inbox], ['/supplier/offers', 'My offers', Tag, true, ''], ['/supplier/offers?tab=accepted', 'Accepted work', CheckCircle2, true, 'tab=accepted']]],
      ['Fulfilment', [['/supplier/orders', 'Orders', ShoppingBag], ['/supplier/payouts', 'Earnings & payouts', Wallet]]],
      ['Account', [['/supplier/messages', 'Messages', MessageSquare], ['/supplier/notifications', 'Notifications', Bell], ['/supplier/profile', 'Profile & settings', Store]]],
    ],
    cta: ['/supplier/requests', 'Find opportunities'],
  },
  admin: {
    name: 'Admin Console', accent: 'bg-cobalt', dot: 'bg-rose-400',
    groups: [
      ['Command', [['/admin', 'Overview', LayoutDashboard, true]]],
      ['People', [['/admin/users', 'All users', Users, true, ''], ['/admin/users?role=buyer', 'Buyers', UserRound, true, 'role=buyer'], ['/admin/users?role=seller', 'Sellers', Building2, true, 'role=seller'], ['/admin/users?role=supplier', 'Suppliers', Factory, true, 'role=supplier']]],
      ['Verification', [['/admin/users?status=pending', 'Seller & supplier verification', ShieldCheck, true, 'status=pending'], ['/admin/products?approval=pending', 'Product approvals', CheckCircle2, true, 'approval=pending']]],
      ['Marketplace', [['/admin/products', 'Products', Package, true, ''], ['/admin/categories', 'Categories', Layers], ['/admin/help', 'Help articles', BookOpen], ['/admin/banners', 'Home banners', ImageIcon], ['/admin/requests', 'Buyer requests', ClipboardList], ['/admin/offers', 'Offers', Tag], ['/admin/orders', 'Orders', Boxes], ['/admin/payouts', 'Payouts', Wallet]]],
      ['Trust & safety', [['/admin/flags', 'Flagged activity', Flag], ['/admin/moderation', 'Reported requests', MessageSquareWarning], ['/admin/disputes', 'Disputes', Scale]]],
      ['System', [['/admin/notifications', 'Notifications', Bell], ['/admin/settings', 'Platform settings', Settings]]],
    ],
  },
};

function isActive(loc, to, end, query) {
  const [path] = to.split('?');
  if (query !== undefined) return loc.pathname === path && loc.search.replace(/^\?/, '') === query;
  return end ? loc.pathname === path : loc.pathname === path || loc.pathname.startsWith(path + '/');
}

export default function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate(); const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [drawerMounted, drawerState] = usePresence(open, 260);
  const [menuMounted, menuState] = usePresence(menu, 140);
  const [unread, setUnread] = useState(0); const [chatUnread, setChatUnread] = useState(0);
  const cart = useCart();
  const menuRef = useRef(null);
  const R = ROLES[user.role]; const t = useT();

  useEffect(() => {
    const load = () => {
      api.get('/notifications', { silent: true }).then((r) => setUnread(r.data.unread)).catch(() => {});
      if (user.role !== 'admin') api.get('/chats/unread', { silent: true }).then((r) => setChatUnread(r.data.unread)).catch(() => {});
    };
    load(); const t = setInterval(load, 30000); return () => clearInterval(t);
  }, [loc.pathname]);
  useRealtime('notification', () => setUnread((n) => n + 1));
  useRealtime('message', (p) => { if (String(p.message?.sender) !== String(user._id) && !loc.pathname.endsWith(`/messages/${p.conversation}`)) setChatUnread((n) => n + 1); });
  useEffect(() => { setOpen(false); setMenu(false); }, [loc.pathname, loc.search]);
  useEffect(() => {
    const h = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, []);

  const all = R.groups.flatMap(([, items]) => items);
  const current = all.filter(([to, , , end, q]) => isActive(loc, to, end, q)).sort((a, b) => b[0].length - a[0].length)[0]
    || all.filter(([to]) => loc.pathname.startsWith(to.split('?')[0])).sort((a, b) => b[0].length - a[0].length)[0];
  const signOut = () => { logout(); nav('/'); };
  const initials = (user.businessName || user.name).split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  const sidebar = (
    <div className="flex h-full flex-col border-e border-line bg-surface">
      <div className="flex h-16 items-center border-b border-line px-5"><Link to="/"><Logo sub={t(R.name)} /></Link></div>
      <nav className="no-scrollbar flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Dashboard">
        {R.groups.map(([g, items]) => (
          <div key={g}>
            <p className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-[.06em] text-ink-faint">{t(g)}</p>
            <div className="space-y-px">
              {items.map(([to, text, Icon]) => {
                const on = current?.[0] === to;
                return (
                  <Link key={to} to={to} aria-current={on ? 'page' : undefined}
                    className={`group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${on ? 'bg-cobalt-50 text-heading ring-1 ring-inset ring-cobalt/20' : 'text-slate hover:bg-surface hover:text-heading'}`}>
                    <Icon size={16} className={on ? 'text-cobalt-300' : 'text-ink-faint group-hover:text-slate'} /><span className="flex-1">{t(text)}</span>
                    {text === 'Notifications' && unread > 0 && <span className="tnum rounded-md bg-cobalt px-1.5 py-px text-[11px] font-medium text-white">{unread}</span>}
                    {text === 'Messages' && chatUnread > 0 && <span className="tnum rounded-md bg-cobalt px-1.5 py-px text-[11px] font-medium text-white">{chatUnread}</span>}
                    {text === 'Cart' && cart.count > 0 && <span className="tnum rounded-md bg-surface-3 px-1.5 py-px text-[11px] font-medium text-heading">{cart.count}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      {R.cta && <div className="px-3 pb-3"><Link to={R.cta[0]} className="btn-primary w-full">{t(R.cta[1])}</Link></div>}
      <div className="flex items-center gap-3 border-t border-line px-4 py-3.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-3 text-[11px] font-semibold text-heading">{initials}</span>
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-heading">{user.businessName || user.name}</p><p className="truncate text-[11.5px] text-ink-faint">{user.email}</p></div>
        <button onClick={signOut} className="grid h-8 w-8 place-items-center rounded-md text-ink-faint hover:bg-surface-2 hover:text-heading" aria-label="Log out" title="Log out"><LogOut size={16} /></button>
      </div>
    </div>
  );

  return (
    <div className="workspace-shell min-h-screen bg-ivory lg:ps-[232px]">
      <ScrollToTop />
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-[232px] lg:block">{sidebar}</aside>
      {drawerMounted && (
        <div className="fixed inset-0 z-50 lg:hidden" data-state={drawerState} role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="overlay-backdrop absolute inset-0" onClick={() => setOpen(false)} />
          <div className="drawer-from-left absolute inset-y-0 start-0 w-[272px] max-w-[86%] shadow-deep">
            {sidebar}
            <button onClick={() => setOpen(false)} className="absolute right-3 top-3.5 grid h-9 w-9 place-items-center rounded-md border border-line bg-surface text-heading" aria-label="Close menu"><X size={17} /></button>
          </div>
        </div>
      )}

      <header className="workspace-header sticky top-0 z-30 border-b border-line bg-ivory">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-8">
          <button className="grid h-10 w-10 place-items-center rounded-lg border border-line lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={19} /></button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm"><span className="text-ink-faint">{t(R.name)}</span><span className="mx-2 text-line-strong">/</span><span className="font-medium text-heading">{t(current?.[1] || 'Workspace')}</span></p>
          </div>
          {user.status === 'pending' && <span className="hidden rounded-md bg-brass-light px-2.5 py-1 text-xs font-medium text-brass-dark sm:inline">{t('Pending verification')}</span>}
          {user.role !== 'admin' && <Link to="/products" className="btn-ghost hidden md:inline-flex"><Search size={15} /> {t('Marketplace')}</Link>}
          {user.role === 'buyer' && <Link to="/cart" className="relative grid h-10 w-10 place-items-center rounded-lg border border-line text-slate transition-colors hover:text-heading hover:border-line-strong" aria-label={`Cart, ${cart.count} items`}><ShoppingCart size={17} />{cart.count > 0 && <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-cobalt px-1 text-[10px] font-medium text-white ring-2 ring-ivory">{cart.count}</span>}</Link>}
          {user.role !== 'admin' && <Link to={`/${user.role}/messages`} className="relative hidden h-10 w-10 place-items-center rounded-lg border border-line text-slate transition-colors hover:text-heading hover:border-line-strong sm:grid" aria-label={`Messages${chatUnread ? `, ${chatUnread} unread` : ''}`}><MessageSquare size={17} />{chatUnread > 0 && <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-cobalt px-1 text-[10px] font-medium text-white ring-2 ring-ivory">{chatUnread}</span>}</Link>}
          <ThemeToggle className="hidden sm:grid" />
          <LangSwitch className="hidden sm:grid" />
          <Link to={`/${user.role}/notifications`} className="relative grid h-10 w-10 place-items-center rounded-lg border border-line text-slate transition-colors hover:text-heading hover:border-line-strong" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
            <Bell size={17} />{unread > 0 && <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-cobalt px-1 text-[10px] font-medium text-white ring-2 ring-ivory">{unread}</span>}
          </Link>
          <div className="relative" ref={menuRef}>
            <button onClick={() => setMenu(!menu)} className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 transition-colors hover:bg-surface" aria-haspopup="menu" aria-expanded={menu}>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-surface-3 text-[11px] font-semibold text-heading">{initials}</span>
              <span className="hidden text-left sm:block"><span className="block max-w-[140px] truncate text-[13px] font-medium leading-tight text-heading">{user.name.split(' ')[0]}</span><span className="block text-[11px] capitalize leading-tight text-ink-faint">{user.role}</span></span>
              <ChevronDown size={14} className={`text-slate transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] ${menu ? 'rotate-180' : ''}`} />
            </button>
            {menuMounted && (
              <div data-state={menuState} className="dropdown-panel absolute right-0 top-[calc(100%+8px)] w-60 overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-deep" role="menu">
                <div className="border-b border-line px-3 pb-3 pt-2"><p className="truncate text-sm font-medium text-heading">{user.name}</p><p className="truncate text-xs text-ink-faint">{user.email}</p></div>
                <Link to={`/${user.role}/profile`} role="menuitem" className={`mt-1 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-surface-2 ${user.role === 'admin' ? 'hidden' : ''}`}><User size={15} /> {t('Profile & settings')}</Link>
                {user.role === 'admin' && <Link to="/admin/settings" role="menuitem" className="mt-1 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-surface-2"><Settings size={15} /> {t('Platform settings')}</Link>}
                <Link to="/" role="menuitem" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-surface-2"><ExternalLink size={15} /> {t('Public website')}</Link>
                <button onClick={signOut} role="menuitem" className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-rose-700 hover:bg-rose-50"><LogOut size={15} /> {t('Log out')}</button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main id="main-content" className="mx-auto max-w-[1240px] px-4 pb-24 pt-8 sm:px-8 sm:pt-12 lg:pb-12"><RouteTransition><Outlet /></RouteTransition></main>
      <BottomNav items={MOBILE[user.role].map(([to, label, Icon, kind]) => [to, label, Icon, kind === 'chat' ? chatUnread : kind === 'notes' ? unread : 0, kind === 'exact'])} />
      <Assistant />
    </div>
  );
}
