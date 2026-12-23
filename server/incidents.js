import { Router } from 'express';
import { incidentSchema, updateSchema, versionSchema, statuses } from '../shared/incident.js';

export async function createIncident(db, fields, now = new Date()) {
  // The counter allocates unique, human-readable IDs even for simultaneous reports.
  const counter = await db.collection('counters').findOneAndUpdate(
    { _id: 'incidents' }, { $inc: { value: 1 } }, { upsert: true, returnDocument: 'after' }
  );
  const incident = {
    _id: counter.value, ...fields, status: statuses[0], version: 1,
    createdAt: now, updatedAt: now,
    history: [{ at: now, summary: 'Incident reported', status: statuses[0] }],
  };
  await db.collection('incidents').insertOne(incident);
  return incident;
}

const missing = { error: 'Incident not found.' };
const conflict = { error: 'This incident changed. Close and refresh before trying again.' };

export function incidentRoutes(db) {
  const router = Router();
  const incidents = db.collection('incidents');

  router.param('id', (req, res, next, id) => {
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
      return res.status(400).json({ error: 'Invalid incident number.' });
    }
    req.incidentId = Number(id);
    next();
  });

  router.get('/', async (req, res) => {
    res.json(await incidents.find().sort({ updatedAt: -1, _id: -1 }).toArray());
  });

  router.get('/:id', async (req, res) => {
    const incident = await incidents.findOne({ _id: req.incidentId });
    if (!incident) return res.status(404).json(missing);
    res.json(incident);
  });

  router.post('/', async (req, res) => {
    const fields = incidentSchema.parse(req.body);
    const incident = await createIncident(db, fields);
    res.status(201).location('/api/incidents/' + incident._id).json(incident);
  });

  router.patch('/:id', async (req, res) => {
    const { version, note, ...fields } = updateSchema.parse(req.body);
    const _id = req.incidentId;
    const current = await incidents.findOne({ _id });
    if (!current) return res.status(404).json(missing);
    if (current.version !== version) return res.status(409).json(conflict);

    const changed = Object.keys(fields).filter(key => fields[key] !== current[key]);
    if (!changed.length && !note) {
      return res.status(400).json({ error: 'Change a field or add a note first.' });
    }

    const at = new Date();
    const summary = changed.map(key => {
      if (key === 'title' || key === 'description') return key + ' edited';
      return key + ' changed from ' + current[key] + ' to ' + fields[key];
    }).join(', ');
    const event = {
      at, summary: summary ? summary[0].toUpperCase() + summary.slice(1) : 'Note added',
      status: fields.status ?? current.status, note: note || '',
    };
    // Match the original version at write time. The timeline and fields change together.
    const updated = await incidents.findOneAndUpdate(
      { _id, version },
      { $set: { ...fields, updatedAt: at }, $inc: { version: 1 }, $push: { history: event } },
      { returnDocument: 'after' }
    );
    if (!updated) return res.status(409).json(conflict);
    res.json(updated);
  });

  router.delete('/:id', async (req, res) => {
    const { version } = versionSchema.parse(req.body);
    const _id = req.incidentId;
    const { deletedCount } = await incidents.deleteOne({ _id, version });
    if (deletedCount) return res.status(204).end();
    if (await incidents.findOne({ _id })) return res.status(409).json(conflict);
    res.status(404).json(missing);
  });

  return router;
}
