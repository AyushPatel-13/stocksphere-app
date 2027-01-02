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

## Phase 23D — Evidence research desk

The same synthetic preview route now includes an evidence-led bull case, bear case,
missing-data notices, source-level cutoffs, deterministic cross-metric findings
and side-by-side comparisons. The four research lenses change ordering only;
evidence coverage is not a confidence score. Cross-metric rules require known
inputs and describe threshold outcomes, not unproven causal explanations or
future performance. Comparisons suppress relative indicators across mismatched
periods or missing inputs and do not rank companies.

The optional model integration is **disabled by default** via
`AI_DISCOVERY_MODEL_PREVIEW` (preview only, hard-denied on production).
The POST endpoint rejects disabled requests before auth, validates a narrow
fixture ID/preset/lens schema and bounded body, then reuses existing authenticated
AI rate limits. Only repository-owned fictional evidence is sent to the existing
provider chain, without tools, free text, user identifiers or account data.
The model may return only a full permutation of the report's evidence IDs.
Extra fields, missing/duplicate/foreign IDs, invalid JSON, tool calls and
provider errors trigger deterministic fallback. The UI renders original
verified evidence, never model prose or numeric claims. This is evidence
prioritization, not independently validated financial prediction.
No flags are changed by this PR. No real model/provider request is required
to run the synthetic or mocked tests.

Before enabling the optional model flag, validate authenticated staging
requests, actual provider output and budget/latency; retain production denial
until explicit review. Before real-data use, complete the rights and
point-in-time validation checklist above.
