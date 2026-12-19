import { useState } from 'react';
import { errorMessage } from './api';
import { EmptyState, Notice, Pagination, formatDate } from './components';
import { usePaged } from './hooks';
import { Feedback, Picker, useRows } from './ParticipationControls';
import { enroll, readMarks, saveMarks, sessions } from './participationApi';
import type { Identity, Member, OwnEnrollment } from './participationTypes';
import { enrollmentRows, listState, ownPath } from './trainingViews';
import { TrainingDetails } from './Trainings';
import type { Training } from './types';

export function OwnPage() {
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(0);
  const list = usePaged<OwnEnrollment>(ownPath(page));
  const state = listState(list.loading, list.error, list.data.length);
  return <>
    <div className="page-heading"><div><p className="eyebrow">MI FORMACIÓN</p><h1>Mis inscripciones</h1>
      <p>Consulta la programación y el estado de cada inscripción.</p></div></div>
    <section className="panel">
      <Feedback query={list} />
      {state === 'empty' && <EmptyState title="Todavía no tienes inscripciones" description="Tus actividades aparecerán aquí cuando se registre tu inscripción." />}
      {state === 'ready' && <div className="table-scroll"><table>
        <thead><tr><th>Capacitación</th><th>Programación</th><th>Instructor</th><th>Inscripción</th><th>Actividad</th><th>Detalle</th></tr></thead>
        <tbody>{enrollmentRows(list.data).map(({ id, training: t, label, canOpen }) => <tr key={id}>
          <td>{t.title}<span className="table-subtext">{t.code}</span></td>
          <td>{t.dates}<span className="table-subtext">{t.hours}</span></td>
          <td>{t.instructor}</td><td>{label}</td><td>{t.state}</td>
          <td>{canOpen ? <button className="button secondary small" onClick={() => setDetail(t.id)}>Ver detalle</button> : '—'}</td>
        </tr>)}</tbody>
      </table></div>}
      {!list.error && <Pagination meta={list.meta} onPage={setPage} />}
    </section>
    {detail > 0 && <TrainingDetails id={detail} onClose={() => setDetail(0)} />}
  </>;
}

function Registration({ training, members, refresh, clear }: { training: Training; members: Member[]; refresh: () => void; clear: () => void }) {
  const users = useRows<Identity>('/users?role=participante');
  const [person, setPerson] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const closed = ['cancelada', 'finalizada'].includes(training.status);
  async function register() {
    if (busy || closed) return;
    clear();
    setBusy(true);
    setError('');
    try {
      if (!users.data.some(u => u.active && u.id === person)) throw new Error('Selecciona un participante activo.');
      await enroll(training, members, person);
      refresh();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  return <>
    <Feedback query={users} />
    <div className="participation-fields">
      <Picker label="Participante" value={person} rows={users.data.filter(u => u.active)} disabled={busy || closed}
        onChange={id => { clear(); setPerson(id); setError(''); }} name={p => p.first_name + ' ' + p.last_name + ' · #' + p.id} />
      <button className="button primary" disabled={busy || closed || !users.data.length} onClick={register}>Inscribir participante</button>
      <span className="count-badge">{training.available_seats} cupos disponibles</span>
    </div>
    <Notice message={closed ? 'La capacitación está cerrada.' : error} />
    {members.length ? <div className="table-scroll"><table>
      <thead><tr><th>Participante</th><th>Estado de inscripción</th></tr></thead>
      <tbody>{members.map(m => <tr key={m.id}><td>{m.participant_name}</td><td>{m.status === 'inscrito' ? 'Inscrito' : 'Cancelado'}</td></tr>)}</tbody>
    </table></div> : <EmptyState title="Sin inscripciones" description="Selecciona una persona para inscribirla." />}
  </>;
}

const loadSessions = (id: string, signal: AbortSignal) => sessions(Number(id), signal);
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

function AttendancePanel({ training, members }: { training: Training; members: Member[] }) {
  const dates = useRows(String(training.id), loadSessions);
  const [session, setSession] = useState(0);
  const active = members.filter(m => m.status === 'inscrito');
  if (dates.loading || dates.error) return <Feedback query={dates} />;
  if (!dates.data.length) return <EmptyState title="Sin sesiones" description="Aún no se han registrado sesiones para esta capacitación." />;
  if (!active.length) return <EmptyState title="Sin participantes activos" description="Se necesita al menos una inscripción vigente." />;
  return <>
    <div className="participation-fields">
      <Picker label="Sesión" value={session} rows={dates.data} name={s => formatDate(s.date) + ' · ' + s.title} onChange={setSession} />
    </div>
    {session > 0 && <Marks key={session} session={session} members={active} closed={['finalizada', 'cancelada'].includes(training.status)} />}
  </>;
}

function Roster({ training, attendance, refresh, clear }: { training: Training; attendance: boolean; refresh: () => void; clear: () => void }) {
  const list = useRows<Member>('/trainings/' + training.id + '/enrollments');
  if (list.loading || list.error) return <Feedback query={list} />;
  const members = list.data.filter(m => m.training_id === training.id);
  return attendance ? <AttendancePanel training={training} members={members} /> :
    <Registration training={training} members={members} refresh={refresh} clear={clear} />;
}

export function ParticipationPage({ attendance }: { attendance: boolean }) {
  const trainings = useRows<Training>('/trainings');
  const [id, setId] = useState(0);
  const [success, setSuccess] = useState('');
  const training = trainings.data.find(t => t.id === id);
  return <>
    <div className="page-heading"><div><p className="eyebrow">GESTIÓN DE CAPACITACIONES</p>
      <h1>{attendance ? 'Asistencia' : 'Inscripciones'}</h1>
      <p>{attendance ? 'Consulta y corrige las marcas de cada sesión.' : 'Selecciona una actividad para consultar o registrar participantes.'}</p>
    </div></div>
    <Notice message={success} kind="success" />
    <section className="panel">
      <Feedback query={trainings} />
      {!trainings.loading && !trainings.error && (trainings.data.length ? <div className="participation-fields">
        <Picker label="Capacitación" rows={trainings.data} value={id} name={t => t.code + ' · ' + t.title}
          onChange={value => { setId(value); setSuccess(''); }} />
      </div> : <EmptyState title="Sin capacitaciones" description="No hay actividades disponibles para tu cuenta." />)}
      {training && <Roster key={id} training={training} attendance={attendance} clear={() => setSuccess('')}
        refresh={() => { setSuccess('Inscripción confirmada por el servidor.'); trainings.reload(); }} />}
    </section>
  </>;
}
