import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { connectDatabase } from '../server/database.js';
import { seedIfEmpty } from '../server/sample.js';

let database, api, incidents;
const report = {
  title: '  Queue stalled  ', service: 'Workers', severity: 'High', description: 'Jobs waiting',
};

before(async () => {
  database = await connectDatabase({ ephemeral: true });
  incidents = database.db.collection('incidents');
  api = request(createApp(database.db));
});
after(async () => database?.close());

test('persistent records survive restart and remain isolated from an ephemeral database', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'relay-restart-'));
  t.after(() => rm(directory, { recursive: true, force: true, maxRetries: 3 }));
  const options = { development: true, directory };
  const first = await connectDatabase(options);
  let initial;
  try {
    await seedIfEmpty(first.db);
    const app = request(createApp(first.db));
    await app.post('/api/incidents').send(report).expect(201);
    initial = (await app.get('/api/incidents').expect(200)).body;
    assert.equal(initial.length, 16);
  } finally {
    await first.close();
  }

  // A test run between development sessions must neither read nor alter the saved data.
  const temporary = await connectDatabase({ ephemeral: true });
  try {
    const app = request(createApp(temporary.db));
    await app.get('/api/incidents').expect(200, []);
    const { body } = await app.post('/api/incidents').send({ ...report, title: 'Test only' }).expect(201);
    assert.equal(body._id, 1);
    await app.get('/api/incidents').expect(200, [body]);
  } finally {
    await temporary.close();
  }

  const second = await connectDatabase(options);
  try {
    assert.equal(await seedIfEmpty(second.db), false);
    await request(createApp(second.db)).get('/api/incidents').expect(200, initial);
  } finally {
    await second.close();
  }
});

test('fresh database starts empty and simultaneous reports get unique IDs', async () => {
  await api.get('/api/incidents').expect(200, []);
  const responses = await Promise.all([1, 2, 3].map(() =>
    api.post('/api/incidents').send(report).expect(201)
  ));
  assert.deepEqual(responses.map(r => r.body._id).sort(), [1, 2, 3]);
  const { body, headers } = responses[0];
  assert.equal(headers.location, '/api/incidents/' + body._id);
  assert.equal(body.title, 'Queue stalled');
  assert.equal(body.status, 'Investigating');
  await api.get(headers.location).expect(200, body);
  assert.equal(await seedIfEmpty(database.db), false);
});

test('rejects invalid input, unexpected keys, bad JSON and excessive payloads', async () => {
  const count = await incidents.countDocuments();
  for (const fields of [{ title: '   ' }, { service: {} }, { severity: 'Unknown' },
    { status: 'Resolved' }, { version: 1 }, { description: 'x'.repeat(1501) }]) {
    const { body } = await api.post('/api/incidents').send({ ...report, ...fields }).expect(400);
    assert.ok(body.error);
  }
  await api.post('/api/incidents').send('abc').expect(415);
  await api.post('/api/incidents').type('json').send('{').expect(400);
  await api.post('/api/incidents').send({ description: 'x'.repeat(30000) }).expect(413);
  assert.equal(await incidents.countDocuments(), count);
});

test('invalid IDs, unknown routes and missing records have distinct responses', async () => {
  await api.get('/api/incidents/invalid').expect(400);
  await api.get('/api/incidents/999').expect(404);
  await api.get('/api/other').expect(404);
});

test('notes preserve descriptions, status changes persist and incidents can reopen', async () => {
  const { headers: { location }, body } = await api.post('/api/incidents').send(report).expect(201);
  for (const fields of [{}, { note: '  ' }, { status: 'Closed' }, { history: [] }]) {
    await api.patch(location).send({ version: 1, ...fields }).expect(400);
  }
  await api.patch(location).send({ version: 1, note: '  Retry queued  ' }).expect(200);
  const stored = await incidents.findOne({ _id: body._id });
  assert.equal(stored.description, report.description);
  assert.equal(stored.history.at(-1).note, 'Retry queued');
  await api.patch(location).send({ version: 2, status: 'Resolved', severity: 'Low' }).expect(200);
  const reopened = await api.patch(location).send({ version: 3, status: 'Investigating' }).expect(200);
  assert.equal(reopened.body.history.length, 4);
  assert.equal(reopened.body.severity, 'Low');
  assert.equal(reopened.body.status, 'Investigating');
  await api.get(location).expect(200, reopened.body);
  const list = await api.get('/api/incidents').expect(200);
  assert.equal(list.body[0]._id, body._id);
});

test('an omitted description survives a note, while an explicit empty string clears it', async () => {
  const { headers: { location }, body } = await api.post('/api/incidents').send(report).expect(201);
  await api.patch(location).send({ version: 1, status: body.status, note: 'Checking workers' }).expect(200);
  const read = () => incidents.findOne({ _id: body._id });
  assert.equal((await read()).description, report.description);

  await api.patch(location).send({ version: 2, description: '' }).expect(200);
  const cleared = await read();
  assert.equal(cleared.description, '');
  assert.equal(cleared.history.at(-2).note, 'Checking workers');
  assert.equal(cleared.history.at(-1).summary, 'Description edited');
});

test('null leaves the incident untouched while whitespace clears its description', async () => {
  const { headers: { location }, body } = await api.post('/api/incidents').send(report).expect(201);
  const read = () => incidents.findOne({ _id: body._id });
  const before = await read();
  await api.patch(location).send({ version: 1, description: null, note: 'Invalid edit' }).expect(400);
  assert.deepEqual(await read(), before);

  await api.patch(location).send({ version: 1, description: '  \t ' }).expect(200);
  const after = await read();
  assert.equal(after.description, '');
  assert.equal(after.version, 2);
  assert.equal(after.history.length, 2);
});

test('concurrent edits have one winner and stale deletes are rejected', async () => {
  const { headers: { location }, body } = await api.post('/api/incidents').send(report);
  const results = await Promise.all(['First', 'Second'].map(note =>
    api.patch(location).send({ version: 1, note })
  ));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  assert.equal((await incidents.findOne({ _id: body._id })).history.length, 2);
  await api.delete(location).send({ version: 1 }).expect(409);
  await api.delete(location).send({ version: 2 }).expect(204);
  await api.get(location).expect(404);
  assert.equal(await incidents.findOne({ _id: body._id }), null);
});

test('PATCH and DELETE competing for the same version cannot both succeed', async () => {
  const { headers: { location }, body } = await api.post('/api/incidents').send(report).expect(201);
  const [edit, removal] = await Promise.all([
    api.patch(location).send({ version: 1, note: 'Retry complete' }),
    api.delete(location).send({ version: 1 }),
  ]);
  const stored = await incidents.findOne({ _id: body._id });
  if (removal.status === 204) {
    // A delete before the initial read yields 404, one before the conditional write yields 409.
    assert.ok([404, 409].includes(edit.status));
    assert.equal(stored, null);
  } else {
    assert.equal(edit.status, 200);
    assert.equal(removal.status, 409);
    assert.equal(stored.version, 2);
    assert.equal(stored.history.length, 2);
    assert.equal(stored.history.at(-1).note, 'Retry complete');
  }
});
