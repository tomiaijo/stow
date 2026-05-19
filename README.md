# Stow

Stow is a cash-aware purchase order optimizer for ecommerce brands and small wholesalers.

The current repository now covers the full local MVP loop:

- pnpm monorepo with a Next.js App Router frontend
- shared TypeScript brand/config package
- Supabase schema, RLS, and seed data
- Python worker for CSV parsing, forecasting, optimization, and result persistence
- local queue helper plus end-to-end worker smoke flow against Supabase

The working name is centralized in [`config/branding.json`](./config/branding.json). Rename that file once and then adjust any remaining repo/package identifiers before production.

## Workspace

- `apps/web`: product UI for sign-in, runs, wizard, and results
- `packages/shared`: brand config and shared TS contracts
- `services/worker`: Python worker core and tests
- `supabase`: SQL migration and seed script
- `infra`: worker container and Kubernetes example
- `scripts`: local smoke-test helpers
- `examples`: sample CSV inputs for local end-to-end checks
- `docs/plans`: implementation plans written during delivery

## Local setup

Use Node 20 or newer for the JS workspace. If `pnpm` is installed through Corepack or nvm,
make sure the `node` on your `PATH` is also Node 20+ before running the commands below.

1. Install JS dependencies:

```bash
pnpm install
```

2. Install worker dependencies:

```bash
cd services/worker
uv sync --dev
cd ../..
```

3. Copy env templates as needed:

```bash
cp .env.example .env
cp apps/web/.env.example apps/web/.env.local
cp services/worker/.env.example services/worker/.env
```

4. Start the local Supabase stack when you want the live queue path:

```bash
pnpm supabase:start
pnpm supabase:status
```

Copy the `API_URL`, `ANON_KEY`, and `SERVICE_ROLE_KEY` values from `pnpm supabase:status` into
`apps/web/.env.local` as `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and
`SUPABASE_SERVICE_ROLE_KEY`. Copy the `API_URL` and `SERVICE_ROLE_KEY` values into
`services/worker/.env` as `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, or let the worker reuse
`apps/web/.env.local` when running through the root `pnpm worker:*` commands.

Also add `OPENAI_API_KEY` to `apps/web/.env.local`; LLM-backed upload inference is required for
column and workbook classification. The upload wizard accepts common tabular exports including
delimited text (`.csv`, `.tsv`, `.txt`, `.psv`), Excel variants (`.xlsx`, `.xls`, `.xlsm`,
`.xlsb`), OpenDocument sheets (`.ods`, `.fods`), and legacy table-ish formats like `.dif`, `.slk`,
`.prn`, and `.html`. A single multi-sheet workbook can also populate multiple upload slots when the
model can classify the workbook cleanly. If LLM inference is unavailable, the wizard shows the
analysis error and does not silently map files with deterministic guesses.

## Commands

Run the web app:

```bash
pnpm dev:web
```

Run shared tests:

```bash
pnpm test:shared
```

Run web tests:

```bash
pnpm test:web
```

Run worker tests:

```bash
pnpm test:worker
```

Queue a real run through the local Next/Supabase path:

```bash
pnpm queue:example
```

This helper expects the local web app to be running and `apps/web/.env.local` to contain
`SUPABASE_SERVICE_ROLE_KEY`. It sends that key to the local queue route as a service-role
authorization header so the smoke test can queue the seeded demo organization without a browser
session. Normal browser queueing still requires sign-in.

Run the worker poller once against local Supabase:

```bash
pnpm worker:poll-once
```

Run the sample pipeline against the example CSV set:

```bash
pnpm worker:sample
```

Start the local Supabase services:

```bash
pnpm supabase:start
```

Inspect the local Supabase URLs and keys:

```bash
pnpm supabase:status
```

Apply the Supabase migration against a database URL:

```bash
psql "$SUPABASE_DB_URL" -f supabase/migrations/202604090001_init.sql
```

Seed the demo rows:

```bash
psql "$SUPABASE_DB_URL" -f supabase/seed.sql
```

Reset the local Supabase database with migrations and seeds:

```bash
pnpm dlx supabase db reset
```

Smoke-test the full local MVP loop:

```bash
# Terminal 1
pnpm supabase:start
pnpm dlx supabase db reset
PORT=3100 pnpm --filter @stow/web dev

# Terminal 2
pnpm queue:example
pnpm worker:poll-once
```

## Current behavior

- `/sign-in` provides a magic-link-first auth shell backed by `@supabase/supabase-js`
- `/setup` creates an organization plus owner membership; Supabase mode resolves the active workspace from the authenticated membership, while local practice mode stores it in the browser
- `/runs` shows the runs dashboard shell using shared run statuses
- `/runs/new` renders the tabular upload flow, column mapping, supplier/settings form, and uses the active organization from the authenticated session when Supabase is configured
- `/runs/new` parses uploaded CSV, TSV, TXT, XLSX, XLS, and ODS files into canonical table previews,
  sends sheet/header samples to an authenticated OpenAI-backed analysis route, and auto-maps
  unfamiliar spreadsheet headers before the manual override step
- when Supabase env is configured, the wizard posts to `/api/runs/queue`; the server resolves the
  active organization and buyer from the authenticated session, uploads the source CSVs to the
  private `run-uploads` bucket, synthesizes an empty inbound CSV when no inbound file is provided,
  inserts the `runs` and `uploads` rows, and then marks the run `queued`
- `services/worker` polls queued runs from Supabase, downloads the private uploads, writes normalized/result tables, and marks runs completed or failed
- `/runs/[runId]` renders the persisted results table, SKU explanation panel, and CSV export route from Supabase-backed rows, and refreshes queued or processing runs while the worker is active
- `scripts/queue-example-run.mjs` queues a complete example run packet through the app for local smoke testing
- missing or unauthorized run IDs show an explicit not-found state instead of demo recommendations

## Verification

The current MVP is verified with:

```bash
pnpm --filter @stow/web test
pnpm --filter @stow/web typecheck
pnpm --filter @stow/web lint
pnpm --filter @stow/web build
cd services/worker && uv run pytest -q
pnpm queue:example
pnpm worker:poll-once
```

## Demo script

1. Start Supabase, reset the database, and run the web app on port 3100.
2. Open `http://localhost:3100/sign-in`, request the local email code, and finish sign-in through Mailpit.
3. Create a workspace on `/setup`.
4. Open `/runs/new`, upload the example CSV files or a workbook scenario, confirm mappings, set the supplier budget, and queue the run.
5. Run `pnpm worker:poll-once`, then open the completed run from `/runs`.
6. Inspect a different SKU in the results panel and download the CSV export.

For a command-line smoke test of the queue and worker without the browser steps, run
`pnpm queue:example` while the local web app is running, then `pnpm worker:poll-once`.

## Known limitations

- The live app uses the first organization membership as the active workspace; there is no workspace switcher yet.
- OpenAI-backed upload classification is required. Without `OPENAI_API_KEY`, uploaded files are not mapped and the wizard shows an analysis error.
- The queue helper is a local smoke-test path that requires the service-role key in local env; it is not a browser auth replacement.
- Some Supabase CLI commands require Docker and may need `pnpm dlx supabase db reset` after migrations change.

## Next polish

- Add a workspace switcher if users need more than the first organization membership
- Add a tiny health endpoint only if the Kubernetes environment requires liveness/readiness probes
