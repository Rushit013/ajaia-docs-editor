-- Link sharing, commenter role, version history, comments, and access requests.

create extension if not exists pgcrypto with schema extensions;

alter table public.document_shares
  drop constraint document_shares_permission_chk;

alter table public.document_shares
  add constraint document_shares_permission_chk
  check (permission in ('viewer', 'commenter', 'editor'));

alter table public.documents
  add column link_access text not null default 'restricted',
  add column link_permission text not null default 'viewer',
  add column link_token_hash text,
  add column link_revoked_at timestamptz,
  add column editors_can_share boolean not null default false,
  add column yjs_state bytea,
  add column content_hash text;

alter table public.documents
  add constraint documents_link_access_chk
  check (link_access in ('restricted', 'anyone_with_link'));

alter table public.documents
  add constraint documents_link_permission_chk
  check (link_permission in ('viewer', 'commenter', 'editor'));

create unique index documents_link_token_hash_uidx
  on public.documents (link_token_hash)
  where link_token_hash is not null;

create or replace function public.protect_document_control_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and (select auth.uid()) is distinct from old.owner_id then
    new.link_access := old.link_access;
    new.link_permission := old.link_permission;
    new.link_token_hash := old.link_token_hash;
    new.link_revoked_at := old.link_revoked_at;
    new.editors_can_share := old.editors_can_share;
    new.yjs_state := old.yjs_state;
    new.owner_id := old.owner_id;
  end if;
  return new;
end;
$$;

create trigger documents_protect_control_columns
  before update on public.documents
  for each row execute function public.protect_document_control_columns();

revoke all on function public.protect_document_control_columns() from public, anon, authenticated;

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  version_number integer not null,
  snapshot jsonb not null,
  yjs_state bytea,
  label text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint document_versions_unique unique (document_id, version_number)
);

create index document_versions_document_idx
  on public.document_versions (document_id, version_number desc);

create table public.document_comments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid references public.document_comments (id) on delete cascade,
  body text not null,
  quote text,
  anchor jsonb,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint document_comments_body_len check (char_length(body) between 1 and 4000)
);

create index document_comments_document_idx
  on public.document_comments (document_id, created_at);

create table public.access_requests (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  requester_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint access_requests_unique unique (document_id, requester_id)
);

create or replace function public.open_shared_document(raw_token text)
returns table (
  document_id uuid,
  title text,
  content jsonb,
  role text,
  owner_display_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  token_hash text;
begin
  if raw_token is null or char_length(raw_token) < 20 then
    return;
  end if;
  token_hash := encode(extensions.digest(convert_to(raw_token, 'utf8'), 'sha256'), 'hex');
  return query
  select
    d.id,
    d.title,
    case
      when d.link_access = 'anyone_with_link' and d.link_revoked_at is null then d.content
      else '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb
    end,
    case
      when d.link_access = 'anyone_with_link' and d.link_revoked_at is null then d.link_permission
      else null
    end,
    p.display_name
  from public.documents d
  join public.profiles p on p.id = d.owner_id
  where d.link_token_hash = token_hash
    and d.link_revoked_at is null;
end;
$$;

create or replace function private.editor_may_share(doc_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.documents d
    where d.id = doc_id
      and d.editors_can_share
      and public.document_access(d.id) = 'editor'
  );
$$;

revoke all on function public.open_shared_document(text) from public;
grant execute on function public.open_shared_document(text) to anon, authenticated;
revoke all on function private.editor_may_share(uuid) from public, anon;
grant execute on function private.editor_may_share(uuid) to authenticated;

drop policy if exists shares_insert_owner on public.document_shares;
drop policy if exists shares_update_owner on public.document_shares;
drop policy if exists shares_delete_owner on public.document_shares;

create policy shares_insert_owner on public.document_shares
  for insert to authenticated
  with check (
    (
      public.document_access(document_id) = 'owner'
      or private.editor_may_share(document_id)
    )
    and shared_with_user_id <> (select auth.uid())
  );

create policy shares_update_owner on public.document_shares
  for update to authenticated
  using (
    public.document_access(document_id) = 'owner'
    or private.editor_may_share(document_id)
  )
  with check (
    (
      public.document_access(document_id) = 'owner'
      or private.editor_may_share(document_id)
    )
    and shared_with_user_id = private.share_recipient_id(id)
  );

create policy shares_delete_owner on public.document_shares
  for delete to authenticated
  using (
    public.document_access(document_id) = 'owner'
    or private.editor_may_share(document_id)
  );

revoke all on table public.document_versions from anon, authenticated;
revoke all on table public.document_comments from anon, authenticated;
revoke all on table public.access_requests from anon, authenticated;

grant select on table public.document_versions to authenticated;
grant select, insert, update on table public.document_comments to authenticated;
grant select, insert, delete on table public.access_requests to authenticated;

alter table public.document_versions enable row level security;
alter table public.document_comments enable row level security;
alter table public.access_requests enable row level security;

create policy versions_select_access on public.document_versions
  for select to authenticated
  using (public.document_access(document_id) is not null);

create policy comments_select_access on public.document_comments
  for select to authenticated
  using (public.document_access(document_id) is not null);

create policy comments_insert_commenters on public.document_comments
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and public.document_access(document_id) in ('owner', 'editor', 'commenter')
  );

create policy comments_update_participants on public.document_comments
  for update to authenticated
  using (
    author_id = (select auth.uid())
    or public.document_access(document_id) in ('owner', 'editor')
  )
  with check (
    author_id = (select auth.uid())
    or public.document_access(document_id) in ('owner', 'editor')
  );

create policy requests_insert_own on public.access_requests
  for insert to authenticated
  with check (requester_id = (select auth.uid()));

create policy requests_select_parties on public.access_requests
  for select to authenticated
  using (
    requester_id = (select auth.uid())
    or public.document_access(document_id) = 'owner'
  );

create policy requests_delete_owner on public.access_requests
  for delete to authenticated
  using (public.document_access(document_id) = 'owner');
