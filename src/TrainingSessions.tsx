import { useState, type FormEvent } from 'react';
import { errorMessage, request } from './api';
import { EmptyState, Field, formatDate, Notice } from './components';
import { prepareSession, type SessionInput } from './sessionForm';
import { trainingEditStatuses } from './trainingForm';
import type { TrainingDetail, TrainingSession } from './types';

export function TrainingSessions({ training, canManage, onReload }: { training: TrainingDetail; canManage: boolean; onReload?: () => Promise<void> }) {
  const [sessions, setSessions] = useState(training.sessions);
  const [draft, setDraft] = useState<SessionInput | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const canCreate = canManage && trainingEditStatuses[training.status].length > 0;

  function start() {
    setSuccess('');
    setDraft({ title: '', date: training.start_date, start_time: training.start_time, end_time: training.end_time });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !canCreate || saving) return;
    setSaving(true);
    setError('');
    try {
      const { data } = await request<{ data: TrainingSession }>(`/trainings/${training.id}/sessions`, {
        method: 'POST',
        body: JSON.stringify(prepareSession(draft, training)),
      });
      setSessions(current => [...current, data].sort((first, second) => first.date.localeCompare(second.date)));
      setDraft(null);
      setSuccess('Sesión registrada.');
      await onReload?.();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  return <section className="panel sessions-panel" aria-label="Sesiones de capacitación">
    <div className="panel-topline">
      <h3>Sesiones</h3>
      {canCreate && !draft && <button className="button secondary small" onClick={start}>Nueva sesión</button>}
    </div>
    {success && <div className="modal-body"><Notice message={success} kind="success" /></div>}
    {sessions.length === 0 ? <EmptyState title="Aún no hay sesiones registradas" /> : <div className="table-scroll"><table>
      <thead><tr><th>Fecha</th><th>Sesión</th><th>Horario</th></tr></thead>
      <tbody>{sessions.map(session => <tr key={session.id}>
        <td>{formatDate(session.date)}</td><td>{session.title}</td><td>{session.start_time} – {session.end_time}</td>
      </tr>)}</tbody>
    </table></div>}
    {draft && <form onSubmit={submit} aria-label="Registrar sesión">
      <div className="modal-body">
        <Notice message={error} />
        <fieldset className="form-grid catalog-fields" disabled={saving}>
          <Field label="Título de la sesión" wide><input required maxLength={160} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></Field>
          <Field label="Fecha de la sesión" wide><input required type="date" value={draft.date} onChange={event => setDraft({ ...draft, date: event.target.value })} /></Field>
          <Field label="Inicio de la sesión"><input required type="time" value={draft.start_time} onChange={event => setDraft({ ...draft, start_time: event.target.value })} /></Field>
          <Field label="Fin de la sesión"><input required type="time" value={draft.end_time} onChange={event => setDraft({ ...draft, end_time: event.target.value })} /></Field>
        </fieldset>
      </div>
      <div className="modal-actions">
        <button type="button" className="button secondary" disabled={saving} onClick={() => { setDraft(null); setError(''); }}>Cancelar sesión</button>
        <button type="submit" className="button primary" disabled={saving}>{saving ? 'Guardando…' : 'Registrar sesión'}</button>
      </div>
    </form>}
  </section>;
}
