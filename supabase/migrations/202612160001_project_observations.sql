begin;

create table public.project_observations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  project_id uuid not null,
  occurred_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  description text not null check (char_length(btrim(description)) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp(),
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade
);

create index project_observations_project_idx
  on public.project_observations (project_id, owner_id, id);

alter table public.project_observations enable row level security;
revoke all on public.project_observations from public, anon, authenticated;
grant select on public.project_observations to authenticated;
grant insert (project_id, occurred_on, description), update (occurred_on, description)
  on public.project_observations to authenticated;

create policy project_observations_owner_access on public.project_observations
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create trigger set_project_observation_updated_at
before update on public.project_observations
for each row execute function public.set_note_updated_at();

commit;
