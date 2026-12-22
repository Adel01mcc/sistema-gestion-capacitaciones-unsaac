import { useCallback, useState } from 'react';
import { Results } from './ResultPanel';
import { errorMessage } from './api';
import { EmptyState, Notice, Pagination, formatDate } from './components';
import { usePaged } from './hooks';
import { EnrollmentAction, Feedback, Picker, useRows } from './ParticipationControls';
import { changeEnrollment, enroll, ownEnrollments, readMarks, saveMarks, trainingDetail } from './participationApi';
import type { Identity, Member, OwnEnrollment } from './participationTypes';
import { enrollmentRows, listState, trainingsPath } from './trainingViews';
import { TrainingDetails } from './Trainings';
import type { Training, TrainingDetail, User } from './types';

export function OwnPage({ user }: { user: User }) {
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(0);
  const load = useCallback((path: string, signal: AbortSignal) => ownEnrollments(path, user.id, signal), [user.id]);
  const list = usePaged<OwnEnrollment>(trainingsPath(page, '', '', '', ''), load);
  const state = listState(list.loading, list.error, list.data.length);
  return <>
    <div className="page-heading"><div><p className="eyebrow">MI FORMACIÓN</p><h1>Mis inscripciones</h1>
      <p>Se muestran tus inscripciones en capacitaciones accesibles. El historial de cancelaciones puede estar incompleto.</p></div></div>
    <section className="panel">
      <Feedback query={list} />
      {state === 'empty' && <EmptyState title="Sin inscripciones en esta página" description="Consulta las demás páginas si están disponibles." />}
      {state === 'ready' && <div className="table-scroll"><table>
        <thead><tr><th>Capacitación</th><th>Programación</th><th>Instructor</th><th>Inscripción</th><th>Actividad</th><th>Detalle</th></tr></thead>
        <tbody>{enrollmentRows(list.data).map(({ id, training: t, label, canOpen }) => <tr key={id}>
          <td>{t.title}<span className="table-subtext">{t.code}</span></td>
          <td>{t.dates}<span className="table-subtext">{t.hours}</span></td>
          <td>{t.instructor}</td><td>{label}</td><td>{t.state}</td>
          <td>{canOpen ? <>
            <button className="button secondary small" onClick={() => setDetail(t.id)}>Ver detalle</button>
            <Results id={id} />
          </> : '—'}</td>
        </tr>)}</tbody>
      </table></div>}
      {!list.error && <Pagination meta={list.meta} onPage={setPage} />}
    </section>
    {detail > 0 && <TrainingDetails id={detail} onClose={() => setDetail(0)} />}
  </>;
}

