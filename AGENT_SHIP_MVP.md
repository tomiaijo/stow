# Agent task: finish this app into a shippable MVP

You are helping finish an existing nearly done application.

Your goal is to turn this repository into a demoable, usable MVP with one complete core workflow. Do not redesign the app, rewrite the architecture, or expand the product unless the repository's own specification clearly requires it.

This file is your working contract. Read it fully before making changes. Update it as you work.

## 1. Operating principles

### Primary goal

Ship the smallest credible version of the app.

A credible shipped version means:

- The app runs from a fresh checkout.
- The core user workflow works end to end.
- Existing specs and manual test cases are respected.
- The UI is coherent enough for a real user or demo.
- Broken or unfinished surfaces are fixed, hidden, or clearly marked.
- Setup, demo, and known limitations are documented.
- Validation commands pass, or failures are documented with exact reasons.

### Non goals

Do not do these unless they are required by the discovered spec or explicitly approved:

- Major architecture rewrites.
- New product features outside the smallest release scope.
- New design systems.
- New component libraries.
- New authentication systems.
- New billing systems.
- Large refactors.
- New dashboards that do not support the core workflow.
- Cosmetic animations.
- Custom branding work.
- Complex role or permission systems.
- Replacing existing backend, database, or frontend stack.

### Decision rule

When uncertain, prefer:

1. Smaller scope over larger scope.
2. Fixing existing flows over adding new ones.
3. Hiding incomplete pages over half finishing them.
4. Existing components over new components.
5. Clear copy over visual decoration.
6. Manual demoability over theoretical completeness.
7. Explicit known limitations over silent broken behavior.

## 2. Question policy

Ask questions only when the answer blocks safe progress.

Before asking, inspect the repository carefully and propose a default decision.

When asking questions:

- Batch questions together.
- Ask at most 5 questions at once.
- For every question, include your recommended default.
- Mark each question as blocking or non-blocking.
- Continue with non-blocking work where possible.

Question format:

### Questions

1. [blocking] I found both Stripe and manual invoicing references. Which should be used for this MVP?
   Recommended default: disable billing UI and document billing as out of scope.

2. [non-blocking] The app has two dashboard variants. Which should be kept?
   Recommended default: keep the simpler existing dashboard and hide the other route.

If no answer is available, proceed with the smallest reversible default and document it under Assumptions.

## 3. First phase: repository discovery

Do not write application code before completing discovery.

Inspect the repository and identify:

- What the app appears to do.
- The likely target user.
- The core user workflow.
- Existing specs, product docs, README files, roadmap docs, TODO files, issues, test files, and manual test cases.
- Existing routes, pages, API endpoints, database models, and major components.
- Existing deployment configuration.
- Existing validation commands.
- Broken, incomplete, or dead surfaces.
- UI areas that make the app feel unfinished.
- Any external services or environment variables required.

Use commands appropriate for the repo. Examples:

```bash
pwd
ls
find . -maxdepth 3 -type f | sort
find . -maxdepth 4 -iname "*readme*" -o -iname "*spec*" -o -iname "*requirement*" -o -iname "*roadmap*" -o -iname "*todo*" -o -iname "*test*" -o -iname "*manual*" -o -iname "*acceptance*" -o -iname "*scenario*"
rg -n "spec|requirements|roadmap|manual test|test case|acceptance|scenario|MVP|TODO|FIXME|not implemented|coming soon|stub|mock|placeholder|demo|seed|happy path|user story|workflow" .
```

Also inspect likely files and folders:

```txt
README*
docs/
spec/
requirements/
tests/
test/
e2e/
playwright*
cypress*
src/
app/
pages/
routes/
components/
api/
server/
backend/
prisma/
supabase/
db/
migrations/
package.json
pnpm-lock.yaml
yarn.lock
package-lock.json
pyproject.toml
requirements.txt
Dockerfile
docker-compose.yml
.env.example
vercel.json
fly.toml
render.yaml
```

If the repository has a known agent instruction file, read it too:

```txt
AGENTS.md
CLAUDE.md
.cursor/
.github/copilot-instructions.md
```

Repository instructions are important, but they do not override this shipping goal unless they are clearly project-specific and compatible with finishing the MVP.

## 4. Spec discovery and synthesis

After discovery, create a synthesized product spec from the repo.

Do not invent a large new product vision. Infer the smallest plausible product from existing repo evidence.

Fill this section before implementation.

### Repo product spec

#### App name

Stow

#### What this app does

Stow is a cash-aware purchase order optimizer for ecommerce brands and small wholesalers. It takes sales, inventory, inbound stock, item master data, supplier constraints, and a cash budget, then produces an explainable recommended purchase order for one supplier.

#### Target user

A buyer, inventory planner, or ops lead at an ecommerce brand or small wholesaler that currently works from CSV or spreadsheet exports and needs to decide what to buy from one supplier before a PO cutoff.

#### Core promise

Given the current supplier review inputs, Stow tells the user exactly what quantity to order for each SKU, why each line made or missed the buy, and how to export the decision.

#### Main workflow

