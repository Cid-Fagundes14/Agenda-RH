begin;

alter table public.training_sessions
  add column posting_notes text
    check (char_length(posting_notes) <= 4000);

grant update (posting_notes) on public.training_sessions to authenticated;

commit;
