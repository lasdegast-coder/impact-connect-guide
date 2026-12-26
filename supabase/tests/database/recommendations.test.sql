begin;
create extension if not exists pgtap with schema extensions;

select plan(38);

-- The tables and their security rules ------------------------------------------------------------
select has_table('public', 'recommendation_batches', 'the recommendation_batches table exists');
select has_table('public', 'recommendations', 'the recommendations table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.recommendation_batches'::regclass), 'row level security is on for recommendation_batches');
select ok((select relrowsecurity from pg_class where oid = 'public.recommendations'::regclass), 'row level security is on for recommendations');
select ok(
  not has_function_privilege('anon', 'public.save_recommendations(jsonb, jsonb)', 'execute'),
  'a visitor cannot save cards'
);
select ok(
  not has_function_privilege('authenticated', 'public.save_recommendations(jsonb, jsonb)', 'execute'),
  'a signed-in student or staff member cannot save cards'
);
select ok(
  has_function_privilege('service_role', 'public.save_recommendations(jsonb, jsonb)', 'execute'),
  'the recommend server function can save cards'
);

insert into public.staff (email) values ('staff@example.org');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'anna@example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'bram@example.org'),
  ('00000000-0000-0000-0000-00000000000c', 'staff@example.org');

-- The server functions (service role) write programmes, two conversations and their analyses ------
set local role service_role;

insert into public.programmes (id, name, source_tab, type, main_field, experience_level, costs, languages, location, deadline_status, good_fit_for) values
  ('VOL-01', 'Bermbeheer met vrijwilligers', 'Volunteer work', 'Volunteering', 'Nature & Biodiversity', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like working outside.'),
  ('VOL-02', 'Voedselbos onderhouden', 'Volunteer work', 'Volunteering', 'Food & Agriculture', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like working with their hands.'),
  ('SUM-01', 'Living Landscapes', 'Summer School Programmes', 'Summer school', 'Nature & Biodiversity', 3, 'Costs money', '{English}', 'Utrecht', 'Closed', 'Students who want to connect landscape and society.');

insert into public.conversations (id, student_id, route, language) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'land', 'nl'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', 'land', 'nl');

insert into public.messages (id, conversation_id, role, text, blocks, step) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'student',
   'Ik vergat de tijd toen ik met boeren over een droogtekaart praatte.', '[{"type": "text", "text": "..."}]', 2),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'student',
   'Ik wil graag buiten werken.', '[{"type": "text", "text": "..."}]', 2);

insert into public.analyses (id, conversation_id, version, route, written_by, confirmed_at, points) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'land', 'guide', now(),
   '[{"id": "p1", "category": "energy", "text": "Je krijgt energie van uitleggen aan mensen in het veld.",
      "quote": "met boeren over een droogtekaart praatte", "source": "message",
      "message_id": "20000000-0000-0000-0000-000000000001"},
     {"id": "p2", "category": "enjoy", "text": "Je vergeet de tijd als je met mensen praat.",
      "quote": "Ik vergat de tijd", "source": "message",
      "message_id": "20000000-0000-0000-0000-000000000001"}]'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 1, 'land', 'guide', now(),
   '[{"id": "p1", "category": "enjoy", "text": "Je werkt graag buiten.",
      "quote": "buiten werken", "source": "message",
      "message_id": "20000000-0000-0000-0000-000000000002"}]');

