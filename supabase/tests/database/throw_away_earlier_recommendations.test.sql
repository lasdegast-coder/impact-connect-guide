begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

select ok(
  not has_table_privilege('anon', 'public.recommendations', 'delete'),
  'a visitor cannot delete cards'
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
  ('VOL-02', 'Voedselbos onderhouden', 'Volunteer work', 'Volunteering', 'Food & Agriculture', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like working with their hands.');

-- Anna has a closed conversation (1) and an open one (3). Bram has a closed one (2).
insert into public.conversations (id, student_id, route, language, ended_at) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'land', 'nl', now()),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', 'land', 'nl', now()),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 'island', 'nl', null);

insert into public.messages (id, conversation_id, role, text, blocks, step) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'student',
   'Ik wil graag buiten werken.', '[{"type": "text", "text": "..."}]', 2),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'student',
   'Ik wil graag buiten werken.', '[{"type": "text", "text": "..."}]', 2),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 'student',
   'Ik wil graag buiten werken.', '[{"type": "text", "text": "..."}]', 2);

insert into public.analyses (id, conversation_id, version, route, written_by, confirmed_at, points)
select
  ('30000000-0000-0000-0000-00000000000' || number)::uuid,
  ('10000000-0000-0000-0000-00000000000' || number)::uuid,
  1, case number when 3 then 'island' else 'land' end, 'guide', now(),
  jsonb_build_array(jsonb_build_object(
    'id', 'p1', 'category', 'enjoy', 'text', 'Je werkt graag buiten.', 'quote', 'buiten werken',
    'source', 'message', 'message_id', '20000000-0000-0000-0000-00000000000' || number))
from generate_series(1, 3) as number;

select lives_ok(
  $$ select public.save_recommendations(
       jsonb_build_object(
         'conversation_id', '10000000-0000-0000-0000-00000000000' || number,
         'analysis_id', '30000000-0000-0000-0000-00000000000' || number,
         'batch_number', 1, 'total', 2, 'candidates', 2),
       '[{"programme_id": "VOL-01", "position": 1, "why": [{"text": "Je bent hier buiten.", "point_id": "p1"}]},
         {"programme_id": "VOL-02", "position": 2, "why": [{"text": "Je bent hier ook buiten.", "point_id": "p1"}]}]'::jsonb)
     from generate_series(1, 3) as number $$,
  'every conversation gets two cards'
);

-- Anna saved a programme in her closed conversation, and moved it along.
update public.recommendations set reaction = 'like', reacted_at = now()
where conversation_id = '10000000-0000-0000-0000-000000000001' and programme_id = 'VOL-01';
update public.shortlist set stage = 'applied' where student_id = '00000000-0000-0000-0000-00000000000a';

-- A visitor who isn't signed in ------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok(
  $$ delete from public.recommendations $$,
  '42501', null,
  'a visitor cannot throw cards away'
);

-- A staff member, also of students who let the team read along ------------------------------------
reset role;
update public.students set team_may_read = true;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000c", "email": "staff@example.org", "role": "authenticated"}';
select lives_ok($$ delete from public.recommendations $$, 'a staff member can try');
select is((select count(*) from public.recommendations), 6::bigint, 'but every card of the students is still there');

-- Anna, signed in ---------------------------------------------------------------------------------
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "email": "anna@example.org", "role": "authenticated"}';
select lives_ok(
  $$ delete from public.recommendations where conversation_id = '10000000-0000-0000-0000-000000000003' $$,
  'Anna can try to throw away the cards of her open conversation'
);
select is(
  (select count(*) from public.recommendations where conversation_id = '10000000-0000-0000-0000-000000000003'),
  2::bigint,
  'but the cards of an open conversation stay'
);
select lives_ok(
  $$ delete from public.recommendations where conversation_id = '10000000-0000-0000-0000-000000000002' $$,
  'Anna can try to throw away the cards of Bram'
);
select lives_ok(
  $$ delete from public.recommendations where conversation_id = '10000000-0000-0000-0000-000000000001' $$,
  'Anna throws away the cards of her closed conversation'
);
select is(
  (select count(*) from public.recommendations where conversation_id = '10000000-0000-0000-0000-000000000001'),
  0::bigint,
  'and they are gone'
);
select is(
  (select stage from public.shortlist where programme_id = 'VOL-01'),
  'applied',
  'what she saved is still on her tracker, in the same stage'
);
select throws_ok(
  $$ delete from public.recommendation_batches $$,
  '42501', null,
  'a student cannot delete the batches, which the daily limit counts'
);

-- What is left --------------------------------------------------------------------------------------
reset role;
select is(
  (select count(*) from public.recommendations where student_id = '00000000-0000-0000-0000-00000000000b'),
  2::bigint,
  'the cards of Bram are still there'
);
select is((select count(*) from public.recommendations), 4::bigint, 'only the two cards of the closed conversation are gone');
select is((select count(*) from public.recommendation_batches), 3::bigint, 'every batch is still there');
select is(
  (select count(*) from public.conversations where student_id = '00000000-0000-0000-0000-00000000000a'),
  2::bigint,
  'the conversations themselves are still there'
);

select * from finish();
rollback;
