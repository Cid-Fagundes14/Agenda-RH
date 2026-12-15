begin;

create function public.apply_training_batch(
  target_session_id uuid,
  batch_action text,
  attempt_number integer,
  batch_rows jsonb,
  invited_on date default null,
  training_on date default null,
  certificate_value boolean default null
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  item record;
  enrollment public.training_requests;
  attempts jsonb;
  affected integer := 0;
begin
  if batch_action is null or batch_action not in ('invite', 'attendance', 'certificate')
     or jsonb_typeof(batch_rows) is distinct from 'array' then
    raise exception 'Ação em lote inválida.';
  end if;
  if jsonb_array_length(batch_rows) = 0
     or (batch_action <> 'certificate' and (attempt_number is null or attempt_number not in (1, 2)))
     or (batch_action = 'invite' and (invited_on is null or training_on is null or training_on < invited_on))
     or (batch_action = 'certificate' and certificate_value is null) then
    raise exception 'Confira a seleção e os dados da ação em lote.';
  end if;

  perform 1 from public.training_sessions s
  where s.id = target_session_id and s.owner_id = auth.uid() and s.closed_at is null
  for share;
  if not found then raise exception 'A turma precisa estar aberta.'; end if;

  for item in
    select * from jsonb_to_recordset(batch_rows) as row_data(id uuid, convocations jsonb, attendance text)
    order by id
  loop
    select * into enrollment
    from public.training_requests r
    where r.id = item.id and r.owner_id = auth.uid() and r.session_id = target_session_id
      and r.transferred_to_request_id is null and r.status <> 'finalizado'
    for update;
    if not found or enrollment.convocations is distinct from item.convocations then
      raise exception 'Uma inscrição mudou. Atualize a lista e confira a seleção.';
    end if;

    attempts := enrollment.convocations;
    if batch_action = 'invite' then
      if jsonb_array_length(attempts) <> attempt_number - 1
         or (attempt_number = 2 and (attempts -> 0 ->> 'attendance') is distinct from 'absent') then
        raise exception 'Uma inscrição não pode receber esta convocação.';
      end if;
      attempts := attempts || jsonb_build_array(jsonb_build_object(
        'invited_on', invited_on, 'training_on', training_on, 'attendance', 'waiting', 'note', ''
      ));
    elsif batch_action = 'attendance' then
      if jsonb_array_length(attempts) <> attempt_number
         or (attempts -> -1 ->> 'attendance') is distinct from 'waiting'
         or item.attendance is null or item.attendance not in ('attended', 'absent') then
        raise exception 'Uma inscrição não está aguardando comparecimento nesta convocação.';
      end if;
      attempts := jsonb_set(attempts, array[(attempt_number - 1)::text, 'attendance'], to_jsonb(item.attendance));
    else
      if (attempts -> -1 ->> 'attendance') is distinct from 'attended' or enrollment.certificate_issued is not null then
        raise exception 'Uma inscrição não está aguardando o registro do certificado.';
      end if;
    end if;

    if batch_action = 'certificate' then
      update public.training_requests set certificate_issued = certificate_value where id = enrollment.id;
    else
      update public.training_requests set convocations = attempts where id = enrollment.id;
    end if;
    affected := affected + 1;
  end loop;
  return affected;
end;
$$;

revoke all on function public.apply_training_batch(uuid, text, integer, jsonb, date, date, boolean) from public, anon, authenticated;
grant execute on function public.apply_training_batch(uuid, text, integer, jsonb, date, date, boolean) to authenticated;

commit;
