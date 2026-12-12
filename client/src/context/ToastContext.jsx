import { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

const Ctx = createContext(null);
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const close = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback((message, type = 'success') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => close(id), 4000);
  }, [close]);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] flex w-[340px] max-w-[calc(100vw-2.5rem)] flex-col gap-2" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="relative flex items-start gap-3 overflow-hidden rounded-2xl border border-line bg-surface p-4 pr-10 text-sm text-heading shadow-deep animate-sheet">
            <span className={`absolute inset-y-0 left-0 w-1 ${t.type === 'error' ? 'bg-rose-400' : 'bg-cobalt'}`} />
            {t.type === 'error' ? <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-600" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-cobalt-300" />}
            <span className="leading-snug">{t.message}</span>
            <button onClick={() => close(t.id)} className="absolute right-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-md text-ink-faint hover:bg-surface-2 hover:text-heading" aria-label="Dismiss"><X size={14} /></button>
            <span className="absolute bottom-0 left-0 h-[2px] bg-cobalt/20" style={{ animation: 'toastbar 4s linear both' }} />
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
