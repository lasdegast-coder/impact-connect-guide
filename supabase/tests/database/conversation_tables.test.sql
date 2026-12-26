begin;
create extension if not exists pgtap with schema extensions;

select plan(67);

-- The tables and their security rules ------------------------------------------------------------
select has_table('public', 'students', 'the students table exists');
select has_table('public', 'conversations', 'the conversations table exists');
select has_table('public', 'messages', 'the messages table exists');
select has_table('public', 'analyses', 'the analyses table exists');
select has_table('public', 'talk_requests', 'the talk_requests table exists');

select ok((select relrowsecurity from pg_class where oid = 'public.students'::regclass), 'row level security is on for students');
select ok((select relrowsecurity from pg_class where oid = 'public.conversations'::regclass), 'row level security is on for conversations');
select ok((select relrowsecurity from pg_class where oid = 'public.messages'::regclass), 'row level security is on for messages');
select ok((select relrowsecurity from pg_class where oid = 'public.analyses'::regclass), 'row level security is on for analyses');
select ok((select relrowsecurity from pg_class where oid = 'public.talk_requests'::regclass), 'row level security is on for talk_requests');

insert into public.staff (email) values ('staff@example.org');

-- Signing in creates a student row ----------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'Anna@Example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'bram@example.org'),
  ('00000000-0000-0000-0000-00000000000c', 'staff@example.org');

select is(
  (select email from public.students where id = '00000000-0000-0000-0000-00000000000a'),
  'anna@example.org',
  'a new login gets a student row, with the email in lower case'
);
select is(
  (select language from public.students where id = '00000000-0000-0000-0000-00000000000a'),
  'nl',
  'a new student starts in Dutch'
);

update auth.users set email = 'anna.new@example.org' where id = '00000000-0000-0000-0000-00000000000a';
select is(
  (select email from public.students where id = '00000000-0000-0000-0000-00000000000a'),
  'anna.new@example.org',
  'a changed login email is copied to the student row'
);

-- The chat function (service role) writes a conversation for Anna -------------------------------
set local role service_role;

insert into public.conversations (id, student_id, route, language)
values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'island', 'nl');

insert into public.messages (id, conversation_id, role, text, blocks, step) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'guide',
   'Welkom. Wat maakte dat je dit gesprek nu wilde voeren?', '[{"type": "text", "text": "Welkom."}]', 2),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'student',
   E'Ik vergat de tijd toen ik met boeren\nover een droogtekaart praatte.', '[{"type": "text", "text": "..."}]', 2);

select is(
  (select student_id from public.messages where id = '20000000-0000-0000-0000-000000000002'),
  '00000000-0000-0000-0000-00000000000a'::uuid,
  'a message gets its student from the conversation'
);
select ok(
  (select seq from public.messages where id = '20000000-0000-0000-0000-000000000001')
    < (select seq from public.messages where id = '20000000-0000-0000-0000-000000000002'),
  'messages are numbered in the order they were written'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, student_id, role, text, blocks, step)
     values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'student', 'x', '[]', 2) $$,
  'P0001', null,
  'a message for a student who does not own the conversation is refused'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, role, text, blocks, step)
     values ('10000000-0000-0000-0000-000000000009', 'student', 'x', '[]', 2) $$,
  'P0001', null,
  'a message for a conversation that does not exist is refused'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, role, blocks, step)
     values ('10000000-0000-0000-0000-000000000001', 'student', '[]', 2) $$,
  '23514', null,
  'a student message must have text'
);

