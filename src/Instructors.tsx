import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiError, errorMessage, request } from './api';
import { EmptyState, Field, Icon, Loading, Modal, Notice, Pagination } from './components';
import { usePaged } from './hooks';
import type { User } from './types';

type PeopleKind = 'instructors' | 'participants';
const peopleLabels = {
  instructors: { singular: 'instructor', plural: 'Instructores', role: 'Instructor', description: 'Consulta y actualiza las personas que imparten capacitaciones.', inactive: 'Al desactivarlo, conserva sus capacitaciones anteriores y deja de estar disponible para nuevas asignaciones.' },
  participants: { singular: 'participante', plural: 'Participantes', role: 'Participante', description: 'Consulta y actualiza las personas que participan en las capacitaciones.', inactive: 'Al desactivarlo, conserva sus registros anteriores y se suspende su acceso al sistema.' },
};
type PersonSummary = Pick<User, 'id' | 'first_name' | 'last_name' | 'active'> & Partial<Pick<User, 'specialty' | 'department'>>;
type PersonValues = Pick<User, 'first_name' | 'last_name' | 'email' | 'department' | 'specialty' | 'active'> & { document: string; password: string };

function PersonForm({ profile, kind, onClose, onSaved }: { profile: User | null; kind: PeopleKind; onClose: () => void; onSaved: () => void }) {
  const label = peopleLabels[kind];
  const [form, setForm] = useState<PersonValues>(() => ({
    first_name: profile?.first_name ?? '', last_name: profile?.last_name ?? '', email: profile?.email ?? '',
    document: profile?.document ?? '', department: profile?.department ?? '', specialty: profile?.specialty ?? '',
    active: profile?.active ?? true, password: '',
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const focusError = useRef(false);
  const id = useId();
  useEffect(() => { if (focusError.current) { formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); focusError.current = false; } }, [fields]);
  function update(name: keyof PersonValues, value: string | boolean) {
    setForm(current => ({ ...current, [name]: value }));
    setFields(current => ({ ...current, [name]: '' }));
    setError('');
  }
  const control = (name: keyof PersonValues) => ({
    'aria-label': { first_name: 'Nombres *', last_name: 'Apellidos *', email: 'Correo electrónico *', document: 'Documento', department: 'Área', specialty: 'Especialidad', active: `${label.role} activo`, password: profile ? 'Nueva contraseña' : 'Contraseña *' }[name],
    'aria-invalid': Boolean(fields[name]), 'aria-describedby': fields[name] ? `${id}-${name}-error` : undefined,
  });
  const feedback = (name: keyof PersonValues) => fields[name] && <p id={`${id}-${name}-error`} className="training-field-error" role="alert">{fields[name]}</p>;
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError(''); setFields({});
    const payload: Record<string, unknown> = { ...form, document: form.document.trim() || null };
    if (profile && !form.password) delete payload.password;
    try {
      await request(`/${kind}${profile ? `/${profile.id}` : ''}`, { method: profile ? 'PUT' : 'POST', body: JSON.stringify(payload) });
      onSaved();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorMessage(failure));
      if (failure instanceof ApiError && failure.fields) { focusError.current = true; setFields(Object.fromEntries(Object.entries(failure.fields).map(([key, value]) => [key, Array.isArray(value) ? value.join(' ') : value]))); }
    } finally { setSaving(false); }
  }
  return <Modal title={`${profile ? 'Editar' : 'Registrar'} ${label.singular}`} description={`Gestiona su información y su acceso como ${label.singular}.`} onClose={() => { if (!saving) onClose(); }}>
    <form ref={formRef} onSubmit={submit}>
      <div className="modal-body"><Notice message={error} /><fieldset className="role-fieldset" disabled={saving}><div className="form-grid">
        <Field label="Nombres *"><input autoFocus autoComplete="given-name" required maxLength={80} value={form.first_name} {...control('first_name')} onChange={event => update('first_name', event.target.value)} />{feedback('first_name')}</Field>
        <Field label="Apellidos *"><input autoComplete="family-name" required maxLength={80} value={form.last_name} {...control('last_name')} onChange={event => update('last_name', event.target.value)} />{feedback('last_name')}</Field>
        <Field label="Correo electrónico *" wide><input type="email" autoComplete="email" required maxLength={254} value={form.email} {...control('email')} onChange={event => update('email', event.target.value)} />{feedback('email')}</Field>
        <Field label="Documento" hint="Opcional."><input maxLength={20} value={form.document} {...control('document')} onChange={event => update('document', event.target.value)} />{feedback('document')}</Field>
        <Field label="Área"><input maxLength={120} value={form.department} {...control('department')} onChange={event => update('department', event.target.value)} />{feedback('department')}</Field>
        {kind === 'instructors' && <Field label="Especialidad" wide><input maxLength={120} value={form.specialty} {...control('specialty')} onChange={event => update('specialty', event.target.value)} />{feedback('specialty')}</Field>}
        <Field label={profile ? 'Nueva contraseña' : 'Contraseña *'} wide hint={profile ? 'Déjala vacía para conservar la contraseña actual.' : 'Utiliza entre 12 y 128 caracteres y compártela en privado.'}>
          <input type="password" autoComplete="new-password" required={!profile} minLength={12} maxLength={128} value={form.password} {...control('password')} onChange={event => update('password', event.target.value)} />{feedback('password')}
        </Field>
        <label className="toggle-choice wide"><input type="checkbox" checked={form.active} onChange={event => update('active', event.target.checked)} /><span><strong>{label.role} activo</strong><small>{label.inactive}</small></span></label>
      </div></fieldset><p className="form-required">* Campos obligatorios. La cuenta conserva el rol {label.role}.</p></div>
      <div className="modal-actions"><button type="button" className="button secondary" disabled={saving} onClick={onClose}>Cancelar</button><button type="submit" className="button primary" disabled={saving}>{saving ? 'Guardando…' : profile ? 'Guardar cambios' : `Registrar ${label.singular}`}<Icon name="check" size={18} /></button></div>
    </form>
  </Modal>;
}

