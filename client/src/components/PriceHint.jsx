import { useState } from 'react';
import { TrendingUp } from 'lucide-react';
import api, { money, errMsg } from '../lib/api';

// Dynamic price suggestion: the market range for similar items, nudged by current buyer demand.
// Runs on request (a button) so typing never triggers searches. The seller keeps full control of the price.
export default function PriceHint({ name, category, condition, onUse }) {
  const [x, setX] = useState(null); const [busy, setBusy] = useState(false);
  const load = async () => {
    setBusy(true);
    try { const { data } = await api.get('/products/price-suggestion', { params: { name, category: category || undefined, condition: condition && condition !== 'any' ? condition : undefined } }); setX(data); }
    catch (e) { setX({ enough: false, message: errMsg(e) }); } finally { setBusy(false); }
  };
  const tone = { high: 'text-emerald-700', low: 'text-amber-700', normal: 'text-slate' };
  return (
    <div className="col-span-full">
      <button type="button" className="inline-flex items-center gap-1.5 text-xs font-medium text-cobalt hover:underline disabled:opacity-50" disabled={busy || String(name || '').trim().length < 3} onClick={load}>
        <TrendingUp size={13} /> {busy ? 'Checking the market…' : x ? 'Check again' : 'Suggest a price'}
      </button>
      {x && (x.enough ? (
        <div className="mt-2 rounded-xl border border-line bg-surface-2 p-3 text-sm">
          <p className="text-heading">Similar items sell for <span className="tnum font-semibold">{money(x.low)}–{money(x.high)}</span> (middle {money(x.median)}, from {x.count} prices).</p>
          <p className={`mt-1 text-xs ${tone[x.demand]}`}>Demand: {x.demand}. {x.note}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className="btn-secondary btn-sm" onClick={() => onUse(String(x.suggested))}>Use {money(x.suggested)}</button>
            {x.examples?.length > 0 && <span className="text-[11px] text-ink-faint">e.g. {x.examples.slice(0, 2).map((e) => `${e.name} ${money(e.price)}`).join(' · ')}</span>}
          </div>
        </div>
      ) : <p className="mt-1 text-xs text-ink-faint">{x.message}</p>)}
    </div>
  );
}
