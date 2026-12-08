alter table public.tasks add column manual_priority text
  check (manual_priority in ('LOW', 'MEDIUM', 'HIGH'));
