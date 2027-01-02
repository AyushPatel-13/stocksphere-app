# Phase 23 AI — financial quality research foundation

StockSphere Intelligence should explain measured facts rather than predict winners.
The first slice adds deterministic annual financial diagnostics to research and
bull/bear debate workflows, with a server-rendered appendix independent of LLM
wording and a model-free outage digest. No new provider calls, AI calls,
database writes, dependencies, scheduler, or changes to existing access controls.

## Methodology

- Revenue and net-income CAGR = (latest / oldest)^(1 / fiscal-year intervals) - 1.
  Require 3–4 consecutive annual periods, each 330–400 days apart, with strictly
  positive values for that metric throughout. Missing or non-positive values
  result in unavailable (not zero).
- Operating and free cash flow margins = respective reported annual value /
  positive revenue, as percentages. Cash conversion = reported operating cash flow /
  positive net income. Negative cash flows remain negative.
- Reported debt minus cash equivalents = debt – cash, only when both reported and
  nonnegative, in unscaled reported currency. This is not a comprehensive net
  debt or leverage measure. No universal thresholds, scores, targets, stock picks,
  or advice. Financial institutions require separate methodology.
- Invalid, duplicate or future annual dates and unknown/mixed currency are
  rejected. Annual data over 550 days old is labeled historical/stale.
- Comparison workflows do not rank these diagnostics across companies/sectors.
  This is not a backtest; provider values can be restated and do not establish
  point-in-time information availability. No claims of predictive power.

## Deployment gate

The feature is off by default and hard-disabled in Production; the existing
statement tool only includes computed diagnostics when
`VERCEL_ENV=preview` and `AI_FINANCIAL_QUALITY_PREVIEW=true`. Do not set that
flag until authorized financial statement display, derivation and LLM processing
rights are confirmed for the data and the isolated preview project.
Tests use synthetic data. Do not treat passing tests as data licensing or
investment research regulatory approval. Existing data usage requires separate
review; this phase does not resolve the existing market-data compliance issue.
Shared quota, telemetry and intraday scheduler settings unchanged.

## Next steps

Validate with a licensed source and authorized test account. Create a
point-in-time financial dataset with filing dates, revisions, source links and
sector-specific diagnostics; build a held-out research evaluation suite with
numeric accuracy and citation-entailment checks before offering growth discovery.
