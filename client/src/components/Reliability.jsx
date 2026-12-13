// Seller reliability indicator: score from reviews, completed vs cancelled orders and disputes (tooltip lists the factors).
const RELIABILITY_TONE = { excellent: 'bg-emerald-50 text-emerald-700', good: 'bg-cobalt-50 text-cobalt-700', fair: 'bg-amber-50 text-amber-700', low: 'bg-rose-50 text-rose-700', new: 'bg-surface-2 text-slate' };
export default function Reliability({ r }) {
  if (!r) return null;
  const label = r.level === 'new' ? 'New seller' : `Reliability ${r.score}/100`;
  const tip = r.level === 'new' ? 'Fewer than 3 finished orders and no reviews yet.' : `${r.factors}. ${r.completed} completed, ${r.cancelled} cancelled, ${r.disputes} disputes, ${r.rating?.count || 0} reviews.`;
  return <span title={tip} className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${RELIABILITY_TONE[r.level] || RELIABILITY_TONE.new}`}>{label}</span>;
}
