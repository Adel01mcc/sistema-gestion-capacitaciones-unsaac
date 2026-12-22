import { useEffect, useState } from 'react';
import { errorMessage } from './api';
import { Loading, Notice } from './components';
import { catalog } from './participationApi';

type Loader<T> = (key: string, signal: AbortSignal) => Promise<T[]>;

// Al cambiar de sede, curso o sesión nunca ofrecer las opciones de la consulta anterior.
export function useRows<T>(key: string, load: Loader<T> = catalog<T>) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; revision: number; data: T[]; error: string }>();
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const signal = controller.signal;
    load(key, signal).then(data => {
      if (!signal.aborted) setResult({ key, revision, data, error: '' });
    }).catch(e => {
      if (!signal.aborted) setResult({ key, revision, data: [], error: errorMessage(e) });
    });
    return () => controller.abort();
  }, [key, revision, load]);
  const current = result?.key === key && result.revision === revision ? result : undefined;
  return {
    loading: Boolean(key && !current), data: current?.data ?? [], error: current?.error ?? '',
    reload: () => setRevision(r => r + 1),
  };
}

export function Feedback({ query }: { query: { error: string; loading: boolean; reload: () => void } }) {
  if (query.loading) return <Loading />;
  return query.error ? <div><Notice message={query.error} />
    <button type="button" className="button secondary small" onClick={query.reload}>Reintentar</button></div> : null;
}

export function Picker<T extends { id: number }>({ label, value, rows, onChange, name, disabled, placeholder }: {
  label: string; value: number; rows: T[]; onChange: (id: number) => void;
  name: (row: T) => string; disabled?: boolean; placeholder?: string;
}) {
  return <label className="field">{label}
    <select aria-label={label} disabled={disabled} value={value} onChange={e => onChange(Number(e.target.value))}>
      <option value={0}>{placeholder || 'Seleccionar…'}</option>
      {rows.map(row => <option key={row.id} value={row.id}>{name(row)}</option>)}
    </select>
  </label>;
}

export function EnrollmentAction({ active, disabled, onChange }: {
  active: boolean; disabled: boolean; onChange: () => void;
}) {
  return <button type="button" className="button secondary small" disabled={disabled} onClick={onChange}>
    {active ? 'Cancelar inscripción' : 'Reactivar inscripción'}
  </button>;
}
