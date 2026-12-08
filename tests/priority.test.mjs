import assert from 'node:assert/strict';
import test from 'node:test';
import { priorityForScore, suggestPriority } from '../supabase/functions/task-api/priority.ts';
import { localDate } from '../supabase/functions/task-api/tasks.ts';

const today = '2026-03-07';
const examples = [
  ['HIGH', '2026-03-08', 70, 'HIGH'], ['MEDIUM', '2026-03-08', 55, 'HIGH'],
  ['LOW', '2026-03-08', 40, 'MEDIUM'], ['HIGH', '2026-03-10', 60, 'HIGH'],
  ['HIGH', '2026-03-14', 50, 'MEDIUM'], ['MEDIUM', '2026-03-12', 35, 'MEDIUM'],
  ['LOW', '2026-03-12', 20, 'LOW'], ['HIGH', null, 30, 'MEDIUM'],
  ['MEDIUM', null, 15, 'LOW'], ['LOW', '2026-03-06', 50, 'MEDIUM'],
  ['MEDIUM', '2026-03-06', 65, 'HIGH'], ['MEDIUM', '2026-04-06', 25, 'LOW'],
];

examples.forEach(([importance, dueDate, expectedScore, expectedPriority], index) => {
  test(`reference E${index + 1}`, () => {
    const { score, suggestedPriority } = suggestPriority(importance, dueDate, today);
    assert.equal(score, expectedScore);
    assert.equal(suggestedPriority, expectedPriority);
  });
});

test('both sides of the thresholds', () => {
  assert.deepEqual([29, 30, 54, 55].map(priorityForScore), ['LOW', 'MEDIUM', 'MEDIUM', 'HIGH']);
});

test('times in different zones resolve to calendar days even across DST', () => {
  const instant = new Date('2026-03-08T01:00:00Z');
  assert.equal(localDate('America/New_York', instant), '2026-03-07');
  assert.equal(localDate('Europe/Vienna', instant), '2026-03-08');
  assert.equal(localDate(null, instant), '2026-03-08');
  assert.throws(() => localDate('Invalid/Zone', instant), /time zone/i);
});

test('a later read changes the suggestion without changing the task', () => {
  const due = '2026-03-11';
  assert.equal(suggestPriority('HIGH', due, today).score, 50);
  assert.equal(suggestPriority('HIGH', due, '2026-03-09').score, 60);
  assert.match(suggestPriority('HIGH', due, due).explanation, /due today/);
  assert.equal(suggestPriority('HIGH', due, '2026-03-12').overdue, true);
});
