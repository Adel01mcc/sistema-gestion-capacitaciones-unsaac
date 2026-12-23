import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiError, errorMessage, request } from './api';
import { EmptyState, Field, formatDate, Icon, Loading, Modal, Notice, Pagination, StatusBadge } from './components';
import { usePaged } from './hooks';
import type { User } from './types';
import type { Brand, CatalogItem, CommercialKind, RelatedTraining } from './catalogTypes';

const labels = {
  brands: { heading: 'Marcas proveedoras', singular: 'marca', action: 'Registrar marca', description: 'Organiza las marcas que acompañan las capacitaciones.' },
  campaigns: { heading: 'Campañas comerciales', singular: 'campaña', action: 'Registrar campaña', description: 'Reúne capacitaciones relacionadas con cada campaña.' },
};
const isBrand = (item: CatalogItem): item is Brand => 'active' in item;

function CatalogForm({ kind, item, onClose, onSaved }: { kind: CommercialKind; item: Brand | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(item?.name ?? '');
  const [active, setActive] = useState(item?.active ?? true);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const focusError = useRef(false);
  const id = useId();
  useEffect(() => { if (focusError.current) { formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); focusError.current = false; } }, [fields]);
  const control = (field: 'name' | 'start_date' | 'end_date') => ({ 'aria-label': { name: `Nombre de la ${labels[kind].singular} *`, start_date: 'Fecha de inicio *', end_date: 'Fecha de fin *' }[field], 'aria-invalid': Boolean(fields[field]), 'aria-describedby': fields[field] ? `${id}-${field}-error` : undefined });
  const feedback = (field: string) => fields[field] && <p id={`${id}-${field}-error`} className="training-field-error" role="alert">{fields[field]}</p>;
  function changed() { setError(''); setFields({}); }
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setFields({});
    if (!name.trim()) { focusError.current = true; setError('Revisa el nombre indicado.'); setFields({ name: 'Ingresa el nombre.' }); return; }
    if (kind === 'campaigns' && end < start) { focusError.current = true; setError('Revisa el período indicado.'); setFields({ end_date: 'La fecha final debe ser igual o posterior al inicio.' }); return; }
    setSaving(true);
    try {
      const payload = kind === 'brands' ? { name, active } : { name, start_date: start, end_date: end };
      await request(`/${kind}${item ? `/${item.id}` : ''}`, { method: item ? 'PUT' : 'POST', body: JSON.stringify(payload) });
      onSaved();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorMessage(failure));
      if (failure instanceof ApiError && failure.fields) { focusError.current = true; setFields(Object.fromEntries(Object.entries(failure.fields).map(([key, value]) => [key, Array.isArray(value) ? value.join(' ') : value]))); }
    } finally { setSaving(false); }
  }
  return <Modal title={item ? 'Editar marca' : labels[kind].action} description={kind === 'brands' ? 'Las capacitaciones pueden existir sin una marca asociada.' : 'Las capacitaciones pueden existir sin una campaña asociada.'} onClose={() => { if (!saving) onClose(); }}>
    <form ref={formRef} onSubmit={submit}><div className="modal-body"><Notice message={error} /><fieldset className="role-fieldset" disabled={saving}><div className="form-grid">
      <Field label={`Nombre de la ${labels[kind].singular} *`} wide><input autoFocus required maxLength={160} value={name} {...control('name')} onChange={event => { setName(event.target.value); changed(); }} />{feedback('name')}</Field>
      {kind === 'brands' ? <label className="toggle-choice wide"><input type="checkbox" checked={active} onChange={event => setActive(event.target.checked)} /><span><strong>Marca activa</strong><small>Desactivarla conserva los vínculos anteriores e impide nuevas asociaciones.</small></span></label> : <>
        <Field label="Fecha de inicio *"><input type="date" required value={start} {...control('start_date')} onChange={event => { setStart(event.target.value); changed(); }} />{feedback('start_date')}</Field>
        <Field label="Fecha de fin *"><input type="date" required value={end} {...control('end_date')} onChange={event => { setEnd(event.target.value); changed(); }} />{feedback('end_date')}</Field>
      </>}
    </div></fieldset><p className="form-required">* Campos obligatorios.</p></div><div className="modal-actions"><button type="button" className="button secondary" disabled={saving} onClick={onClose}>Cancelar</button><button type="submit" className="button primary" disabled={saving}>{saving ? 'Guardando…' : item ? 'Guardar cambios' : labels[kind].action}<Icon name="check" size={18} /></button></div></form>
  </Modal>;
}

