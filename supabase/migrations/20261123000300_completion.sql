alter table public.tasks add column completed_at timestamptz;
create index tasks_completion_idx on public.tasks (completed_at);
