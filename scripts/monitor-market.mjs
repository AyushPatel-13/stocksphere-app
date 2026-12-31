import { setTimeout as sleep } from "node:timers/promises";
const base = "https://stocksphere-theta.vercel.app";
const attempts = 3;
// Only read public endpoints; no credentials, price data, or raw provider errors are logged.
async function read(path) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(20_000), cache: "no-store" });
  return { status: response.status, body: await response.json() };
}
function positive(q) { return typeof q?.price === "number" && Number.isFinite(q.price) && q.price > 0; }
async function check() {
  const [health, overview] = await Promise.all([read("/api/health"), read("/api/market")]);
  const h = health.body;
  const o = overview.body;
  const indian = Array.isArray(o.india) ? new Set(o.india.filter(positive).map(q => q.symbol)).size : 0;
  const us = Object.values(o.us ?? {}).filter(positive).length;
  const token = h.upstox?.status === "ok";
  const search = h.equityProbe?.search === "ok";
  const fullQuote = h.equityProbe?.quote === "ok";
  const checks = { token, search, fullQuote, overview: overview.status === 200 && o.success === true, indiaCoverage: indian >= 4, usCoverage: us === 4 };
  return { checks, indian, us, healthy: Object.values(checks).every(Boolean) };
}
let result;
for (let attempt = 1; attempt <= attempts; attempt++) {
  try {
    result = await check();
    console.log(JSON.stringify({ attempt, ...result }));
    if (result.healthy) break;
  } catch {
    console.log(JSON.stringify({ attempt, error: "Public endpoint did not return a readable response" }));
    result = undefined;
  }
  if (attempt < attempts) await sleep(30_000);
}
if (!result?.healthy) {
  console.error("::error::Market monitoring failed after three attempts. Check the equity probe and market overview in the job log.");
  process.exitCode = 1;
}
