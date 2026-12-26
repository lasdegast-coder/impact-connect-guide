begin;
create extension if not exists pgtap with schema extensions;

select plan(10);

-- What Claude noted from a shared CV (supabase/migrations/20261226123524_cv_messages.sql): one
-- message of the kind 'cv' per conversation, written by the server only, read by the student whose
-- conversation it is, never quotable in the analysis, and in the team's transcripts after a yes.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'anna@example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'bram@example.org');
update public.students set team_may_read = true where id = '00000000-0000-0000-0000-00000000000a';

-- The chat function (service role) writes Anna's conversation, one answer and her CV list ----------
set local role service_role;

insert into public.conversations (id, student_id, route, language) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'land', 'nl');

insert into public.messages (id, conversation_id, role, text, blocks, step) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'student',
   'Ik werk het liefst buiten in de natuur.', '[{"type": "text", "text": "..."}]', 2);

select lives_ok(
  $$ insert into public.messages (id, conversation_id, role, text, blocks, step) values
       ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'cv',
        'Stage bij een waterschap', '[{"type": "text", "text": "..."}]', 2) $$,
  'the server saves what was noted from a CV'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, role, text, blocks, step) values
       ('10000000-0000-0000-0000-000000000001', 'cv', 'Penningmeester van een studievereniging', '[]', 2) $$,
  '23505', null,
  'a conversation has at most one CV'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, role, text, blocks, step) values
       ('10000000-0000-0000-0000-000000000001', 'cv', null, '[]', 2) $$,
  '23514', null,
  'a CV message always says what was noted'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, role, text, blocks, step) values
       ('10000000-0000-0000-0000-000000000001', 'website', 'Something', '[]', 2) $$,
  '23514', null,
  'other kinds of messages are still refused'
);

-- A point can rest on the student's own words, never on the CV list -----------------------------
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points) values
       ('10000000-0000-0000-0000-000000000001', 1, 'land', 'guide',
        '[{"id": "p1", "category": "experience", "text": "Je liep stage bij een waterschap.", "quote": "Stage bij een waterschap",
           "source": "message", "message_id": "20000000-0000-0000-0000-000000000002"}]') $$,
  'P0001', null,
  'a point cannot quote the CV list'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points) values
       ('10000000-0000-0000-0000-000000000001', 1, 'land', 'guide',
        '[{"id": "p1", "category": "experience", "text": "Je liep stage bij een waterschap.", "quote": "Stage bij een waterschap",
           "source": "cv", "message_id": null}]') $$,
  'P0001', null,
  'a point that says it rests on a CV is refused'
);

-- Anna reads her own conversation, Bram reads nothing of it --------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "email": "anna@example.org", "role": "authenticated"}';
select results_eq(
  $$ select role, text from public.messages where role = 'cv' $$,
  $$ values ('cv'::text, 'Stage bij een waterschap'::text) $$,
  'the student sees what was noted from her CV'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, role, text, blocks, step) values
       ('10000000-0000-0000-0000-000000000001', 'cv', 'Iets anders', '[]', 2) $$,
  '42501', null,
  'a student cannot write a CV message herself'
);

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "email": "bram@example.org", "role": "authenticated"}';
select is_empty(
  $$ select 1 from public.messages where role = 'cv' $$,
  'another student sees nothing of it'
);

-- The team's transcripts (the dashboard) hold it, because Anna said yes ---------------------------
reset role;
select results_eq(
  $$ select role from public.readable_transcripts where conversation_id = '10000000-0000-0000-0000-000000000001' order by seq $$,
  $$ values ('student'::text), ('cv'::text) $$,
  'the team reads the CV list along with the conversation, after the student''s yes'
);

select * from finish();
rollback;
