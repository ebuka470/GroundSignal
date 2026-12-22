create table if not exists public.incident_followup_requests (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  requested_by uuid not null references auth.users(id),
  request_code uuid not null unique default gen_random_uuid(),
  prompt text not null default 'Please share a current observation of this location and describe what has changed.',
  status text not null default 'open' check (status in ('open','fulfilled','cancelled')),
  fulfilled_observation_id uuid references public.observations(id),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  fulfilled_at timestamptz
);
create index if not exists incident_followup_requests_incident_status_idx on public.incident_followup_requests(incident_id,status,created_at desc);
create index if not exists incident_followup_requests_org_created_idx on public.incident_followup_requests(organization_id,created_at desc);
alter table public.incident_followup_requests enable row level security;
revoke all on public.incident_followup_requests from anon, public;
grant select, insert on public.incident_followup_requests to authenticated;
create or replace function private.can_manage_incident_followup(p_incident_id uuid,p_organization_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
 select exists (
  select 1 from public.memberships m
  join public.organizations o on o.id=m.organization_id
  join public.incidents i on i.id=p_incident_id
  join public.investigations inv on inv.incident_id=i.id and inv.organization_id=m.organization_id
  where m.organization_id=p_organization_id and m.user_id=(select auth.uid())
   and m.role in ('administrator','investigator') and o.is_demo=i.is_demo
 );
$$;
alter function private.can_manage_incident_followup(uuid,uuid) owner to postgres;
revoke all on function private.can_manage_incident_followup(uuid,uuid) from public,anon,authenticated;
grant usage on schema private to authenticated;
grant execute on function private.can_manage_incident_followup(uuid,uuid) to authenticated;
create policy "Organisation members can read follow-up requests" on public.incident_followup_requests for select to authenticated
using (exists (select 1 from public.memberships m where m.organization_id=incident_followup_requests.organization_id and m.user_id=(select auth.uid())));
create policy "Investigators can create follow-up requests" on public.incident_followup_requests for insert to authenticated
with check (
 requested_by=(select auth.uid())
 and private.can_manage_incident_followup(incident_id,organization_id)
 and exists (select 1 from public.incidents i where i.id=incident_followup_requests.incident_id and i.is_demo=incident_followup_requests.is_demo)
);
create or replace function public.fulfil_incident_followup(p_request_code uuid,p_observation_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_request public.incident_followup_requests%rowtype; v_reporter uuid;
begin
 if (select auth.uid()) is null then raise exception 'Sign in is required to submit a follow-up observation.'; end if;
 select * into v_request from public.incident_followup_requests where request_code=p_request_code for update;
 if not found then raise exception 'Follow-up code not recognised.'; end if;
 if v_request.status <> 'open' then raise exception 'This follow-up request is no longer open.'; end if;
 select reporter_id into v_reporter from public.observations where id=p_observation_id;
 if v_reporter is distinct from (select auth.uid()) then raise exception 'You can only attach your own observation.'; end if;
 update public.observations set is_demo=v_request.is_demo,source='community_followup' where id=p_observation_id;
 insert into public.incident_observations(incident_id,observation_id,match_score,match_reason,relationship_status)
 values(v_request.incident_id,p_observation_id,null,jsonb_build_object('basis','follow_up_request','request_id',v_request.id),'accepted');
 update public.incident_followup_requests set status='fulfilled',fulfilled_observation_id=p_observation_id,fulfilled_at=now() where id=v_request.id;
 insert into public.incident_events(incident_id,actor_id,event_type,details)
 values(v_request.incident_id,(select auth.uid()),'followup_observation_received',jsonb_build_object('observation_id',p_observation_id,'request_id',v_request.id,'simulated',v_request.is_demo));
 return v_request.incident_id;
end;
$$;
alter function public.fulfil_incident_followup(uuid,uuid) owner to postgres;
revoke all on function public.fulfil_incident_followup(uuid,uuid) from public,anon;
grant execute on function public.fulfil_incident_followup(uuid,uuid) to authenticated;