-- GroundSignal national synthetic demo dataset and connected workflows.
alter table public.organizations add column if not exists is_demo boolean not null default false;
alter table public.incidents add column if not exists is_demo boolean not null default false;
alter table public.incidents add column if not exists demo_key text;
alter table public.incidents add column if not exists latitude double precision;
alter table public.incidents add column if not exists longitude double precision;
alter table public.observations add column if not exists is_demo boolean not null default false;
alter table public.observations add column if not exists demo_key text;
alter table public.observations add column if not exists latitude double precision;
alter table public.observations add column if not exists longitude double precision;
alter table public.investigations add column if not exists is_demo boolean not null default false;
create unique index if not exists incidents_demo_key_unique on public.incidents(demo_key) where demo_key is not null;
create unique index if not exists observations_demo_key_unique on public.observations(demo_key) where demo_key is not null;
create index if not exists incidents_demo_public_idx on public.incidents(is_demo,publication_status,created_at desc);
create index if not exists observations_demo_idx on public.observations(is_demo,state,created_at desc);
insert into public.organizations(id,name,organization_type,state,verification_status,is_demo)
values('d0000000-0000-4000-8000-000000000001','GroundSignal National Demo Operations','Demonstration workspace','Nigeria','unverified',true)
on conflict(id) do update set name=excluded.name,is_demo=true,verification_status='unverified';

with locations(n,state,zone,city,lat,lng) as (values (1,'Abia','South East','Umuahia',5.532,7.486),
(2,'Adamawa','North East','Yola',9.203,12.495),
(3,'Akwa Ibom','South South','Uyo',5.051,7.933),
(4,'Anambra','South East','Awka',6.211,7.071),
(5,'Bauchi','North East','Bauchi',10.315,9.844),
(6,'Bayelsa','South South','Yenagoa',4.926,6.267),
(7,'Benue','North Central','Makurdi',7.732,8.539),
(8,'Borno','North East','Maiduguri',11.833,13.15),
(9,'Cross River','South South','Calabar',4.951,8.322),
(10,'Delta','South South','Asaba',6.198,6.731),
(11,'Ebonyi','South East','Abakaliki',6.324,8.113),
(12,'Edo','South South','Benin City',6.335,5.603),
(13,'Ekiti','South West','Ado-Ekiti',7.623,5.22),
(14,'Enugu','South East','Enugu',6.458,7.546),
(15,'FCT','North Central','Abuja',9.076,7.398),
(16,'Gombe','North East','Gombe',10.289,11.168),
(17,'Imo','South East','Owerri',5.484,7.035),
(18,'Jigawa','North West','Dutse',11.759,9.339),
(19,'Kaduna','North West','Kaduna',10.523,7.438),
(20,'Kano','North West','Kano',12.002,8.592),
(21,'Katsina','North West','Katsina',12.99,7.601),
(22,'Kebbi','North West','Birnin Kebbi',12.453,4.197),
(23,'Kogi','North Central','Lokoja',7.802,6.74),
(24,'Kwara','North Central','Ilorin',8.496,4.542),
(25,'Lagos','South West','Ikeja',6.601,3.351),
(26,'Nasarawa','North Central','Lafia',8.493,8.516),
(27,'Niger','North Central','Minna',9.613,6.556),
(28,'Ogun','South West','Abeokuta',7.147,3.361),
(29,'Ondo','South West','Akure',7.257,5.205),
(30,'Osun','South West','Osogbo',7.782,4.541),
(31,'Oyo','South West','Ibadan',7.377,3.947),
(32,'Plateau','North Central','Jos',9.897,8.858),
(33,'Rivers','South South','Port Harcourt',4.815,7.049),
(34,'Sokoto','North West','Sokoto',13.062,5.243),
(35,'Taraba','North East','Jalingo',8.892,11.359),
(36,'Yobe','North East','Damaturu',11.747,11.966),
(37,'Zamfara','North West','Gusau',12.17,6.664)),
categorized as (
 select *,case mod(n-1,6) when 0 then 'flooding'::public.observation_category when 1 then 'blocked_drainage'::public.observation_category when 2 then 'waste_dumping'::public.observation_category when 3 then 'erosion'::public.observation_category when 4 then 'water_pollution'::public.observation_category else 'damaged_infrastructure'::public.observation_category end as category from locations
)
insert into public.incidents(id,title,summary,category,location_label,state,location,visibility,publication_status,priority_score,status,is_demo,demo_key,latitude,longitude,created_at,updated_at)
select gen_random_uuid(),'SIMULATED · '||replace(category::text,'_',' ')||' observation near '||city,
'SYNTHETIC DEMO RECORD — generated for GroundSignal product testing in '||state||'. This is not a real-world report, field inspection, verified hazard or official alert. The location is an approximate city-centre map point.',
category,city,state,extensions.st_setsrid(extensions.st_makepoint(lng,lat),4326)::extensions.geography,'public','published',45+mod(n*13,50),'open',true,'ng-state-'||lower(replace(state,' ','-')),lat,lng,
now()-make_interval(days=>mod(n*3,28)),now()
from categorized on conflict(demo_key) where demo_key is not null do update set title=excluded.title,summary=excluded.summary,category=excluded.category,location_label=excluded.location_label,state=excluded.state,location=excluded.location,visibility='public',publication_status='published',priority_score=excluded.priority_score,is_demo=true,latitude=excluded.latitude,longitude=excluded.longitude,updated_at=now();

