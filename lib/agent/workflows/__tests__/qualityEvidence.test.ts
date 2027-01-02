import { test } from "node:test";
import assert from "node:assert/strict";
import { financialQualityLines, financialQualityAppendix } from "../qualityEvidence";
import { evidenceDigest } from "../evidenceDigest";

const quality = {
  fiscalEnd: "2024-03-31", reportingCurrency: "INR", staleAnnual: true,
  growthFrom: "2022-03-31", growthYears: 2, revenueCagrPct: 12.5, netIncomeCagrPct: null,
  operatingMarginPct: 0, freeCashFlowMarginPct: -3, operatingCashToNetIncomePct: null,
  reportedDebtLessCash: -50,
};
const e = { id: "E1", title: "Statements", source: "Fixture", fetchedAt: "2026-12-31", data: { reportingCurrency: "INR", financialQuality: quality } };
test("historical quality figures and gaps appear in the model-free digest and appendix", () => {
  for (const answer of [financialQualityAppendix([e]), evidenceDigest([e], [])]) {
    assert.match(answer, /Revenue CAGR \(FY 2022-03-31 to 2024-03-31; 2 years\): 12.5%/);
    assert.match(answer, /Net income CAGR .*Unavailable/);
    assert.match(answer, /Operating margin: 0%/);
    assert.match(answer, /cash equivalents \(unscaled INR\): -50/);
    assert.match(answer, /Older fiscal data/);
    assert.match(answer, /no cross-sector ranking or forecast/);
  }
});
test("unknown or malformed records do not render; unsafe arbitrary strings not echoed", () => {
  assert.deepEqual(financialQualityLines(null), []);
  assert.deepEqual(financialQualityLines({ ...quality, reportingCurrency: "BUY NOW" }), []);
  assert.doesNotMatch(financialQualityLines({ ...quality, revenueCagrPct: "BUY NOW", growthFrom: "bad" }).join("\n"), /BUY NOW|bad/);
  assert.equal(financialQualityAppendix([{ ...e, data: {} }]), "");
});
