-- Easton Made: startup budget, purchases, sales and launch checklist.
-- Run once in Supabase: SQL Editor > New query > paste > Run.

-- Who may edit. Add your login email after creating your user (see README).
create table if not exists public.admins (
  email text primary key
);

-- Lives outside the public API schema so it cannot be called as an RPC.
create schema if not exists private;
grant usage on schema private to anon, authenticated;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
grant execute on function private.is_admin() to anon, authenticated;

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  cap numeric(10,2) not null default 1000
);

create table if not exists public.budget_lines (
  id bigint generated always as identity primary key,
  category text not null unique,
  planned numeric(10,2) not null default 0,
  sort numeric not null default 0
);

create table if not exists public.purchases (
  id bigint generated always as identity primary key,
  date date not null default current_date,
  vendor text not null default '',
  item text not null,
  category text not null,
  amount numeric(10,2) not null check (amount >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.sales (
  id bigint generated always as identity primary key,
  date date not null default current_date,
  item text not null,
  qty int not null default 1 check (qty > 0),
  amount numeric(10,2) not null check (amount >= 0),
  channel text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id bigint generated always as identity primary key,
  task text not null,
  when_label text not null default '',
  done boolean not null default false,
  sort numeric not null default 0
);

-- Row level security: anyone can read (your son's view needs no login),
-- only emails in public.admins can change anything.
alter table public.admins enable row level security;
alter table public.settings enable row level security;
alter table public.budget_lines enable row level security;
alter table public.purchases enable row level security;
alter table public.sales enable row level security;
alter table public.tasks enable row level security;

do $$
declare t text;
begin
  foreach t in array array['settings','budget_lines','purchases','sales','tasks'] loop
    execute format('drop policy if exists "public read" on public.%I', t);
    execute format('create policy "public read" on public.%I for select using (true)', t);
    execute format('drop policy if exists "admin write" on public.%I', t);
    execute format('create policy "admin write" on public.%I for all using (private.is_admin()) with check (private.is_admin())', t);
  end loop;
end $$;

drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins
  for select using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- Seed: current numbers as of Dec 22, 2026
insert into public.settings (id, cap) values (1, 1000) on conflict (id) do nothing;

insert into public.budget_lines (category, planned, sort) values
  ('Printer and filament', 709, 1),
  ('Plates and tools', 50, 2),
  ('Packaging', 50, 3),
  ('Photo setup', 30, 4),
  ('Shopify store', 39, 5),
  ('Cushion', 100, 6)
on conflict (category) do nothing;

insert into public.purchases (date, vendor, item, category, amount)
select * from (values
  ('2026-12-04'::date, 'Best Buy', 'Bambu Lab P1S AMS 2 Pro Combo and 5 filament spools', 'Printer and filament', 645.66),
  ('2026-12-05'::date, 'Amazon', 'PULUZ 12x12 photo light box (incl. tax)', 'Photo setup', 35.06),
  ('2026-12-05'::date, 'Amazon', 'IdeaFormer textured PEI build plate (incl. tax)', 'Plates and tools', 17.09),
  ('2026-12-05'::date, 'Amazon', '45-piece 3D printer tool kit (incl. tax)', 'Plates and tools', 32.46),
  ('2026-12-19'::date, 'Amazon', 'SUNLU PLA filament, 3 spools (incl. tax)', 'Printer and filament', 40.89)
) v
where not exists (select 1 from public.purchases);

insert into public.sales (date, item, qty, amount)
select * from (values
  ('2026-12-17'::date, '10 clear window clips', 10, 20.00),
  ('2026-12-20'::date, '5 stackable ammo boxes, 9mm 200 rd', 5, 125.00)
) v
where not exists (select 1 from public.sales);

insert into public.tasks (task, when_label, done, sort)
select * from (values
  ('Order printer and first 5 spools', 'Dec 4', true, 1),
  ('Order 2 PETG spools: black and gray', 'Order by Dec 12', false, 2),
  ('Pick the business name: Easton Made', 'Week 1', true, 3),
  ('Create the Instagram account', 'Dec 5', true, 3.5),
  ('Set up the Shopify store (in progress)', 'This week', false, 4),
  ('Shortlist the first 8 designs together', 'Before Dec 17', false, 4.5),
  ('Set up the printer on Wi-Fi and the Bambu Handy app', 'Dec 17', false, 5),
  ('Test 20 designs and keep the best 8', 'Dec 18 to Jan 3', false, 6),
  ('Buy a spare plate, tools and a light box', 'Dec 5', true, 7),
  ('Photograph the 8 winners', 'Early Jan', false, 8),
  ('Buy packaging: mailers and boxes', 'Before the shop opens', false, 8.5),
  ('Launch the Shopify store with the first products', 'Mid Jan', false, 9),
  ('Open a business bank account', 'Before first sale', false, 10),
  ('Show 3 samples to 5 business contacts', 'Late Jan', false, 11),
  ('File the Illinois LLC after first sales', 'After first sales', false, 12)
) v
where not exists (select 1 from public.tasks);
