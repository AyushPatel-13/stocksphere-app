import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PortfolioExposure from "./PortfolioExposure";
import type { Exposure } from "@/lib/dashboard/personalization";

test("portfolio exposure view names its partial coverage and keeps currencies separate", () => {
  const exposure: Exposure = {
    totalRows: 3, priced: 2, unavailable: 1,
    groups: [
      { currency: "INR", total: 1000, topThreeShare: 100, positions: [{ symbol: "TCS.NS", value: 1000, share: 100 }] },
      { currency: "USD", total: 150, topThreeShare: 100, positions: [{ symbol: "AAPL", value: 150, share: 100 }] },
    ],
  };
  const html = renderToStaticMarkup(createElement(PortfolioExposure, { exposure }));
  assert.match(html, /Partial coverage/);
  assert.match(html, /not your complete portfolio/);
  assert.match(html, /TCS\.NS/);
  assert.match(html, /AAPL/);
  assert.match(html, /INR/);
  assert.match(html, /USD/);
  assert.doesNotMatch(html, /₹1,150/);
});

test("exposure view explains unavailable values rather than rendering empty allocations", () => {
  const html = renderToStaticMarkup(createElement(PortfolioExposure, { exposure: { groups: [], totalRows: 1, priced: 0, unavailable: 1 } }));
  assert.match(html, /Exposure is unavailable/);
  assert.doesNotMatch(html, /Top 0/);
});
