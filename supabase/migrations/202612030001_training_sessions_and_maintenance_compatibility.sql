begin;

-- Keep legacy status values readable by the currently deployed frontend.
-- Only the new frontend should write 'enviado' or a null opening date.
alter table public.maintenance_requests
  alter column opened_on drop not null,
  drop constraint maintenance_requests_status_check,
  add constraint maintenance_requests_status_check
    check (status in ('pendente', 'aceito', 'enviado', 'em_tratativa', 'finalizado')),
  add constraint maintenance_requests_opened_on_required
    check (status not in ('em_tratativa', 'finalizado') or opened_on is not null);

create table public.training_employees (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  employee_name text not null check (char_length(btrim(employee_name)) between 1 and 160),
  registration text check (char_length(btrim(registration)) between 1 and 80),
  department text check (char_length(department) <= 160),
  employee_role text check (char_length(employee_role) <= 160),
  immediate_manager text check (char_length(immediate_manager) <= 160),
  unique (id, owner_id)
);

create unique index training_employees_registration_idx
  on public.training_employees (owner_id, btrim(registration))
  where registration is not null;

create table public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  training_title text not null,
  requester text check (char_length(requester) <= 160),
  criticality text not null default 'media' check (criticality in ('baixa', 'media', 'alta')),
  requested_on date,
  planned_on date,
  provider text check (char_length(provider) <= 160),
  total_cost numeric(12,2) check (total_cost between 0 and 9999999999.99),
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  unique (id, owner_id, training_title),
  foreign key (owner_id, training_title) references public.training_titles (owner_id, title)
);

create index training_sessions_owner_idx on public.training_sessions (owner_id, id);

alter table public.training_requests
  add column employee_id uuid,
  add column session_id uuid,
  add constraint training_requests_employee_owner_fk
    foreign key (employee_id, owner_id) references public.training_employees (id, owner_id) on delete restrict,
  add constraint training_requests_session_owner_title_fk
    foreign key (session_id, owner_id, training_title)
    references public.training_sessions (id, owner_id, training_title) on delete restrict,
  add constraint training_requests_session_requires_employee
    check (session_id is null or employee_id is not null);

create unique index training_requests_session_employee_idx
  on public.training_requests (session_id, employee_id) where session_id is not null;
create index training_requests_employee_owner_idx
  on public.training_requests (employee_id, owner_id) where employee_id is not null;

-- Backfill only registrations whose records agree on the normalized name.
-- Preserve original employee fields on every historical request.
with consistent_registrations as (
  select owner_id, btrim(registration) as registration
  from public.training_requests
  where nullif(btrim(registration), '') is not null
  group by owner_id, btrim(registration)
  having count(distinct lower(btrim(regexp_replace(employee_name, '[[:space:]]+', ' ', 'g')))) = 1
)
insert into public.training_employees (owner_id, registration, employee_name, department, employee_role, immediate_manager)
select distinct on (r.owner_id, c.registration)
  r.owner_id, c.registration, btrim(r.employee_name), r.department, r.employee_role, r.immediate_manager
from public.training_requests r
join consistent_registrations c on c.owner_id = r.owner_id and c.registration = btrim(r.registration)
order by r.owner_id, c.registration, r.created_date desc, r.id;

update public.training_requests as r
set employee_id = e.id
from public.training_employees e
where e.owner_id = r.owner_id and e.registration = btrim(r.registration);

alter table public.training_employees enable row level security;
alter table public.training_sessions enable row level security;
revoke all on public.training_employees, public.training_sessions from public, anon, authenticated;
grant select on public.training_employees, public.training_sessions to authenticated;
grant insert (employee_name, registration, department, employee_role, immediate_manager),
  update (employee_name, registration, department, employee_role, immediate_manager)
  on public.training_employees to authenticated;
grant insert (training_title, requester, criticality, requested_on, planned_on, provider, total_cost),
  update (training_title, requester, criticality, requested_on, planned_on, provider, total_cost)
  on public.training_sessions to authenticated;
grant insert (employee_id, session_id), update (employee_id, session_id)
  on public.training_requests to authenticated;

create policy training_employees_owner_access on public.training_employees
  for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy training_sessions_owner_access on public.training_sessions
  for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Calculate from current enrollment and cost. No backfill from legacy costs.
create view public.training_session_costs with (security_invoker = true) as
select session.id as session_id, enrollment.participant_count, session.total_cost,
  round(session.total_cost / nullif(enrollment.participant_count, 0), 2) as cost_per_employee
from public.training_sessions session
cross join lateral (
  select count(*) as participant_count
  from public.training_requests request
  where request.session_id = session.id and request.owner_id = session.owner_id
) enrollment;

revoke all on public.training_session_costs from public, anon, authenticated;
grant select on public.training_session_costs to authenticated;

commit;
