begin;

alter table public.maintenance_requests
  add column maintenance_note_number text
    check (char_length(btrim(maintenance_note_number)) between 1 and 100),
  drop constraint maintenance_requests_status_check,
  add constraint maintenance_requests_status_check
    check (status in ('pendente', 'aceito', 'em_tratativa', 'finalizado'));

grant insert (maintenance_note_number), update (maintenance_note_number)
  on public.maintenance_requests to authenticated;

alter table public.projects
  add column priority text not null default 'media'
    check (priority in ('baixa', 'media', 'alta'));

grant insert (priority), update (priority) on public.projects to authenticated;

-- Keep the existing RPC compatible with callers that omit priority.
create or replace function public.create_project_with_tasks(project_fields jsonb, task_fields jsonb)
returns public.projects
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_project public.projects;
begin
  insert into public.projects (name, notes, color, event_type, event_date, event_start, event_end, priority)
  values (
    btrim(project_fields->>'name'),
    coalesce(project_fields->>'notes', ''),
    project_fields->>'color',
    project_fields->>'event_type',
    (project_fields->>'event_date')::date,
    (project_fields->>'event_start')::date,
    (project_fields->>'event_end')::date,
    coalesce(project_fields->>'priority', 'media')
  )
  returning * into created_project;

  insert into public.tasks (project_id, title, requester, notes, priority, stage, schedule_type, date, start_date, end_date, start_time)
  select created_project.id, btrim(draft.title), coalesce(draft.requester, ''), coalesce(draft.notes, ''),
    draft.priority, draft.stage, draft.schedule_type, draft.date, draft.start_date, draft.end_date, draft.start_time
  from jsonb_to_recordset(task_fields) as draft(
    title text, requester text, notes text, priority text, stage text,
    schedule_type text, date date, start_date date, end_date date, start_time time without time zone
  );

  return created_project;
end;
$$;

create table public.task_followups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  task_id uuid not null,
  occurred_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  description text not null check (char_length(btrim(description)) between 1 and 4000),
  created_at timestamptz not null default now(),
  foreign key (task_id, owner_id) references public.tasks (id, owner_id) on delete restrict
);

create index task_followups_task_history_idx
  on public.task_followups (task_id, owner_id, occurred_on, created_at, id);

alter table public.task_followups enable row level security;
revoke all on public.task_followups from public, anon, authenticated;
grant select on public.task_followups to authenticated;
grant insert (task_id, occurred_on, description) on public.task_followups to authenticated;

create policy task_followups_owner_read on public.task_followups
  for select to authenticated using (owner_id = (select auth.uid()));

create policy task_followups_owner_insert on public.task_followups
  for insert to authenticated with check (owner_id = (select auth.uid()));

commit;
