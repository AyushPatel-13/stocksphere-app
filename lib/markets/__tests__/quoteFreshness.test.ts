import test from "node:test";
import assert from "node:assert/strict";
import { quoteFreshness } from "../quoteFreshness";
const at = Date.parse;
test("during Indian trading hours old quotes are marked potentially stale, recent quotes are not guaranteed live", () => {
  const now = at("2026-10-23T05:00:00Z");
  assert.equal(quoteFreshness("2026-10-23T04:40:00Z", "IN", now), "recent");
  assert.equal(quoteFreshness("2026-10-23T04:39:59Z", "IN", now), "may_be_stale");
});
test("closed weekends and known holidays do not treat ordinary last-session age as an outage", () => {
  assert.equal(quoteFreshness("2026-10-23T10:00:00Z", "IN", at("2026-10-24T06:00:00Z")), "market_closed");
  const calendar = { india: [{ date: "2026-11-10", description: "Holiday", closed: true }] };
  assert.equal(quoteFreshness("2026-11-09T10:00:00Z", "IN", at("2026-11-10T06:00:00Z"), calendar), "market_closed");
  assert.equal(quoteFreshness("2026-10-01T00:00:00Z", "IN", at("2026-10-24T06:00:00Z")), "may_be_stale");
});
test("US trading hours follow daylight saving and invalid timestamps are unknown", () => {
  const now = at("2026-12-04T15:00:00Z");
  assert.equal(quoteFreshness("2026-12-04T14:30:00Z", "US", now), "may_be_stale");
  assert.equal(quoteFreshness("2026-12-04T14:50:00Z", "US", now), "recent");
  for (const time of [undefined, "bad", "2026-12-04", "2026-12-05T00:00:00Z"]) assert.equal(quoteFreshness(time, "US", now), "unknown");
});
