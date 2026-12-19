import { useState, type FormEvent } from 'react';
import { errorMessage } from './api';
import { Modal, Notice, Pagination, EmptyState } from './components';
import { usePaged } from './hooks';
import { changeSite, workerBody, workerPath, type Placement } from './organization';
import { Feedback, Picker, useRows } from './ParticipationControls';
import { saveWorker } from './participationApi';
import type { Area, Site, Identity, Worker } from './participationTypes';

const blank = { site_id: 0, area_id: 0 };
const fullName = (person: Identity) => person.first_name + ' ' + person.last_name;
const areasOf = (site: number) => site ? '/areas?site_id=' + site : '';

function LocationFields({ value, change, sites, areas, filter }: {
  value: Placement; change: (value: Placement) => void; sites: Site[]; areas: Area[]; filter?: boolean;
}) {
  return <>
    <Picker label="Sede" rows={sites} name={s => s.name} value={value.site_id}
      placeholder={filter ? 'Todas las sedes' : undefined} onChange={id => change(changeSite(value, id))} />
    <Picker label="Área" rows={areas.filter(a => a.site_id === value.site_id)} name={a => a.name}
      disabled={!value.site_id} value={value.area_id} placeholder={filter ? 'Todas las áreas' : undefined}
      onChange={area_id => change({ ...value, area_id })} />
  </>;
}

function Assignment({ worker, sites, close, saved }: {
  worker: Worker | null; sites: Site[]; close: () => void; saved: (message: string) => void;
}) {
  const [place, setPlace] = useState<Placement>(worker || blank);
  const [person, setPerson] = useState(0);
  const users = useRows<Identity>(worker ? '' : '/users');
  const areas = useRows<Area>(areasOf(place.site_id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    try {
      setError('');
      if (!sites.some(s => s.id === place.site_id && s.active)) throw new Error('Selecciona una sede activa.');
      const body = workerBody(place, areas.data, worker ? undefined : person);
      if (!worker && !users.data.some(u => u.id === person && u.active)) throw new Error('Selecciona una identidad activa.');
      setBusy(true);
      await saveWorker(body, worker?.id);
      saved(worker ? 'Asignación actualizada.' : 'Trabajador asignado.');
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  return <Modal title={worker ? 'Modificar asignación' : 'Asignar trabajador'} onClose={() => !busy && close()}>
    <form onSubmit={submit}>
      <div className="modal-body">
        <Notice message={error} /><Feedback query={users} /><Feedback query={areas} />
        <fieldset disabled={busy} className="participation-fields">
          {worker ? <strong>{fullName(worker)}</strong> :
            <Picker label="Identidad" value={person} rows={users.data.filter(u => u.active)}
              name={u => fullName(u) + ' · #' + u.id} onChange={setPerson} />}
          <LocationFields value={place} change={setPlace} sites={sites.filter(s => s.active)}
            areas={areas.data.filter(a => a.active)} />
        </fieldset>
      </div>
      <div className="modal-actions">
        <button className="button secondary" type="button" disabled={busy} onClick={close}>Cancelar</button>
        <button className="button primary" disabled={busy || areas.loading || users.loading}>Guardar asignación</button>
      </div>
    </form>
  </Modal>;
}

export function WorkersPage() {
  const [page, setPage] = useState(1);
  const [place, setPlace] = useState(blank);
  const [search, setSearch] = useState('');
  const [input, setInput] = useState('');
  const [editing, setEditing] = useState<Worker | null>();
  const [message, setMessage] = useState('');
  const sites = useRows<Site>('/sites');
  const areas = useRows<Area>(areasOf(place.site_id));
  const list = usePaged<Worker>(workerPath(place, search, page));
  return <>
    <div className="page-heading"><div><p className="eyebrow">ORGANIZACIÓN</p><h1>Trabajadores</h1></div>
      <button className="button primary" disabled={!sites.data.length} onClick={() => { setMessage(''); setEditing(null); }}>Asignar trabajador</button>
    </div>
    <Notice message={message} kind="success" />
    <section className="panel">
      <Feedback query={sites} /><Feedback query={areas} />
      <form className="participation-fields" onSubmit={e => { e.preventDefault(); setPage(1); setSearch(input); }}>
        <label className="field">Buscar trabajador<input type="search" maxLength={160} value={input} onChange={e => setInput(e.target.value)} /></label>
        <LocationFields filter value={place} sites={sites.data} areas={areas.data}
          change={next => { setPage(1); setPlace(next); }} />
        <button className="button secondary">Buscar</button>
      </form>
      <Feedback query={list} />
      {!list.loading && !list.error && (list.data.length ? <div className="table-scroll"><table>
        <thead><tr><th>Trabajador</th><th>Sede</th><th>Área</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>{list.data.map(w => <tr key={w.id}><td>{fullName(w)}</td><td>{w.site_name}</td><td>{w.area_name}</td>
          <td>{w.active ? 'Activo' : 'Inactivo'}</td><td><button className="button secondary small" disabled={!w.active || !sites.data.length}
            onClick={() => { setMessage(''); setEditing(w); }}>Modificar</button></td></tr>)}</tbody>
      </table></div> : <EmptyState title="Sin trabajadores" description="Revisa los filtros o asigna una identidad existente." />)}
      {!list.error && <Pagination meta={list.meta} onPage={setPage} />}
    </section>
    {editing !== undefined && <Assignment worker={editing} sites={sites.data} close={() => setEditing(undefined)}
      saved={text => { setMessage(text); setEditing(undefined); list.reload(); }} />}
  </>;
}