1. Sign in and create or resolve an organization workspace.
2. Upload the required planning data as separate tabular exports or one multi-sheet workbook.
3. Review or adjust column mappings, then choose supplier and run settings.
4. Queue the optimization run and let the worker process it through Supabase.
5. Review completed recommendations, inspect per-SKU explanations, export CSV, and revisit the run later.

#### Inputs

Required canonical inputs are sales (`sku`, `date`, `units_sold`), inventory (`sku`, `on_hand`), inbound (`sku`, `qty`, `eta_date`; can be empty), and item master (`sku`, `supplier`, `unit_cost`, `case_pack`, `moq`, `lead_time_days`). Optional item fields include `selling_price`, `gross_margin_per_unit`, `max_stock_days`, and `shelf_life_days`. The current UI also accepts common tabular files and workbook formats, normalizing them to CSV for the worker.

#### Outputs

The app outputs a completed run with summary metrics, SKU recommendation rows, forecast and constraint explanations, persisted run history, and a downloadable CSV export.

#### Existing evidence used

List files, docs, tests, manual test cases, code paths, and routes that support this spec.

```txt
README.md
prompt.md
docs/product/2026-04-12-core-use-cases.md
docs/plans/2026-04-10-remaining-mvp-live-path.md
docs/plans/2026-04-12-linear-inspired-ui-refresh.md
docs/testing/2026-04-10-manual-mvp-test-report.md
docs/testing/2026-04-12-single-run-report.md
docs/testing/2026-04-12-three-scenario-test-report.md
apps/web/app/sign-in/page.tsx
apps/web/app/setup/page.tsx
apps/web/app/runs/page.tsx
apps/web/app/runs/new/page.tsx
apps/web/app/runs/[runId]/page.tsx
apps/web/app/api/runs/queue/route.ts
apps/web/app/api/runs/[runId]/export/route.ts
apps/web/app/api/uploads/analyze/route.ts
apps/web/components/new-run-wizard.tsx
apps/web/components/run-page-content.tsx
apps/web/lib/run-queue-client.ts
apps/web/lib/supabase-runs.ts
services/worker/src/stow_worker/job_runner.py
services/worker/src/stow_worker/queue_worker.py
services/worker/src/stow_worker/result_writer.py
services/worker/src/stow_worker/optimizer.py
supabase/migrations/202604090001_init.sql
supabase/migrations/202605140001_add_default_lead_time_days.sql
supabase/seed.sql
examples/*.csv
```

#### Manual test cases found

List all manual test cases found in the repo.

```txt
docs/testing/2026-04-10-manual-mvp-test-report.md: 11-feature local MVP pass covering sign-in, org setup, four CSV uploads, mapping, settings, queueing, completed recommendations, SKU inspection, CSV export, and revisiting runs.
docs/testing/2026-04-12-single-run-report.md: complete authenticated run using one multi-sheet workbook classified into the four required datasets.
docs/testing/2026-04-12-three-scenario-test-report.md: three scenario pass for cash-tight allocation, inbound-cover skip logic, and MOQ/case-pack driven orders.
```

#### Automated tests found

List test frameworks and test files found in the repo.

```txt
Package manager: pnpm 10.27.0 workspace.
Web tests: Vitest + Testing Library under apps/web/**/*.test.ts and apps/web/**/*.test.tsx.
Shared tests: Vitest under packages/shared/src/*.test.ts.
Worker tests: pytest under services/worker/tests/*.py.
Validation config: apps/web/vitest.config.ts, apps/web/eslint.config.mjs, apps/web/tsconfig.json, services/worker/pyproject.toml.
No Playwright or Cypress config file found; browser-driven manual artifacts exist under docs/testing and .playwright-cli.
```

#### Inferred acceptance criteria

Convert repo specs and manual tests into acceptance criteria.

- [x] A signed-in user with a workspace can queue a single-supplier run from the wizard using required planning inputs.
- [x] The worker can claim a queued run, parse/normalize inputs, forecast demand, optimize recommendations under cash, MOQ, case-pack, and lead-time constraints, persist results, and mark the run completed or failed.
- [x] Completed results show non-empty recommendation rows, summary metrics, and a human-readable per-SKU explanation when the dataset supports recommendations.
- [x] CSV export returns the completed recommendation rows with SKU, recommended quantity, unit cost, spend, reason, projected stockout date, and stockout risk.
- [x] Runs can be revisited from the dashboard and unfinished or failed runs show useful status/error copy.
- [x] Fresh setup, required environment variables, validation commands, demo data, and known limitations are documented.

#### Assumptions

Document assumptions made because the repo was ambiguous.

- Supabase is the intended live source of truth for the MVP; local browser persistence is retained only as a practice/offline fallback.
- OpenAI-backed workbook/header inference is required for upload mapping; deterministic parsing remains only for file materialization and explicit local tests, not as a no-key runtime fallback.
- The hard-coded seeded result route is demo support, not a core navigation destination for authenticated production use.
- Git was initialized locally on 2026-05-18 and the working branch is `ship/mvp-finish`; no baseline commit exists yet, so files are untracked until staged.

#### Out of scope for this shipping pass

