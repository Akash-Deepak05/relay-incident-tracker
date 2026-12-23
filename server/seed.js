import { connectDatabase } from './database.js';
import { seedIfEmpty } from './sample.js';

const { db, close } = await connectDatabase();
try {
  console.log(await seedIfEmpty(db) ? 'Added example incidents.' : 'Database already initialized. No changes.');
} finally {
  await close();
}
