# Phase 17 — Performance and request efficiency

Baseline: production commit `1b29a3f`. Measured one ordinary HTTPS GET of each route (2027-01-01 IST, client environment, no load test).

| Route | Time to first byte | Total time | HTML response bytes |
| --- | ---: | ---: | ---: |
| Home | 3.747 s | 3.821 s | 33,521 |
| Research | 3.468 s | 3.539 s | 27,776 |
| TCS stock | 4.300 s | 5.080 s | 97,698 |

These are single-request observations, not Core Web Vitals, network-independent
benchmarks or p95 measurements. Re-measure on the same deployed release after
approval; do not infer percentage improvement from local fixtures.

## Changes

- Stock detail: the quote and company profile are the primary data path.
  Independent year history, financials, fundamentals, dividends and news
  requests still start in parallel, but the chart and trading/research
  controls no longer await them. Suspense streams separate sections; the
  route has a loading shell. When quote and profile are both unavailable,
  history still determines whether the listing can be shown.
- Chart: after receiving intraday candles, load previous close and live quote
  concurrently. Preserve same-session validation, currency and provider rules.
- Search: coalesce identical simultaneous queries per server instance with
  the existing bounded cache. Keep filters/limits in keys and retry partial
  answers. When busy, provide ranked local matches explicitly marked partial.
- Public quotes: coalesce only in-flight default-provider lookups on the
  server (including the AI price/valuation paths) and client quote requests.
  No additional completed-price cache, no extended freshness window.
- AI panel: dynamically import the shared transcript UI on first open; retain
  conversation state and close/reopen behavior. No model or prompt changes.

## Validation

Deferred-promise tests verify removed dependencies without arbitrary timing
thresholds. Search and quote tests cover coalescing, isolation and retry
behavior. Existing chart and AI tests check accuracy and security. Quota
configuration and dependency versions are unchanged. Actual performance
improvement must be measured on the deployed build; the database, external
provider and model latencies remain independent constraints.
