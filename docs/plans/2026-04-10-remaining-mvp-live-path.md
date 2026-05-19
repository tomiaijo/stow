# Stow Remaining MVP Live Path Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Finish the remaining MVP-critical live path so a queued run can be created in Supabase, processed by the Python worker, revisited in the web app with persisted results, and exported as CSV.

**Architecture:** Keep Supabase Postgres as the single source of truth. The web app continues to create `runs` and `uploads` rows plus private storage objects, while the worker claims queued runs with row locking, downloads CSV inputs from Supabase Storage, runs the existing forecasting/optimization pipeline, and persists normalized tables plus final outputs. The web app then reads completed results from Postgres and exposes a CSV export route backed by persisted recommendation rows. Auth and organization setup remain the last cleanup slice after the execution loop is in place.

**Tech Stack:** Next.js App Router, TypeScript, Tailwind CSS, Supabase JS/PostgREST/Storage, Python 3.12, pytest, OR-Tools, uv.

---

### Task 1: Worker Queue Integration

**Files:**
- Modify: `services/worker/pyproject.toml`
- Create: `services/worker/src/stow_worker/supabase_client.py`
- Create: `services/worker/src/stow_worker/queue_worker.py`
- Modify: `services/worker/src/stow_worker/main.py`
- Test: `services/worker/tests/test_queue_worker.py`

**Step 1: Write the failing test**

Write tests that prove:
- the worker claims exactly one queued run and marks it `processing`
- the worker downloads the four uploaded CSV files from Supabase Storage
- a worker loop iteration marks the run `completed` or `failed`

**Step 2: Run test to verify it fails**

Run: `cd services/worker && uv run pytest tests/test_queue_worker.py -q`
Expected: FAIL because queue worker modules do not exist.

**Step 3: Write minimal implementation**

Add a small Supabase/PostgREST client wrapper for:
- claiming one queued run with optimistic locking
- downloading upload objects from `run-uploads`
- updating `runs` state

Add a queue worker service that:
- fetches one queued run
- resolves local temp CSV files for the four inputs
- invokes the existing pipeline
- delegates persistence to a result writer

Update the worker entrypoint to support:
- `python -m stow_worker.main sample ...` for the existing local fixture mode
- `python -m stow_worker.main poll --once`
- `python -m stow_worker.main poll --interval-seconds 10`

**Step 4: Run test to verify it passes**

Run: `cd services/worker && uv run pytest tests/test_queue_worker.py -q`
Expected: PASS

### Task 2: Persist Forecasts, Recommendations, and Status

**Files:**
- Create: `services/worker/src/stow_worker/result_writer.py`
- Modify: `services/worker/src/stow_worker/job_runner.py`
- Modify: `services/worker/src/stow_worker/queue_worker.py`
- Test: `services/worker/tests/test_result_writer.py`

**Step 1: Write the failing test**

Write tests that prove a completed run persists:
- `forecast_outputs`
- `recommendations`
- `normalized_sales`
- `normalized_inventory`
- `normalized_inbound`
- `normalized_items`

Also prove failed runs store `error_message`.

**Step 2: Run test to verify it fails**

Run: `cd services/worker && uv run pytest tests/test_result_writer.py -q`
Expected: FAIL because persistence code does not exist.

**Step 3: Write minimal implementation**

Write a result persistence layer that transforms the in-memory pipeline result into the Supabase schema and updates the `runs` row atomically enough for MVP:
- clear old rows for the run from normalized/output tables before insert
- insert normalized rows
- insert forecasts
- insert recommendations
- mark run `completed` with `finished_at`
- on failure mark run `failed` with `error_message`

**Step 4: Run test to verify it passes**

Run: `cd services/worker && uv run pytest tests/test_result_writer.py -q`
Expected: PASS

### Task 3: Completed Results and CSV Export in Web

**Files:**
- Modify: `apps/web/lib/supabase-runs.ts`
- Create: `apps/web/app/api/runs/[runId]/export/route.ts`
- Modify: `apps/web/components/run-page-content.tsx`
- Test: `apps/web/lib/supabase-runs.test.ts`
- Test: `apps/web/components/run-page-content.test.tsx`

**Step 1: Write the failing test**

Write tests that prove:
- completed run reads include the required result table columns from persisted rows
- the detail view renders explanation content from persisted forecast/recommendation data
- export route returns CSV with SKU, qty, unit cost, spend, and reason

**Step 2: Run test to verify it fails**

Run: `pnpm --filter @stow/web test`
Expected: FAIL because completed results still depend on demo-only fields and no export route exists.

**Step 3: Write minimal implementation**

Extend the Supabase result reader to join persisted recommendations, forecasts, and normalized items into the required UI model. Add an export route that streams CSV for one completed run. Update the results page to show a real explanation panel for persisted runs and expose an export action.

**Step 4: Run test to verify it passes**

Run: `pnpm --filter @stow/web test`
Expected: PASS

### Task 4: Replace Sample Worker Deployment Command

**Files:**
- Modify: `infra/worker/Dockerfile`
- Modify: `infra/k8s/worker-deployment.yaml`
- Modify: `services/worker/.env.example`
- Modify: `README.md`

**Step 1: Write the failing test**

Add a README/dev checklist entry that requires a poller command and the minimal worker env vars.

**Step 2: Run test to verify it fails**

Run: `rg "poll --once|poll --interval-seconds|SUPABASE_SERVICE_ROLE_KEY" infra services/worker/.env.example README.md`
Expected: missing or incomplete before changes.

**Step 3: Write minimal implementation**

Replace the sample command in Docker/K8s with the Postgres-backed poller command, add the required env vars for Supabase URL and service-role key, and document a local smoke test that queues a run and processes it with the worker.

**Step 4: Run test to verify it passes**

Run: `rg "poll --once|poll --interval-seconds|SUPABASE_SERVICE_ROLE_KEY" infra services/worker/.env.example README.md`
Expected: matches found in the expected files.

### Task 5: Auth and Organization Setup Cleanup

**Files:**
- Modify: `apps/web/app/sign-in/page.tsx`
- Create: `apps/web/app/setup/page.tsx`
- Create: `apps/web/components/organization-setup-form.tsx`
- Create: `apps/web/app/api/organizations/route.ts`
- Modify: `apps/web/lib/run-persistence.ts`
- Test: `apps/web/components/organization-setup-form.test.tsx`

**Step 1: Write the failing test**

Write tests that prove a signed-in user can create an organization record and that new queued runs prefer the created organization over the hardcoded fallback.

**Step 2: Run test to verify it fails**

Run: `pnpm --filter @stow/web test`
Expected: FAIL because organization setup does not exist.

**Step 3: Write minimal implementation**

Add a simple setup page that creates an organization plus owner membership through a server route and persists the chosen org context for the current browser session. Update run creation to use that org context when available.

**Step 4: Run test to verify it passes**

Run: `pnpm --filter @stow/web test`
Expected: PASS
