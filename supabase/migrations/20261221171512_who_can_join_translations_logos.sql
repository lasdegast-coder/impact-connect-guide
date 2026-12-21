-- Stage 3 of the team's choices of 21 December 2026 (PLAN.md): who can join, descriptions in the
-- student's language, and logos. All three come with the sync of the sheets.
--
-- 1. Who can join. A column in the Catalogue, with a tick box "Who can join checked". The sync
--    function only sends a value the team ticked, so programmes.who_can_join is either checked or
--    empty. The search uses it as a hard filter on the student's study stage.
-- 2. Translations. The sync function has Claude translate a programme's free text once into the
--    other language (the sheet is in English, so mostly into Dutch) and keeps it here, next to the
--    original. `source_hash` is a fingerprint of the original texts: when the sheet changes, the
--    translation is made again.
-- 3. Logos. The sync function looks for each programme's logo on its website (or takes the team's
--    own link from the Catalogue column "Logo URL") and keeps a copy in the storage bucket "logos",
--    so a student's browser never contacts the programme's website.
--
-- Translations and logos are written by the sync function only (service role). Signed-in users
-- can read them, like the programmes themselves. Deleting a programme deletes both.


-- Who can join, and the team's own logo link ---------------------------------------------------------

alter table public.programmes
  add column who_can_join text check (
    who_can_join in ('Anyone', 'Students only', 'Bachelor students only', 'Master students only', 'Students and recent graduates')
  ),
  add column logo_url text check (logo_url ~ '^https://\S+$');

comment on column public.programmes.who_can_join is
  'Who can join, as the team checked it in the Catalogue. Empty until checked: then nobody is filtered out on it.';
comment on column public.programmes.logo_url is
  'The team''s own link to a logo (Catalogue column "Logo URL"), used in place of the one found on the website.';

