import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { History, Layers, Plus, RefreshCw, CheckCircle2 } from 'lucide-react';
import '@fontsource-variable/dm-sans';
import './styles.css';
import { request } from './api.js';
import { Board, ActivityLog } from './Board.jsx';
import IncidentDialog from './IncidentDialog.jsx';

function App() {
  const [incidents, setIncidents] = useState(null);
  const [activity, setActivity] = useState(false);
  const [editor, setEditor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [boardKey, setBoardKey] = useState(0);

  async function refresh() {
    setLoading(true);
    setError('');
    try {
      setIncidents(await request());
      setNow(Date.now());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  function open(incident) {
    if (!loading) setEditor({ incident });
  }

  function saved(updated, previousId) {
    const next = incidents.filter(i => i._id !== previousId);
    if (updated) next.unshift(updated);
    if (!previousId) setBoardKey(key => key + 1);
    setIncidents(next);
    setNow(Date.now());
    setEditor(null);
    setNotice(!updated ? 'Incident deleted' : previousId ? 'Incident updated' : 'Incident created');
  }

  return <>
    <header>
      <div className="wrap bar">
        <div className="brand"><img src="/relay.svg" width="34" alt="" />Relay</div>
        <nav aria-label="Workspace">
          <button aria-current={!activity ? 'page' : undefined} onClick={() => setActivity(false)}>
            <Layers size={17} />Incidents
          </button>
          <button aria-current={activity ? 'page' : undefined} onClick={() => setActivity(true)}>
            <History size={17} />Activity
          </button>
        </nav>
        <div className={'connection ' + (error ? 'offline' : '')}>
          <i />{loading ? 'Syncing' : error ? 'Sync failed' : 'Connected'}
        </div>
        <div className="avatar" aria-label="Local workspace">AK</div>
      </div>
    </header>
    <main className="wrap">
      <div className="intro">
        <div>
          <h1>{activity ? 'Activity' : 'Incidents'}</h1>
          <p>{activity ? 'Review updates across all incidents.' : 'Track and manage incidents across your services.'}</p>
        </div>
        <div className="controls">
          <button className="secondary refresh" title="Refresh incidents" aria-label="Refresh incidents"
            disabled={loading} onClick={refresh}><RefreshCw size={16} /></button>
          <button className="primary" disabled={!incidents || loading} onClick={() => open(null)}>
            <Plus size={18} />New incident
          </button>
        </div>
      </div>
      {error && <div role="alert">{error} <button className="link" onClick={refresh}>Retry</button></div>}
      {!incidents && loading && <p role="status">Loading incidents…</p>}
      {incidents && (activity ? <ActivityLog incidents={incidents} now={now} open={open} /> :
        <Board key={boardKey} incidents={incidents} now={now} open={open} />)}
    </main>
    {editor && <IncidentDialog incident={editor.incident} saved={saved} close={() => setEditor(null)}
      services={[...new Set(incidents.map(i => i.service))].sort()} />}
    {notice && <div className="toast" role="status"><CheckCircle2 size={18} />{notice}</div>}
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
