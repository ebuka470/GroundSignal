-- Restrict demo organisations to synthetic incidents and optimise investigation reads.
drop policy if exists "Investigators can create organisation investigations" on public.investigations;
create policy "Investigators can create organisation investigations" on public.investigations
 for insert to authenticated with check (
  exists(
   select 1 from public.memberships m
   join public.organizations o on o.id=m.organization_id
   join public.incidents incident on incident.id=investigations.incident_id
   where m.organization_id=investigations.organization_id and m.user_id=(select auth.uid())
    and m.role in ('administrator','investigator') and (o.is_demo=false or incident.is_demo=true)
  )
 );
drop policy if exists "Read public and authorised incident records" on public.incidents;
create policy "Read public and authorised incident records" on public.incidents
 for select to anon,authenticated using (
  (visibility='public' and publication_status='published')
  or (visibility='public' and publication_status='pending_review'
   and exists(select 1 from public.memberships m join public.organizations o on o.id=m.organization_id where m.user_id=(select auth.uid()) and o.is_demo=false))
  or exists(select 1 from public.investigations i join public.memberships m on m.organization_id=i.organization_id where i.incident_id=incidents.id and m.user_id=(select auth.uid()))
 );
create index if not exists ai_analyses_observation_created_idx on public.ai_analyses(observation_id,created_at desc);
create index if not exists incident_events_incident_created_idx on public.incident_events(incident_id,created_at desc);
create index if not exists incident_events_actor_idx on public.incident_events(actor_id);
create index if not exists incident_observations_observation_idx on public.incident_observations(observation_id);
create index if not exists investigations_assignee_idx on public.investigations(assignee_id);
create index if not exists investigations_org_updated_idx on public.investigations(organization_id,updated_at desc);
create index if not exists memberships_user_idx on public.memberships(user_id);
create index if not exists observation_media_observation_idx on public.observation_media(observation_id);
create index if not exists observations_reporter_created_idx on public.observations(reporter_id,created_at desc);
drop policy if exists "Contributors can read evidence metadata on own reports" on public.observation_media;
drop policy if exists "Organisation members can read linked evidence metadata" on public.observation_media;
create policy "Read own or organisation-linked evidence metadata" on public.observation_media for select to authenticated using(
 exists(select 1 from public.observations o where o.id=observation_media.observation_id and o.reporter_id=(select auth.uid()))
 or exists(select 1 from public.incident_observations io join public.investigations i on i.incident_id=io.incident_id join public.memberships m on m.organization_id=i.organization_id where io.observation_id=observation_media.observation_id and m.user_id=(select auth.uid()))
);
