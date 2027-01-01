import { stockRouteSymbol } from "@/lib/validation/symbol";
import { dailyTrend, earningsYield } from "@/lib/services/research";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { financialsProviderFor } from "@/lib/providers/financials";
import WatchlistButton from "../../WatchlistButton";
import RecentSearchTracker from "@/app/RecentSearchTracker";
import StockBoard from "@/components/Community/StockBoard";
import StockTheses from "@/components/Theses/StockTheses";
import StockEvents from "@/app/StockEvents";
import Image from "next/image";
import { safeUrl } from "@/lib/services/marketNews";
import QuoteFreshness from "@/components/Markets/QuoteFreshness";
import PriceChart from "@/components/Charts/PriceChart";
import TradePanel from "@/components/Stock/TradePanel";
import TradingRange from "@/components/Stock/TradingRange";
import { formatValue } from "@/lib/charts/format";
import { exchangeLabel } from "@/lib/paper/ticket";
import CompanyOverview from "@/components/Stock/CompanyOverview";
import Financials from "@/components/Stock/Financials";
import Peers from "@/components/Stock/Peers";
import AgentAssistant from "@/components/Agent/AgentAssistant";
import { StockAvatar } from "@/components/Markets/StockBits";
import { indianStockHref } from "@/lib/search/canonical";
import { retiredListing } from "@/lib/search/renames";
import type { NewsArticle } from "@/lib/types/news";
import { fiftyTwoWeekRange } from "@/lib/services/history";
import { startStockPageData, type StockPageData } from "@/lib/services/stockPageData";
import { getCompanySummary } from "@/lib/apis/wikipedia";
import { buildFiscalYearPe, buildKeyStats, formatMarketCap, peBasis } from "@/lib/services/keyStats";
import {
  formatCurrency,
  formatPercent,
  formatVolume,
} from "@/lib/utils/format";

/**
 * One key statistic: a small uppercase label over its value.
 *
 * Presentational only. Each value is the same expression the grid used to
 * render inline, including its own "N/A" fallback — nothing here decides what
 * a statistic is, only how the pair is laid out.
 */
/** "RELIANCE INDUSTRIES LTD" → "Reliance Industries Ltd" (provider names arrive in capitals). */
function titleCase(name: string): string {
  return name.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase());
}

function Stat({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="sp-stat">
      <dt className="sp-stat-label">{label}</dt>
      <dd className="sp-stat-value">{value}</dd>
    </div>
  );
}

/**
 * Stock page styling.
 *
 * These are the states inline styles cannot express — hover, focus-visible, the
 * loading shimmer and the breakpoints — so they live in one scoped block, keyed
 * to sp- classes. The tokens are the ones the rest of the app uses: #111
 * surfaces on #222 borders, #888 muted text, #22c55e for a gain. The card
 * geometry (radius 16, 20px padding) is deliberately the same as the portfolio
 * page's, so the two read as one product.
 */