with inc as (select id,demo_key,category,location_label,state,latitude,longitude from public.incidents where is_demo=true and demo_key like 'ng-state-%')
insert into public.observations(id,title,description,category,location_label,state,lga,location,status,source,is_demo,demo_key,latitude,longitude,created_at,updated_at)
select gen_random_uuid(),'SIMULATED · Community observation '||copy_no||' · '||inc.location_label,
'SYNTHETIC DEMO OBSERVATION — paired example for testing evidence review and incident linking. No resident submitted this report. No real environmental condition is asserted.',
inc.category,inc.location_label,inc.state,inc.location_label,extensions.st_setsrid(extensions.st_makepoint(inc.longitude+(copy_no-1.5)*0.0015,inc.latitude+(copy_no-1.5)*0.0015),4326)::extensions.geography,
'submitted','simulated',true,inc.demo_key||'-obs-'||copy_no,inc.latitude+(copy_no-1.5)*0.0015,inc.longitude+(copy_no-1.5)*0.0015,
now()-make_interval(days=>mod(length(inc.demo_key)*copy_no,21)),now()
from inc cross join generate_series(1,2) as copy_no
on conflict(demo_key) where demo_key is not null do update set title=excluded.title,description=excluded.description,category=excluded.category,location_label=excluded.location_label,state=excluded.state,lga=excluded.lga,location=excluded.location,status='submitted',source='simulated',is_demo=true,latitude=excluded.latitude,longitude=excluded.longitude,updated_at=now();

insert into public.incident_observations(incident_id,observation_id,match_score,match_reason,relationship_status)
select i.id,o.id,case when right(o.demo_key,1)='1' then 0.82 else 0.76 end,jsonb_build_object('simulated',true,'basis','synthetic paired observations for interface testing','note','Not a validated correlation score'),'proposed'
from public.incidents i join public.observations o on o.demo_key like i.demo_key||'-obs-%'
where i.is_demo=true and i.demo_key like 'ng-state-%'
on conflict(incident_id,observation_id) do update set match_score=excluded.match_score,match_reason=excluded.match_reason,relationship_status='proposed';

insert into public.investigations(id,incident_id,organization_id,assignee_id,investigation_status,internal_notes,is_demo,created_at,updated_at)
select gen_random_uuid(),i.id,'d0000000-0000-4000-8000-000000000001',null,
case mod(row_number() over(order by i.state),4) when 0 then 'monitoring' when 1 then 'in_progress' when 2 then 'open' else 'resolved' end,
'SYNTHETIC DEMO WORKFLOW — not a real investigation or field outcome. Use to test assignment, notes and status transitions.',true,i.created_at,now()
from public.incidents i where i.is_demo=true and i.demo_key like 'ng-state-%'
on conflict(incident_id,organization_id) do update set investigation_status=excluded.investigation_status,internal_notes=excluded.internal_notes,is_demo=true,updated_at=now();

create or replace function public.handle_new_groundsignal_user()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 insert into public.profiles(id,display_name)
 values(new.id,coalesce(new.raw_user_meta_data->>'display_name',split_part(new.email,'@',1)))
 on conflict(id) do nothing;
 return new;
end;
$$;
drop trigger if exists on_groundsignal_auth_user_created on auth.users;
create trigger on_groundsignal_auth_user_created after insert on auth.users for each row execute function public.handle_new_groundsignal_user();
revoke all on function public.handle_new_groundsignal_user() from public,anon,authenticated;

drop policy if exists "Investigators can create organisation investigations" on public.investigations;
create policy "Investigators can create organisation investigations" on public.investigations for insert to authenticated
with check(exists(select 1 from public.memberships m where m.organization_id=investigations.organization_id and m.user_id=(select auth.uid()) and m.role in ('administrator','investigator')));

drop policy if exists "Public can read published public incidents" on public.incidents;
drop policy if exists "Organisation members can read assigned incidents" on public.incidents;
drop policy if exists "Organisation members can read public incident candidates" on public.incidents;
create policy "Read public and authorised incident records" on public.incidents for select to anon,authenticated using(
 (visibility='public' and publication_status='published')
 or (visibility='public' and publication_status='pending_review' and exists(select 1 from public.memberships m where m.user_id=(select auth.uid())))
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
