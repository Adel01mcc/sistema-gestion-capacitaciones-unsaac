import { useEffect, useState, type FormEvent } from 'react';
import { errorMessage, request } from './api';
import {
  EmptyState,
  Field,
  Loading,
  Modal,
  Notice,
  Pagination,
  StatusBadge,
  formatDate,
} from './components';
import { usePaged } from './hooks';
import { Picker, useRows } from './ParticipationControls';
import type { Site } from './participationTypes';
import {
  statusLabels,
  type EnrollmentResult,
  type PageMeta,
  type Training,
  type TrainingStatus,
  type User,
} from './types';

type History = EnrollmentResult & { start_date: string; end_date: string };

type ReportMetrics = {
  trainings: number;
  participants: number;
  enrollments: number;
  capacity: number;
  available_seats: number;
  attendance_percentage: number | null;
  average_grade: number | null;
  certificates: number;
};

type ReportTrainingRow = ReportMetrics & {
  id: number;
  code: string;
  title: string;
  start_date: string;
  end_date: string;
  status: TrainingStatus;
};

type ReportsPayload = {
  summary: ReportMetrics;
  by_status: { status: TrainingStatus; count: number }[];
  trainings: ReportTrainingRow[];
};

type ReportsResponse = {
  data: ReportsPayload;
  meta: PageMeta;
};

type Requirement = {
  id: number;
  name: string;
  description: string;
  site_id: number | null;
  area_id: number | null;
  compliance: string;
  period_start: string;
  period_end: string;
  training_ids: number[];
  active: boolean;
};

type PendingWorker = {
  id: number;
  user_id: number;
  first_name: string;
  last_name: string;
  active: boolean;
  site_id: number;
  site_name: string;
  area_id: number;
  area_name: string;
  compliance_status: 'pendiente' | 'cumple' | 'exento';
  fulfilled_by: { training_title: string; grade: number | null } | null;
  exemption: { reason: string } | null;
};

type PendingWorkersMeta = PageMeta & {
  requirement: Requirement;
  summary: { eligible: number; compliant: number; exempt: number; pending: number };
};

type PendingWorkersResponse = {
  data: PendingWorker[];
  meta: PendingWorkersMeta;
};

type Rescheduling = {
  id: number;
  training_id: number;
  changed_by: number;
  origin: string;
  reason: string;
  before: { start_date: string; end_date: string; start_time: string; end_time: string };
  after: { start_date: string; end_date: string; start_time: string; end_time: string };
  created_at: string;
};

const RESCHEDULE_REASON_MAX = 500;

const enrollmentStatusLabels: Record<'inscrito' | 'cancelado', string> = {
  inscrito: 'Inscrito',
  cancelado: 'Cancelado',
};

const complianceStatusLabels: Record<PendingWorker['compliance_status'], string> = {
  pendiente: 'Pendiente',
  cumple: 'Cumple',
  exento: 'Exento',
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  return date.toLocaleString('es-PE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Lima',
  });
}

function QueryFeedback({ query }: { query: { loading: boolean; error: string; reload: () => void } }) {
  if (query.loading) return <Loading />;
  if (!query.error) return null;
  return (
    <div className="retry-row">
      <Notice message={query.error} />
      <button type="button" className="button secondary small" onClick={query.reload}>
        Reintentar
      </button>
    </div>
  );
}

