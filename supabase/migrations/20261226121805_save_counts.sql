-- How many students saved a programme (decided by the maintainer on 21 December 2026, stage 4 of
-- that round). A card shows it from five students on, so nobody can be recognised from it.
--
-- A student counts when the programme is on their tracker, in any stage. Taking it off the
-- tracker takes them out of the count again. The team's own accounts (public.staff) never count,
-- because they try things out.
--
-- Only the recommend function asks for this, with the project's secret key. The website and the
-- students never read other students' trackers. The limit of five is here in the database, so
-- not even the server function gets a smaller number.

create function public.programme_save_counts(programme_ids text[])
returns table (programme_id text, students integer)
language sql
stable
security definer
set search_path = ''
as $$
  select shortlist.programme_id, count(*)::integer as students
  from public.shortlist
  join public.students on students.id = shortlist.student_id
  where shortlist.programme_id = any (programme_ids)
    and not exists (select 1 from public.staff where staff.email = students.email)
  group by shortlist.programme_id
  having count(*) >= 5;
$$;

comment on function public.programme_save_counts(text[]) is
  'How many students have each of these programmes on their tracker, without staff. Only programmes saved by five students or more.';

revoke all on function public.programme_save_counts(text[]) from public, anon, authenticated;
grant execute on function public.programme_save_counts(text[]) to service_role;
