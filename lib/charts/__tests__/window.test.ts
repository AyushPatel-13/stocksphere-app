import { test } from "node:test";
import assert from "node:assert/strict";
import { rangePosition, chartMovement, sessionDomain, axisLabel } from "../window";

test("range position draws only a valid observed price inside a nonzero range", () => {
  assert.equal(rangePosition(120, 100, 200), 20);
  assert.equal(rangePosition(100, 100, 200), 0);
  assert.equal(rangePosition(200, 100, 200), 100);
  for (const price of [null, NaN, Infinity, 99, 201]) assert.equal(rangePosition(price, 100, 200), null);
  assert.equal(rangePosition(10, 10, 10), null);
  assert.equal(rangePosition(10, 20, 10), null);
});

test("movement preserves negative changes and omits a percentage return for yields or zero base", () => {
  assert.deepEqual(chartMovement(90, 100), { change: -10, percent: -10 });
  assert.deepEqual(chartMovement(0, 100), { change: -100, percent: -100 });
  assert.deepEqual(chartMovement(5, 4, true), { change: 1, percent: null });
  assert.deepEqual(chartMovement(4, 0), { change: 4, percent: null });
  assert.equal(chartMovement(null, 100), null);
  assert.equal(chartMovement(100, NaN), null);
});

test("session domain uses actual bounds, not a full session from the first observed point", () => {
  assert.deepEqual(sessionDomain(110, 150, 100, 200), [100, 200]);
  assert.deepEqual(sessionDomain(110, 150, 300, 400), [110, 150]);
  assert.deepEqual(sessionDomain(110, 150, null, null), [110, 150]);
  assert.deepEqual(sessionDomain(110, 110, null, null), [110, 111]);
});

test("intraday labels use explicit IST or UTC, independent of browser timezone", () => {
  const t = Date.parse("2027-01-01T04:00:00Z");
  assert.equal(axisLabel(t, true, true), "09:30");
  assert.equal(axisLabel(t, true, false), "04:00");
});
