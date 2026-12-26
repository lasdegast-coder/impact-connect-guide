begin;
create extension if not exists pgtap with schema extensions;

select plan(13);

-- The fourth stage of the tracker: finished (supabase/migrations/20261221163741_tracker_finished.sql).
-- Who may do what is the same as for the other stages (shortlist.test.sql): the student moves their
-- own programme, staff only read, and a like taken back leaves anything past "saved" alone.

insert into public.staff (email) values ('staff@example.org');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'anna@example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'bram@example.org'),
  ('00000000-0000-0000-0000-00000000000c', 'staff@example.org');

-- The server functions (service role) write the programmes, Anna's conversation and her cards ----
set local role service_role;

insert into public.programmes (id, name, source_tab, type, main_field, experience_level, costs, languages, location, deadline_status, good_fit_for) values
  ('VOL-01', 'Bermbeheer met vrijwilligers', 'Volunteer work', 'Volunteering', 'Nature & Biodiversity', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like working outside.'),
  ('VOL-02', 'Voedselbos onderhouden', 'Volunteer work', 'Volunteering', 'Food & Agriculture', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like working with their hands.');

insert into public.conversations (id, student_id, route, language) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'land', 'nl');

insert into public.messages (id, conversation_id, role, text, blocks, step) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'student',
   'Ik ben het liefst buiten met mijn handen bezig.', '[{"type": "text", "text": "..."}]', 2);

insert into public.analyses (id, conversation_id, version, route, written_by, confirmed_at, points) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'land', 'guide', now(),
   '[{"id": "p1", "category": "enjoy", "text": "Je bent graag buiten met je handen bezig.",
      "quote": "buiten met mijn handen bezig", "source": "message",
      "message_id": "20000000-0000-0000-0000-000000000001"}]');

select lives_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 1, "total": 2, "candidates": 2}'::jsonb,
       '[{"programme_id": "VOL-01", "position": 1, "why": [{"text": "Je bent hier de hele dag buiten.", "point_id": "p1"}]},
         {"programme_id": "VOL-02", "position": 2, "why": [{"text": "Je werkt hier met je handen.", "point_id": "p1"}]}]'::jsonb) $$,
  'Anna gets two cards'
);

-- Anna likes both cards, so both programmes go on her tracker. Bram has one programme on his.
update public.recommendations set reaction = 'like', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000001';
insert into public.shortlist (student_id, programme_id) values ('00000000-0000-0000-0000-00000000000b', 'VOL-01');

-- A visitor who is not signed in ------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok('select * from public.shortlist', '42501', null, 'a visitor cannot read a tracker');

-- Anna, signed in ---------------------------------------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "email": "anna@example.org", "role": "authenticated"}';

select lives_ok(
  $$ update public.shortlist set stage = 'finished' where programme_id = 'VOL-01' $$,
  'a student marks their own programme as finished'
);
select is((select stage from public.shortlist where programme_id = 'VOL-01'), 'finished', 'the stage finished is saved');
select lives_ok(
  $$ update public.shortlist set stage = 'in_process' where programme_id = 'VOL-01' $$,
  'a student can move a finished programme back'
);
update public.shortlist set stage = 'finished' where programme_id = 'VOL-01';
select throws_ok(
  $$ update public.shortlist set stage = 'won' where programme_id = 'VOL-01' $$,
  '23514', null,
  'there are four stages and no others'
);
-- Anna tries to mark Bram's programme as finished. She can't see his row, so nothing happens.
update public.shortlist set stage = 'finished' where student_id = '00000000-0000-0000-0000-00000000000b';

-- Bram, signed in ---------------------------------------------------------------------------------
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "email": "bram@example.org", "role": "authenticated"}';
select is((select stage from public.shortlist), 'saved', 'nobody else can mark a student''s programme as finished');

-- A staff member ----------------------------------------------------------------------------------
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000c", "email": "staff@example.org", "role": "authenticated"}';
select is((select count(*) from public.shortlist where stage = 'finished'), 1::bigint, 'staff see a finished programme');
update public.shortlist set stage = 'saved' where stage = 'finished';
update public.shortlist set stage = 'finished' where stage = 'saved';
select is((select count(*) from public.shortlist where stage = 'finished'), 1::bigint, 'staff cannot move a programme out of finished');
select is((select count(*) from public.shortlist where stage = 'saved'), 2::bigint, 'staff cannot mark a programme as finished');

-- A like taken back -------------------------------------------------------------------------------
reset role;
set local role service_role;
update public.recommendations set reaction = 'dislike', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'VOL-01';
select is(
  (select stage from public.shortlist where student_id = '00000000-0000-0000-0000-00000000000a' and programme_id = 'VOL-01'),
  'finished',
  'taking a like back leaves a finished programme on the tracker'
);
update public.recommendations set reaction = 'dislike', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'VOL-02';
select is(
  (select count(*) from public.shortlist where student_id = '00000000-0000-0000-0000-00000000000a' and programme_id = 'VOL-02'),
  0::bigint,
  'while a programme still in saved leaves with its like, as before'
);
select is(
  (select count(*) from public.shortlist where student_id = '00000000-0000-0000-0000-00000000000a'),
  1::bigint,
  'so the finished programme is the only one left on her tracker'
);

select * from finish();
rollback;
