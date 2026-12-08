import assert from 'node:assert/strict';
import test from 'node:test';
import { isCalendarDate, patchFields, taskFields } from '../supabase/functions/task-api/input.ts';
import { selectTasks, taskFilters } from '../supabase/functions/task-api/tasks.ts';

const today = '2026-03-07';
const row = (id, fields = {}) => ({
  id,
  title: id,
  description: null,
  due_date: null,
  importance: 'MEDIUM',
  manual_priority: null,
  completed_at: null,
  created_at: '2026-03-01T10:00:00Z',
  updated_at: '2026-03-01T10:00:00Z',
  ...fields,
});
const select = (rows, query = '') => selectTasks(rows, today, taskFilters(new URLSearchParams(query)));

test('create validates required title, limits and date-only input', () => {
  assert.deepEqual(taskFields({ title: '  Invoice  ' }), {
    title: 'Invoice', description: null, due_date: null, importance: 'MEDIUM',
  });
  assert.throws(() => taskFields({ title: ' \t ' }), /title is required/i);
  assert.throws(() => taskFields({ title: 'a'.repeat(201) }), /200 characters/);
  assert.throws(() => taskFields({ title: 'A', description: 'a'.repeat(2001) }), /2,000 characters/);
  assert.throws(() => taskFields({ title: 'A', importance: null }), /importance/);
  assert.throws(() => taskFields({ title: 'A', dueDate: '2026-02-29' }), /calendar date/);
  assert.throws(() => taskFields({ title: 'a\0b' }), /invalid character/);
  assert.throws(() => patchFields({ description: '\uD800' }), /invalid character/);
  assert.equal(taskFields({ title: '📌'.repeat(200) }).title, '📌'.repeat(200));
  assert.equal(isCalendarDate('2028-02-29'), true);
  assert.equal(isCalendarDate('2028-02-29T00:00:00Z'), false);
});

test('partial updates preserve omitted values and can clear optional inputs', () => {
  assert.deepEqual(patchFields({ dueDate: null }), { due_date: null });
  assert.deepEqual(patchFields({ manualPriority: null }), { manual_priority: null });
  assert.deepEqual(patchFields({ title: '  Changed ', ignored: 'x' }), { title: 'Changed' });
  assert.throws(() => patchFields({ title: null }), /title is required/i);
  assert.throws(() => patchFields({ manualPriority: 'URGENT' }), /choose low/i);
  assert.throws(() => patchFields({ user_id: 'other' }), /editable field/i);
});

test('open tasks sort by effective priority, score, deadline and creation time', () => {
  const tasks = [
    row('manual', { manual_priority: 'HIGH' }),
    row('soon', { due_date: '2026-03-09' }),
    row('tomorrow-newer', { due_date: '2026-03-08', created_at: '2026-03-06T09:00:00Z' }),
    row('tomorrow-older', { due_date: '2026-03-08' }),
    row('today', { due_date: today }),
  ];
  assert.deepEqual(select(tasks).map(task => task.id), ['today', 'tomorrow-older', 'tomorrow-newer', 'manual', 'soon']);
});

test('status, manual priority and case-insensitive title search combine', () => {
  const tasks = [
    row('tax-early', { title: 'First Tax', completed_at: '2026-03-04T10:00:00Z', manual_priority: 'HIGH' }),
    row('tax-later', { title: 'Second TAX', completed_at: '2026-03-05T10:00:00Z', manual_priority: 'HIGH' }),
    row('invoice', { title: 'Invoice', description: 'tax', completed_at: '2026-03-06T10:00:00Z', manual_priority: 'HIGH' }),
    row('tax-open', { title: 'Tax open', manual_priority: 'HIGH' }),
    row('tax-low', { title: 'Tax low', completed_at: '2026-03-06T10:00:00Z' }),
  ];
  const done = tasks.filter(task => task.completed_at);
  assert.deepEqual(select(done, 'status=DONE&priority=HIGH&q=tax').map(task => task.id), ['tax-later', 'tax-early']);
  assert.equal(select(tasks, 'status=ALL')[0].id, 'tax-open');
  assert.throws(() => select(tasks, 'status=INVALID'), /open, done or all/i);
  assert.throws(() => select(tasks, 'priority=INVALID'), /invalid priority/i);
});