// HU-13: Historial de capacitación
export function HistoryPage({ user }: { user: User }) {
  const canViewOthers = user.permissions.includes('history.view');
  const [draft, setDraft] = useState(String(user.id));
  const [person, setPerson] = useState(user.id);
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [applied, setApplied] = useState({ from: '', to: '', status: '' });
  const [formError, setFormError] = useState('');

  const query = new URLSearchParams({
    page: String(page),
    pageSize: '20',
    participant_id: String(person),
  });
  if (applied.from) query.set('from', applied.from);
  if (applied.to) query.set('to', applied.to);
  if (applied.status) query.set('status', applied.status);

  const list = usePaged<History>(`/history?${query.toString()}`);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (from && to && from > to) {
      setFormError('La fecha «Hasta» debe ser igual o posterior a «Desde».');
      return;
    }
    const nextPerson = canViewOthers ? Number(draft) : user.id;
    if (!Number.isSafeInteger(nextPerson) || nextPerson < 1) {
      setFormError('Ingrese un ID de trabajador válido.');
      return;
    }
    setFormError('');
    setPerson(nextPerson);
    setApplied({ from, to, status });
    setPage(1);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">SEGUIMIENTO FORMATIVO</p>
          <h1>Historial de capacitación</h1>
          <p>Consulta inscripciones, asistencia y resultados por período.</p>
        </div>
      </div>

      <Notice message={formError || list.error} />

      <section className="panel">
        <div className="panel-topline">
          <div>
            <h2>Registros de capacitación</h2>
            <p>
              {canViewOthers
                ? `Consulta aplicada al trabajador #${person}.`
                : 'Se muestran únicamente tus inscripciones y resultados.'}
            </p>
          </div>
          {list.meta && <span className="count-badge">{list.meta.total} en total</span>}
        </div>

        <form className="participation-fields" onSubmit={handleSubmit}>
          {canViewOthers && (
            <Field label="ID del trabajador">
              <input
                type="number"
                min="1"
                step="1"
                required
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
            </Field>
          )}
          <Field label="Estado">
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">Todos los estados</option>
              {Object.entries(statusLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Desde">
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => {
                setFrom(event.target.value);
                setFormError('');
              }}
            />
          </Field>
          <Field label="Hasta">
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => {
                setTo(event.target.value);
                setFormError('');
              }}
            />
          </Field>
          <button type="submit" className="button primary">
            Consultar
          </button>
        </form>

        {list.loading ? (
          <Loading />
        ) : list.error ? (
          <div className="retry-row">
            <button type="button" className="button secondary" onClick={list.reload}>
              Reintentar
            </button>
          </div>
        ) : list.data.length ? (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Capacitación</th>
                    <th>Período</th>
                    <th>Estado</th>
                    <th>Asistencia</th>
                    <th>Nota</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <span className="table-title">{row.training_title}</span>
                        <span className="table-subtext">{row.training_code}</span>
                      </td>
                      <td>
                        <span className="table-date">
                          {formatDate(row.start_date)} – {formatDate(row.end_date)}
                        </span>
                      </td>
                      <td>
                        <StatusBadge status={row.training_status} />
                        <span className="table-subtext">
                          Inscripción: {enrollmentStatusLabels[row.status]}
                        </span>
                      </td>
                      <td>
                        {row.attendance_percentage === null
                          ? 'Pendiente'
                          : `${row.attendance_percentage.toFixed(2)} %`}
                      </td>
                      <td>{row.evaluation?.grade ?? 'Pendiente'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={list.meta} onPage={setPage} />
          </>
        ) : (
          <EmptyState
            title="Sin historial"
            description="No hay registros para los filtros seleccionados."
          />
        )}
      </section>
    </>
  );
}

