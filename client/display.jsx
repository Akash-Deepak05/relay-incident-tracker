import { Activity, CircleCheck, LoaderCircle, ScanSearch, Boxes, Database,
  CreditCard, Bell, LockKeyhole, HardDrive, Network, Webhook, ChartColumn,
  Globe, Mail, Search, Server } from 'lucide-react';
import { severities, statuses } from '../shared/incident.js';

const states = {
  All: Activity, Investigating: ScanSearch, Mitigating: LoaderCircle, Resolved: CircleCheck,
};
const services = {
  'API Gateway': Network, Payments: CreditCard, Notifications: Bell, Database,
  Authentication: LockKeyhole, Storage: HardDrive, Webhooks: Webhook, Analytics: ChartColumn,
  'Edge Proxy': Globe, Billing: Mail, Search, Inventory: Boxes,
};

export function Service({ name }) {
  const Icon = services[name] || Server;
  return <span className="service"><Icon size={16} />{name}</span>;
}

export function Status({ value }) {
  const Icon = states[value];
  return <span className={'badge ' + value}><Icon size={14} />{value}</span>;
}

export function Severity({ value }) {
  const level = severities.length - severities.indexOf(value);
  return <span className={'severity ' + value}>
    <span aria-hidden="true">{[1, 2, 3, 4].map(n =>
      <i key={n} style={{ height: 3 * n + 1, opacity: n <= level ? 1 : 0.19 }} />
    )}</span>{value}
  </span>;
}

export function Time({ date, now }) {
  const minutes = Math.floor((now - Date.parse(date)) / 60000);
  const label = minutes < 1 ? 'Just now' : minutes < 60 ? minutes + ' min ago'
    : minutes < 1440 ? Math.floor(minutes / 60) + ' hr ago'
    : Math.floor(minutes / 1440) + 'd ago';
  return <time dateTime={date} title={new Date(date).toLocaleString()}>{label}</time>;
}

// Sample the last recorded status at 12-hour intervals over the past week.
function trend(incidents, status, now) {
  return Array.from({ length: 15 }, (_, index) => {
    const cutoff = now - (14 - index) * 12 * 3600000;
    return incidents.filter(incident => {
      const event = incident.history.findLast(item => Date.parse(item.at) <= cutoff);
      return event && (status === 'All' || event.status === status);
    }).length;
  });
}

function Sparkline({ values, id }) {
  const max = Math.max(1, ...values);
  const points = values.map((n, i) => [i * 8, 34 - 30 * n / max]);
  let path = 'M' + points[0];
  points.slice(1).forEach(([x, y], i) => {
    const mid = x - 4;
    path += ' C' + [mid, points[i][1], mid, y, x, y];
  });
  return <svg viewBox="-2 0 118 42" aria-hidden="true" className="spark">
    <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
      <stop stopColor="currentColor" stopOpacity=".21" />
      <stop offset="1" stopColor="currentColor" stopOpacity="0" />
    </linearGradient></defs>
    <path d={path + ' L112 42 H0Z'} fill={'url(#' + id + ')'} />
    <path d={path} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
  </svg>;
}

export function Overview({ incidents, now, status, select }) {
  return <section aria-label="Incident counts" className="overview">
    {['All', ...statuses].map(name => {
      const Icon = states[name];
      const label = name === 'All' ? 'Total incidents' : name;
      const count = name === 'All' ? incidents.length : incidents.filter(i => i.status === name).length;
      const value = name === 'All' ? '' : name;
      return <button key={name} className={'stat ' + name} onClick={() => select(value)}
        title={label + ' · Trend over the last 7 days'} aria-pressed={value === status}>
        <span className="stat-heading"><span><Icon size={17} /></span>{label}</span>
        <strong>{count}</strong>
        <Sparkline id={name} values={trend(incidents, name, now)} />
      </button>;
    })}
  </section>;
}
