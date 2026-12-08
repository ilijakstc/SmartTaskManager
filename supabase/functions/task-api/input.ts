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

function titleField(value: unknown): string {
  const title = typeof value === 'string' ? value.trim() : '';
  if (!title) invalid('title', 'A title is required.');
  if (Array.from(title).length > 200) invalid('title', 'Title must be at most 200 characters.');
  validateText('title', title);
  return title;
}

function descriptionField(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || Array.from(value).length > 2000) {
    invalid('description', 'Description must be at most 2,000 characters.');
  }
  validateText('description', value);
  return value;
}

function validateText(field: string, value: string) {
  // PostgreSQL text cannot store NUL or malformed Unicode.
  if (value.includes('\0') || /[\uD800-\uDFFF]/u.test(value)) {
    invalid(field, 'Text contains an invalid character.');
  }
}

function dueDateField(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (!isCalendarDate(value)) invalid('dueDate', 'Enter a valid calendar date.');
  return value;
}

function importanceField(value: unknown): Level {
  if (!isLevel(value)) invalid('importance', 'Choose low, medium or high importance.');
  return value;
}

export function taskFields(body: Record<string, unknown>) {
  return {
    title: titleField(body.title),
    description: descriptionField(body.description),
    due_date: dueDateField(body.dueDate),
    importance: importanceField(body.importance === undefined ? 'MEDIUM' : body.importance),
  };
}

export function manualPriority(value: unknown): Level | null {
  if (value !== null && !isLevel(value)) invalid('manualPriority', 'Choose low, medium, high or use suggestion.');
  return value;
}

export function patchFields(body: Record<string, unknown>) {
  // An update never writes values read in an earlier request.
  const result: Partial<ReturnType<typeof taskFields>> & { manual_priority?: Level | null } = {};
  if (Object.hasOwn(body, 'title')) result.title = titleField(body.title);
  if (Object.hasOwn(body, 'description')) result.description = descriptionField(body.description);
  if (Object.hasOwn(body, 'dueDate')) result.due_date = dueDateField(body.dueDate);
  if (Object.hasOwn(body, 'importance')) result.importance = importanceField(body.importance);
  if (Object.hasOwn(body, 'manualPriority')) result.manual_priority = manualPriority(body.manualPriority);
  if (!Object.keys(result).length) throw new HttpError(400, 'VALIDATION_ERROR', 'Supply at least one editable field.');
  return result;
}
