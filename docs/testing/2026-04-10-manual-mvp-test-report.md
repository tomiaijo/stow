# Stow Manual MVP Test Report

**Date:** 2026-04-10

**Environment**

- Local Supabase reset with `pnpm dlx supabase db reset`
- Web app served locally with `PORT=3100 pnpm --filter @stow/web start`
- Worker completed queued work with `pnpm worker:poll-once`
- Browser-driven manual pass executed against local Chromium

**Manual test data**

- Auth email: `manual-auth-1775800210004@example.com`
- Magic-link request email: `manual-1775799863643@example.com`
- Organization created for the run flow: `Harbor Manual QA 863643`
- Completed manual run: `b9fe2dfc-7f8f-423d-9c37-63cd2f4d1631`
- Export artifact: [`manual-export.csv`](./screenshots/2026-04-10-mvp-manual/artifacts/manual-export.csv)

## Summary

All 11 MVP user-facing features were exercised manually:

1. Sign in
2. Create an organization
3. Upload 4 CSV files
4. Map CSV columns if needed
5. Choose one supplier
6. Set cash budget + review period + service level
7. Run optimization
8. See recommended PO by SKU
9. Inspect explanation for each SKU
10. Export results as CSV
11. Revisit past runs

**Result:** The local MVP loop worked end to end.

**Notable observation:** The magic-link callback works and populates the signed-in email on `/setup`, but `/setup`, `/runs`, and `/runs/new` are also reachable without completing auth. In that unauthenticated path, setup falls back to the demo planner identity `ops@northridge.example`. If those routes are intended to be protected, that remains a gap.

## Pass A: Sign-In Request And Callback

### 1. Sign-in screen renders and accepts an email

![Sign-in screen](./screenshots/2026-04-10-mvp-manual/01-sign-in.png)

### 2. Sending a magic link succeeds

Observed result: the page confirmed `Magic link sent to manual-1775799863643@example.com`.

![Magic link sent](./screenshots/2026-04-10-mvp-manual/02-sign-in-magic-link-sent.png)

### 3. The auth email lands in local Mailpit

Observed result: Mailpit inbox showed the `Your Magic Link` email for the requested address.

![Mailpit inbox](./screenshots/2026-04-10-mvp-manual/03-mailpit-inbox.png)

### 4. The magic-link callback redirects back to `/setup`

Observed result: following the Supabase verify URL returned the browser to `/setup#`, and the planner identity reflected the authenticated email `manual-auth-1775800210004@example.com`.

![Authenticated setup session](./screenshots/2026-04-10-mvp-manual/04-setup-authenticated-session.png)

## Pass B: Organization, Queue, Results, Export, Revisit

### 5. Organization creation works and opens an empty org-scoped runs desk

Observed result: creating `Harbor Manual QA 863643` led to an empty runs desk for that organization before any runs were created.

![Setup form before create](./screenshots/2026-04-10-mvp-manual/04-setup-form.png)

![Runs desk after organization creation](./screenshots/2026-04-10-mvp-manual/05-runs-dashboard-empty-org.png)

### 6. Uploading the four CSVs works and manual column mapping is available when needed

Observed result: the custom sales file with headers `product_id`, `sale_day`, and `daily_units` was rejected until the required fields were mapped manually.

![Wizard requiring manual mapping](./screenshots/2026-04-10-mvp-manual/06-new-run-needs-mapping.png)

### 7. Supplier and settings can be reviewed, adjusted, and validated before queueing

Observed result: all four uploads validated, the supplier stayed on `North Dock Supply`, the run used `EUR 180`, `14` review days, `95%` service level, and the risk toggle was exercised before queueing.

![Wizard ready to queue](./screenshots/2026-04-10-mvp-manual/07-new-run-ready-to-queue.png)

### 8. Queueing a run from the UI works and the runs desk surfaces the new queued run

Observed result: after clicking `Queue run`, the app redirected to `/runs?createdRunId=...` and showed the queued banner for the new run.

![Queued run banner](./screenshots/2026-04-10-mvp-manual/08-runs-dashboard-queued-banner.png)

### 9. The queued run detail page renders correctly before worker pickup completes

Observed result: the run detail page showed `Queued for worker pickup` with the captured packet.

![Queued run detail](./screenshots/2026-04-10-mvp-manual/09-run-detail-queued.png)

### 10. After worker processing, the completed results view renders the recommendation table

Observed result: after `pnpm worker:poll-once`, the same run rendered completed summary cards, the recommendation table, and the default explanation panel.

![Completed results view](./screenshots/2026-04-10-mvp-manual/10-results-default.png)

### 11. Clicking a different SKU updates the explanation panel

Observed result: clicking `Inspect CIT-KIT-03` changed the right-side explanation panel to that SKU and surfaced the selected forecast model `seasonal_naive`.

![Alternate SKU explanation](./screenshots/2026-04-10-mvp-manual/11-results-inspect-cit-kit.png)

### 12. Exporting CSV works

Observed result: the `Download CSV` action produced a CSV file containing the expected rows for `ALP-ROPE-01`, `CIT-KIT-03`, and `BRC-CRATE-02`.

![Exported CSV](./screenshots/2026-04-10-mvp-manual/12-exported-csv.png)

### 13. Past runs can be revisited from the runs dashboard

Observed result: with the organization context restored in local storage, the runs desk showed the completed run and reopened it successfully from the row link.

![Completed run in history](./screenshots/2026-04-10-mvp-manual/13-runs-history-completed.png)

## Feature Checklist

- `PASS` Sign in request flow
- `PASS` Magic-link callback back into the app
- `PASS` Create organization
- `PASS` Upload four CSV files
- `PASS` Manual column mapping
- `PASS` Supplier selection
- `PASS` Cash budget / review period / service level settings
- `PASS` Queue optimization run
- `PASS` Completed recommendation table
- `PASS` SKU explanation panel
- `PASS` CSV export
- `PASS` Revisit past runs

## Additional Notes

- The manual run remained budget-constrained by cash, which matched the results-page summary and the exported CSV.
- The export screenshot is derived from the actual downloaded file saved under `docs/testing/screenshots/2026-04-10-mvp-manual/artifacts/manual-export.csv`.
- The run history screenshot was recaptured with the organization context restored in browser local storage so it reflected the actual org-scoped desk rather than the global local-Supabase seed state.
