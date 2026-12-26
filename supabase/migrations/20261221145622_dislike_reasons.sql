-- Why a programme was not for the student, in their own words.
--
-- After "Not for me" the student can say why, or skip it. The next batch of cards takes the
-- reasons into account: Claude gets them next to what the disliked programmes were like, without
-- their names. A reason is never shown to anyone else and never used in a why-line.
--
-- The column belongs to the existing table `recommendations`, which already has row level
-- security: a student reads only their own cards, staff read all, and only the recommend server
-- function (service role) writes. So a student changes a reason only through that function, which
-- checks it first (length, no contact details).

alter table public.recommendations
  add column dislike_reason text;

-- "is not distinct from" and not "=": with no reaction at all, "=" gives unknown, and a check
-- lets unknown through.
alter table public.recommendations
  add constraint recommendations_reason_only_with_dislike
    check (dislike_reason is null or reaction is not distinct from 'dislike'),
  add constraint recommendations_reason_length
    check (dislike_reason is null or char_length(btrim(dislike_reason)) between 1 and 300);

comment on column public.recommendations.dislike_reason is
  'Why the student said "not for me", in their own words. Only on a dislike. Used for the next batch only.';
