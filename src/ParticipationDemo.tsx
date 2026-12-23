import { useState } from 'react';
import { attendanceBody, enrollmentBody } from './participation';

const people = [{ id: 4, name: 'Persona ficticia A' }, { id: 5, name: 'Persona ficticia B' }];

export function ParticipationDemo() {
  const [person, setPerson] = useState(0);
  const [member, setMember] = useState(0);
  const [status, setStatus] = useState('');
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');

  function enroll() {
    try {
      const body = enrollmentBody(person, member ? [member] : [], member ? 0 : 1);
      setMember(body.participant_id);
      setError('');
    } catch (e) { setError((e as Error).message); }
  }

  function record() {
    try {
      const body = attendanceBody([{ enrollment_id: 21, status }], [21]);
      setSaved(body.records[0].status);
      setError('');
    } catch (e) { setError((e as Error).message); }
  }

  return <section className="panel" aria-label="Simulación de participación">
    <h2>Simulación · Taller ficticio de inducción</h2>
    <p>Un cupo. Datos ficticios en memoria. Al salir de esta vista se pierden los cambios.</p>
    <div className="filter-bar">
      <select aria-label="Participante ficticio" value={person} onChange={e => setPerson(Number(e.target.value))}>
        <option value="0">Selecciona una persona</option>
        {people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button className="button primary" onClick={enroll}>Inscribir en la simulación</button>
    </div>
    {member > 0 && <>
      <p role="status">Inscripción confirmada · {people.find(p => p.id === member)?.name}</p>
      <div className="filter-bar">
        <select aria-label="Asistencia de la sesión 1" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">Selecciona asistencia</option>
          <option value="presente">Presente</option>
          <option value="ausente">Ausente</option>
          <option value="tardanza">Tardanza</option>
        </select>
        <button className="button primary" onClick={record}>{saved ? 'Corregir marca' : 'Registrar marca'}</button>
      </div>
      {saved && <p role="status">Sesión 1 · {saved}</p>}
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
