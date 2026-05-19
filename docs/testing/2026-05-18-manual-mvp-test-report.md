# Stow Manual MVP Test Report

**Date:** 2026-05-18

**Environment**

- Local web app served at `http://localhost:3100`
- Local Supabase stack served at `http://127.0.0.1:56321`
- Mailpit served at `http://127.0.0.1:56324`
- Browser-driven pass executed against local Chrome with Playwright
- Worker completion executed locally with `pnpm worker:poll-once`

**Manual test data**

- Auth email: `manual-1779101468465@example.com`
- Organization created for this pass: `Manual MVP 468465`
- Source files: `examples/sales.csv`, `examples/inventory.csv`, `examples/inbound.csv`, `examples/item_master.csv`
- Completed manual run: `09197252-2fc7-4ce5-8014-2cc9fb42c267`
- Export artifact: [`manual-export.csv`](./screenshots/2026-05-18-manual-mvp/artifacts/manual-export.csv)
- Run metadata: [`manual-pass-result.json`](./screenshots/2026-05-18-manual-mvp/artifacts/manual-pass-result.json)

## Summary

The full MVP happy path worked end to end:

1. Sign in with emailed code
2. Create an organization
3. Open an empty org-scoped runs desk
4. Upload the four required CSV exports
5. Confirm matched inputs and run settings
6. Queue a supplier run
7. Open queued run detail
8. Process the run with the worker
9. Review completed recommendations
10. Inspect an alternate SKU explanation
11. Export results as CSV
12. Reopen the completed run from history

**Result:** Pass.

## Pass A: Sign-In And Workspace Setup

### 1. Sign-in screen renders

![Sign-in screen](./screenshots/2026-05-18-manual-mvp/01-sign-in.png)

### 2. Email code request succeeds

Observed result: the page confirmed that the sign-in link and six-digit code were sent to `manual-1779101468465@example.com`.

![Email code requested](./screenshots/2026-05-18-manual-mvp/02-sign-in-code-requested.png)

### 3. Authenticated setup loads with the signed-in buyer

Observed result: entering the six-digit code returned the browser to `/setup` and showed the authenticated buyer email.

![Authenticated setup](./screenshots/2026-05-18-manual-mvp/03-setup-authenticated.png)

### 4. Creating an organization opens an empty runs desk

Observed result: creating `Manual MVP 468465` redirected to `/runs` and showed `No runs yet.` for the new workspace.

![Empty workspace](./screenshots/2026-05-18-manual-mvp/04-runs-empty-workspace.png)

## Pass B: Four CSV Run, Worker Completion, Export, And Revisit

### 5. The new-run wizard starts empty

![New run wizard before uploads](./screenshots/2026-05-18-manual-mvp/05-new-run-empty.png)

### 6. Four separate CSV files validate

Observed result: uploading `sales.csv`, `inventory.csv`, `inbound.csv`, and `item_master.csv` produced `4 files loaded` and `3 of 3 required inputs matched`. The run used `North Dock Supply`, `EUR 180`, `14` review days, `14` default lead-time days, `95%` service level, and aggressive risk mode.

![New run ready](./screenshots/2026-05-18-manual-mvp/06-new-run-ready.png)

### 7. Queueing from the UI succeeds

Observed result: clicking `Queue run` redirected to `/runs?createdRunId=09197252-2fc7-4ce5-8014-2cc9fb42c267` and showed the queued banner.

![Queued banner](./screenshots/2026-05-18-manual-mvp/07-runs-queued-banner.png)

### 8. The queued detail page renders before worker pickup

Observed result: the run detail page showed the waiting state and the four uploaded source files.

![Queued detail](./screenshots/2026-05-18-manual-mvp/08-run-detail-queued.png)

### 9. Worker pickup completes the run

Observed result: `pnpm worker:poll-once` returned `{"status": "completed", "run_id": "09197252-2fc7-4ce5-8014-2cc9fb42c267"}`.

### 10. Completed recommendations render

Observed result: the completed result included summary metrics, `Download CSV`, and recommendation rows for `ALP-ROPE-01`, `CIT-KIT-03`, and `BRC-CRATE-02`.

![Completed results](./screenshots/2026-05-18-manual-mvp/09-results-completed.png)

### 11. Inspecting another SKU updates the explanation panel

Observed result: selecting `CIT-KIT-03` changed the line detail panel to `Inspecting CIT-KIT-03`.

![Inspect CIT-KIT-03](./screenshots/2026-05-18-manual-mvp/10-results-inspect-cit-kit.png)

### 12. CSV export works

Observed result: the downloaded CSV contained the expected `sku,recommended_qty,unit_cost,spend,current_cover_days,projected_cover_days_after_order,projected_stockout_date_if_no_order,stockout_risk,reason` header and rows for the three expected SKUs.

### 13. Completed runs can be reopened from history

Observed result: `/runs` showed the completed `North Dock Supply` run, and opening it returned to the completed recommendation page.

![Completed run in history](./screenshots/2026-05-18-manual-mvp/11-runs-history-completed.png)

![Reopened completed run](./screenshots/2026-05-18-manual-mvp/12-run-reopened-from-history.png)

## Feature Checklist

- `PASS` Sign in with emailed code
- `PASS` Authenticated setup flow
- `PASS` Organization creation
- `PASS` Empty org-scoped runs desk
- `PASS` Upload four CSV files
- `PASS` Input matching and settings review
- `PASS` Queue run from the wizard
- `PASS` Queued run detail view
- `PASS` Worker completion
- `PASS` Completed recommendation table
- `PASS` SKU explanation switching
- `PASS` CSV export
- `PASS` Revisit completed run from history

## Notes

- The final pass emitted duplicate `GoTrueClient` browser warnings. They did not block the workflow, but remain a P1 cleanup item.
- A prior discarded attempt hit a transient local Supabase Auth OTP timeout while starting a DB transaction. Retrying against the same local stack succeeded, and the documented run above is the clean completed pass.
