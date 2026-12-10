begin;

alter table public.training_sessions add column realized_at timestamptz;
alter table public.projects add column finished_on date;

grant update (realized_at) on public.training_sessions to authenticated;
grant update (finished_on) on public.projects to authenticated;

commit;
