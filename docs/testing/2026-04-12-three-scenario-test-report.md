# Stow Three Scenario Test Report

**Date:** 2026-04-12

**Environment**

- Local web app served at `http://localhost:3100`
- Local Supabase stack served at `http://127.0.0.1:56321`
- Browser-driven pass executed against local Chromium with Playwright CLI
- Worker completion executed locally with `SUPABASE_URL=http://127.0.0.1:56321 SUPABASE_SERVICE_ROLE_KEY=... pnpm worker:poll-once`
- Test workspace: `Three Scenario Lab 1226`
- Auth email: `three-scenarios-1775985792@example.com`

**Artifacts**

- Screenshots: [`./screenshots/2026-04-12-three-scenarios`](./screenshots/2026-04-12-three-scenarios)
- Source workbooks and canonical CSV companions: [`./screenshots/2026-04-12-three-scenarios/artifacts`](./screenshots/2026-04-12-three-scenarios/artifacts)
- Persisted scenario outputs: [`./screenshots/2026-04-12-three-scenarios/artifacts/scenario-results.json`](./screenshots/2026-04-12-three-scenarios/artifacts/scenario-results.json)

## Scenario 1: Cash-Tight Buy Review

- Workbook: [`scenario-1-cash-tight.xlsx`](./screenshots/2026-04-12-three-scenarios/artifacts/scenario-1-cash-tight/scenario-1-cash-tight.xlsx)
- Supplier: `North Dock Supply`
- Run ID: `f4a78cfa-254f-479f-80ce-4189543df71e`

Observed result:

- The workbook auto-filled all four required uploads from one file.
- The completed run used the full `EUR 180` budget and finished with run-level binding constraint `Cash budget`.
- The solver recommended `ND-100 = 60`, `ND-200 = 40`, `ND-300 = 0`.
- `ND-300` was skipped because the budget was better used on higher-return lines.

![Scenario 1 workbook mapped](./screenshots/2026-04-12-three-scenarios/01-scenario-1-workbook-auto-filled.png)

![Scenario 1 queued](./screenshots/2026-04-12-three-scenarios/02-scenario-1-queued.png)

![Scenario 1 results](./screenshots/2026-04-12-three-scenarios/03-scenario-1-results-cash-budget.png)

## Scenario 2: Inbound Already Covers Demand

- Workbook: [`scenario-2-inbound-cover.xlsx`](./screenshots/2026-04-12-three-scenarios/artifacts/scenario-2-inbound-cover/scenario-2-inbound-cover.xlsx)
- Supplier: `Harbor Side Outlet`
- Run ID: `f5e543c6-602d-491e-b64e-81e7dfc85c5b`

Observed result:

- The workbook auto-filled all four required uploads from one file.
- The completed run spent `EUR 72` and finished with run-level binding constraint `Protection window demand`.
- The solver recommended `BM-200 = 36`.
- `BM-100 = 0` and `BM-300 = 0` with binding reason `Current stock already covers the protection window.`
- The explanation panel for `BM-100` matched the scenario intent: inbound plus current stock already protected the window, so no buy was placed.

![Scenario 2 workbook mapped](./screenshots/2026-04-12-three-scenarios/04-scenario-2-workbook-auto-filled.png)

![Scenario 2 results](./screenshots/2026-04-12-three-scenarios/05-scenario-2-results-inbound-cover.png)

## Scenario 3: MOQ / Case-Pack Driven Order

- Workbook: [`scenario-3-moq-case-pack.xlsx`](./screenshots/2026-04-12-three-scenarios/artifacts/scenario-3-moq-case-pack/scenario-3-moq-case-pack.xlsx)
- Supplier: `Anchor Ridge Imports`
- Run ID: `b3ab3782-8f94-43ee-ae50-056d801c43d0`

Observed result:

- The workbook auto-filled all four required uploads from one file.
- The completed run spent `EUR 72` and finished with run-level binding constraint `MOQ and case pack`.
- The solver recommended `HP-100 = 48`.
- That line used the first feasible order quantity, and the explanation panel showed `MOQ and case pack set the first feasible order quantity.`
- `HP-200 = 0` because current stock already covered the window.

![Scenario 3 workbook mapped](./screenshots/2026-04-12-three-scenarios/06-scenario-3-workbook-auto-filled.png)

![Scenario 3 results](./screenshots/2026-04-12-three-scenarios/07-scenario-3-results-moq.png)

## How Solving Works Now

### 1. Ingestion and normalization

The browser parses the uploaded workbook or tabular file locally first. It then sends only a compact workbook preview to the upload analysis route, not the full file. The preview contains sheet names, row counts, and sample rows from each sheet.

The LLM uses that preview to:

- classify which sheet belongs to `sales`, `inventory`, `inbound`, and `item_master`
- choose the header row for each selected sheet
- map source headers to the required Stow fields

Once the mapping comes back, the browser materializes normalized CSV content from the selected sheet and header row, then queues that normalized packet to Supabase.

### 2. The current data contract

Each run is still a single-supplier optimization. The live queue expects these four datasets:

- `sales`: `sku`, `date`, `units_sold`
- `inventory`: `sku`, `on_hand`
- `inbound`: `sku`, `qty`, `eta_date`
- `item_master`: `sku`, `supplier`, `unit_cost`, `case_pack`, `moq`, `lead_time_days`

The worker can also use optional item fields like `gross_margin_per_unit`, `selling_price`, `max_stock_days`, and `shelf_life_days`, but in the current workbook path those optional fields only survive automatically when their normalized header names are already canonical in the queued CSV. If they arrive under alternate headers like `Gross Margin`, the run still works, but the worker falls back to its margin defaults.

### 3. Forecasting

For each SKU, the worker:

- densifies the sales history into a daily series
- backtests `seasonal_naive`, `moving_average`, and `croston`
- picks the lowest-error model
- forecasts demand over the protection window, which is `review_period_days + lead_time_days`
- computes stockout risk, current cover days, and projected stockout date without a new order

### 4. Optimization

The optimizer builds a set of candidate order quantities for each SKU:

- always `0`
- then positive quantities starting at the MOQ / case-pack floor
- then additional case-pack increments up to the shortage or stock-cap target

It scores each candidate as:

- expected margin protected
- minus holding penalty on excess stock

It then runs a CP-SAT optimization with:

- exactly one candidate chosen per SKU
- total spend capped by the cash budget
- objective equal to total protected margin minus holding penalties

That is why the three scenarios split cleanly:

- Scenario 1 hit the cash cap and left one SKU at `0`
- Scenario 2 skipped buys where inbound plus stock already protected the window
- Scenario 3 bought the first feasible quantity because MOQ / case-pack rules dominated the shortage size

### 5. Result shape

The completed result page is backed by persisted run rows plus per-SKU recommendation and forecast tables. Each line includes:

- recommended quantity
- spend
- projected cover after order
- expected margin protected
- binding reason
- explanation metadata such as budget used, current cover, stockout risk, and projected stockout date without ordering

## Notes

- One earlier discarded run failed because the uploaded workbook content used a supplier name that did not match the fixed supplier selector in the wizard. That run was not included in the documented pass.
- The three documented runs above are the clean completed runs for the final scenario pass.
- The `/runs/new` page still emits a client hydration mismatch when organization context is present in browser storage. Server render shows `No workspace selected yet.` and the client rehydrates to the active workspace string.
- The browser console still warns about multiple `GoTrueClient` instances sharing the same storage key. It did not block the scenario runs, but it remains a cleanup item.