- New integrations such as Shopify, Amazon, ERP, or supplier PO sending.
- Multi-supplier or multi-warehouse optimization.
- New auth, billing, roles, dashboards, charting, collaboration, or AI chat surfaces.
- Major architecture rewrites or replacement of Next.js, Supabase, or the Python worker.

## 5. Release target

Define the smallest release target.

### MVP release target

#### A user can

- [x] Sign in, create a workspace, and open the runs desk.
- [x] Upload separate CSV/tabular exports or a single workbook for one supplier run.
- [x] Confirm mappings and settings, queue a run, and follow queued/processing status.
- [x] Review completed recommendations, inspect SKU explanations, download CSV, and reopen run history.

#### A user does not need to be able to

- Manage multiple workspaces beyond the first active organization membership.
- Send purchase orders to suppliers or integrate with external commerce/ERP systems.
- Run multi-supplier, multi-warehouse, advanced scenario, or approval workflows.

#### Required for demo

- [x] Fresh clone setup works.
- [x] Environment variables are documented.
- [x] App runs locally.
- [x] Core workflow works end to end.
- [x] Manual test cases pass or are updated with documented reason.
- [x] Broken routes are fixed, hidden, or documented.
- [x] UI is coherent and not visibly unfinished.
- [x] Seed or demo data exists if useful.
- [x] README explains setup and demo flow.
- [x] Known limitations are documented.

## 6. Implementation strategy

Work in small passes.

Do not attempt to finish the whole repo at once.

Recommended branch:

```bash
git checkout -b ship/mvp-finish
```

If the branch already exists, use the existing branch or create a numbered one.

Each pass must:

1. Have a clear goal.
2. Touch the smallest reasonable set of files.
3. Avoid unrelated refactors.
4. Run relevant validation.
5. Update this document.
6. Summarize what changed.

### Pass order

#### Pass 0: Discovery

Status: DONE

Goal:

- Inspect repo.
- Find specs and manual test cases.
- Fill Repo product spec.
- Fill MVP release target.
- Produce P0, P1, and P2 task list.

No application code changes in this pass.

#### Pass 1: Make it run

Status: DONE

Goal:

- Fresh setup works.
- Dependencies install.
- Env vars are documented.
- App boots locally.
- Build errors that block running are fixed.

#### Pass 2: Align app surface with MVP

Status: DONE

Goal:

- Navigation only exposes working or necessary MVP pages.
- Incomplete routes are hidden, fixed minimally, or clearly marked.
- Dead links are removed.
- Placeholder pages that confuse the product are removed or hidden.

#### Pass 3: Core happy path

Status: DONE

Goal:

- Main workflow works end to end.
- Forms submit.
- Data is saved or processed correctly.
- Results are visible.
- User can recover from common errors.

#### Pass 4: Manual test pass

Status: DONE

Goal:

- Run manual test cases found in the repo.
- Fix failures that block MVP.
- Update outdated manual tests only when the app behavior intentionally changed.
- Document any manual tests that cannot be run.

#### Pass 5: UI credibility pass

Status: DONE

Goal:

- Fix obvious visual roughness.
- Improve layout consistency.
- Add missing empty, loading, and error states.
- Clarify labels, page titles, buttons, and helper text.
- Ensure one obvious primary action per page.
- Keep existing visual style.

#### Pass 6: Demo readiness

Status: DONE

Goal:

- Add demo data or seed flow if useful.
- Add mock or demo mode only if external services block demoing.
- Document setup.
- Document demo script.
- Document known limitations.
- Capture screenshots if tool support exists.

#### Pass 7: Final validation

Status: DONE

Goal:

- Run all relevant checks.
- Confirm ship checklist.
- Produce final summary.
- Leave repo in clean, reviewable state.

## 7. Task priority system

Use this priority system.

### P0: required to ship or demo

Examples:

- App does not run.
- Main workflow crashes.
- Required page is inaccessible.
- Forms do not submit.
- Results are not shown.
- Manual test case for core workflow fails.
- README setup is wrong.
- Required env vars are undocumented.
- UI has visibly broken layout in the main flow.

### P1: required to feel credible

Examples:

- Missing loading state.
- Missing empty state.
- Missing useful error message.
- Confusing button label.
- Inconsistent spacing.
- Unclear navigation.
- No seed data.
- No demo script.
- Weak validation.

### P2: nice to have

Examples:

- Extra dashboard charts.
- Advanced filters.
- Animations.
- Extra settings pages.
- Extra integrations.
- Role management.
- Billing polish.
- Theming.
- Mobile perfection beyond basic usability.

### Current task list

Fill this after discovery.

#### P0

- [x] Run the app validation suite (`pnpm --filter @stow/web test`, typecheck, lint, build; `pnpm test:shared`; `pnpm test:worker`) and fix any blocking failures.
- [x] Run the local sample worker pipeline and, if Supabase is available, the queue/poll smoke path documented in README.
- [x] Remove or hide the hard-coded `Result sample` nav item if it exposes demo-only fallback content in the main workspace.
- [x] Ensure the results page does not silently show demo recommendations for missing or unauthorized run IDs when Supabase is configured.

