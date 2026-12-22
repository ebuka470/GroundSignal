-- Operational assignment, intervention and category-specific incident records.
alter table public.incidents
  add column if not exists workflow_details jsonb not null default '{}'::jsonb;
alter table public.incidents
  add constraint incidents_workflow_details_object_check
  check (jsonb_typeof(workflow_details) = 'object');

create table if not exists public.incident_assignments (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  assigned_to uuid references auth.users(id) on delete set null,
  team_name text,
  instructions text,
  status text not null default 'assigned' check (status in ('assigned','in_progress','completed','cancelled')),
  due_at timestamptz,
  assigned_by uuid not null references auth.users(id),
  completed_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint incident_assignments_team_or_person_check
    check (nullif(btrim(coalesce(team_name,'')),'') is not null or assigned_to is not null)
);
create index if not exists incident_assignments_incident_created_idx
  on public.incident_assignments(incident_id, created_at desc);
create index if not exists incident_assignments_org_status_idx
  on public.incident_assignments(organization_id, status, created_at desc);
alter table public.incident_assignments enable row level security;
revoke all on public.incident_assignments from anon, public;
grant select, insert on public.incident_assignments to authenticated;
grant update(status, instructions, due_at, completed_at, updated_at) on public.incident_assignments to authenticated;

create policy "Organisation members can read incident assignments"
on public.incident_assignments for select to authenticated
using (exists (select 1 from public.memberships m where m.organization_id = incident_assignments.organization_id and m.user_id = (select auth.uid())));

create policy "Investigators can create incident assignments"
on public.incident_assignments for insert to authenticated
with check (
  assigned_by = (select auth.uid())
  and private.can_manage_incident_followup(incident_id, organization_id)
  and exists (
    select 1 from public.investigations inv
    join public.incidents i on i.id = inv.incident_id
    where inv.id = incident_assignments.investigation_id
      and inv.incident_id = incident_assignments.incident_id
      and inv.organization_id = incident_assignments.organization_id
      and inv.is_demo = incident_assignments.is_demo
      and i.is_demo = incident_assignments.is_demo
  )
  and (assigned_to is null or exists (
    select 1 from public.memberships m
    where m.organization_id = incident_assignments.organization_id and m.user_id = incident_assignments.assigned_to
  ))
);

create policy "Investigators can update incident assignments"
on public.incident_assignments for update to authenticated
using (private.can_manage_incident_followup(incident_id, organization_id))
with check (
  private.can_manage_incident_followup(incident_id, organization_id)
  and exists (
    select 1 from public.investigations inv
    where inv.id = incident_assignments.investigation_id
      and inv.incident_id = incident_assignments.incident_id
      and inv.organization_id = incident_assignments.organization_id
      and inv.is_demo = incident_assignments.is_demo
  )
);

create table if not exists public.incident_interventions (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  assignment_id uuid references public.incident_assignments(id) on delete set null,
  intervention_type text not null check (intervention_type in ('drainage_inspection','drainage_clearance','waste_collection','site_inspection','other')),
  status text not null default 'planned' check (status in ('planned','in_progress','completed','unsuccessful')),
  description text not null,
  evidence_observation_id uuid references public.observations(id) on delete set null,
  recorded_by uuid not null references auth.users(id),
  started_at timestamptz,
  completed_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists incident_interventions_incident_created_idx on public.incident_interventions(incident_id, created_at desc);
alter table public.incident_interventions enable row level security;
revoke all on public.incident_interventions from anon, public;
grant select, insert on public.incident_interventions to authenticated;
grant update(status, description, evidence_observation_id, started_at, completed_at, updated_at) on public.incident_interventions to authenticated;

create policy "Organisation members can read incident interventions"
on public.incident_interventions for select to authenticated
using (exists (select 1 from public.memberships m where m.organization_id = incident_interventions.organization_id and m.user_id = (select auth.uid())));

create policy "Investigators can create incident interventions"
on public.incident_interventions for insert to authenticated
with check (
  recorded_by = (select auth.uid())
  and private.can_manage_incident_followup(incident_id, organization_id)
  and exists (
    select 1 from public.investigations inv
    where inv.id = incident_interventions.investigation_id
      and inv.incident_id = incident_interventions.incident_id
      and inv.organization_id = incident_interventions.organization_id
      and inv.is_demo = incident_interventions.is_demo
  )
  and (assignment_id is null or exists (
    select 1 from public.incident_assignments a
    where a.id = incident_interventions.assignment_id
      and a.incident_id = incident_interventions.incident_id
      and a.organization_id = incident_interventions.organization_id
  ))
  and (evidence_observation_id is null or exists (
    select 1 from public.incident_observations io
    where io.incident_id = incident_interventions.incident_id
      and io.observation_id = incident_interventions.evidence_observation_id
  ))
);

create policy "Investigators can update incident interventions"
on public.incident_interventions for update to authenticated
using (private.can_manage_incident_followup(incident_id, organization_id))
with check (
  private.can_manage_incident_followup(incident_id, organization_id)
  and exists (
    select 1 from public.investigations inv
    where inv.id = incident_interventions.investigation_id
      and inv.incident_id = incident_interventions.incident_id
      and inv.organization_id = incident_interventions.organization_id
      and inv.is_demo = incident_interventions.is_demo
  )
);

grant select, update(workflow_details) on public.incidents to authenticated;
