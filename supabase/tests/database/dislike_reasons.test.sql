begin;
create extension if not exists pgtap with schema extensions;

select plan(15);

-- The column ------------------------------------------------------------------------------------
select has_column('public', 'recommendations', 'dislike_reason', 'a card can hold why the student said not for me');

insert into public.staff (email) values ('staff@example.org');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'anna@example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'bram@example.org'),
  ('00000000-0000-0000-0000-00000000000c', 'staff@example.org');

-- The server functions (service role) write a programme, a conversation, its analysis and a card ---
set local role service_role;

insert into public.programmes (id, name, source_tab, type, main_field, experience_level, costs, languages, location, deadline_status, good_fit_for) values
  ('VOL-01', 'Bermbeheer met vrijwilligers', 'Volunteer work', 'Volunteering', 'Nature & Biodiversity', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like working outside.');

insert into public.conversations (id, student_id, route, language) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'land', 'nl');

insert into public.messages (id, conversation_id, role, text, blocks, step) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'student',
   'Ik vergat de tijd toen ik met boeren over een droogtekaart praatte.', '[{"type": "text", "text": "..."}]', 2);

insert into public.analyses (id, conversation_id, version, route, written_by, confirmed_at, points) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'land', 'guide', now(),
   '[{"id": "p1", "category": "energy", "text": "Je krijgt energie van uitleggen aan mensen in het veld.",
      "quote": "met boeren over een droogtekaart praatte", "source": "message",
      "message_id": "20000000-0000-0000-0000-000000000001"}]');

select lives_ok(
  $$ select public.save_recommendations(
       '{"conversation_id": "10000000-0000-0000-0000-000000000001", "analysis_id": "30000000-0000-0000-0000-000000000001",
         "batch_number": 1, "total": 1, "candidates": 1}'::jsonb,
       '[{"programme_id": "VOL-01", "position": 1,
          "why": [{"text": "Je legt graag iets uit aan mensen in het veld.", "point_id": "p1"}]}]'::jsonb) $$,
  'a card is saved'
);

-- The rules for a reason ------------------------------------------------------------------------
select throws_ok(
  $$ update public.recommendations set dislike_reason = 'Te ver weg.' where programme_id = 'VOL-01' $$,
  '23514', null,
  'a card without an answer cannot hold a reason'
);
select throws_ok(
  $$ update public.recommendations set reaction = 'like', reacted_at = now(), dislike_reason = 'Te ver weg.' where programme_id = 'VOL-01' $$,
  '23514', null,
  'a liked card cannot hold a reason'
);
select throws_ok(
  $$ update public.recommendations set reaction = 'dislike', reacted_at = now(), dislike_reason = '   ' where programme_id = 'VOL-01' $$,
  '23514', null,
  'a reason is not empty'
);
select throws_ok(
  $$ update public.recommendations set reaction = 'dislike', reacted_at = now(), dislike_reason = repeat('a', 301) where programme_id = 'VOL-01' $$,
  '23514', null,
  'a reason is at most 300 letters'
);
select lives_ok(
  $$ update public.recommendations set reaction = 'dislike', reacted_at = now(), dislike_reason = 'Ik wil liever iets met mensen.' where programme_id = 'VOL-01' $$,
  'a disliked card holds a reason'
);
select throws_ok(
  $$ update public.recommendations set reaction = 'like' where programme_id = 'VOL-01' $$,
  '23514', null,
  'a like over a dislike has to clear the reason too'
);
select lives_ok(
  $$ update public.recommendations set reaction = 'dislike', dislike_reason = null where programme_id = 'VOL-01' $$,
  'a reason can be taken away again'
);
update public.recommendations set dislike_reason = 'Ik wil liever iets met mensen.' where programme_id = 'VOL-01';

-- A visitor who is not signed in ------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok('select dislike_reason from public.recommendations', '42501', null, 'a visitor cannot read reasons');

-- Anna, signed in ---------------------------------------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "email": "anna@example.org", "role": "authenticated"}';

select is(
  (select dislike_reason from public.recommendations where programme_id = 'VOL-01'),
  'Ik wil liever iets met mensen.',
  'a student reads their own reason'
);
select throws_ok(
  $$ update public.recommendations set dislike_reason = 'Iets anders.' where programme_id = 'VOL-01' $$,
  '42501', null,
  'a student cannot change a reason directly: it goes through the server function'
);

-- Bram, signed in: he sees nothing of Anna --------------------------------------------------------
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "email": "bram@example.org", "role": "authenticated"}';
select is(
  (select count(*) from public.recommendations where dislike_reason is not null),
  0::bigint,
  'another student does not see the reason'
);

-- A staff member ----------------------------------------------------------------------------------
-- Since 21 December 2026 the team reads what a student wrote only after the student's yes
-- (privacy_choices.test.sql). Here every student said yes.
reset role;
update public.students set team_may_read = true;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000c", "email": "staff@example.org", "role": "authenticated"}';
select is(
  (select count(*) from public.recommendations where dislike_reason is not null),
  1::bigint,
  'staff can read reasons of students who said yes, to improve the recommendations'
);

-- Deleting a login removes the reasons with the cards ----------------------------------------------
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is(
  (select count(*) from public.recommendations where dislike_reason is not null),
  0::bigint,
  'deleting a login removes the student''s reasons'
);

select * from finish();
rollback;
