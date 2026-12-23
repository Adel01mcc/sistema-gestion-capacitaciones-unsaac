import { useRef, useState, type FormEvent } from 'react';
import { ApiError, request, errorMessage } from './api';
import {
  Field,
  Modal,
  Notice,
  Loading,
  Pagination,
  EmptyState,
} from './components';

import { usePaged } from './hooks';
import type { User } from './types';

import {
  emptyInstructorForm,
  validateInstructorForm,
  buildInstructorPayload,
  type InstructorFormData,
  type InstructorFormErrors,
} from './instructorForm';

type InstructorListItem = Pick<User, 'id' | 'first_name' | 'last_name' | 'active' | 'specialty'>
  & Partial<Pick<User, 'email'>>;

export function InstructorsPage({ canViewEmail }: { canViewEmail: boolean }) {
  const emailInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [editingId, setEditingId] =
    useState<number | null>(null);

  const [formOpen, setFormOpen] = useState(false);

  const [form, setForm] =
    useState<InstructorFormData>(emptyInstructorForm);

  const [errors, setErrors] =
    useState<InstructorFormErrors>({});

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [opening, setOpening] = useState(false);

  const { data, meta, loading, error: listError, reload } =
    usePaged<InstructorListItem>(
      `/instructors?page=${page}&pageSize=10&search=${encodeURIComponent(search)}`
    );

  function updateField<K extends keyof InstructorFormData>(
    field: K,
    value: InstructorFormData[K]
  ) {
    setForm(previous => ({
      ...previous,
      [field]: value,
    }));

    setErrors(previous => ({
      ...previous,
      [field]: undefined,
    }));
  }

  function closeForm() {
    if (saving) return;
    setFormOpen(false);
    setForm(emptyInstructorForm());
    setError('');
  }

  function openNew() {
    setEditingId(null);
    setForm(emptyInstructorForm());
    setErrors({});
    setError('');
    setSuccess('');
    setFormOpen(true);
  }

  async function openEdit(id: number) {
    setOpening(true);
    setError('');
    setSuccess('');

    try {
      const response = await request<{ data: User }>(
        `/instructors/${id}`
      );

      const instructor = response.data;

      setEditingId(id);

      setForm({
        first_name: instructor.first_name,
        last_name: instructor.last_name,
        email: instructor.email,
        document: instructor.document ?? '',
        department: instructor.department ?? '',
        specialty: instructor.specialty ?? '',
        active: instructor.active,
        password: '',
      });

      setErrors({});
      setFormOpen(true);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setOpening(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();

    setError('');
    setSuccess('');

    const validation = validateInstructorForm(
      form,
      editingId !== null
    );

    setErrors(validation);

    if (Object.keys(validation).length > 0) {
      return;
    }

    setSaving(true);

    try {
      await request(
        editingId === null
          ? '/instructors'
          : `/instructors/${editingId}`,
        {
          method: editingId === null ? 'POST' : 'PUT',
          body: JSON.stringify(
            buildInstructorPayload(form)
          ),
        }
      );

      setSuccess(
        editingId === null
          ? 'El instructor se registró correctamente.'
          : 'Instructor actualizado correctamente.'
      );

      if (editingId === null) {
        setDraft('');
        setSearch('');
        setPage(1);
      }
      setFormOpen(false);
      setForm(emptyInstructorForm());
      reload();

    } catch (failure) {
      const email = failure instanceof ApiError && failure.fields?.email;
      if (email) {
        setErrors({ email: Array.isArray(email) ? email.join(' ') : email });
        emailInput.current?.focus();
      } else {
        setError(errorMessage(failure));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            PERSONAS Y CAPACITACIONES
          </p>

          <h1>Instructores</h1>

          <p>
            Gestiona los perfiles y especialidades
            de los instructores.
          </p>
        </div>

        <button
          className="button primary"
          onClick={openNew}
          disabled={saving || opening}
        >
          Registrar instructor
        </button>
      </div>

      <Notice message={success} kind="success" />
      {!formOpen && <Notice message={error} />}
      <Notice message={listError} />

      {formOpen && (
        <Modal title={editingId === null ? 'Registrar instructor' : 'Editar instructor'}
          onClose={closeForm}>
          <form onSubmit={submit} noValidate>
            <div className="modal-body">
              <Notice message={error} />

              <Field label="Nombres">
                <input
                  value={form.first_name}
                  onChange={event =>
                    updateField(
                      'first_name',
                      event.target.value
                    )
                  }
                />
              </Field>
              <Notice message={errors.first_name ?? ''} />

              <Field label="Apellidos">
                <input
                  value={form.last_name}
                  onChange={event =>
                    updateField(
                      'last_name',
                      event.target.value
                    )
                  }
                />
              </Field>
              <Notice message={errors.last_name ?? ''} />

              <Field label="Correo electrónico">
                <input
                  type="email"
                  ref={emailInput}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'instructor-email-error' : undefined}
                  value={form.email}
                  onChange={event =>
                    updateField(
                      'email',
                      event.target.value
                    )
                  }
                />
              </Field>
              {errors.email && <div id="instructor-email-error" role="alert" className="notice error">{errors.email}</div>}

              <Field label="Documento">
                <input
                  value={form.document}
                  onChange={event =>
                    updateField(
                      'document',
                      event.target.value
                    )
                  }
                />
              </Field>

              <Field label="Área">
                <input
                  value={form.department}
                  onChange={event =>
                    updateField(
                      'department',
                      event.target.value
                    )
                  }
                />
              </Field>

              <Field label="Especialidad">
                <input
                  value={form.specialty}
                  onChange={event =>
                    updateField(
                      'specialty',
                      event.target.value
                    )
                  }
                />
              </Field>
              <Notice message={errors.specialty ?? ''} />

              <Field
                label={
                  editingId === null
                    ? 'Contraseña'
                    : 'Nueva contraseña (opcional)'
                }
              >
                <input
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={event =>
                    updateField(
                      'password',
                      event.target.value
                    )
                  }
                />
              </Field>
              <Notice message={errors.password ?? ''} />

              <Field label="Estado">
                <select
                  value={form.active ? 'true' : 'false'}
                  onChange={event =>
                    updateField(
                      'active',
                      event.target.value === 'true'
                    )
                  }
                >
                  <option value="true">Activo</option>
                  <option value="false">Inactivo</option>
                </select>
              </Field>

            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="button secondary"
                disabled={saving}
                onClick={closeForm}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="button primary"
                disabled={saving}
              >
                {saving ? 'Guardando…' : 'Guardar instructor'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      <form className="filter-bar" onSubmit={event => {
        event.preventDefault();
        setPage(1);
        setSearch(draft.trim());
      }}>
        <input aria-label="Buscar instructores por nombre o correo" maxLength={160}
          value={draft} onChange={event => setDraft(event.target.value)} placeholder="Nombre o correo" />
        <button className="button secondary">Buscar</button>
      </form>

      <section className="panel">
        <div className="panel-topline">
          <div>
            <h2>Directorio de instructores</h2>
            <p>Consulta sus especialidades y estados.</p>
          </div>

          {meta && (
            <span className="count-badge">
              {meta.total} en total
            </span>
          )}
        </div>

        {loading ? (
          <Loading />
        ) : listError ? (
          <button
            className="button secondary"
            onClick={reload}
          >
            Reintentar
          </button>
        ) : data.length === 0 ? (
          <EmptyState
            title="No hay instructores"
            description="Registra un instructor para comenzar."
          />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Instructor</th>
                  {canViewEmail && <th>Correo</th>}
                  <th>Especialidad</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>

              <tbody>
                {data.map(instructor => (
                  <tr key={instructor.id}>
                    <td>
                      {instructor.first_name}{' '}
                      {instructor.last_name}
                    </td>

                    {canViewEmail && <td>{instructor.email ?? '—'}</td>}

                    <td>
                      {instructor.specialty || 'Sin especialidad'}
                    </td>

                    <td>
                      <span
                        className={`status-badge ${
                          instructor.active
                            ? 'status-active'
                            : 'status-inactive'
                        }`}
                      >
                        <span />
                        {instructor.active
                          ? 'Activo'
                          : 'Inactivo'}
                      </span>
                    </td>

                    <td>
                      <button
                        className="button secondary"
                        disabled={opening || saving || formOpen}
                        onClick={() => openEdit(instructor.id)}
                      >
                        Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !listError && (
          <Pagination meta={meta} onPage={setPage} />
        )}
      </section>
    </>
  );
}
