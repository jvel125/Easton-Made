-- Checklist on the Overview: a real due date to sort by, and a star to pick
-- which tasks show there. Safe to run before the matching app version is live.
alter table public.tasks add column if not exists due_date date;
alter table public.tasks add column if not exists starred boolean not null default false;

-- Dates for the starting tasks, read from their "when" text. The text stays on
-- screen; "early/mid/late Jan" use an approximate day, only for sorting.
update public.tasks t set due_date = v.due::date
from (values
  ('Order by Dec 12', '2026-12-12'),
  ('Before Dec 17',   '2026-12-17'),
  ('Dec 17',          '2026-12-17'),
  ('Dec 18 to Jan 3', '2027-01-03'),
  ('Early Jan',       '2027-01-07'),
  ('1/9/27',          '2027-01-09'),
  ('Mid Jan',         '2027-01-15'),
  ('Late Jan',        '2027-01-28')
) as v(label, due)
where t.when_label = v.label and t.due_date is null and not t.done;
