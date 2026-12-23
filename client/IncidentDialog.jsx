import { useEffect, useRef, useState } from 'react';
import { Pencil, Trash2, X } from 'lucide-react';
import { incidentCode, incidentSchema, severities, statuses, updateSchema } from '../shared/incident.js';
import { request } from './api.js';
import { Service, Severity, Status } from './display.jsx';

function Fields({ incident, services }) {
  return <>
    <label>Incident title
      <input name="title" required minLength="4" maxLength="100" defaultValue={incident?.title}
        placeholder="e.g. Checkout requests timing out" />
    </label>
    <div className="pair">
      <label>Service
        <input name="service" list="services" required minLength="2" maxLength="40"
          placeholder="e.g. Payments" defaultValue={incident?.service} />
        <datalist id="services">{services.map(name => <option key={name} value={name} />)}</datalist>
      </label>
      <label>Severity
        <select name="severity" defaultValue={incident?.severity ?? 'Medium'}>
          {severities.map(level => <option key={level}>{level}</option>)}
        </select>
      </label>
    </div>
    <label>Description (optional)
      <textarea name="description" defaultValue={incident?.description} maxLength="1500" rows="4"
        placeholder="What happened? Who is affected?" />
    </label>
  </>;
}

function Details({ incident }) {
  return <>
    <div className="metadata">
      <Service name={incident.service} /><Severity value={incident.severity} /><Status value={incident.status} />
    </div>
    {incident.description && <p className="description">{incident.description}</p>}
    <label>Status
      <select name="status" defaultValue={incident.status}>
        {statuses.map(status => <option key={status}>{status}</option>)}
      </select>
    </label>
    <label>Update note
      <textarea name="note" maxLength="1000" rows="3" placeholder="Add findings or next steps..." />
    </label>
    <h3>Incident timeline</h3>
    <ol className="timeline">
      {incident.history.slice().reverse().map((item, index) => <li key={index} className={item.status}>
        <b>{item.summary}</b>
        {item.note && <p>{item.note}</p>}
        <time>{new Date(item.at).toLocaleString()}</time>
      </li>)}
    </ol>
  </>;
}

export default function IncidentDialog({ incident, services, close, saved }) {
  const ref = useRef(null);
  const [mode, setMode] = useState(incident ? 'detail' : 'create');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const detail = mode === 'detail';
  const deleting = mode === 'delete';
  const heading = { create: 'New incident', edit: 'Edit incident', detail: incident?.title, delete: 'Delete incident?' };
  const action = { create: 'Create incident', edit: 'Save changes', detail: 'Post update', delete: 'Delete incident' };

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function switchMode(next) {
    setError('');
    setMode(next);
  }

  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (incident) data.version = incident.version;
    const schema = incident ? updateSchema : incidentSchema;
    const result = schema.safeParse(data);
    if (!result.success) return setError(result.error.issues[0].message);
    setBusy(true);
    try {
      const path = incident ? '/' + incident._id : '';
      const response = await request(path, deleting ? 'DELETE' : incident ? 'PATCH' : 'POST', result.data);
      saved(response, incident?._id);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={e => {
    e.preventDefault();
    if (!busy) close();
  }}>
    <form onSubmit={submit}>
      <div className="dialog-header">
        <div>{incident && <small>{incidentCode(incident._id)}</small>}<h2 id="dialog-title">{heading[mode]}</h2></div>
        <button type="button" className="icon" disabled={busy} aria-label="Close" onClick={close}><X size={19} /></button>
      </div>
      <div className="fields" key={mode}>
        {deleting ? <p>This permanently deletes “{incident.title}” and its entire timeline.</p>
          : detail ? <Details incident={incident} /> : <Fields incident={incident} services={services} />}
      </div>
      {error && <div role="alert">{error}</div>}
      <div className="actions">
        {detail && <>
          <button type="button" className="icon danger" aria-label="Delete" disabled={busy} onClick={() => switchMode('delete')}><Trash2 size={17} /></button>
          <button type="button" className="link" disabled={busy} onClick={() => switchMode('edit')}><Pencil size={15} />Edit</button>
        </>}
        <button type="button" className="secondary" disabled={busy}
          onClick={() => (detail || !incident) ? close() : switchMode('detail')}>Cancel</button>
        <button disabled={busy} className={deleting ? 'primary destructive' : 'primary'}>{busy ? 'Saving…' : action[mode]}</button>
      </div>
    </form>
  </dialog>;
}
