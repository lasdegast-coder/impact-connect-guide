begin;
create extension if not exists pgtap with schema extensions;

select plan(34);

-- The two privacy choices (supabase/migrations/20261221165314_privacy_choices.sql): the team reads
-- what a student wrote only after the student's yes, and a student's data goes after their studies.

select has_column('public', 'students', 'team_may_read', 'a student can say whether the team may read along');
select has_column('public', 'students', 'study_end_year', 'a student can give the year they expect to finish');
select has_column('public', 'students', 'last_seen_at', 'the last visit is kept');

insert into public.staff (email) values ('staff@example.org');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'anna@example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'bram@example.org'),
  ('00000000-0000-0000-0000-00000000000c', 'staff@example.org'),
  ('00000000-0000-0000-0000-00000000000d', 'cas@example.org');

select is(
  (select bool_or(team_may_read) from public.students),
  false,
  'nobody lets the team read along unless they say so'
);

-- The server functions (service role) write a conversation, a summary and a card for Anna and Bram --
set local role service_role;

insert into public.programmes (id, name, source_tab, type, main_field, experience_level, costs, languages, location, deadline_status, good_fit_for) values
  ('VOL-01', 'Bermbeheer met vrijwilligers', 'Volunteer work', 'Volunteering', 'Nature & Biodiversity', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like working outside.');

insert into public.conversations (id, student_id, route, language) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'land', 'nl'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', 'land', 'nl');

insert into public.messages (id, conversation_id, role, text, blocks, step) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'student',
   'Ik werk het liefst buiten in de natuur.', '[{"type": "text", "text": "..."}]', 2),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'student',
   'Ik werk het liefst buiten in de natuur.', '[{"type": "text", "text": "..."}]', 2);

insert into public.analyses (id, conversation_id, version, route, written_by, confirmed_at, points) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'land', 'guide', now(),
   '[{"id": "p1", "category": "enjoy", "text": "Je werkt graag buiten.", "quote": "buiten in de natuur",
      "source": "message", "message_id": "20000000-0000-0000-0000-000000000001"}]'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 1, 'land', 'guide', now(),
   '[{"id": "p1", "category": "enjoy", "text": "Je werkt graag buiten.", "quote": "buiten in de natuur",
      "source": "message", "message_id": "20000000-0000-0000-0000-000000000002"}]');

select lives_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 1, "total": 1, "candidates": 1}'::jsonb,
       '[{"programme_id": "VOL-01", "position": 1, "why": [{"text": "Je bent hier buiten.", "point_id": "p1"}]}]'::jsonb) $$,
  'Anna gets a card'
);
select lives_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000002", "analysis_id": "30000000-0000-0000-0000-000000000002",
         "batch_number": 1, "total": 1, "candidates": 1}'::jsonb,
       '[{"programme_id": "VOL-01", "position": 1, "why": [{"text": "Je bent hier buiten.", "point_id": "p1"}]}]'::jsonb) $$,
  'Bram gets a card'
);

-- Anna, signed in: she says yes to reading along and gives her year ---------------------------
reset role;
-- An old last visit, to see below that a visit sets a new one.
update public.students set last_seen_at = '2000-01-01' where id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "email": "anna@example.org", "role": "authenticated"}';

select lives_ok(
  $$ update public.students set team_may_read = true, study_end_year = 2027 where id = '00000000-0000-0000-0000-00000000000a' $$,
  'a student says yes to reading along and gives the year they expect to finish'
);
select ok(
  (select team_may_read and team_may_read_changed_at is not null and study_end_year = 2027 from public.students where id = '00000000-0000-0000-0000-00000000000a'),
  'the choice, the moment of it and the year are saved'
);
select throws_ok(
  $$ update public.students set study_end_year = 1990 where id = '00000000-0000-0000-0000-00000000000a' $$,
  '23514', null,
  'a year that cannot be right is refused'
);
select throws_ok(
  $$ update public.students set last_seen_at = '2099-01-01' where id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', null,
  'a student cannot set their last visit themself'
);
-- Anna tries to say yes for Bram. She can't see his row, so nothing happens.
update public.students set team_may_read = true where id = '00000000-0000-0000-0000-00000000000b';
select lives_ok($$ select public.note_visit() $$, 'the website notes a visit');

