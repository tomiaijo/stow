# Tabular Upload Support Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Accept spreadsheet and tabular files in the upload wizard while preserving the existing four business upload slots and CSV-based worker pipeline.

**Architecture:** Parse user files at the web edge into a normalized tabular preview, send sheet/header candidates plus sample rows to the upload-analysis route, let the LLM choose the best table and column mapping, and then materialize a canonical CSV string for the current queue/worker path. Keep deterministic fallback for CSV-like files and preserve manual overrides in the UI.

**Tech Stack:** Next.js App Router, TypeScript, `xlsx`, Vitest, OpenAI API

---

### Task 1: Define failing tests for generalized tabular uploads

**Files:**
- Modify: `/Users/tomiaijo/stow/apps/web/lib/upload-flow.test.ts`
- Modify: `/Users/tomiaijo/stow/apps/web/app/api/uploads/analyze/route.test.ts`
- Modify: `/Users/tomiaijo/stow/apps/web/components/new-run-wizard.test.tsx`

Write failing tests for:
- workbook uploads with non-header intro rows
- workbook uploads where the right data is not on the first sheet
- wizard uploads of `.xlsx` files that still enable queueing

### Task 2: Add tabular parsing and normalization

**Files:**
- Create: `/Users/tomiaijo/stow/apps/web/lib/tabular-file.ts`
- Modify: `/Users/tomiaijo/stow/apps/web/package.json`

Add client-side parsing for:
- csv/tsv/txt/psv style text tables
- xlsx/xls/ods workbooks via `xlsx`

Expose parsed workbook metadata, candidate sheets, row samples, and a helper that can turn a chosen sheet/header row into canonical CSV.

### Task 3: Upgrade the LLM analysis contract

**Files:**
- Modify: `/Users/tomiaijo/stow/apps/web/lib/openai-upload-mapper.ts`
- Modify: `/Users/tomiaijo/stow/apps/web/lib/upload-flow.ts`
- Modify: `/Users/tomiaijo/stow/apps/web/app/api/uploads/analyze/route.ts`

Change the analysis request/response so the model can choose:
- which sheet/table to use
- which row is the header row
- which headers map to required business fields

Keep deterministic fallback when the model is unavailable.

### Task 4: Integrate the wizard and queue path

**Files:**
- Modify: `/Users/tomiaijo/stow/apps/web/components/new-run-wizard.tsx`
- Modify: `/Users/tomiaijo/stow/apps/web/lib/run-persistence.ts`
- Modify: `/Users/tomiaijo/stow/apps/web/lib/supabase-run-queue.ts`

Update the wizard so any supported tabular file is parsed, analyzed, and normalized before queueing. Preserve the original filename for the user, but continue storing canonical CSV content for the worker.

### Task 5: Verify and smoke test

**Files:**
- Modify: `/Users/tomiaijo/stow/README.md`
- Modify: `/Users/tomiaijo/stow/apps/web/.env.example`
- Modify: `/Users/tomiaijo/stow/.env.example`

Verify with:
- `pnpm --filter @stow/web test`
- `pnpm --filter @stow/web typecheck`
- `pnpm --filter @stow/web lint`
- `pnpm --filter @stow/web build`

Then run one browser smoke using an `.xlsx` workbook with a preamble row and weird headers.
