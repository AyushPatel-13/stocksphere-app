import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MOBILE_PLAYWRIGHT_PATH || "playwright");
const base = process.env.MOBILE_TEST_URL || "http://127.0.0.1:3000";
// The production baseline can be one release behind a PR checkout. The local
// candidate smoke job always requires new functionality.
const baselineOnly = process.env.MOBILE_TEST_PRODUCTION_BASELINE === "true";
const browser = await chromium.launch({ headless: true });
try {
  for (const width of [320, 390, 768, 1440]) {
    const mobile = width < 768;
    const page = await browser.newPage({
      viewport: { width, height: mobile ? 700 : 900 },
      isMobile: mobile,
      hasTouch: mobile,
      deviceScaleFactor: 1,
    });
    page.setDefaultTimeout(15000);
    try {
      // Deterministic fixture: no actual credentials, provider requests or AI quota.
      await page.route("https://example.invalid/**", route => route.fulfill({
        status: 401, contentType: "application/json", body: '{"message":"signed out"}',
      }));
      await page.route("**/api/search?**", route => route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({ success: true, results: [{
          id: "fixture:TCS", symbol: "TCS", name: "Tata Consultancy Services",
          type: "stock", exchange: "NSE", market: "India", currency: "INR",
          href: "/stock/TCS",
        }] }),
      }));

      await page.goto(base + "/research", { waitUntil: "load" });
      await page.getByRole("heading", { name: "StockSphere AI" }).waitFor();
      // SSR can render the menu before React hydrates. Wait for loading and
      // retry only if the first click demonstrably did not toggle it.
      const menu = page.getByRole("button", { name: width < 1280 ? "Open menu" : "More", exact: true });
      const allPages = page.getByRole("navigation", { name: "All pages" });
      await menu.click();
      try {
        await allPages.waitFor({ timeout: 3000 });
      } catch (error) {
        if (await menu.getAttribute("aria-expanded") !== "false") throw error;
        await menu.click();
        await allPages.waitFor();
      }
      assert.equal(await page.getByRole("navigation", { name: "All pages" }).getByRole("link", { name: /research/i }).count(), 1);
      await page.keyboard.press("Escape");
      await page.getByRole("navigation", { name: "All pages" }).waitFor({ state: "hidden" });

      const search = page.getByRole("button", { name: "Search (Ctrl+K)" });
      await search.click();
      const dialog = page.getByRole("dialog", { name: "Search instruments" });
      await dialog.waitFor();
      const bounds = await dialog.boundingBox();
      assert.ok(bounds && Math.abs(bounds.width - width) <= 1, "Search must span the viewport");
      const input = dialog.getByRole("combobox");
      await input.fill("TCS");
      await dialog.getByRole("option", { name: /Tata Consultancy Services/ }).waitFor();
      await page.keyboard.press("Escape");
      await dialog.getByRole("listbox").waitFor({ state: "hidden" });
      assert.ok(await dialog.isVisible(), "First Escape closes suggestions only");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert.ok(await search.evaluate(el => el === document.activeElement), "Search trigger recovers focus");
      await search.click();
      await dialog.getByRole("button", { name: "Close search" }).click();
      await dialog.waitFor({ state: "hidden" });

      const report = page.getByRole("combobox", { name: "Report type" });
      await report.selectOption({ label: "Compare companies" });
      await page.getByRole("textbox", { name: "First company" }).fill("TCS");
      await page.getByRole("textbox", { name: "Second company" }).fill("INFY");
      assert.ok(await page.getByRole("button", { name: "Run research" }).isDisabled(), "Signed-out research must not call an AI provider");
      await report.selectOption({ label: "Portfolio review" });
      await page.getByText(baselineOnly
        ? /holdings are only read after (?:your permission|you grant permission)/
        : /holdings are only read after your permission/).waitFor();
      if (!baselineOnly || await report.locator('option[value="watchlist"]').count()) {
        await report.selectOption({ label: "My watchlist briefing" });
        await page.getByText(/up to six saved listings/).waitFor();
        assert.equal(await page.getByRole("textbox", { name: "Company", exact: true }).count(), 0);
        assert.ok(await page.getByRole("button", { name: "Run research" }).isDisabled());
      } else {
        console.log("Production baseline still on earlier release; candidate job requires watchlist briefing");
      }
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
      }));
      assert.ok(dimensions.document <= dimensions.viewport + 1, "Unexpected horizontal page overflow: " + JSON.stringify(dimensions));
      console.log("PASS research, menu and search at " + width + "px");
      if (!baselineOnly) {
        await page.getByRole("link", { name: /Multibagger Discovery/ }).click();
        await page.getByRole("heading", { name: "Multibagger Discovery" }).waitFor();
        await page.getByText("Showing 6 of 6 fictional examples").waitFor();
        await page.getByRole("heading", { name: "Evidence research desk" }).waitFor();
        await page.getByRole("combobox", { name: "Research company" }).selectOption("demo-c");
        await page.getByRole("heading", { name: "Bear case · Risk indicators" }).waitFor();
        await page.getByText("Cash generation and balance-sheet pressure", { exact: true }).waitFor();
        await page.getByRole("combobox", { name: "Research lens" }).selectOption("earnings");
        await page.getByRole("combobox", { name: "Compare with" }).selectOption("demo-e");
        await page.getByText("Choose two different in-scope fictional companies.").waitFor();
        await page.getByRole("combobox", { name: "Compare with" }).selectOption("demo-b");
        await page.getByText("A: Example C — Cash pressure", { exact: true }).waitFor();
        assert.equal(await page.getByRole("button", { name: "AI prioritize evidence" }).count(), 0);
        await page.getByRole("heading", { name: "Research studio" }).waitFor();
        const studio = page.getByRole("group", { name: "Research studio module" });
        await studio.getByRole("button", { name: "Backtest", exact: true }).click();
        await page.getByText("Strategy sampled drawdown", { exact: true }).waitFor();
        await studio.getByRole("button", { name: "Document evidence", exact: true }).click();
        await page.getByText("The fictional business expanded capacity during the year.", { exact: false }).waitFor();
        await studio.getByRole("button", { name: "Sector intelligence", exact: true }).click();
        await page.getByText("Industrial · Peers:", { exact: false }).waitFor();
        await studio.getByRole("button", { name: "Portfolio stress", exact: true }).click();
        await page.getByText("Hypothetical portfolio shock", { exact: true }).waitFor();
        await studio.getByRole("button", { name: "Accuracy checks", exact: true }).click();
        await page.getByText("10/10 checks passed", { exact: true }).waitFor();
        await studio.getByRole("button", { name: "Scenario modeling", exact: true }).click();
        await page.getByText("Incremental annual interest expense", { exact: true }).waitFor();
        await page.getByRole("button", { name: "Cash-focused" }).click();
        await page.getByRole("combobox", { name: "Filter results" }).selectOption("meets");
        await page.getByRole("heading", { name: /Example F/ }).waitFor();
        await page.getByRole("button", { name: "Baseline exercise" }).click();
        await page.getByRole("heading", { name: /Example A/ }).waitFor();
        await page.getByText("Showing 1 of 6 fictional examples").waitFor();
        const discoveryDimensions = await page.evaluate(() => ({
          viewport: document.documentElement.clientWidth,
          document: document.documentElement.scrollWidth,
        }));
        assert.ok(discoveryDimensions.document <= discoveryDimensions.viewport + 1, "Discovery page overflow");
        console.log("PASS synthetic discovery controls at " + width + "px");
      }
    } catch (error) {
      console.error("Viewport " + width + "px failed; URL: " + page.url());
      console.error((await page.locator("body").innerText()).slice(0, 3000));
      await page.screenshot({ path: "mobile-failure-" + width + ".png", fullPage: true });
      throw error;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
