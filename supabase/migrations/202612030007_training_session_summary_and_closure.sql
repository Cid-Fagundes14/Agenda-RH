begin;

alter table public.training_sessions
  add column training_type text check (training_type in ('obrigatorio', 'tecnico', 'comportamental', 'lideranca')),
  add column modality text check (modality in ('presencial', 'online', 'distancia')),
  add column location text check (char_length(location) <= 200),
  add column facilitator text check (char_length(facilitator) <= 160),
  add column closed_at timestamptz,
  add constraint training_sessions_closure_requires_postings
    check (closed_at is null or (posted_in_system is true and posted_in_official_sheet is true));

-- Copy a field only when every nonblank historical value for the session agrees.
with shared as (
  select session_id, owner_id,
    case when count(distinct training_type) = 1 then min(training_type) end as training_type,
    case when count(distinct modality) = 1 then min(modality) end as modality,
    case when count(distinct nullif(btrim(location), '')) = 1 then min(nullif(btrim(location), '')) end as location,
    case when count(distinct nullif(btrim(facilitator), '')) = 1 then min(nullif(btrim(facilitator), '')) end as facilitator
  from public.training_requests
  where session_id is not null
  group by session_id, owner_id
)
update public.training_sessions s
set training_type = shared.training_type, modality = shared.modality,
    location = shared.location, facilitator = shared.facilitator
from shared
where s.id = shared.session_id and s.owner_id = shared.owner_id;

grant insert (training_type, modality, location, facilitator),
  update (training_type, modality, location, facilitator, closed_at)
  on public.training_sessions to authenticated;

create function public.close_training_session(target_session_id uuid)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  closed_on timestamptz;
begin
  update public.training_sessions s
  set closed_at = now()
  where s.id = target_session_id and s.owner_id = auth.uid() and s.closed_at is null
    and s.posted_in_system is true and s.posted_in_official_sheet is true
  returning s.closed_at into closed_on;

  if not found then
    raise exception 'Confirme os dois lançamentos e verifique se a turma ainda está aberta.';
  end if;

  return closed_on;
end;
$$;

revoke all on function public.close_training_session(uuid) from public, anon, authenticated;
grant execute on function public.close_training_session(uuid) to authenticated;

create or replace view public.training_session_costs with (security_invoker = true) as
select session.id as session_id, enrollment.participant_count, session.total_cost,
  round(session.total_cost / nullif(enrollment.participant_count, 0), 2) as cost_per_employee,
  enrollment.invited_count, enrollment.attended_count
from public.training_sessions session
cross join lateral (
  select
    count(*) filter (where request.transferred_to_request_id is null) as participant_count,
    count(*) filter (where jsonb_array_length(request.convocations) > 0) as invited_count,
    count(*) filter (where request.convocations @> '[{"attendance":"attended"}]'::jsonb) as attended_count
  from public.training_requests request
  where request.session_id = session.id and request.owner_id = session.owner_id
) enrollment;

commit;
