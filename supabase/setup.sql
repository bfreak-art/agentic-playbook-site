-- The Startup Playbook: accounts and cloud saving.
-- Run once in Supabase > SQL Editor > New query > paste > Run.

-- One row per founder: everything the app keeps in the browser, as one JSON document.
create table if not exists public.playbooks (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  rev bigint not null default 1,
  updated_at timestamptz not null default now(),
  constraint playbooks_size check (pg_column_size(data) < 5000000)
);

-- Row Level Security: each founder can reach only their own row.
alter table public.playbooks enable row level security;
revoke all on public.playbooks from anon;
grant select, insert, update, delete on public.playbooks to authenticated;
create policy "Read own playbook" on public.playbooks for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own playbook" on public.playbooks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own playbook" on public.playbooks for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own playbook" on public.playbooks for delete to authenticated using ((select auth.uid()) = user_id);

-- "Delete my account" in the app: removes the signed-in founder's account and, through the cascade, their saved work.
create or replace function public.delete_my_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = auth.uid();
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
