# LLM Upload Mapping Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace rigid client-only CSV header matching with a server-side LLM mapping pass that can infer required columns from unfamiliar spreadsheet headers and sample rows.

**Architecture:** The browser keeps lightweight CSV parsing for delimiter/header extraction, then calls a protected Next.js API route with the upload kind, headers, and sample rows. The API route uses the OpenAI API to return a strict JSON mapping and merges it into the existing upload analysis model, while preserving deterministic fallback if the model is unavailable or inconclusive.

**Tech Stack:** Next.js App Router, TypeScript, OpenAI API, Vitest

---

### Task 1: Lock the desired behavior in tests

**Files:**
- Create: `/Users/tomiaijo/stow/apps/web/app/api/uploads/analyze/route.test.ts`
- Modify: `/Users/tomiaijo/stow/apps/web/components/new-run-wizard.test.tsx`

**Steps:**
1. Write a failing API test for an authenticated request with strange headers that should map successfully via the LLM response.
2. Run the targeted API test and confirm it fails because the route does not exist yet.
3. Write a failing wizard test that uploads a file with strange headers and expects the upload to become ready after the analysis API response.
4. Run the targeted wizard test and confirm it fails against the current synchronous analyzer.

### Task 2: Build the server-side mapping route

**Files:**
- Create: `/Users/tomiaijo/stow/apps/web/app/api/uploads/analyze/route.ts`
- Create: `/Users/tomiaijo/stow/apps/web/lib/openai-upload-mapper.ts`
- Modify: `/Users/tomiaijo/stow/apps/web/lib/upload-flow.ts`

**Steps:**
1. Extract deterministic CSV parsing helpers and sample-row shaping into reusable upload-flow helpers.
2. Implement an OpenAI-backed mapper that sends headers plus sample rows with a strict JSON schema.
3. Require a verified auth session for the route and return a structured `UploadAnalysis`.
4. Add deterministic fallback when OpenAI is unavailable or returns an incomplete mapping.
5. Re-run the API tests and make them pass.

### Task 3: Switch the wizard to async upload analysis

**Files:**
- Modify: `/Users/tomiaijo/stow/apps/web/components/new-run-wizard.tsx`

**Steps:**
1. Replace the direct synchronous analyzer call with an authenticated fetch to `/api/uploads/analyze`.
2. Surface mapping source and any AI notes in the upload cards without removing manual overrides.
3. Keep queue readiness based on `isReady`, regardless of whether the mapping came from the model or manual input.
4. Re-run the wizard tests and make them pass.

### Task 4: Wire local env and verify the live flow

**Files:**
- Modify: `/Users/tomiaijo/stow/apps/web/.env.local`
- Modify: `/Users/tomiaijo/stow/apps/web/.env.example`
- Modify: `/Users/tomiaijo/stow/.env.example`

**Steps:**
1. Ensure the local web app has `OPENAI_API_KEY` and a default model configured for local development.
2. Add example env entries without checking secrets into tracked files.
3. Run `pnpm --filter @stow/web test`, `typecheck`, `lint`, and `build`.
4. Run one live manual pass with an intentionally weird header set and confirm the upload auto-maps without manual intervention.
