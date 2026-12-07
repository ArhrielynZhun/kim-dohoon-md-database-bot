-- Kim Dohoon-Md Database
-- Jalankan seluruh file ini di Supabase > SQL Editor > New query.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'viewer' check (role in ('admin','editor','viewer')),
  created_at timestamptz not null default now()
);

create table if not exists public.bots (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  owner_name text not null,
  service_type text not null default 'Jadibot',
  start_date date not null,
  end_date date not null,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bots_date_check check (end_date >= start_date)
);

create index if not exists bots_phone_idx on public.bots(phone);
create index if not exists bots_end_date_idx on public.bots(end_date);
create index if not exists bots_owner_idx on public.bots(owner_name);

create table if not exists public.bot_history (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.bots(id) on delete cascade,
  action text not null,
  details text,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists bot_history_bot_id_idx on public.bot_history(bot_id);

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, role)
  values (new.id, new.email, 'viewer')
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists bots_updated_at on public.bots;
create trigger bots_updated_at before update on public.bots
for each row execute procedure public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.bots enable row level security;
alter table public.bot_history enable row level security;

drop policy if exists "profiles_select_self_or_admin" on public.profiles;
create policy "profiles_select_self_or_admin" on public.profiles
for select to authenticated
using (id = auth.uid() or public.current_user_role() = 'admin');

drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update" on public.profiles
for update to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

drop policy if exists "bots_read_authenticated" on public.bots;
create policy "bots_read_authenticated" on public.bots
for select to authenticated using (true);

drop policy if exists "bots_insert_editors" on public.bots;
create policy "bots_insert_editors" on public.bots
for insert to authenticated
with check (public.current_user_role() in ('admin','editor'));

drop policy if exists "bots_update_editors" on public.bots;
create policy "bots_update_editors" on public.bots
for update to authenticated
using (public.current_user_role() in ('admin','editor'))
with check (public.current_user_role() in ('admin','editor'));

drop policy if exists "bots_delete_editors" on public.bots;
create policy "bots_delete_editors" on public.bots
for delete to authenticated
using (public.current_user_role() in ('admin','editor'));

drop policy if exists "history_read_authenticated" on public.bot_history;
create policy "history_read_authenticated" on public.bot_history
for select to authenticated using (true);

drop policy if exists "history_insert_editors" on public.bot_history;
create policy "history_insert_editors" on public.bot_history
for insert to authenticated
with check (public.current_user_role() in ('admin','editor'));

-- Profil pertama dibuat otomatis sebagai viewer.
-- Setelah akun owner didaftarkan, jalankan query berikut dengan email owner:
-- update public.profiles set role = 'admin' where email = 'EMAIL_OWNER_KAMU';

-- Untuk mengubah role pengelola:
-- update public.profiles set role = 'editor' where email = 'EMAIL_EDITOR';
-- update public.profiles set role = 'viewer' where email = 'EMAIL_VIEWER';
