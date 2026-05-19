insert into public.organizations (id, name)
values ('00000000-0000-0000-0000-000000000001', 'North Dock Demo')
on conflict (id) do nothing;

insert into public.organization_members (org_id, user_id, role)
values (
  '00000000-0000-0000-0000-000000000001',
  '11111111-1111-1111-1111-111111111111',
  'owner'
)
on conflict (org_id, user_id) do nothing;

insert into public.runs (
  id,
  org_id,
  created_by,
  supplier_name,
  status,
  cash_budget,
  review_period_days,
  target_service_level,
  risk_mode,
  started_at,
  finished_at
)
values (
  '22222222-2222-2222-2222-222222222222',
  '00000000-0000-0000-0000-000000000001',
  '11111111-1111-1111-1111-111111111111',
  'North Dock Supply',
  'completed',
  180.00,
  14,
  0.95,
  'aggressive',
  now(),
  now()
)
on conflict (id) do nothing;

insert into public.uploads (
  id,
  run_id,
  kind,
  storage_path,
  original_filename,
  row_count
)
values
  (
    '33333333-3333-3333-3333-333333333331',
    '22222222-2222-2222-2222-222222222222',
    'sales',
    '00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222/sales.csv',
    'sales.csv',
    84
  ),
  (
    '33333333-3333-3333-3333-333333333332',
    '22222222-2222-2222-2222-222222222222',
    'inventory',
    '00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222/inventory.csv',
    'inventory.csv',
    4
  ),
  (
    '33333333-3333-3333-3333-333333333333',
    '22222222-2222-2222-2222-222222222222',
    'inbound',
    '00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222/inbound.csv',
    'inbound.csv',
    4
  ),
  (
    '33333333-3333-3333-3333-333333333334',
    '22222222-2222-2222-2222-222222222222',
    'item_master',
    '00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222/item_master.csv',
    'item_master.csv',
    4
  )
on conflict (id) do nothing;

insert into public.recommendations (
  run_id,
  sku,
  recommended_qty,
  spend,
  projected_cover_days_after_order,
  expected_margin_protected,
  holding_penalty,
  objective_value,
  binding_reason,
  explanation
)
values
  (
    '22222222-2222-2222-2222-222222222222',
    'ALP-ROPE-01',
    18,
    90.00,
    9.2,
    144.00,
    0.00,
    144.00,
    'Cash budget keeps the recommendation focused on the highest-value units.',
    '{"stockout_risk": 0.92}'
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    'CIT-KIT-03',
    20,
    70.00,
    4.4,
    80.00,
    0.00,
    80.00,
    'MOQ and case pack set the first feasible order quantity.',
    '{"stockout_risk": 0.88}'
  )
on conflict (run_id, sku) do nothing;