-- The same as before, with the two new columns.
create or replace function public.apply_sync(new_programmes jsonb, new_alumni jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  current_programmes integer;
  removed_programmes integer;
begin
  if jsonb_typeof(new_programmes) is distinct from 'array'
     or jsonb_typeof(new_alumni) is distinct from 'array' then
    raise exception 'apply_sync expects two JSON arrays';
  end if;

  -- One sync at a time. Reading stays possible while a sync runs.
  lock table public.programmes, public.alumni in exclusive mode;

  -- Every alumnus must have given permission. The sync function has checked this already.
  -- This is the second lock on the door.
  if exists (
    select 1 from jsonb_array_elements(new_alumni) as alumnus
    where alumnus -> 'consent' is distinct from 'true'::jsonb
  ) then
    raise exception 'Refused: an alumnus without permission was sent. Nothing was changed.';
  end if;

  -- Protect the app against a broken sheet: never remove more than half of the programmes in
  -- one go. (Alumni are not protected this way: removing them must always be possible.)
  select count(*) into current_programmes from public.programmes;
  select count(*) into removed_programmes
  from public.programmes as existing
  where not exists (
    select 1 from jsonb_array_elements(new_programmes) as incoming
    where incoming ->> 'id' = existing.id
  );
  if removed_programmes > current_programmes / 2.0 then
    raise exception 'Refused: this sync would remove % of the % programmes. Nothing was changed.',
      removed_programmes, current_programmes
      using hint = 'Check the Programmes Database and the Catalogue for a renamed column or tab.';
  end if;

  delete from public.programmes as existing
  where not exists (
    select 1 from jsonb_array_elements(new_programmes) as incoming
    where incoming ->> 'id' = existing.id
  );

  insert into public.programmes (
    id, name, source_tab, type,
    description, one_liner, url, sign_up, deadline_details, duration, location_details,
    costs_details, host,
    main_field, other_fields, topics, ways_of_contributing, skills, experience_level,
    hours_per_week, costs, languages, location, deadline_status, next_deadline, good_fit_for,
    who_can_join, logo_url, synced_at
  )
  select
    id, name, source_tab, type,
    description, one_liner, url, sign_up, deadline_details, duration, location_details,
    costs_details, host,
    main_field, coalesce(other_fields, '{}'), coalesce(topics, '{}'),
    coalesce(ways_of_contributing, '{}'), coalesce(skills, '{}'), experience_level,
    hours_per_week, costs, languages, location, deadline_status, next_deadline, good_fit_for,
    who_can_join, logo_url, now()
  from jsonb_to_recordset(new_programmes) as incoming (
    id text, name text, source_tab text, type text,
    description text, one_liner text, url text, sign_up text, deadline_details text,
    duration text, location_details text, costs_details text, host text,
    main_field text, other_fields text[], topics text[], ways_of_contributing text[],
    skills text[], experience_level smallint, hours_per_week text, costs text,
    languages text[], location text, deadline_status text, next_deadline date,
    good_fit_for text, who_can_join text, logo_url text
  )
  on conflict (id) do update set
    name = excluded.name,
    source_tab = excluded.source_tab,
    type = excluded.type,
    description = excluded.description,
    one_liner = excluded.one_liner,
    url = excluded.url,
    sign_up = excluded.sign_up,
    deadline_details = excluded.deadline_details,
    duration = excluded.duration,
    location_details = excluded.location_details,
    costs_details = excluded.costs_details,
    host = excluded.host,
    main_field = excluded.main_field,
    other_fields = excluded.other_fields,
    topics = excluded.topics,
    ways_of_contributing = excluded.ways_of_contributing,
    skills = excluded.skills,
    experience_level = excluded.experience_level,
    hours_per_week = excluded.hours_per_week,
    costs = excluded.costs,
    languages = excluded.languages,
    location = excluded.location,
    deadline_status = excluded.deadline_status,
    next_deadline = excluded.next_deadline,
    good_fit_for = excluded.good_fit_for,
    who_can_join = excluded.who_can_join,
    logo_url = excluded.logo_url,
    synced_at = excluded.synced_at;

  delete from public.alumni as existing
  where not exists (
    select 1 from jsonb_array_elements(new_alumni) as incoming
    where (incoming ->> 'responded_at')::timestamptz = existing.responded_at
  );

  insert into public.alumni (
    responded_at, full_name, bachelor, master, current_occupation, previous_occupation,
    fields_of_interest, linkedin_url, synced_at
  )
  select
    responded_at, full_name, bachelor, master, current_occupation, previous_occupation,
    fields_of_interest, linkedin_url, now()
  from jsonb_to_recordset(new_alumni) as incoming (
    responded_at timestamptz, full_name text, bachelor text, master text,
    current_occupation text, previous_occupation text, fields_of_interest text,
    linkedin_url text
  )
  on conflict (responded_at) do update set
    full_name = excluded.full_name,
    bachelor = excluded.bachelor,
    master = excluded.master,
    current_occupation = excluded.current_occupation,
    previous_occupation = excluded.previous_occupation,
    fields_of_interest = excluded.fields_of_interest,
    linkedin_url = excluded.linkedin_url,
    synced_at = excluded.synced_at;

  return jsonb_build_object(
    'programmes', (select count(*) from public.programmes),
    'alumni', (select count(*) from public.alumni)
  );
end;
$$;

revoke all on function public.apply_sync(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.apply_sync(jsonb, jsonb) to service_role;


-- Translations ---------------------------------------------------------------------------------------

-- `texts` holds the same keys as the programme, translated: description, one_liner, good_fit_for,
-- duration, location_details, costs_details, deadline_details (text or null), topics and skills
-- (lists). The name of the programme and of its organisation are never translated.
create table public.programme_translations (
  programme_id text primary key references public.programmes (id) on delete cascade,
  language text not null check (language in ('nl', 'en')),   -- the language of the translation
  source_hash text not null check (source_hash ~ '^[0-9a-f]{64}$'),
  texts jsonb not null check (jsonb_typeof(texts) = 'object'),
  model text,
  cost_usd numeric(10, 6) check (cost_usd >= 0),
  translated_at timestamptz not null default now()
);

comment on table public.programme_translations is
  'A programme''s free text in the other language, translated by Claude at the sync. Written by the sync function only.';

alter table public.programme_translations enable row level security;

revoke all on table public.programme_translations from anon, authenticated;
grant select on table public.programme_translations to authenticated;
grant select, insert, update, delete on table public.programme_translations to service_role;

create policy "Signed-in users can read translations"
  on public.programme_translations
  for select
  to authenticated
  using (true);


-- Logos ----------------------------------------------------------------------------------------------

-- One row per programme the sync looked for a logo for. `path` is the file in the bucket "logos",
-- or null when none was found: then the sync looks again after a while, or when the website or the
-- team's link changes (`source`).
create table public.programme_logos (
  programme_id text primary key references public.programmes (id) on delete cascade,
  source text not null check (source ~ '^https?://\S+$'),
  path text check (path ~ '^[A-Z]+-[0-9]+-[0-9a-f]{12}\.(png|jpg|webp|gif|ico)$'),
  checked_at timestamptz not null default now()
);

comment on table public.programme_logos is
  'Where each programme''s logo is kept in the bucket "logos", or null when none was found. Written by the sync function only.';

alter table public.programme_logos enable row level security;

revoke all on table public.programme_logos from anon, authenticated;
grant select on table public.programme_logos to authenticated;
grant select, insert, update, delete on table public.programme_logos to service_role;

create policy "Signed-in users can read logos"
  on public.programme_logos
  for select
  to authenticated
  using (true);

-- The bucket with the copies. Logos are public pictures, so anyone with the link can see one, the
-- same as on the programme's own website. Only small pictures in the usual formats fit in.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 300000, array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/x-icon'])
on conflict (id) do nothing;
