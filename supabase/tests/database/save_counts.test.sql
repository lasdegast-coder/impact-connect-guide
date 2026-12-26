begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

select has_function('public', 'programme_save_counts', array['text[]'], 'the function for the counts exists');

-- Seven students and one person of the team. A trigger makes a student row for every login.
insert into public.staff (email) values ('team@example.org');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'one@example.org'),
  ('00000000-0000-0000-0000-000000000002', 'two@example.org'),
  ('00000000-0000-0000-0000-000000000003', 'three@example.org'),
  ('00000000-0000-0000-0000-000000000004', 'four@example.org'),
  ('00000000-0000-0000-0000-000000000005', 'five@example.org'),
  ('00000000-0000-0000-0000-000000000006', 'six@example.org'),
  ('00000000-0000-0000-0000-000000000007', 'seven@example.org'),
  ('00000000-0000-0000-0000-000000000009', 'team@example.org');

set local role service_role;
insert into public.programmes (id, name, source_tab, type, main_field, experience_level, costs, languages, location, deadline_status, good_fit_for) values
  ('VOL-01', 'Bermbeheer met vrijwilligers', 'Volunteer work', 'Volunteering', 'Nature & Biodiversity', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like working outside.'),
  ('VOL-02', 'Voedselbos onderhouden', 'Volunteer work', 'Volunteering', 'Food & Agriculture', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like working with their hands.'),
  ('VOL-03', 'Rivieren schoonmaken', 'Volunteer work', 'Volunteering', 'Water & Oceans', 1, 'Free', '{Dutch}', 'Utrecht', 'Rolling', 'Students who like water.');

-- VOL-01: five students and the team member, in different stages. VOL-02: four students.
insert into public.shortlist (student_id, programme_id, stage) values
  ('00000000-0000-0000-0000-000000000001', 'VOL-01', 'saved'),
  ('00000000-0000-0000-0000-000000000002', 'VOL-01', 'applied'),
  ('00000000-0000-0000-0000-000000000003', 'VOL-01', 'in_process'),
  ('00000000-0000-0000-0000-000000000004', 'VOL-01', 'finished'),
  ('00000000-0000-0000-0000-000000000005', 'VOL-01', 'saved'),
  ('00000000-0000-0000-0000-000000000009', 'VOL-01', 'saved'),
  ('00000000-0000-0000-0000-000000000001', 'VOL-02', 'saved'),
  ('00000000-0000-0000-0000-000000000002', 'VOL-02', 'saved'),
  ('00000000-0000-0000-0000-000000000006', 'VOL-02', 'saved'),
  ('00000000-0000-0000-0000-000000000007', 'VOL-02', 'saved'),
  ('00000000-0000-0000-0000-000000000009', 'VOL-02', 'saved');

select results_eq(
  $$ select programme_id, students from public.programme_save_counts(array['VOL-01', 'VOL-02', 'VOL-03']) $$,
  $$ values ('VOL-01'::text, 5) $$,
  'five students count, four do not, and the team''s own account never counts'
);
select is_empty(
  $$ select * from public.programme_save_counts(array['VOL-02']) $$,
  'a programme saved by four students gets no number'
);

-- A student who takes VOL-01 off the tracker is no longer counted, and then it is four.
delete from public.shortlist where student_id = '00000000-0000-0000-0000-000000000005' and programme_id = 'VOL-01';
select is_empty(
  $$ select * from public.programme_save_counts(array['VOL-01']) $$,
  'taking a programme off the tracker takes the student out of the count'
);

-- Only the server function may ask
reset role;
set local role anon;
select throws_ok(
  $$ select * from public.programme_save_counts(array['VOL-01']) $$,
  '42501', null,
  'a visitor cannot ask for the counts'
);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000001", "email": "one@example.org", "role": "authenticated"}';
select throws_ok(
  $$ select * from public.programme_save_counts(array['VOL-01']) $$,
  '42501', null,
  'a signed-in student cannot ask for the counts'
);
select ok(
  not has_function_privilege('authenticated', 'public.programme_save_counts(text[])', 'execute'),
  'the website has no right to the function at all'
);

select * from finish();
rollback;
