import { test } from "node:test";
import assert from "node:assert/strict";
import { evidenceSummary, publicAlertQuestion } from "../explanation";
const event = { price: 101.25, value: -3.25, currency: "INR", source: "Upstox", quoteTime: "2026-10-26T08:35:00Z", firedAt: "2026-10-26T08:36:00Z" };
test("evidence shows observed market facts and the correct unit without inferring a threshold", () => {
  const detail = evidenceSummary("day_down", event);
  assert.equal(detail.observed, "101.25 INR");
  assert.equal(detail.matched, "-3.25%");
  assert.equal(detail.source, "Upstox");
  assert.equal(detail.quoteTime, "2026-10-26T08:35:00.000Z");
  assert.equal(evidenceSummary("above", event).matched, null);
  assert.equal(evidenceSummary("above", { ...event, price: Infinity, quoteTime: "nonsense" }).observed, null);
  assert.equal(evidenceSummary("above", { ...event, price: null, quoteTime: null }).quoteTime, null);
});
test("optional AI question includes public symbol/date only, not alert or portfolio information", () => {
  const prompt = publicAlertQuestion("stock", "TCS", event)!;
  assert.match(prompt, /TCS around 2026-10-26 UTC/);
  assert.match(prompt, /historical evidence is unavailable/);
  assert.doesNotMatch(prompt, /101\.25|3\.25|Upstox|threshold|portfolio|account/);
  assert.equal(publicAlertQuestion("ipo", "TCS", event), null);
  assert.equal(publicAlertQuestion("stock", "TCS\nleak", event), null);
  assert.equal(publicAlertQuestion("stock", "TCS", { ...event, quoteTime: null }), null);
});
