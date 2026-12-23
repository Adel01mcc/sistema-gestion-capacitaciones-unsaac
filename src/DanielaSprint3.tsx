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
import { reportCsv, type ReportRow } from './danielaReportCsv';
import { usePaged } from './hooks';
import { Picker, useRows } from './ParticipationControls';
import type { Site } from './participationTypes';
import { statusLabels, type EnrollmentResult, type Training, type User } from './types';

type History = EnrollmentResult & { start_date: string; end_date: string };
type TrainingReschedule = {
  id: number;
  training_id: number;
  previous_start_date: string;
  previous_end_date: string;
  new_start_date: string;
  new_end_date: string;
  reason: string;
  rescheduled_by: number;
  rescheduled_by_name: string;
  created_at: string;
};
const RESCHEDULE_REASON_MAX = 500;

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  return date.toLocaleString('es-PE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Lima',
  });
}
type PendingWorker = {
  id: number;
  training_id: number;
  first_name: string;
  last_name: string;
  site_name: string;
  area_name: string;
  reason: string;
};
type SiteTraining = Training & { site_id: number; site_name: string };

const MISSING_ROUTE_MESSAGE = 'La ruta solicitada no existe en este incremento.';

const enrollmentStatusLabels: Record<'inscrito' | 'cancelado', string> = {
  inscrito: 'Inscrito',
  cancelado: 'Cancelado',
};

function QueryFeedback({
  query,
  missingMessage,
}: {
  query: { loading: boolean; error: string; reload: () => void };
  missingMessage?: string;
}) {
  if (query.loading) return <Loading />;
  if (!query.error) return null;
  const isMissingRoute = Boolean(missingMessage) && query.error === MISSING_ROUTE_MESSAGE;
  return (
    <div className="retry-row">
      <Notice
        kind={isMissingRoute ? 'info' : 'error'}
        message={isMissingRoute ? missingMessage! : query.error}
      />
      <button type="button" className="button secondary small" onClick={query.reload}>
        Reintentar
      </button>
    </div>
  );
}

function buildReportsPath(range: { from: string; to: string }): string {
  const params = new URLSearchParams();
  if (range.from) params.set('from', range.from);
  if (range.to) params.set('to', range.to);
  const query = params.toString();
  return query ? `/reports?${query}` : '/reports';
}

