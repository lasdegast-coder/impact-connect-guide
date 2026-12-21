-- Two privacy choices of the student, decided by the maintainer on 21 December 2026 (PLAN.md):
--
-- 1. Reading along. The team of Impact Connect only reads what a student wrote when the student
--    said yes. The answer is no unless the student ticks the box, on the start screen or later in
--    the settings. Without a yes, staff see no words of the student: no messages, no summary, no
--    cards with their why-lines and reasons, no search filters with the student's sentences. They
--    still see the numbers: that the student exists, the conversations and their step, the
--    tracker. Requests the student sends themself (an adviser, an alumnus) stay readable, because
--    the student sent them to the team.
--    This binds everyone who signs in on the website, the staff page included. Whoever opens the
--    Supabase dashboard can see every table, so the team reads transcripts there only through
--    public.readable_transcripts, which holds the students who said yes.
--
-- 2. How long things are kept. Until the end of the student's studies: the student gives the year
--    they expect to finish, and everything of that student is deleted on 1 September of the year
--    after it. Without a year (not given, or not studying), everything is deleted 12 months after
--    the last visit. Staff accounts are never deleted this way. A job runs every night.
--
-- Deleting a login (auth.users) removes the student and everything that belongs to them, as every
-- table hangs on public.students with "on delete cascade".


-- The two choices and the last visit --------------------------------------------------------------

alter table public.students
  add column team_may_read boolean not null default false,
  add column team_may_read_changed_at timestamptz,
  add column study_end_year smallint check (study_end_year between 2020 and 2100),
  add column last_seen_at timestamptz not null default now();

comment on column public.students.team_may_read is
  'True when the student said the team may read what they wrote. Off unless the student ticks it.';
comment on column public.students.team_may_read_changed_at is 'When the student last changed team_may_read.';
comment on column public.students.study_end_year is
  'The year the student expects to finish. Null: not given or not studying. Deleted on 1 September of the year after.';
comment on column public.students.last_seen_at is 'The last visit to the website. Without a study end year, deleted 12 months after it.';

-- Students may change these two choices of their own row, next to their language and consent.
-- The last visit is set by public.note_visit(), never typed in.
grant update (team_may_read, study_end_year) on table public.students to authenticated;

-- Keeps the moment of the last change next to the choice to let the team read along.
create function public.students_team_may_read_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.team_may_read is distinct from old.team_may_read then
    new.team_may_read_changed_at := now();
  end if;
  return new;
end;
$$;

create trigger students_team_may_read_changed
  before update on public.students
  for each row execute function public.students_team_may_read_changed();

-- The website calls this when a signed-in student opens it.
create function public.note_visit()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.students set last_seen_at = now() where id = (select auth.uid());
$$;

revoke all on function public.note_visit() from public, anon;
grant execute on function public.note_visit() to authenticated;


-- Reading along -----------------------------------------------------------------------------------

-- True when the signed-in user is staff and this student said the team may read along.
create function public.staff_may_read(student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_staff()
    and coalesce((select s.team_may_read from public.students as s where s.id = student), false);
$$;

revoke all on function public.staff_may_read(uuid) from public, anon;
grant execute on function public.staff_may_read(uuid) to authenticated;

drop policy "Students read their own messages, staff read all" on public.messages;
create policy "Students read their own messages, staff only after the student's yes"
  on public.messages
  for select
  to authenticated
  using (student_id = (select auth.uid()) or public.staff_may_read(student_id));

drop policy "Students read their own analyses, staff read all" on public.analyses;
create policy "Students read their own analyses, staff only after the student's yes"
  on public.analyses
  for select
  to authenticated
  using (student_id = (select auth.uid()) or public.staff_may_read(student_id));

drop policy "Students read their own cards, staff read all" on public.recommendations;
create policy "Students read their own cards, staff only after the student's yes"
  on public.recommendations
  for select
  to authenticated
  using (student_id = (select auth.uid()) or public.staff_may_read(student_id));

drop policy "Students read their own batches, staff read all" on public.recommendation_batches;
create policy "Students read their own batches, staff only after the student's yes"
  on public.recommendation_batches
  for select
  to authenticated
  using (student_id = (select auth.uid()) or public.staff_may_read(student_id));

-- For the team in the Supabase dashboard: the transcripts of the students who said yes, in order.
create view public.readable_transcripts
with (security_invoker = true)
as
select message.conversation_id, message.seq, message.role, message.text, message.step, message.created_at
from public.messages as message
join public.students as student on student.id = message.student_id
where student.team_may_read
  and message.role in ('student', 'guide');

comment on view public.readable_transcripts is
  'The transcripts the team may read: only of students who said yes. Use this in the dashboard, not the messages table.';

revoke all on table public.readable_transcripts from public, anon, authenticated;


-- Deleting after the studies ----------------------------------------------------------------------

-- The students whose data has to go on this day, and why. Staff accounts are left out.
create function public.students_to_delete(today date default current_date)
returns table (student_id uuid, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select student.id,
    case when student.study_end_year is not null then 'studies ended' else 'no visit for 12 months' end
  from public.students as student
  where (
      (student.study_end_year is not null and today >= make_date(student.study_end_year + 1, 9, 1))
      or (student.study_end_year is null and student.last_seen_at < today - interval '12 months')
    )
    and not exists (select 1 from public.staff where staff.email = student.email);
$$;

revoke all on function public.students_to_delete(date) from public, anon, authenticated;

-- Deletes those logins, and with them everything of those students. Returns how many.
create function public.delete_expired_students(today date default current_date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  with gone as (
    delete from auth.users
    where id in (select expired.student_id from public.students_to_delete(today) as expired)
    returning 1
  )
  select count(*) into removed from gone;
  return removed;
end;
$$;

revoke all on function public.delete_expired_students(date) from public, anon, authenticated;

-- Every night at 02:30 (UTC). The runs are in cron.job_run_details.
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule('delete-expired-students', '30 2 * * *', 'select public.delete_expired_students()');
