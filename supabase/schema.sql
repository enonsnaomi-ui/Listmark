-- Listmark Supabase PostgreSQL Schema & Row-Level Security (RLS)
-- Run this script once in your Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  email text not null check (char_length(email) between 3 and 254),
  avatar_url text not null default '' check (char_length(avatar_url) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.personal_tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  notes text not null default '' check (char_length(notes) <= 500),
  completed boolean not null default false,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  due_date text not null default '' check (due_date ~ '^(|\d{4}-\d{2}-\d{2})$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_personal_tasks_owner_created
  on public.personal_tasks (owner_id, created_at desc);

create table if not exists public.shared_lists (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 100),
  description text not null default '' check (char_length(description) <= 300),
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_code text not null check (invite_code ~ '^[a-zA-Z0-9]{6,24}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.list_members (
  list_id uuid not null references public.shared_lists(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  role text not null check (role in ('owner', 'editor')),
  joined_at timestamptz not null default now(),
  primary key (list_id, user_id)
);

create index if not exists idx_list_members_user
  on public.list_members (user_id);

create table if not exists public.shared_tasks (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shared_lists(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  notes text not null default '' check (char_length(notes) <= 500),
  completed boolean not null default false,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  due_date text not null default '' check (due_date ~ '^(|\d{4}-\d{2}-\d{2})$'),
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null check (char_length(author_name) between 1 and 80),
  updated_by_id uuid not null references auth.users(id) on delete cascade,
  updated_by_name text not null check (char_length(updated_by_name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_shared_tasks_list_created
  on public.shared_tasks (list_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Updated-At Triggers
-- ---------------------------------------------------------------------------

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_personal_tasks_updated_at on public.personal_tasks;
create trigger trg_personal_tasks_updated_at
  before update on public.personal_tasks
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_shared_lists_updated_at on public.shared_lists;
create trigger trg_shared_lists_updated_at
  before update on public.shared_lists
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_shared_tasks_updated_at on public.shared_tasks;
create trigger trg_shared_tasks_updated_at
  before update on public.shared_tasks
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Membership Helper Functions & RPCs
-- ---------------------------------------------------------------------------

create or replace function public.is_list_member(p_list_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.list_members lm
    where lm.list_id = p_list_id
      and lm.user_id = auth.uid()
  );
$$;

create or replace function public.is_list_owner(p_list_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.shared_lists sl
    where sl.id = p_list_id
      and sl.owner_id = auth.uid()
  );
$$;

create or replace function public.create_shared_list(
  p_title text,
  p_description text default ''
)
returns table (
  id uuid,
  title text,
  description text,
  owner_id uuid,
  invite_code text,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_title text := left(trim(coalesce(p_title, '')), 100);
  v_clean_desc text := left(trim(coalesce(p_description, '')), 300);
  v_code text := upper(encode(gen_random_bytes(5), 'hex'));
  v_display_name text;
  v_list public.shared_lists%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if char_length(v_clean_title) < 1 then
    raise exception 'List title is required';
  end if;

  select coalesce(
    nullif(trim(p.display_name), ''),
    split_part(coalesce(auth.jwt() ->> 'email', 'Workspace User'), '@', 1),
    'Workspace User'
  )
  into v_display_name
  from public.profiles p
  where p.id = v_uid;

  if v_display_name is null then
    v_display_name := left(
      coalesce(
        nullif(trim(auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
        nullif(trim(auth.jwt() -> 'user_metadata' ->> 'name'), ''),
        split_part(coalesce(auth.jwt() ->> 'email', 'Workspace User'), '@', 1),
        'Workspace User'
      ),
      80
    );
  end if;

  insert into public.shared_lists (title, description, owner_id, invite_code)
  values (v_clean_title, v_clean_desc, v_uid, v_code)
  returning * into v_list;

  insert into public.list_members (list_id, user_id, display_name, role)
  values (v_list.id, v_uid, v_display_name, 'owner');

  return query
  select
    v_list.id,
    v_list.title,
    v_list.description,
    v_list.owner_id,
    v_list.invite_code,
    v_list.created_at,
    v_list.updated_at;
end;
$$;

create or replace function public.join_shared_list(
  p_list_id uuid,
  p_invite_code text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_code text := upper(trim(coalesce(p_invite_code, '')));
  v_found_id uuid;
  v_display_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select sl.id
  into v_found_id
  from public.shared_lists sl
  where sl.id = p_list_id
    and upper(sl.invite_code) = v_clean_code;

  if v_found_id is null then
    raise exception 'Invalid list ID or invite code';
  end if;

  select coalesce(
    nullif(trim(p.display_name), ''),
    split_part(coalesce(auth.jwt() ->> 'email', 'Collaborator'), '@', 1),
    'Collaborator'
  )
  into v_display_name
  from public.profiles p
  where p.id = v_uid;

  if v_display_name is null then
    v_display_name := left(
      coalesce(
        nullif(trim(auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
        nullif(trim(auth.jwt() -> 'user_metadata' ->> 'name'), ''),
        split_part(coalesce(auth.jwt() ->> 'email', 'Collaborator'), '@', 1),
        'Collaborator'
      ),
      80
    );
  end if;

  insert into public.list_members (list_id, user_id, display_name, role)
  values (v_found_id, v_uid, v_display_name, 'editor')
  on conflict (list_id, user_id) do nothing;

  return v_found_id;
end;
$$;

create or replace function public.rotate_shared_list_invite_code(p_list_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_new_code text := upper(encode(gen_random_bytes(5), 'hex'));
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  update public.shared_lists
  set invite_code = v_new_code,
      updated_at = now()
  where id = p_list_id
    and owner_id = v_uid;

  if not found then
    raise exception 'Only the list owner can rotate the invite code';
  end if;

  return v_new_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Row-Level Security (RLS)
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.personal_tasks enable row level security;
alter table public.shared_lists enable row level security;
alter table public.list_members enable row level security;
alter table public.shared_tasks enable row level security;

-- Profiles (strictly isolated to owner)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Personal Tasks (strictly isolated per user)
drop policy if exists "personal_tasks_select_own" on public.personal_tasks;
create policy "personal_tasks_select_own"
  on public.personal_tasks for select
  to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "personal_tasks_insert_own" on public.personal_tasks;
create policy "personal_tasks_insert_own"
  on public.personal_tasks for insert
  to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "personal_tasks_update_own" on public.personal_tasks;
create policy "personal_tasks_update_own"
  on public.personal_tasks for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "personal_tasks_delete_own" on public.personal_tasks;
create policy "personal_tasks_delete_own"
  on public.personal_tasks for delete
  to authenticated
  using (auth.uid() = owner_id);

-- Shared Lists (gated by membership / ownership)
drop policy if exists "shared_lists_select_member" on public.shared_lists;
create policy "shared_lists_select_member"
  on public.shared_lists for select
  to authenticated
  using (public.is_list_member(id));

drop policy if exists "shared_lists_update_owner" on public.shared_lists;
create policy "shared_lists_update_owner"
  on public.shared_lists for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "shared_lists_delete_owner" on public.shared_lists;
create policy "shared_lists_delete_owner"
  on public.shared_lists for delete
  to authenticated
  using (auth.uid() = owner_id);

-- List Members
drop policy if exists "list_members_select_member" on public.list_members;
create policy "list_members_select_member"
  on public.list_members for select
  to authenticated
  using (public.is_list_member(list_id));

drop policy if exists "list_members_delete_self_or_owner" on public.list_members;
create policy "list_members_delete_self_or_owner"
  on public.list_members for delete
  to authenticated
  using (
    (auth.uid() = user_id and role = 'editor')
    or (public.is_list_owner(list_id) and user_id <> auth.uid())
  );

-- Shared Tasks (gated by parent membership)
drop policy if exists "shared_tasks_select_member" on public.shared_tasks;
create policy "shared_tasks_select_member"
  on public.shared_tasks for select
  to authenticated
  using (public.is_list_member(list_id));

drop policy if exists "shared_tasks_insert_member" on public.shared_tasks;
create policy "shared_tasks_insert_member"
  on public.shared_tasks for insert
  to authenticated
  with check (
    public.is_list_member(list_id)
    and auth.uid() = author_id
    and auth.uid() = updated_by_id
  );

drop policy if exists "shared_tasks_update_member" on public.shared_tasks;
create policy "shared_tasks_update_member"
  on public.shared_tasks for update
  to authenticated
  using (public.is_list_member(list_id))
  with check (
    public.is_list_member(list_id)
    and auth.uid() = updated_by_id
  );

drop policy if exists "shared_tasks_delete_member" on public.shared_tasks;
create policy "shared_tasks_delete_member"
  on public.shared_tasks for delete
  to authenticated
  using (public.is_list_member(list_id));

-- ---------------------------------------------------------------------------
-- 5. Realtime Publication
-- ---------------------------------------------------------------------------

alter table public.personal_tasks replica identity full;
alter table public.shared_lists replica identity full;
alter table public.list_members replica identity full;
alter table public.shared_tasks replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'personal_tasks'
  ) then
    alter publication supabase_realtime add table public.personal_tasks;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shared_lists'
  ) then
    alter publication supabase_realtime add table public.shared_lists;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'list_members'
  ) then
    alter publication supabase_realtime add table public.list_members;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shared_tasks'
  ) then
    alter publication supabase_realtime add table public.shared_tasks;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Explicit Role Grants (Required for PostgREST / authenticated role)
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

revoke all on table public.profiles from anon;
revoke all on table public.personal_tasks from anon;
revoke all on table public.shared_lists from anon;
revoke all on table public.list_members from anon;
revoke all on table public.shared_tasks from anon;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.personal_tasks to authenticated;
grant select, insert, update, delete on table public.shared_lists to authenticated;
grant select, delete on table public.list_members to authenticated;
grant select, insert, update, delete on table public.shared_tasks to authenticated;

revoke all on function public.is_list_member(uuid) from public, anon;
revoke all on function public.is_list_owner(uuid) from public, anon;
revoke all on function public.create_shared_list(text, text) from public, anon;
revoke all on function public.join_shared_list(uuid, text) from public, anon;
revoke all on function public.rotate_shared_list_invite_code(uuid) from public, anon;

grant execute on function public.is_list_member(uuid) to authenticated;
grant execute on function public.is_list_owner(uuid) to authenticated;
grant execute on function public.create_shared_list(text, text) to authenticated;
grant execute on function public.join_shared_list(uuid, text) to authenticated;
grant execute on function public.rotate_shared_list_invite_code(uuid) to authenticated;

-- Refresh PostgREST schema cache immediately
notify pgrst, 'reload schema';
