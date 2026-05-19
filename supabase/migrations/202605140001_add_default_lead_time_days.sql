alter table public.runs
add column if not exists default_lead_time_days integer not null default 14
check (default_lead_time_days > 0);
