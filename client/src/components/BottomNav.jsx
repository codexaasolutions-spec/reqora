import { Link, useLocation } from 'react-router-dom';
import { useT } from '../context/LangContext';

// Phone-only tab bar fixed to the bottom of the screen. items: [to, label, Icon, badge?, exact?]
export default function BottomNav({ items }) {
  const { pathname } = useLocation(); const t = useT();
  const active = items
    .filter(([to, , , , exact]) => (exact ? pathname === to : pathname === to || pathname.startsWith(`${to}/`)))
    .sort((a, b) => b[0].length - a[0].length)[0]?.[0];
  return (
    <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ivory/95 backdrop-blur lg:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <ul className="mx-auto grid max-w-md" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map(([to, label, Icon, badge]) => {
          const on = active === to;
          return (
            <li key={to}>
              <Link to={to} aria-current={on ? 'page' : undefined} className={`flex flex-col items-center gap-1 py-2 text-[11px] font-medium transition ${on ? 'text-heading' : 'text-slate hover:text-heading'}`}>
                <span className="relative">
                  <Icon size={20} strokeWidth={on ? 2.2 : 1.8} />
                  {badge > 0 && <span className="absolute -right-2 -top-1.5 min-w-[16px] rounded-full bg-cobalt px-1 text-center text-[10px] font-semibold leading-4 text-white">{badge > 9 ? '9+' : badge}</span>}
                </span>
                {t(label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
