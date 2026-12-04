-- Ajaia Docs initial schema, grants, and row level security.

create schema if not exists private;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null,
  created_at timestamptz not null default now(),
  constraint profiles_display_name_len check (char_length(display_name) between 1 and 80),
  constraint profiles_email_len check (char_length(email) between 3 and 320)
);

create unique index profiles_email_lower_uidx on public.profiles (lower(email));

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Untitled document',
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  content_version integer not null default 1,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documents_title_len check (char_length(title) between 1 and 200),
  constraint documents_version_positive check (content_version >= 1),
  constraint documents_content_size check (octet_length(content::text) <= 1500000)
);

create index documents_owner_updated_idx
  on public.documents (owner_id, updated_at desc);

create table public.document_shares (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  shared_with_user_id uuid not null references public.profiles (id) on delete cascade,
  permission text not null,
  created_at timestamptz not null default now(),
  constraint document_shares_permission_chk check (permission in ('viewer', 'editor')),
  constraint document_shares_unique_recipient unique (document_id, shared_with_user_id)
);

create index document_shares_recipient_idx
  on public.document_shares (shared_with_user_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      split_part(new.email, '@', 1)
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.document_access(doc_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when d.owner_id = (select auth.uid()) then 'owner'
    when s.permission is not null then s.permission
    else null
  end
  from public.documents d
  left join public.document_shares s
    on s.document_id = d.id
   and s.shared_with_user_id = (select auth.uid())
  where d.id = doc_id
  limit 1;
$$;

create or replace function public.lookup_profile_by_email(lookup_email text)
returns table (id uuid, email text, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.email, p.display_name
  from public.profiles p
  where lower(p.email) = lower(lookup_email)
    and (select auth.uid()) is not null
  limit 1;
$$;

create or replace function private.document_owner_id(doc_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select owner_id from public.documents where id = doc_id;
$$;

create or replace function private.share_recipient_id(share_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select shared_with_user_id from public.document_shares where id = share_id;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.document_access(uuid) from public, anon;
revoke all on function public.lookup_profile_by_email(text) from public, anon;
revoke all on function private.document_owner_id(uuid) from public, anon;
revoke all on function private.share_recipient_id(uuid) from public, anon;

grant execute on function public.document_access(uuid) to authenticated;
grant execute on function public.lookup_profile_by_email(text) to authenticated;
grant execute on function private.document_owner_id(uuid) to authenticated;
grant execute on function private.share_recipient_id(uuid) to authenticated;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.documents from anon, authenticated;
revoke all on table public.document_shares from anon, authenticated;

grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.documents to authenticated;
grant select, insert, update, delete on table public.document_shares to authenticated;

alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_shares enable row level security;

create policy profiles_select_visible on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1
      from public.documents d
      where d.owner_id = profiles.id
        and public.document_access(d.id) is not null
    )
    or exists (
      select 1
      from public.document_shares s
      join public.documents d on d.id = s.document_id
      where d.owner_id = (select auth.uid())
        and s.shared_with_user_id = profiles.id
    )
  );

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy documents_select_access on public.documents
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    or public.document_access(id) is not null
  );

create policy documents_insert_own on public.documents
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy documents_update_editors on public.documents
  for update to authenticated
  using (public.document_access(id) in ('owner', 'editor'))
  with check (
    public.document_access(id) in ('owner', 'editor')
    and owner_id = private.document_owner_id(id)
  );

create policy documents_delete_owner on public.documents
  for delete to authenticated
  using (public.document_access(id) = 'owner');

create policy shares_select_parties on public.document_shares
  for select to authenticated
  using (
    shared_with_user_id = (select auth.uid())
    or public.document_access(document_id) = 'owner'
  );

create policy shares_insert_owner on public.document_shares
  for insert to authenticated
  with check (
    public.document_access(document_id) = 'owner'
    and shared_with_user_id <> (select auth.uid())
  );

create policy shares_update_owner on public.document_shares
  for update to authenticated
  using (public.document_access(document_id) = 'owner')
  with check (
    public.document_access(document_id) = 'owner'
    and shared_with_user_id = private.share_recipient_id(id)
  );

create policy shares_delete_owner on public.document_shares
  for delete to authenticated
  using (public.document_access(document_id) = 'owner');
