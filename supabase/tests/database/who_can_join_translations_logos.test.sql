begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

-- The new columns and tables, and their security rules
select has_column('public', 'programmes', 'who_can_join', 'programmes have a column for who can join');
select has_column('public', 'programmes', 'logo_url', 'programmes have a column for the team''s own logo link');
select has_table('public', 'programme_translations', 'the translations table exists');
select has_table('public', 'programme_logos', 'the logos table exists');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.programme_translations'::regclass),
  'row level security is on for translations'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.programme_logos'::regclass),
  'row level security is on for logos'
);
select ok(
  (select public from storage.buckets where id = 'logos'),
  'the bucket for logos exists and its pictures can be shown to anyone'
);
select is(
  (select file_size_limit from storage.buckets where id = 'logos'),
  300000::bigint,
  'the bucket only takes small pictures'
);

-- The sync saves who can join and the logo link
set local role service_role;
select lives_ok(
  $$ select public.apply_sync(
    '[{"id": "TST-01", "name": "Test programme", "source_tab": "Volunteer work",
       "type": "Volunteering", "main_field": "Nature & Biodiversity", "experience_level": 1,
       "costs": "Free", "languages": ["English"], "location": "Utrecht",
       "deadline_status": "Rolling", "good_fit_for": "Students who like testing.",
       "who_can_join": "Master students only", "logo_url": "https://www.example.org/logo.png"},
      {"id": "TST-02", "name": "Second programme", "source_tab": "Summer School Programmes",
       "type": "Summer school", "main_field": "Water & Oceans", "experience_level": 3,
       "costs": "Costs money", "languages": ["English"], "location": "Netherlands",
       "deadline_status": "Not announced", "good_fit_for": "Master students."}]',
    '[]'
  ) $$,
  'the sync saves programmes with who can join and a logo link'
);
select is(
  (select who_can_join from public.programmes where id = 'TST-01'),
  'Master students only',
  'who can join is saved'
);
select is(
  (select logo_url from public.programmes where id = 'TST-01'),
  'https://www.example.org/logo.png',
  'the team''s logo link is saved'
);
select is(
  (select who_can_join from public.programmes where id = 'TST-02'),
  null,
  'a programme without a checked value has none'
);
select throws_ok(
  $$ update public.programmes set who_can_join = 'PhD only' where id = 'TST-02' $$,
  '23514', null,
  'only the five values for who can join are accepted'
);

-- The sync function keeps a translation and a logo
select lives_ok(
  $$ insert into public.programme_translations (programme_id, language, source_hash, texts, model, cost_usd)
     values ('TST-01', 'nl', repeat('a', 64), '{"description": "Een testprogramma."}', 'claude-sonnet-5-5', 0.002) $$,
  'the sync function can save a translation'
);
select lives_ok(
  $$ insert into public.programme_logos (programme_id, source, path)
     values ('TST-01', 'https://www.example.org/', 'TST-01-0123456789ab.png') $$,
  'the sync function can save where a logo is kept'
);
select throws_ok(
  $$ insert into public.programme_translations (programme_id, language, source_hash, texts)
     values ('TST-02', 'de', repeat('b', 64), '{}') $$,
  '23514', null,
  'a translation is only into Dutch or English'
);
select throws_ok(
  $$ insert into public.programme_logos (programme_id, source, path)
     values ('TST-02', 'https://www.example.org/', '../other-bucket/file.png') $$,
  '23514', null,
  'a logo path cannot point outside its own file name'
);

-- A visitor who is not signed in
reset role;
set local role anon;
select throws_ok('select * from public.programme_translations', '42501', null, 'a visitor cannot read translations');
select throws_ok('select * from public.programme_logos', '42501', null, 'a visitor cannot read the logo list');

-- A signed-in student can read, but not change
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000001", "email": "student@example.org", "role": "authenticated"}';

select is((select count(*) from public.programme_translations), 1::bigint, 'a student can read translations');
select is((select count(*) from public.programme_logos), 1::bigint, 'a student can read where logos are kept');
select is(
  (select who_can_join from public.programmes where id = 'TST-01'),
  'Master students only',
  'a student can read who can join'
);
select throws_ok(
  $$ insert into public.programme_translations (programme_id, language, source_hash, texts)
     values ('TST-02', 'nl', repeat('c', 64), '{}') $$,
  '42501', null,
  'a student cannot add a translation'
);
select throws_ok(
  $$ update public.programme_translations set texts = '{"description": "Changed"}' $$,
  '42501', null,
  'a student cannot change a translation'
);
select throws_ok(
  $$ delete from public.programme_logos $$,
  '42501', null,
  'a student cannot delete the logo list'
);
select throws_ok(
  $$ update public.programmes set who_can_join = 'Anyone' $$,
  '42501', null,
  'a student cannot change who can join'
);

-- Staff read like students and cannot change anything either: the sheet is the source of truth
reset role;
insert into public.staff (email) values ('staff@example.org');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000002", "email": "staff@example.org", "role": "authenticated"}';
select throws_ok(
  $$ update public.programme_translations set texts = '{}' $$,
  '42501', null,
  'staff cannot change a translation directly'
);

-- A programme that leaves the sheet takes its translation and logo along
reset role;
set local role service_role;
select lives_ok(
  $$ select public.apply_sync(
    '[{"id": "TST-02", "name": "Second programme", "source_tab": "Summer School Programmes",
       "type": "Summer school", "main_field": "Water & Oceans", "experience_level": 3,
       "costs": "Costs money", "languages": ["English"], "location": "Netherlands",
       "deadline_status": "Not announced", "good_fit_for": "Master students."},
      {"id": "TST-03", "name": "Third programme", "source_tab": "Volunteer work",
       "type": "Volunteering", "main_field": "Water & Oceans", "experience_level": 1,
       "costs": "Free", "languages": ["Dutch"], "location": "Utrecht",
       "deadline_status": "Rolling", "good_fit_for": "Anyone."}]',
    '[]'
  ) $$,
  'a sync without the first programme runs'
);
select is(
  (select count(*) from public.programme_translations where programme_id = 'TST-01'),
  0::bigint,
  'the translation of a removed programme is gone'
);
select is(
  (select count(*) from public.programme_logos where programme_id = 'TST-01'),
  0::bigint,
  'the logo row of a removed programme is gone'
);

select * from finish();
rollback;
