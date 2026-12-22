# GroundSignal Phase 1A — Security baseline

**Date:** 22 December 2026  
**Project:** `qvaomnygpronnpqtduol`

## Completed and verified

- RLS is enabled on all 14 application tables in the `public` schema.
- Removed anonymous INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER privileges from application tables in `public`.
- Removed anonymous observation submission and evidence metadata policies.
- Removed the anonymous evidence-upload policy from `storage.objects`.
- Preserved authenticated observation submission, evidence metadata insertion and evidence upload policies.
- Restricted `public.fulfil_incident_followup(uuid, uuid)` execution to authenticated users. The function remains SECURITY DEFINER because it performs a cross-table follow-up workflow; it checks `auth.uid()`, locks the request, checks that it is open and verifies report ownership.
- Confirmed that anonymous execution of the follow-up function is denied and authenticated execution remains available.
- Confirmed that guest reports remain local in the browser and do not require anonymous database writes.

## Supabase-managed Storage ACL limitation

The Storage objects table is owned by `supabase_storage_admin`. The migration runner did not remove the direct anonymous table ACL despite the explicit REVOKE. The anonymous upload RLS policy is removed, so anonymous requests have no matching INSERT policy and are denied by RLS. The direct ACL should be reviewed with Supabase support or an owner-authorized maintenance path; do not change the Storage table owner.

## Remaining security settings

- Supabase Auth leaked-password protection remains disabled. The available project database connector does not expose the Auth password-security setting. Enable it in Supabase Auth password security settings and verify it in the dashboard.
- The Security Advisor will continue to report the authenticated SECURITY DEFINER follow-up function. This is an intentional endpoint, not an accidental anonymous exposure. Keep its function body and grants under review.
- Run authenticated end-to-end checks for resident report submission, evidence upload, organisation evidence access and follow-up completion before treating the production release as fully validated.

## Migration history reconciliation

The live database has 16 migration records. The repository previously contained only eight migration files, so the checked-in history is incomplete. The two Phase 1A migrations are now tracked using the exact versions recorded by Supabase. The earlier missing migrations must not be reconstructed from names alone; recover their original SQL from version control or backups before attempting a fresh-project replay.

## Verification snapshot

- All 14 public application tables: RLS enabled.
- Anonymous observation INSERT: denied by table privilege and RLS.
- Anonymous observation-media INSERT: denied by table privilege and RLS.
- Anonymous Storage upload: no anonymous INSERT policy; direct ACL remains due managed ownership.
- Authenticated observation, evidence metadata and Storage INSERT grants: retained.
- Anonymous follow-up RPC execution: denied.
- Authenticated follow-up RPC execution: retained.
