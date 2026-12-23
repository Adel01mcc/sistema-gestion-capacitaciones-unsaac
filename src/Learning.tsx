import { useState } from 'react';
import { errorMessage } from './api';
import { issueCertificate } from './resultsApi';
import { EmptyState, Loading, Notice, Pagination } from './components';
import { usePaged } from './hooks';
import type { EnrollmentResult as Enrollment, User } from './types';

function CertificateLink({ row, user }: { row: Enrollment; user: User }) {
  return row.certificate?.status === 'vigente' && (row.participant_id === user.id || user.permissions.includes('certificates.manage'))
    ? <a className="button secondary small" href={`/api/certificates/${row.certificate.id}/download`}>Descargar {row.certificate.type}</a>
    : <span className="muted">{row.certificate?.status === 'anulado' ? 'Documento anulado' : row.certificate ? 'Documento emitido' : 'Sin certificado'}</span>;
}

export function ResultsPage({ user }: { user: User }) {
  const [page, setPage] = useState(1);
  const { data, meta, loading, error, reload } = usePaged<Enrollment>(`/enrollments?page=${page}&pageSize=10`);
  const [message, setMessage] = useState(''), [success, setSuccess] = useState(''), [pending, setPending] = useState(false);
  async function issue(row: Enrollment) {
    setMessage(''); setSuccess(''); setPending(true);
    try {
      await issueCertificate(row.id, 'certificado');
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
          <td><CertificateLink row={row} user={user} />{user.permissions.includes('certificates.manage') && row.training_status === 'finalizada' && row.status === 'inscrito' && row.certification_enabled && !row.certificate && <button disabled={pending} className="button primary small" onClick={() => void issue(row)}>Emitir certificado</button>}</td>
        </tr>)}</tbody></table></div>}
      {!loading && <Pagination meta={meta} onPage={setPage} />}
    </section>
  </>;
}
