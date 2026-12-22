import { useEffect, useState, type FormEvent } from 'react';
import { request, errorMessage } from './api';
import { EmptyState, Field, Loading, Notice, Pagination } from './components';
import { usePaged } from './hooks';
import type { Enrollment, ListResponse, TrainingDetail, User } from './types';

function CertificateLink({ row, user }: { row: Enrollment; user: User }) {
  return row.certificate?.status === 'vigente' && (row.participant_id === user.id || user.permissions.includes('certificates.manage'))
    ? <a className="button secondary small" href={`/api/certificates/${row.certificate.id}/download`}>Descargar certificado</a>
    : <span className="muted">{row.certificate?.status === 'anulado' ? 'Certificado anulado' : 'Sin certificado'}</span>;
}

export function ResultsPage({ user }: { user: User }) {
  const [page, setPage] = useState(1);
  const { data, meta, loading, error, reload } = usePaged<Enrollment>(`/enrollments?page=${page}&pageSize=10`);
  const [message, setMessage] = useState(''), [success, setSuccess] = useState(''), [pending, setPending] = useState(false);
  async function issue(row: Enrollment) {
    setMessage(''); setSuccess(''); setPending(true);
    try {
      await request(`/enrollments/${row.id}/certificate`, { method: 'POST', body: '{}' });
      setSuccess('Certificado disponible para descarga.'); reload();
    } catch (failure) { setMessage(errorMessage(failure)); } finally { setPending(false); }
  }
  return <>
    <div className="page-heading"><div><p className="eyebrow">FORMACIÓN Y LOGROS</p><h1>Resultados y certificados</h1><p>Consulta la asistencia, las evaluaciones y los certificados disponibles.</p></div></div>
    <Notice message={error || message} /><Notice message={success} kind="success" />
    <section className="panel"><div className="panel-topline"><h2>Resultados de capacitación</h2></div>
      {loading ? <Loading /> : error ? <button className="button secondary" onClick={reload}>Reintentar</button> : data.length === 0 ? <EmptyState title="Sin resultados para mostrar" description="Las inscripciones disponibles para tu cuenta aparecerán aquí." /> :
        <div className="table-scroll"><table><thead><tr><th>Capacitación</th><th>Participante</th><th>Asistencia</th><th>Evaluación</th><th>Certificado</th></tr></thead><tbody>{data.map(row => <tr key={row.id}>
          <td><strong>{row.training_title}</strong><span className="table-subtext">{row.training_code} · {row.status === 'inscrito' ? 'Inscrito' : 'Inscripción cancelada'}</span></td>
          <td>{row.participant_name}</td><td>{row.attendance_percentage === null ? 'Pendiente' : `${row.attendance_percentage.toFixed(2)} %`}<span className="table-subtext">{row.attendance_recorded}/{row.session_count} sesiones registradas</span></td>
          <td>{row.evaluation === null ? 'Pendiente' : `${row.evaluation.grade}/20`}<span className="table-subtext">{row.evaluation?.observation}</span></td>
          <td><CertificateLink row={row} user={user} />{user.permissions.includes('certificates.manage') && !row.certificate && <button disabled={pending} className="button primary small" onClick={() => void issue(row)}>Emitir certificado</button>}</td>
        </tr>)}</tbody></table></div>}
      {!loading && <Pagination meta={meta} onPage={setPage} />}
    </section>
  </>;
}

function EvaluationForm({ row, save, pending }: { row: Enrollment; save: (path: string, method: string, value: unknown) => Promise<void>; pending: boolean }) {
  const [grade, setGrade] = useState(row.evaluation?.grade.toString() ?? ''), [observation, setObservation] = useState(row.evaluation?.observation ?? '');
  return <form className="learning-form" onSubmit={event => { event.preventDefault(); void save(`/enrollments/${row.id}/evaluation`, 'PUT', { grade: Number(grade), observation }); }}>
    <Field label={`Nota de ${row.participant_name}`}><input required type="number" min="0" max="20" step="0.01" value={grade} onChange={event => setGrade(event.target.value)} /></Field>
    <Field label={`Observación de ${row.participant_name}`}><input maxLength={2000} value={observation} onChange={event => setObservation(event.target.value)} /></Field>
    <button className="button secondary small" disabled={pending}>Guardar evaluación</button>
  </form>;
}