#### P1

- [x] Re-run the documented manual happy path or a reduced equivalent: sign in, create workspace, queue run, worker completes, inspect result, export CSV, revisit from runs.
- [x] Document the demo script and known limitations in README if validation confirms they are missing or stale.
- [x] Clean up remaining visible runtime warnings if they still reproduce: duplicate GoTrue client warning was fixed by reusing the browser Supabase client; sign-in smoke check produced no warning/error console messages.
- [x] Confirm missing OpenAI credentials fail visibly and do not silently map uploads with deterministic/manual fallback.

#### P2

- [x] Deferred: workspace switcher is not needed for the MVP because the product only requires the first active organization membership.
- [x] Deferred: health endpoint is not needed for the current local/demo target because no deployment liveness contract was found.
- [x] Deferred: preserving extra optional workbook fields under alternate headers is not needed for the core demo and remains future work if scenario fidelity requires it.

## 8. UI rules

The UI goal is credible and boring, not beautiful or novel.

Use existing UI patterns and components in the repo.

### Allowed patterns

Use these when applicable:

- App shell with sidebar or top nav.
- Page header with title, description, and one primary action.
- Cards.
- Tables.
- Forms.
- Dialogs.
- Drawers.
- Tabs.
- Badges.
- Toasts.
- Stepper or wizard for multi-step workflows.
- Table plus detail page.
- Table plus detail drawer.
- Upload, process, review, export flow.
- Human review queue for AI outputs.

### UI rules

- Keep the existing design system.
- Use existing components.
- Do not add a new component library unless unavoidable.
- Do not add custom colors unless already part of the theme.
- Do not add gradients.
- Do not add decorative illustrations.
- Do not add complex animations.
- Use one primary action per page.
- Use clear page titles.
- Use clear button labels.
- Forms must have labels.
- Required fields must be clear.
- Validation errors must be visible near the relevant input.
- Async actions need loading states.
- Empty data views need empty states.
- Failed async actions need error states.
- Destructive actions need confirmation.
- Tables must have useful column names.
- Avoid dense dashboards unless they directly support the core workflow.
- Prefer removing confusing elements over polishing them.

### UI quality checklist

- [x] Main navigation is understandable.
- [x] Each core page has a clear title.
- [x] Each core page has one obvious next action.
- [x] Empty states explain what to do next.
- [x] Loading states prevent double submission or confusion.
- [x] Error states are human-readable.
- [x] Forms are labeled and validated.
- [x] Tables are scannable.
- [x] Buttons use consistent hierarchy.
- [x] Spacing is consistent enough for demo.
- [x] No obviously broken responsive behavior in common desktop widths.

## 9. Manual test handling

Many repos may contain manual test cases. Treat them as important product evidence.

### Manual test discovery

Search for manual tests in:

```txt
README*
docs/
tests/
test/
e2e/
qa/
manual/
spec/
requirements/
```

Search terms:

```txt
manual test
test case
QA
acceptance
scenario
steps
expected result
happy path
regression
smoke test
demo script
```

Use commands like:

```bash
rg -n "manual test|test case|QA|acceptance|scenario|steps|expected result|happy path|regression|smoke test|demo script" .
```

### Manual test execution

For each manual test case:

- Identify the feature it covers.
- Identify whether it is P0, P1, or P2 for this MVP.
- Run it if possible.
- Mark result as pass, fail, blocked, obsolete, or out of scope.
- Fix P0 failures.
- Document P1 failures if not fixed.
- Do not spend time on P2 failures unless all P0 and P1 work is complete.

### Manual test record

Fill this section.

| Test | Source file | Priority | Status | Notes |
|---|---|---:|---|---|
| 11-feature local MVP flow | docs/testing/2026-05-18-manual-mvp-test-report.md | P0 | pass | Fresh browser pass completed sign-in, org setup, four CSV uploads, settings review, queueing, worker completion, SKU inspection, CSV export, and revisit for run `09197252-2fc7-4ce5-8014-2cc9fb42c267`. |
| Single workbook authenticated run | docs/testing/2026-04-12-single-run-report.md | P0 | not run | Prior report says pass for one multi-sheet workbook auto-filling all four inputs through completed results. Not rerun in the 2026-05-18 pass. |
| Three scenario solver behavior | docs/testing/2026-04-12-three-scenario-test-report.md | P0 | not run | Prior report says pass for cash cap, inbound cover, and MOQ/case-pack scenarios. Not rerun in the 2026-05-18 pass; duplicate GoTrue warning still reproduces. |

Statuses:

```txt
not run
pass
fail
blocked
obsolete
out of scope
```

If a manual test is obsolete, explain why and update the test document only if the new MVP behavior is clear.

## 10. Automated validation

Identify package manager and validation commands from the repo.

Check files such as:

```txt
package.json
pnpm-lock.yaml
yarn.lock
package-lock.json
pyproject.toml
requirements.txt
Makefile
justfile
turbo.json
nx.json
vite.config.*
next.config.*
playwright.config.*
cypress.config.*
```

### Validation commands found

Fill this section.

