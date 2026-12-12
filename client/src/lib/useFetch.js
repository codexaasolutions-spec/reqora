import { useState, useEffect, useCallback } from 'react';
import api, { errMsg } from './api';

// Fetches `url` with `params`; refetches when they change. Returns { data, loading, error, reload }.
export default function useFetch(url, params, enabled = true) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');
  const key = JSON.stringify(params || {});
  const load = useCallback(() => {
    if (!enabled) return Promise.resolve();
    setLoading(true); setError('');
    return api.get(url, { params: JSON.parse(key) }).then((r) => setData(r.data)).catch((e) => setError(errMsg(e))).finally(() => setLoading(false));
  }, [url, key, enabled]);
  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: load };
}
