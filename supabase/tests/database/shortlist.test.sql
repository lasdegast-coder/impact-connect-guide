begin;
create extension if not exists pgtap with schema extensions;

select plan(40);

-- The table and its security rules ---------------------------------------------------------------
select has_table('public', 'shortlist', 'the shortlist table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.shortlist'::regclass), 'row level security is on for shortlist');
select ok(
  not has_table_privilege('anon', 'public.shortlist', 'select'),
  'a visitor has no rights on the tracker'
);
select ok(
  not has_table_privilege('authenticated', 'public.shortlist', 'insert'),
  'a signed-in student has no right to add a row'
);

insert into public.staff (email) values ('staff@example.org');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'anna@example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'bram@example.org'),
  ('00000000-0000-0000-0000-00000000000c', 'staff@example.org');

-- The server functions (service role) write programmes, conversations, analyses and cards ---------
set local role service_role;

insert into public.programmes (id, name, source_tab, type, main_field, experience_level, costs, languages, location, deadline_status, good_fit_for) values
  ('VOL-01', 'Bermbeheer met vrijwilligers', 'Volunteer work', 'Volunteering', 'Nature & Biodiversity', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like working outside.'),
  ('VOL-02', 'Voedselbos onderhouden', 'Volunteer work', 'Volunteering', 'Food & Agriculture', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like working with their hands.'),
  ('SUM-01', 'Living Landscapes', 'Summer School Programmes', 'Summer school', 'Nature & Biodiversity', 3, 'Costs money', '{English}', 'Utrecht', 'Closed', 'Students who want to connect landscape and society.');

-- Anna has two conversations, Bram one.
insert into public.conversations (id, student_id, route, language) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'land', 'nl'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', 'land', 'nl'),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 'island', 'nl');

insert into public.messages (id, conversation_id, role, text, blocks, step) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'student',
   'Ik vergat de tijd toen ik met boeren over een droogtekaart praatte.', '[{"type": "text", "text": "..."}]', 2),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'student',
   'Ik wil graag buiten werken.', '[{"type": "text", "text": "..."}]', 2),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 'student',
   'Ik ben het liefst met mijn handen bezig.', '[{"type": "text", "text": "..."}]', 2);

insert into public.analyses (id, conversation_id, version, route, written_by, confirmed_at, points) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'land', 'guide', now(),
   '[{"id": "p1", "category": "energy", "text": "Je krijgt energie van uitleggen aan mensen in het veld.",
      "quote": "met boeren over een droogtekaart praatte", "source": "message",
      "message_id": "20000000-0000-0000-0000-000000000001"}]'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 1, 'land', 'guide', now(),
   '[{"id": "p1", "category": "enjoy", "text": "Je werkt graag buiten.",
      "quote": "buiten werken", "source": "message",
      "message_id": "20000000-0000-0000-0000-000000000002"}]'),
  ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 1, 'island', 'guide', now(),
   '[{"id": "p1", "category": "enjoy", "text": "Je bent graag met je handen bezig.",
      "quote": "met mijn handen bezig", "source": "message",
      "message_id": "20000000-0000-0000-0000-000000000003"}]');

select lives_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 1, "total": 3, "candidates": 3}'::jsonb,
       '[{"programme_id": "VOL-01", "position": 1, "why": [{"text": "Je legt graag iets uit aan mensen in het veld.", "point_id": "p1"}]},
         {"programme_id": "SUM-01", "position": 2, "why": [{"text": "Je praat graag met mensen over hun land.", "point_id": "p1"}]}]'::jsonb) $$,
  'Anna gets two cards in her first conversation'
);
select lives_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000002", "analysis_id": "30000000-0000-0000-0000-000000000002",
         "batch_number": 1, "total": 3, "candidates": 3}'::jsonb,
       '[{"programme_id": "VOL-01", "position": 1, "why": [{"text": "Je bent hier de hele dag buiten.", "point_id": "p1"}]}]'::jsonb) $$,
  'Bram gets one card'
);
select lives_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000003", "analysis_id": "30000000-0000-0000-0000-000000000003",
         "batch_number": 1, "total": 3, "candidates": 3}'::jsonb,
       '[{"programme_id": "VOL-01", "position": 1, "why": [{"text": "Je werkt hier met je handen.", "point_id": "p1"}]}]'::jsonb) $$,
  'Anna gets the same programme in her second conversation'
);