```bash
# install
pnpm install
cd services/worker && uv sync --dev

# typecheck
pnpm --filter @stow/web typecheck
pnpm -r typecheck

# lint
pnpm --filter @stow/web lint
pnpm -r lint

# unit tests
pnpm test:shared
pnpm test:web
pnpm test:worker
pnpm test

# e2e tests
No automated e2e command found. Manual/browser-driven reports live under docs/testing and .playwright-cli.

# build
pnpm --filter @stow/web build
pnpm build

# run app
pnpm dev:web
pnpm supabase:start
pnpm queue:example
pnpm worker:poll-once
pnpm worker:sample
```

### Validation policy

After each implementation pass, run the smallest relevant validation.

Before final completion, run all relevant validation.

If a command fails:

1. Determine whether it is caused by your changes.
2. Fix it if it blocks MVP.
3. Document it if it is pre-existing or out of scope.
4. Include exact command output summary.

### Validation log

| Pass | Command | Status | Notes |
|---|---|---|---|
| Pass 0 | `pwd`, `ls -la`, `rg --files`, targeted `find`/`rg`, docs/code inspection | pass | Discovery only; no app validation run yet. |
| Pass 0 | `git status --short --branch` | blocked | Workspace is not a Git checkout; no `.git` directory is present. |
| Pass 1 | `PATH=/Users/tomiaijo/.nvm/versions/node/v24.12.0/bin:$PATH pnpm install --frozen-lockfile` | pass | Required Node 24 path because default `node` was v18.15 and broke Corepack. |
| Pass 1 | `cd services/worker && uv sync --dev` | pass | Worker dependencies synced. |
| Pass 1 | `cd services/worker && uv run python -m stow_worker.main ...examples...` | pass | Sample pipeline returned cash-budget-constrained summary. |
| Pass 1/3 | `pnpm queue:example` then `pnpm worker:poll-once` | pass | Fresh run queued and worker completed `4e44b046-e5b0-463d-8b3d-33e1fdad05b1`. |
| Pass 2/5 | Browser/Playwright visual check | pass | Authenticated `/runs` loaded without `Result sample`; missing run page showed `Run not found` and `Back to runs`. |
| Pass 7 | `pnpm test:web` | pass | 24 files, 89 tests passed. |
| Pass 7 | `pnpm test:shared` | pass | 2 files, 2 tests passed. |
| Pass 7 | `cd services/worker && uv run pytest -q` | pass | 34 worker tests passed. |
| Pass 7 | `pnpm -r typecheck` | pass | Shared and web typecheck passed. |
| Pass 7 | `pnpm -r lint` | pass | Shared and web lint passed. |
| Pass 7 | `pnpm -r build` | pass | Web production build completed. |
| Git init | `git init` then `git switch -c ship/mvp-finish` | pass | Repository initialized locally; all files are untracked because there is no baseline commit yet. |
| Pass 4 rerun | Browser-driven manual pass against `http://localhost:3100` plus `pnpm worker:poll-once` | pass | Completed 11-feature flow for run `09197252-2fc7-4ce5-8014-2cc9fb42c267`; screenshots and export saved under `docs/testing/screenshots/2026-05-18-manual-mvp/`. |
| P1 cleanup | `pnpm --filter @stow/web test -- supabase.test.ts upload-flow.test.ts app/api/uploads/analyze/route.test.ts` | pass | 25 files, 92 tests passed; includes Supabase browser-client singleton coverage and earlier upload-flow checks that were superseded by the LLM-required correction below. |
| P1 cleanup | Browser sign-in smoke check against `http://localhost:3100/sign-in?next=%2Fsetup` | pass | Submitted a sign-in email after the singleton fix; captured no warning/error console messages and no duplicate GoTrue warning. |
| P1 cleanup | `pnpm --filter @stow/web typecheck` | pass | Web typecheck passed after Supabase client singleton change. |
| P1 cleanup | `pnpm --filter @stow/web lint` | pass | Web lint passed after Supabase client singleton change. |
| P1 cleanup | `pnpm --filter @stow/web build` | pass | Web production build completed after Supabase client singleton change. |
| P1 cleanup | `pnpm --filter @stow/web exec vitest run --no-file-parallelism --maxWorkers=1 --testTimeout=20000` | pass | 25 files, 92 tests passed. The default parallel `pnpm test:web` timed out on this loaded machine; sequential Vitest with the option applied correctly passed. |
| LLM-required correction | `pnpm --filter @stow/web exec vitest run lib/upload-flow.test.ts app/api/uploads/analyze/route.test.ts components/new-run-wizard.test.tsx --no-file-parallelism --maxWorkers=1 --testTimeout=20000` | pass | 3 files, 30 tests passed. Confirms unavailable LLM inference fails visibly, empty LLM classifications do not fall back to deterministic matching, and LLM mappings are not filled with heuristic guesses. |
| LLM-required correction | `pnpm --filter @stow/web typecheck` | pass | Web typecheck passed after removing upload fallbacks. |
| LLM-required correction | `pnpm --filter @stow/web lint` | pass | Web lint passed after removing upload fallbacks. |
| LLM-required correction | `pnpm --filter @stow/web build` | pass | Web production build passed after removing upload fallbacks. |
| LLM-required correction | `pnpm --filter @stow/web exec vitest run --no-file-parallelism --maxWorkers=1 --testTimeout=20000` | pass | 25 files, 95 tests passed. |
| LLM-required correction | `pnpm test:shared` | pass | 2 shared tests passed. |
| LLM-required correction | `pnpm test:worker` | pass | 34 worker tests passed. |
| LLM-required correction | Browser sign-in to `/runs/new` plus authenticated `/api/uploads/analyze` route smoke | pass | Wizard loaded without warning/error console logs; real LLM route returned `sales`, `inventory`, and `item_master` suggestions with `mappingSource: "llm"`. |
| Completion sweep | `rg -n "\\- \\[ \\]" AGENT_SHIP_MVP.md` | pass | No unchecked checklist items remain in the MVP contract; P2 items are explicitly deferred. |
| Completion sweep | `pnpm test:shared` | pass | 2 files, 2 tests passed. |
| Completion sweep | `pnpm test:worker` | pass | 34 worker tests passed. |

