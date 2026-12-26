-- Recommendation cards (steps 6 and 7): which programmes a student was shown, and why.
--
-- Who writes what:
-- - Only the recommend server function (service role) writes, through
--   public.save_recommendations(), which saves a batch and its cards together or not at all.
-- - Students read their own rows. Staff read all rows through public.is_staff().
-- - The database checks the why-lines a second time (the function checks them first): every
--   card has at least one why-line, every why-line rests on a point of the analysis the batch
--   was made from, and no why-line holds contact details.
-- - A programme is shown at most once in a conversation.
-- - When the sync removes a programme, its cards go with it.


-- Batches -----------------------------------------------------------------------------------------

-- One row each time the student asks for cards. `filters` holds the hard filters that were
-- applied, as the website shows them to the student:
--   {"languages": ["Dutch"], "locations": ["Utrecht"], "hours_per_week": 8, "paid_only": false,
--    "exclusions": [{"kind": "type", "value": "Summer school", "avoid": "the student's sentence"}],
--    "removed": {"language": 40, "location": 60, "hours": 3, "paid": 0, "avoid": 2}}
create table public.recommendation_batches (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  analysis_id uuid references public.analyses (id) on delete set null,   -- the confirmed version it was made from
  batch_number integer not null check (batch_number >= 1),
  filters jsonb not null default '{}'::jsonb,
  total integer not null check (total >= 0),                  -- programmes in the database at that moment
  candidates integer not null check (candidates >= 0),        -- programmes that passed the hard filters
  model text,                                                 -- which model chose the cards
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  cache_read_tokens integer check (cache_read_tokens >= 0),
  cache_write_tokens integer check (cache_write_tokens >= 0),
  cost_usd numeric(10, 6) check (cost_usd >= 0),
  created_at timestamptz not null default now(),

  unique (conversation_id, batch_number),
  constraint recommendation_batches_candidates_within_total check (candidates <= total),
  constraint recommendation_batches_filters_is_object check (jsonb_typeof(filters) = 'object')
);

comment on table public.recommendation_batches is 'One row each time a student asks for cards: the filters used and how many programmes passed.';

create index recommendation_batches_student_id_idx on public.recommendation_batches (student_id, created_at desc);

alter table public.recommendation_batches enable row level security;

revoke all on table public.recommendation_batches from anon, authenticated;
grant select on table public.recommendation_batches to authenticated;
grant select, insert, update, delete on table public.recommendation_batches to service_role;

create policy "Students read their own batches, staff read all"
  on public.recommendation_batches
  for select
  to authenticated
  using (student_id = (select auth.uid()) or (select public.is_staff()));

create trigger recommendation_batches_set_student
  before insert on public.recommendation_batches
  for each row execute function public.set_student_from_conversation();


-- Cards -------------------------------------------------------------------------------------------

-- One row per card. `why` is a list of objects like
--   {"text": "Je werkt graag buiten met een groep.", "point_id": "p3"}
-- where point_id is a point of the analysis the batch was made from. The website shows the
-- student's own quote of that point under the sentence.
create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.recommendation_batches (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  programme_id text not null references public.programmes (id) on delete cascade,
  position smallint not null check (position >= 1),           -- the order on the screen, best fit first
  why jsonb not null,
  reaction text check (reaction in ('like', 'dislike')),     -- empty until the student answers
  reacted_at timestamptz,
  created_at timestamptz not null default now(),

  unique (conversation_id, programme_id),
  unique (batch_id, position),
  constraint recommendations_reaction_has_time check ((reaction is null) = (reacted_at is null))
);

comment on table public.recommendations is 'The cards a student was shown. Every why-line rests on a point of the analysis.';

create index recommendations_student_id_idx on public.recommendations (student_id, created_at desc);
create index recommendations_programme_id_idx on public.recommendations (programme_id);

alter table public.recommendations enable row level security;

revoke all on table public.recommendations from anon, authenticated;
grant select on table public.recommendations to authenticated;
grant select, insert, update, delete on table public.recommendations to service_role;

create policy "Students read their own cards, staff read all"
  on public.recommendations
  for select
  to authenticated
  using (student_id = (select auth.uid()) or (select public.is_staff()));

create trigger recommendations_set_student
  before insert on public.recommendations
  for each row execute function public.set_student_from_conversation();

