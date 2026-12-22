-- Follow-up attempt to remove direct anonymous grants from Supabase-managed
-- Storage objects. The Storage table is owned by supabase_storage_admin; the
-- migration runner does not own the relation, so the effective ACL remains
-- managed by Supabase. Anonymous writes are still denied by RLS because the
-- anonymous upload policy was removed in the preceding migration.
REVOKE ALL PRIVILEGES ON TABLE storage.objects FROM anon;