function PersonEditor({ personId, kind, onClose, onSaved }: { personId: number | null; kind: PeopleKind; onClose: () => void; onSaved: () => void }) {
  const [profile, setProfile] = useState<User | null | undefined>(personId === null ? null : undefined);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (personId === null) return;
    let active = true;
    setError(''); setProfile(undefined);
    request<{ data: User }>(`/${kind}/${personId}`).then(result => { if (active) setProfile(result.data); })
      .catch(failure => { if (active) setError(errorMessage(failure)); });
    return () => { active = false; };
  }, [personId, kind, attempt]);
  if (profile !== undefined) return <PersonForm profile={profile} kind={kind} onClose={onClose} onSaved={onSaved} />;
  return <Modal title={`Editar ${peopleLabels[kind].singular}`} description="Consulta de la información actual de la persona." onClose={onClose}>
    <div className="modal-body">{error ? <><Notice message={error} /><button className="button secondary" onClick={() => setAttempt(current => current + 1)}>Reintentar consulta</button></> : <Loading />}</div>
    <div className="modal-actions"><button className="button secondary" onClick={onClose}>Cerrar</button></div>
  </Modal>;
}

function PeopleDirectory({ kind }: { kind: PeopleKind }) {
  const label = peopleLabels[kind];
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<number | null | undefined>(undefined);
  const [success, setSuccess] = useState('');
  const query = new URLSearchParams({ search, page: String(page), pageSize: '10' });
  const { data, meta, loading, error, reload } = usePaged<PersonSummary>(`/${kind}?${query}`);
  function saved() { setSuccess(editing === null ? `El ${label.singular} se registró correctamente.` : `Los datos del ${label.singular} se actualizaron correctamente.`); setEditing(undefined); reload(); }
  return <>
    <div className="page-heading"><div><p className="eyebrow">PERSONAS Y FORMACIÓN</p><h1>{label.plural}</h1><p>{label.description}</p></div><button className="button primary" onClick={() => { setSuccess(''); setEditing(null); }}><Icon name="plus" size={18} />Registrar {label.singular}</button></div>
    <Notice message={success} kind="success" /><Notice message={error} />
    <section className="panel"><div className="panel-topline"><div><h2>Directorio de {label.plural.toLowerCase()}</h2><p>La desactivación conserva las relaciones con sus capacitaciones.</p></div>{!loading && !error && meta && <span className="count-badge">{meta.total} en total</span>}</div>
      <form className="filter-bar" onSubmit={event => { event.preventDefault(); setPage(1); setSearch(draft.trim()); }}><div className="search-input"><Icon name="search" size={18} /><input aria-label={`Buscar ${label.plural.toLowerCase()} por nombre o correo`} placeholder="Buscar por nombre o correo…" value={draft} maxLength={160} onChange={event => setDraft(event.target.value)} /></div><button className="button secondary" type="submit">Buscar</button></form>
      {loading ? <Loading /> : error ? <div className="retry-row"><button className="button secondary" onClick={reload}>Reintentar</button></div> : !data.length ? <EmptyState title={`No se encontraron ${label.plural.toLowerCase()}`} description={`Prueba otra búsqueda o registra un ${label.singular}.`} /> : <div className="table-scroll"><table><thead><tr><th>{label.role}</th><th>{kind === 'instructors' ? 'Especialidad' : 'Área'}</th><th>Estado</th><th className="align-right">Acciones</th></tr></thead><tbody>{data.map(person => <tr key={person.id}>
        <td><div className="person-cell"><span className="person-avatar">{person.first_name[0]}{person.last_name[0]}</span><strong>{person.first_name} {person.last_name}</strong></div></td><td>{kind === 'instructors' ? person.specialty || <span className="muted">Sin especialidad</span> : person.department || <span className="muted">Sin área</span>}</td>
        <td><span className={`status-badge ${person.active ? 'status-active' : 'status-inactive'}`}><span />{person.active ? 'Activo' : 'Inactivo'}</span></td>
        <td className="align-right"><button className="icon-button" aria-label={`Editar ${label.singular} ${person.first_name} ${person.last_name}`} onClick={() => { setSuccess(''); setEditing(person.id); }}><Icon name="edit" size={17} /></button></td>
      </tr>)}</tbody></table></div>}
      {!loading && !error && <Pagination meta={meta} onPage={setPage} />}
    </section>
    {editing !== undefined && <PersonEditor key={editing ?? 'new'} personId={editing} kind={kind} onClose={() => setEditing(undefined)} onSaved={saved} />}
  </>;
}

export function PeoplePage({ user, kind }: { user: User; kind: PeopleKind }) {
  if (!user.permissions.some(permission => ['users.manage', 'people.manage'].includes(permission))) return <Notice message={`No tienes permiso para gestionar ${peopleLabels[kind].plural.toLowerCase()}.`} />;
  return <PeopleDirectory key={kind} kind={kind} />;
}

export function InstructorsPage({ user }: { user: User }) { return <PeoplePage user={user} kind="instructors" />; }
export function ParticipantsPage({ user }: { user: User }) { return <PeoplePage user={user} kind="participants" />; }

