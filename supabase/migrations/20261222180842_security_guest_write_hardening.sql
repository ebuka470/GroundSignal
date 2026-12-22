-- GroundSignal: remove anonymous write privileges from the application data API.
-- Guest reports are intentionally stored in browser storage. Anonymous visitors
-- must not be able to write observations, evidence metadata, or evidence files.

DROP POLICY IF EXISTS "Guest community observations can be submitted"
  ON public.observations;

DROP POLICY IF EXISTS "Guest evidence metadata can be attached"
  ON public.observation_media;

DROP POLICY IF EXISTS "Guest evidence uploads"
  ON storage.objects;

-- All public application tables have RLS enabled. The only anonymous policy
-- retained by the current product model is public incident SELECT. Anonymous
-- INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER grants are unnecessary;
-- future anonymous write access must be an explicit, reviewed exception.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON ALL TABLES IN SCHEMA public FROM anon;

-- The only Storage bucket is private observation evidence. Evidence uploads
-- require an authenticated reporter and ownership of the observation.
REVOKE INSERT, UPDATE, DELETE
  ON TABLE storage.objects FROM anon;

-- Follow-up completion is intentionally exposed only to authenticated users.
-- The function checks auth.uid(), locks an open request, and verifies report
-- ownership before linking the follow-up. Keep SECURITY DEFINER because its
-- workflow writes across tables with organisation-scoped RLS.
REVOKE ALL ON FUNCTION public.fulfil_incident_followup(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fulfil_incident_followup(uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.fulfil_incident_followup(uuid, uuid) TO authenticated;
