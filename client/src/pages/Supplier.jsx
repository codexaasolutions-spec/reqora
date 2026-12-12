import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import api, { errMsg, money, dateFmt } from '../lib/api';
import useFetch from '../lib/useFetch';
import { useToast } from '../context/ToastContext';
import { PageHeader, State, Empty, Badge, Table, Tabs } from '../components/ui';

const STAGES = ['not_started', 'sourcing', 'shipped', 'delivered'];
const NEXT = { sourcing: 'shipped', shipped: 'delivered' };

// Fulfilment stepper for an accepted sourcing offer.
const Stepper = ({ value }) => {
  const at = STAGES.indexOf(value);
  return (
    <ol className="flex items-center gap-1" aria-label={`Fulfilment: ${value}`}>
      {STAGES.slice(1).map((s, i) => {
        const done = at >= i + 1;
        return (
          <li key={s} className="flex items-center gap-1">
            <span className={`grid h-6 w-6 place-items-center rounded-full text-[10px] font-semibold ${done ? 'bg-emerald-500 text-white' : 'bg-ivory-200 text-ink-faint'}`} title={s}>{done ? <Check size={12} /> : i + 1}</span>
            <span className={`hidden text-[11px] font-semibold capitalize xl:inline ${done ? 'text-heading' : 'text-ink-faint'}`}>{s}</span>
            {i < 2 && <span className={`mx-1 h-px w-5 ${at >= i + 2 ? 'bg-emerald-500' : 'bg-line-strong'}`} />}
          </li>);
      })}
    </ol>
  );
};

export function SupplierOffers() {
  const toast = useToast(); const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || '';
  const d = useFetch('/sourcing-offers/mine');
  const act = async (fn, ok) => { try { await fn(); toast(ok); d.reload(); } catch (x) { toast(errMsg(x), 'error'); } };
  const items = d.data?.items || []; const count = (s) => items.filter((o) => o.status === s).length;
  const shown = items.filter((o) => !tab || o.status === tab);
  const accepted = tab === 'accepted';
  return (
    <>
      <PageHeader eyebrow="Sourcing" title={accepted ? 'Accepted work' : 'My sourcing offers'} subtitle={accepted ? 'Offers sellers selected. Move each one through fulfilment as goods progress.' : 'Every quote you have submitted. Withdraw pending quotes or update fulfilment once selected.'}
        action={<Link to="/supplier/requests" className="btn-primary">Find opportunities <ArrowRight size={15} /></Link>} />
      <div className="mb-5"><Tabs value={tab} onChange={(v) => setSp(v ? { tab: v } : {})} items={[['', 'All', items.length], ['pending', 'Pending', count('pending')], ['accepted', 'Accepted', count('accepted')], ['rejected', 'Declined', count('rejected')], ['withdrawn', 'Withdrawn', count('withdrawn')]]} /></div>
      <State f={d} empty={d.data && !shown.length && <Empty title={accepted ? 'No accepted work yet' : tab ? 'No offers with this status' : 'No offers yet'} hint="Open a sourcing opportunity and submit your first quote." action={<Link to="/supplier/requests" className="btn-primary">Browse opportunities</Link>} />}>
        <Table head={['Opportunity', 'Unit cost', 'Qty', 'Lead time', 'Status', 'Fulfilment', 'Submitted', '']}>
          {shown.map((o) => (
            <tr key={o._id}><td className="td max-w-[240px]"><Link className="block truncate font-semibold text-heading hover:text-cobalt-700" to={`/supplier/requests/${o.request?._id}`}>{o.request?.title}</Link></td>
              <td className="td font-serif text-lg text-heading">{money(o.price)}</td><td className="td">{o.quantity}</td><td className="td">{o.deliveryDays} days</td>
              <td className="td"><Badge status={o.status} /></td><td className="td">{o.status === 'accepted' ? <Stepper value={o.fulfillment} /> : <span className="text-ink-faint">—</span>}</td><td className="td tnum text-xs text-slate">{dateFmt(o.createdAt)}</td>
              <td className="td"><div className="flex justify-end gap-2">
                {o.status === 'pending' && <button className="btn-danger btn-sm" onClick={() => act(() => api.post(`/sourcing-offers/${o._id}/withdraw`), 'Offer withdrawn')}>Withdraw</button>}
                {o.status === 'accepted' && NEXT[o.fulfillment] && <button className="btn-primary btn-sm" onClick={() => act(() => api.patch(`/sourcing-offers/${o._id}/fulfillment`, { fulfillment: NEXT[o.fulfillment] }), `Marked ${NEXT[o.fulfillment]}`)}>Mark {NEXT[o.fulfillment]}</button>}</div></td></tr>))}
        </Table>
      </State>
    </>
  );
}
