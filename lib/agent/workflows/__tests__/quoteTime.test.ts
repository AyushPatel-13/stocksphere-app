import { test } from "node:test";
import assert from "node:assert/strict";
import { assessQuoteTime } from "../quoteTime";
const now = Date.parse("2026-12-31T12:00:00Z");
test("valid explicitly zoned quote is retained without a live guarantee", () => {
  assert.deepEqual(assessQuoteTime("2026-12-31T15:30:00+05:30", now), {
    asOf: "2026-12-31T15:30:00+05:30", status: "timestamp_present",
  });
});
test("missing, invalid, date-only, impossible day and naive timestamps are not trade timestamps", () => {
  for (const input of [undefined, null, "garbage", "2026-12-31", "2026-12-31T10:00:00", "2026-02-30T09:00:00Z", "2026-12-30T24:00:00Z"]) {
    assert.deepEqual(assessQuoteTime(input, now), { asOf: null, status: "missing_or_invalid" });
  }
});
test("future timestamps rejected, old timestamps explicitly disclosed", () => {
  assert.deepEqual(assessQuoteTime("2026-12-31T12:00:01Z", now), { asOf: null, status: "future" });
  assert.deepEqual(assessQuoteTime("2026-12-28T11:59:59Z", now), { asOf: "2026-12-28T11:59:59Z", status: "older_than_72_hours" });
  assert.equal(assessQuoteTime("2026-12-28T12:00:00Z", now).status, "timestamp_present");
});
