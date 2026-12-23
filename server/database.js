import { MongoClient } from 'mongodb';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

export async function connectDatabase({ development = false, ephemeral = false } = {}) {
  let uri = ephemeral ? undefined : process.env.MONGODB_URI;
  let local;
  if (!uri) {
    if (!development && !ephemeral) throw new Error('Set MONGODB_URI or use npm run dev.');
    const { MongoMemoryServer } = await import('mongodb-memory-server-core');
    const instance = {};
    if (!ephemeral) {
      instance.dbPath = resolve('.data');
      await mkdir(instance.dbPath, { recursive: true });
    }
    local = await MongoMemoryServer.create({ instance });
    uri = local.getUri('relay');
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  async function close() {
    await client.close();
    await local?.stop({ doCleanup: ephemeral });
  }

  try {
    await client.connect();
    const db = client.db();
    await db.collection('incidents').createIndex({ updatedAt: -1, _id: -1 });
    return { db, close };
  } catch (error) {
    await close();
    throw error;
  }
}