reset role;
select is(
  (select team_may_read from public.students where id = '00000000-0000-0000-0000-00000000000b'),
  false,
  'nobody can say yes for another student'
);
select ok(
  (select last_seen_at > now() - interval '1 minute' from public.students where id = '00000000-0000-0000-0000-00000000000a'),
  'a visit sets the last visit to now'
);

-- A staff member: words only of Anna, who said yes. Numbers of both ----------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000c", "email": "staff@example.org", "role": "authenticated"}';

select is((select count(*) from public.messages), 1::bigint, 'staff read the messages of a student who said yes, and no others');
select is((select count(*) from public.messages where student_id = '00000000-0000-0000-0000-00000000000b'), 0::bigint, 'staff read no message of a student who did not say yes');
select is((select count(*) from public.analyses), 1::bigint, 'staff read only the summary of a student who said yes');
select is((select count(*) from public.recommendations), 1::bigint, 'staff read only the cards of a student who said yes');
select is((select count(*) from public.recommendation_batches), 1::bigint, 'staff read only the search filters of a student who said yes');
select is((select count(*) from public.conversations), 2::bigint, 'staff still see that both students have a conversation');
select is((select count(*) from public.students), 4::bigint, 'staff still see every student');
select throws_ok('select * from public.readable_transcripts', '42501', null, 'the dashboard view is not for the website');

-- Anna changes her mind ----------------------------------------------------------------------
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "email": "anna@example.org", "role": "authenticated"}';
update public.students set team_may_read = false where id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*) from public.messages), 1::bigint, 'a student still reads their own messages after saying no');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000c", "email": "staff@example.org", "role": "authenticated"}';
select is((select count(*) from public.messages), 0::bigint, 'after a no the team reads nothing any more');
select throws_ok(
  $$ select public.delete_expired_students() $$,
  '42501', null,
  'staff on the website cannot run the deleting'
);

-- The dashboard view ------------------------------------------------------------------------------
reset role;
update public.students set team_may_read = true where id = '00000000-0000-0000-0000-00000000000a';
select is(
  (select count(*) from public.readable_transcripts),
  1::bigint,
  'the dashboard view holds the transcripts of students who said yes, and no others'
);

-- Who goes when ----------------------------------------------------------------------------------
-- Anna finishes in 2027. Bram gave no year and was here 11 months before 1 September 2028. Cas gave
-- no year and was here 13 months before. The staff member was never here, but is staff.
update public.students set last_seen_at = '2027-10-01' where id = '00000000-0000-0000-0000-00000000000b';
update public.students set last_seen_at = '2027-08-01' where id = '00000000-0000-0000-0000-00000000000d';
update public.students set last_seen_at = '2020-01-01' where id = '00000000-0000-0000-0000-00000000000c';

select is(
  (select count(*) from public.students_to_delete('2028-08-31') where student_id = '00000000-0000-0000-0000-00000000000a'),
  0::bigint,
  'a student who finishes in 2027 stays until 31 August 2028'
);
select is(
  (select reason from public.students_to_delete('2028-09-01') where student_id = '00000000-0000-0000-0000-00000000000a'),
  'studies ended',
  'and goes on 1 September 2028'
);
select is(
  (select count(*) from public.students_to_delete('2028-09-01') where student_id = '00000000-0000-0000-0000-00000000000b'),
  0::bigint,
  'a student without a year who came by 11 months ago stays'
);
select is(
  (select reason from public.students_to_delete('2028-09-01') where student_id = '00000000-0000-0000-0000-00000000000d'),
  'no visit for 12 months',
  'a student without a year who has not come by for 12 months goes'
);
select is(
  (select count(*) from public.students_to_delete('2028-09-01') where student_id = '00000000-0000-0000-0000-00000000000c'),
  0::bigint,
  'a staff account is never deleted this way'
);

select is(public.delete_expired_students('2028-09-01'), 2, 'the deleting removes the two students whose time has come');
select is(
  (select count(*) from public.messages where student_id = '00000000-0000-0000-0000-00000000000a')
    + (select count(*) from public.recommendations where student_id = '00000000-0000-0000-0000-00000000000a')
    + (select count(*) from auth.users where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000d')),
  0::bigint,
  'with their login, their messages and cards are gone too'
);
select is(
  (select count(*) from public.students where id in ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c')),
  2::bigint,
  'and the others are still there'
);

select is(
  (select count(*) from cron.job where jobname = 'delete-expired-students' and schedule = '30 2 * * *'),
  1::bigint,
  'the deleting runs every night'
);

select * from finish();
rollback;
