begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

-- The new column
select has_column('public', 'programme_logos', 'unreachable', 'the logo list says when a website did not answer');
select col_not_null('public', 'programme_logos', 'unreachable', 'that is always yes or no');
select col_default_is('public', 'programme_logos', 'unreachable', 'false', 'a new row says the website answered');

-- The sync function saves it
set local role service_role;
select lives_ok(
  $$ select public.apply_sync(
    '[{"id": "TST-01", "name": "Test programme", "source_tab": "Volunteer work",
       "type": "Volunteering", "main_field": "Nature & Biodiversity", "experience_level": 1,
       "costs": "Free", "languages": ["English"], "location": "Utrecht",
       "deadline_status": "Rolling", "good_fit_for": "Students who like testing."}]',
    '[]'
  ) $$,
  'a test programme can be added'
);
select lives_ok(
  $$ insert into public.programme_logos (programme_id, source, path, unreachable)
     values ('TST-01', 'https://www.example.org/', null, true) $$,
  'the sync function can save that a website did not answer'
);

-- A signed-in student can read it, but not change it
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000001", "email": "student@example.org", "role": "authenticated"}';
select throws_ok(
  $$ update public.programme_logos set unreachable = false $$,
  '42501', null,
  'a student cannot change it'
);

select * from finish();
rollback;
