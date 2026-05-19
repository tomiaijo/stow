# Stow Single Run Documentation

**Date:** 2026-04-12

**Environment**

- Local web app served at `http://127.0.0.1:3100`
- Local Supabase stack served at `http://127.0.0.1:56321`
- Mailpit served at `http://127.0.0.1:56324`
- Browser-driven pass executed against local Chromium with Playwright CLI
- Worker completion executed locally with `pnpm worker:poll-once`

**Run data**

- Auth email: `single-run-1775978930@example.com`
- Organization created for this pass: `Single Run Doc 103027`
- Source workbook: [`single-run-workbook.xlsx`](./screenshots/2026-04-12-single-run/artifacts/single-run-workbook.xlsx)
- Documented run: `7b2d715b-8200-4c8c-a07c-4150627379eb`

## Summary

This pass documents one complete run from sign-in through completed results.

The notable part of this run is the upload path: one multi-sheet Excel workbook was uploaded once and Stow classified it into all four required datasets, validated the mappings, queued the run, and rendered the completed recommendation output after worker pickup.

## Pass A: Sign-In And Organization Setup

### 1. Sign-in screen renders

![Sign-in screen](./screenshots/2026-04-12-single-run/01-sign-in.png)

### 2. Magic-link / code request succeeds

Observed result: the sign-in page confirmed the email was sent and the code-entry path became available.

![Magic link sent](./screenshots/2026-04-12-single-run/02-magic-link-sent.png)

### 3. Authenticated setup loads correctly

Observed result: after entering the email code, the browser returned to `/setup` in an authenticated session.

![Authenticated setup](./screenshots/2026-04-12-single-run/03-setup-authenticated.png)

## Pass B: Workbook Upload, Queue, And Results

### 4. One workbook auto-fills all four upload slots

Observed result: uploading a single `.xlsx` workbook caused the wizard to classify and validate `sales`, `inventory`, `inbound`, and `item master` automatically. The page showed `4 of 4 files validated`.

![Workbook auto-filled](./screenshots/2026-04-12-single-run/04-workbook-auto-filled.png)

### 5. Queueing succeeds and the runs desk shows the new run

Observed result: after clicking `Queue run`, the app redirected back to the runs desk and showed the created-run banner for `7b2d715b-8200-4c8c-a07c-4150627379eb`.

![Queued banner](./screenshots/2026-04-12-single-run/05-runs-queued-banner.png)

### 6. The queued detail page shows the normalized upload packet

Observed result: the run detail page showed `Queued for worker pickup` and the upload manifest listed all four normalized CSV outputs sourced from the single workbook.

![Queued run detail](./screenshots/2026-04-12-single-run/06-run-detail-queued.png)

### 7. The completed results view renders after worker pickup

Observed result: after the worker claimed the run, the results page rendered the completed summary cards, recommendation table, explanation panel, and CSV export link.

![Completed results](./screenshots/2026-04-12-single-run/07-results-default.png)

### 8. Inspecting a different SKU updates the explanation panel

Observed result: selecting `BRC-CRATE-02` changed the right-side explanation panel to that SKU and kept the run-level cash constraint visible.

![Alternate SKU explanation](./screenshots/2026-04-12-single-run/08-results-alt-sku.png)

## Feature Checklist

- `PASS` Sign in with emailed code
- `PASS` Authenticated setup flow
- `PASS` Organization creation
- `PASS` Single multi-sheet Excel workbook upload
- `PASS` Automatic workbook classification into all four upload slots
- `PASS` Queue run from the wizard
- `PASS` Queued run detail view
- `PASS` Worker completion
- `PASS` Completed recommendation table
- `PASS` SKU explanation switching

## Notes

- Every upload row in the queued manifest was derived from the same source workbook, which is the behavior this pass was intended to document.
- The completed run remained budget-constrained by cash, which matched both the results summary and the explanation panel.