-- Saving a batch ----------------------------------------------------------------------------------
select lives_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 1, "filters": {"languages": ["Dutch", "English"], "locations": ["Utrecht"]},
         "total": 3, "candidates": 3, "model": "test", "input_tokens": 100, "output_tokens": 50,
         "cache_read_tokens": 0, "cache_write_tokens": 0, "cost_usd": 0.001}'::jsonb,
       '[{"programme_id": "VOL-01", "position": 1,
          "why": [{"text": "Je legt graag iets uit aan mensen in het veld.", "point_id": "p1"}]},
         {"programme_id": "SUM-01", "position": 2,
          "why": [{"text": "Je praat graag met mensen over hun land.", "point_id": "p1"},
                  {"text": "Je vergeet de tijd in zulke gesprekken.", "point_id": "p2"}]}]'::jsonb) $$,
  'a batch with two cards is saved'
);
select is(
  (select student_id from public.recommendation_batches where conversation_id = '10000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-00000000000a'::uuid,
  'a batch gets its student from the conversation'
);
select is(
  (select count(*) from public.recommendations where student_id = '00000000-0000-0000-0000-00000000000a'),
  2::bigint,
  'the cards get their student from the conversation'
);
select throws_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 1, "total": 3, "candidates": 3}'::jsonb,
       '[{"programme_id": "VOL-02", "position": 1, "why": [{"text": "Je werkt graag met mensen.", "point_id": "p1"}]}]'::jsonb) $$,
  '23505', null,
  'two batches of one conversation cannot share a number'
);
select throws_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 2, "total": 3, "candidates": 3}'::jsonb,
       '[{"programme_id": "VOL-02", "position": 1, "why": [{"text": "Je werkt graag met mensen.", "point_id": "p1"}]},
         {"programme_id": "VOL-01", "position": 2, "why": [{"text": "Je legt graag iets uit.", "point_id": "p1"}]}]'::jsonb) $$,
  '23505', null,
  'a programme is shown at most once in a conversation'
);
select is(
  (select count(*) from public.recommendation_batches where conversation_id = '10000000-0000-0000-0000-000000000001'),
  1::bigint,
  'when one card is refused, nothing of that batch is saved'
);

-- The why-line rules ------------------------------------------------------------------------------
select throws_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 2, "total": 3, "candidates": 3}'::jsonb,
       '[{"programme_id": "VOL-02", "position": 1, "why": [{"text": "Je bent een geboren leider.", "point_id": "p9"}]}]'::jsonb) $$,
  'P0001', null,
  'a why-line that names a point that is not in the analysis is refused'
);
select throws_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 2, "total": 3, "candidates": 3}'::jsonb,
       '[{"programme_id": "VOL-02", "position": 1, "why": []}]'::jsonb) $$,
  'P0001', null,
  'a card without a why-line is refused'
);
select throws_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 2, "total": 3, "candidates": 3}'::jsonb,
       '[{"programme_id": "VOL-02", "position": 1, "why": [{"text": "Mail naar anna@example.org voor meer.", "point_id": "p1"}]}]'::jsonb) $$,
  'P0001', null,
  'a why-line with contact details is refused'
);
select throws_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 2, "total": 3, "candidates": 3}'::jsonb,
       '[{"programme_id": "VOL-02", "position": 1, "why": [{"text": "  ", "point_id": "p1"}]}]'::jsonb) $$,
  'P0001', null,
  'a why-line without a sentence is refused'
);
select throws_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 2, "total": 3, "candidates": 3}'::jsonb,
       '[{"programme_id": "XXX-99", "position": 1, "why": [{"text": "Je werkt graag met mensen.", "point_id": "p1"}]}]'::jsonb) $$,
  '23503', null,
  'a card for a programme that does not exist is refused'
);
select throws_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "batch_number": 2, "total": 3, "candidates": 3}'::jsonb,
       '[]'::jsonb) $$,
  'P0001', null,
  'a batch without the analysis it was made from is refused'
);
select lives_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 2, "total": 3, "candidates": 0}'::jsonb,
       '[]'::jsonb) $$,
  'a batch without cards is saved: nothing passed the filters'
);
select lives_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000002", "analysis_id": "30000000-0000-0000-0000-000000000002",
         "batch_number": 1, "total": 3, "candidates": 3}'::jsonb,
       '[{"programme_id": "VOL-01", "position": 1, "why": [{"text": "Je werkt graag buiten.", "point_id": "p1"}]}]'::jsonb) $$,
  'the same programme can be shown in another student''s conversation'
);
select throws_ok(
  $$ insert into public.recommendations (batch_id, conversation_id, programme_id, position, why)
     values (
       (select id from public.recommendation_batches
        where conversation_id = '10000000-0000-0000-0000-000000000001' and batch_number = 1),
       '10000000-0000-0000-0000-000000000002', 'VOL-02', 9,
       '[{"text": "Je werkt graag buiten.", "point_id": "p1"}]') $$,
  'P0001', null,
  'a card cannot hang under a batch of another conversation'
);

