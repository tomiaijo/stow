# Linear-Inspired UI Refresh Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Rework the authenticated Stow app to use a denser, more coherent Linear-inspired workspace layout instead of separate marketing-style cards.

**Architecture:** Keep the current routes and data flow, but change the shared shell and page composition so the app reads as one workspace. Use a quiet neutral panel system, compact headers, and table-first content surfaces. Redesign the runs desk, new-run wizard, and results pages around shared shell rules rather than per-page hero cards.

**Tech Stack:** Next.js App Router, React, Tailwind CSS, Vitest, Testing Library

---

### Task 1: Lock the shared shell structure

**Files:**
- Modify: `/Users/tomiaijo/stow/apps/web/components/app-shell.tsx`
- Modify: `/Users/tomiaijo/stow/apps/web/components/app-shell.test.tsx`
- Modify: `/Users/tomiaijo/stow/apps/web/app/globals.css`

**Steps:**
1. Write a failing test for the new shell structure.
2. Verify it fails.
3. Introduce shared shell containers and panel tokens.
4. Verify the shell test passes.

### Task 2: Redesign the runs page around one work surface

**Files:**
- Modify: `/Users/tomiaijo/stow/apps/web/app/runs/page.tsx`
- Modify: `/Users/tomiaijo/stow/apps/web/components/runs-desk.tsx`
- Modify: `/Users/tomiaijo/stow/apps/web/components/runs-desk.test.tsx`
- Modify: `/Users/tomiaijo/stow/apps/web/components/constraint-strip.tsx`

**Steps:**
1. Write a failing structural test for the denser desk container.
2. Verify it fails.
3. Replace the detached metric cards with a compact page header plus inline metrics.
4. Tighten the desk banner, table shell, row density, and header hierarchy.
5. Verify the desk tests pass.

### Task 3: Reshape the new-run experience into a split workspace

**Files:**
- Modify: `/Users/tomiaijo/stow/apps/web/app/runs/new/page.tsx`
- Modify: `/Users/tomiaijo/stow/apps/web/components/new-run-wizard.tsx`
- Modify: `/Users/tomiaijo/stow/apps/web/components/new-run-wizard.test.tsx`

**Steps:**
1. Add a failing test for the new upload list / settings split structure if needed.
2. Verify it fails.
3. Replace the upload-card grid with a denser stacked upload list.
4. Keep the settings panel on the right as the persistent control column.
5. Verify wizard tests pass.

### Task 4: Redesign results around one dense analysis surface

**Files:**
- Modify: `/Users/tomiaijo/stow/apps/web/app/runs/[runId]/page.tsx`
- Modify: `/Users/tomiaijo/stow/apps/web/components/run-page-content.tsx`
- Modify: `/Users/tomiaijo/stow/apps/web/components/run-page-content.test.tsx`

**Steps:**
1. Add a failing test for the compact results summary structure if needed.
2. Verify it fails.
3. Replace detached metric cards with a compact summary rail.
4. Tighten the recommendation table and detail sidebar styling.
5. Verify results tests pass.

### Task 5: Verify the full app surfaces

**Files:**
- No code changes required unless verification reveals regressions.

**Steps:**
1. Run web tests.
2. Run lint.
3. Run production build.
4. Run typecheck after build.
5. Capture quick browser screenshots for `/runs`, `/runs/new`, and one results page if needed.
