alter table public.observations
  add column if not exists report_details jsonb not null default '{}'::jsonb;

comment on column public.observations.report_details is
  'Structured reporter-provided category-specific details. These values are unverified and must not be treated as AI-confirmed visual evidence.';
