import { useState, type ReactNode } from 'react';
import { errorMessage, request } from './api';
import { EmptyState, formatDate, Icon, Loading, Modal, Notice, Pagination, StatusBadge } from './components';
import { usePaged } from './hooks';
import { trainingEditStatuses } from './trainingForm';
import type { Training } from './types';

type TrainingSummary = Pick<Training, 'id' | 'code' | 'title' | 'start_date' | 'end_date' | 'status'>;

function TrainingRows({ trainings, action }: { trainings: TrainingSummary[]; action?: (training: TrainingSummary) => ReactNode }) {
  return <div className="table-scroll"><table>
    <thead><tr><th>Capacitación</th><th>Período</th><th>Estado</th>{action && <th>Acción</th>}</tr></thead>
    <tbody>{trainings.map(training => <tr key={training.id}>
      <td>{training.title}<span className="table-subtext">{training.code}</span></td>
      <td>{formatDate(training.start_date)} – {formatDate(training.end_date)}</td>
      <td><StatusBadge status={training.status} /></td>
      {action && <td>{action(training)}</td>}
    </tr>)}</tbody>
  </table></div>;
}

function TrainingAssociation({ path, onSaved }: { path: string; onSaved: () => void }) {
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<TrainingSummary | null>(null);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState('');
  const query = new URLSearchParams({ search, page: String(page), pageSize: '10' });
  const { data, meta, loading, error, reload } = usePaged<TrainingSummary>(`/trainings?${query}`);

  async function associate(id: number) {
    setPending(true);
    setFailure('');
    try {
      await request(`${path}/${id}`, { method: 'PUT', body: '{}' });
      onSaved();
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return <section className="panel" aria-label="Asociar capacitación">
    <form className="filter-bar catalog-filter" onSubmit={event => { event.preventDefault(); setSelected(null); setPage(1); setSearch(draft.trim()); }}>
      <div className="search-input"><Icon name="search" /><input maxLength={160} aria-label="Buscar capacitación para asociar" placeholder="Título o código…" value={draft} onChange={event => setDraft(event.target.value)} /></div>
      <button className="button secondary" type="submit">Buscar</button>
    </form>
    {failure && <div className="modal-body"><Notice message={failure} /></div>}
    {loading ? <Loading /> : error ? <div className="modal-body"><Notice message={error} /><button className="button secondary" onClick={reload}>Reintentar</button></div>
      : data.length === 0 ? <EmptyState title="No hay capacitaciones para asociar" />
      : <><TrainingRows trainings={data} action={training => <button type="button" className="button secondary small"
        disabled={pending || trainingEditStatuses[training.status].length === 0}
        aria-pressed={selected?.id === training.id}
        onClick={() => setSelected(training)}>Asociar</button>} />
        <Pagination meta={meta} onPage={next => { setSelected(null); setPage(next); }} /></>}
    {selected && <div className="modal-actions">
      <span>{selected.code} · {selected.title}</span>
      <button type="button" className="button primary" disabled={pending}
        onClick={() => associate(selected.id)}>Confirmar vínculo</button>
    </div>}
  </section>;
}

export function CatalogTrainings({ path, name, canManage, onClose }: { path: string; name: string; canManage: boolean; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [success, setSuccess] = useState('');
  const { data, meta, loading, error, reload } = usePaged<TrainingSummary>(`${path}?page=${page}&pageSize=10`);

  return <Modal title="Capacitaciones relacionadas" description={name} onClose={onClose}>
    <div className="modal-body">
      <Notice message={success} kind="success" />
      {loading ? <Loading /> : error ? <><Notice message={error} /><button className="button secondary" onClick={reload}>Reintentar</button></>
        : data.length === 0 ? <EmptyState title="Aún no hay capacitaciones relacionadas" />
        : <><TrainingRows trainings={data} /><Pagination meta={meta} onPage={setPage} /></>}
      {adding && <TrainingAssociation path={path} onSaved={() => {
        setAdding(false);
        setSuccess('Capacitación asociada.');
        setPage(1);
        reload();
      }} />}
    </div>
    <div className="modal-actions">
      <button className="button secondary" onClick={onClose}>Cerrar</button>
      {canManage && <button className="button primary" onClick={() => { setAdding(value => !value); setSuccess(''); }}>
        {adding ? 'Cancelar asociación' : 'Asociar capacitación'}
      </button>}
    </div>
  </Modal>;
}
