import express from 'express';
import { createApp } from './app.js';
import { connectDatabase } from './database.js';
import { seedIfEmpty } from './sample.js';

const development = process.argv.includes('--dev');
const ephemeral = process.argv.includes('--test-db');
const port = Number(process.env.PORT || 4000);
const { db, close } = await connectDatabase({ development, ephemeral });
const app = createApp(db);
let vite;

if (ephemeral || (development && !process.env.MONGODB_URI)) await seedIfEmpty(db);
if (development) {
  const { createServer } = await import('vite');
  vite = await createServer({ server: { middlewareMode: true, hmr: false } });
  app.use(vite.middlewares);
} else {
  app.use(express.static('dist'));
}

const server = app.listen(port, '127.0.0.1', async error => {
  if (error) {
    console.error('Unable to start Relay:', error.code);
    await shutdown();
    process.exitCode = 1;
  } else {
    console.log('Relay running at http://127.0.0.1:' + port);
  }
});

async function shutdown() {
  server.close();
  await vite?.close();
  await close();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
