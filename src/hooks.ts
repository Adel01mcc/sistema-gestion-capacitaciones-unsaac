import { useEffect, useState } from 'react';
import { errorMessage, request } from './api';
import type { ListResponse, PageMeta } from './types';

export function usePaged<T>(path: string, load?: (path: string, signal: AbortSignal) => Promise<ListResponse<T>>) {
  const [data, setData] = useState<T[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError('');
    const result = load ? load(path, signal) : request<ListResponse<T>>(path, { signal });
    result.then((result) => {
      if (!signal.aborted) { setData(result.data); setMeta(result.meta); }
    }).catch((failure: unknown) => { if (!signal.aborted) setError(errorMessage(failure)); })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, revision, load]);
  return { data, meta, loading, error, reload: () => setRevision((value) => value + 1) };
}
