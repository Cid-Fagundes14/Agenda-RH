begin;

alter table public.training_requests
  add column transferred_to_request_id uuid,
  add constraint training_requests_transfer_destination_fk
    foreign key (transferred_to_request_id, owner_id)
    references public.training_requests (id, owner_id) on delete restrict,
  add constraint training_requests_transfer_valid
    check (transferred_to_request_id is null or (
      session_id is not null and employee_id is not null and transferred_to_request_id <> id
    ));

create index training_requests_transfer_destination_idx
  on public.training_requests (transferred_to_request_id, owner_id)
  where transferred_to_request_id is not null;

create function public.protect_transferred_training_request()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.transferred_to_request_id is not null then
    raise exception 'A inscrição transferida faz parte do histórico da turma.';
  end if;
  return new;
end;
$$;

revoke all on function public.protect_transferred_training_request() from public, anon, authenticated;

create trigger protect_transferred_training_request
before update on public.training_requests
for each row execute function public.protect_transferred_training_request();

create function public.transfer_training_enrollment(source_request_id uuid, target_session_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  source public.training_requests;
  destination public.training_sessions;
  new_request_id uuid;
begin
  if caller_id is null then
    raise exception 'Sessão necessária para transferir a inscrição.';
  end if;

  select * into source
  from public.training_requests r
  where r.id = source_request_id and r.owner_id = caller_id
  for update;

  if not found or source.session_id is null or source.employee_id is null
     or source.transferred_to_request_id is not null or source.status = 'finalizado'
     or (source.convocations -> -1 ->> 'attendance') is distinct from 'absent' then
    raise exception 'A inscrição ativa precisa ter uma falta registrada na última convocação.';
  end if;

  select * into destination
  from public.training_sessions s
  where s.id = target_session_id and s.owner_id = caller_id
    and s.training_title = source.training_title and s.id <> source.session_id
  for share;

  if not found then
    raise exception 'Selecione outra turma do mesmo treinamento.';
  end if;

  insert into public.training_requests (
    owner_id, session_id, employee_id, employee_name, registration, department,
    employee_role, immediate_manager, training_title, training_type, requester,
    requested_date, training_date
  ) values (
    caller_id, destination.id, source.employee_id, source.employee_name, source.registration,
    source.department, source.employee_role, source.immediate_manager, destination.training_title,
    source.training_type, destination.requester, destination.requested_on, destination.planned_on
  ) returning id into new_request_id;

  update public.training_requests
  set transferred_to_request_id = new_request_id
  where id = source.id and owner_id = caller_id;

  return new_request_id;
end;
$$;

revoke all on function public.transfer_training_enrollment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.transfer_training_enrollment(uuid, uuid) to authenticated;

create or replace view public.training_session_costs with (security_invoker = true) as
select session.id as session_id, enrollment.participant_count, session.total_cost,
  round(session.total_cost / nullif(enrollment.participant_count, 0), 2) as cost_per_employee
from public.training_sessions session
cross join lateral (
  select count(*) as participant_count
  from public.training_requests request
  where request.session_id = session.id and request.owner_id = session.owner_id
    and request.transferred_to_request_id is null
) enrollment;

commit;
