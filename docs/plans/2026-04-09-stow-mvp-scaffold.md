# Stow MVP Scaffold Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build the first production-minded vertical slice of the Stow MVP: monorepo scaffold, shared branding, Supabase schema, initial web flow, worker foundations, sample data, and local-dev docs.

**Architecture:** Use a pnpm monorepo with a Next.js App Router frontend in `apps/web`, a Python worker in `services/worker`, shared product config and schemas in `packages/shared`, SQL migrations in `supabase/`, and deployment/dev assets in `infra/` and root docs. The web app reads and writes directly to Supabase for auth, orgs, runs, uploads, and results metadata; the worker polls queued runs, normalizes CSV uploads, computes forecasts and recommendations, and writes results back to Postgres.

**Tech Stack:** Next.js App Router, TypeScript, Tailwind CSS, Supabase JS/Auth/Postgres/Storage, Python, pytest, OR-Tools, pnpm workspaces.

---

### Task 1: Workspace Scaffold

**Files:**
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `tsconfig.base.json`
- Create: `.gitignore`
- Create: `.editorconfig`
- Create: `README.md`

**Step 1: Write the failing test**

This task is configuration and scaffolding only. No production logic yet.

**Step 2: Run test to verify it fails**

Skip. No behavior under test yet.

**Step 3: Write minimal implementation**

Create the workspace root, package manager scripts, shared TypeScript config, editor defaults, ignore rules, and a README skeleton describing the repo layout.

**Step 4: Run test to verify it passes**

Run: `pnpm -r lint`
Expected: command is not yet wired until app/package scaffolds are added.

**Step 5: Commit**

```bash
git add package.json pnpm-workspace.yaml tsconfig.base.json .gitignore .editorconfig README.md
git commit -m "chore: scaffold monorepo workspace"
```

### Task 2: Shared Brand and Contracts

