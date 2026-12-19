import { useEffect, useState, type FormEvent } from 'react';
import { errorMessage, request } from './api';
import { Field, formatDate, Loading, Notice, Pagination } from './components';
import { usePaged } from './hooks';
import type { AttendanceRecord, AttendanceStatus, TrainingDetail, User } from './types';

export function TrainingParticipation({ training, user, onReload }: { training: TrainingDetail; user: User; onReload: () => Promise<void> }) {
  const canManage = user.permissions.includes('trainings.manage');
  const canAttend = canManage || (user.permissions.includes('teaching.manage') && training.instructor_id === user.id);
  const canReadAttendance = canAttend || (user.permissions.includes('learning.view') && training.enrollments.some(row => row.participant_id === user.id));
  const closed = ['finalizada', 'cancelada'].includes(training.status);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [pending, setPending] = useState(false);
  const [sessionId, setSessionId] = useState('');
  const [attendance, setAttendance] = useState<Record<number, AttendanceStatus | ''>>({});
  const [loading, setLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [attendancePage, setAttendancePage] = useState(1);
  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    setLoading(true); setAttendanceError(''); setAttendance({});
    request<{ data: AttendanceRecord[] }>(`/sessions/${sessionId}/attendance`)
      .then(({ data }) => { if (active) setAttendance(Object.fromEntries(data.map(row => [row.enrollment_id, row.status]))); })
      .catch(failure => { if (active) setAttendanceError(errorMessage(failure)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [sessionId, attempt]);
  async function mutate(operation: () => Promise<unknown>, message: string) {
    setPending(true); setError(''); setSuccess('');
    try { await operation(); await onReload(); setSuccess(message); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setPending(false); }
  }
  const activeEnrollments = training.enrollments.filter(row => row.status === 'inscrito');
  const visibleEnrollments = activeEnrollments.slice((attendancePage - 1) * 100, attendancePage * 100);
  return <div className="participation">
    <Notice message={error} /><Notice message={success} kind="success" />
    <section aria-label="Cupos e inscripciones">
      <h3>Inscripciones</h3>
      <p className="muted">{training.enrolled_count} inscritos · {training.available_seats} cupos disponibles de {training.capacity}</p>
      {closed && <p className="muted">La capacitación está cerrada para cambios académicos.</p>}
      {canManage && !closed && <EnrollmentForm disabled={pending || training.available_seats === 0} onEnroll={(id) => mutate(() => request(`/trainings/${training.id}/enrollments`, { method: 'POST', body: JSON.stringify({ participant_id: id }) }), 'Inscripción registrada.')} />}
      {training.enrollments.length === 0 ? <p className="muted">No hay inscripciones registradas.</p> : <ul className="participation-list">{training.enrollments.map(row => <li key={row.id}><span>{row.participant_name} <small>· {row.status === 'inscrito' ? 'Inscrito' : 'Cancelado'}</small></span>{canManage && !closed && <button className="button secondary small" disabled={pending || (row.status === 'cancelado' && training.available_seats === 0)} onClick={() => mutate(() => request(`/enrollments/${row.id}`, { method: 'PATCH', body: JSON.stringify({ status: row.status === 'inscrito' ? 'cancelado' : 'inscrito' }) }), 'Inscripción actualizada.')}>{row.status === 'inscrito' ? 'Cancelar inscripción' : 'Reactivar inscripción'}</button>}</li>)}</ul>}
    </section>
    <section aria-label="Sesiones y asistencia">
      <h3>Sesiones y asistencia</h3>
      {canManage && !closed && <SessionForm training={training} disabled={pending} onCreate={(input) => mutate(() => request(`/trainings/${training.id}/sessions`, { method: 'POST', body: JSON.stringify(input) }), 'Sesión registrada.')} />}
      {training.sessions.length === 0 ? <p className="muted">No hay sesiones registradas.</p> : !canReadAttendance ? <ul className="participation-list">{training.sessions.map(row => <li key={row.id}>{formatDate(row.date)} · {row.title} ({row.start_time}–{row.end_time})</li>)}</ul> : <>
        <Field label="Sesión para consultar asistencia"><select aria-label="Sesión para consultar asistencia" disabled={pending} value={sessionId} onChange={event => { setSessionId(event.target.value); setAttendancePage(1); setSuccess(''); }}><option value="">Seleccione una sesión</option>{training.sessions.map(row => <option key={row.id} value={row.id}>{formatDate(row.date)} · {row.title} ({row.start_time}–{row.end_time})</option>)}</select></Field>
        {sessionId && <><Notice message={attendanceError} />{attendanceError && <button className="button secondary small" onClick={() => setAttempt(value => value + 1)}>Reintentar asistencia</button>}{loading ? <Loading /> : !attendanceError && <form onSubmit={event => {
          event.preventDefault();
          const records = visibleEnrollments.flatMap(row => attendance[row.id] ? [{ enrollment_id: row.id, status: attendance[row.id] }] : []);
          void mutate(() => request(`/sessions/${sessionId}/attendance`, { method: 'PUT', body: JSON.stringify({ records }) }), 'Asistencia guardada.');
        }}><p className="muted">Sin registrar no equivale a ausente. Se guardan las marcas de esta página al confirmar.</p>
          <div className="table-scroll"><table><thead><tr><th>Participante</th><th>Asistencia</th></tr></thead><tbody>{visibleEnrollments.map(row => <tr key={row.id}><td>{row.participant_name}</td><td>{canAttend && !closed ? <select disabled={pending} aria-label={`Asistencia de ${row.participant_name}`} value={attendance[row.id] ?? ''} onChange={event => setAttendance(value => ({ ...value, [row.id]: event.target.value as AttendanceStatus | '' }))}><option value="" disabled>Sin registrar</option><option value="presente">Presente</option><option value="ausente">Ausente</option><option value="tardanza">Tardanza</option></select> : <span>{({ presente: 'Presente', ausente: 'Ausente', tardanza: 'Tardanza' } as Record<string, string>)[attendance[row.id] ?? ''] ?? 'Sin registrar'}</span>}</td></tr>)}</tbody></table></div>
          {canAttend && !closed && <button className="button primary small" disabled={pending || !visibleEnrollments.some(row => attendance[row.id])}>Guardar asistencia</button>}
          <Pagination meta={{ page: attendancePage, pageSize: 100, total: activeEnrollments.length, totalPages: Math.ceil(activeEnrollments.length / 100) }} onPage={value => { if (!pending) setAttendancePage(value); }} />
        </form>}</>}
      </>}
    </section>
  </div>;
}

function EnrollmentForm({ disabled, onEnroll }: { disabled: boolean; onEnroll: (id: number) => Promise<void> }) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState('');
  const { data, meta, error, loading, reload } = usePaged<Pick<User, 'id' | 'first_name' | 'last_name' | 'active'>>(`/participants?${new URLSearchParams({ search: query, page: String(page), pageSize: '10' })}`);
  return <div className="participation-form">
    <form className="filter-bar" onSubmit={event => { event.preventDefault(); setQuery(search.trim()); setPage(1); setSelected(''); }}><Field label="Buscar participante"><input value={search} maxLength={160} onChange={event => setSearch(event.target.value)} placeholder="Nombre o correo" /></Field><button className="button secondary small">Buscar participante</button></form>
    <Notice message={error} />{error && <button className="button secondary small" onClick={reload}>Reintentar participantes</button>}
    {loading ? <Loading /> : !error && <><form className="participation-inline" onSubmit={event => { event.preventDefault(); void onEnroll(Number(selected)); }}><Field label="Participante para inscribir"><select aria-label="Participante para inscribir" value={selected} onChange={event => setSelected(event.target.value)} required><option value="">Seleccione participante activo</option>{data.filter(row => row.active).map(row => <option key={row.id} value={row.id}>{row.first_name} {row.last_name}</option>)}</select></Field><button className="button primary small" disabled={disabled || !selected}>Inscribir participante</button></form><Pagination meta={meta} onPage={value => { setPage(value); setSelected(''); }} /></>}
  </div>;
}

function SessionForm({ training, disabled, onCreate }: { training: TrainingDetail; disabled: boolean; onCreate: (input: { title: string; date: string }) => Promise<void> }) {
  const [date, setDate] = useState(training.start_date);
  const [title, setTitle] = useState('');
  function submit(event: FormEvent) { event.preventDefault(); void onCreate({ date, title }); }
  return <form className="participation-form" onSubmit={submit}><div className="form-grid"><Field label="Título de sesión"><input value={title} onChange={event => setTitle(event.target.value)} required maxLength={160} /></Field><Field label="Fecha de sesión" hint={`Horario heredado: ${training.start_time}–${training.end_time}`}><input type="date" value={date} min={training.start_date} max={training.end_date} onChange={event => setDate(event.target.value)} required /></Field></div><button className="button secondary small" disabled={disabled}>Registrar sesión</button></form>;
}