-- Like and dislike (written by the server function in a later step) ------------------------------
select lives_ok(
  $$ update public.recommendations set reaction = 'like', reacted_at = now()
     where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'VOL-01' $$,
  'a like is saved with the moment it was given'
);
select throws_ok(
  $$ update public.recommendations set reaction = 'dislike'
     where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'SUM-01' $$,
  '23514', null,
  'a reaction needs the moment it was given'
);
select throws_ok(
  $$ update public.recommendations set reaction = 'maybe', reacted_at = now()
     where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'SUM-01' $$,
  '23514', null,
  'a reaction is a like or a dislike, nothing else'
);

-- A visitor who is not signed in ------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok('select * from public.recommendation_batches', '42501', null, 'a visitor cannot read batches');
select throws_ok('select * from public.recommendations', '42501', null, 'a visitor cannot read cards');

-- Anna, signed in ---------------------------------------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "email": "anna@example.org", "role": "authenticated"}';

select is((select count(*) from public.recommendation_batches), 2::bigint, 'a student sees their own batches');
select is((select count(*) from public.recommendations), 2::bigint, 'a student sees their own cards');
select throws_ok(
  $$ insert into public.recommendations (batch_id, conversation_id, programme_id, position, why)
     values (
       (select id from public.recommendation_batches where batch_number = 1),
       '10000000-0000-0000-0000-000000000001', 'VOL-02', 3,
       '[{"text": "Je werkt graag met mensen.", "point_id": "p1"}]') $$,
  '42501', null,
  'a student cannot add a card themselves'
);
select throws_ok(
  $$ update public.recommendations set reaction = 'like', reacted_at = now() where programme_id = 'SUM-01' $$,
  '42501', null,
  'a student cannot change a card directly: likes go through the server function'
);
select throws_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 3, "total": 3, "candidates": 3}'::jsonb,
       '[]'::jsonb) $$,
  '42501', null,
  'a student cannot save a batch themselves'
);

-- Bram, signed in: he sees nothing of Anna --------------------------------------------------------
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "email": "bram@example.org", "role": "authenticated"}';
select is((select count(*) from public.recommendation_batches), 1::bigint, 'another student sees only their own batch');
select is((select count(*) from public.recommendations), 1::bigint, 'another student sees only their own card');

-- A staff member ----------------------------------------------------------------------------------
-- Since 21 December 2026 the team reads what a student wrote only after the student's yes
-- (privacy_choices.test.sql). Here every student said yes.
reset role;
update public.students set team_may_read = true;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000c", "email": "staff@example.org", "role": "authenticated"}';
select is((select count(*) from public.recommendation_batches), 3::bigint, 'staff see all batches of students who said yes');
select is((select count(*) from public.recommendations), 3::bigint, 'staff see all cards of students who said yes');

-- A programme that leaves the sheet, and a login that is deleted ---------------------------------
reset role;
delete from public.programmes where id = 'SUM-01';
select is(
  (select count(*) from public.recommendations where programme_id = 'SUM-01'),
  0::bigint,
  'when a programme is removed, its cards go with it'
);
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is(
  (select count(*) from public.recommendation_batches where student_id = '00000000-0000-0000-0000-00000000000a')
    + (select count(*) from public.recommendations where student_id = '00000000-0000-0000-0000-00000000000a'),
  0::bigint,
  'deleting a login removes the student''s batches and cards'
);

select * from finish();
rollback;
