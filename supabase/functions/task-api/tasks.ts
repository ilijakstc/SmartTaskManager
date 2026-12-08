import { HttpError, type Level } from './input.ts';
import { suggestPriority } from './priority.ts';

export interface TaskRow {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  importance: Level;
  manual_priority: Level | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export function localDate(timeZone: string | null, now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: timeZone ?? 'UTC', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(now);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)!.value;
    return `${part('year')}-${part('month')}-${part('day')}`;
  } catch {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Enter a valid time zone.', 'X-Time-Zone');
  }
}

export function taskView(row: TaskRow, today: string) {
  const suggestion = suggestPriority(row.importance, row.due_date, today);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    dueDate: row.due_date,
    importance: row.importance,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
    status: row.completed_at ? 'DONE' as const : 'OPEN' as const,
    ...suggestion,
    manualPriority: row.manual_priority,
    effectivePriority: row.manual_priority ?? suggestion.suggestedPriority,
  };
}

type TaskView = ReturnType<typeof taskView>;

const PRIORITY_RANK = { LOW: 0, MEDIUM: 1, HIGH: 2 };

export function byPriority(a: TaskView, b: TaskView): number {
  return PRIORITY_RANK[b.effectivePriority] - PRIORITY_RANK[a.effectivePriority]
    || b.score - a.score
    || (a.dueDate ?? '9999-12-32').localeCompare(b.dueDate ?? '9999-12-32')
    || a.createdAt.localeCompare(b.createdAt)
    || a.id.localeCompare(b.id);
}
