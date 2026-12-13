import { useState } from 'react';
import { Search } from 'lucide-react';
import useFetch from '../lib/useFetch';
import { useAuth } from '../context/AuthContext';
import { PageHeader, State, Empty, Pager } from '../components/ui';
import RequestCard from '../components/RequestCard';
import { Stagger } from '../components/Motion';

// Open buyer requests (seller) or sourcing opportunities (supplier).
export default function Feed() {
  const { user } = useAuth();
  const [q, setQ] = useState(''); const [category, setCategory] = useState(''); const [page, setPage] = useState(1); const [sort, setSort] = useState('newest');
  const cats = useFetch('/categories');
  const d = useFetch('/requests/feed', { q: q || undefined, category: category || undefined, page, sort: sort === 'best' ? 'best' : undefined });
  const sup = user.role === 'supplier';
  return (
    <>
      <PageHeader eyebrow={sup ? 'Sourcing' : 'Demand'} title={sup ? 'Sourcing opportunities' : 'Buyer requests'}
        subtitle={sup ? 'Requests sellers could not supply, escalated automatically or by a seller. Quote the ones you can source.' : 'Live buyer demand. Requests in your categories notify you as they arrive.'} />
      <div className="feed-toolbar mb-6 flex flex-col gap-3 rounded-xl border border-line bg-surface p-3  sm:flex-row sm:items-center">
        <div className="relative flex-1"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" /><input className="input border-transparent bg-transparent pl-10 hover:border-transparent focus:bg-ivory-50" placeholder={sup ? 'Search opportunities' : 'Search buyer requests'} aria-label="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {[{ _id: '', name: 'All' }, ...(cats.data?.items || [])].map((c) => (
            <button key={c._id} onClick={() => { setCategory(c._id); setPage(1); }} className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition ${category === c._id ? 'bg-cobalt text-white' : 'text-slate hover:bg-ivory-200'}`}>{c.path || c.name}</button>))}
        </div>
        {!sup && <select className="input w-auto shrink-0 py-2 text-sm" aria-label="Sort requests" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}><option value="newest">Newest</option><option value="best">Best match</option></select>}
      </div>
      <State f={d} empty={d.data && !d.data.items.length && <Empty title={sup ? 'No open opportunities' : 'No requests to show'} hint={sup ? 'Escalated requests appear here when sellers cannot supply them.' : 'New buyer requests will appear here.'} />}>
        <Stagger replay={d.data?.items.map((r) => r._id).join()} step={45} className="grid gap-4 xl:grid-cols-2" itemClassName="[&>*]:h-full">{d.data?.items.map((r) => <RequestCard key={r._id} request={r} to={`/${user.role}/requests/${r._id}`} sourcing={sup} />)}</Stagger>
        <Pager page={page} pages={d.data?.pages} onChange={setPage} />
      </State>
    </>
  );
}
