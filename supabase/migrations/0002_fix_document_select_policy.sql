-- Let owners read a document from its owner_id directly.
-- The previous select policy only called document_access(), which cannot see a row
-- while that row is still being inserted. INSERT ... RETURNING then failed RLS.

drop policy if exists documents_select_access on public.documents;

create policy documents_select_access on public.documents
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    or public.document_access(id) is not null
  );
