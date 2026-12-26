-- A student can share their CV in the question round (decided by the maintainer on 21 December
-- 2026, stage 5 of that round). The CV itself is never stored. The student's own browser reads the
-- text out of the PDF, the student sees that text and can take things out, contact details are
-- removed, and Claude reads it once to write a short list of things in it to ask about. Only that
-- list is kept: as one message of the new kind 'cv', so the student sees it in the conversation
-- and the guide keeps it for its questions.
--
-- A 'cv' message is not typed by the student. It never counts as an answer and is never quoted in
-- the analysis: both only look at messages with the role 'student'. There is at most one per
-- conversation, so a CV is read once.

alter table public.messages drop constraint messages_role_check;
alter table public.messages add constraint messages_role_check
  check (role in ('student', 'guide', 'tool_result', 'note', 'cv'));

alter table public.messages add constraint messages_cv_has_text check (role <> 'cv' or text is not null);

create unique index messages_one_cv_per_conversation on public.messages (conversation_id) where role = 'cv';

comment on column public.messages.role is
  'student: typed by the student. guide: written by Claude. tool_result: the answer to a tool call. note: something the website tells the guide. cv: what Claude noted from a CV the student shared, to ask about (the CV itself is never stored).';

-- The team reads that list too, for the students who said yes. Same columns as before.
create or replace view public.readable_transcripts
with (security_invoker = true)
as
select message.conversation_id, message.seq, message.role, message.text, message.step, message.created_at
from public.messages as message
join public.students as student on student.id = message.student_id
where student.team_may_read
  and message.role in ('student', 'guide', 'cv');

revoke all on table public.readable_transcripts from public, anon, authenticated;


-- Nothing from a CV becomes a point in the analysis. The database refused a point of an unknown
-- source before, and now also one that says it rests on a CV. The rest of the check is unchanged.
create or replace function public.check_analysis()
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

    -- Since 26 December 2026 every point rests on the student's own message. Before, a point could
    -- rest on a CV that was read at the start ('cv'). No such point was ever saved, and nothing from
    -- a CV may become a point any more.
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
    else
      raise exception 'Refused: point % does not rest on a message of the student.', number;
    end if;
  end loop;

  return new;
end;
$$;

revoke all on function public.check_analysis() from public, anon, authenticated;
