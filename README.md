# GroundSignal

Community-powered environmental intelligence infrastructure for Nigeria.

## Current product scope

- Community reporting with optional photo evidence.
- Registered-user report history in Supabase; guest submissions remain browser-local for their own history.
- Public national map populated with a clearly labelled synthetic demonstration dataset.
- Organisation investigation workspaces with intake, assignment, status changes, notes, linked evidence and activity history.
- Organisation access requests with administrator approval.
- Server-side Gemini analysis pipeline for registered photo submissions.

## Synthetic national demonstration data

The Supabase demo dataset contains:
- 37 synthetic incident records: one approximate city-centre point for each of Nigeria's 36 states and the FCT.
- 74 paired synthetic observations linked to those incidents.
- 37 investigation workflow records in a dedicated demo organisation.

Every record is marked with `is_demo=true` and/or `source='simulated'`, and titles and descriptions identify them as synthetic. Coordinates are approximate state-capital/city-centre map points. These are not real reports, environmental measurements, official alerts, verified hazards, or evidence of government response.

## Supabase Edge Function secrets

The `analyse-observation` Edge Function is deployed and wired to registered-user photo submissions. To activate Gemini analysis, add this secret in Supabase Dashboard → Project Settings → Edge Functions → Secrets:

- `GEMINI_API_KEY` — Google AI Studio API key.

The key must remain server-side. Never add it to a `VITE_*` variable or commit it to this repository. Until this secret is configured, report submission still succeeds, and the UI reports that AI analysis could not run.

## Platform administrator bootstrap

Organisation requests are not self-approved. To enable the first platform administrator, register the intended administrator account, then run this once in the Supabase SQL Editor, replacing the email:

```sql
update auth.users
set raw_app_meta_data =
  coalesce(raw_app_meta_data, '{}'::jsonb) ||
  '{"platform_role":"admin"}'::jsonb
where email = 'YOUR_ADMIN_EMAIL';
```

Sign out and back in so the account receives a refreshed session token. The organisation approval panel then becomes available in the Organisation workspace. Approval creates an organisation and an administrator membership, but leaves the organisation's verification status as `unverified`; identity and mandate checks remain a human responsibility.

## Important security and product boundaries

- The demo organisation is isolated from live incidents: demo members can change only demo investigation records.
- Live organisation membership is granted only through administrator review.
- RLS protects observations, investigations, evidence metadata and incident access.
- Original evidence is stored in a private Supabase Storage bucket.
- AI analysis is advisory, requires human review, and cannot verify an incident.
- New AI-generated incident candidates remain `pending_review` and are not public alerts.
- Do not describe the synthetic dataset as national live coverage.

## Development

```bash
npm install
npm run dev
npm run build
```

Required frontend environment variables:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

See `.env.example` for the local environment template.
