begin;

alter table public.maintenance_requests
  add column requested_on date,
  add constraint maintenance_requests_opening_after_request
    check (requested_on is null or opened_on is null or opened_on >= requested_on);

grant insert (requested_on), update (requested_on)
  on public.maintenance_requests to authenticated;

commit;