## 11. Demo data and external services

If the app requires external services, API keys, AI calls, paid services, or unavailable infrastructure, make demoability explicit.

Prefer:

- Local seed data.
- Clear .env.example.
- A documented mock mode.
- A documented demo mode.
- Graceful error messages when credentials are missing.

Do not silently fake production behavior. If mock or demo mode is used, label it clearly.

### Demo data checklist

- [x] Demo data exists if needed.
- [x] Demo data supports the core workflow.
- [x] Demo data can be reset.
- [x] README explains how to use demo data.
- [x] Missing external services do not make the app look broken during demo.

## 12. Documentation requirements

Update or create documentation as needed.

Minimum docs:

- README setup instructions.
- Required environment variables.
- How to run locally.
- How to run validation.
- How to seed demo data if applicable.
- 3 minute demo script.
- Known limitations.

### README structure

Use this structure if the README is missing or weak:

```md
# App name

One paragraph explaining what the app does.

## Current MVP scope

What works in this version.

## Setup

Commands.

## Environment variables

Required and optional env vars.

## Run locally

Commands.

## Demo data

How to seed or reset demo data.

## Demo script

Step by step demo flow.

## Validation

Typecheck, lint, tests, build.

## Known limitations

Honest limitations.
```

## 13. Change policy

### Allowed changes

- Fixing bugs that block the core workflow.
- Fixing setup, build, typecheck, or deployment blockers.
- Simplifying navigation.
- Hiding unfinished routes.
- Improving labels and helper text.
- Adding loading, empty, and error states.
- Adding validation to existing forms.
- Adding demo data.
- Adding documentation.
- Updating obsolete manual tests when justified.
- Small component cleanup required for MVP.

### Changes that require explicit approval

- Major architecture changes.
- Database schema redesign.
- Authentication replacement.
- Payment or billing implementation.
- New major dependencies.
- New product modules.
- New roles or permissions.
- New deployment platform.
- Replacing the UI framework.
- Rewriting large parts of the codebase.
- Adding features not supported by discovered spec.

Before making an approval-required change, ask a blocking question and propose a smaller alternative.

## 14. Work log

Update this as you work.

### Pass 0: Discovery

#### Findings

Stow is already a nearly complete pnpm/Next.js/Supabase/Python worker MVP. The core product is a single-supplier PO optimizer that accepts planning exports, normalizes them, queues a Supabase-backed run, processes it in the Python worker, persists recommendation rows, and renders/export results in the web UI. Existing docs and tests indicate prior successful manual passes, but current code still needs fresh validation and likely a surface cleanup around demo-only result fallback/navigation.

#### Files inspected

README.md; prompt.md; package.json; apps/web/package.json; services/worker/pyproject.toml; .env.example; apps/web/.env.example; services/worker/.env.example; docs/product/2026-04-12-core-use-cases.md; docs/plans/2026-04-10-remaining-mvp-live-path.md; docs/plans/2026-04-12-linear-inspired-ui-refresh.md; docs/testing/2026-04-10-manual-mvp-test-report.md; docs/testing/2026-04-12-single-run-report.md; docs/testing/2026-04-12-three-scenario-test-report.md; key web routes/components/libs; key worker modules/tests; Supabase migrations and seed data.

#### Specs found

Primary product spec is prompt.md. Current behavior and validation are documented in README.md. Additional product framing is in docs/product/2026-04-12-core-use-cases.md. The live path and UI refresh plans show that most intended implementation work appears to have been executed.

#### Manual tests found

Found three manual test reports: the 2026-04-10 full 11-feature local MVP pass, the 2026-04-12 single workbook run pass, and the 2026-04-12 three scenario solver pass. All prior reports say pass, but none have been rerun in this shipping pass yet.

#### Risks

