-- Conversation tables: students, conversations, messages, analyses and talk requests.
--
-- Who writes what:
-- - A student row appears automatically when someone signs in for the first time (a trigger on
--   auth.users). Students can change their own language and record their consent, nothing else.
-- - Conversations, messages, analyses and talk requests are written only by the server functions
--   (service role). Students read their own rows; staff read all rows through public.is_staff().
-- - The database checks the analysis rules a second time (the chat function checks them first):
--   every point has a category, one sentence and a literal quote; a quote from the chat must
--   appear word for word in one of the student's messages in that conversation; no point holds
--   contact details.
-- - Deleting a login (auth.users) removes the student and everything that belongs to them.


-- Students --------------------------------------------------------------------------------------

create table public.students (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null check (email = lower(email)),
  language text not null default 'nl' check (language in ('nl', 'en')),
  consent_given_at timestamptz,                   -- when the student agreed on the start screen
  created_at timestamptz not null default now()
);

comment on table public.students is 'One row per login. Created by a trigger on auth.users.';

alter table public.students enable row level security;

revoke all on table public.students from anon, authenticated;
grant select on table public.students to authenticated;
-- Students may only change these two columns of their own row.
grant update (language, consent_given_at) on table public.students to authenticated;
grant select, insert, update, delete on table public.students to service_role;

create policy "Students read their own row, staff read all"
  on public.students
  for select
  to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));

create policy "Students update their own row"
  on public.students
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Keeps public.students in step with auth.users: a new login gets a student row, and a changed
-- email address is copied over.
create function public.sync_student_from_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.students (id, email)
  values (new.id, lower(coalesce(new.email, '')))
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

revoke all on function public.sync_student_from_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.sync_student_from_auth_user();

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.sync_student_from_auth_user();


-- Conversations ---------------------------------------------------------------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  route text not null check (route in ('island', 'land', 'on_track')),
  language text not null check (language in ('nl', 'en')),
  step smallint not null default 2 check (step between 2 and 9),   -- the nine-step flow
  guide_turns integer not null default 0 check (guide_turns >= 0),  -- guide replies in step 2
  presented_at timestamptz,                       -- when the analysis was first shown (step 3)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz
);

comment on table public.conversations is 'One guided conversation. Written by the chat function only.';

create index conversations_student_id_idx on public.conversations (student_id, created_at desc);

alter table public.conversations enable row level security;

revoke all on table public.conversations from anon, authenticated;
grant select on table public.conversations to authenticated;
grant select, insert, update, delete on table public.conversations to service_role;

create policy "Students read their own conversations, staff read all"
  on public.conversations
  for select
  to authenticated
  using (student_id = (select auth.uid()) or (select public.is_staff()));

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

-- Rows that belong to a conversation carry the student's id as well, so that the security rules
-- stay simple. This trigger fills it in and refuses a row whose student doesn't own the
-- conversation.
create function public.set_student_from_conversation()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  owner uuid;
begin
  if new.conversation_id is null then
    return new;
  end if;
  select student_id into owner from public.conversations where id = new.conversation_id;
  if owner is null then
    raise exception 'Refused: the conversation does not exist.';
  end if;
  if new.student_id is null then
    new.student_id := owner;
  elsif new.student_id <> owner then
    raise exception 'Refused: the student does not own this conversation.';
  end if;
  return new;
end;
$$;


-- Messages --------------------------------------------------------------------------------------

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  -- The order in which messages were written. The chat function replays a conversation to Claude
  -- in this order; two rows can share a created_at time, but never a number.
  seq bigint generated always as identity unique,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  -- student: typed by the student. guide: written by Claude. tool_result: the answer to a tool
  -- call. note: something the website tells the guide (the route chosen, "the student confirmed
  -- the analysis"); never typed by the student, so it can never be quoted in the analysis.
  role text not null check (role in ('student', 'guide', 'tool_result', 'note')),
  text text,                                      -- shown in the transcript; null for tool results
  blocks jsonb not null,                          -- the message as sent to or received from Claude
  step smallint not null check (step between 2 and 9),
  model text,                                     -- guide messages: which model wrote it
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  cache_read_tokens integer check (cache_read_tokens >= 0),
  cache_write_tokens integer check (cache_write_tokens >= 0),
  cost_usd numeric(10, 6) check (cost_usd >= 0),
  created_at timestamptz not null default now(),

  constraint messages_student_has_text check (role <> 'student' or text is not null)
);

comment on table public.messages is 'The full transcript, with token use and cost per guide message.';

create index messages_conversation_id_idx on public.messages (conversation_id, seq);
create index messages_student_id_idx on public.messages (student_id, created_at desc);

alter table public.messages enable row level security;

revoke all on table public.messages from anon, authenticated;
grant select on table public.messages to authenticated;
grant select, insert, update, delete on table public.messages to service_role;

create policy "Students read their own messages, staff read all"
  on public.messages
  for select
  to authenticated
  using (student_id = (select auth.uid()) or (select public.is_staff()));

create trigger messages_set_student
  before insert on public.messages
  for each row execute function public.set_student_from_conversation();


-- Analyses --------------------------------------------------------------------------------------

