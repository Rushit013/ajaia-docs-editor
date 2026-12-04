-- The collaboration server writes with the secret key, which uses service_role.
-- Earlier migrations grant documents to authenticated only, so service_role
-- receives "permission denied for table documents" on store.

grant select, update on table public.documents to service_role;
grant select, insert on table public.document_versions to service_role;
