alter table public.incidents add column if not exists priority_breakdown jsonb not null default '{}'::jsonb;
create index if not exists incidents_priority_score_idx on public.incidents(priority_score desc) where priority_score is not null;
