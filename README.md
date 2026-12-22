# GroundSignal

**From community observations to accountable environmental action.**

GroundSignal is a multi-city Nigerian environmental incident intelligence and response-coordination platform. Its first operational workflows are urban drainage blockage and illegal dumping: residents submit observations, AI assists with intake and evidence extraction, and authorised organisations review, assign, document interventions and track whether conditions change or return.

The product is built around **environmental memory**: a persistent record of what has been observed, how a condition has changed, what evidence is still missing and whether an intervention appears to have improved the situation.

> GroundSignal is a prototype. Its demonstration dataset is synthetic, AI assessments are advisory, and the platform is not an official emergency-alert or environmental-monitoring service.

## Product experience

GroundSignal has one responsive application with different layouts for community use and organisational investigation.

### Community experience

- **Home:** environmental updates and a summary of the platform's incident activity.
- **Explore:** browse the incident map, search and filter published incidents.
- **Report:** submit an environmental observation with a description, location, optional photo evidence and category-specific details for drainage blockage or illegal dumping.
- **Profile:** view account information, personal report history, organisation access and appearance settings.
- **Appearance:** choose light mode, dark mode or follow the device's system preference.

The mobile experience uses a four-destination navigation: Home, Explore, Report and Profile. Organisation tools are reached through the Profile area rather than taking space in the community navigation.

### Organisation workspace

Authorised organisation members can use the investigation workspace to:

- Review the incident intake queue and claim incidents for investigation.
- Inspect linked observations, available evidence and AI assessments.
- See an incident's observation history and activity timeline.
- Review evidence-completeness gaps, including missing visual evidence, unavailable AI assessment, unknown reporter independence and stale observations.
- Update investigation status and add internal notes.
- Create field assignments to a named team and optionally the current organisation member.\n- Record planned, in-progress and completed interventions, optionally linking them to an assignment and supporting observation.\n- Record possible recurrence and reopen an investigation for fresh evidence.\n- Request a follow-up observation from the community and link the response to the existing incident.\n- Filter intake and investigation queues by Nigerian state and workflow category.
- Review organisation-level investigation activity and analytics.

The desktop workspace is designed for deeper investigation and coordination; the mobile workspace presents the same work as a focused case file.

## Environmental memory

An incident is intended to be more than a single report. Its evolving case record can include:

- First and most recent observation dates.
- Linked observations and identifiable reporters.
- Changes in reported conditions over time.
- Evidence-completeness checks and outstanding follow-up requests.
- Investigation activity, status changes and recorded interventions.

GroundSignal can surface possible relationships between observations and environmental conditions. A relationship or pattern is not automatically proof of causation. Evidence gaps are completeness checks, not proof that a hazard is absent or present.

Follow-up requests allow an investigator to ask the community for a current observation. A resident signs in, submits a report with the request code, and the report is linked to the relevant incident. If linking fails, the submitted observation remains saved. Follow-up submissions currently bypass automatic AI analysis.

## Report and investigation lifecycle

Observation and incident states are separate.

A typical observation flow is:

`Submitted → Processing → Analysed → Linked or Standalone → Under review`

A human reviewer may then mark an observation as verified, unverified or rejected. Incident investigations have their own workflow, including open, in-progress, monitoring and resolved states.

AI analysis does not verify reports. New AI-generated incident candidates remain pending review and are not presented as confirmed public alerts.

## AI analysis and prioritisation

The `analyse-observation` Supabase Edge Function uses Google's Gemini multimodal API to analyse submitted photo evidence. It also receives structured reporter-provided category details as explicitly unverified context, separate from what the model can identify in an image. It can extract visible details, suggest a category, describe visible severity cues, record confidence and state limitations. It does not infer a precise location from an image.

Incident matching is deliberately conservative and uses factors such as state, category, entered location, recency and text similarity. The resulting match index is a prototype similarity measure, **not** a probability that two reports describe the same event.

The current triage score is calculated as:

`P = 0.35S + 0.25E + 0.20R + 0.20C`

Where:
- `S` = visible severity assessment.
- `E` = evidence completeness.
- `R` = recency.
- `C` = independent corroboration.

This is a prototype prioritisation index, not a calibrated risk probability, official hazard rating or flood forecast. Important decisions require human review.

If AI analysis fails or the Gemini secret is unavailable, the report should remain stored; AI failure must not be treated as report-submission failure.

## Demonstration data and limitations

The Supabase demonstration dataset currently contains:

- **37 synthetic incidents:** one approximate city-centre point for each of Nigeria's 36 states and the FCT.
- **74 synthetic observations** linked to those incidents.
- **37 synthetic investigation records** in a dedicated demo organisation.

Demo records are flagged with `is_demo=true` and/or `source='simulated'`; their titles and descriptions identify them as synthetic. Coordinates are approximate state-capital or city-centre map points.

These records are **not** real community reports, environmental measurements, official alerts, verified hazards or evidence of government response. The national map is a cold-start and quality-assurance harness, not a coverage claim. The curated Enugu and Port Harcourt stories are deterministic walkthroughs of intake, assignment, intervention and follow-up behaviour. They do not represent real community submissions, real field teams or completed public works. The map does not represent comprehensive coverage of Nigeria or its local government areas. No official government environmental data feeds are currently connected.