export function LearningPanel({ training, user }: { training: TrainingDetail; user: User }) {
  const canEnroll = user.permissions.includes('people.manage');
  const canTeach = user.permissions.includes('trainings.manage') || (user.permissions.includes('teaching.manage') && training.instructor_id === user.id);
  const canReadRoster = canEnroll || canTeach || user.permissions.some(p => ['history.view','certificates.manage'].includes(p));
  const open = !['finalizada','cancelada'].includes(training.status);
  const [page, setPage] = useState(1), [participantPage, setParticipantPage] = useState(1), [participantSearch, setParticipantSearch] = useState('');
  const [revision, setRevision] = useState(0), [sessionId, setSessionId] = useState(''), [participantId, setParticipantId] = useState('');
  const [message, setMessage] = useState(''), [success, setSuccess] = useState(''), [pending, setPending] = useState(false);
  const [sessionDate, setSessionDate] = useState(''), [sessionTitle, setSessionTitle] = useState('');
  const [sessions, setSessions] = useState(training.sessions);
  const [enrollments, setEnrollments] = useState<ListResponse<Enrollment> | null>(null);
  const [participants, setParticipants] = useState<ListResponse<Pick<User,'id' | 'first_name' | 'last_name' | 'active'>> | null>(null);
  useEffect(() => {
    let active = true;
    if (canReadRoster) request<ListResponse<Enrollment>>(`/trainings/${training.id}/enrollments?page=${page}&pageSize=10`)
      .then(response => { if (active) setEnrollments(response); }).catch(failure => { if (active) setMessage(errorMessage(failure)); });
    request<{ data: TrainingDetail }>(`/trainings/${training.id}`).then(response => {
      if (!active) return;
      setSessions(response.data.sessions);
      if (!canReadRoster) {
        const own = response.data.enrollments;
        setEnrollments({ data: own, meta: { page: 1, pageSize: 100, total: own.length, totalPages: own.length ? 1 : 0 } });
      }
    }).catch(failure => { if (active) setMessage(errorMessage(failure)); });
    return () => { active = false; };
  }, [training.id, page, revision, canReadRoster]);
  useEffect(() => {
    if (!canEnroll) return;
    let active = true;
    request<NonNullable<typeof participants>>(`/users?role=participante&page=${participantPage}&pageSize=20&search=${encodeURIComponent(participantSearch)}`)
      .then(response => { if (active) setParticipants(response); }).catch(failure => { if (active) setMessage(errorMessage(failure)); });
    return () => { active = false; };
  }, [canEnroll, participantPage, participantSearch]);
  async function save(path: string, method: string, value: unknown) {
    setMessage(''); setSuccess(''); setPending(true);
    try { await request(path, { method, body: JSON.stringify(value) }); setSuccess('Los datos se guardaron correctamente.'); setRevision(value => value + 1); }
    catch (failure) { setMessage(errorMessage(failure)); } finally { setPending(false); }
  }
  function enroll(event: FormEvent) { event.preventDefault(); void save(`/trainings/${training.id}/enrollments`, 'POST', { participant_id: Number(participantId) }); }
  const rows = enrollments?.data.filter(row => row.training_id === training.id) ?? [];
  return <section className="learning-panel" aria-label="Gestión académica">
    <h3>Participación y resultados</h3><Notice message={message} /><Notice message={success} kind="success" />
    {canEnroll && open && <div className="learning-block"><h4>Inscribir participante</h4>
      <Field label="Buscar participante"><input value={participantSearch} maxLength={160} onChange={event => { setParticipantSearch(event.target.value); setParticipantPage(1); }} /></Field>
      <form className="learning-form" onSubmit={enroll}><Field label="Participante"><select required value={participantId} onChange={event => setParticipantId(event.target.value)}><option value="">Seleccionar participante</option>{participants?.data.filter(p => p.active).map(p => <option key={p.id} value={p.id}>{p.first_name} {p.last_name}</option>)}</select></Field><button className="button primary small" disabled={pending}>Inscribir</button></form>
      {participants && <Pagination meta={participants.meta} onPage={setParticipantPage} />}
    </div>}
    {user.permissions.includes('trainings.manage') && open && <form className="learning-form learning-block" onSubmit={event => { event.preventDefault(); void save(`/trainings/${training.id}/sessions`, 'POST', { date: sessionDate, title: sessionTitle }); }}>
      <Field label="Fecha de sesión"><input required type="date" min={training.start_date} max={training.end_date} value={sessionDate} onChange={event => setSessionDate(event.target.value)} /></Field>
      <Field label="Título de sesión"><input required maxLength={160} value={sessionTitle} onChange={event => setSessionTitle(event.target.value)} /></Field><button className="button secondary small" disabled={pending}>Registrar sesión</button>
    </form>}
    {canTeach && open && <Field label="Sesión para registrar asistencia"><select value={sessionId} onChange={event => setSessionId(event.target.value)}><option value="">Seleccionar sesión</option>{sessions.map(s => <option key={s.id} value={s.id}>{s.date} · {s.title}</option>)}</select></Field>}
    {!enrollments ? <Loading /> : rows.length === 0 ? <p className="muted">Sin inscripciones para mostrar.</p> : rows.map(row => <article className="learning-block" key={row.id}>
      <h4>{row.participant_name}</h4><p>{row.status === 'cancelado' ? 'Inscripción cancelada' : 'Inscrito'} · Asistencia: {row.attendance_percentage === null ? 'pendiente' : `${row.attendance_percentage.toFixed(2)} %`} · Nota: {row.evaluation?.grade ?? 'pendiente'}</p>
      {canTeach && open && row.status === 'inscrito' && <>
        {sessionId && <div className="learning-form"><span>Asistencia actual: {row.attendance.find(mark => mark.session_id === Number(sessionId))?.status ?? 'Pendiente'}</span>{(['presente','ausente','tardanza'] as const).map(status => <button key={status} disabled={pending} className="button secondary small" onClick={() => void save(`/sessions/${sessionId}/attendance`, 'PUT', { records: [{ enrollment_id: row.id, status }] })}>{status === 'presente' ? 'Presente' : status === 'ausente' ? 'Ausente' : 'Tardanza'}</button>)}</div>}
        <EvaluationForm key={`${row.id}-${revision}`} row={row} save={save} pending={pending} />
      </>}
      <div className="learning-form"><CertificateLink row={row} user={user} />{user.permissions.includes('certificates.manage') && !row.certificate && training.status === 'finalizada' && <button className="button primary small" disabled={pending} onClick={() => void save(`/enrollments/${row.id}/certificate`, 'POST', {})}>Emitir certificado</button>}
      {canEnroll && open && <button className="button ghost small" disabled={pending} onClick={() => void save(`/enrollments/${row.id}`, 'PATCH', { status: row.status === 'inscrito' ? 'cancelado' : 'inscrito' })}>{row.status === 'inscrito' ? 'Cancelar inscripción' : 'Reactivar inscripción'}</button>}</div>
    </article>)}
    {enrollments && <Pagination meta={enrollments.meta} onPage={setPage} />}
  </section>;
}
