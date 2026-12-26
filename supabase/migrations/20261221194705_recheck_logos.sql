-- The logo search got two new rules on 21 December 2026 (supabase/functions/sync/logos.ts):
--   * a logo that is nearly all white or see-through is refused, because it looks empty on the
--     white tile of a card. The search then takes the website's next icon, or the card shows the
--     first letter of the name.
--   * a website that did not answer is tried again after a day, not after a month. Until then the
--     card keeps the logo it had. A day and not an hour, because some websites never answer the
--     server, and those should not be asked every hour.

alter table public.programme_logos
  add column unreachable boolean not null default false;

comment on column public.programme_logos.unreachable is
  'True when the website did not answer at the last check (no answer in time, no connection or a server error). It is tried again after a day.';

-- Every logo found so far is marked as checked long ago, so the next sync looks at each one again
-- with these rules. Until then every card keeps the logo it has. On a project where the sync has
-- never looked for logos (live, before stage 3), the table is empty and nothing changes.
update public.programme_logos
set checked_at = '2000-01-01T00:00:00Z';
