import type { Level } from './input.ts';

const IMPORTANCE_POINTS = { LOW: 0, MEDIUM: 15, HIGH: 30 };
const URGENCY = { overdue: 50, immediate: 40, near: 30, week: 20, later: 10, undated: 0 };
const THRESHOLDS = { HIGH: 55, MEDIUM: 30 };
const DAY_MS = 86_400_000;

export function priorityForScore(score: number): Level {
  if (score >= THRESHOLDS.HIGH) return 'HIGH';
  return score >= THRESHOLDS.MEDIUM ? 'MEDIUM' : 'LOW';
}

function urgency(dueDate: string | null, today: string): [number, string, boolean] {
  if (!dueDate) return [URGENCY.undated, 'no due date', false];
  const days = (Date.parse(dueDate) - Date.parse(today)) / DAY_MS;
  if (days < 0) return [URGENCY.overdue, 'overdue', true];
  if (days === 0) return [URGENCY.immediate, 'due today', false];
  if (days === 1) return [URGENCY.immediate, 'due tomorrow', false];
  if (days <= 3) return [URGENCY.near, `due in ${days} days`, false];
  if (days <= 7) return [URGENCY.week, `due in ${days} days`, false];
  return [URGENCY.later, `due in ${days} days`, false];
}

export function suggestPriority(importance: Level, dueDate: string | null, today: string) {
  const [points, timing, overdue] = urgency(dueDate, today);
  const score = points + IMPORTANCE_POINTS[importance];
  const suggestedPriority = priorityForScore(score);
  return {
    score,
    suggestedPriority,
    explanation: `${suggestedPriority[0] + suggestedPriority.slice(1).toLowerCase()} – ${timing}, importance ${importance.toLowerCase()}`,
    overdue,
  };
}
