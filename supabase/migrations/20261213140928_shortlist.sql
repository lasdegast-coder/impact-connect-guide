-- The tracker: the programmes a student saved, and how far they are with each (PLAN.md,
-- section 1). Three stages and no others: saved, applied, in process.
--
-- Who writes what:
-- - A like on a recommendation card puts the programme on the tracker, in "saved". The database
--   does that itself in the same step as saving the like (the trigger at the bottom), so a like
--   and the tracker can't get out of step.
-- - Taking a like back takes the programme off again, but only while it is still in "saved" and
--   no other card of the student has a like on it. What a student marked as applied stays.
-- - The student moves a programme to another stage and can take it off. They can change nothing
--   else: only the column `stage` of their own rows, and deleting their own rows. Taking a
--   programme off does not change the like on the card.
-- - Students read their own rows. Staff read all rows through public.is_staff(), and change none.
-- - When the sync removes a programme, it leaves the trackers too.


create table public.shortlist (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  programme_id text not null references public.programmes (id) on delete cascade,
  stage text not null default 'saved' check (stage in ('saved', 'applied', 'in_process')),
  added_at timestamptz not null default now(),
  stage_changed_at timestamptz not null default now(),

  unique (student_id, programme_id)
);

comment on table public.shortlist is 'The tracker: the programmes a student saved with a like, and the stage each one is in.';

create index shortlist_programme_id_idx on public.shortlist (programme_id);

alter table public.shortlist enable row level security;

revoke all on table public.shortlist from anon, authenticated;
grant select, delete on table public.shortlist to authenticated;
-- Students may only change this one column of their own rows.
grant update (stage) on table public.shortlist to authenticated;
grant select, insert, update, delete on table public.shortlist to service_role;

create policy "Students read their own tracker, staff read all"
  on public.shortlist
  for select
  to authenticated
  using (student_id = (select auth.uid()) or (select public.is_staff()));

create policy "Students move their own programmes"
  on public.shortlist
  for update
  to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()));

create policy "Students take their own programmes off"
  on public.shortlist
  for delete
  to authenticated
  using (student_id = (select auth.uid()));


-- Keeps the moment of the last move next to the stage.
create function public.shortlist_stage_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.stage is distinct from old.stage then
    new.stage_changed_at := now();
  end if;
  return new;
end;
$$;

create trigger shortlist_stage_changed
  before update on public.shortlist
  for each row execute function public.shortlist_stage_changed();


-- A like and the tracker ---------------------------------------------------------------------------

-- Runs when the answer on a card changes. A like puts the programme on the student's tracker.
-- A like that is taken back takes it off, while it is still in "saved" and the student has no
-- like on the same programme on another card.
create function public.keep_shortlist_in_step()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.reaction is not distinct from old.reaction then
    return new;
  end if;
  if new.reaction = 'like' then
    insert into public.shortlist (student_id, programme_id)
    values (new.student_id, new.programme_id)
    on conflict (student_id, programme_id) do nothing;
  elsif old.reaction = 'like' then
    delete from public.shortlist as tracked
    where tracked.student_id = new.student_id
      and tracked.programme_id = new.programme_id
      and tracked.stage = 'saved'
      and not exists (
        select 1
        from public.recommendations as card
        where card.student_id = new.student_id
          and card.programme_id = new.programme_id
          and card.reaction = 'like'
      );
  end if;
  return new;
end;
$$;

create trigger recommendations_keep_shortlist_in_step
  after update of reaction on public.recommendations
  for each row execute function public.keep_shortlist_in_step();


-- The likes that were given before this table existed go on the tracker too.
insert into public.shortlist (student_id, programme_id, added_at, stage_changed_at)
select student_id, programme_id, min(reacted_at), min(reacted_at)
from public.recommendations
where reaction = 'like'
group by student_id, programme_id
on conflict (student_id, programme_id) do nothing;
