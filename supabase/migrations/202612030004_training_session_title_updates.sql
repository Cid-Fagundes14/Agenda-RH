begin;

alter table public.training_requests
  drop constraint training_requests_session_owner_title_fk,
  add constraint training_requests_session_owner_title_fk
    foreign key (session_id, owner_id, training_title)
    references public.training_sessions (id, owner_id, training_title)
    on update cascade on delete restrict;

create or replace function public.register_training_request_title()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- A cascaded update already uses a valid title from the session's catalog.
  if exists (
    select 1 from public.training_titles
    where owner_id = new.owner_id and title = new.training_title
  ) then
    return new;
  end if;

  insert into public.training_titles as catalog (title)
  values (btrim(regexp_replace(new.training_title, '[[:space:]]+', ' ', 'g')))
  on conflict (owner_id, lower(title)) do update set title = catalog.title
  returning catalog.title into new.training_title;

  return new;
end;
$$;

create or replace function public.protect_transferred_training_request()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.transferred_to_request_id is not null then
    if new.training_title is distinct from old.training_title
       and (to_jsonb(new) - 'training_title') = (to_jsonb(old) - 'training_title')
       and exists (
         select 1 from public.training_sessions s
         where s.id = old.session_id and s.owner_id = old.owner_id
           and s.training_title = new.training_title
       ) then
      return new;
    end if;

    raise exception 'A inscrição transferida faz parte do histórico da turma.';
  end if;
  return new;
end;
$$;

commit;
