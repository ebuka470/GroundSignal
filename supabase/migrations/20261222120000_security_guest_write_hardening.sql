-- GroundSignal: align anonymous database permissions with guest-local reporting.
-- Guest reports are intentionally stored in browser storage and must not be
-- accepted as anonymous server-side observations or evidence uploads.

DROP POLICY IF EXISTS "Guest community observations can be submitted"
  ON public.observations;

DROP POLICY IF EXISTS "Guest evidence metadata can be attached"
  ON public.observation_media;

DROP POLICY IF EXISTS "Guest evidence uploads"
  ON storage.objects;

-- Remove the underlying anonymous write grants as well as the RLS policies.
-- Authenticated resident and organisation policies remain unchanged.
REVOKE INSERT ON TABLE public.observations FROM anon;
REVOKE INSERT ON TABLE public.observation_media FROM anon;
REVOKE INSERT ON TABLE storage.objects FROM anon;
