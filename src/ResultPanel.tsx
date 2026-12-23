import { useState } from 'react';
import { ApiError, errorMessage } from './api';
import { Field, Loading, Notice } from './components';
import { access, type Result } from './results';
import { downloadCertificate, issueCertificate, readResult, saveEvaluation } from './resultsApi';
import type { TrainingDetail, User } from './types';

export function TrainingResults({ training, user }: { training: TrainingDetail; user: User }) {
  const [id, setId] = useState(0);
  const rights = access(user.permissions, training.instructor_id === user.id);
  if (!rights.grade && !rights.issue) return null;
  const members = training.enrollments.filter(row => row.status === 'inscrito');
  const member = members.find(row => row.id === id);
  return <section aria-label="Resultados por participante">
    <h3>Evaluaciones y certificados</h3>
    {!members.length ? <p>Sin participantes inscritos.</p> : <>
      <Field label="Participante inscrito"><select aria-label="Participante inscrito" value={member?.id ?? 0}
        onChange={event => setId(Number(event.target.value))}>
        <option value={0}>Selecciona una inscripción</option>
        {members.map(row => <option key={row.id} value={row.id}>{row.participant_name} · #{row.id}</option>)}
      </select></Field>
      {member && <Results key={id} id={id}
        grade={rights.grade && !['cancelada', 'finalizada'].includes(training.status)}
        issue={rights.issue && training.status === 'finalizada' && training.certification_enabled} />}
    </>}
  </section>;
}

export function Results({ id, grade = false, issue = false }: { id: number; grade?: boolean; issue?: boolean }) {
  const [data, setData] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [score, setScore] = useState('');
  const [observation, setObservation] = useState('');
  const [type, setType] = useState('');
  async function run(action: () => Promise<Result | void>, success = '') {
    setBusy(true); setError(''); setMessage('');
    try {
      const next = await action();
      if (next) {
        setData(next);
        setScore(next.evaluation?.grade ?? '');
        setObservation(next.evaluation?.observation ?? '');
      }
      setMessage(success);
    } catch (failure) {
      if (failure instanceof ApiError && [401, 403, 404].includes(failure.status)) setData(null);
      setError(failure instanceof ApiError && failure.status === 404
        ? 'Servicio o registro no disponible para esta inscripción.' : errorMessage(failure));
    } finally { setBusy(false); }
  }
  const doc = data?.certificate;
  return <div className="result-panel" aria-busy={busy}>
    <button className="button secondary small" disabled={busy} onClick={() => run(() => readResult(id))}>
      {error ? 'Reintentar consulta' : data ? 'Actualizar resultados' : 'Consultar resultados'}
    </button>
    {busy && <Loading />}
    <Notice message={error} /><Notice message={message} kind="success" />
    {data && <>
      <p>Nota: {data.evaluation?.grade ?? 'Pendiente'} · Asistencia: {data.attendance === null ? 'Pendiente' : data.attendance.toFixed(2) + ' %'}</p>
      {data.evaluation?.observation && <p>{data.evaluation.observation}</p>}
      {grade && <>
        <Field label="Nota"><input required inputMode="decimal" placeholder="0 a 20" value={score} onChange={e => setScore(e.target.value)} /></Field>
        <Field label="Observación"><input maxLength={2000} value={observation} onChange={e => setObservation(e.target.value)} /></Field>
        <button className="button primary small" disabled={busy}
          onClick={() => run(() => saveEvaluation(id, score, observation), 'Evaluación registrada.')}>Guardar evaluación</button>
      </>}
      {doc ? <>
        <p>Documento: {doc.type} · Emisión: {new Date(doc.issued_at).toLocaleString('es-PE')}</p>
        {doc.downloadable ? <button className="button secondary small" disabled={busy}
          onClick={() => run(() => downloadCertificate(doc))}>Descargar PDF</button> : <p>Sin archivo disponible.</p>}
      </> : <>
        <p>Sin certificado ni constancia.</p>
        {issue && <>
          <p>Se puede emitir un solo documento de aprobación por inscripción.</p>
          <Field label="Tipo de documento"><select required value={type} onChange={e => setType(e.target.value)}>
            <option value="">Selecciona el documento</option>
            <option value="certificado">Certificado</option><option value="constancia">Constancia</option>
          </select></Field>
          <button className="button primary small" disabled={busy}
            onClick={() => run(() => issueCertificate(id, type), 'Documento registrado.')}>Registrar documento</button>
        </>}
      </>}
    </>}
  </div>;
}