function TrainingPicker({ selected, onSelect, busy }: { selected: RelatedTraining | null; onSelect: (training: RelatedTraining) => void; busy: boolean }) {
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const query = new URLSearchParams({ search, page: String(page), pageSize: '5' });
  const { data, meta, loading, error, reload } = usePaged<RelatedTraining>(`/trainings?${query}`);
  return <section aria-label="Seleccionar capacitación existente"><p className="form-intro">Selecciona una capacitación abierta. Su asociación es opcional.</p>
    <form className="filter-bar" onSubmit={event => { event.preventDefault(); setPage(1); setSearch(draft.trim()); }}><div className="search-input"><Icon name="search" size={18} /><input aria-label="Buscar capacitaciones para vincular" maxLength={160} value={draft} placeholder="Código o título…" disabled={busy} onChange={event => setDraft(event.target.value)} /></div><button type="submit" className="button secondary" disabled={busy}>Buscar capacitación</button></form>
    <Notice message={error} />{loading ? <Loading /> : error ? <button className="button secondary" onClick={reload}>Reintentar capacitaciones</button> : !data.length ? <EmptyState title="No se encontraron capacitaciones" description="Prueba otro código o título." /> : <div className="table-scroll"><table><thead><tr><th>Capacitación</th><th>Estado</th><th>Seleccionar</th></tr></thead><tbody>{data.map(training => {
      const closed = ['finalizada', 'cancelada'].includes(training.status);
      return <tr key={training.id}><td><strong className="table-title">{training.title}</strong><span className="table-subtext">{training.code}</span></td><td><StatusBadge status={training.status} /></td><td><input type="radio" name="linked-training" aria-label={`Seleccionar capacitación ${training.code}`} disabled={busy || closed} checked={selected?.id === training.id} onChange={() => onSelect(training)} /></td></tr>;
    })}</tbody></table></div>}
    {!loading && !error && <Pagination meta={meta} onPage={setPage} />}
    {selected && <Notice kind="info" message={`Selección: ${selected.code} · ${selected.title}`} />}
  </section>;
}

