# Phase 23B — bounded numeric evidence audit

## Scope
The existing single-company research and bull/bear debate workflows now audit
explicitly labelled numeric claims before returning model prose. No new provider
or model calls, external data, credentials, database writes, telemetry, or jobs.
The deterministic records fallback is already part of the research workflow.

- Match the metric key (not any coincidental number) against the cited evidence.
  Recognize plain labels and one-metric table rows, signed amounts, grouped E-ID
  references, Indian/Western comma grouping, percentages, currencies and multiples.
- Exact values or rounding within half of the last explicitly displayed decimal
  place; never allow rounded-to-zero, sign flips or silent unit conversion.
- Claims with unknown/missing citations, missing numeric fields, competing
  candidate records, conflicting currencies, different fiscal periods, ranges or
  mismatched amounts cause the generated note to be withheld. Return retrieved
  records and a warning instead. Warning-bearing answers are not answer-cached.
- Annual/quarterly statement data is checked within the indicated period; a
  fiscal date can disambiguate periods. Preview-only quality fields are checked
  only when actually present. No use of unretrieved fields.
- Quote evidence across structured workflows distinguishes observation time
  from retrieval time. Require a valid zoned timestamp, reject future values,
  and flag quotes older than 72 hours. 72 hours is a disclosure threshold, not
  an exchange-calendar SLA; holidays/closures can explain old prices. A present
  timestamp does not establish real-time delivery.

## Limitations and follow-up
This is intentionally a bounded, deterministic text audit, not a model fact
checker or semantic entailment guarantee. It does not certify every number,
unlabelled prose, forecasts, news claims, complex table layouts, implicit
comparisons, multi-asset entity binding, or data provider correctness. Legacy
market-cap correction and comparison checks remain separate. The numeric guard
is confined to research and debate, not the general agent tool loop, comparison
or private portfolio workflows. Missing quote timestamp caveats also do not
validate portfolio valuation clocks, which follow their own path.

False positives may route a useful answer to the retrieved-records fallback;
we prefer visible uncertainty over quietly displaying a mismatched figure.
Evaluate on a held-out authorized financial dataset and real signed-in model
responses before making accuracy claims. Add structured claim contracts and
multi-company entity/period binding in a subsequent phase. No provider accuracy
or licensing claims follow from passing synthetic tests.

## Production gates
No changes to existing shared quota, real-user performance telemetry, new
intraday scheduler or staging delivery flags. Phase 23A data-quality diagnostics
remain hard-disabled in production and off by default in preview. Existing
provider display/processing rights still require separate review.