Other current limitations:
- AI analysis has not yet been confirmed through a complete end-to-end production report test.
- Follow-up observations are linked to incidents but do not currently receive automatic AI analysis.\n- Team assignments and intervention records are implemented in the demo workspace; live organisational deployment and field-team integrations have not been validated.
- The service worker caches the application shell; this does not yet provide a complete offline reporting queue or guarantee that reports can be submitted without connectivity.
- Organisation approval does not itself verify an organisation's identity or mandate. Approved organisations currently retain an `unverified` verification status.
- Some database policies, particularly around observation-media metadata insertion, still need further hardening before a production launch.
- The current priority and similarity measures are prototype heuristics and have not been calibrated against verified real-world outcomes.

## Access and security model

GroundSignal separates public intelligence from restricted investigation data.

- **Public:** published incident information, general location, category, public verification state, broad priority information, timelines and aggregate statistics.
- **Organisation workspace:** authorised members can access investigation records, evidence and AI analysis where permitted, internal notes, assignments and verification workflows.
- **Demo workspace:** demo membership is isolated from live incident records and cannot be used to modify real investigations.

Supabase Row Level Security (RLS) is used to enforce access at the database layer. Hiding a control in the frontend is not considered an access-control mechanism. Original observation evidence is stored in a private Supabase Storage bucket. Assignment and intervention records are organisation-scoped. Reporter-provided category details are not treated as verified evidence.

The frontend uses only the Supabase publishable key. Never expose a Supabase service-role key or Gemini API key in browser code, a `VITE_*` variable or a committed file.

## Technology

- **Frontend:** React 19, TypeScript and Vite.
- **Maps:** MapLibre GL JS.
- **Backend and data:** Supabase PostgreSQL, PostGIS, Auth, Storage and Edge Functions.
- **AI:** Gemini multimodal API, called server-side by the `analyse-observation` Edge Function.
- **PWA:** web app manifest, application icons and a service worker for application-shell caching.
- **Hosting:** Vercel, connected to the GitHub repository for automatic frontend deployments.

The application currently uses Supabase for persistent data and browser storage for local guest report history. A durable IndexedDB-based offline report queue is planned but is not yet implemented.

## Repository structure

```
public/
  logo.png
  manifest.json
  sw.js
src/
  components/
  lib/
  App.tsx
  main.tsx
  styles.css
supabase/
  functions/
    analyse-observation/
    organisation-access/
  migrations/
```

The two deployed Edge Functions have separate responsibilities:

- `analyse-observation`: authenticates the report owner, accesses private evidence, requests Gemini analysis, stores the assessment and attempts conservative incident matching.
- `organisation-access`: supports demo-workspace access and platform-admin review of organisation access requests.

## Local development

Requirements: Node.js and npm.

```bash
git clone https://github.com/ebuka470/GroundSignal.git
cd GroundSignal
npm install
cp .env.example .env
npm run dev
```

Required frontend environment variables:

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable/anon key |

Useful commands:

```bash
npm run dev
npm run typecheck
npm run build
npm run preview
```

## Supabase configuration

The frontend environment variables above are required for local development. The `analyse-observation` Edge Function also requires a server-side secret:

- `GEMINI_API_KEY` — Google AI Studio API key.

Configure it in Supabase Dashboard → Project Settings → Edge Functions → Secrets. Keep it server-side; do not commit it or expose it through a frontend environment variable.

The Edge Functions are deployed separately from the Vercel frontend. Updating frontend code through GitHub does not deploy Supabase Edge Function changes; deploy changed functions to Supabase as a separate step.

### Platform administrator bootstrap

Organisation access requests require platform-admin review. To bootstrap the first platform administrator, register the intended account and run this once in the Supabase SQL Editor, replacing the email address:

```sql
update auth.users
set raw_app_meta_data =
  coalesce(raw_app_meta_data, '{}'::jsonb) ||
  '{"platform_role":"admin"}'::jsonb
where email = 'YOUR_ADMIN_EMAIL';
```

Sign out and back in so the account receives a refreshed session token. The organisation approval panel then becomes available in the Organisation workspace. Approval creates an organisation and an administrator membership, but leaves the organisation verification status as `unverified`; identity and mandate checks remain a human responsibility.

## Deployment

The GitHub repository is connected to Vercel. Commit and push frontend changes to the connected branch to trigger the Vercel build and deployment. Check the Vercel deployment status before treating a change as live.

Supabase migrations and Edge Function deployments are separate backend operations and must be applied to the intended Supabase project independently.

## Project direction

GroundSignal is being developed as community-powered environmental intelligence infrastructure. The long-term direction is to connect observations into durable evidence records, reveal recurring patterns, identify what investigators still need to know and make response outcomes easier to track.

The current implementation is a working prototype with demonstration data and important production-hardening work remaining. It should not be represented as a live national environmental surveillance network or emergency-response authority.


## Initial operational workflows

GroundSignal shares one incident-management engine across two category-specific workflows.

### Urban drainage blockage

- Capture visible obstruction type, observed flow condition, visible water and whether the location can be observed from a public area.
- Review related observations and current evidence.
- Assign a drainage inspection or clearance task to a responsible team.
- Record the intervention and supporting evidence.
- Track follow-up observations and possible recurrence.

### Illegal dumping

- Capture visible waste type, site context and whether the accumulation appears to obstruct drainage.
- Review repeated reports at the same location.
- Assign site inspection or waste collection.
- Record collection status and supporting evidence.
- Monitor whether the site appears clear or waste accumulation returns.

Reporter-provided structured details are stored separately from AI assessments and are always treated as unverified context. AI must not describe these details as visually confirmed. Category-specific incident details are separately recorded by authorised investigators.

The organisation workspace supports multi-city filtering across Nigerian states. This is geographic product capability, not evidence that GroundSignal currently has active partners, field teams or verified coverage in every city. Responsibility for a case must be configured and reviewed by the participating organisation; the platform does not assume one universal agency owns every incident.
