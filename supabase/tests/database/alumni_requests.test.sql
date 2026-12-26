begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

-- The table and its security rules ---------------------------------------------------------------
select has_table('public', 'alumni_requests', 'the alumni_requests table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.alumni_requests'::regclass), 'row level security is on for alumni_requests');
select ok(
  not has_table_privilege('anon', 'public.alumni_requests', 'select'),
  'a visitor has no rights on alumni requests'
);
select ok(
  not has_table_privilege('authenticated', 'public.alumni_requests', 'insert')
    and not has_table_privilege('authenticated', 'public.alumni_requests', 'update')
    and not has_table_privilege('authenticated', 'public.alumni_requests', 'delete'),
  'a signed-in student can only read: requests are written by the server function'
);

insert into public.staff (email) values ('staff@example.org');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'anna@example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'bram@example.org'),
  ('00000000-0000-0000-0000-00000000000c', 'staff@example.org');

-- The server functions (service role) write a programme, two alumni and two conversations ---------
set local role service_role;

insert into public.programmes (id, name, source_tab, type, main_field, experience_level, costs, languages, location, deadline_status, good_fit_for) values
  ('VOL-01', 'Bermbeheer met vrijwilligers', 'Volunteer work', 'Volunteering', 'Nature & Biodiversity', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like working outside.');

insert into public.alumni (id, responded_at, full_name, fields_of_interest) values
  ('50000000-0000-0000-0000-000000000001', '2026-09-01T08:00:00Z', 'Alumnus Een', 'Biodiversity, nature policy'),
  ('50000000-0000-0000-0000-000000000002', '2026-09-02T08:00:00Z', 'Alumnus Twee', 'Nature restoration');

insert into public.conversations (id, student_id, route, language) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'land', 'nl'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', 'land', 'nl');

-- Saving a request -------------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.alumni_requests (id, conversation_id, alumnus_id, programme_id, field, question) values
       ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
        '50000000-0000-0000-0000-000000000001', 'VOL-01', 'Nature & Biodiversity', 'Hoe ben je in dit werk terechtgekomen?') $$,
  'the server function saves a request'
);
select is(
  (select student_id from public.alumni_requests where id = '60000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-00000000000a'::uuid,
  'a request gets its student from the conversation'
);
select throws_ok(
  $$ insert into public.alumni_requests (student_id, conversation_id, alumnus_id, field, question) values
       ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000001',
        '50000000-0000-0000-0000-000000000002', 'Nature & Biodiversity', 'Mag ik je iets vragen?') $$,
  'P0001', null,
  'a request cannot name the conversation of another student'
);
select throws_ok(
  $$ insert into public.alumni_requests (conversation_id, alumnus_id, field, question) values
       ('10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001',
        'Nature & Biodiversity', 'Nog een vraag.') $$,
  '23505', null,
  'a student asks an alumnus once'
);
select throws_ok(
  $$ insert into public.alumni_requests (conversation_id, alumnus_id, field, question) values
       ('10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002', 'Nature & Biodiversity', '   ') $$,
  '23514', null,
  'a request needs a question'
);
select throws_ok(
  $$ insert into public.alumni_requests (conversation_id, alumnus_id, field, question) values
       ('10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002', 'Nature & Biodiversity', repeat('a', 1001)) $$,
  '23514', null,
  'a question is at most 1000 characters'
);
select throws_ok(
  $$ insert into public.alumni_requests (conversation_id, alumnus_id, field, question) values
       ('10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000009', 'Nature & Biodiversity', 'Mag ik je iets vragen?') $$,
  '23503', null,
  'a request needs an alumnus who is in the guide'
);
select lives_ok(
  $$ update public.alumni_requests set delivered_at = now() where id = '60000000-0000-0000-0000-000000000001' $$,
  'the server function notes when a request was sent on'
);
-- Anna asks the second alumnus too, and Bram asks the first.
insert into public.alumni_requests (id, conversation_id, alumnus_id, programme_id, field, question) values
  ('60000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
   '50000000-0000-0000-0000-000000000002', 'VOL-01', 'Nature & Biodiversity', 'Wat doe je op een gewone dag?'),
  ('60000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002',
   '50000000-0000-0000-0000-000000000001', 'VOL-01', 'Nature & Biodiversity', 'Wat zou je een student aanraden?');

-- A visitor who is not signed in ------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok('select * from public.alumni_requests', '42501', null, 'a visitor cannot read alumni requests');

-- Anna, signed in ---------------------------------------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "email": "anna@example.org", "role": "authenticated"}';

select is((select count(*) from public.alumni_requests), 2::bigint, 'a student sees their own requests');
select is((select count(*) from public.alumni), 0::bigint, 'a student still cannot read the alumni table itself');
select throws_ok(
  $$ insert into public.alumni_requests (student_id, alumnus_id, field, question) values
       ('00000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-000000000001', 'Nature & Biodiversity', 'Direct in de database.') $$,
  '42501', null,
  'a student cannot write a request directly: it goes through the server function'
);
select throws_ok(
  $$ update public.alumni_requests set delivered_at = now() $$,
  '42501', null,
  'a student cannot mark a request as sent'
);
select throws_ok(
  $$ delete from public.alumni_requests $$,
  '42501', null,
  'a student cannot delete a request'
);

-- Bram, signed in: he sees nothing of Anna --------------------------------------------------------
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "email": "bram@example.org", "role": "authenticated"}';
select is((select count(*) from public.alumni_requests), 1::bigint, 'another student sees only their own request');

-- A staff member ----------------------------------------------------------------------------------
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000c", "email": "staff@example.org", "role": "authenticated"}';
select is((select count(*) from public.alumni_requests), 3::bigint, 'staff see all requests');

-- What goes when something else goes -------------------------------------------------------------
reset role;
delete from public.programmes where id = 'VOL-01';
select is(
  (select count(*) from public.alumni_requests where programme_id is null),
  3::bigint,
  'when a programme is removed, the requests that came from it stay'
);
delete from public.alumni where id = '50000000-0000-0000-0000-000000000002';
select is(
  (select count(*) from public.alumni_requests where alumnus_id = '50000000-0000-0000-0000-000000000002'),
  0::bigint,
  'when an alumnus leaves the guide, the requests for them go too'
);
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is(
  (select count(*) from public.alumni_requests where student_id = '00000000-0000-0000-0000-00000000000a'),
  0::bigint,
  'deleting a login removes the student''s requests'
);
select is((select count(*) from public.alumni_requests), 1::bigint, 'and leaves the requests of others alone');

select * from finish();
rollback;
