import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequestCache } from "../../utils/requestCache";
import { fetchWithDeadline } from "../../utils/fetchDeadline";

test("concurrent cache misses share one upstream request, with expiry measured after completion", async () => {
  let time = 0;
  let calls = 0;
  let finish!: (value: number) => void;
  const cache = createRequestCache<number>({ ttlMs: 10, maxEntries: 2, maxPending: 2, cacheable: n => n > 0, now: () => time });
  const loader = () => { calls++; return new Promise<number>(resolve => { finish = resolve; }); };
  const first = cache.load("A", loader);
  const second = cache.load("A", loader);
  assert.equal(first, second);
  await Promise.resolve();
  assert.equal(calls, 1);
  time = 15;
  finish(10);
  assert.deepEqual(await Promise.all([first, second]), [10, 10]);
  time = 24;
  assert.equal(cache.get("A"), 10);
  time = 25;
  assert.equal(cache.get("A"), undefined);
});

test("failed and rejected requests are not cached; slots are released", async () => {
  const cache = createRequestCache<number>({ ttlMs: 10, maxEntries: 2, maxPending: 1, cacheable: n => n > 0 });
  assert.equal(await cache.load("A", async () => 0), 0);
  assert.equal(cache.get("A"), undefined);
  await assert.rejects(cache.load("A", async () => { throw new Error("failed"); })!, /failed/);
  assert.equal(await cache.load("A", async () => 7), 7);
  assert.equal(cache.get("A"), 7);
});

test("unique pending loads are bounded but duplicate callers can join; entry eviction is bounded", async () => {
  const cache = createRequestCache<number>({ ttlMs: 1000, maxEntries: 1, maxPending: 1, cacheable: n => n > 0 });
  const first = cache.load("A", async () => 1);
  assert.equal(cache.load("A", async () => 99), first);
  assert.equal(cache.load("B", async () => 2), null);
  await first;
  assert.equal(await cache.load("B", async () => 2), 2);
  assert.equal(cache.get("A"), undefined);
  assert.equal(cache.get("B"), 2);
});

test("fetch deadline aborts a stalled upstream request and preserves caller cancellation", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async (_input, init) => {
    const signal = init?.signal;
    return new Promise<Response>((_resolve, reject) => {
      if (!signal) return reject(new Error("missing signal"));
      if (signal.aborted) return reject(signal.reason);
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  }) as typeof fetch;
  try {
    await Promise.all([
      assert.rejects(fetchWithDeadline("https://example.invalid", undefined, 5), { name: "TimeoutError" }),
      new Promise(resolve => setTimeout(resolve, 20)),
    ]);
    const caller = new AbortController();
    const result = fetchWithDeadline("https://example.invalid", { signal: caller.signal });
    caller.abort();
    await assert.rejects(result, { name: "AbortError" });
  } finally { globalThis.fetch = original; }
});
