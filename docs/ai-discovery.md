# Phase 23C — Multibagger Discovery synthetic lab

The preview/local development research workspace links to /research/discovery.
Production deliberately returns not found; there is no provider route, new API,
scheduler, database migration, model request, personalized recommendation, or new
environment switch. This is a deterministic evidence-screening foundation for a
future AI-assisted workflow, not a deployed predictive AI.

## Data contract and calculations

Six hand-authored fictional cases in lib/agent/discovery/fixtures.ts use arbitrary
consistent INR units and a fixed end-of-day snapshot (2026-12-31). The engine
accepts synthetic fixtures only, applies available-on dates before growth,
does not select ambiguous visible revisions, and rejects invalid dates.
Three-year CAGR requires four contiguous annual periods and positive values.
No unknown result becomes zero. Annual data older than 550 days is rejected.
Valuation requires a same-currency positive market cap and latest positive
annual net income, observation no older than 30 days, no earlier than filing
availability, and available by the cutoff. The multiple is annual, not TTM or
forward P/E. Reported debt less cash is a limited balance-sheet proxy; financial
institutions are excluded. Filing availability is end-of-day, not intraday.

The three presets are illustrative thresholds, not calibrated weights.
A company meets criteria only if all seven diagnostics meet their thresholds;
missing inputs produce incomplete, even when some criteria miss. Every
individual diagnostic and threshold is shown. There is no ranking or expected
return, probability of a multibagger, target price, or trading signal.

## Before any use of real companies

Obtain and document rights for data access, storage, derived metrics, UI display
and model processing. Require point-in-time filings with revision/vintage
identity, currency and units, corporate action integrity, reliable market cap,
and delisted entities for survivorship-bias control. Validate the methodology
out-of-sample, against baselines and including transaction costs, and obtain
appropriate regulatory review. Any later natural-language integration must
cite the exact inputs, not invent outcomes, and pass numeric and semantic
evaluation. Never market these thresholds as validated predictive accuracy.

## Tests

Discovery unit tests cover fixture outcomes, metric arithmetic, threshold
boundaries, missingness, negative profits, cutoff/revisions, stale or invalid
dates, missing periods, valuation integrity, financial exclusion, unsupported
sources, and production hard deny. Responsive browser CI exercises preset
selection and filtering at 320, 390, 768 and 1440 pixels. Existing shared quota,
telemetry, scheduler and external/unlicensed-data gates are unchanged.
