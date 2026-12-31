"use client";

import Link from "next/link";
import { useState, useEffect, type ReactNode } from "react";
import RecentlyViewed from "@/components/Markets/RecentlyViewed";
import dynamic from "next/dynamic";
import SearchBox from "@/components/Search/SearchBox";
import HomeStats from "./HomeStats";
import HomeNews from "@/components/Markets/HomeNews";
import AgentHome from "@/components/Agent/AgentHome";
import IndicesBar, { formatExchangeTime } from "@/components/IndicesBar";
import { quoteFreshness, FRESHNESS_LABELS } from "@/lib/markets/quoteFreshness";
import type { SessionCalendar } from "@/lib/markets/session";
import type { AssetQuote } from "@/lib/types/quote";
import { useMarketCalendar } from "@/lib/client/useMarketCalendar";

import { useSignedIn } from "@/lib/client/useSignedIn";

const PersonalDashboard = dynamic(() => import("@/components/Dashboard/PersonalDashboard"), {
  loading: () => <p role="status" className="p-8 text-center text-gray-300">Loading your dashboard…</p>,
});

/**
 * One figure in the US market row: a small label over the provider's price and
 * its change for the session.
 *
 * Presentation only — every number comes from `/api/market`. `loading` means
 * the request has not settled yet and draws a placeholder, so a pending fetch
 * never reads as missing data; a quote that came back null says Unavailable.
 *
 * The whole card is one link to the stock's page. `symbol` is the bare ticker
 * /api/market prices under this label, which is what /stock/[symbol] takes.
 * It links whether or not a quote came back: the stock page fetches its own.
 */
function QuoteCard({
  label,
  currency = "$",
  symbol,
  quote,
  loading,
  now,
  calendar,
}: {
  currency?: string;
  label: string;
  symbol: string;
  quote: AssetQuote | null;
  loading: boolean;
  now: number | null;
  calendar: SessionCalendar;
}) {
  const changePercent = quote?.changePercent;
  const market = currency === "₹" ? "IN" : "US";
  // Alpha Vantage only reports a trading date, not an intraday timestamp.
  const timestamp = quote?.source === "Alpha Vantage" ? undefined : quote?.lastUpdated;
  const freshness = now === null ? "unknown" : quoteFreshness(timestamp, market, now, calendar);
  const asOf = formatExchangeTime(timestamp, market);

  return (
    <Link
      prefetch={false}
      href={`/stock/${symbol}`}
      className="block rounded-2xl border border-[#222] bg-[#111] p-3 sm:p-5 transition-colors hover:border-[#2e2e2e] hover:bg-[#141414] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-gray-400">
        {label}
        <span className="sr-only"> ({symbol})</span>
      </p>

      {loading ? (
        <span className="mt-3 block h-7 w-24 animate-pulse rounded-md bg-[#1b1b1b] motion-reduce:animate-none" />
      ) : quote && Number.isFinite(quote.price) ? (
        <>
          <p className="mt-2 text-base sm:text-xl font-bold tabular-nums">
            {currency}{quote.price.toLocaleString(currency === "₹" ? "en-IN" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>

          {typeof changePercent === "number" ? (
            <p
              className={`mt-1 text-[13px] font-semibold tabular-nums ${
                changePercent >= 0 ? "text-[#4ade80]" : "text-[#f87171]"
              }`}
            >
              {changePercent >= 0 ? "+" : ""}
              {changePercent.toFixed(2)}%
            </p>
          ) : null}
          <p className={`mt-2 text-xs ${freshness === "may_be_stale" ? "text-amber-300" : "text-gray-400"}`}>
            {FRESHNESS_LABELS[freshness]}
          </p>
          <p className="mt-1 text-xs text-gray-400">
            {quote.source ?? "Source unknown"}{asOf ? ` · ${asOf} ${market === "IN" ? "IST" : "ET"}` : ""}
          </p>
        </>
      ) : (
        <p className="mt-3 text-[13px] font-medium text-[#8a8a8a]">
          Unavailable
        </p>
      )}
    </Link>
  );
}

/**
 * One row in a movers list.
 *
 * `tone` is the only difference between the two lists that use this: the
 * gainers prefix a "+" and render green, the losers keep the
 * number's own minus sign and render red. The figure itself is the provider's.
 *
 * The row is a real link to /stock/[symbol] (the APIs answer bare NSE
 * symbols), so it can open in a new tab, and reads as a link.
 */
function MoveRow({
  symbol,
  price,
  changePercent,
  tone,
}: {
  symbol: string;
  price: number;
  changePercent?: number;
  tone: "up" | "down";
}) {
  return (
    <Link
      prefetch={false}
      href={`/stock/${encodeURIComponent(symbol)}`}
      className="flex items-center justify-between gap-3 rounded-xl bg-[#1a1a1a] p-4 transition-colors hover:bg-[#242424] focus-visible:bg-[#242424] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-500/40"
    >
      <div className="min-w-0">
        <p className="truncate font-bold">{symbol}</p>

        <p className="mt-0.5 text-sm tabular-nums text-[#888]">
          ₹{price.toFixed(2)}
        </p>
      </div>

      <p
        className={`shrink-0 font-bold tabular-nums ${
          tone === "up" ? "text-[#4ade80]" : "text-[#f87171]"
        }`}
      >
        {tone === "up" ? "+" : ""}
        {changePercent?.toFixed(2)}%
      </p>
    </Link>
  );
}

/** Placeholder rows for a list whose request has not settled yet. */
function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, index) => (
        <span
          key={index}
          className="block h-[68px] animate-pulse rounded-xl bg-[#1b1b1b] motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}

/** The neutral "nothing to show here" line — never a placeholder zero. */
function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl bg-[#151515] p-4 text-sm text-[#888]">
      {children}
    </p>
  );
}

/**
 * The "we could not get this" line.
 *
 * Deliberately distinct from EmptyNote. That one means the request succeeded
 * and the list was simply empty; a failed request, or a success:false answer,
 * is neither empty nor still pending, and must not be dressed up as either.
 * The border and the #8a8a8a ink are the ones the US market cards already use
 * for an unavailable quote.
 */
function UnavailableNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-[#2a2a2a] bg-[#151515] p-4 text-sm text-[#8a8a8a]">
      {children}
    </p>
  );
}

