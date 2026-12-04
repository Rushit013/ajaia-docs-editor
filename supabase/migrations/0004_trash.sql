-- Soft delete so the dashboard Trash filter can list, restore, and permanently remove documents.

alter table public.documents
  add column if not exists deleted_at timestamptz;

create index if not exists documents_owner_deleted_idx
  on public.documents (owner_id, deleted_at);
