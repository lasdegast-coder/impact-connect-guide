-- Recommendations of an earlier conversation stay (feedback of the team, 26 December 2026).
--
-- "Start over" closes a conversation. Its cards were always kept in the database, but the student
-- couldn't see them any more. Now the tracker page shows them under "Recommended earlier". There
-- the student can still save a programme, or throw all earlier recommendations away. For that last
-- one a student needs the right to delete, which this migration gives.
--
-- What a student can delete:
-- - Only their own cards, and only of conversations that are closed. The cards of the open
--   conversation stay, because "show more" must know what the student already saw.
-- - Only the cards. The batches stay: they hold no programmes, and the daily limit counts them.
-- - The tracker doesn't change. What a student saved stays there, in the stage it is in.

grant delete on table public.recommendations to authenticated;

create policy "Students throw away their own cards of closed conversations"
  on public.recommendations
  for delete
  to authenticated
  using (
    student_id = (select auth.uid())
    and exists (
      select 1
      from public.conversations as conversation
      where conversation.id = recommendations.conversation_id
        and conversation.ended_at is not null
    )
  );