/** What else the site does, for a visitor who only sees prices on this page. */
const FEATURES = [
  { href: "/community", icon: "🌍", title: "Community", text: "Read and join discussions about stocks." },
  { href: "/screener", icon: "📈", title: "Screener", text: "Filter NIFTY 50 and US large caps by move, P/E and market cap." },
  { href: "/heatmap", icon: "🗺️", title: "Heatmap", text: "See which stocks are up or down at a glance." },
  { href: "/paper", icon: "🧪", title: "Paper trade", text: "Practise with virtual money." },
  { href: "/predictions", icon: "🎯", title: "Predictions", text: "Make a call on a stock and build a track record." },
  { href: "/events", icon: "📅", title: "Events", text: "Follow what's happening at companies and in markets." },
];

/**
 * The home page. A visitor gets the welcome page below; a signed-in member
 * gets their own dashboard here (watchlist, holdings, briefing, alerts), with
 * search and the assistant kept at the top, instead of being greeted like a
 * stranger. /dashboard still works and shows the same thing.
 */
export default function Home() {
  return useSignedIn() ? <MemberHome /> : <VisitorHome />;
}

function MemberHome() {
  return (
    <PersonalDashboard
      eyebrow="Home"
      top={
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <SearchBox variant="hero" />
          </div>
          <div className="shrink-0 self-end sm:self-auto">
            <AgentHome />
          </div>
        </div>
      }
    />
  );
}

