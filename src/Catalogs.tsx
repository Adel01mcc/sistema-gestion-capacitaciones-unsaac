import { useState, type FormEvent } from 'react';
import { ApiError, errorMessage, request } from './api';
import { EmptyState, Field, formatDate, Icon, Loading, Modal, Notice, Pagination } from './components';
import { usePaged } from './hooks';
import { catalogNameLimit, prepareCampaign, prepareCatalogEntry } from './catalogForms';
import { CatalogTrainings } from './CatalogTrainings';

type CatalogKind = 'brands' | 'campaigns';
type Brand = { id: number; name: string; active: boolean };
type Campaign = { id: number; name: string; start_date: string; end_date: string };
type Entry = Brand | Campaign;

function CatalogEditor({ kind, brand, onClose, onSaved }: {
  kind: CatalogKind;
  brand: Brand | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(brand?.name ?? '');
  const [active, setActive] = useState(brand?.active ?? true);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [error, setError] = useState('');
  const [nameError, setNameError] = useState('');
  const [endError, setEndError] = useState('');
  const [saving, setSaving] = useState(false);
  const isBrand = kind === 'brands';
  const close = () => { if (!saving) onClose(); };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError('');
    setNameError('');
    setEndError('');
    setSaving(true);
    try {
      const body = isBrand ? { ...prepareCatalogEntry(name), active } : prepareCampaign(name, start, end);
      await request(brand ? '/brands/' + brand.id : '/' + kind, {
        method: brand ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      onSaved();
    } catch (failure) {
      const field = failure instanceof ApiError && failure.fields?.name;
      if (field) setNameError(Array.isArray(field) ? field.join(' ') : field);
      if (!isBrand && end && start && end < start) {
        setEndError('La fecha final debe ser igual o posterior al inicio.');
      }
      setError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  return <Modal title={brand ? 'Editar marca' : isBrand ? 'Nueva marca' : 'Nueva campaña'} onClose={close}>
    <form onSubmit={submit}>
      <div className="modal-body">
        <Notice message={error} />
        <fieldset className="form-grid catalog-fields" disabled={saving}>
          <Field label="Nombre" wide><input required maxLength={catalogNameLimit} value={name}
            aria-invalid={Boolean(nameError)} aria-describedby={nameError ? 'catalog-name-error' : undefined}
            onChange={event => { setName(event.target.value); setNameError(''); }} /></Field>
          {nameError && <small id="catalog-name-error">{nameError}</small>}
          {isBrand ? <Field label="Estado">
            <select value={String(active)} onChange={event => setActive(event.target.value === 'true')}>
              <option value="true">Activa</option><option value="false">Inactiva</option>
            </select>
          </Field> : <>
            <Field label="Fecha de inicio"><input type="date" required value={start} onChange={event => { setStart(event.target.value); setEndError(''); }} /></Field>
            <Field label="Fecha de fin"><input type="date" required value={end}
              aria-invalid={Boolean(endError)} aria-describedby={endError ? 'campaign-end-error' : undefined}
              onChange={event => { setEnd(event.target.value); setEndError(''); }} /></Field>
            {endError && <small id="campaign-end-error">{endError}</small>}
          </>}
        </fieldset>
      </div>
      <div className="modal-actions">
        <button type="button" className="button secondary" disabled={saving} onClick={close}>Cancelar</button>
        <button type="submit" className="button primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </form>
  </Modal>;
}

export function CatalogPage({ kind, canManage }: { kind: CatalogKind; canManage: boolean }) {
  const isBrand = kind === 'brands';
  const title = isBrand ? 'Marcas proveedoras' : 'Campañas comerciales';
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [active, setActive] = useState('');
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<{ brand: Brand | null } | null>(null);
  const [related, setRelated] = useState<Entry | null>(null);
  const [success, setSuccess] = useState('');
  const query = new URLSearchParams({ search, page: String(page), pageSize: '10' });
  if (isBrand && active) query.set('active', active);
  const { data, meta, loading, error, reload } = usePaged<Entry>(`/${kind}?${query}`);

  return <>
    <div className="page-heading">
      <h1>{title}</h1>
      {canManage && <button className="button primary" onClick={() => { setSuccess(''); setEditor({ brand: null }); }}>
        <Icon name="plus" />{isBrand ? 'Nueva marca' : 'Nueva campaña'}
      </button>}
    </div>
    <Notice message={success} kind="success" />
    <section className="panel" aria-label={title}>
      <form className="filter-bar catalog-filter" onSubmit={event => { event.preventDefault(); setPage(1); setSearch(draft.trim()); }}>
        <div className="search-input"><Icon name="search" /><input aria-label={isBrand ? 'Buscar marcas' : 'Buscar campañas'} placeholder="Buscar por nombre…" value={draft} maxLength={catalogNameLimit} onChange={event => setDraft(event.target.value)} /></div>
        {isBrand && <select aria-label="Filtrar marcas por estado" value={active} onChange={event => { setPage(1); setActive(event.target.value); }}>
          <option value="">Todos los estados</option><option value="true">Activas</option><option value="false">Inactivas</option>
        </select>}
        <button className="button secondary" type="submit">Buscar</button>
      </form>
      {loading ? <Loading /> : error ? <div className="modal-body">
        <Notice message={error} /><button className="button secondary" onClick={reload}>Reintentar</button>
      </div> : data.length === 0 ? <EmptyState title={isBrand ? 'No hay marcas para mostrar' : 'No hay campañas para mostrar'} /> : <>
        <div className="table-scroll"><table>
          <thead><tr><th>Nombre</th><th>{isBrand ? 'Estado' : 'Período'}</th><th className="align-right">Acciones</th></tr></thead>
          <tbody>{data.map(entry => <tr key={entry.id}>
            <td>{entry.name}</td>
            <td>{'active' in entry
              ? <span className={`status-badge ${entry.active ? 'status-active' : 'status-inactive'}`}><span />{entry.active ? 'Activa' : 'Inactiva'}</span>
              : <>{formatDate(entry.start_date)} – {formatDate(entry.end_date)}</>}</td>
            <td className="align-right"><div className="table-actions">
              <button className="button ghost small" onClick={() => setRelated(entry)}>Capacitaciones relacionadas</button>
              {canManage && 'active' in entry && <button className="icon-button" aria-label={`Editar marca ${entry.name}`} onClick={() => { setSuccess(''); setEditor({ brand: entry }); }}>
                <Icon name="edit" size={17} />
              </button>}
            </div></td>
          </tr>)}</tbody>
        </table></div>
        <Pagination meta={meta} onPage={setPage} />
      </>}
    </section>
    {editor && <CatalogEditor kind={kind} brand={editor.brand} onClose={() => setEditor(null)} onSaved={() => {
      setEditor(null);
      setSuccess(isBrand ? 'Marca guardada.' : 'Campaña guardada.');
      reload();
    }} />}
    {related && <CatalogTrainings path={`/${kind}/${related.id}/trainings`} name={related.name}
      canManage={canManage && (!('active' in related) || related.active)} onClose={() => setRelated(null)} />}
  </>;
}
