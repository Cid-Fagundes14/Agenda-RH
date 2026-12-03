begin;

alter table public.training_sessions
  add column posted_in_system boolean,
  add column posted_in_official_sheet boolean;

grant update (posted_in_system, posted_in_official_sheet)
  on public.training_sessions to authenticated;

commit;
