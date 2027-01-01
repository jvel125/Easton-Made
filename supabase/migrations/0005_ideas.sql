-- Print ideas: the team (owner and helper) can read and add; the owner can delete.
-- Signed-out visitors see nothing.
create table if not exists public.ideas (
  id bigint generated always as identity primary key,
  idea text not null check (char_length(idea) between 1 and 200),
  created_at timestamptz not null default now()
);
alter table public.ideas enable row level security;
drop policy if exists "team read" on public.ideas;
create policy "team read" on public.ideas for select using (private.is_admin());
drop policy if exists "team insert" on public.ideas;
create policy "team insert" on public.ideas for insert with check (private.is_admin());
drop policy if exists "owner delete" on public.ideas;
create policy "owner delete" on public.ideas for delete using (private.is_owner());