-- The analysis rules ------------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.analyses (id, conversation_id, version, route, written_by, points, practical_constraints, avoid)
     values ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'island', 'guide',
       '[{"id": "p1", "category": "energy", "text": "Je krijgt energie van uitleggen aan mensen in het veld.",
          "quote": "met boeren over een droogtekaart praatte", "source": "message",
          "message_id": "20000000-0000-0000-0000-000000000002"},
         {"id": "p2", "category": "experience", "text": "Je hebt met boeren gewerkt.",
          "quote": "Ik vergat de tijd", "source": "message",
          "message_id": "20000000-0000-0000-0000-000000000002"}]',
       '{"hours": "about 8 hours a week", "language": "Dutch or English"}',
       '{"hele dagen achter een scherm"}') $$,
  'an analysis whose points quote the student''s message is saved'
);
select lives_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points)
     values ('10000000-0000-0000-0000-000000000001', 2, 'island', 'student',
       '[{"id": "p1", "category": "energy", "text": "Je krijgt energie van uitleggen aan mensen in het veld.",
          "quote": "met boeren\n  over een droogtekaart", "source": "message",
          "message_id": "20000000-0000-0000-0000-000000000002",
          "corrected_text": "Ik krijg vooral energie van buiten zijn.", "corrected_at": "2026-12-10T10:00:00Z"}]') $$,
  'a correction is saved as a new version; spacing differences in the quote do not matter'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points)
     values ('10000000-0000-0000-0000-000000000001', 2, 'island', 'guide', '[]') $$,
  '23505', null,
  'two analyses cannot share a version number'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points)
     values ('10000000-0000-0000-0000-000000000001', 3, 'island', 'guide',
       '[{"id": "p1", "category": "energy", "text": "Je houdt van buiten zijn.",
          "quote": "ik hou van buiten zijn", "source": "message",
          "message_id": "20000000-0000-0000-0000-000000000002"}]') $$,
  'P0001', null,
  'a point whose quote is not word for word in the student''s message is refused'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points)
     values ('10000000-0000-0000-0000-000000000001', 3, 'island', 'guide',
       '[{"id": "p1", "category": "energy", "text": "Je wilde dit gesprek nu voeren.",
          "quote": "dit gesprek nu wilde voeren", "source": "message",
          "message_id": "20000000-0000-0000-0000-000000000001"}]') $$,
  'P0001', null,
  'a quote from the guide''s own message does not count'
);
insert into public.messages (id, conversation_id, role, text, blocks, step) values
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'note',
   'The student confirmed the analysis and loves policy work.', '"The student confirmed the analysis."', 4);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points)
     values ('10000000-0000-0000-0000-000000000001', 3, 'island', 'guide',
       '[{"id": "p1", "category": "enjoy", "text": "Je houdt van beleidswerk.",
          "quote": "loves policy work", "source": "message",
          "message_id": "20000000-0000-0000-0000-000000000003"}]') $$,
  'P0001', null,
  'a quote from a note by the website does not count either'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points)
     values ('10000000-0000-0000-0000-000000000001', 3, 'island', 'guide',
       '[{"id": "p1", "category": "energy", "text": "Je krijgt energie van het veld.", "quote": "",
          "source": "message", "message_id": "20000000-0000-0000-0000-000000000002"}]') $$,
  'P0001', null,
  'a point without a literal quote is refused'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points)
     values ('10000000-0000-0000-0000-000000000001', 3, 'island', 'guide',
       '[{"id": "p1", "category": "energy", "text": "Je krijgt energie van het veld.",
          "quote": "met boeren over een droogtekaart praatte", "source": "message"}]') $$,
  'P0001', null,
  'a point that does not say which message it quotes is refused'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points)
     values ('10000000-0000-0000-0000-000000000001', 3, 'island', 'guide',
       '[{"id": "p1", "category": "salary", "text": "Je wilt 3000 euro verdienen.",
          "quote": "met boeren over een droogtekaart praatte", "source": "message",
          "message_id": "20000000-0000-0000-0000-000000000002"}]') $$,
  'P0001', null,
  'a point with an unknown category is refused'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points)
     values ('10000000-0000-0000-0000-000000000001', 3, 'island', 'guide',
       '[{"id": "p1", "category": "experience", "text": "Bereikbaar via anna@example.org.",
          "quote": "Research intern at a water board", "source": "cv"}]') $$,
  'P0001', null,
  'a point with an email address is refused'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points)
     values ('10000000-0000-0000-0000-000000000001', 3, 'island', 'guide',
       '[{"id": "p1", "category": "experience", "text": "Je deed een stage.",
          "quote": "call me on 06 1234 5678", "source": "cv"}]') $$,
  'P0001', null,
  'a point whose quote holds a phone number is refused'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points)
     values ('10000000-0000-0000-0000-000000000001', 3, 'island', 'guide',
       '[{"id": "p1", "category": "experience", "text": "Je deed een stage.",
          "quote": "Research intern at a water board", "source": "linkedin"}]') $$,
  'P0001', null,
  'a point with an unknown source is refused'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points)
     values ('10000000-0000-0000-0000-000000000001', 3, 'island', 'guide', '{"text": "not a list"}') $$,
  'P0001', null,
  'points must be a list'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, version, route, written_by, points, practical_constraints)
     values ('10000000-0000-0000-0000-000000000001', 3, 'island', 'guide', '[]', '["not an object"]') $$,
  'P0001', null,
  'practical constraints must be an object'
);
select throws_ok(
  $$ update public.analyses set points = '[{"id": "p1", "category": "energy", "text": "Changed.", "quote": "made up",
       "source": "message", "message_id": "20000000-0000-0000-0000-000000000002"}]'
     where id = '30000000-0000-0000-0000-000000000001' $$,
  'P0001', null,
  'the rules also apply when an analysis is changed'
);
select throws_ok(
  $$ insert into public.analyses (conversation_id, student_id, version, route, written_by)
     values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 3, 'island', 'guide') $$,
  'P0001', null,
  'an analysis for a student who does not own the conversation is refused'
);

-- Talk requests
insert into public.talk_requests (id, conversation_id, analysis_id, analysis_shared)
values ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
        '30000000-0000-0000-0000-000000000001', true);