export function HistoryPage({ user }: { user: User }) {
  const canViewOthers = user.permissions.includes('history.view');
  const [draft, setDraft] = useState(String(user.id));
  const [person, setPerson] = useState(user.id);
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [formError, setFormError] = useState('');

  const query = new URLSearchParams({
    page: String(page),
    pageSize: '20',
    participant_id: String(person),
  });
  if (range.from) query.set('from', range.from);
  if (range.to) query.set('to', range.to);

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
    setRange({ from, to });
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

export function ReportsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [formError, setFormError] = useState('');
  const [exportError, setExportError] = useState('');

  const list = useRows<ReportRow>(buildReportsPath(range));

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (from && to && from > to) {
      setFormError('La fecha «Hasta» debe ser igual o posterior a «Desde».');
      return;
    }
    setFormError('');
    setExportError('');
    setRange({ from, to });
  }

  function downloadReport() {
    if (list.loading || list.error) return;
    setExportError('');
    try {
      const csv = reportCsv(list.data, range);
      const url = URL.createObjectURL(
        new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = `paz-sur-reportes-${range.from || 'inicio'}-${range.to || 'fin'}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      setExportError(errorMessage(failure));
    }
  }

  const appliedPeriod = `${range.from ? formatDate(range.from) : 'Sin inicio'} – ${range.to ? formatDate(range.to) : 'Sin fin'}`;

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ANÁLISIS Y COBERTURA</p>
          <h1>Reportes consolidados</h1>
          <p>Totales por estado de capacitación y fecha de inicio.</p>
        </div>
        <button
          type="button"
          className="button secondary"
          disabled={list.loading || Boolean(list.error)}
          onClick={downloadReport}
        >
          Exportar CSV
        </button>
      </div>

      <Notice message={formError || list.error || exportError} />

      <section className="panel">
        <div className="panel-topline">
          <div>
            <h2>Resumen por estado</h2>
            <p>
              Período aplicado: {appliedPeriod}. El archivo CSV contiene los mismos filtros y conteos.
            </p>
          </div>
          {!list.loading && !list.error && (
            <span className="count-badge">{list.data.length} estados</span>
          )}
        </div>

        <form className="participation-fields" onSubmit={handleSubmit}>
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
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Estado</th>
                  <th>Capacitaciones</th>
                  <th>Inscripciones activas</th>
                  <th>Evaluaciones</th>
                  <th>Certificados vigentes</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((row) => (
                  <tr key={row.status}>
                    <td>
                      <StatusBadge status={row.status} />
                    </td>
                    <td>{row.trainings}</td>
                    <td>{row.enrollments}</td>
                    <td>{row.evaluated}</td>
                    <td>{row.certificates}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="Sin datos"
            description="No hay capacitaciones registradas en el período seleccionado."
          />
        )}
      </section>
    </>
  );
}

function RescheduleHistoryModal({
  training,
  onClose,
}: {
  training: Training;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<TrainingReschedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    request<{ data: TrainingReschedule[] }>(`/trainings/${training.id}/reschedules`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!controller.signal.aborted) setRows(response.data);
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [training.id, attempt]);

  return (
    <Modal
      title="Historial de reprogramaciones"
      description={`${training.title} · ${training.code}`}
      onClose={onClose}
    >
      <div className="modal-body">
        <Notice message={error} />
        {loading ? (
          <Loading />
        ) : error ? (
          <button
            type="button"
            className="button secondary small"
            onClick={() => setAttempt((value) => value + 1)}
          >
            Reintentar
          </button>
        ) : rows.length ? (
          <div className="participation-list">
            {rows.map((entry) => (
              <article key={entry.id} className="participation-form">
                <dl className="detail-grid">
                  <div>
                    <dt>Fechas anteriores</dt>
                    <dd>
                      {formatDate(entry.previous_start_date)} – {formatDate(entry.previous_end_date)}
                    </dd>
                  </div>
                  <div>
                    <dt>Nuevas fechas</dt>
                    <dd>
                      {formatDate(entry.new_start_date)} – {formatDate(entry.new_end_date)}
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
                    <dt>Responsable</dt>
                    <dd>{entry.rescheduled_by_name}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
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
    if (!start || !end) {
      setError('Indique las nuevas fechas de inicio y fin.');
      return;
    }
    if (end < start) {
      setError('La nueva fecha de fin debe ser igual o posterior a la fecha de inicio.');
      return;
    }
    if (trimmedReasonLength === 0) {
      setError('Ingrese el motivo de reprogramación.');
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
      const { data } = await request<{ data: Training }>(`/trainings/${selected.id}/reschedule`, {
        method: 'POST',
        body: JSON.stringify({
          start_date: start,
          end_date: end,
          expected_start_date: selected.start_date,
          expected_end_date: selected.end_date,
          reason: reason.trim(),
        }),
      });
      if (
        data.id !== selected.id ||
        data.start_date !== start ||
        data.end_date !== end ||
        data.status !== selected.status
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
          <p>Actualiza fechas en capacitaciones planificadas o programadas sin perder inscripciones ni sesiones.</p>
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
                        <span className="table-date">{formatDate(row.start_date)}</span>
                      </td>
                      <td>
                        <span className="table-date">{formatDate(row.end_date)}</span>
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
                Fechas actuales: {formatDate(selected.start_date)} – {formatDate(selected.end_date)}.
                Se conservarán el identificador, las inscripciones, las sesiones, evaluaciones y certificados existentes.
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
                <Field
                  label="Motivo de reprogramación"
                  wide
                  hint={`${trimmedReasonLength} / ${RESCHEDULE_REASON_MAX} caracteres (obligatorio; longitud máxima provisional).`}
                >
                  <textarea
                    required
                    rows={3}
                    disabled={busy}
                    maxLength={RESCHEDULE_REASON_MAX}
                    placeholder="Describe brevemente por qué se reprograman las fechas…"
                    value={reason}
                    onChange={(event) => {
                      setReason(event.target.value);
                      setError('');
                    }}
                  />
                </Field>
              </div>
              <p className="form-required">
                Todos los campos son obligatorios. Si no cambian las fechas, no se registrará una nueva reprogramación.
              </p>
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

function PendingWorkersResults({
  applied,
  page,
  onPage,
}: {
  applied: { training: number; from: string; to: string };
  page: number;
  onPage: (next: number) => void;
}) {
  const params = new URLSearchParams({
    training_id: String(applied.training),
    from: applied.from,
    to: applied.to,
    page: String(page),
    pageSize: '20',
  });
  const list = usePaged<PendingWorker>(`/reports/pending-workers?${params.toString()}`);
  const consistent = list.data.every((row) => row.training_id === applied.training);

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
  if (!consistent) {
    return (
      <div className="retry-row">
        <Notice message="El servidor devolvió registros de otra capacitación. No se muestran." />
      </div>
    );
  }
  if (!list.data.length) {
    return (
      <EmptyState
        title="Sin trabajadores pendientes"
        description="No hay trabajadores pendientes para la capacitación y período seleccionados."
      />
    );
  }
  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Trabajador</th>
              <th>Sede</th>
              <th>Área</th>
              <th>Motivo de pendiente</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((row) => (
              <tr key={row.id}>
                <td>
                  {row.first_name} {row.last_name}
                </td>
                <td>{row.site_name}</td>
                <td>{row.area_name}</td>
                <td>{row.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination meta={list.meta} onPage={onPage} />
    </>
  );
}

export function PendingPage() {
  const courses = useRows<Training>('/trainings');
  const [training, setTraining] = useState(0);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [formError, setFormError] = useState('');
  const [applied, setApplied] = useState<{ training: number; from: string; to: string } | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!training) {
      setFormError('Seleccione una capacitación requerida.');
      return;
    }
    if (!from || !to || from > to) {
      setFormError('Indique un período válido («Hasta» igual o posterior a «Desde»).');
      return;
    }
    setFormError('');
    setPage(1);
    setApplied({ training, from, to });
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">BRECHAS DE CUMPLIMIENTO</p>
          <h1>Trabajadores pendientes de capacitación</h1>
          <p>
            Consulta trabajadores activos asignados a capacitaciones obligatorias por sede y área que aún no aprueban (reglas provisionales).
          </p>
        </div>
      </div>

      <Notice message={formError} />

      <section className="panel">
        <div className="panel-topline">
          <div>
            <h2>Criterios de consulta</h2>
            <p>Filtra por fecha de finalización, asistencia mínima de 80 % y nota mínima de 14.</p>
          </div>
          {courses.data.length > 0 && (
            <span className="count-badge">{courses.data.length} capacitaciones</span>
          )}
        </div>

        <QueryFeedback query={courses} />

        <form className="participation-fields" onSubmit={handleSubmit} noValidate>
          <Picker
            label="Capacitación requerida"
            value={training}
            rows={courses.data}
            disabled={courses.loading || Boolean(courses.error)}
            name={(row) => `${row.title} · ${row.code}`}
            onChange={(value) => {
              setTraining(value);
              setApplied(null);
              setFormError('');
            }}
          />
          <Field label="Desde">
            <input
              type="date"
              required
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
              required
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
            disabled={courses.loading || Boolean(courses.error)}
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

  const list = usePaged<SiteTraining>(`/reports/trainings-by-site?${params.toString()}`);
  const consistent = list.data.every((row) => row.site_id === applied.site);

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
  if (!consistent) {
    return (
      <div className="retry-row">
        <Notice message="El servidor devolvió capacitaciones de otra sede. No se muestran." />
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
                    : row.site_name}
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