// HU-14: Reportes consolidados y exportación CSV real del servidor (/api/reports y /api/reports/export.csv)
export function ReportsPage() {
  const sites = useRows<Site>('/sites');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [siteId, setSiteId] = useState(0);
  const [page, setPage] = useState(1);
  const [applied, setApplied] = useState({ from: '', to: '', status: '', siteId: 0 });
  const [formError, setFormError] = useState('');
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState(false);

  const [report, setReport] = useState<ReportsPayload | null>(null);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), pageSize: '20' });
    if (applied.from) params.set('from', applied.from);
    if (applied.to) params.set('to', applied.to);
    if (applied.status) params.set('status', applied.status);
    if (applied.siteId > 0) params.set('site_id', String(applied.siteId));

    setLoading(true);
    setError('');
    request<ReportsResponse>(`/reports?${params.toString()}`, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setReport(res.data);
          setMeta(res.meta);
        }
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, applied, revision]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (from && to && from > to) {
      setFormError('La fecha «Hasta» debe ser igual o posterior a «Desde».');
      return;
    }
    setFormError('');
    setExportError('');
    setPage(1);
    setApplied({ from, to, status, siteId });
  }

  async function downloadReport() {
    if (loading || error || exporting) return;
    setExportError('');
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (applied.from) params.set('from', applied.from);
      if (applied.to) params.set('to', applied.to);
      if (applied.status) params.set('status', applied.status);
      if (applied.siteId > 0) params.set('site_id', String(applied.siteId));
      const query = params.toString();
      const response = await fetch(`/api/reports/export.csv${query ? `?${query}` : ''}`, {
        credentials: 'same-origin',
      });
      if (!response.ok) {
        let message = 'No se pudo exportar el reporte CSV.';
        try {
          const body = (await response.json()) as { error?: { message?: string } };
          if (body.error?.message) message = body.error.message;
        } catch {
          // respuesta no JSON
        }
        throw new Error(message);
      }
      const csvText = await response.text();
      const url = URL.createObjectURL(new Blob([csvText], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `reporte-capacitaciones-${applied.from || 'inicio'}-${applied.to || 'fin'}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      setExportError(errorMessage(failure));
    } finally {
      setExporting(false);
    }
  }

  const appliedPeriod = `${applied.from ? formatDate(applied.from) : 'Sin inicio'} – ${applied.to ? formatDate(applied.to) : 'Sin fin'}`;

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ANÁLISIS Y COBERTURA</p>
          <h1>Reportes consolidados</h1>
          <p>Indicadores agregados, conteos por estado y exportación CSV desde el servidor.</p>
        </div>
        <button
          type="button"
          className="button secondary"
          disabled={loading || Boolean(error) || exporting}
          onClick={downloadReport}
        >
          {exporting ? 'Exportando…' : 'Exportar CSV'}
        </button>
      </div>

      <Notice message={formError || error || exportError} />

      {report && !loading && !error && (
        <section className="stats-grid" aria-label="Resumen de métricas del reporte">
          <div className="stat-card">
            <div className="stat-top"><span>Capacitaciones</span></div>
            <strong>{report.summary.trainings}</strong>
            <small>Actividades en el filtro aplicado</small>
          </div>
          <div className="stat-card">
            <div className="stat-top"><span>Inscripciones activas</span></div>
            <strong>{report.summary.enrollments}</strong>
            <small>{report.summary.participants} participantes distintos</small>
          </div>
          <div className="stat-card">
            <div className="stat-top"><span>Asistencia promedio</span></div>
            <strong>{report.summary.attendance_percentage === null ? '—' : `${report.summary.attendance_percentage} %`}</strong>
            <small>Sobre marcas registradas</small>
          </div>
          <div className="stat-card">
            <div className="stat-top"><span>Nota promedio</span></div>
            <strong>{report.summary.average_grade === null ? '—' : report.summary.average_grade}</strong>
            <small>{report.summary.certificates} certificados vigentes</small>
          </div>
        </section>
      )}

      <section className="panel">
        <div className="panel-topline">
          <div>
            <h2>Detalle consolidado</h2>
            <p>Período aplicado: {appliedPeriod}.</p>
          </div>
          {meta && <span className="count-badge">{meta.total} capacitaciones</span>}
        </div>

        <form className="participation-fields" onSubmit={handleSubmit} noValidate>
          <Picker
            label="Sede"
            value={siteId}
            rows={sites.data}
            placeholder="Todas las sedes"
            disabled={sites.loading || Boolean(sites.error)}
            name={(row) => row.name}
            onChange={(value) => setSiteId(value)}
          />
          <Field label="Estado">
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">Todos los estados</option>
              {Object.entries(statusLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Desde">
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => {
                setFrom(event.target.value);
                setFormError('');
              }}
            />
          </Field>
          <Field label="Hasta">
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => {
                setTo(event.target.value);
                setFormError('');
              }}
            />
          </Field>
          <button type="submit" className="button primary">
            Consultar
          </button>
        </form>

        {loading ? (
          <Loading />
        ) : error ? (
          <div className="retry-row">
            <button type="button" className="button secondary" onClick={() => setRevision((v) => v + 1)}>
              Reintentar
            </button>
          </div>
        ) : report && report.trainings.length ? (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Capacitación</th>
                    <th>Período</th>
                    <th>Estado</th>
                    <th>Inscritos</th>
                    <th>Asistencia</th>
                    <th>Promedio</th>
                    <th>Certificados</th>
                  </tr>
                </thead>
                <tbody>
                  {report.trainings.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <span className="table-title">{row.title}</span>
                        <span className="table-subtext">{row.code}</span>
                      </td>
                      <td>
                        <span className="table-date">
                          {formatDate(row.start_date)} – {formatDate(row.end_date)}
                        </span>
                      </td>
                      <td>
                        <StatusBadge status={row.status} />
                      </td>
                      <td>{row.enrollments} / {row.capacity}</td>
                      <td>{row.attendance_percentage === null ? 'Pendiente' : `${row.attendance_percentage} %`}</td>
                      <td>{row.average_grade === null ? 'Pendiente' : row.average_grade}</td>
                      <td>{row.certificates}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={meta} onPage={setPage} />
          </>
        ) : (
          <EmptyState
            title="Sin datos"
            description="No hay capacitaciones registradas para los filtros aplicados."
          />
        )}
      </section>
    </>
  );
}

// HU-27: Reprogramación con motivo obligatorio e historial (/api/trainings/:id/reschedule y /reschedulings)
function RescheduleHistoryModal({
  training,
  onClose,
}: {
  training: Training;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const history = usePaged<Rescheduling>(
    `/trainings/${training.id}/reschedulings?page=${page}&pageSize=20`,
  );

  return (
    <Modal
      title="Historial de reprogramaciones"
      description={`${training.title} · ${training.code}`}
      onClose={onClose}
    >
      <div className="modal-body">
        <Notice message={history.error} />
        {history.loading ? (
          <Loading />
        ) : history.error ? (
          <button
            type="button"
            className="button secondary small"
            onClick={history.reload}
          >
            Reintentar
          </button>
        ) : history.data.length ? (
          <>
            <div className="participation-list">
              {history.data.map((entry) => (
                <article key={entry.id} className="participation-form">
                  <dl className="detail-grid">
                    <div>
                      <dt>Programación anterior</dt>
                      <dd>
                        {formatDate(entry.before.start_date)} – {formatDate(entry.before.end_date)} ·{' '}
                        {entry.before.start_time}–{entry.before.end_time}
                      </dd>
                    </div>
                    <div>
                      <dt>Nueva programación</dt>
                      <dd>
                        {formatDate(entry.after.start_date)} – {formatDate(entry.after.end_date)} ·{' '}
                        {entry.after.start_time}–{entry.after.end_time}
                      </dd>
                    </div>
                    <div className="wide">
                      <dt>Motivo</dt>
                      <dd className="break-word">{entry.reason}</dd>
                    </div>
                    <div>
                      <dt>Fecha de registro</dt>
                      <dd>{formatDateTime(entry.created_at)}</dd>
                    </div>
                    <div>
                      <dt>Usuario responsable (#)</dt>
                      <dd>Usuario #{entry.changed_by}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
            <Pagination meta={history.meta} onPage={setPage} />
          </>
        ) : (
          <EmptyState
            title="Sin reprogramaciones"
            description="Esta capacitación aún no registra cambios de fechas."
          />
        )}
      </div>
      <div className="modal-actions">
        <button type="button" className="button secondary" onClick={onClose}>
          Cerrar
        </button>
      </div>
    </Modal>
  );
}

export function ReschedulePage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<'programada' | 'planificada'>('programada');
  const [selected, setSelected] = useState<Training | null>(null);
  const [historyTraining, setHistoryTraining] = useState<Training | null>(null);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const list = usePaged<Training>(`/trainings?page=${page}&pageSize=20&status=${status}`);
  const trimmedReasonLength = reason.trim().length;

  function openModal(training: Training) {
    setSelected(training);
    setStart(training.start_date);
    setEnd(training.end_date);
    setStartTime(training.start_time);
    setEndTime(training.end_time);
    setReason('');
    setError('');
    setMessage('');
  }

  function closeModal() {
    if (busy) return;
    setSelected(null);
    setReason('');
    setError('');
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!selected || busy) return;
    if (!start || !end || !startTime || !endTime) {
      setError('Indique las nuevas fechas y horarios.');
      return;
    }
    if (end < start) {
      setError('La nueva fecha de fin debe ser igual o posterior a la fecha de inicio.');
      return;
    }
    if (endTime <= startTime) {
      setError('La hora final debe ser posterior a la inicial.');
      return;
    }
    if (trimmedReasonLength === 0) {
      setError('Indique el motivo de la reprogramación.');
      return;
    }
    if (trimmedReasonLength > RESCHEDULE_REASON_MAX) {
      setError(`El motivo no puede superar los ${RESCHEDULE_REASON_MAX} caracteres.`);
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data } = await request<{ data: { training: Training; rescheduling: Rescheduling } }>(
        `/trainings/${selected.id}/reschedule`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            start_date: start,
            end_date: end,
            start_time: startTime,
            end_time: endTime,
            reason: reason.trim(),
          }),
        },
      );
      if (
        data.training.id !== selected.id ||
        data.training.start_date !== start ||
        data.training.end_date !== end ||
        data.training.status !== selected.status
      ) {
        throw new Error(
          'El servidor no confirmó las nuevas fechas y el estado. Actualiza la consulta antes de reintentar.',
        );
      }
      setSelected(null);
      setReason('');
      setMessage('Capacitación reprogramada.');
      list.reload();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PROGRAMACIÓN Y CAMBIOS</p>
          <h1>Reprogramar capacitaciones</h1>
          <p>Actualiza fechas y horarios en capacitaciones planificadas o programadas conservando inscripciones y sesiones.</p>
        </div>
      </div>

      <Notice message={message} kind="success" />
      <Notice message={list.error} />

      <section className="panel">
        <div className="panel-topline">
          <div>
            <h2>Actividades reprogramables</h2>
            <p>Solo se listan capacitaciones en estado planificada o programada.</p>
          </div>
          {list.meta && <span className="count-badge">{list.meta.total} en total</span>}
        </div>

        <div className="filter-bar">
          <Field label="Estado">
            <select
              value={status}
              disabled={busy}
              onChange={(event) => {
                setStatus(event.target.value as 'programada' | 'planificada');
                setPage(1);
                setSelected(null);
                setError('');
              }}
            >
              <option value="programada">Programada</option>
              <option value="planificada">Planificada</option>
            </select>
          </Field>
        </div>

        {list.loading ? (
          <Loading />
        ) : list.error ? (
          <div className="retry-row">
            <button type="button" className="button secondary" onClick={list.reload}>
              Reintentar
            </button>
          </div>
        ) : list.data.length ? (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Capacitación</th>
                    <th>Inicio</th>
                    <th>Fin</th>
                    <th>Estado</th>
                    <th className="align-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <span className="table-title">{row.title}</span>
                        <span className="table-subtext">{row.code}</span>
                      </td>
                      <td>
                        <span className="table-date">{formatDate(row.start_date)} · {row.start_time}</span>
                      </td>
                      <td>
                        <span className="table-date">{formatDate(row.end_date)} · {row.end_time}</span>
                      </td>
                      <td>
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="align-right">
                        <div className="table-actions">
                          <button
                            type="button"
                            className="button ghost small"
                            disabled={busy}
                            onClick={() => setHistoryTraining(row)}
                          >
                            Ver historial
                          </button>
                          <button
                            type="button"
                            className="button secondary small"
                            disabled={busy}
                            onClick={() => openModal(row)}
                          >
                            Reprogramar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={list.meta} onPage={setPage} />
          </>
        ) : (
          <EmptyState
            title="Sin capacitaciones reprogramables"
            description={`No hay capacitaciones en estado ${statusLabels[status].toLowerCase()}.`}
          />
        )}
      </section>

      {selected && (
        <Modal
          title="Reprogramar capacitación"
          description={`${selected.title} · ${selected.code}`}
          onClose={closeModal}
        >
          <form onSubmit={save} noValidate>
            <div className="modal-body">
              <p className="form-intro">
                Programación actual: {formatDate(selected.start_date)} – {formatDate(selected.end_date)} ({selected.start_time}–{selected.end_time}).
              </p>
              <Notice message={error} />
              <div className="form-grid">
                <Field label="Nueva fecha de inicio">
                  <input
                    required
                    disabled={busy}
                    type="date"
                    value={start}
                    max={end || undefined}
                    onChange={(event) => {
                      setStart(event.target.value);
                      setError('');
                    }}
                  />
                </Field>
                <Field label="Nueva fecha de fin">
                  <input
                    required
                    disabled={busy}
                    type="date"
                    value={end}
                    min={start || undefined}
                    onChange={(event) => {
                      setEnd(event.target.value);
                      setError('');
                    }}
                  />
                </Field>
                <Field label="Hora de inicio">
                  <input
                    required
                    disabled={busy}
                    type="time"
                    value={startTime}
                    onChange={(event) => {
                      setStartTime(event.target.value);
                      setError('');
                    }}
                  />
                </Field>
                <Field label="Hora de fin">
                  <input
                    required
                    disabled={busy}
                    type="time"
                    value={endTime}
                    onChange={(event) => {
                      setEndTime(event.target.value);
                      setError('');
                    }}
                  />
                </Field>
                <Field
                  label="Motivo de reprogramación"
                  wide
                  hint={`${trimmedReasonLength} / ${RESCHEDULE_REASON_MAX} caracteres (obligatorio).`}
                >
                  <textarea
                    required
                    rows={3}
                    disabled={busy}
                    maxLength={RESCHEDULE_REASON_MAX}
                    placeholder="Describe brevemente por qué se reprograma la capacitación…"
                    value={reason}
                    onChange={(event) => {
                      setReason(event.target.value);
                      setError('');
                    }}
                  />
                </Field>
              </div>
              <p className="form-required">Todos los campos son obligatorios.</p>
            </div>
            <div className="modal-actions">
              <button type="button" className="button secondary" disabled={busy} onClick={closeModal}>
                Cancelar
              </button>
              <button type="submit" className="button primary" disabled={busy}>
                {busy ? 'Guardando…' : 'Guardar fechas'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {historyTraining && (
        <RescheduleHistoryModal
          training={historyTraining}
          onClose={() => setHistoryTraining(null)}
        />
      )}
    </>
  );
}

// HU-23: Trabajadores pendientes (/api/requirements + /api/pending-workers)
function PendingWorkersResults({
  applied,
  page,
  onPage,
}: {
  applied: { requirementId: number; siteId: number; status: string; search: string };
  page: number;
  onPage: (next: number) => void;
}) {
  const [data, setData] = useState<PendingWorker[]>([]);
  const [meta, setMeta] = useState<PendingWorkersMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      requirement_id: String(applied.requirementId),
      page: String(page),
      pageSize: '20',
      status: applied.status,
    });
    if (applied.siteId > 0) params.set('site_id', String(applied.siteId));
    if (applied.search.trim()) params.set('search', applied.search.trim());

    setLoading(true);
    setError('');
    request<PendingWorkersResponse>(`/pending-workers?${params.toString()}`, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setData(res.data);
          setMeta(res.meta);
        }
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [applied, page, revision]);

  if (loading) return <Loading />;
  if (error) {
    return (
      <div className="retry-row">
        <Notice message={error} />
        <button type="button" className="button secondary small" onClick={() => setRevision((v) => v + 1)}>
          Reintentar
        </button>
      </div>
    );
  }
  if (!data.length) {
    return (
      <EmptyState
        title="Sin trabajadores"
        description="No hay trabajadores que coincidan con el requisito y los filtros aplicados."
      />
    );
  }
  return (
    <>
      {meta?.summary && (
        <div className="filter-bar">
          <span className="count-badge">Elegibles: {meta.summary.eligible}</span>
          <span className="count-badge">Pendientes: {meta.summary.pending}</span>
          <span className="count-badge">Cumplen: {meta.summary.compliant}</span>
          <span className="count-badge">Exentos: {meta.summary.exempt}</span>
        </div>
      )}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Trabajador</th>
              <th>Sede</th>
              <th>Área</th>
              <th>Estado</th>
              <th>Detalle</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.id}>
                <td>
                  {row.first_name} {row.last_name}
                </td>
                <td>{row.site_name}</td>
                <td>{row.area_name}</td>
                <td>{complianceStatusLabels[row.compliance_status]}</td>
                <td>
                  {row.exemption
                    ? row.exemption.reason
                    : row.fulfilled_by
                      ? row.fulfilled_by.training_title
                      : 'Cumplimiento pendiente'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination meta={meta} onPage={onPage} />
    </>
  );
}

export function PendingPage() {
  const requirements = useRows<Requirement>('/requirements');
  const sites = useRows<Site>('/sites');
  const [requirementId, setRequirementId] = useState(0);
  const [siteId, setSiteId] = useState(0);
  const [status, setStatus] = useState('pendiente');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [formError, setFormError] = useState('');
  const [applied, setApplied] = useState<{
    requirementId: number;
    siteId: number;
    status: string;
    search: string;
  } | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!requirementId) {
      setFormError('Seleccione un requisito de capacitación.');
      return;
    }
    setFormError('');
    setPage(1);
    setApplied({ requirementId, siteId, status, search });
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">BRECHAS DE CUMPLIMIENTO</p>
          <h1>Trabajadores pendientes de capacitación</h1>
          <p>
            Consulta la población elegible según las reglas de obligatoriedad, equivalencia y vigencia registradas.
          </p>
        </div>
      </div>

      <Notice message={formError} />

      <section className="panel">
        <div className="panel-topline">
          <div>
            <h2>Criterios de consulta</h2>
            <p>Selecciona un requisito activo para evaluar trabajadores pendientes, cumplidos o exentos.</p>
          </div>
          {requirements.data.length > 0 && (
            <span className="count-badge">{requirements.data.length} requisitos</span>
          )}
        </div>

        <QueryFeedback query={requirements} />

        <form className="participation-fields" onSubmit={handleSubmit} noValidate>
          <Picker
            label="Requisito de capacitación"
            value={requirementId}
            rows={requirements.data}
            disabled={requirements.loading || Boolean(requirements.error)}
            name={(row) => `${row.name} (${formatDate(row.period_start)} – ${formatDate(row.period_end)})`}
            onChange={(value) => {
              setRequirementId(value);
              setApplied(null);
              setFormError('');
            }}
          />
          <Picker
            label="Sede"
            value={siteId}
            rows={sites.data}
            placeholder="Todas las sedes"
            disabled={sites.loading || Boolean(sites.error)}
            name={(row) => row.name}
            onChange={(value) => {
              setSiteId(value);
              setApplied(null);
            }}
          />
          <Field label="Cumplimiento">
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setApplied(null);
              }}
            >
              <option value="pendiente">Pendiente</option>
              <option value="cumple">Cumple</option>
              <option value="exento">Exento</option>
              <option value="todos">Todos</option>
            </select>
          </Field>
          <Field label="Buscar trabajador">
            <input
              type="search"
              maxLength={160}
              value={search}
              placeholder="Nombre o apellido…"
              onChange={(event) => {
                setSearch(event.target.value);
                setApplied(null);
              }}
            />
          </Field>
          <button
            type="submit"
            className="button primary"
            disabled={requirements.loading || Boolean(requirements.error)}
          >
            Consultar pendientes
          </button>
        </form>

        {applied && (
          <PendingWorkersResults applied={applied} page={page} onPage={setPage} />
        )}
      </section>
    </>
  );
}

// HU-25: Capacitaciones por sede (/api/sites + /api/trainings?site_id=...)
function SiteTrainingResults({
  applied,
  page,
  onPage,
}: {
  applied: { site: number; status: string; from: string; to: string };
  page: number;
  onPage: (next: number) => void;
}) {
  const params = new URLSearchParams({
    site_id: String(applied.site),
    page: String(page),
    pageSize: '20',
  });
  if (applied.status) params.set('status', applied.status);
  if (applied.from) params.set('from', applied.from);
  if (applied.to) params.set('to', applied.to);

  const list = usePaged<Training>(`/trainings?${params.toString()}`);

  if (list.loading) return <Loading />;
  if (list.error) {
    return (
      <div className="retry-row">
        <Notice message={list.error} />
        <button type="button" className="button secondary small" onClick={list.reload}>
          Reintentar
        </button>
      </div>
    );
  }
  if (!list.data.length) {
    return (
      <EmptyState
        title="Sin capacitaciones"
        description="No hay capacitaciones asociadas a la sede y filtros seleccionados."
      />
    );
  }
  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Capacitación</th>
              <th>Sedes asignadas</th>
              <th>Inicio</th>
              <th>Fin</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((row) => (
              <tr key={row.id}>
                <td>
                  <span className="table-title">{row.title}</span>
                  <span className="table-subtext">{row.code}</span>
                </td>
                <td>
                  {row.sites?.length
                    ? row.sites.map((s) => s.name).join(' · ')
                    : 'Sin sede asignada'}
                </td>
                <td>
                  <span className="table-date">{formatDate(row.start_date)}</span>
                </td>
                <td>
                  <span className="table-date">{formatDate(row.end_date)}</span>
                </td>
                <td>
                  <StatusBadge status={row.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination meta={list.meta} onPage={onPage} />
    </>
  );
}

export function SiteTrainingPage() {
  const sites = useRows<Site>('/sites');
  const [site, setSite] = useState(0);
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [formError, setFormError] = useState('');
  const [applied, setApplied] = useState<{
    site: number;
    status: string;
    from: string;
    to: string;
  } | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!site) {
      setFormError('Seleccione una sede.');
      return;
    }
    if (from && to && from > to) {
      setFormError('La fecha «Hasta» debe ser igual o posterior a «Desde».');
      return;
    }
    setFormError('');
    setPage(1);
    setApplied({ site, status, from, to });
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">COBERTURA POR SEDE</p>
          <h1>Capacitaciones por sede</h1>
          <p>Consulta las capacitaciones vinculadas explícitamente a una sede.</p>
        </div>
      </div>

      <Notice message={formError} />

      <section className="panel">
        <div className="panel-topline">
          <div>
            <h2>Filtro por sede asignada</h2>
            <p>Se utiliza únicamente la relación explícita entre capacitación y sedes.</p>
          </div>
          {sites.data.length > 0 && (
            <span className="count-badge">{sites.data.length} sedes</span>
          )}
        </div>

        <QueryFeedback query={sites} />

        <form className="participation-fields" onSubmit={handleSubmit} noValidate>
          <Picker
            label="Sede"
            value={site}
            rows={sites.data}
            disabled={sites.loading || Boolean(sites.error)}
            name={(row) => `${row.name}${!row.active ? ' (inactiva)' : ''}`}
            onChange={(value) => {
              setSite(value);
              setApplied(null);
              setFormError('');
            }}
          />
          <Field label="Estado">
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setApplied(null);
              }}
            >
              <option value="">Todos los estados</option>
              {Object.entries(statusLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Desde">
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => {
                setFrom(event.target.value);
                setApplied(null);
                setFormError('');
              }}
            />
          </Field>
          <Field label="Hasta">
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => {
                setTo(event.target.value);
                setApplied(null);
                setFormError('');
              }}
            />
          </Field>
          <button
            type="submit"
            className="button primary"
            disabled={sites.loading || Boolean(sites.error)}
          >
            Consultar capacitaciones
          </button>
        </form>

        {applied && (
          <SiteTrainingResults applied={applied} page={page} onPage={setPage} />
        )}
      </section>
    </>
  );
}
