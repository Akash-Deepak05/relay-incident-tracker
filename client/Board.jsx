import { useState } from 'react';
import { ArrowDownWideNarrow, ChevronDown, ChevronRight, ChevronLeft, ListFilter, Search, SlidersHorizontal, X } from 'lucide-react';
import { incidentCode, statuses, severities } from '../shared/incident.js';
import { Overview, Service, Severity, Status, Time } from './display.jsx';

function Filter({ icon: Icon, label, value, options, onChange }) {
  return <label className={'filter ' + (value && label !== 'Sort' ? 'selected' : '')}>
    <Icon size={16} />{value || label}<ChevronDown size={14} />
    <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
      {label !== 'Sort' && <option value="">All {label === 'Status' ? 'statuses' : 'severities'}</option>}
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
  </label>;
}

const perPage = 7;

export function Board({ incidents, now, open }) {
  const [query, setQuery] = useState('');
  const [severity, setSeverity] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('Last updated');
  const [page, setPage] = useState(1);

  function change(setter) {
    return value => { setter(value); setPage(1); };
  }

  function clear() {
    setQuery('');
    setSeverity('');
    setStatus('');
    setPage(1);
  }

  const search = query.trim().toLowerCase();
  const results = incidents.filter(i =>
    (!status || i.status === status) && (!severity || i.severity === severity) &&
    [i.title, incidentCode(i._id), i.service].some(value => value.toLowerCase().includes(search))
  );
  if (sort === 'Newest first') results.sort((a, b) => b._id - a._id);
  if (sort === 'Severity first') results.sort((a, b) => severities.indexOf(a.severity) - severities.indexOf(b.severity));

  const pages = Math.max(1, Math.ceil(results.length / perPage));
  const current = Math.min(page, pages);
  const start = (current - 1) * perPage;
  const filtered = status || severity || query;

  return <>
    <Overview incidents={incidents} status={status} select={change(setStatus)} now={now} />
    <section className="panel" aria-label="Incident list">
      <div className="tools">
        <label className="search">
          <Search size={17} />
          <input type="search" placeholder="Search incidents..." aria-label="Search incidents"
            value={query} onChange={e => change(setQuery)(e.target.value)} />
        </label>
        <Filter icon={SlidersHorizontal} label="Severity" value={severity} options={severities} onChange={change(setSeverity)} />
        <Filter icon={ListFilter} label="Status" value={status} options={statuses} onChange={change(setStatus)} />
        {filtered && <button className="link" onClick={clear}><X size={15} />Clear</button>}
        <Filter icon={ArrowDownWideNarrow} label="Sort" value={sort}
          options={['Last updated', 'Newest first', 'Severity first']} onChange={change(setSort)} />
      </div>
      <div className="row headings" aria-hidden="true">
        <span>Incident</span><span>Service</span><span>Severity</span><span>Status</span><span>Updated</span>
      </div>
      {results.slice(start, start + perPage).map(i =>
        <button key={i._id} className="row record" onClick={() => open(i)}>
          <span className="subject"><b>{i.title}</b><small>{incidentCode(i._id)}</small></span>
          <Service name={i.service} /><Severity value={i.severity} /><Status value={i.status} />
          <Time date={i.updatedAt} now={now} /><ChevronRight className="arrow" size={17} />
        </button>
      )}
      {!results.length ? <div className="empty">
        <Search size={25} />
        <h3>{filtered ? 'No matching incidents' : 'No incidents yet'}</h3>
        {filtered ? <button className="link" onClick={clear}>Clear filters</button> :
          <button className="link" onClick={() => open(null)}>Report the first incident</button>}
      </div> : <footer>
        <span>Showing {start + 1}–{Math.min(start + perPage, results.length)} of {results.length} incidents</span>
        <div className="pages">
          <button disabled={current === 1} aria-label="Previous page" onClick={() => setPage(current - 1)}><ChevronLeft size={16} /></button>
          <span>{current} / {pages}</span>
          <button disabled={current === pages} aria-label="Next page" onClick={() => setPage(current + 1)}><ChevronRight size={16} /></button>
        </div>
      </footer>}
    </section>
  </>;
}

export function ActivityLog({ incidents, open, now }) {
  const events = incidents.flatMap(incident => incident.history.map((event, index) => ({
    ...event, incident, index,
  }))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return <section className="panel">
    {!events.length && <p className="empty">Activity will appear here after the first report.</p>}
    {events.map(({ incident, at, summary, note, status, index }) =>
      <button key={incident._id + '-' + index} className="event" onClick={() => open(incident)}>
        <Status value={status} />
        <span><b>{incidentCode(incident._id)} · {incident.title}</b>
          <span>{summary}</span>{note && <span>{note}</span>}
        </span>
        <Time date={at} now={now} /><ChevronRight size={16} />
      </button>)}
  </section>;
}
