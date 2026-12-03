begin;

alter table public.training_sessions
  add column start_time time without time zone
    check (start_time < time '24:00'),
  add column duration_hours numeric(9,2)
    check (duration_hours > 0 and duration_hours < 10000000);

grant insert (start_time, duration_hours), update (start_time, duration_hours)
  on public.training_sessions to authenticated;

commit;
