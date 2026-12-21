-- A fourth stage on the tracker: finished, for a programme the student completed.
--
-- On 12 December 2026 the tracker got three stages and no others (saved, applied, in process).
-- On 21 December 2026 the maintainer added this one, so that every programme a student finishes
-- becomes a bridge on their tracker (PLAN.md, section 1).
--
-- Who may do what does not change. The student moves their own programme to this stage by hand,
-- like to the others, and staff can read it but not change it. Taking a like back only takes a
-- programme off while it is still in "saved", so a finished programme stays.

alter table public.shortlist
  drop constraint shortlist_stage_check;

alter table public.shortlist
  add constraint shortlist_stage_check
    check (stage in ('saved', 'applied', 'in_process', 'finished'));

comment on column public.shortlist.stage is
  'How far the student is with the programme: saved, applied, in_process or finished. Moved by the student.';
