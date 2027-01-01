import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MOBILE_PLAYWRIGHT_PATH || "playwright");
const base = process.env.MOBILE_TEST_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, isMobile: width === 390, hasTouch: width === 390 });
    const reports = [];
    const accepted = [];
    page.on("response", response => { if (new URL(response.url()).pathname === "/api/performance") accepted.push(response.status()); });
    const prefetched = [];
    const unexpectedExternal = [];
    // No live credentials, markets, or AI calls. Deterministic sampling and fixtures.
    await page.addInitScript(() => { Math.random = () => 0.01; });
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(base).origin) {
        if (url.hostname !== "example.invalid") unexpectedExternal.push(url.hostname);
        return route.fulfill({ status: 401, contentType: "application/json", body: '{"message":"signed out"}' });
      }
      if (url.pathname === "/api/performance") {
        reports.push(route.request().postDataJSON());
        return route.continue();
      }
      if (url.pathname === "/api/search") return route.fulfill({
        status: 200, contentType: "application/json", body: JSON.stringify({
          success: true, results: [{ id: "fixture:TCS", symbol: "TCS", name: "Tata Consultancy Services", type: "stock", exchange: "NSE", market: "India", currency: "INR", href: "/stock/TCS" }],
        }),
      });
      if (["/explore", "/watchlist", "/portfolio", "/community", "/news", "/screener"].includes(url.pathname)) prefetched.push(url.pathname);
      return route.continue();
    });
    try {
      const response = await page.goto(base + "/research", { waitUntil: "load" });
      assert.equal(response.status(), 200);
      await page.getByRole("heading", { name: "StockSphere AI" }).waitFor();
      await page.waitForFunction(() => performance.getEntriesByName("first-contentful-paint").length > 0);
      await page.waitForTimeout(1500);
      const stats = await page.evaluate(() => {
        const resources = performance.getEntriesByType("resource");
        const scripts = resources.filter(entry => new URL(entry.name).pathname.endsWith(".js"));
        const nav = performance.getEntriesByType("navigation")[0];
        return {
          scriptCount: scripts.length,
          jsBytes: scripts.reduce((total, entry) => total + entry.decodedBodySize, 0),
          ttfbMs: Math.round(nav.responseStart - nav.requestStart),
          fcpMs: Math.round(performance.getEntriesByName("first-contentful-paint")[0].startTime),
        };
      });
      console.log(JSON.stringify({ width, ...stats }));
      assert.ok(stats.jsBytes > 0 && stats.jsBytes <= 2_000_000, "Research initial decoded JS exceeds 2 MB guardrail");
      assert.equal(prefetched.length, 0, "Navbar made speculative requests before navigation");
      // Timing is reported, not gated on noisy hosted CI CPU timings.
      assert.ok(reports.some(report => report.name === "TTFB"), "Expected sampled browser report");
      assert.ok(accepted.includes(204) && accepted.every(status => status === 204), "Server must accept sampled reports");
      for (const report of reports) {
        assert.deepEqual(Object.keys(report).sort(), ["name", "page", "value"]);
        assert.equal(report.page, "research");
      }
      const trigger = page.getByRole("button", { name: "Search (Ctrl+K)" });
      await page.keyboard.press("Control+k");
      const dialog = page.getByRole("dialog", { name: "Search instruments" });
      await dialog.waitFor();
      const input = dialog.getByRole("combobox");
      await input.waitFor();
      await page.waitForFunction(() => document.activeElement?.getAttribute("role") === "combobox");
      await input.fill("TCS");
      await dialog.getByRole("option", { name: /Tata Consultancy Services/ }).waitFor();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert.ok(await trigger.evaluate(el => el === document.activeElement));
      assert.deepEqual(unexpectedExternal, []);
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
