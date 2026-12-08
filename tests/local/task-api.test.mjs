import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const { url, key } = JSON.parse(await readFile('public/runtime-config.json', 'utf8'));
const base = url + '/functions/v1/task-api/tasks';
const workspaceOrigin = 'http://127.0.0.1:4200';

async function request(path, { method = 'GET', body, origin = workspaceOrigin } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      apikey: key,
      Origin: origin,
      'Content-Type': 'application/json',
      'X-Time-Zone': 'Europe/Vienna',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
}

test('single-user task workflow and restricted database access', async () => {
  assert.equal((await request('')).status, 200);
  assert.equal((await request('', { origin: 'https://other.example' })).status, 403);
  const direct = await fetch(url + '/rest/v1/tasks?select=id', { headers: { apikey: key } });
  assert.ok([401, 403].includes(direct.status));
  const title = 'TAX ' + randomUUID();
  const add = body => request('', { method: 'POST', body });
  assert.equal((await add({ title: '  ' })).status, 400);
  assert.equal((await add({ title: 'Invalid date', dueDate: '2026-02-29' })).status, 400);
  const create = await add({ title: '  ' + title + '  ' });
  assert.equal(create.status, 201);
  const id = create.data.id;
  const path = '/' + id;
  assert.equal(create.data.title, title);
  assert.equal(create.data.importance, 'MEDIUM');
  assert.equal(create.data.status, 'OPEN');
  assert.equal(create.data.suggestedPriority, 'LOW');

  const patch = body => request(path, { method: 'PATCH', body });
  assert.equal((await patch({ manualPriority: 'HIGH' })).data.effectivePriority, 'HIGH');
  assert.equal((await patch({ title: '' })).status, 400);
  assert.equal((await request(path)).data.title, title);
  const edit = await patch({ description: 'Collect receipts', importance: 'HIGH', dueDate: '2000-01-01' });
  assert.equal(edit.data.overdue, true);
  assert.equal(edit.data.manualPriority, 'HIGH');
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