function Registration({ training, canSelect, refresh, clear }: { training: TrainingDetail; canSelect: boolean; refresh: (message: string) => void; clear: () => void }) {
  const members = training.enrollments;
  const users = useRows<Identity>(canSelect ? '/participants' : '');
  const [person, setPerson] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const closed = ['cancelada', 'finalizada'].includes(training.status);
  async function register(row?: Member) {
    if (busy || closed) return;
    clear();
    setBusy(true);
    setError('');
    try {
      if (row) {
        await changeEnrollment(row);
      } else {
        if (!users.data.some(u => u.active && u.id === person)) throw new Error('Selecciona un participante activo.');
        await enroll(training, members, person);
      }
      refresh(row ? 'Inscripción actualizada.' : 'Inscripción confirmada por el servidor.');
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  return <>
    {!canSelect && <p>Necesitas permiso de gestión de personas para seleccionar participantes.</p>}
    <Feedback query={users} />
    <div className="participation-fields">
      <Picker label="Participante" value={person} rows={users.data.filter(u => u.active)} disabled={busy || closed}
        onChange={id => { clear(); setPerson(id); setError(''); }} name={p => p.first_name + ' ' + p.last_name + ' · #' + p.id} />
      <button className="button primary" disabled={busy || closed || !users.data.length || training.available_seats === 0} onClick={() => register()}>Inscribir participante</button>
      <span className="count-badge">{training.available_seats} cupos disponibles</span>
    </div>
    <Notice message={closed ? 'La capacitación está cerrada.' : error} />
    {members.length ? <div className="table-scroll"><table>
      <thead><tr><th>Participante</th><th>Estado de inscripción</th><th>Acción</th></tr></thead>
      <tbody>{members.map(m => <tr key={m.id}><td>{m.participant_name}</td><td>{m.status === 'inscrito' ? 'Inscrito' : 'Cancelado'}</td>
        <td><EnrollmentAction active={m.status === 'inscrito'}
          disabled={busy || closed || (m.status === 'cancelado' && !training.available_seats)}
          onChange={() => register(m)} /></td></tr>)}</tbody>
    </table></div> : <EmptyState title="Sin inscripciones" description="Selecciona una persona para inscribirla." />}
  </>;
}

const loadDetail = async (id: string, signal: AbortSignal) => [await trainingDetail(Number(id), signal)];
const loadAttendance = (id: string, signal: AbortSignal) => readMarks(Number(id), signal);

function Marks({ session, members, closed }: { session: number; members: Member[]; closed: boolean }) {
  const existing = useRows(String(session), loadAttendance);
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const current = new Map(existing.data.map(m => [m.enrollment_id, m.status]));
  async function save() {
    if (busy || closed) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const confirmed = await saveMarks(session, existing.data, members, draft);
      setDraft({});
      setSuccess('Marcas confirmadas por el servidor: ' + confirmed.length);
      existing.reload();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  return <>
    <Feedback query={existing} />
    <Notice message={error} /><Notice message={success} kind="success" />
    {!existing.loading && !existing.error && <>
      <div className="panel-topline"><div><h2>Asistencia por participante</h2>
        <p>{closed ? 'Capacitación cerrada. Solo consulta.' : 'Solo se envían las marcas modificadas. Las demás se conservan.'}</p></div></div>
      <div className="table-scroll"><table>
        <thead><tr><th>Participante</th><th>Marca registrada</th><th>Asistencia</th></tr></thead>
        <tbody>{members.map(m => {
          const original = current.get(m.id) || '';
          return <tr key={m.id}><td>{m.participant_name}</td><td>{original || 'Sin marca'}</td><td>
            <select aria-label={'Asistencia de ' + m.participant_name} disabled={busy || closed}
              value={draft[m.id] ?? original} onChange={e => {
                const next = { ...draft };
                if (e.target.value === original) delete next[m.id];
                else next[m.id] = e.target.value;
                setDraft(next); setError(''); setSuccess('');
              }}>
              {!original && <option value="">Sin marca</option>}
              <option value="presente">Presente</option><option value="ausente">Ausente</option><option value="tardanza">Tardanza</option>
            </select>
          </td></tr>;
        })}</tbody>
      </table></div>
      <div className="participation-fields">
        <button className="button primary" disabled={closed || busy || !Object.keys(draft).length} onClick={save}>Guardar asistencia</button>
        <button className="button secondary" disabled={busy} onClick={() => { setDraft({}); setError(''); setSuccess(''); existing.reload(); }}>Descartar y consultar</button>
      </div>
    </>}
  </>;
}

function AttendancePanel({ training }: { training: TrainingDetail }) {
  const [session, setSession] = useState(0);
  const active = training.enrollments.filter(m => m.status === 'inscrito');
  if (!training.sessions.length) return <EmptyState title="Sin sesiones" description="Aún no se han registrado sesiones para esta capacitación." />;
  if (!active.length) return <EmptyState title="Sin participantes activos" description="Se necesita al menos una inscripción vigente." />;
  return <>
    <div className="participation-fields">
      <Picker label="Sesión" value={session} rows={training.sessions} name={s => formatDate(s.date) + ' · ' + s.title} onChange={setSession} />
    </div>
    {session > 0 && <Marks key={session} session={session} members={active} closed={['finalizada', 'cancelada'].includes(training.status)} />}
  </>;
}

function Roster({ training, attendance, canSelect, refresh, clear }: { training: Training; canSelect: boolean; attendance: boolean; refresh: (message: string) => void; clear: () => void }) {
  const list = useRows(String(training.id), loadDetail);
  if (list.loading || list.error) return <Feedback query={list} />;
  const [detail] = list.data;
  return attendance ? <AttendancePanel training={detail} /> :
    <Registration training={detail} canSelect={canSelect} refresh={refresh} clear={clear} />;
}

export function ParticipationPage({ attendance, user }: { attendance: boolean; user: User }) {
  const trainings = useRows<Training>('/trainings');
  const [id, setId] = useState(0);
  const [success, setSuccess] = useState('');
  const available = attendance && !user.permissions.includes('trainings.manage')
    ? trainings.data.filter(t => t.instructor_id === user.id) : trainings.data;
  const training = available.find(t => t.id === id);
  return <>
    <div className="page-heading"><div><p className="eyebrow">GESTIÓN DE CAPACITACIONES</p>
      <h1>{attendance ? 'Asistencia' : 'Inscripciones'}</h1>
      <p>{attendance ? 'Consulta y corrige las marcas de cada sesión.' : 'Selecciona una actividad para consultar o registrar participantes.'}</p>
    </div></div>
    <Notice message={success} kind="success" />
    <section className="panel">
      <Feedback query={trainings} />
      {!trainings.loading && !trainings.error && (available.length ? <div className="participation-fields">
        <Picker label="Capacitación" rows={available} value={id} name={t => t.code + ' · ' + t.title}
          onChange={value => { setId(value); setSuccess(''); }} />
      </div> : <EmptyState title="Sin capacitaciones" description="No hay actividades disponibles para tu cuenta." />)}
      {training && <Roster key={id} canSelect={user.permissions.some(p => p === 'people.manage' || p === 'users.manage')} training={training} attendance={attendance} clear={() => setSuccess('')}
        refresh={message => { setSuccess(message); trainings.reload(); }} />}
    </section>
  </>;
}