const SP_STYLES = `
.sp-root {
  background: #000;
  color: #fff;
  /* The navbar is in the root layout and renders 65px: 64px from the h-16 class
     plus its own 1px bottom border. Subtracting 64 leaves 1px over. */
  min-height: calc(100vh - 65px);
  padding: 24px 16px 72px;
}
.sp-shell {
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
}
/* The stock view is a terminal layout: chart left, trade panel right. */
.sp-shell.sp-wide { max-width: 1320px; }

/* ---------- section links ---------- */
.sp-tabs {
  display: flex;
  gap: 4px;
  margin-top: 30px;
  overflow-x: auto;
  border-bottom: 1px solid #222;
  scrollbar-width: none;
}
.sp-tabs a {
  flex-shrink: 0;
  min-height: 44px;
  margin-bottom: -1px;
  padding: 10px 12px;
  border-bottom: 2px solid transparent;
  color: #888;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
}
.sp-tabs a:hover { color: #fff; border-bottom-color: #22c55e; }
.sp-tabs a:focus-visible { outline: 2px solid #22c55e; outline-offset: -2px; border-radius: 6px; }
.sp-anchor { scroll-margin-top: 8px; }

/* ---------- header ---------- */
.sp-hero {
  display: flex;
  flex-direction: column;
  gap: 18px;
  background: radial-gradient(ellipse at 90% 0%, #17332b, transparent 65%), #101416;
  border: 1px solid #263630;
  border-radius: 20px;
  padding: 20px;
}
.sp-symbol {
  margin: 0;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}
.sp-company {
  overflow-wrap: anywhere;
  margin: 6px 0 0;
  color: #888;
  font-size: 15px;
}
.sp-quote {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.sp-price {
  margin: 0;
  font-size: clamp(28px, 8vw, 40px);
  overflow-wrap: anywhere;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}
.sp-price-missing {
  display: inline-block;
  margin: 0;
  padding: 6px 14px;
  background: #171717;
  border: 1px solid #262626;
  border-radius: 999px;
  color: #8a8a8a;
  font-size: 15px;
  font-weight: 500;
}
.sp-change {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 12px 0 0;
  padding: 4px 12px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.sp-change-pct { font-weight: 500; opacity: 0.85; }
.sp-up { color: #4ade80; }
.sp-down { color: #f87171; }
.sp-change.sp-up {
  background: rgba(34, 197, 94, 0.1);
  border-color: rgba(34, 197, 94, 0.3);
}
.sp-change.sp-down {
  background: rgba(239, 68, 68, 0.1);
  border-color: rgba(239, 68, 68, 0.3);
}

.sp-actions { margin-top: 16px; display: flex; flex-wrap: wrap; align-items: flex-start; gap: 10px; }
.sp-alert-link {
  margin-top: 10px; display: inline-flex; align-items: center; gap: 6px;
  padding: 10px 18px; border-radius: 10px; border: 1px solid #2a2a2a;
  background: #151515; color: #e5e5e5; font-size: 14px; font-weight: 600; text-decoration: none;
  transition: background 150ms ease, border-color 150ms ease;
}
.sp-alert-link:hover { background: #1c1c1c; border-color: #3a3a3a; }
.sp-alert-link:focus-visible { outline: 2px solid #22c55e; outline-offset: 2px; }

/* ---------- sections ---------- */
.sp-section { margin-top: 30px; }
.sp-section-title {
  margin: 40px 0 18px;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.sp-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 18px 0 0;
}
.sp-stat {
  min-width: 0;
  background: #111;
  border: 1px solid #222;
  border-radius: 16px;
  padding: 14px 16px;
  transition: border-color 150ms ease;
}
.sp-stat:hover { border-color: #2e2e2e; }
.sp-stat-label {
  margin-bottom: 6px;
  color: #a3a3a3;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.sp-stat-value {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.sp-news {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
  gap: 16px;
}
.sp-news-card {
  display: flex;
  flex-direction: column;
  background: #111;
  border: 1px solid #222;
  border-radius: 16px;
  overflow: hidden;
  transition: border-color 150ms ease, transform 150ms ease;
}
.sp-news-card:hover {
  border-color: #2e2e2e;
  transform: translateY(-2px);
}
.sp-news-image {
  display: block;
  width: 100%;
  height: 180px;
  object-fit: cover;
  background: #1a1a1a;
}
.sp-news-body { padding: 16px 18px; }
.sp-news-headline {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.sp-news-source {
  margin: 8px 0 0;
  color: #888;
  font-size: 13px;
}

.sp-empty {
  margin: 0;
  padding: 18px 20px;
  background: #111;
  border: 1px solid #222;
  border-radius: 16px;
  color: #888;
  font-size: 14px;
}

@media (min-width: 700px) {
  .sp-root { padding: 40px 32px 96px; }
  .sp-hero {
    flex-direction: row;
    align-items: flex-start;
    justify-content: space-between;
    gap: 28px;
    padding: 26px 28px;
  }
  .sp-quote { align-items: flex-end; }
  .sp-symbol { font-size: 34px; }
  .sp-price { font-size: 46px; }
  .sp-section-title { font-size: 26px; }
  .sp-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
}

@media (min-width: 1000px) {
  .sp-stats { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
`;

