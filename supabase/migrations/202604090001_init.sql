create extension if not exists pgcrypto;

create type public.run_status as enum (
  'draft',
  'queued',
  'processing',
  'completed',
  'failed'
);

create type public.upload_kind as enum (
  'sales',
  'inventory',
  'inbound',
  'item_master'
);

create type public.risk_mode as enum (
  'conservative',
  'aggressive'
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.organization_members (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null,
  supplier_name text,
  status public.run_status not null default 'draft',
  cash_budget numeric(12, 2) not null default 0 check (cash_budget >= 0),
  default_lead_time_days integer not null default 14 check (default_lead_time_days > 0),
  review_period_days integer not null default 14 check (review_period_days > 0),
  target_service_level numeric(5, 4) not null default 0.95 check (
    target_service_level >= 0.5 and target_service_level <= 0.9999
  ),
  risk_mode public.risk_mode not null default 'conservative',
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  error_message text,
  locked_at timestamptz,
  locked_by text
);

create table public.uploads (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.runs(id) on delete cascade,
  kind public.upload_kind not null,
  storage_path text not null,
  original_filename text not null,
  column_mapping jsonb not null default '{}'::jsonb,
  validation_summary jsonb not null default '{}'::jsonb,
  row_count integer,
  created_at timestamptz not null default now(),
  unique (run_id, kind)
);

create table public.normalized_sales (
  run_id uuid not null references public.runs(id) on delete cascade,
  sku text not null,
  date date not null,
  units_sold integer not null check (units_sold >= 0),
  primary key (run_id, sku, date)
);

create table public.normalized_inventory (
  run_id uuid not null references public.runs(id) on delete cascade,
  sku text not null,
  on_hand integer not null check (on_hand >= 0),
  primary key (run_id, sku)
);

create table public.normalized_inbound (
  run_id uuid not null references public.runs(id) on delete cascade,
  sku text not null,
  eta_date date not null,
  qty integer not null check (qty >= 0),
  primary key (run_id, sku, eta_date)
);

create table public.normalized_items (
  run_id uuid not null references public.runs(id) on delete cascade,
  sku text not null,
  supplier text not null,
  unit_cost numeric(12, 2) not null check (unit_cost >= 0),
  case_pack integer not null check (case_pack > 0),
  moq integer not null check (moq >= 0),
  lead_time_days integer not null check (lead_time_days >= 0),
  selling_price numeric(12, 2),
  gross_margin_per_unit numeric(12, 2),
  max_stock_days integer,
  shelf_life_days integer,
  primary key (run_id, sku)
);

create table public.forecast_outputs (
  run_id uuid not null references public.runs(id) on delete cascade,
  sku text not null,
  chosen_model text not null,
  protection_window_days integer not null check (protection_window_days > 0),
  demand_mean numeric(12, 2) not null,
  demand_std numeric(12, 2) not null,
  current_cover_days numeric(12, 2) not null,
  projected_stockout_date_if_no_order date,
  stockout_risk numeric(6, 4) not null,
  primary key (run_id, sku)
);

create table public.recommendations (
  run_id uuid not null references public.runs(id) on delete cascade,
  sku text not null,
  recommended_qty integer not null check (recommended_qty >= 0),
  spend numeric(12, 2) not null check (spend >= 0),
  projected_cover_days_after_order numeric(12, 2) not null,
  expected_margin_protected numeric(12, 2) not null,
  holding_penalty numeric(12, 2) not null,
  objective_value numeric(12, 2) not null,
  binding_reason text not null,
  explanation jsonb not null default '{}'::jsonb,
  primary key (run_id, sku)
);

create table public.column_mapping_templates (
  org_id uuid not null references public.organizations(id) on delete cascade,
  kind public.upload_kind not null,
  mapping jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (org_id, kind)
);

create index runs_org_created_at_idx on public.runs (org_id, created_at desc);
create index runs_status_created_at_idx on public.runs (status, created_at desc);
create index uploads_run_kind_idx on public.uploads (run_id, kind);
create index normalized_sales_run_sku_idx on public.normalized_sales (run_id, sku);
create index normalized_inbound_run_sku_idx on public.normalized_inbound (run_id, sku);
create index forecast_outputs_run_risk_idx on public.forecast_outputs (run_id, stockout_risk desc);
create index recommendations_run_objective_idx on public.recommendations (run_id, objective_value desc);

create or replace function public.has_org_role(target_org uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members members
    where members.org_id = target_org
      and members.user_id = auth.uid()
      and members.role = any(allowed_roles)
  );
$$;

create or replace function public.is_org_member(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_org_role(target_org, array['owner', 'admin', 'member']);
$$;

create or replace function public.storage_path_org_id(object_name text)
returns uuid
language plpgsql
immutable
as $$
begin
  return nullif(split_part(object_name, '/', 1), '')::uuid;
exception
  when others then
    return null;
end;
$$;

grant execute on function public.has_org_role(uuid, text[]) to authenticated;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.storage_path_org_id(text) to authenticated;

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.runs enable row level security;
alter table public.uploads enable row level security;
alter table public.normalized_sales enable row level security;
alter table public.normalized_inventory enable row level security;
alter table public.normalized_inbound enable row level security;
alter table public.normalized_items enable row level security;
alter table public.forecast_outputs enable row level security;
alter table public.recommendations enable row level security;
alter table public.column_mapping_templates enable row level security;

create policy "org members can view organizations"
on public.organizations
for select
to authenticated
using (public.is_org_member(id));

create policy "authenticated users can create organizations"
on public.organizations
for insert
to authenticated
with check (auth.uid() is not null);

create policy "org admins can update organizations"
on public.organizations
for update
to authenticated
using (public.has_org_role(id, array['owner', 'admin']))
with check (public.has_org_role(id, array['owner', 'admin']));

create policy "org members can view memberships"
on public.organization_members
for select
to authenticated
using (public.is_org_member(org_id));

create policy "users can join organizations they create or admins can invite"
on public.organization_members
for insert
to authenticated
with check (
  auth.uid() = user_id
  or public.has_org_role(org_id, array['owner', 'admin'])
);

create policy "org admins can manage memberships"
on public.organization_members
for update
to authenticated
using (public.has_org_role(org_id, array['owner', 'admin']))
with check (public.has_org_role(org_id, array['owner', 'admin']));

create policy "org admins can remove memberships"
on public.organization_members
for delete
to authenticated
using (public.has_org_role(org_id, array['owner', 'admin']));

create policy "org members can view runs"
on public.runs
for select
to authenticated
using (public.is_org_member(org_id));

create policy "org members can create runs"
on public.runs
for insert
to authenticated
with check (
  public.is_org_member(org_id)
  and created_by = auth.uid()
);

create policy "org members can update runs"
on public.runs
for update
to authenticated
using (public.is_org_member(org_id))
with check (public.is_org_member(org_id));

create policy "org members can view uploads"
on public.uploads
for select
to authenticated
using (
  exists (
    select 1
    from public.runs
    where runs.id = uploads.run_id
      and public.is_org_member(runs.org_id)
  )
);

create policy "org members can create uploads"
on public.uploads
for insert
to authenticated
with check (
  exists (
    select 1
    from public.runs
    where runs.id = uploads.run_id
      and public.is_org_member(runs.org_id)
  )
);

create policy "org members can update uploads"
on public.uploads
for update
to authenticated
using (
  exists (
    select 1
    from public.runs
    where runs.id = uploads.run_id
      and public.is_org_member(runs.org_id)
  )
)
with check (
  exists (
    select 1
    from public.runs
    where runs.id = uploads.run_id
      and public.is_org_member(runs.org_id)
  )
);

create policy "org members can view normalized sales"
on public.normalized_sales
for select
to authenticated
using (
  exists (
    select 1
    from public.runs
    where runs.id = normalized_sales.run_id
      and public.is_org_member(runs.org_id)
  )
);

create policy "org members can view normalized inventory"
on public.normalized_inventory
for select
to authenticated
using (
  exists (
    select 1
    from public.runs
    where runs.id = normalized_inventory.run_id
      and public.is_org_member(runs.org_id)
  )
);

create policy "org members can view normalized inbound"
on public.normalized_inbound
for select
to authenticated
using (
  exists (
    select 1
    from public.runs
    where runs.id = normalized_inbound.run_id
      and public.is_org_member(runs.org_id)
  )
);

create policy "org members can view normalized items"
on public.normalized_items
for select
to authenticated
using (
  exists (
    select 1
    from public.runs
    where runs.id = normalized_items.run_id
      and public.is_org_member(runs.org_id)
  )
);

create policy "org members can view forecast outputs"
on public.forecast_outputs
for select
to authenticated
using (
  exists (
    select 1
    from public.runs
    where runs.id = forecast_outputs.run_id
      and public.is_org_member(runs.org_id)
  )
);

create policy "org members can view recommendations"
on public.recommendations
for select
to authenticated
using (
  exists (
    select 1
    from public.runs
    where runs.id = recommendations.run_id
      and public.is_org_member(runs.org_id)
  )
);

create policy "org members can view saved column mappings"
on public.column_mapping_templates
for select
to authenticated
using (public.is_org_member(org_id));

create policy "org members can save column mappings"
on public.column_mapping_templates
for insert
to authenticated
with check (public.is_org_member(org_id));

create policy "org members can update column mappings"
on public.column_mapping_templates
for update
to authenticated
using (public.is_org_member(org_id))
with check (public.is_org_member(org_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'run-uploads',
  'run-uploads',
  false,
  52428800,
  array['text/csv']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "org members can read private run uploads"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'run-uploads'
  and public.storage_path_org_id(name) is not null
  and public.is_org_member(public.storage_path_org_id(name))
);

create policy "org members can create private run uploads"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'run-uploads'
  and public.storage_path_org_id(name) is not null
  and public.is_org_member(public.storage_path_org_id(name))
);

create policy "org members can update private run uploads"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'run-uploads'
  and public.storage_path_org_id(name) is not null
  and public.is_org_member(public.storage_path_org_id(name))
)
with check (
  bucket_id = 'run-uploads'
  and public.storage_path_org_id(name) is not null
  and public.is_org_member(public.storage_path_org_id(name))
);

create policy "org members can delete private run uploads"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'run-uploads'
  and public.storage_path_org_id(name) is not null
  and public.is_org_member(public.storage_path_org_id(name))
);