select is((select count(*) from public.shortlist), 0::bigint, 'cards alone put nothing on a tracker');

-- A like puts a programme on the tracker ---------------------------------------------------------
update public.recommendations set reaction = 'like', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'VOL-01';
select is(
  (select stage from public.shortlist where student_id = '00000000-0000-0000-0000-00000000000a' and programme_id = 'VOL-01'),
  'saved',
  'a like puts the programme on the student''s tracker, in saved'
);
-- The same like once more, and a like on the same programme in Anna's other conversation.
update public.recommendations set reaction = 'like', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'VOL-01';
update public.recommendations set reaction = 'like', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000003' and programme_id = 'VOL-01';
select is(
  (select count(*) from public.shortlist where student_id = '00000000-0000-0000-0000-00000000000a'),
  1::bigint,
  'a programme is on a tracker once, however often it gets a like'
);
update public.recommendations set reaction = 'dislike', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'SUM-01';
select is(
  (select count(*) from public.shortlist where programme_id = 'SUM-01'),
  0::bigint,
  'a dislike puts nothing on the tracker'
);

-- Taking a like back -----------------------------------------------------------------------------
update public.recommendations set reaction = 'dislike', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'VOL-01';
select is(
  (select count(*) from public.shortlist where student_id = '00000000-0000-0000-0000-00000000000a' and programme_id = 'VOL-01'),
  1::bigint,
  'a programme stays while another card of the student still has a like on it'
);
update public.recommendations set reaction = null, reacted_at = null
where conversation_id = '10000000-0000-0000-0000-000000000003' and programme_id = 'VOL-01';
select is(
  (select count(*) from public.shortlist where student_id = '00000000-0000-0000-0000-00000000000a' and programme_id = 'VOL-01'),
  0::bigint,
  'taking the last like back takes the programme off the tracker'
);

-- Anna likes both her programmes, Bram likes his one.
update public.recommendations set reaction = 'like', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000001';
update public.recommendations set reaction = 'like', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000002';
select is((select count(*) from public.shortlist), 3::bigint, 'every student has their own tracker');
select throws_ok(
  $$ insert into public.shortlist (student_id, programme_id) values ('00000000-0000-0000-0000-00000000000a', 'VOL-01') $$,
  '23505', null,
  'a programme is on a student''s tracker at most once'
);
select throws_ok(
  $$ update public.shortlist set stage = 'rejected' where programme_id = 'SUM-01' $$,
  '23514', null,
  'a stage that does not exist is refused'
);
-- An old moment on every row, to see below that a move sets a new one.
update public.shortlist set added_at = '2000-01-01', stage_changed_at = '2000-01-01' where stage = 'saved';

-- A visitor who is not signed in ------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok('select * from public.shortlist', '42501', null, 'a visitor cannot read a tracker');

-- Anna, signed in ---------------------------------------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "email": "anna@example.org", "role": "authenticated"}';

