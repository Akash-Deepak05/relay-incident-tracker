import express from 'express';
import { createServer as createHttpServer } from 'node:http';
import { createApp } from './app.js';
import { connectDatabase } from './database.js';
import { seedIfEmpty } from './sample.js';

const development = process.argv.includes('--dev');
const ephemeral = process.argv.includes('--test-db');
const port = Number(process.env.PORT || 4000);
const { db, close } = await connectDatabase({ development, ephemeral });
const app = createApp(db);
const server = createHttpServer(app);
let vite;

if (ephemeral || (development && !process.env.MONGODB_URI)) await seedIfEmpty(db);
if (development) {
  const { createServer } = await import('vite');
  // Share Relay's port so multiple development instances can run side by side.
  vite = await createServer({ server: { middlewareMode: true, ws: { server } } });
  app.use(vite.middlewares);
} else {
  app.use(express.static('dist'));
}

server.once('error', async error => {
  console.error('Unable to start Relay:', error.code);
  process.exitCode = 1;
  await shutdown();
});
server.listen(port, '127.0.0.1', () => {
  console.log('Relay running at http://127.0.0.1:' + server.address().port);
});

async function shutdown() {
  server.close();
  await vite?.close();
  await close();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