function LinkedTrainings({ kind, item, canManage, onClose }: { kind: CommercialKind; item: CatalogItem; canManage: boolean; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const [linking, setLinking] = useState(false);
  const [selected, setSelected] = useState<RelatedTraining | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const errorRef = useRef<HTMLDivElement>(null);
  const { data, meta, loading, error: listError, reload } = usePaged<RelatedTraining>(`/${kind}/${item.id}/trainings?page=${page}&pageSize=5`);
  const canLink = canManage && (!isBrand(item) || item.active);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  async function associate() {
    if (!selected || !canLink) return;
    setSaving(true); setError(''); setSuccess('');
    try {
      await request(`/${kind}/${item.id}/trainings/${selected.id}`, { method: 'PUT', body: JSON.stringify({}) });
      setSuccess('La capacitación quedó vinculada correctamente.'); setLinking(false); setSelected(null); setPage(1); reload();
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setSaving(false); }
  }
  return <Modal title="Capacitaciones relacionadas" description={item.name} onClose={() => { if (!saving) onClose(); }}><div className="modal-body">
    <Notice message={success} kind="success" /><div ref={errorRef} tabIndex={-1}><Notice message={error} /></div><Notice message={listError} />
    {isBrand(item) && !item.active && <Notice kind="info" message="La marca está inactiva. Sus vínculos anteriores se conservan." />}
    {loading ? <Loading /> : listError ? <button className="button secondary" onClick={reload}>Reintentar vínculos</button> : !data.length ? <EmptyState title="Aún no hay capacitaciones vinculadas" description="Una capacitación puede mantenerse sin marca o campaña." /> : <div className="table-scroll"><table><thead><tr><th>Capacitación</th><th>Período</th><th>Estado</th></tr></thead><tbody>{data.map(training => <tr key={training.id}><td><strong className="table-title">{training.title}</strong><span className="table-subtext">{training.code}</span></td><td>{formatDate(training.start_date)}<span className="table-subtext">al {formatDate(training.end_date)}</span></td><td><StatusBadge status={training.status} /></td></tr>)}</tbody></table></div>}
    {!loading && !listError && <Pagination meta={meta} onPage={setPage} />}
    {canLink && !linking && <button className="button secondary" onClick={() => { setLinking(true); setError(''); setSuccess(''); }}><Icon name="plus" size={17} />Vincular capacitación</button>}
    {linking && canLink && <TrainingPicker selected={selected} onSelect={setSelected} busy={saving} />}
  </div><div className="modal-actions"><button className="button secondary" disabled={saving} onClick={onClose}>Cerrar</button>{linking && canLink && <button className="button primary" disabled={saving || !selected} onClick={() => void associate()}>{saving ? 'Vinculando…' : 'Confirmar vínculo'}<Icon name="check" size={18} /></button>}</div></Modal>;
}

function CommercialCatalog({ user, kind }: { user: User; kind: CommercialKind }) {
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [editing, setEditing] = useState<Brand | null | undefined>(undefined);
  const [related, setRelated] = useState<CatalogItem | null>(null);
  const [success, setSuccess] = useState('');
  const query = new URLSearchParams({ search, page: String(page), pageSize: '10' });
  if (kind === 'brands' && activeFilter) query.set('active', activeFilter);
  const { data, meta, loading, error, reload } = usePaged<CatalogItem>(`/${kind}?${query}`);
  const canManage = user.permissions.includes('trainings.manage');
  function saved() { setSuccess(editing ? 'Los datos de la marca se actualizaron correctamente.' : kind === 'brands' ? 'La marca se registró correctamente.' : 'La campaña se registró correctamente.'); setEditing(undefined); reload(); }
  return <>
    <div className="page-heading"><div><p className="eyebrow">CONTEXTO COMERCIAL</p><h1>{labels[kind].heading}</h1><p>{labels[kind].description}</p></div>{canManage && <button className="button primary" onClick={() => { setSuccess(''); setEditing(null); }}><Icon name="plus" size={18} />{labels[kind].action}</button>}</div>
    <Notice message={success} kind="success" /><Notice message={error} />
    <section className="panel"><div className="panel-topline"><div><h2>{kind === 'brands' ? 'Catálogo de marcas' : 'Catálogo de campañas'}</h2><p>Consulta sus capacitaciones relacionadas cuando lo necesites.</p></div>{!loading && !error && meta && <span className="count-badge">{meta.total} en total</span>}</div>
      <form className="filter-bar" onSubmit={event => { event.preventDefault(); setPage(1); setSearch(draft.trim()); }}><div className="search-input"><Icon name="search" size={18} /><input aria-label={`Buscar ${kind === 'brands' ? 'marcas' : 'campañas'} por nombre`} placeholder="Buscar por nombre…" maxLength={160} value={draft} onChange={event => setDraft(event.target.value)} /></div>
        {kind === 'brands' && <select aria-label="Filtrar marcas por estado" value={activeFilter} onChange={event => { setPage(1); setActiveFilter(event.target.value); }}><option value="">Todos los estados</option><option value="true">Activas</option><option value="false">Inactivas</option></select>}<button type="submit" className="button secondary">Buscar</button>
      </form>
      {loading ? <Loading /> : error ? <div className="retry-row"><button className="button secondary" onClick={reload}>Reintentar</button></div> : !data.length ? <EmptyState title={kind === 'brands' ? 'No se encontraron marcas' : 'No se encontraron campañas'} description="Prueba otra búsqueda o registra un nuevo elemento." /> : <div className="table-scroll"><table><thead><tr><th>Nombre</th><th>{kind === 'brands' ? 'Estado' : 'Período'}</th><th className="align-right">Acciones</th></tr></thead><tbody>{data.map(item => <tr key={item.id}>
        <td><strong className="table-title">{item.name}</strong></td><td>{isBrand(item) ? <span className={`status-badge ${item.active ? 'status-active' : 'status-inactive'}`}><span />{item.active ? 'Activa' : 'Inactiva'}</span> : <>{formatDate(item.start_date)}<span className="table-subtext">al {formatDate(item.end_date)}</span></>}</td>
        <td className="align-right"><div className="table-actions"><button className="button ghost small" aria-label={`Ver capacitaciones de ${item.name}`} onClick={() => setRelated(item)}>Capacitaciones</button>{canManage && isBrand(item) && <button className="icon-button" aria-label={`Editar marca ${item.name}`} onClick={() => { setSuccess(''); setEditing(item); }}><Icon name="edit" size={17} /></button>}</div></td>
      </tr>)}</tbody></table></div>}
      {!loading && !error && <Pagination meta={meta} onPage={setPage} />}
    </section>
    {canManage && editing !== undefined && <CatalogForm kind={kind} item={editing} onClose={() => setEditing(undefined)} onSaved={saved} />}
    {related && <LinkedTrainings kind={kind} item={related} canManage={canManage} onClose={() => setRelated(null)} />}
  </>;
}

export function CommercialPage({ user, kind }: { user: User; kind: CommercialKind }) {
  if (!user.permissions.some(permission => ['trainings.manage', 'trainings.view_all'].includes(permission))) return <Notice message="No tienes permiso para consultar este catálogo." />;
  return <CommercialCatalog key={kind} user={user} kind={kind} />;
}
