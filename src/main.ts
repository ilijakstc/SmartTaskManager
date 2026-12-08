import { DatePipe, TitleCasePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { buttonVariants, ZardButtonComponent } from './shared/button';
import { ZardBadgeComponent } from './shared/badge';
import { ApiError, PRIORITIES, TaskApi, type Filters, type Priority, type Task, type TaskInput } from './task-api';

const emptyTask = (): TaskInput => ({ title: '', description: null, dueDate: null, importance: 'MEDIUM' });
const defaultFilters = (): Filters => ({ status: 'OPEN', priority: '', q: '' });

@Component({
  selector: 'task-manager',
  imports: [DatePipe, TitleCasePipe, FormsModule, ZardButtonComponent, ZardBadgeComponent],
  templateUrl: './app.html',
})
class App implements OnInit, OnDestroy {
  // The repeated text-only actions can share Zard's variant classes across all rows.
  readonly rowButton = buttonVariants({ zType: 'outline' });
  readonly rowDeleteButton = buttonVariants({ zType: 'destructive' });
  readonly priorities = PRIORITIES;
  readonly tasks = signal<Task[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly starting = signal(true);
  readonly notice = signal('');
  readonly error = signal('');
  readonly formError = signal('');
  readonly loadError = signal('');
  readonly undoTask = signal<Task | null>(null);
  readonly editId = signal<string | null>(null);
  readonly deleteTarget = signal<Task | null>(null);
  filters = defaultFilters();
  draft = emptyTask();
  private api?: TaskApi;
  private listRequest?: AbortController;
  private searchTimer?: ReturnType<typeof setTimeout>;
  private midnightTimer?: ReturnType<typeof setTimeout>;

  async ngOnInit() {
    try {
      this.api = await TaskApi.connect();
      await this.refresh();
      window.addEventListener('focus', this.refreshOnFocus);
      this.scheduleMidnight();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.starting.set(false);
    }
  }

  ngOnDestroy() {
    this.listRequest?.abort();
    clearTimeout(this.searchTimer);
    clearTimeout(this.midnightTimer);
    window.removeEventListener('focus', this.refreshOnFocus);
  }

  private readonly refreshOnFocus = () => {
    void this.refresh();
    this.scheduleMidnight();
  };

  private scheduleMidnight() {
    clearTimeout(this.midnightTimer);
    const tomorrow = new Date();
    tomorrow.setHours(24, 0, 0, 100);
    this.midnightTimer = setTimeout(this.refreshOnFocus, tomorrow.getTime() - Date.now());
  }

  private message(error: unknown) {
    return error instanceof ApiError ? error.message
      : error instanceof Error && !(error instanceof TypeError) ? error.message
      : 'Could not connect to the service. Try again.';
  }

  async refresh() {
    if (!this.api) return;
    this.listRequest?.abort();
    const request = new AbortController();
    this.listRequest = request;
    this.loading.set(true);
    this.loadError.set('');
    try {
      const tasks = await this.api.list(this.filters, request.signal);
      if (!request.signal.aborted) this.tasks.set(tasks);
    } catch (error) {
      if (!request.signal.aborted) this.loadError.set(this.message(error));
    } finally {
      if (!request.signal.aborted) this.loading.set(false);
    }
  }

  searchChanged(query: string) {
    this.filters.q = query;
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.refresh(), 180);
  }

  changeFilters(fields: Partial<Filters>) {
    clearTimeout(this.searchTimer);
    this.filters = { ...this.filters, ...fields };
    void this.refresh();
  }

  clearFilters() {
    this.changeFilters(defaultFilters());
  }

  edit(task: Task, input: HTMLInputElement) {
    this.editId.set(task.id);
    this.draft = { title: task.title, description: task.description, dueDate: task.dueDate, importance: task.importance };
    this.formError.set('');
    input.focus();
  }

  cancelEdit() {
    this.editId.set(null);
    this.draft = emptyTask();
    this.formError.set('');
  }

  async save() {
    const api = this.api;
    if (!api) return;
    const id = this.editId();
    const fields = { ...this.draft, dueDate: this.draft.dueDate || null, description: this.draft.description || null };
    await this.mutate(() => id ? api.patch(id, fields) : api.create(fields), () => {
      this.cancelEdit();
      this.notice.set(id ? 'Task updated.' : 'Task added.');
    }, this.formError);
  }

  async setPriority(task: Task, input: HTMLSelectElement) {
    const value = input.value as Priority | '';
    await this.mutate(() => this.api!.patch(task.id, { manualPriority: value || null }));
    if (this.error()) input.value = task.manualPriority ?? '';
  }

  async complete(task: Task) {
    await this.mutate(() => this.api!.complete(task.id), () => {
      this.undoTask.set(task);
      this.notice.set('Task completed.');
    });
  }

  async undo() {
    const task = this.undoTask();
    if (!task) return;
    await this.mutate(() => this.api!.reopen(task.id), () => {
      this.undoTask.set(null);
      this.notice.set('Task reopened.');
    });
  }

  askDelete(task: Task, dialog: HTMLDialogElement) {
    this.error.set('');
    this.deleteTarget.set(task);
    dialog.showModal();
  }

  async confirmDelete(dialog: HTMLDialogElement) {
    const task = this.deleteTarget();
    if (!task) return;
    await this.mutate(() => this.api!.remove(task.id), () => {
      dialog.close();
      if (task.id === this.editId()) this.cancelEdit();
      if (task.id === this.undoTask()?.id) this.undoTask.set(null);
      this.notice.set('Task deleted.');
    });
  }

  private async mutate(action: () => Promise<unknown>, onSuccess?: () => void, errorTarget = this.error) {
    if (this.busy()) return;
    this.busy.set(true);
    errorTarget.set('');
    try {
      await action();
      onSuccess?.();
      await this.refresh();
    } catch (error) {
      errorTarget.set(this.message(error));
      if (errorTarget === this.error) await this.refresh();
    } finally {
      this.busy.set(false);
    }
  }
}

void bootstrapApplication(App);