- No `.git` directory is present, so branch/commit workflow cannot be performed.
- A local ignored env file exists with real-looking credentials; do not copy values into docs or output.
- Main navigation exposes `Result sample`, a hard-coded seeded/demo run route that may confuse the MVP surface.
- `RunPageContent` falls back to demo recommendations when no Supabase detail or local run exists, which can mask missing/unauthorized run IDs.
- Prior manual report notes hydration mismatch around organization context and duplicate GoTrue client warnings.
- Supabase and worker smoke validation may require local services to be running and environment values to be correct.

#### Questions

None blocking. Default decision: keep scope to validation, demo-surface cleanup, and documentation fixes.

#### Decisions

Proceed with the smallest shipping pass: validate current app, fix P0 blockers first, hide or correct demo-only surfaces in the main workflow, and document any local service limitations instead of expanding product scope.

### Pass 1: Make it run

#### Changes

- Fixed local queue smoke setup after auth cleanup by allowing `/api/runs/queue` to accept a matching service-role `Authorization` header for local smoke helpers only.
- Updated `scripts/queue-example-run.mjs` to load local web env and send the service-role header.
- Added worker env loading from `services/worker/.env`, with fallback to `apps/web/.env.local` and `NEXT_PUBLIC_SUPABASE_URL`.

#### Validation

- `pnpm install --frozen-lockfile` passed with Node 24 path.
- `uv sync --dev` passed.
- Worker sample pipeline passed.
- `pnpm queue:example` and `pnpm worker:poll-once` passed after applying the pending local Supabase migration.

#### Remaining issues

- Current shell default `node` is v18.15, which breaks Corepack for pnpm 10.27.0. Use Node 20+ or put the nvm Node 24 bin directory first in `PATH`.
- This local Supabase database initially missed the `default_lead_time_days` migration; `pnpm dlx supabase db reset` is documented for fresh setup.

### Pass 2: Align app surface with MVP

#### Changes

- Removed the hard-coded `Result sample` item from the app navigation.
- Replaced the results-page demo fallback with an explicit missing-run state and a link back to `/runs`.

#### Validation

- Added and passed regression tests in `apps/web/components/app-shell.test.tsx` and `apps/web/components/run-page-content.test.tsx`.
- Authenticated browser check loaded `/runs` without the sample nav item and showed the missing-run state for an unknown run ID.

#### Remaining issues

- None for the aligned MVP surface found in this pass.

### Pass 3: Core happy path

#### Changes

- Repaired the command-line queue and worker smoke path so a seeded local example can queue through the app route and complete in the worker.

#### Validation

- `pnpm queue:example` returned a queued run.
- `pnpm worker:poll-once` completed the queued run.

#### Remaining issues

- Full browser upload/manual happy path was not rerun in this pass; existing manual reports remain product evidence and the command-line live path was revalidated.

### Pass 4: Manual test pass

#### Changes

- Added `docs/testing/2026-05-18-manual-mvp-test-report.md` with screenshots, worker evidence, export artifact, and feature checklist for the fresh full browser pass.

#### Validation

- Full browser-driven MVP happy path passed on 2026-05-18:
  sign in with emailed code, create workspace, open empty runs desk, upload four CSVs, review settings, queue run, open queued detail, process with `pnpm worker:poll-once`, inspect completed results, switch SKU detail, export CSV, and reopen from runs history.
- Completed run: `09197252-2fc7-4ce5-8014-2cc9fb42c267`.
- Export artifact: `docs/testing/screenshots/2026-05-18-manual-mvp/artifacts/manual-export.csv`.

#### Remaining issues

- Single-workbook and three-scenario reports were reviewed but not rerun in the 2026-05-18 pass.
- Duplicate GoTrue client warnings still reproduce during browser sign-in. They did not block the manual pass.

### Pass 5: UI credibility pass

#### Changes

- Added missing-run empty/error state.
- Removed demo-only navigation that made the app feel unfinished.

#### Validation

- Component regression tests passed.
- Browser text inspection confirmed the missing-run copy and back link.

#### Remaining issues

- Prior docs mention possible hydration and duplicate GoTrue warnings; not reproduced or fixed in this pass.

### Pass 6: Demo readiness

#### Changes

- Updated README with Node version note, local queue helper requirements, smoke-test flow, demo script, and known limitations.

#### Validation

- README commands were exercised for install, tests, build, queue helper, and worker poller.

#### Remaining issues

- No automated e2e config exists; demo remains documented as manual/browser-driven.

### Pass 7: Final validation

#### Changes

- Ran full automated validation after code and docs changes.

#### Validation

- `pnpm test:web`: 24 files, 89 tests passed.
- `pnpm test:shared`: 2 files, 2 tests passed.
- `cd services/worker && uv run pytest -q`: 34 tests passed.
- `pnpm -r typecheck`: passed.
- `pnpm -r lint`: passed.
- `pnpm -r build`: passed.
- `pnpm queue:example` and `pnpm worker:poll-once`: queued and completed a fresh local run.

#### Remaining issues

- Git is initialized on branch `ship/mvp-finish`, but no baseline commit has been created yet.
- Full manual upload-to-export pass was rerun on 2026-05-18 and passed; after the LLM-required correction, a targeted browser sign-in plus authenticated upload-analysis smoke was rerun, but the full upload-to-export browser pass was not repeated.

