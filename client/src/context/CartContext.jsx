import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';

// Shopping cart kept in the browser, one per account (plus one for guests).
// Prices and stock are re-checked by the server at checkout.
const Ctx = createContext(null);
export const useCart = () => useContext(Ctx);
const KEY = 'reqora_cart';
const keyFor = (owner) => `${KEY}_${owner || 'guest'}`;
// A cart line is one product with one set of chosen options (variant), so the same product can appear twice.
export const lineKey = (i) => i.key || i.product;
const read = (owner) => { try { return JSON.parse(localStorage.getItem(keyFor(owner))) || []; } catch { return []; } };

// The old cart was shared by everyone using this browser: drop it.
try { localStorage.removeItem(KEY); } catch { /* ignore */ }

// Adds the guest's lines to an account's cart (used when a guest signs in).
const merge = (base, extra) => extra.reduce((list, item) => {
  const at = list.findIndex((i) => lineKey(i) === lineKey(item));
  if (at < 0) return [...list, item];
  return list.map((i, k) => (k === at ? { ...i, quantity: Math.min(Math.max(1, item.stock || i.stock || 1), i.quantity + item.quantity) } : i));
}, base);

export function CartProvider({ children }) {
  const { user, loading } = useAuth();
  const owner = user?._id ? String(user._id) : null;
  const [cart, setCart] = useState(() => ({ owner: null, items: read(null) }));
  const items = cart.items;

  // Switch carts when someone signs in or out.
  useEffect(() => {
    if (loading) return;
    setCart((c) => {
      if (c.owner === owner) return c;
      let next = read(owner);
      if (!c.owner && owner && c.items.length) {
        next = merge(next, c.items);
        localStorage.removeItem(keyFor(null));
      }
      return { owner, items: next };
    });
  }, [owner, loading]);

  useEffect(() => { localStorage.setItem(keyFor(cart.owner), JSON.stringify(cart.items)); }, [cart]);
  useEffect(() => {
    const sync = (e) => { if (e.key === keyFor(cart.owner)) setCart((c) => ({ ...c, items: read(c.owner) })); };
    window.addEventListener('storage', sync); return () => window.removeEventListener('storage', sync);
  }, [cart.owner]);

  const setItems = useCallback((fn) => setCart((c) => ({ ...c, items: fn(c.items) })), []);

  // p: product as returned by the API (with seller populated).
  // variant: { Colour: 'Black', Size: 'M' } for products with option groups.
  const add = useCallback((p, quantity = 1, variant = {}) => setItems((list) => {
    const max = Math.max(1, p.stock || 1);
    const label = Object.entries(variant).map(([k, v]) => `${k}: ${v}`).join(' · ');
    const key = label ? `${p._id}|${label}` : p._id;
    const at = list.findIndex((i) => lineKey(i) === key);
    if (at >= 0) return list.map((i, k) => (k === at ? { ...i, quantity: Math.min(max, i.quantity + quantity), stock: p.stock, price: p.price } : i));
    return [...list, { key, product: p._id, variant, variantLabel: label, name: p.name, image: p.image, price: p.price, stock: p.stock, quantity: Math.min(max, quantity), seller: p.seller?._id || p.seller, sellerName: p.seller?.businessName || p.seller?.name || 'Seller' }];
  }), [setItems]);
  const update = useCallback((key, quantity) => setItems((list) => list.map((i) => (lineKey(i) === key ? { ...i, quantity: Math.max(1, Math.min(i.stock || quantity, quantity)) } : i))), [setItems]);
  const remove = useCallback((key) => setItems((list) => list.filter((i) => lineKey(i) !== key)), [setItems]);
  const clear = useCallback(() => setItems(() => []), [setItems]);
  const count = items.reduce((s, i) => s + i.quantity, 0);
  const value = useMemo(() => ({ items, add, update, remove, clear, count }), [items, add, update, remove, clear, count]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
