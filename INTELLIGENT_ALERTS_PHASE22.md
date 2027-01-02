# Phase 22 — intelligent alert builder and quote integrity

This increment extends the existing alerts system; it is not a new scheduler or
an AI trading signal generator. No migrations, quota settings, telemetry settings,
external AI requests or automated trading are included.

## Changes

- Choose an editable session gain/loss, reference move, or 52-week high/low
  template. Smart conditions remain gated by existing migration detection.
  Selecting a template never creates an alert. Preview the validated rule and
  repeat behavior before explicitly saving.
- The selected instrument displays the latest observed chart candle with its
  source and timestamp (not a guarantee of live price). Reference moves use
  that value; no extra provider request is introduced.
- Reject identical active rules in the loaded client list. This is UX-level
  protection, not an atomic database uniqueness guarantee across devices.
- Conditions are filtered by supported asset kind; F&O bans are NSE-only.
  A non-catalogue Indian listing requires an explicit .NS suffix; ambiguous
  legacy bare symbols will not trigger against NSE's ban list.
- Reject non-finite, non-positive or future quotes; the freshness limit also
  applies to markets for which no reliable local schedule is known.
- 52-week bounds use valid, distinct prior daily sessions within the previous
  364 days. At least 200 distinct days are required; missing history is
  unknown, not a breakout.
- Existing once/every-session dedupe and in-app notification delivery remain
  unchanged. The checked-in Vercel scheduler still runs daily, at 22:15 UTC.
  A threshold can be crossed and reversed between runs; no intraday guarantee.

## Verification

Use the existing test discovery roots. New tests cover template migration gates,
preview validation, duplicate rules, symbol restrictions, quote timestamps,
and range integrity. No real-user data or production jobs were used for testing.

## Next staging step (not enabled in this PR)

Exercise authenticated alert creation and delivery with a test account, then
validate the separately documented scheduled-job proposal under provider quota
and failure budgets. Enable only after explicit approval. Email and push remain
out of scope.
