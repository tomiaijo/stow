You are a senior full-stack engineer. Build the MVP for a product called **Stow**.

## Product
Stow is a **cash-aware purchase order optimizer** for ecommerce brands and small wholesalers.

The MVP solves one specific job:
> Given recent sales, current stock, inbound stock, supplier constraints, and a cash budget, tell me exactly what quantity to order for each SKU from one supplier today.

This is **not** a generic inventory dashboard.
This is a **solver product**.

## User / ICP
Initial customer:
- ecommerce brand or small wholesaler
- 100–500 active SKUs
- 1 main supplier at a time
- currently operates from spreadsheets / CSV exports
- struggles with stockouts vs overbuying
- has constraints: budget, MOQ, case pack, lead time

## Stack
Use this stack unless there is a strong reason not to:

### Frontend
- Next.js App Router
- TypeScript
- Tailwind CSS
- deployed on Vercel

### Data / auth / storage
- Supabase
- Supabase Auth
- Supabase Postgres
- Supabase Storage

### Backend / heavy compute
- Python 3.12
- run on my Kubernetes cluster
- use Python for ingestion, forecasting, optimization, export generation
- avoid a synchronous Python API unless necessary
- prefer a **background worker** that polls jobs from Postgres
- if Kubernetes health checks require it, add a tiny FastAPI app with `/healthz`

### Infra philosophy
- keep it simple
- do not introduce Redis unless it becomes truly necessary
- use Supabase Postgres as the job source of truth for MVP
- use Docker for worker image
- include basic K8s manifests or Helm values for worker deployment

## Non-goals for MVP
Do NOT build any of this:
- Shopify / Amazon / ERP integrations
- PDF ingestion
- multi-supplier global optimization
- container geometry / pallet packing
- multi-warehouse logic
- PO sending to suppliers
- collaboration / comments / approvals
- advanced charts
- email digests
- mobile app
- AI chat UI

## Core MVP scope
Users can:
1. sign in
2. create an organization
3. upload 4 CSV files
4. map CSV columns if needed
5. choose one supplier
6. set cash budget + review period + service level
7. run optimization
8. see recommended PO by SKU
9. inspect explanation for each SKU
10. export results as CSV
11. revisit past runs

## Required input files
Implement CSV upload for these four file types only.

### 1) sales.csv
Required columns:
- sku
- date
- units_sold

### 2) inventory.csv
Required columns:
- sku
- on_hand

### 3) inbound.csv
Required columns:
- sku
- qty
- eta_date

### 4) item_master.csv
Required columns:
- sku
- supplier
- unit_cost
- case_pack
- moq
- lead_time_days

Optional columns:
- selling_price
- gross_margin_per_unit
- max_stock_days
- shelf_life_days

If `gross_margin_per_unit` is missing but `selling_price` exists, compute a rough margin using a simple default configurable margin rate.
If both are missing, fall back to a neutral value and show a warning.

## UX requirements
Keep UI minimal and clean.

### Screen 1: Sign in
- Supabase Auth
- email magic link or email/password, simplest stable option

### Screen 2: Runs dashboard
- list past runs
- create new run button
- show status: draft / queued / processing / completed / failed

### Screen 3: New run wizard
Step 1: upload files
Step 2: map columns
Step 3: choose supplier + settings

Settings:
- supplier
- cash budget
- review period in days
- target service level
- conservative/aggressive mode toggle

### Screen 4: Results
Top summary cards:
- total spend used
- number of SKUs ordered
- expected stockouts avoided
- projected margin protected
- top binding constraint

Main table columns:
- sku
- recommended_qty
- unit_cost
- spend
- current_cover_days
- projected_cover_days_after_order
- projected_stockout_date_if_no_order
- stockout_risk
- reason

Each row should open a right-side panel or modal with detailed explanation.

### SKU explanation panel
Show:
- recent sales summary
- selected forecast model
- forecast demand over protection window
- current stock
- inbound before horizon
- stockout risk with no order
- why recommended quantity was chosen
- which constraint mattered
- counterfactual text like:
  - “With no order, projected stockout in 11 days.”
  - “Ordering 24 units protects an estimated $420 margin while using 14% of available budget.”

## Architecture
Use a monorepo.

Suggested structure:
- `apps/web` -> Next.js frontend
- `services/worker` -> Python worker + solver code
- `packages/shared` -> shared TS types / schemas if useful
- `infra/` -> Dockerfile, Kubernetes manifests, env examples
- `supabase/` -> SQL migrations, seeds, RLS policies

### Important architecture choice
For MVP:
- web app talks directly to Supabase for auth, storage, reads
- web app creates a `run` row and uploads files to Supabase Storage
- Python worker polls queued runs from Supabase Postgres
- worker reads files from Supabase Storage
- worker writes normalized data, outputs, and run status back to Postgres
- web app polls run status and renders results

Avoid a synchronous Python request path for user-triggered runs in V1.

## Database design
Create practical schema with SQL migrations.

Required core tables:

### organizations
- id uuid pk
- name
- created_at

### organization_members
- org_id
- user_id
- role
- created_at