-- The second lock on the door for the why-lines. The recommend function drops a why-line that
-- breaks the rules. The database refuses the whole card if one slips through.
create function public.check_recommendation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  batch_conversation uuid;
  batch_analysis uuid;
  line jsonb;
  number integer := 0;
  sentence text;
  rests_on text;
begin
  select conversation_id, analysis_id into batch_conversation, batch_analysis
  from public.recommendation_batches
  where id = new.batch_id;
  if batch_conversation is null then
    raise exception 'Refused: the batch of this card does not exist.';
  end if;
  if batch_conversation <> new.conversation_id then
    raise exception 'Refused: the card and its batch belong to different conversations.';
  end if;
  if batch_analysis is null then
    raise exception 'Refused: the batch of this card has no analysis to rest on.';
  end if;
  if jsonb_typeof(new.why) is distinct from 'array' or jsonb_array_length(new.why) = 0 then
    raise exception 'Refused: a card needs at least one why-line.';
  end if;

  for line in select * from jsonb_array_elements(new.why) loop
    number := number + 1;
    if jsonb_typeof(line) is distinct from 'object' then
      raise exception 'Refused: why-line % is not a JSON object.', number;
    end if;
    sentence := btrim(coalesce(line ->> 'text', ''));
    rests_on := line ->> 'point_id';
    if sentence = '' then
      raise exception 'Refused: why-line % has no sentence.', number;
    end if;
    if public.has_contact_details(sentence) then
      raise exception 'Refused: why-line % holds contact details.', number;
    end if;
    if rests_on is null or not exists (
      select 1
      from public.analyses as analysis
      cross join lateral jsonb_array_elements(analysis.points) as analysis_point
      where analysis.id = batch_analysis
        and analysis_point ->> 'id' = rests_on
    ) then
      raise exception 'Refused: why-line % does not rest on a point of the analysis.', number;
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function public.check_recommendation() from public, anon, authenticated;

-- Checked when a card is written and when its why-lines change. A like or dislike later doesn't
-- run the check again.
create trigger recommendations_check
  before insert or update of why, batch_id, conversation_id on public.recommendations
  for each row execute function public.check_recommendation();


-- Saving a batch ----------------------------------------------------------------------------------

-- Saves one batch and its cards in one transaction: either everything is saved or nothing is.
-- `batch` is an object with conversation_id, analysis_id, batch_number, filters, total, candidates
-- and the model's token use. `cards` is a list of objects with programme_id, position and why.
-- A batch may have no cards: that is the honest "nothing fits your filters".
create function public.save_recommendations(batch jsonb, cards jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  new_batch_id uuid;
begin
  if jsonb_typeof(batch) is distinct from 'object' or jsonb_typeof(cards) is distinct from 'array' then
    raise exception 'save_recommendations expects one JSON object and one JSON array';
  end if;
  if batch ->> 'analysis_id' is null then
    raise exception 'Refused: a batch needs the analysis it was made from.';
  end if;

  insert into public.recommendation_batches (
    conversation_id, analysis_id, batch_number, filters, total, candidates,
    model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_usd
  )
  values (
    (batch ->> 'conversation_id')::uuid,
    (batch ->> 'analysis_id')::uuid,
    (batch ->> 'batch_number')::integer,
    coalesce(batch -> 'filters', '{}'::jsonb),
    (batch ->> 'total')::integer,
    (batch ->> 'candidates')::integer,
    batch ->> 'model',
    (batch ->> 'input_tokens')::integer,
    (batch ->> 'output_tokens')::integer,
    (batch ->> 'cache_read_tokens')::integer,
    (batch ->> 'cache_write_tokens')::integer,
    (batch ->> 'cost_usd')::numeric
  )
  returning id into new_batch_id;

  insert into public.recommendations (batch_id, conversation_id, programme_id, position, why)
  select
    new_batch_id,
    (batch ->> 'conversation_id')::uuid,
    card ->> 'programme_id',
    (card ->> 'position')::smallint,
    card -> 'why'
  from jsonb_array_elements(cards) as card;

  return new_batch_id;
end;
$$;

-- Only the recommend server function (service role) may save cards.
revoke all on function public.save_recommendations(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_recommendations(jsonb, jsonb) to service_role;
