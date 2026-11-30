begin;

create table public.maintenance_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (char_length(description) <= 4000),
  requester text check (char_length(requester) <= 160),
  service_area text check (char_length(service_area) <= 160),
  opened_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  criticality text not null default 'media' check (criticality in ('baixa', 'media', 'alta', 'critica')),
  response text check (char_length(response) <= 4000),
  status text not null default 'pendente' check (status in ('pendente', 'aceito', 'finalizado')),
  resolution text check (char_length(resolution) <= 4000)
);

create index maintenance_requests_owner_id_idx on public.maintenance_requests (owner_id, id);

alter table public.maintenance_requests enable row level security;
revoke all on public.maintenance_requests from public, anon, authenticated;
grant select on public.maintenance_requests to authenticated;
grant insert (title, description, requester, service_area, opened_on, criticality, response, status, resolution),
  update (title, description, requester, service_area, opened_on, criticality, response, status, resolution)
  on public.maintenance_requests to authenticated;

create policy maintenance_requests_owner_access
  on public.maintenance_requests
  for all
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

commit;