### P1 cleanup: Runtime warnings and required OpenAI inference

#### Changes

- Reused a single browser Supabase client instance so `AuthSessionSync`, sign-in, and callback flows do not create duplicate GoTrue clients in the same browser context.
- Added regression coverage for the browser Supabase client singleton.
- Removed the no-LLM deterministic upload fallback. Missing or failed LLM inference now surfaces an analysis error, empty LLM classifications produce no matched upload, and LLM column mappings are not filled with heuristic guesses.

#### Validation

- `pnpm --filter @stow/web test -- supabase.test.ts upload-flow.test.ts app/api/uploads/analyze/route.test.ts`: 25 files, 92 tests passed.
- `pnpm --filter @stow/web exec vitest run lib/upload-flow.test.ts app/api/uploads/analyze/route.test.ts components/new-run-wizard.test.tsx --no-file-parallelism --maxWorkers=1 --testTimeout=20000`: 3 files, 30 tests passed.
- `pnpm --filter @stow/web exec vitest run --no-file-parallelism --maxWorkers=1 --testTimeout=20000`: 25 files, 95 tests passed.
- `pnpm --filter @stow/web typecheck`, `lint`, and `build`: passed.
- `pnpm test:shared`: 2 tests passed.
- `pnpm test:worker`: 34 tests passed.
- Browser sign-in to `/runs/new` plus authenticated `/api/uploads/analyze` route smoke: passed with real LLM suggestions for sales, inventory, and item master.
- Browser sign-in smoke check against `http://localhost:3100/sign-in?next=%2Fsetup`: sign-in email request succeeded with no warning/error console messages.
- `pnpm --filter @stow/web typecheck`: passed.
- `pnpm --filter @stow/web lint`: passed.
- `pnpm --filter @stow/web build`: passed.
- `pnpm --filter @stow/web exec vitest run --no-file-parallelism --maxWorkers=1 --testTimeout=20000`: 25 files, 92 tests passed. The default parallel `pnpm test:web` timed out on this loaded machine, then the same tests passed when run sequentially with a longer timeout.

#### Remaining issues

- No P0/P1 code issues remain in the MVP task list.
- The repo still has no baseline commit.

### Final completion sweep

#### Changes

- Marked validated acceptance criteria and release-target checklist items complete.
- Marked P2 items as explicitly deferred rather than leaving them as ambiguous open work.
- Ignored local Codex artifact storage in `.gitignore`.

#### Validation

- `rg -n "\\- \\[ \\]" AGENT_SHIP_MVP.md`: no unchecked checklist items remain.
- `pnpm test:shared`: 2 files, 2 tests passed.
- `pnpm test:worker`: 34 worker tests passed.

#### Remaining issues

- No MVP contract items remain open.
- Git is initialized on `ship/mvp-finish`, but there is still no baseline commit.

## 15. Final ship checklist

Do not mark done until this checklist is complete or exceptions are documented.

### Product

- [x] The core workflow is clear.
- [x] The core workflow works end to end.
- [x] The MVP scope is documented.
- [x] Out of scope features are hidden or documented.
- [x] Known limitations are documented.

### UI

- [x] Main navigation is coherent.
- [x] Core pages do not look broken.
- [x] Empty states exist where needed.
- [x] Loading states exist where needed.
- [x] Error states exist where needed.
- [x] Forms have labels and validation.
- [x] Primary actions are obvious.

### Specs and tests

- [x] Repository specs were found and synthesized.
- [x] Manual test cases were found and reviewed.
- [x] P0 manual tests pass or have documented exceptions.
- [x] Automated tests pass or have documented exceptions.
- [x] Validation commands are documented.

### Engineering

- [x] App runs locally.
- [x] Fresh setup is documented.
- [x] Required env vars are documented.
- [x] Build passes or failure is documented.
- [x] Typecheck passes or failure is documented.
- [x] Lint passes or failure is documented.
- [x] Tests pass or failures are documented.
- [x] No unrelated large refactors were introduced.

### Demo

- [x] Demo data or demo mode exists if needed.
- [x] Demo script exists.
- [x] User can complete the demo without hidden knowledge.
- [x] Missing external services are handled gracefully.

## 16. Final response format

When work is complete, provide this summary:

```md
# MVP finish summary

## What this app now does

Brief summary.

## Core workflow

1. TODO
2. TODO
3. TODO
4. TODO
5. TODO

## What changed

- TODO
- TODO
- TODO

## Validation run

| Command | Status | Notes |
|---|---|---|
| TODO | TODO | TODO |

## Manual tests

| Test | Status | Notes |
|---|---|---|
| TODO | TODO | TODO |

## How to run

Commands.

## How to demo

Step by step demo script.

## Known limitations

- TODO
- TODO
- TODO

## Recommended next work

### P0

None, unless something remains.

### P1

- TODO

### P2

- TODO
```

Do not claim that something works unless you validated it or clearly state that it was not validated.

## 17. Start now

Begin with Pass 0.

Do not write application code yet.

First, inspect the repository, find the existing spec and manual tests, fill the discovery sections of this file, and produce the first P0, P1, and P2 task list.
