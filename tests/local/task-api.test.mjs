import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const { url } = JSON.parse(await readFile('public/runtime-config.json', 'utf8'));
const base = url + '/functions/v1/task-api/tasks';
const workspaceOrigin = 'http://127.0.0.1:4200';

async function request(path, { method = 'GET', body, origin = workspaceOrigin } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      'X-Time-Zone': 'Europe/Vienna',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
}

test('single-user task workflow and restricted database access', async t => {
  assert.equal((await request('')).status, 200);
  assert.equal((await request('', { origin: 'https://other.example' })).status, 403);
  const direct = await fetch(url + '/rest/v1/tasks?select=id');
  assert.ok([401, 403].includes(direct.status));
  const title = 'TAX ' + randomUUID();
  const add = body => request('', { method: 'POST', body });
  assert.equal((await add({ title: '  ' })).status, 400);
  assert.equal((await add({ title: 'Invalid date', dueDate: '2026-02-29' })).status, 400);
  const create = await add({ title: '  ' + title + '  ' });
  assert.equal(create.status, 201);
  const id = create.data.id;
  const path = '/' + id;
  t.after(() => request(path, { method: 'DELETE' }));
  assert.equal(create.data.title, title);
  assert.equal(create.data.importance, 'MEDIUM');
  assert.equal(create.data.status, 'OPEN');
  assert.equal(create.data.suggestedPriority, 'LOW');

  const patch = body => request(path, { method: 'PATCH', body });
  assert.equal((await patch({ manualPriority: 'MEDIUM' })).data.effectivePriority, 'MEDIUM');
  assert.equal((await patch({ title: '' })).status, 400);
  assert.equal((await request(path)).data.title, title);
  const edit = await patch({ description: 'Collect receipts', importance: 'HIGH', dueDate: '2000-01-01' });
  assert.equal(edit.data.overdue, true);
  assert.equal(edit.data.manualPriority, 'MEDIUM');
  assert.equal(edit.data.effectivePriority, 'MEDIUM');
  assert.equal(edit.data.score, 80);
  const reset = await patch({ manualPriority: null });
  assert.equal(reset.data.manualPriority, null);
  assert.equal(reset.data.effectivePriority, 'HIGH');
  assert.equal((await request('?status=OPEN&priority=HIGH&q=' + title.toLowerCase())).data.items[0].id, id);
  assert.deepEqual((await request('?status=OPEN&priority=LOW&q=' + title.toLowerCase())).data.items, []);

  const complete = () => request(path + '/complete', { method: 'POST' });
  const completion = await complete();
  assert.ok(completion.data.completedAt);
  assert.equal((await complete()).data.completedAt, completion.data.completedAt);
  assert.deepEqual((await request('?q=' + title)).data.items, []);
  assert.equal((await request('?status=DONE&q=' + title)).data.items[0].id, id);
  assert.equal((await request(path + '/reopen', { method: 'POST' })).data.status, 'OPEN');

  assert.equal((await request(path, { method: 'DELETE' })).status, 204);
  assert.equal((await request(path)).status, 404);
  assert.deepEqual((await request('?status=ALL&q=' + title)).data.items, []);
});

async function createFixture(t, title, fields = {}) {
  const created = await request('', { method: 'POST', body: { title, ...fields } });
  assert.equal(created.status, 201);
  const path = '/' + created.data.id;
  t.after(async () => {
    assert.equal((await request(path, { method: 'DELETE' })).status, 204);
  });
  return path;
}

test('AC-06.3 rejects a mixed valid/invalid edit without persisting any fields', async t => {
  const title = randomUUID();
  const path = await createFixture(t, title, { description: 'Original' });
  const result = await request(path, {
    method: 'PATCH', body: { title: '  ', description: 'Changed', importance: 'HIGH' },
  });
  assert.equal(result.status, 400);
  assert.equal(result.data.error.code, 'VALIDATION_ERROR');
  assert.equal(result.data.error.field, 'title');
  const saved = await request(path);
  assert.equal(saved.status, 200);
  assert.equal(saved.data.title, title);
  assert.equal(saved.data.description, 'Original');
  assert.equal(saved.data.importance, 'MEDIUM');
});

test('AC-03.1, AC-05.1–2 restore sorted position after completion retries and undo', async t => {
  const prefix = randomUUID();
  const low = prefix + ' read';
  const high = prefix + ' submit';
  await createFixture(t, low, { importance: 'LOW' });
  const path = await createFixture(t, high, { importance: 'HIGH', dueDate: '2000-01-01' });
  async function titles(status = 'OPEN') {
    const list = await request('?q=' + prefix + '&status=' + status);
    assert.equal(list.status, 200);
    return list.data.items.map(task => task.title);
  }
  assert.deepEqual(await titles(), [high, low]);
  const first = await request(path + '/complete', { method: 'POST' });
  assert.equal(first.status, 200);
  assert.ok(first.data.completedAt);
  const retry = await request(path + '/COMPLETE', { method: 'POST' });
  assert.equal(retry.status, 200);
  assert.equal(retry.data.completedAt, first.data.completedAt);
  assert.deepEqual(await titles(), [low]);
  assert.deepEqual(await titles('DONE'), [high]);
  const undo = await request(path + '/reopen', { method: 'POST' });
  assert.equal(undo.status, 200);
  assert.equal(undo.data.completedAt, null);
  assert.deepEqual(await titles(), [high, low]);
});