### runs
- id uuid pk
- org_id
- created_by
- supplier_name
- status enum: draft, queued, processing, completed, failed
- cash_budget
- review_period_days
- target_service_level
- risk_mode
- created_at
- started_at
- finished_at
- error_message
- locked_at
- locked_by

### uploads
- id uuid pk
- run_id
- kind enum: sales, inventory, inbound, item_master
- storage_path
- original_filename
- column_mapping jsonb
- validation_summary jsonb
- row_count
- created_at

### normalized_sales
- run_id
- sku
- date
- units_sold

### normalized_inventory
- run_id
- sku
- on_hand

### normalized_inbound
- run_id
- sku
- qty
- eta_date

### normalized_items
- run_id
- sku
- supplier
- unit_cost
- case_pack
- moq
- lead_time_days
- selling_price
- gross_margin_per_unit
- max_stock_days
- shelf_life_days

### forecast_outputs
- run_id
- sku
- chosen_model
- protection_window_days
- demand_mean
- demand_std
- current_cover_days
- projected_stockout_date_if_no_order
- stockout_risk

### recommendations
- run_id
- sku
- recommended_qty
- spend
- projected_cover_days_after_order
- expected_margin_protected
- holding_penalty
- objective_value
- binding_reason
- explanation jsonb

### column_mapping_templates
- org_id
- kind
- mapping jsonb
- updated_at

Add indexes that make runs/results queries fast.

## Security
- enable RLS
- org members can only see their own org data
- worker uses service role or direct Postgres credentials
- never expose service role key to browser
- uploaded files should live in a private bucket

## File handling
- support CSV only in MVP
- detect delimiters and header rows robustly
- show validation errors clearly
- save successful column mappings as reusable templates
- reject files with missing required columns
- tolerate extra columns

## Forecasting approach
Keep it practical and explainable.

For each SKU:
1. aggregate sales by day
2. compute protection window = review_period_days + lead_time_days
3. select a simple forecast model using rolling backtest

Implement a simple model-selection system:
- seasonal naive
- moving average / exponential smoothing
- Croston or SBA for intermittent demand

Choose model per SKU based on a simple backtest metric like WAPE or MAE.

Estimate:
- expected demand over protection window
- demand uncertainty / std
- current cover days
- projected stockout date if no order

Do not use deep learning.
Do not overcomplicate.

## Optimization approach
Use OR-Tools.

Recommended MVP approach:
- for each SKU generate discrete candidate order quantities
- candidates should respect case pack and MOQ
- include 0
- upper-bound candidates using either max stock days or a reasonable cover cap

Score each candidate as:
- expected margin protected from avoiding stockouts
minus
- holding / overstock penalty

Then solve a **multiple-choice knapsack-like optimization**:
- choose at most one candidate quantity per SKU
- total spend <= cash budget
- quantities must respect case pack / MOQ
- optional max stock days constraint if present

This is preferable to hand-wavy heuristics.
Keep the objective explainable.

## Defaults and assumptions
Add sane defaults:
- default review period: 14 days
- default target service level: 95%
- default conservative/aggressive mode affects safety buffer and holding penalty
- if item has no margin, warn and use fallback score
- if supplier missing lead time, block run with clear error

## Exports
Provide:
- recommendations CSV
- simple PDF summary is optional in v1; if it slows delivery, leave as TODO

CSV export must include:
- sku
- recommended_qty
- unit_cost
- spend
- reason
- projected_stockout_date_if_no_order
- stockout_risk

## Engineering expectations
Build this as production-minded MVP code:
- typed frontend
- clear folder structure
- good naming
- docstrings in Python where helpful
- no dead abstractions
- minimal dependencies
- strong input validation
- structured logs
- graceful error states

## Testing
Implement at least:
- Python unit tests for forecast selection
- Python unit tests for optimizer constraints
- one integration test that runs a sample dataset through the full pipeline
- frontend smoke test for run creation flow if practical
- seed/sample dataset under `examples/`

## Local development
I want a clean local-dev story.

Provide:
- `.env.example` files
- README with exact setup steps
- commands for:
  - install deps
  - run web
  - run worker
  - apply Supabase migrations
  - seed sample data
- Dockerfile for worker
- simple K8s deployment manifest or Helm values example

## Acceptance criteria
The MVP is done when:
1. I can sign in
2. upload the 4 CSVs
3. map columns
4. select a supplier
5. enter a cash budget
6. click run
7. worker processes the run
8. results page shows a non-empty recommendation table
9. at least one SKU explanation is human-readable and credible
10. CSV export works
11. example dataset works end-to-end

## Implementation style
- do this in vertical slices
- do not over-architect
- choose the simplest thing that keeps the product honest
- do not replace the solver with rules disguised as AI
- optimize for working software over big plans

## What I want from you now
1. scaffold the monorepo
2. create Supabase schema + migrations
3. implement auth and org model
4. implement upload wizard
5. implement run creation
6. implement Python worker with CSV parsing, forecasting, optimization
7. implement results page
8. add README + local dev instructions
9. include sample CSV fixtures
10. leave concise TODOs for post-MVP items

Use the product name **Stow** throughout the repo and UI as the working name.
