export const levels = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type Level = typeof levels[number];

export class HttpError extends Error {
  constructor(status: number, code: string, message: string, field?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
  }

  readonly status: number;
  readonly code: string;
  readonly field?: string;
}

export function isLevel(value: unknown): value is Level {
  return levels.some(level => level === value);
}

function invalid(field: string, message: string): never {
  throw new HttpError(400, 'VALIDATION_ERROR', message, field);
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function readObject(request: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Enter a valid JSON object.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Enter a valid JSON object.');
  }
  return body as Record<string, unknown>;
}

export function taskFields(body: Record<string, unknown>) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) invalid('title', 'A title is required.');
  if (Array.from(title).length > 200) invalid('title', 'Title must be at most 200 characters.');
  const description = body.description ?? null;
  if (description !== null && (typeof description !== 'string' || Array.from(description).length > 2000)) {
    invalid('description', 'Description must be at most 2,000 characters.');
  }
  const dueDate = body.dueDate ?? null;
  if (dueDate !== null && !isCalendarDate(dueDate)) invalid('dueDate', 'Enter a valid calendar date.');
  const importance = body.importance === undefined ? 'MEDIUM' : body.importance;
  if (!isLevel(importance)) invalid('importance', 'Choose low, medium or high importance.');
  return { title, description, due_date: dueDate, importance };
}

export function manualPriority(value: unknown): Level | null {
  if (value !== null && !isLevel(value)) invalid('manualPriority', 'Choose low, medium, high or use suggestion.');
  return value;
}