function VisitorHome() {
  const [marketData, setMarketData] = useState<{
    success: boolean;
    us: Record<"apple" | "microsoft" | "tesla" | "nvidia", AssetQuote | null>;
    india: AssetQuote[];
  } | null>(null);
  const calendar = useMarketCalendar();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const [marketMovers, setMarketMovers] = useState<{
  gainers: {
    symbol: string;
    price: number;
    changePercent?: number;
  }[];
  losers: {
    symbol: string;
    price: number;
    changePercent?: number;
  }[];
} | null>(null);

  /**
   * Set when the movers request failed, or answered success:false.
   *
   * marketMovers stays null in both of those cases — the very same value it
   * holds while the request is still in flight — so this flag is the only
   * thing that tells the two apart. Without it the section renders its
   * skeleton forever whenever the movers request does not succeed.
   */
  const [moversUnavailable, setMoversUnavailable] = useState(false);

  const [marketUnavailable, setMarketUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let active = true;
    async function load(path: string) {
      const response = await fetch(path, { signal: controller.signal });
      if (!response.ok) throw new Error("Market request failed");
      const data = await response.json();
      if (!data?.success) throw new Error("No market data");
      return data;
    }
    const quotes = load("/api/market").then(data => {
      if (!data.us || !Array.isArray(data.india)) throw new Error("Missing quotes");
      if (active) {
        setMarketData({ ...data, india: data.india.filter((q: {symbol?: string}) => q?.symbol) });
        setNow(Date.now());
      }
    }).catch(() => { if (active) setMarketUnavailable(true); });
    const movers = load("/api/market/movers").then(data => {
      if (!Array.isArray(data.gainers) || !Array.isArray(data.losers)) throw new Error("Missing movers");
      if (active) setMarketMovers(data);
    }).catch(() => { if (active) setMoversUnavailable(true); });
    void Promise.all([quotes, movers]).finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [attempt]);

  return (
    <main className="min-h-screen bg-black text-white">
      <section className="research-hero px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="mx-auto max-w-[1016px]">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">India &amp; US markets</p>
              <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">Market overview</h1>
            </div>
            <AgentHome />
          </div>
          <SearchBox variant="hero" />
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="mr-1 text-gray-400">Quick links</span>
            {["RELIANCE", "TCS", "AAPL", "NVDA", "TSLA"].map(item => (
              <Link prefetch={false} key={item} href={`/stock/${item}`} className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 font-medium text-gray-200 hover:border-emerald-400 hover:text-emerald-300">{item}</Link>
            ))}
          </div>
        </div>
      </section>

{/* Market Indices */}
<IndicesBar />

{/* The rest of the page sits in one centred shell so every section lines up
    with the portfolio and stock pages instead of running the full window. */}
<div className="mx-auto w-full max-w-[1080px] px-4 pb-24 sm:px-6 lg:px-8">

{/* Recently Viewed: live prices, Groww-style row. */}
<RecentlyViewed className="mt-4" />

{(marketUnavailable || moversUnavailable) && (
  <div role="status" className="mt-5 flex items-center justify-between gap-4 rounded-xl border border-amber-400/25 bg-amber-400/5 p-4 text-sm text-amber-100">
    Some market data could not load.
    <button className="rounded-lg border border-amber-200/40 px-4 py-2" onClick={() => {
      setMarketUnavailable(false);
      setMoversUnavailable(false);
      setAttempt(n => n + 1);
    }}>Retry</button>
  </div>
)}
{marketData?.india?.length ? (
  <section className="mt-8">
    <h2 className="mb-4 text-2xl font-semibold tracking-tight">Indian stocks</h2>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {marketData.india.map(quote => (
        <QuoteCard key={quote.symbol} label={quote.symbol.replace(/\.NS$/, "")} symbol={quote.symbol} quote={quote} currency="₹" loading={false} now={now} calendar={calendar} />
      ))}
    </div>
  </section>
) : null}
{/* US Markets */}
<section className="mt-9">
  <h2 className="text-[22px] sm:text-[26px] font-bold tracking-tight mb-5">
    US Markets
  </h2>

  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">

    <QuoteCard
      label="Apple"
      symbol="AAPL"
      quote={marketData?.us?.apple ?? null}
      loading={!marketUnavailable && marketData === null}
      now={now}
      calendar={calendar}
    />

    <QuoteCard
      label="Microsoft"
      symbol="MSFT"
      quote={marketData?.us?.microsoft ?? null}
      loading={!marketUnavailable && marketData === null}
      now={now}
      calendar={calendar}
    />

    <QuoteCard
      label="Tesla"
      symbol="TSLA"
      quote={marketData?.us?.tesla ?? null}
      loading={!marketUnavailable && marketData === null}
      now={now}
      calendar={calendar}
    />

    <QuoteCard
      label="NVIDIA"
      symbol="NVDA"
      quote={marketData?.us?.nvidia ?? null}
      loading={!marketUnavailable && marketData === null}
      now={now}
      calendar={calendar}
    />

  </div>
</section>
{/* Market Movers */}
<section className="mt-9">
  <h2 className="text-[22px] sm:text-[26px] font-bold tracking-tight mb-5">
    Market Movers
  </h2>

  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">

    {/* Top Gainers */}
    <div className="rounded-2xl border border-[#222] bg-[#111] p-5 sm:p-6">
      <h3 className="text-[15px] font-semibold uppercase tracking-[0.06em] text-[#4ade80] mb-4">
        Top Gainers
      </h3>

      {/* Unavailable is checked first: it is the only state that is neither
          "still loading" nor "loaded and empty". */}
      {moversUnavailable ? (
        <UnavailableNote>
          Nifty 50 movers are unavailable right now.
        </UnavailableNote>
      ) : marketMovers === null ? (
        <ListSkeleton />
      ) : (marketMovers.gainers?.length ?? 0) > 0 ? (
        <div className="space-y-3">
          {marketMovers.gainers?.map((stock) => (
            <MoveRow
              key={stock.symbol}
              symbol={stock.symbol}
              price={stock.price}
              changePercent={stock.changePercent}
              tone="up"
            />
          ))}
        </div>
      ) : (
        <EmptyNote>
          No advancing Nifty 50 stocks right now.
        </EmptyNote>
      )}
    </div>

    {/* Top Losers */}
    <div className="rounded-2xl border border-[#222] bg-[#111] p-5 sm:p-6">
      <h3 className="text-[15px] font-semibold uppercase tracking-[0.06em] text-[#f87171] mb-4">
        Top Losers
      </h3>

      {/* Same precedence as Top Gainers. One request feeds both cards, so the
          two are always in the same state. */}
      {moversUnavailable ? (
        <UnavailableNote>
          Nifty 50 movers are unavailable right now.
        </UnavailableNote>
      ) : marketMovers === null ? (
        <ListSkeleton />
      ) : (marketMovers.losers?.length ?? 0) > 0 ? (
        <div className="space-y-3">
          {marketMovers.losers?.map((stock) => (
            <MoveRow
              key={stock.symbol}
              symbol={stock.symbol}
              price={stock.price}
              changePercent={stock.changePercent}
              tone="down"
            />
          ))}
        </div>
      ) : (
        <EmptyNote>
          No declining Nifty 50 stocks right now.
        </EmptyNote>
      )}
    </div>

  </div>
</section>
{/* Latest News */}
<section className="mt-9">
  <h2 className="text-[22px] sm:text-[26px] font-bold tracking-tight mb-5">
    📰 Latest News
  </h2>

  <HomeNews />
</section>

{/* Explore */}
<section className="mt-9">
  <h2 className="text-[22px] sm:text-[26px] font-bold tracking-tight mb-5">
    Explore StockSphere
  </h2>

  <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
    {FEATURES.map((feature) => (
      <li key={feature.href}>
        <Link
          href={feature.href}
          className="block h-full rounded-2xl border border-[#222] bg-[#111] p-4 transition-colors hover:border-green-500/50 hover:bg-[#141414] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40 sm:p-5"
        >
          <span aria-hidden="true" className="text-xl">{feature.icon}</span>
          <p className="mt-2 font-bold">{feature.title}</p>
          <p className="mt-1 text-[13px] text-[#888]">{feature.text}</p>
        </Link>
      </li>
    ))}
  </ul>
</section>

<HomeStats />

</div>

    </main>
  );
}