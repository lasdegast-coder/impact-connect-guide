-- Alumni requests (step 8): a student asks for a conversation with an alumnus who works in the
-- field of a programme they were shown. The request is written by the alumni server function,
-- and only because the student clicked the button. Impact Connect's own alumni-linking flow
-- does the introduction: the guide never contacts an alumnus, and a student never gets an
-- alumnus's contact details (the app doesn't hold any).
--
-- Who can do what:
-- - Only the server function (service role) writes rows.
-- - Students read their own requests. Staff read all through public.is_staff().
-- - When an alumnus leaves the alumni sheet or takes their permission back, the sync removes
--   them, and their requests go with them. Nothing about them stays behind here.


create table public.alumni_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  alumnus_id uuid not null references public.alumni (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete set null,
  programme_id text references public.programmes (id) on delete set null,   -- the card it came from
  field text not null check (btrim(field) <> ''),   -- the field the student found the alumnus under
  question text not null check (btrim(question) <> '' and char_length(question) <= 1000),
  created_at timestamptz not null default now(),
  delivered_at timestamptz,                         -- when the team's alumni-linking flow accepted it
  error text,                                       -- why it was not sent, if it wasn't

  -- One request per student and alumnus. A new try after a request that was not sent uses the same row.
  unique (student_id, alumnus_id)
);

comment on table public.alumni_requests is 'Requests for a conversation with an alumnus (step 8). Sent on to Impact Connect''s own alumni-linking flow.';

create index alumni_requests_student_id_idx on public.alumni_requests (student_id, created_at desc);
create index alumni_requests_alumnus_id_idx on public.alumni_requests (alumnus_id);

alter table public.alumni_requests enable row level security;

revoke all on table public.alumni_requests from anon, authenticated;
grant select on table public.alumni_requests to authenticated;
grant select, insert, update, delete on table public.alumni_requests to service_role;

create policy "Students read their own alumni requests, staff read all"
  on public.alumni_requests
  for select
  to authenticated
  using (student_id = (select auth.uid()) or (select public.is_staff()));

-- Fills in the student from the conversation and refuses a conversation of someone else.
create trigger alumni_requests_set_student
  before insert on public.alumni_requests
  for each row execute function public.set_student_from_conversation();
