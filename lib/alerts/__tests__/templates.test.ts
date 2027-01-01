import { test } from "node:test";
import assert from "node:assert/strict";
import { alertPreview, alertTemplates, availableAlertCondition, isDuplicateAlert, observedPrice } from "../templates";
import { checkAlertInput, type AlertInput } from "../rules";

const rule: AlertInput = { assetType: "stock", symbol: "TCS", condition: "day_up", threshold: 3, note: null, referencePrice: null, repeatMode: "once" };

test("templates only offer conditions supported by the database", () => {
  assert.deepEqual(alertTemplates(false).map(t => t.condition), ["day_up", "day_down"]);
  assert.equal(alertTemplates(true).length, 5);
  for (const template of alertTemplates(true)) {
    assert.equal(checkAlertInput({ symbol: "TCS", ...template, currentPrice: 2500 }).ok, true);
  }
});

test("preview uses the exact validated rule, including repetition and reference", () => {
  assert.equal(alertPreview(rule), "TCS is up 3% on the day. Fires once.");
  assert.match(alertPreview({ ...rule, repeatMode: "every_session" })!, /At most once per session/);
  assert.match(alertPreview({ ...rule, condition: "move_pct", currentPrice: 2500 })!, /from 2500/);
  assert.equal(alertPreview({ ...rule, condition: "move_pct", currentPrice: Infinity }), null);
  assert.equal(alertPreview({ ...rule, threshold: true }), null);
  assert.equal(alertPreview({ ...rule, threshold: 0 }), null);
});

test("duplicates compare active rules, not notes, and distinguish repeat and reference", () => {
  assert.equal(isDuplicateAlert(rule, [{ ...rule, status: "active", note: "different note" }]), true);
  assert.equal(isDuplicateAlert(rule, [{ ...rule, status: "paused" }]), false);
  assert.equal(isDuplicateAlert(rule, [{ ...rule, status: "active", repeatMode: "every_session" }]), false);
  assert.equal(isDuplicateAlert(rule, [{ ...rule, status: "active", symbol: "INFY" }]), false);
  const move = { ...rule, condition: "move_pct" as const, referencePrice: 2500 };
  assert.equal(isDuplicateAlert(move, [{ ...move, status: "active", referencePrice: 2600 }]), false);
});

test("conditions are restricted to supported instruments and database", () => {
  assert.equal(availableAlertCondition("fo_ban", "stock", true, "RELIANCE"), true);
  assert.equal(availableAlertCondition("fo_ban", "stock", true, "SAIL.NS"), true);
  for (const symbol of ["RELIANCE.BO", "AAPL", "TCS.BSE"]) {
    assert.equal(availableAlertCondition("fo_ban", "stock", true, symbol), false);
    assert.equal(checkAlertInput({ symbol, condition: "fo_ban" }).ok, false);
  }
  assert.equal(availableAlertCondition("fo_ban", "crypto", true), false);
  assert.equal(availableAlertCondition("move_pct", "stock", false), false);
  assert.equal(availableAlertCondition("ipo_open", "stock", true), false);
});

test("observed chart prices require a real timestamp, source and finite positive price", () => {
  for (const c of [0, NaN, Infinity, -1, "10"]) assert.equal(observedPrice({ c, t: 100 }, "Yahoo", 200), null);
  for (const t of [0, NaN, Infinity, 201, -1, "100"]) assert.equal(observedPrice({ c: 10, t }, "Yahoo", 200), null);
  assert.equal(observedPrice({ c: 10, t: 100 }, "unknown", 200), null);
  assert.deepEqual(observedPrice({ c: 10, t: 100 }, "Upstox", 200), { price: 10, at: 100, source: "Upstox" });
});