export default async function StockPage({
  params,
}: {
  params: Promise<{ symbol: string }>;
}) {
  const symbol = stockRouteSymbol((await params).symbol);
  if (!symbol) {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="mb-3 text-2xl font-bold">Invalid stock symbol</h1>
        <Link className="text-emerald-300 underline" href="/">Search by company or ticker</Link>
      </main>
    );
  }
  const data = startStockPageData(symbol);
  const { quote, company, found } = await data.primary;

  // A listing that was renamed or demerged (an old link, a saved holding):
  // point to what trades now instead of a page no provider can price.
  const retired = quote ? null : retiredListing(symbol);
  if (retired) {
    return (
      <div className="sp-root">
        <style>{SP_STYLES}</style>
        <div className="sp-shell">
          <div className="sp-hero" style={{ flexDirection: "column", alignItems: "flex-start", gap: "10px" }}>
            <h1 className="sp-symbol">{retired.symbol}</h1>
            <p style={{ color: "#aaa", margin: 0 }}>{retired.note}</p>
            <ul style={{ margin: 0, paddingLeft: "18px", display: "grid", gap: "6px" }}>
              {retired.successors.map((successor) => (
                <li key={successor.symbol}>
                  <Link href={indianStockHref(successor.symbol)} style={{ color: "#4ade80", fontSize: "14px" }}>
                    {successor.name} ({successor.symbol}) →
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  // No provider knows this symbol at all: say so, instead of an empty page
  // full of "N/A" that reads like a broken stock.
  if (!found) {
    return (
      <div className="sp-root">
        <style>{SP_STYLES}</style>
        <div className="sp-shell">
          <div className="sp-hero" style={{ flexDirection: "column", alignItems: "flex-start", gap: "10px" }}>
            <h1 className="sp-symbol">{symbol.toUpperCase()}</h1>
            <p style={{ color: "#aaa", margin: 0 }}>
              We couldn&apos;t find this stock in any of our data sources. Check the ticker, or search by company name.
            </p>
            <p style={{ color: "#777", margin: 0, fontSize: "13px" }}>
              If it&apos;s a real listing, our providers may be temporarily unavailable — try again in a minute.
            </p>
            <Link href="/" style={{ color: "#4ade80", fontSize: "14px" }}>
              ← Back to search
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const companyName = company?.name ? titleCase(company.name) : data.asset?.name ?? null;
  const livePrice =
    quote?.price;

  const liveChange =
    quote?.change;

  const liveChangePercent =
    quote?.changePercent;

  const currencySymbol =
    quote?.currency === "USD"
      ? "$"
      : "₹";

  // The change is rendered only when it is a real number. It used to be printed
  // unconditionally, so a quote that arrived without one rendered a bare "()"
  // in red underneath the price. The condition is on what can be displayed, not
  // on what was fetched: no quote value is altered or invented here.
  const changeValue = liveChange ?? NaN;
  const changePercentValue = liveChangePercent ?? NaN;

  const hasChange = Number.isFinite(changeValue);
  const changeIsUp = hasChange && changeValue >= 0;

  return (
    <div className="sp-root">
      <style>{SP_STYLES}</style>

      <RecentSearchTracker symbol={symbol} name={company?.name} />

      <div className="sp-shell sp-wide">
        <div className="mb-5 flex flex-wrap items-center gap-2 text-sm text-gray-400">
          <Link href="/explore" className="hover:text-emerald-300">Markets</Link>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-gray-200">{symbol}</span>
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
        <header className="sp-hero">
          <div className="flex min-w-0 items-center gap-3">
            <StockAvatar symbol={symbol} size={48} />
            <div>
              <h1 className="sp-symbol">{symbol}</h1>

              <p className="sp-company">
                {companyName ?? company?.name}
                {(companyName ?? company?.name) ? " · " : ""}
                {exchangeLabel("stock", symbol)}
              </p>
            </div>
          </div>

          <div className="sp-quote">
            {livePrice ? (
              <>
                <p className="sp-price">
                  {formatCurrency(
                    livePrice,
                    currencySymbol
                  )}
                </p>

                {hasChange ? (
                  <p
                    className={
                      "sp-change " +
                      (changeIsUp ? "sp-up" : "sp-down")
                    }
                  >
                    <span aria-hidden="true">
                      {changeIsUp ? "▲" : "▼"}
                    </span>
                    {`${changeIsUp ? "+" : ""}${changeValue.toFixed(2)}`}
                    {Number.isFinite(changePercentValue) ? (
                      <span className="sp-change-pct">
                        ({formatPercent(changePercentValue)})
                      </span>
                    ) : null}
                  </p>
                ) : null}
                <QuoteFreshness source={quote?.source} timestamp={quote?.lastUpdated} market={quote?.currency === "INR" ? "IN" : "US"} />
              </>
            ) : (
              <p className="sp-price-missing">
                Price unavailable
              </p>
            )}
          </div>
        </header>

        <div className="sp-actions">
          <WatchlistButton symbol={symbol} />
          <Link href={`/alerts?type=stock&symbol=${encodeURIComponent(symbol)}`} className="sp-alert-link">
            🔔 Set price alert
          </Link>
        </div>

        <div className="sp-section">
          <PriceChart key={symbol} type="stock" symbol={symbol} initialRange="1d" />
        </div>
          </div>

          {/* Paper trading and the user's recorded holdings; beside the chart
              on desktop, straight after it on a phone. */}
          <aside aria-label="Research and trading" className="min-w-0 space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <AgentAssistant symbol={symbol} companyName={companyName ?? company?.name} compact />
            <TradePanel symbol={symbol} name={companyName ?? symbol.toUpperCase()} />
          </aside>

          <div className="min-w-0 lg:col-start-1 lg:row-start-2">
        <Suspense fallback={<SectionLoading label="Loading stock statistics and research" />}>
          <StockDetails data={data} symbol={symbol} quote={quote} company={company} />
        </Suspense>
        <div id="financials" className="sp-anchor">
          <Financials symbol={symbol} />
        </div>

        <Peers symbol={symbol} />

        <h2 id="news" className="sp-section-title sp-anchor">Latest News</h2>

        <Suspense fallback={<SectionLoading label="Loading latest news" />}>
          <StockNews news={data.news} />
        </Suspense>

        {/* Community board: sentiment from real posts, then the stock's
            discussion. Replaces the per-device BullBearVote and
            StockDiscussion, which nobody else could see. */}
        <div id="community" className="sp-anchor">
          <StockBoard symbol={symbol} />
          <StockTheses symbol={symbol} />
        </div>

        <div id="events" className="sp-anchor">
          <StockEvents symbol={symbol} />
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <Link href="/earnings" className="text-[#888] hover:text-white">Earnings rooms →</Link>
            <Link href="/impact" className="text-[#888] hover:text-white">Impact map →</Link>
            <Link href={`/theses?symbol=${encodeURIComponent(symbol.toUpperCase())}`} className="text-[#888] hover:text-white">Theses →</Link>
          </p>
        </div>
          </div>
        </div>
      </div>
    </div>
  );
}


type Primary = Awaited<StockPageData["primary"]>;

function SectionLoading({ label }: { label: string }) {
  return <div role="status" className="my-6 rounded-2xl border border-[#222] bg-[#111] p-5 text-sm text-gray-400">
    {label}…
    <div aria-hidden="true" className="mt-4 h-16 animate-pulse rounded-xl bg-[#1b1b1b] motion-reduce:animate-none" />
  </div>;
}

async function StockDetails({ data, symbol, quote, company }: { data: StockPageData; symbol: string; quote: Primary["quote"]; company: Primary["company"] }) {
  const [financials, yearHistory, yahooFundamentals, dividends] = await Promise.all([
    data.financials, data.yearHistory, data.fundamentals, data.dividends,
  ]);
  const asset = data.asset;
  const range52w = fiftyTwoWeekRange(yearHistory);
  const livePrice = quote?.price;
  const open = quote?.open;
  const high = quote?.high;
  const low = quote?.low;
  const volume = quote?.volume;
  const previousClose = quote?.previousClose;
  const currencySymbol = quote?.currency === "USD" ? "$" : "₹";
  const companyName = yearHistory?.name ?? (company?.name ? titleCase(company.name) : null);
  const trend = yearHistory?.interval === "1d" ? dailyTrend(yearHistory.candles) : null;
  const keyStats = buildKeyStats({
    price: typeof quote?.price === "number" ? quote.price : null,
    provider: financials,
    providerName: financialsProviderFor(symbol),
    currency: quote?.currency ?? null,
    yahoo: yahooFundamentals,
    dividends,
  });
  const yieldPct = earningsYield(keyStats.pe?.value);
  const statsCurrency = quote?.currency ?? asset?.currency ?? null;
  const fiscalPe = buildFiscalYearPe(keyStats.marketCap, yahooFundamentals, statsCurrency);
  const primaryPeBasis = peBasis(keyStats.pe);
  return (
    <>
        <nav aria-label="Sections" className="sp-tabs">
          <a href="#overview">Overview</a>
          {trend && <a href="#trend">Trend</a>}
          <a href="#financials">Financials</a>
          <a href="#news">News</a>
          <a href="#community">Community</a>
          <a href="#events">Events</a>
        </nav>

        <div id="overview" className="sp-anchor">
        <h2 className="sp-section-title">Price performance</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <TradingRange label="Session range" low={low} high={high} price={livePrice} currency={statsCurrency} />
          <TradingRange label={range52w && (!yearHistory?.fiftyTwoWeekHigh || !yearHistory?.fiftyTwoWeekLow) ? "Observed 1-year history range" : "52-week range"} low={range52w ? range52w.low : financials?.week52Low}
            high={range52w ? range52w.high : financials?.week52High} price={livePrice} currency={statsCurrency} />
        </div>
        <h2 className="sp-section-title">Key statistics</h2>
        <dl className="sp-stats">
          <Stat label="Open" value={formatValue(open, "currency", statsCurrency)} />

          <Stat label="High" value={formatValue(high, "currency", statsCurrency)} />

          <Stat label="Low" value={formatValue(low, "currency", statsCurrency)} />

          <Stat
            label="Previous Close"
            value={formatValue(previousClose, "currency", statsCurrency)}
          />

          <Stat
            label="Volume"
            value={formatVolume(volume ?? null)}
          />

          <Stat
            label="Market Cap"
            value={<span title={keyStats.marketCap?.source}>{formatMarketCap(keyStats.marketCap?.value ?? null, statsCurrency)}</span>}
          />

          <Stat
            label={range52w && (!yearHistory?.fiftyTwoWeekHigh || !yearHistory?.fiftyTwoWeekLow) ? "History high (1Y request)" : "52W High"}
            value={formatValue(range52w ? range52w.high : financials?.week52High, "currency", statsCurrency)}
          />

          <Stat
            label={range52w && (!yearHistory?.fiftyTwoWeekHigh || !yearHistory?.fiftyTwoWeekLow) ? "History low (1Y request)" : "52W Low"}
            value={formatValue(range52w ? range52w.low : financials?.week52Low, "currency", statsCurrency)}
          />

          <Stat
            label={primaryPeBasis ? `P/E (${primaryPeBasis})` : "P/E (provider/TTM)"}
            value={<span title={keyStats.pe?.source}>{keyStats.pe ? keyStats.pe.value.toFixed(2) : "N/A"}</span>}
          />

          <Stat
            label="P/E (last FY)"
            value={<span title={fiscalPe?.source}>{fiscalPe ? fiscalPe.value.toFixed(2) : "N/A"}</span>}
          />
          <Stat
            label="Earnings yield"
            value={<span title="100 divided by the provider/TTM P/E, not the last-FY P/E">{yieldPct === null ? "N/A" : yieldPct + "%"}</span>}
          />
          <Stat
            label="EPS (TTM)"
            value={<span title={keyStats.eps?.source}>{keyStats.eps ? formatCurrency(keyStats.eps.value, currencySymbol) : "N/A"}</span>}
          />

          <Stat
            label="Dividend Yield"
            value={<span title={keyStats.dividendYield?.source}>{formatPercent(keyStats.dividendYield?.value ?? null)}</span>}
          />
        </dl>

        <ul className="mt-3 space-y-0.5 text-[11px] leading-relaxed text-[#666]">
          {(
            [
              ["Market cap", keyStats.marketCap],
              ["P/E (provider/TTM)", keyStats.pe],
              ["P/E (last FY)", fiscalPe],
              ["EPS", keyStats.eps],
              ["Dividend yield", keyStats.dividendYield],
            ] as const
          )
            .filter(([, stat]) => stat !== null)
            .map(([label, stat]) => (
              <li key={label}>
                {label}: {stat!.source}
              </li>
            ))}
        </ul>

        <Suspense fallback={<SectionLoading label="Loading company overview" />}>
          <CompanyDescription company={company} companyName={companyName} symbol={symbol} statsCurrency={statsCurrency} />
        </Suspense>
        </div>

        {trend && yearHistory && (
          <section id="trend" className="sp-anchor my-6 rounded-2xl border border-emerald-300/20 bg-emerald-300/5 p-5">
            <h2 className="text-lg font-semibold">Trend &amp; momentum</h2>
            <p className="mt-1 text-xs text-gray-400">{yearHistory.source} · Daily closes through {trend.asOf} · {yearHistory.currency}</p>
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Stat label="50-day average" value={trend.sma50 ?? "N/A"} />
              <Stat label="200-day average" value={trend.sma200 ?? "N/A"} />
              <Stat label="RSI (14)" value={trend.rsi14 ?? "N/A"} />
            </dl>
            <p className="mt-4 text-sm leading-relaxed text-gray-300">
              The averages track short and long price trends. RSI compares recent gains with losses on a scale of 0 to 100. Readings above 70 or below 30 can persist.
            </p>
          </section>
        )}
    </>
  );
}

async function CompanyDescription({ company, companyName, symbol, statsCurrency }: { company: Primary["company"]; companyName: string | null; symbol: string; statsCurrency: string | null }) {
  const wiki = !company?.description && companyName ? await getCompanySummary(companyName).catch(() => null) : null;
  const overview = company
    ? { ...company, description: company.description || wiki?.text || "" }
    : wiki
      ? { symbol, name: companyName ?? symbol, exchange: "", country: "", currency: statsCurrency ?? "", sector: "", industry: "", marketCap: 0, logo: "", website: "", description: wiki.text }
      : null;
  return <CompanyOverview company={overview} source={!company?.description && wiki ? { label: "Wikipedia", url: wiki.url } : null} />;
}

async function StockNews({ news: promisedNews }: { news: StockPageData["news"] }) {
  const news = await promisedNews;
  if (!news) return <p className="sp-empty">Recent news is temporarily unavailable.</p>;
  return (
<div className="sp-news">
          {(news as NewsArticle[]).slice(0, 10).map((item) => {
            const url = safeUrl(item.url);
            const image = safeUrl(item.image);
            return (
              <article className="sp-news-card" key={item.id}>
                {image && (
                  <Image unoptimized loading="lazy" className="sp-news-image"
                    src={image} width={480} height={180} alt="" />
                )}
                <div className="sp-news-body">
                  <h3 className="sp-news-headline">
                    {url ? (
                      <a href={url} target="_blank" rel="noopener noreferrer" className="hover:text-emerald-300 hover:underline">
                        {item.headline} <span aria-hidden="true">↗</span>
                      </a>
                    ) : item.headline}
                  </h3>
                  <p className="sp-news-source">{item.source}</p>
                </div>
              </article>
            );
          })}

          {news.length === 0 ? (
            <p className="sp-empty">
              No recent news available for this symbol.
            </p>
          ) : null}
        </div>
  );
}
