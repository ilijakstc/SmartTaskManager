export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';
export type Status = 'OPEN' | 'DONE';
export const PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH'];

export interface TaskInput {
  title: string;
  description: string | null;
  dueDate: string | null;
  importance: Priority;
}

export interface Task extends TaskInput {
  id: string;
  score: number;
  status: Status;
  suggestedPriority: Priority;
  effectivePriority: Priority;
  manualPriority: Priority | null;
  explanation: string;
  overdue: boolean;
  completedAt: string | null;
}

export interface Filters {
  status: Status | 'ALL';
  priority: Priority | '';
  q: string;
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export class TaskApi {
  private constructor(
    private readonly url: string,
    private readonly key: string,
  ) {}

  static async connect() {
    const response = await fetch('/runtime-config.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Backend configuration is missing. Start the app using npm start.');
    const { url, key } = await response.json();
    if (typeof url !== 'string' || typeof key !== 'string' || !key) {
      throw new Error('Backend configuration is invalid.');
    }
    return new TaskApi(url, key);
  }

  private async request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
    const response = await fetch(this.url + '/functions/v1/task-api/tasks' + path, {
      method,
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        apikey: this.key,
        'Content-Type': 'application/json',
        'X-Time-Zone': Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      },
    });
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      throw new ApiError(result?.error?.message ?? 'Could not reach the task service. Try again.', response.status);
    }
    return response.status === 204 ? undefined as T : response.json();
  }

  async list(filters: Filters, signal: AbortSignal) {
    const query = new URLSearchParams({ ...filters });
    const data = await this.request<{ items: Task[] }>('?' + query, 'GET', undefined, signal);
    return data.items;
  }

  create(task: TaskInput) { return this.request<Task>('', 'POST', task); }
  patch(id: string, fields: Partial<TaskInput> & { manualPriority?: Priority | null }) {
    return this.request<Task>('/' + id, 'PATCH', fields);
  }
  complete(id: string) { return this.request<Task>('/' + id + '/complete', 'POST'); }
  reopen(id: string) { return this.request<Task>('/' + id + '/reopen', 'POST'); }
  remove(id: string) { return this.request<void>('/' + id, 'DELETE'); }
}