select is((select count(*) from public.shortlist), 2::bigint, 'a student sees their own tracker');
select lives_ok(
  $$ update public.shortlist set stage = 'applied' where programme_id = 'VOL-01' $$,
  'a student moves their own programme to another stage'
);
select is((select stage from public.shortlist where programme_id = 'VOL-01'), 'applied', 'the new stage is saved');
select ok(
  (select stage_changed_at > '2001-01-01'::timestamptz from public.shortlist where programme_id = 'VOL-01'),
  'the moment of the move is kept'
);
select ok(
  (select added_at < '2001-01-01'::timestamptz from public.shortlist where programme_id = 'VOL-01'),
  'the moment it was added stays as it was'
);
select ok(
  (select stage_changed_at < '2001-01-01'::timestamptz from public.shortlist where programme_id = 'SUM-01'),
  'a programme that was not moved keeps its moment'
);
select throws_ok(
  $$ update public.shortlist set stage = 'won' where programme_id = 'VOL-01' $$,
  '23514', null,
  'a student cannot invent a stage'
);
select throws_ok(
  $$ update public.shortlist set programme_id = 'VOL-02' where programme_id = 'VOL-01' $$,
  '42501', null,
  'a student can change the stage and nothing else: not the programme'
);
select throws_ok(
  $$ update public.shortlist set student_id = '00000000-0000-0000-0000-00000000000b' where programme_id = 'VOL-01' $$,
  '42501', null,
  'a student cannot hand a row to someone else'
);
select throws_ok(
  $$ insert into public.shortlist (student_id, programme_id) values ('00000000-0000-0000-0000-00000000000a', 'VOL-02') $$,
  '42501', null,
  'a student cannot put a programme on the tracker directly: that takes a like'
);
-- Anna tries to move and remove Bram's programme. She can't see his row, so nothing happens.
update public.shortlist set stage = 'in_process' where student_id = '00000000-0000-0000-0000-00000000000b';
delete from public.shortlist where student_id = '00000000-0000-0000-0000-00000000000b';
select lives_ok(
  $$ delete from public.shortlist where programme_id = 'SUM-01' $$,
  'a student takes their own programme off the tracker'
);
select is((select count(*) from public.shortlist), 1::bigint, 'and then it is gone from their tracker');

-- Bram, signed in: he sees nothing of Anna, and Anna changed nothing of his -----------------------
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "email": "bram@example.org", "role": "authenticated"}';
select is((select count(*) from public.shortlist), 1::bigint, 'another student sees only their own tracker');
select is((select stage from public.shortlist), 'saved', 'and nobody else moved or removed their programme');

-- A staff member ----------------------------------------------------------------------------------
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000c", "email": "staff@example.org", "role": "authenticated"}';
select is((select count(*) from public.shortlist), 2::bigint, 'staff see all trackers');
update public.shortlist set stage = 'in_process' where stage <> 'in_process';
delete from public.shortlist where stage = 'saved';
select is((select count(*) from public.shortlist where stage = 'in_process'), 0::bigint, 'staff cannot move a student''s programme');
select is((select count(*) from public.shortlist), 2::bigint, 'staff cannot take a student''s programme off');

-- A like taken back after the student moved the programme along, and a new like ------------------
reset role;
set local role service_role;
update public.recommendations set reaction = 'dislike', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'VOL-01';
select is(
  (select stage from public.shortlist where student_id = '00000000-0000-0000-0000-00000000000a' and programme_id = 'VOL-01'),
  'applied',
  'taking a like back leaves a programme the student already applied to'
);
-- Anna took SUM-01 off her tracker above. Its card still has the like.
select is(
  (select reaction from public.recommendations where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'SUM-01'),
  'like',
  'taking a programme off the tracker does not change the like on the card'
);
update public.recommendations set reaction = 'dislike', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'SUM-01';
update public.recommendations set reaction = 'like', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'SUM-01';
select is(
  (select stage from public.shortlist where student_id = '00000000-0000-0000-0000-00000000000a' and programme_id = 'SUM-01'),
  'saved',
  'a new like puts a programme back that was taken off'
);

-- A programme that leaves the sheet, and a login that is deleted ---------------------------------
reset role;
delete from public.programmes where id = 'SUM-01';
select is(
  (select count(*) from public.shortlist where programme_id = 'SUM-01'),
  0::bigint,
  'when a programme is removed, it leaves the trackers'
);
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is(
  (select count(*) from public.shortlist where student_id = '00000000-0000-0000-0000-00000000000a'),
  0::bigint,
  'deleting a login removes the student''s tracker'
);
select is((select count(*) from public.shortlist), 1::bigint, 'and leaves the tracker of the others alone');

select * from finish();
rollback;
