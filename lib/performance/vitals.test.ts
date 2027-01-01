import assert from "node:assert/strict";
import test from "node:test";
import { parseVital, pageGroup } from "./vitals";
import { receiveVital } from "./ingestion";

const valid = { name: "LCP", value: 2311.4, page: "stock" };
const request = (body: string, headers: Record<string, string> = {}) => new Request("https://stock.example/api/performance", {
  method: "POST", body, headers: { origin: "https://stock.example", "content-type": "application/json", ...headers },
});
test("performance page labels never contain ticker, query or user information", () => {
  assert.equal(pageGroup("/stock/TCS.NS"), "stock");
  assert.equal(pageGroup("/profile/private-user"), "other");
  assert.equal(pageGroup("/"), "home");
  assert.equal(pageGroup("/research"), "research");
});
test("reports only accept supported metrics, labels and finite bounded values", () => {
  assert.deepEqual(parseVital(valid), { ...valid, value: 2311 });
  assert.deepEqual(parseVital({ name: "CLS", value: .12345, page: "home" }), { name: "CLS", value: .123, page: "home" });
  for (const bad of [{ ...valid, url: "secret" }, { ...valid, page: "/stock/TCS" }, { ...valid, name: "private" }, { ...valid, value: Infinity }, { ...valid, value: -1 }, { ...valid, value: "20" }, { ...valid, value: 300001 }, { ...valid, name: "CLS", value: 101 }, null, []]) assert.equal(parseVital(bad), null);
});
test("ingestion logs only normalized values and is explicitly opt-in", async () => {
  const logs: unknown[] = [];
  const options = { enabled: true, take: () => true, log: (value: unknown) => logs.push(value) };
  assert.equal((await receiveVital(request(JSON.stringify(valid)), { ...options, enabled: false })).status, 404);
  const response = await receiveVital(request(JSON.stringify(valid)), options);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(logs, [{ ...valid, value: 2311 }]);
});
test("ingestion rejects cross-origin, malformed, large, and rate-limited requests without logging", async () => {
  const options = { enabled: true, take: () => true, log: () => assert.fail("unexpected log") };
  for (const [req, status] of [
    [request(JSON.stringify(valid), { origin: "https://evil.example" }), 403],
    [request(JSON.stringify(valid), { "sec-fetch-site": "cross-site" }), 403],
    [request(JSON.stringify(valid), { "content-type": "text/plain" }), 415],
    [request("x".repeat(513)), 413],
    [request("{}", { "content-length": "9999" }), 413],
    [request("{broken"), 400],
    [request(JSON.stringify({ ...valid, user: "private" })), 400],
  ] as const) assert.equal((await receiveVital(req, options)).status, status);
  assert.equal((await receiveVital(request(JSON.stringify(valid)), { ...options, take: () => false })).status, 429);
});

test("routed origin works even when Next rewrites the internal URL", async () => {
  const req = new Request("http://localhost:3000/api/performance", { method: "POST",
    body: JSON.stringify(valid), headers: { host: "stock.example", "x-forwarded-proto": "https", origin: "https://stock.example", "content-type": "application/json" } });
  assert.equal((await receiveVital(req, { enabled: true, take: () => true, log: () => {} })).status, 204);
});
