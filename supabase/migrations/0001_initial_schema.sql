-- GroundSignal initial schema. Run after enabling PostGIS in Supabase.
create extension if not exists postgis with schema extensions;

create type public.observation_category as enum (
  'flooding','blocked_drainage','waste_dumping','erosion','water_pollution','damaged_infrastructure'
);
create type public.observation_status as enum ('submitted','under_review','verified','monitoring','resolved','rejected');
create type public.incident_visibility as enum ('public','restricted','internal');
create type public.publication_status as enum ('draft','pending_review','published','withdrawn');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  organization_type text,
  state text,
  lga text,
  verification_status text not null default 'unverified',
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('administrator','investigator','analyst','viewer')),
  created_at timestamptz not null default now(),
  unique (organization_id,user_id)
);

create table public.observations (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  title text not null,
  description text not null,
  category public.observation_category not null,
  location_label text,
  state text,
  lga text,
  location extensions.geography(point,4326),
  status public.observation_status not null default 'submitted',
  source text not null default 'community',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index observations_location_gix on public.observations using gist(location);
create index observations_created_at_idx on public.observations(created_at desc);

create table public.observation_media (
  id uuid primary key default gen_random_uuid(),
  observation_id uuid not null references public.observations(id) on delete cascade,
  storage_path text not null,
  media_type text,
  created_at timestamptz not null default now()
);

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  summary text,
  category public.observation_category not null,
  location_label text,
  state text,
  location extensions.geography(point,4326),
  visibility public.incident_visibility not null default 'public',
  publication_status public.publication_status not null default 'pending_review',
  priority_score numeric(5,2),
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index incidents_location_gix on public.incidents using gist(location);

create table public.incident_observations (
  incident_id uuid not null references public.incidents(id) on delete cascade,
  observation_id uuid not null references public.observations(id) on delete cascade,
  match_score numeric(5,4),
  match_reason jsonb not null default '{}'::jsonb,
  relationship_status text not null default 'proposed' check (relationship_status in ('proposed','accepted','rejected')),
  created_at timestamptz not null default now(),
  primary key (incident_id,observation_id)
);

create table public.ai_analyses (
  id uuid primary key default gen_random_uuid(),
  observation_id uuid not null references public.observations(id) on delete cascade,
  provider text not null,
  model text,
  result jsonb not null,
  limitations jsonb not null default '[]'::jsonb,
  requires_human_review boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.incident_events (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.investigations (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  assignee_id uuid references auth.users(id) on delete set null,
  investigation_status text not null default 'open',
  internal_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (incident_id,organization_id)
);

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.observations enable row level security;
alter table public.observation_media enable row level security;
alter table public.incidents enable row level security;
alter table public.incident_observations enable row level security;
alter table public.ai_analyses enable row level security;
alter table public.incident_events enable row level security;
alter table public.investigations enable row level security;

-- Initial conservative policies. Public read access is limited to published public incidents.
create policy "Published public incidents are readable" on public.incidents for select
  using (visibility = 'public' and publication_status = 'published');
create policy "Users can read own observations" on public.observations for select
  using (reporter_id = auth.uid());
create policy "Users can submit observations" on public.observations for insert
  with check (reporter_id = auth.uid());
create policy "Users can read own profile" on public.profiles for select
  using (id = auth.uid());
create policy "Users can create own profile" on public.profiles for insert
  with check (id = auth.uid());
create policy "Members can read their memberships" on public.memberships for select
  using (user_id = auth.uid());

-- Organisation-private investigation rows are only visible to members of that organisation.
create policy "Organisation members can read investigations" on public.investigations for select
  using (exists (
    select 1 from public.memberships m
    where m.organization_id = investigations.organization_id and m.user_id = auth.uid()
  ));
