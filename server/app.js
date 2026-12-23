import express from 'express';
import { ZodError } from 'zod';
import { incidentRoutes } from './incidents.js';

export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.method !== 'GET' && !req.is('application/json')) {
      return res.status(415).json({ error: 'Use an application/json body.' });
    }
    next();
  }, express.json({ limit: '24kb' }));
  app.use('/api/incidents', incidentRoutes(db));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route.' }));
  app.use((error, req, res, next) => {
    if (error instanceof ZodError) {
      const issue = error.issues[0];
      const prefix = issue.path.length ? issue.path.join('.') + ' – ' : '';
      return res.status(400).json({ error: prefix + issue.message });
    }
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON.' });
    }
    if (error.status === 413) return res.status(413).json({ error: 'Request too large.' });
    console.error('API request failed:', error.name);
    res.status(500).json({ error: 'Unable to complete the request. Please try again.' });
  });
  return app;
}
