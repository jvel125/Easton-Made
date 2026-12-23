-- Roles: owner (everything) and helper (can add sales only)
alter table public.admins add column if not exists role text not null default 'owner'
  check (role in ('owner','helper'));

create or replace function private.is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) and role = 'owner');
$$;
grant execute on function private.is_owner() to anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['settings','budget_lines','purchases','tasks'] loop
    execute format('drop policy if exists "admin write" on public.%I', t);
    execute format('drop policy if exists "owner write" on public.%I', t);
    execute format('create policy "owner write" on public.%I for all using (private.is_owner()) with check (private.is_owner())', t);
  end loop;
end $$;

drop policy if exists "admin write" on public.sales;
drop policy if exists "team insert" on public.sales;
drop policy if exists "owner update" on public.sales;
drop policy if exists "owner delete" on public.sales;
create policy "team insert" on public.sales for insert with check (private.is_admin());
create policy "owner update" on public.sales for update using (private.is_owner()) with check (private.is_owner());
create policy "owner delete" on public.sales for delete using (private.is_owner());

-- Sale details
alter table public.sales add column if not exists material_cost numeric(10,2) not null default 0 check (material_cost >= 0);
alter table public.sales add column if not exists customer text not null default '';

-- Customer names stay private: signed-out visitors can read every sales column except customer.
revoke select on public.sales from anon;
grant select (id, date, item, qty, amount, channel, material_cost, created_at) on public.sales to anon;

-- To give your son a login that can add sales only (after creating his user in Authentication):
-- insert into public.admins (email, role) values ('his-email@example.com', 'helper');
