import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

// Shopping cart kept in the browser. Prices and stock are re-checked by the server at checkout.
const Ctx = createContext(null);
export const useCart = () => useContext(Ctx);
const KEY = 'reqora_cart';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };

export function CartProvider({ children }) {
  const [items, setItems] = useState(read);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(items)); }, [items]);
  useEffect(() => {
    const sync = (e) => { if (e.key === KEY) setItems(read()); };
    window.addEventListener('storage', sync); return () => window.removeEventListener('storage', sync);
  }, []);

  // p: product as returned by the API (with seller populated).
  const add = useCallback((p, quantity = 1) => setItems((list) => {
    const max = Math.max(1, p.stock || 1);
    const at = list.findIndex((i) => i.product === p._id);
    if (at >= 0) return list.map((i, k) => (k === at ? { ...i, quantity: Math.min(max, i.quantity + quantity), stock: p.stock, price: p.price } : i));
    return [...list, { product: p._id, name: p.name, image: p.image, price: p.price, stock: p.stock, quantity: Math.min(max, quantity), seller: p.seller?._id || p.seller, sellerName: p.seller?.businessName || p.seller?.name || 'Seller' }];
  }), []);
  const update = useCallback((id, quantity) => setItems((list) => list.map((i) => (i.product === id ? { ...i, quantity: Math.max(1, Math.min(i.stock || quantity, quantity)) } : i))), []);
  const remove = useCallback((id) => setItems((list) => list.filter((i) => i.product !== id)), []);
  const clear = useCallback(() => setItems([]), []);
  const count = items.reduce((s, i) => s + i.quantity, 0);
  const value = useMemo(() => ({ items, add, update, remove, clear, count }), [items, add, update, remove, clear, count]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
