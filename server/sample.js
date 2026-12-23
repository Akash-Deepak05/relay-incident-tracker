import { createIncident } from './incidents.js';
import { incidentSchema } from '../shared/incident.js';

// Minutes since last update. Older samples come first so recent reports have higher IDs.
const samples = [
  [9170, 'Search indexing delay', 'Search', 'Low', 'Resolved', 'The catalog index fell behind the primary database.'],
  [8050, 'Slow dashboard queries', 'Analytics', 'Medium', 'Resolved', 'Dashboard queries exceeded two seconds for larger teams.'],
  [7360, 'TLS certificate renewal failed', 'Edge Proxy', 'High', 'Resolved', 'Automated renewal failed for an edge endpoint.'],
  [6130, 'Stale product availability', 'Inventory', 'Medium', 'Resolved', 'Product availability did not reflect recent purchases.'],
  [4920, 'Missing invoice attachments', 'Billing', 'Low', 'Investigating', 'Several invoice emails arrived without a PDF.'],
  [3620, 'Worker memory usage spike', 'Background Jobs', 'High', 'Resolved', 'The export worker repeatedly hit its memory limit.'],
  [2950, 'Intermittent webhook failures', 'Webhooks', 'Medium', 'Mitigating', 'Some outgoing webhook deliveries return a 502 response.'],
  [2090, 'Delayed analytics events', 'Analytics', 'Low', 'Resolved', 'The event pipeline fell behind during a bulk import.'],
  [1540, 'Database connection pool exhausted', 'Database', 'Critical', 'Resolved', 'Connections were held after requests completed.'],
  [615, 'Image uploads timing out', 'Storage', 'Medium', 'Investigating', 'Uploads over 10 MB are timing out on mobile connections.'],
  [322, 'Scheduled backups running late', 'Database', 'Low', 'Resolved', 'The nightly snapshot started outside its maintenance window.'],
  [138, 'Elevated login failure rate', 'Authentication', 'High', 'Mitigating', 'Some users cannot sign in after a session expires.'],
  [56, 'Delayed email notifications', 'Notifications', 'Medium', 'Investigating', 'Confirmation emails are arriving up to 15 minutes late.'],
  [18, 'Payment processing failures', 'Payments', 'High', 'Mitigating', 'Card authorization requests intermittently time out.'],
  [4, 'Elevated API latency', 'API Gateway', 'Critical', 'Investigating', 'The 95th percentile response time has risen from 180 ms to 2.4 s on checkout requests.'],
];

export async function seedIfEmpty(db) {
  if (await db.collection('counters').findOne({ _id: 'incidents' }) ||
      await db.collection('incidents').findOne()) return false;
  const now = Date.now();
  for (const [minutes, title, service, severity, status, description] of samples) {
    const updatedAt = new Date(now - minutes * 60000);
    const resolved = status === 'Resolved';
    const start = new Date(+updatedAt - (resolved ? 5400000 : 900000));
    const fields = incidentSchema.parse({ title, service, severity, description });
    const incident = await createIncident(db, fields, start);
    const event = status === 'Investigating'
      ? { at: updatedAt, status, summary: 'Note added', note: 'Reviewing recent deployments and service logs.' }
      : { at: updatedAt, status, summary: 'Status changed from Investigating to ' + status,
          note: resolved ? 'Metrics have returned to normal.' : 'Rolling back the latest release and monitoring recovery.' };
    await db.collection('incidents').updateOne({ _id: incident._id }, {
      $set: { updatedAt, status, version: 2 }, $push: { history: event },
    });
  }
  return true;
}
