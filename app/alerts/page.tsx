"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import AuthGuard from "@/components/AuthGuard";
import AlertExplanation from "@/components/Alerts/AlertExplanation";
import { StockAvatar } from "@/components/Markets/StockBits";
import SearchBox from "@/components/Search/SearchBox";
import { PageHeader, PageShell, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui/Page";
import {
  DEFAULT_PREFERENCES,
  createAlert,
  deleteAlert,
  listAlerts,
  listNotifications,
  loadPreferences,
  markAllRead,
  savePreferences,
  setAlertStatus,
  smartAlertsAvailable,
  type AppNotification,
  type Preferences,
  type PriceAlert,
} from "@/lib/alerts/client";
import {
  ALERT_CONDITIONS,
  MAX_ACTIVE_ALERTS,
  checkAlertInput,
  conditionInfo,
  describeAlert,
  type AlertAssetType,
  type AlertCondition,
} from "@/lib/alerts/rules";
import { alertTemplates, alertPreview, availableAlertCondition, isDuplicateAlert, observedPrice } from "@/lib/alerts/templates";
import { canonicalStockSymbol } from "@/lib/search/canonical";
import { isValidSymbol } from "@/lib/validation/symbol";
import type { SearchResult } from "@/lib/search/instruments";

/**
 * Price alerts, the member's notifications and their preferences.
 *
 * Alerts are checked on the server by a scheduled job against the same
 * (possibly delayed) prices the charts use; a triggered alert sends an in-app
 * notification. Email and push aren't wired yet.
 */

type Picked = { assetType: AlertAssetType; symbol: string; name: string; price: number | null; observation?: NonNullable<ReturnType<typeof observedPrice>> | null };

/** An IPO that can still be alerted on, from the IPO board. */
type IpoChoice = { symbol: string; name: string; section: "open" | "upcoming" | "closed"; openDate: string };

async function loadIpoChoices(): Promise<IpoChoice[] | null> {
  try {
    const data = await (await fetch("/api/ipo")).json();
    if (!data?.success || !Array.isArray(data.ipos)) return null;
    return (data.ipos as { symbol: string | null; name: string; section: IpoChoice["section"]; listingState: string | null; openDate: string }[])
      .filter((row) => row.symbol && row.listingState !== "listed")
      .map((row) => ({ symbol: row.symbol!.toUpperCase(), name: row.name, section: row.section, openDate: row.openDate }));
  } catch {
    return null;
  }
}

function assetTypeOf(result: SearchResult): AlertAssetType | null {
  return result.type === "stock" || result.type === "etf" || result.type === "index" || result.type === "crypto" ? result.type : null;
}

async function currentPrice(assetType: AlertAssetType, symbol: string): Promise<ReturnType<typeof observedPrice>> {
  try {
    const params = new URLSearchParams({ type: assetType, symbol, range: "1d" });
    const data = await (await fetch(`/api/history?${params.toString()}`)).json();
    return data?.success ? observedPrice(data.candles?.at(-1), data.source, Date.now()) : null;
  } catch {
    return null;
  }
}

function NotSetUp({ what }: { what: string }) {
  return (
    <div className="rounded-2xl border border-[#222] bg-[#111] px-6 py-10 text-center">
      <p className="text-2xl" aria-hidden="true">🔔</p>
      <p className="mt-3 font-semibold">{what} are launching soon</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-[#888]">They switch on once the alerts database update is applied.</p>
    </div>
  );
}

function NewAlertForm({ activeCount, existing, ready, onCreated }: { activeCount: number; existing: PriceAlert[]; ready: boolean; onCreated: (alert: PriceAlert) => void }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [condition, setCondition] = useState<AlertCondition>("above");
  const [threshold, setThreshold] = useState("");
  const [note, setNote] = useState("");
  const [repeat, setRepeat] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [smart, setSmart] = useState(false);
  const [mode, setMode] = useState<"market" | "ipo">("market");
  const [ipos, setIpos] = useState<IpoChoice[] | "error" | null>(null);

  const info = conditionInfo(condition);
  const unit = info.unit;
  const offered = ALERT_CONDITIONS.filter((c) =>
    mode === "ipo" ? availableAlertCondition(c.id, "ipo", smart) :
    picked ? availableAlertCondition(c.id, picked.assetType, smart, picked.symbol) :
    (smart || !c.smart) && !c.assets.includes("ipo")
  );
  const draft = picked ? { assetType: picked.assetType, symbol: picked.symbol, condition, threshold, note, repeatMode: repeat ? "every_session" : "once", currentPrice: picked.price } : null;
  const preview = draft ? alertPreview(draft) : null;
  // "IPO opens" makes sense only for an issue that hasn't opened yet.
  const ipoOptions = Array.isArray(ipos) ? ipos.filter((ipo) => condition !== "ipo_open" || ipo.section === "upcoming") : [];

  useEffect(() => {
    let cancelled = false;
    smartAlertsAvailable().then((available) => {
      if (!cancelled) setSmart(available);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function switchMode(next: "market" | "ipo") {
    setMode(next);
    setPicked(null);
    setError(null);
    setCondition(next === "ipo" ? "ipo_open" : "above");
    setThreshold("");
    setRepeat(false);
    if (next === "ipo" && ipos === null) {
      loadIpoChoices().then((list) => setIpos(list ?? "error"));
    }
  }

  // Arriving from a stock page (/alerts?type=stock&symbol=TCS) starts the form
  // on that instrument. The symbol is validated here and again on save.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const symbol = (params.get("symbol") ?? "").trim().toUpperCase();
    const type = params.get("type") ?? "stock";
    if (!isValidSymbol(symbol) || !["stock", "etf", "index", "crypto"].includes(type)) return;
    const assetType = type as AlertAssetType;
    let cancelled = false;
    const start = setTimeout(() => {
      setPicked({ assetType, symbol, name: symbol, price: null });
      currentPrice(assetType, symbol).then((observation) => {
        if (!cancelled) setPicked((current) => (current && current.symbol === symbol && current.assetType === assetType ? { ...current, price: observation?.price ?? null, observation } : current));
      });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(start);
    };
  }, []);

  async function pick(result: SearchResult) {
    const assetType = assetTypeOf(result);
    if (!assetType) {
      setError("Alerts work for stocks, ETFs, indices and crypto.");
      return;
    }
    const symbol = assetType === "stock" || assetType === "etf" ? canonicalStockSymbol(result.symbol, result.market) : result.symbol.toUpperCase();
    setPicked({ assetType, symbol, name: result.name, price: null });
    setError(null);
    if (!availableAlertCondition(condition, assetType, smart, symbol)) {
      setCondition("above");
      setThreshold("");
      setRepeat(false);
    }
    const observation = await currentPrice(assetType, symbol);
    setPicked((current) => (current && current.symbol === symbol && current.assetType === assetType ? { ...current, price: observation?.price ?? null, observation } : current));
  }

  async function submit() {
    if (saving || !ready) return;
    if (!picked) {
      setError(mode === "ipo" ? "Pick an IPO first." : "Pick a stock, index or coin first.");
      return;
    }
    if (activeCount >= MAX_ACTIVE_ALERTS) {
      setError(`You can have up to ${MAX_ACTIVE_ALERTS} active alerts.`);
      return;
    }
    const check = checkAlertInput({
      assetType: picked.assetType,
      symbol: picked.symbol,
      condition,
      threshold,
      note,
      repeatMode: repeat ? "every_session" : "once",
      currentPrice: picked.price,
    });
    if (!check.ok) {
      setError(check.reason);
      return;
    }
    if (!availableAlertCondition(condition, picked.assetType, smart, picked.symbol)) {
      setError("Choose a supported condition for this instrument.");
      return;
    }
    if (isDuplicateAlert(check.value, existing)) {
      setError("An identical active alert already exists. Pause or delete it first.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      onCreated(await createAlert(check.value));
      setThreshold("");
      setNote("");
    } catch {
      setError("Couldn't save the alert. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="rounded-2xl border border-[#222] bg-[#111] p-5"
    >
      <p className="font-semibold">New alert</p>

      {smart && (
        <div role="tablist" aria-label="What to watch" className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-[#222] bg-[#0d0d0d] p-1 text-sm">
          {(["market", "ipo"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => switchMode(m)}
              className={`rounded-lg px-3 py-1.5 ${mode === m ? "bg-[#1d1d1d] font-semibold text-white" : "text-[#888] hover:text-white"}`}
            >
              {m === "market" ? "Stock, index or coin" : "IPO"}
            </button>
          ))}
        </div>
      )}

      {mode === "market" ? (
        <div className="mt-3">
          <SearchBox variant="compact" inputId="alert-search" placeholder="Search a stock, index or coin…" filterTypes={["stock", "etf", "index", "crypto"]} onSelect={pick} />
        </div>
      ) : (
        <label className="mt-3 block">
          <span className="mb-1.5 block text-xs font-medium text-[#888]">IPO</span>
          {ipos === null ? (
            <div className="h-10 animate-pulse rounded-lg bg-[#151515]" />
          ) : ipos === "error" ? (
            <p className="text-sm text-[#888]">The IPO list couldn&apos;t be loaded right now.</p>
          ) : ipoOptions.length === 0 ? (
            <p className="text-sm text-[#888]">{condition === "ipo_open" ? "No upcoming IPOs to watch right now." : "No IPOs waiting to list right now."}</p>
          ) : (
            <select
              value={picked?.symbol ?? ""}
              onChange={(e) => {
                const ipo = ipoOptions.find((i) => i.symbol === e.target.value);
                setPicked(ipo ? { assetType: "ipo", symbol: ipo.symbol, name: ipo.name, price: null } : null);
              }}
              className={inputClass}
            >
              <option value="">Choose an IPO…</option>
              {ipoOptions.map((ipo) => (
                <option key={ipo.symbol} value={ipo.symbol}>
                  {ipo.name} · {ipo.section === "upcoming" ? `opens ${ipo.openDate}` : ipo.section === "open" ? "open now" : "closed, awaiting listing"}
                </option>
              ))}
            </select>
          )}
        </label>
      )}

      {picked && mode === "market" && (
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-[#222] bg-[#0d0d0d] px-3 py-2.5">
          <StockAvatar symbol={picked.symbol} size={30} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{picked.name}</p>
            <p className="text-xs text-[#888]">
              {picked.symbol} · {picked.price === null ? "reference price loading or unavailable" : `last observed ${picked.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`}
            </p>
            {picked.observation && <p className="text-[11px] text-[#888]">{picked.observation.source} chart · {new Date(picked.observation.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>}
          </div>
          <button type="button" onClick={() => setPicked(null)} className="text-xs text-[#888] hover:text-white" aria-label="Clear selection">
            ✕
          </button>
        </div>
      )}

      {mode === "market" && picked && (
        <fieldset className="mt-4 rounded-xl border border-[#26372c] bg-[#111a14] p-3">
          <legend className="px-1 text-xs font-semibold text-[#86efac]">Quick alert templates</legend>
          <p className="mb-2 text-xs text-[#aaa]">Editable examples. Nothing is saved until you create an alert.</p>
          <div className="flex flex-wrap gap-2">
            {alertTemplates(smart).map((template) => (
              <button key={template.condition} type="button" disabled={template.condition === "move_pct" && picked.price === null}
                className="rounded-lg border border-[#34483a] px-2.5 py-2 text-xs text-[#ddd] hover:border-[#86efac] disabled:opacity-40"
                onClick={() => { setCondition(template.condition); setThreshold(template.threshold); setRepeat(false); setError(null); }}>
                {template.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <label className="mt-3 block">
        <span className="mb-1.5 block text-xs font-medium text-[#888]">Alert me when</span>
        <select
          value={condition}
          onChange={(e) => {
            setCondition(e.target.value as AlertCondition);
            setRepeat(false);
            setThreshold("");
            setError(null);
            if (mode === "ipo") setPicked(null);
          }}
          className={inputClass}
        >
          {offered.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        {condition === "fo_ban" && <span className="mt-1.5 block text-[11px] text-[#777]">NSE F&amp;O stocks only. Checked against NSE&apos;s daily ban file.</span>}
        {(condition === "high_52w" || condition === "low_52w") && (
          <span className="mt-1.5 block text-[11px] text-[#777]">Compared with the highest high or lowest low of the past year, before today.</span>
        )}
      </label>

      {unit !== "none" && (
        <label className="mt-3 block">
          <span className="mb-1.5 block text-xs font-medium text-[#888]">
            {unit === "percent" ? (condition === "move_pct" && picked?.price ? `Percent (from ${picked.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })})` : "Percent") : "Price"}
          </span>
          <input value={threshold} onChange={(e) => setThreshold(e.target.value)} inputMode="decimal" placeholder={unit === "percent" ? "e.g. 3" : "e.g. 2600"} className={inputClass} />
        </label>
      )}

      {smart && info.repeatable && (
        <label className="mt-3 flex items-center gap-2 text-sm text-[#ccc]">
          <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} className="h-4 w-4 accent-[#22c55e]" />
          Repeat every session (at most once a day)
        </label>
      )}

      <label className="mt-3 block">
        <span className="mb-1.5 block text-xs font-medium text-[#888]">Note (optional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder="Why this level?" className={inputClass} />
      </label>

      {preview && (
        <div className="mt-3 rounded-xl border border-[#333] bg-[#0d0d0d] p-3 text-xs" aria-live="polite">
          <p className="font-semibold text-[#86efac]">Rule preview</p>
          <p className="mt-1 break-words text-[#ddd]">{preview}</p>
          {condition === "move_pct" && <p className="mt-1 text-[#999]">Reference is the observed chart price above, not a guaranteed current quote.</p>}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-[#f87171]">
          {error}
        </p>
      )}

      <button type="submit" disabled={saving || !picked || !ready} className={`${primaryButtonClass} mt-4 w-full`}>
        {saving ? "Saving…" : "Create alert"}
      </button>
      {!ready && <p className="mt-2 text-xs text-[#999]">Your saved alerts must load before creating another.</p>}
      <p className="mt-2 text-[11px] text-[#666]">
        Checked on the scheduled server run, not tick by tick. Quotes can be delayed, and brief moves can be missed. In-app notifications only.
      </p>
      {!smart && <p className="mt-1 text-[11px] text-[#666]">52-week highs, F&amp;O ban and IPO alerts switch on after the next database update.</p>}
    </form>
  );
}

function PreferencesCard() {
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "not-set-up" | "saved" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    loadPreferences()
      .then((result) => {
        if (cancelled) return;
        if (result.status === "ready") {
          setPrefs(result.value);
          setState("ready");
        } else setState("not-set-up");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function update(next: Preferences) {
    setPrefs(next);
    try {
      await savePreferences(next);
      setState("saved");
    } catch {
      setState("error");
    }
  }

  if (state === "not-set-up") return null;
  const value = prefs ?? DEFAULT_PREFERENCES;

  return (
    <section className="rounded-2xl border border-[#222] bg-[#111] p-5">
      <p className="font-semibold">Preferences</p>
      <div className="mt-3 space-y-3 text-sm">
        <label className="flex items-center justify-between gap-3">
          <span className="text-[#ccc]">Default news region</span>
          <select
            value={value.newsRegion}
            disabled={state === "loading"}
            onChange={(e) => update({ ...value, newsRegion: e.target.value as Preferences["newsRegion"] })}
            className="rounded-lg border border-[#2a2a2a] bg-black px-2 py-1.5"
          >
            <option value="india">India</option>
            <option value="us">US</option>
          </select>
        </label>
        <label className="flex items-center justify-between gap-3">
          <span className="text-[#ccc]">Crypto prices in</span>
          <select
            value={value.cryptoCurrency}
            disabled={state === "loading"}
            onChange={(e) => update({ ...value, cryptoCurrency: e.target.value as Preferences["cryptoCurrency"] })}
            className="rounded-lg border border-[#2a2a2a] bg-black px-2 py-1.5"
          >
            <option value="INR">₹ INR</option>
            <option value="USD">$ USD</option>
          </select>
        </label>
        <label className="flex items-center justify-between gap-3">
          <span className="text-[#ccc]">Notify me when alerts trigger</span>
          <input
            type="checkbox"
            checked={value.alertNotifications}
            disabled={state === "loading"}
            onChange={(e) => update({ ...value, alertNotifications: e.target.checked })}
            className="h-4 w-4 accent-[#22c55e]"
          />
        </label>
      </div>
      {state === "saved" && <p className="mt-3 text-xs text-[#4ade80]">Saved.</p>}
      {state === "error" && <p className="mt-3 text-xs text-[#f87171]">Couldn&apos;t save. Please try again.</p>}
    </section>
  );
}

const shortTime = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function timeAgo(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

export default function AlertsPage() {
  const [explainedId, setExplainedId] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<PriceAlert[] | "not-set-up" | "error" | null>(null);
  const [notes, setNotes] = useState<{ items: AppNotification[]; at: number } | "not-set-up" | "error" | null>(null);

  useEffect(() => {
    let cancelled = false;
    listAlerts()
      .then((result) => {
        if (!cancelled) setAlerts(result.status === "ready" ? result.value : "not-set-up");
      })
      .catch(() => {
        if (!cancelled) setAlerts("error");
      });
    listNotifications()
      .then((result) => {
        if (!cancelled) setNotes(result.status === "ready" ? { items: result.value, at: Date.now() } : "not-set-up");
      })
      .catch(() => {
        if (!cancelled) setNotes("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const list = Array.isArray(alerts) ? alerts : [];
  const activeCount = list.filter((a) => a.status === "active").length;

  async function toggle(alert: PriceAlert) {
    const next = alert.status === "active" ? "paused" : "active";
    try {
      await setAlertStatus(alert.id, next);
      setAlerts(list.map((a) => (a.id === alert.id ? { ...a, status: next } : a)));
    } catch {
      setAlerts("error");
    }
  }

  async function remove(alert: PriceAlert) {
    try {
      await deleteAlert(alert.id);
      setAlerts(list.filter((a) => a.id !== alert.id));
    } catch {
      setAlerts("error");
    }
  }

  async function readAll() {
    if (!notes || typeof notes === "string") return;
    try {
      await markAllRead();
      const at = new Date().toISOString();
      setNotes({ ...notes, items: notes.items.map((n) => ({ ...n, readAt: n.readAt ?? at })) });
    } catch {
      setNotes("error");
    }
  }

  return (
    <AuthGuard>
      <PageShell>
        <PageHeader eyebrow="Alerts" title="Price alerts" description="Get a notification when a stock, index or coin reaches your level." />

        {alerts === "not-set-up" ? (
          <NotSetUp what="Price alerts" />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
            <aside className="space-y-6">
              <NewAlertForm activeCount={activeCount} existing={list} ready={Array.isArray(alerts)} onCreated={(alert) => setAlerts([alert, ...list])} />
              <PreferencesCard />
            </aside>

            <div className="min-w-0 space-y-6">
              <section className="overflow-hidden rounded-2xl border border-[#222] bg-[#111]">
                <div className="flex items-center justify-between border-b border-[#1d1d1d] px-5 py-3">
                  <p className="font-semibold">Your alerts</p>
                  <span className="text-xs text-[#777]">
                    {activeCount} active · max {MAX_ACTIVE_ALERTS}
                  </span>
                </div>
                {alerts === null && <div className="m-4 h-20 animate-pulse rounded-lg bg-[#151515]" />}
                {alerts === "error" && <p className="px-5 py-8 text-center text-sm text-[#888]">Alerts couldn&apos;t be loaded right now.</p>}
                {Array.isArray(alerts) && alerts.length === 0 && (
                  <p className="px-5 py-10 text-center text-sm text-[#888]">No alerts yet. Create one to get notified.</p>
                )}
                {Array.isArray(alerts) && alerts.length > 0 && (
                  <ul>
                    {alerts.map((alert) => (
                      <li key={alert.id} className="flex flex-wrap items-center gap-3 border-b border-[#1b1b1b] px-5 py-3.5 last:border-b-0">
                        <StockAvatar symbol={alert.symbol} size={32} />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold">{describeAlert(alert)}</p>
                          <p className="text-xs text-[#888]">
                            {alert.status === "triggered" && alert.triggeredAt
                              ? `Triggered ${shortTime(alert.triggeredAt)}${alert.triggeredValue !== null ? ` at ${alert.triggeredValue.toFixed(2)}` : ""}`
                              : alert.note ?? `Created ${new Date(alert.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`}
                            {alert.repeatMode === "every_session" && ` · Repeats every session${alert.lastFiredAt ? `, last ${shortTime(alert.lastFiredAt)}` : ""}`}
                          </p>
                        </div>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            alert.status === "active"
                              ? "border-[#22c55e]/40 bg-[#22c55e]/10 text-[#4ade80]"
                              : alert.status === "triggered"
                                ? "border-[#3b82f6]/40 bg-[#3b82f6]/10 text-[#93c5fd]"
                                : "border-[#444] bg-[#1a1a1a] text-[#999]"
                          }`}
                        >
                          {alert.status === "active" ? "Active" : alert.status === "triggered" ? "Triggered" : "Paused"}
                        </span>
                        {(alert.status === "triggered" || alert.lastFiredAt) && (
                          <button type="button" aria-expanded={explainedId === alert.id} onClick={() => setExplainedId(explainedId === alert.id ? null : alert.id)} className="rounded-lg border border-emerald-400/25 px-2.5 py-1 text-xs text-emerald-300 hover:bg-emerald-400/10">Explain firing</button>
                        )}
                        {alert.status !== "triggered" && (
                          <button type="button" onClick={() => toggle(alert)} className="rounded-lg px-2.5 py-1 text-xs text-[#ccc] hover:bg-[#1a1a1a]">
                            {alert.status === "active" ? "Pause" : "Resume"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => remove(alert)}
                          aria-label={`Delete alert: ${describeAlert(alert)}`}
                          className="rounded-lg px-2 py-1 text-xs text-[#888] hover:bg-[#2a1414] hover:text-[#f87171]"
                        >
                          Delete
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {explainedId && list.find(a => a.id === explainedId) && (
                  <AlertExplanation key={explainedId} alert={list.find(a => a.id === explainedId)!} onClose={() => setExplainedId(null)} />
                )}
              </section>

              <section id="notifications" className="overflow-hidden rounded-2xl border border-[#222] bg-[#111]">
                <div className="flex items-center justify-between border-b border-[#1d1d1d] px-5 py-3">
                  <p className="font-semibold">
                    Notifications{" "}
                    <Link href="/notifications" className="ml-2 text-xs font-normal text-[#4ade80] hover:underline">
                      See all →
                    </Link>
                  </p>
                  {notes && typeof notes !== "string" && notes.items.some((n) => !n.readAt) && (
                    <button type="button" onClick={readAll} className={secondaryButtonClass}>
                      Mark all read
                    </button>
                  )}
                </div>
                {notes === null && <div className="m-4 h-16 animate-pulse rounded-lg bg-[#151515]" />}
                {(notes === "error" || notes === "not-set-up") && (
                  <p className="px-5 py-8 text-center text-sm text-[#888]">Notifications couldn&apos;t be loaded right now.</p>
                )}
                {notes && typeof notes !== "string" && notes.items.length === 0 && (
                  <p className="px-5 py-8 text-center text-sm text-[#888]">Nothing yet. Triggered alerts show up here.</p>
                )}
                {notes && typeof notes !== "string" && notes.items.length > 0 && (
                  <ul>
                    {notes.items.map((n) => (
                      <li key={n.id} className={`border-b border-[#1b1b1b] last:border-b-0 ${n.readAt ? "" : "bg-[#22c55e]/[0.04]"}`}>
                        <Link href={n.link ?? "/alerts"} className="block px-5 py-3 hover:bg-[#151515]">
                          <p className="text-sm font-medium">
                            {!n.readAt && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[#22c55e]" aria-label="Unread" />}
                            {n.title}
                          </p>
                          {n.body && <p className="mt-0.5 text-xs text-[#888]">{n.body}</p>}
                          <p className="mt-0.5 text-[11px] text-[#666]">{timeAgo(n.createdAt, notes.at)}</p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}
      </PageShell>
    </AuthGuard>
  );
}