-- Every change is a new version. `points` is a list of objects like
--   {"id": "p1", "category": "energy", "text": "You get energy from ...",
--    "quote": "the student's literal words", "source": "message", "message_id": "<uuid>",
--    "corrected_text": null, "corrected_at": null}
-- `source` is "message" (quote from a chat message) or "cv" (quote from the CV or pasted
-- experience, which is read once and not stored, so it can't be checked again here).
create table public.analyses (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  version integer not null check (version >= 1),
  route text not null check (route in ('island', 'land', 'on_track')),
  points jsonb not null default '[]'::jsonb,
  practical_constraints jsonb not null default '{}'::jsonb,   -- level, hours, period, language, location, paid
  avoid text[] not null default '{}',                         -- what the student doesn't want
  open_questions text[] not null default '{}',
  written_by text not null check (written_by in ('guide', 'student')),  -- student = a correction
  confirmed_at timestamptz,                                   -- step 4: the student confirmed this version
  created_at timestamptz not null default now(),

  unique (conversation_id, version)
);

comment on table public.analyses is 'The analysis, one row per version. Every point carries the student''s literal quote.';

create index analyses_student_id_idx on public.analyses (student_id, created_at desc);

alter table public.analyses enable row level security;

revoke all on table public.analyses from anon, authenticated;
grant select on table public.analyses to authenticated;
grant select, insert, update, delete on table public.analyses to service_role;

create policy "Students read their own analyses, staff read all"
  on public.analyses
  for select
  to authenticated
  using (student_id = (select auth.uid()) or (select public.is_staff()));

create trigger analyses_set_student
  before insert on public.analyses
  for each row execute function public.set_student_from_conversation();

-- The second lock on the door for the analysis rules. The chat function drops a point that
-- breaks them; the database refuses the whole analysis if one slips through.
create function public.check_analysis()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  point jsonb;
  number integer := 0;
  category text;
  sentence text;
  quote text;
  source text;
  message_uuid uuid;
begin
  if jsonb_typeof(new.points) is distinct from 'array' then
    raise exception 'Refused: points must be a JSON list.';
  end if;
  if jsonb_typeof(new.practical_constraints) is distinct from 'object' then
    raise exception 'Refused: practical_constraints must be a JSON object.';
  end if;

  for point in select * from jsonb_array_elements(new.points) loop
    number := number + 1;
    if jsonb_typeof(point) is distinct from 'object' then
      raise exception 'Refused: point % is not a JSON object.', number;
    end if;

    category := point ->> 'category';
    sentence := btrim(coalesce(point ->> 'text', ''));
    quote := btrim(coalesce(point ->> 'quote', ''));
    source := coalesce(point ->> 'source', 'message');

    if category is null or category not in (
      'enjoy', 'energy', 'strengths', 'experience', 'sectors', 'opportunity_type', 'time',
      'practical', 'avoid', 'archetype', 'doubt'
    ) then
      raise exception 'Refused: point % has an unknown category.', number;
    end if;
    if sentence = '' then
      raise exception 'Refused: point % has no sentence.', number;
    end if;
    if quote = '' then
      raise exception 'Refused: point % has no literal quote.', number;
    end if;
    if public.has_contact_details(sentence)
       or public.has_contact_details(quote)
       or public.has_contact_details(coalesce(point ->> 'corrected_text', '')) then
      raise exception 'Refused: point % holds contact details.', number;
    end if;

    if source = 'message' then
      begin
        message_uuid := (point ->> 'message_id')::uuid;
      exception when others then
        message_uuid := null;
      end;
      if message_uuid is null then
        raise exception 'Refused: point % does not say which message it quotes.', number;
      end if;
      -- Word for word, ignoring only differences in spacing and line breaks.
      if not exists (
        select 1
        from public.messages as message
        where message.id = message_uuid
          and message.conversation_id = new.conversation_id
          and message.role = 'student'
          and position(
            regexp_replace(quote, '\s+', ' ', 'g')
            in regexp_replace(coalesce(message.text, ''), '\s+', ' ', 'g')
          ) > 0
      ) then
        raise exception 'Refused: the quote of point % is not word for word in the student''s message.', number;
      end if;
    elsif source <> 'cv' then
      raise exception 'Refused: point % has an unknown source.', number;
    end if;
  end loop;

  return new;
end;
$$;

revoke all on function public.check_analysis() from public, anon, authenticated;

create trigger analyses_check
  before insert or update on public.analyses
  for each row execute function public.check_analysis();


-- Talk requests (step 9) ------------------------------------------------------------------------

create table public.talk_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete set null,
  analysis_id uuid references public.analyses (id) on delete set null,   -- the version that was shared
  analysis_shared boolean not null default false,
  message text check (char_length(message) <= 2000),   -- what the student wants to talk about (optional)
  created_at timestamptz not null default now(),
  delivered_at timestamptz,                       -- when the team's conversation-request flow accepted it
  error text,                                     -- why delivery failed, if it did

  constraint talk_requests_shared_analysis_exists check (not analysis_shared or analysis_id is not null)
);

comment on table public.talk_requests is 'Requests for a conversation with someone from Impact Connect (step 9).';

create index talk_requests_student_id_idx on public.talk_requests (student_id, created_at desc);

alter table public.talk_requests enable row level security;

revoke all on table public.talk_requests from anon, authenticated;
grant select on table public.talk_requests to authenticated;
grant select, insert, update, delete on table public.talk_requests to service_role;

create policy "Students read their own talk requests, staff read all"
  on public.talk_requests
  for select
  to authenticated
  using (student_id = (select auth.uid()) or (select public.is_staff()));

create trigger talk_requests_set_student
  before insert on public.talk_requests
  for each row execute function public.set_student_from_conversation();