**Files:**
- Create: `packages/shared/package.json`
- Create: `packages/shared/tsconfig.json`
- Create: `packages/shared/src/index.ts`
- Create: `packages/shared/src/brand.ts`
- Create: `packages/shared/src/run.ts`
- Test: `packages/shared/src/brand.test.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { appBranding, buildPageTitle } from "./brand";

describe("brand config", () => {
  it("keeps the product name centralized", () => {
    expect(appBranding.productName).toBe("Stow");
    expect(buildPageTitle("Runs")).toBe("Runs | Stow");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `pnpm --filter @stow/shared test`
Expected: FAIL because `brand.ts` does not exist yet.

**Step 3: Write minimal implementation**

Add the shared package with the product-brand config, helper title builder, and foundational run/status/upload schemas/types.

**Step 4: Run test to verify it passes**

Run: `pnpm --filter @stow/shared test`
Expected: PASS

**Step 5: Commit**

```bash
git add packages/shared
git commit -m "feat: add shared branding and contracts"
```

### Task 3: Supabase Schema and Policies

**Files:**
- Create: `supabase/migrations/202604090001_init.sql`
- Create: `supabase/seed.sql`
- Create: `supabase/config.toml`
- Test: `supabase/migrations/202604090001_init.sql`

**Step 1: Write the failing test**

Create a schema review checklist in the migration comments covering tables, indexes, enums, and RLS expectations.

**Step 2: Run test to verify it fails**

Run: `rg "create table public.runs" supabase/migrations/202604090001_init.sql`
Expected: no match before the migration exists.

**Step 3: Write minimal implementation**

Create enums, core tables, indexes, helper functions, RLS policies, private storage notes, and a minimal seed script.

**Step 4: Run test to verify it passes**

Run: `rg "create table public.runs" supabase/migrations/202604090001_init.sql`
Expected: one match

**Step 5: Commit**

```bash
git add supabase
git commit -m "feat: add supabase schema and policies"
```

### Task 4: Worker Core Logic

**Files:**
- Create: `services/worker/pyproject.toml`
- Create: `services/worker/src/stow_worker/config.py`
- Create: `services/worker/src/stow_worker/csv_parser.py`
- Create: `services/worker/src/stow_worker/forecasting.py`
- Create: `services/worker/src/stow_worker/optimizer.py`
- Create: `services/worker/src/stow_worker/job_runner.py`
- Create: `services/worker/src/stow_worker/main.py`
- Create: `services/worker/tests/test_forecasting.py`
- Create: `services/worker/tests/test_optimizer.py`
- Create: `services/worker/tests/test_pipeline.py`

**Step 1: Write the failing test**

Write tests for:
- intermittent demand prefers Croston/SBA-like logic over naive averages when it reduces backtest error
- optimizer respects `cash_budget`, `case_pack`, `moq`, and `0` candidate
- sample dataset produces at least one non-zero recommendation

**Step 2: Run test to verify it fails**

Run: `python3 -m pytest services/worker/tests/test_forecasting.py services/worker/tests/test_optimizer.py services/worker/tests/test_pipeline.py -q`
Expected: FAIL because modules do not exist yet.

**Step 3: Write minimal implementation**

Add configuration, CSV normalization helpers, practical forecasting/model selection, candidate generation, OR-Tools-backed optimization, and an integration-oriented job runner.

**Step 4: Run test to verify it passes**

Run: `python3 -m pytest services/worker/tests/test_forecasting.py services/worker/tests/test_optimizer.py services/worker/tests/test_pipeline.py -q`
Expected: PASS

**Step 5: Commit**

```bash
git add services/worker examples
git commit -m "feat: add worker forecasting and optimization core"
```

### Task 5: Web App Foundation

**Files:**
- Create: `apps/web/package.json`
- Create: `apps/web/app/layout.tsx`
- Create: `apps/web/app/page.tsx`
- Create: `apps/web/app/sign-in/page.tsx`
- Create: `apps/web/app/runs/page.tsx`
- Create: `apps/web/app/runs/new/page.tsx`
- Create: `apps/web/app/runs/[runId]/page.tsx`
- Create: `apps/web/components/*`
- Create: `apps/web/lib/supabase/*`
- Create: `apps/web/middleware.ts`
- Test: `apps/web/components/*.test.tsx`

**Step 1: Write the failing test**

Write a smoke test for the new-run wizard shell that confirms the three-step flow renders the upload step and settings controls.

**Step 2: Run test to verify it fails**

Run: `pnpm --filter @stow/web test`
Expected: FAIL because the app and test harness do not exist yet.

**Step 3: Write minimal implementation**

Scaffold the Next.js app with Tailwind, shared brand usage, Supabase client helpers, sign-in page, runs dashboard shell, new-run wizard shell, results page shell, and fake/demo data plumbing that aligns with the shared contracts.

**Step 4: Run test to verify it passes**

Run: `pnpm --filter @stow/web test`
Expected: PASS

**Step 5: Commit**

```bash
git add apps/web
git commit -m "feat: add web app foundation and run flow shell"
```

### Task 6: Dev Experience and Infra

**Files:**
- Create: `infra/worker/Dockerfile`
- Create: `infra/k8s/worker-deployment.yaml`
- Create: `.env.example`
- Create: `apps/web/.env.example`
- Create: `services/worker/.env.example`
- Create: `examples/*.csv`

**Step 1: Write the failing test**

Write the pipeline integration test against the sample CSV fixtures before the fixtures and docs are finalized.

**Step 2: Run test to verify it fails**

Run: `python3 -m pytest services/worker/tests/test_pipeline.py -q`
Expected: FAIL if fixtures or parser wiring are incomplete.

**Step 3: Write minimal implementation**

Add sample CSV fixtures, environment templates, worker containerization, a simple Kubernetes deployment manifest, and exact local-dev commands in the README.

**Step 4: Run test to verify it passes**

Run: `python3 -m pytest services/worker/tests/test_pipeline.py -q`
Expected: PASS

**Step 5: Commit**

```bash
git add infra .env.example apps/web/.env.example services/worker/.env.example README.md examples
git commit -m "docs: add local setup and deployment assets"
```

### Task 7: End-to-End Verification

**Files:**
- Modify: `README.md`
- Modify: `apps/web/*`
- Modify: `services/worker/*`

**Step 1: Write the failing test**

Add any missing smoke or contract tests revealed by manual verification.

**Step 2: Run test to verify it fails**

Run the targeted failing test first.

**Step 3: Write minimal implementation**

Patch only the behavior needed to satisfy the failing test and clean up obvious rough edges.

**Step 4: Run test to verify it passes**

Run:
- `pnpm --filter @stow/shared test`
- `pnpm --filter @stow/web test`
- `python3 -m pytest services/worker/tests -q`

Expected: PASS

**Step 5: Commit**

```bash
git add .
git commit -m "chore: verify scaffolded MVP slice"
```