select is(
  (select student_id from public.talk_requests where id = '40000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-00000000000a'::uuid,
  'a talk request gets its student from the conversation'
);
select lives_ok(
  $$ insert into public.talk_requests (student_id) values ('00000000-0000-0000-0000-00000000000b') $$,
  'a talk request without a conversation is possible (the button is always visible)'
);
select throws_ok(
  $$ insert into public.talk_requests (student_id, analysis_shared) values ('00000000-0000-0000-0000-00000000000b', true) $$,
  '23514', null,
  'an analysis cannot be marked as shared without saying which version'
);

-- A visitor who is not signed in ------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok('select * from public.students', '42501', null, 'a visitor cannot read students');
select throws_ok('select * from public.conversations', '42501', null, 'a visitor cannot read conversations');
select throws_ok('select * from public.messages', '42501', null, 'a visitor cannot read messages');
select throws_ok('select * from public.analyses', '42501', null, 'a visitor cannot read analyses');
select throws_ok('select * from public.talk_requests', '42501', null, 'a visitor cannot read talk requests');

-- Anna, signed in ---------------------------------------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "email": "anna.new@example.org", "role": "authenticated"}';

select results_eq(
  'select id from public.students',
  $$ values ('00000000-0000-0000-0000-00000000000a'::uuid) $$,
  'a student sees only their own student row'
);
select is((select count(*) from public.conversations), 1::bigint, 'a student sees their own conversation');
select is((select count(*) from public.messages), 3::bigint, 'a student sees their own messages');
select is((select count(*) from public.analyses), 2::bigint, 'a student sees every version of their own analysis');
select is((select count(*) from public.talk_requests), 1::bigint, 'a student sees their own talk requests');

select lives_ok(
  $$ update public.students set language = 'en', consent_given_at = now() where id = '00000000-0000-0000-0000-00000000000a' $$,
  'a student can change their language and record their consent'
);
select is(
  (select language from public.students where id = '00000000-0000-0000-0000-00000000000a'),
  'en',
  'the change is saved'
);
select throws_ok(
  $$ update public.students set email = 'other@example.org' where id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', null,
  'a student cannot change their email address here'
);
update public.students set language = 'en' where id = '00000000-0000-0000-0000-00000000000b';
select throws_ok(
  $$ insert into public.conversations (student_id, route, language) values ('00000000-0000-0000-0000-00000000000a', 'land', 'nl') $$,
  '42501', null,
  'a student cannot start a conversation directly (the chat function does)'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, role, text, blocks, step)
     values ('10000000-0000-0000-0000-000000000001', 'student', 'x', '[]', 2) $$,
  '42501', null,
  'a student cannot write messages directly'
);
select throws_ok(
  $$ update public.analyses set confirmed_at = now() $$,
  '42501', null,
  'a student cannot change an analysis directly'
);
select throws_ok(
  $$ insert into public.talk_requests (student_id) values ('00000000-0000-0000-0000-00000000000a') $$,
  '42501', null,
  'a student cannot write talk requests directly'
);
select throws_ok(
  $$ delete from public.conversations $$,
  '42501', null,
  'a student cannot delete conversations directly'
);

-- Bram, signed in: he sees nothing of Anna --------------------------------------------------------
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "email": "bram@example.org", "role": "authenticated"}';

select is((select language from public.students where id = '00000000-0000-0000-0000-00000000000b'), 'nl', 'Anna''s update did not touch Bram''s row');
select is_empty('select * from public.students where id = ''00000000-0000-0000-0000-00000000000a''', 'another student''s row is invisible');
select is_empty('select * from public.conversations', 'another student''s conversations are invisible');
select is_empty('select * from public.messages', 'another student''s messages are invisible');
select is_empty('select * from public.analyses', 'another student''s analyses are invisible');
select is((select count(*) from public.talk_requests), 1::bigint, 'a student sees only their own talk request');

-- A staff member ----------------------------------------------------------------------------------
-- Since 21 December 2026 the team reads what a student wrote only after the student's yes
-- (privacy_choices.test.sql). Here every student said yes.
reset role;
update public.students set team_may_read = true;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000c", "email": "staff@example.org", "role": "authenticated"}';

select is((select count(*) from public.students), 3::bigint, 'staff see all students');
select is((select count(*) from public.conversations), 1::bigint, 'staff see all conversations');
select is((select count(*) from public.messages), 3::bigint, 'staff see all messages (transcripts) of students who said yes');
select is((select count(*) from public.analyses), 2::bigint, 'staff see all analyses of students who said yes');
select throws_ok(
  $$ update public.conversations set step = 9 $$,
  '42501', null,
  'staff cannot change conversations directly'
);

-- Deleting a login removes everything that belongs to the student --------------------------------
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is(
  (select count(*) from public.students where id = '00000000-0000-0000-0000-00000000000a')
    + (select count(*) from public.conversations where student_id = '00000000-0000-0000-0000-00000000000a')
    + (select count(*) from public.messages where student_id = '00000000-0000-0000-0000-00000000000a')
    + (select count(*) from public.analyses where student_id = '00000000-0000-0000-0000-00000000000a')
    + (select count(*) from public.talk_requests where student_id = '00000000-0000-0000-0000-00000000000a'),
  0::bigint,
  'deleting a login removes the student, their conversations, messages, analyses and talk requests'
);

select * from finish();
rollback;
