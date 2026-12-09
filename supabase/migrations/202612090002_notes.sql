begin;

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  body text not null default '' check (char_length(body) <= 20000),
  updated_at timestamptz not null default clock_timestamp()
);

create index notes_owner_id_idx on public.notes (owner_id, id);

alter table public.notes enable row level security;

revoke all on public.notes from public, anon, authenticated;
grant select, delete on public.notes to authenticated;
grant insert (title, body), update (title, body) on public.notes to authenticated;

create policy notes_owner_access on public.notes
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create function public.set_note_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;

revoke all on function public.set_note_updated_at() from public, anon, authenticated;

create trigger set_note_updated_at
before update on public.notes
for each row execute function public.set_note_updated_at();

commit;
