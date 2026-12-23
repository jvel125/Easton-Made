create table if not exists public.products (
  id bigint generated always as identity primary key,
  name text not null unique,
  price numeric(10,2) not null default 0 check (price >= 0),
  material_cost numeric(10,2) not null default 0 check (material_cost >= 0),
  active boolean not null default true,
  sort numeric not null default 0,
  created_at timestamptz not null default now()
);
alter table public.products enable row level security;
drop policy if exists "public read" on public.products;
create policy "public read" on public.products for select using (true);
drop policy if exists "owner write" on public.products;
create policy "owner write" on public.products for all using (private.is_owner()) with check (private.is_owner());

alter table public.sales add column if not exists product_id bigint references public.products(id) on delete set null;
alter table public.sales add column if not exists source text not null default 'manual';
alter table public.sales add column if not exists shopify_order_id text unique;
grant select (product_id, source) on public.sales to anon;

insert into public.products (name, price, material_cost, sort) values
  ('Clear window clip', 2.00, 0, 1),
  ('Stackable ammo box, 9mm 200 rd', 25.00, 0, 2)
on conflict (name) do nothing;
