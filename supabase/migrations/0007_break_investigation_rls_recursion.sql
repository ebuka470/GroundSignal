-- Break the investigations -> incidents -> investigations RLS policy cycle.
-- Keep the privileged lookup in a non-exposed schema and restrict execution
-- to authenticated users. The helper validates membership itself before
-- applying the demo/live incident boundary.

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.can_create_investigation(
  p_incident_id uuid,
  p_organization_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    (select auth.uid()) is not null
    and exists (
      select 1
      from public.memberships m
      where m.organization_id = p_organization_id
        and m.user_id = (select auth.uid())
        and m.role in ('administrator', 'investigator')
    )
    and exists (
      select 1
      from public.organizations o
      where o.id = p_organization_id
        and (
          o.is_demo = false
          or exists (
            select 1
            from public.incidents i
            where i.id = p_incident_id
              and i.is_demo = true
          )
        )
    );
$function$;

alter function private.can_create_investigation(uuid, uuid) owner to postgres;

revoke all on function private.can_create_investigation(uuid, uuid)
  from public, anon, authenticated;
grant execute on function private.can_create_investigation(uuid, uuid)
  to authenticated;

drop policy if exists "Investigators can create organisation investigations"
  on public.investigations;

create policy "Investigators can create organisation investigations"
  on public.investigations
  for insert
  to authenticated
  with check (
    private.can_create_investigation(incident_id, organization_id)
  );
