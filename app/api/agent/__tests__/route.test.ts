import { test } from "node:test";
import assert from "node:assert/strict";

import type { AgentAccess, SlotResult } from "@/lib/agent/access";
import type { runAgent } from "@/lib/agent/orchestrator";
import { POST } from "../route";

const TOKEN = "good-token";

function makeRequest(body: unknown, token: string | null = TOKEN): Request {
  return new Request("http://localhost/api/agent", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/** Accepts TOKEN as user-1 and allows every request unless told otherwise. */
function fakeAccess(slot: () => SlotResult = () => ({ ok: true, shared: true })) {
  const calls: string[] = [];
  const access: AgentAccess = {
    async verifyToken(token) {
      return token === TOKEN ? "user-1" : null;
    },
    async takeSlot(userId) {
      calls.push(userId);
      return slot();
    },
  };
  return { access, calls };
}

let counter = 0;
const fakeRun = (async (input) => ({
  answer: `answer ${++counter}`,
  conversationId: input.conversationId ?? "c1",
  toolCalls: [],
  sources: [],
  warnings: [],
})) as typeof runAgent;

test("a request with no token is refused with 401 SIGNED_OUT", async () => {
  const { access, calls } = fakeAccess();
  const response = await POST(makeRequest({ message: "hi" }, null), undefined, access, fakeRun);
  assert.equal(response.status, 401);
  assert.equal((await response.json()).code, "SIGNED_OUT");
  assert.equal(calls.length, 0);
});

test("an invalid token is refused with 401 SIGNED_OUT", async () => {
  const { access } = fakeAccess();
  const response = await POST(makeRequest({ message: "hi" }, "forged"), undefined, access, fakeRun);
  assert.equal(response.status, 401);
});

test("invalid JSON is 400 INVALID_REQUEST and uses no quota", async () => {
  const { access, calls } = fakeAccess();
  const response = await POST(makeRequest("{not json"), undefined, access, fakeRun);
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "INVALID_REQUEST");
  assert.equal(calls.length, 0);
});

test("oversized bodies are 413 and never use AI quota", async () => {
  const { access, calls } = fakeAccess();
  const response = await POST(makeRequest({ message: "test", extra: "x".repeat(97 * 1024) }), undefined, access, fakeRun);
  assert.equal(response.status, 413);
  assert.equal((await response.json()).code, "INVALID_REQUEST");
  assert.equal(calls.length, 0);
});

test("AI responses are explicitly private and not cacheable", async () => {
  const { access } = fakeAccess();
  for (const token of [null, TOKEN]) {
    const response = await POST(makeRequest({ message: "private response cache header test" }, token), undefined, access, fakeRun);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  }
});

test("a missing or over-long message, or a bad history role, is 400", async () => {
  const { access } = fakeAccess();
  for (const body of [{}, { message: "a".repeat(1000) }, { message: "hi", history: [{ role: "system", content: "x" }] }]) {
    const response = await POST(makeRequest(body), undefined, access, fakeRun);
    assert.equal(response.status, 400);
  }
});

test("a signed-in member gets an answer and one slot is taken for their account", async () => {
  const { access, calls } = fakeAccess();
  const response = await POST(makeRequest({ message: "route test unique question 1" }), undefined, access, fakeRun);
  assert.equal(response.status, 200);
  assert.match((await response.json()).answer, /^answer/);
  assert.deepEqual(calls, ["user-1"]);
});

test("over the limit is 429 RATE_LIMITED with Retry-After, and the agent isn't run", async () => {
  const { access } = fakeAccess(() => ({ ok: false, window: "day", retryAfterSeconds: 3600, shared: true }));
  let ran = false;
  const run = (async (input: Parameters<typeof runAgent>[0]) => {
    ran = true;
    return fakeRun(input);
  }) as typeof runAgent;
  const response = await POST(makeRequest({ message: "route test unique question 2" }), undefined, access, run);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "3600");
  const json = await response.json();
  assert.equal(json.code, "RATE_LIMITED");
  assert.match(json.error, /today/);
  assert.equal(ran, false);
});

test("a cached repeat of a stand-alone question doesn't use quota", async () => {
  const { access, calls } = fakeAccess();
  const message = "route test cached question";
  const first = await POST(makeRequest({ message }), undefined, access, fakeRun);
  const second = await POST(makeRequest({ message }), undefined, access, fakeRun);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal((await second.json()).answer, (await first.json()).answer);
  assert.equal(calls.length, 1);
});

// --- research workflows -------------------------------------------------

import type { runDefaultWorkflow } from "@/lib/agent/workflows";

function fakeWorkflow(answerFor: (userId: string) => string | null) {
  const calls: { type: string; userId: string }[] = [];
  const impl = (async (workflow, _question, ctx) => {
    calls.push({ type: workflow.type, userId: ctx.userId });
    const answer = answerFor(ctx.userId);
    return answer === null ? null : { answer, toolCalls: [], sources: [], warnings: [], conversationId: "w" };
  }) as typeof runDefaultWorkflow;
  return { impl, calls };
}

test("cache distinguishes opposite financial questions and creates a fresh conversation on repeat", async () => {
  const { access, calls } = fakeAccess();
  const question = "route cache regression: P/E < 15";
  const a = await (await POST(makeRequest({ message: question }), undefined, access, fakeRun)).json();
  const b = await (await POST(makeRequest({ message: "route cache regression: P/E > 15" }), undefined, access, fakeRun)).json();
  const repeated = await (await POST(makeRequest({ message: question }), undefined, access, fakeRun)).json();
  assert.notEqual(a.answer, b.answer);
  assert.equal(repeated.answer, a.answer);
  assert.notEqual(repeated.conversationId, a.conversationId);
  assert.equal(calls.length, 2);
});

test("explicit workflow targets and verified users cannot collide in the cache", async () => {
  const wf = fakeWorkflow((id) => `research for ${id}`);
  const access: AgentAccess = {
    verifyToken: async (token) => token,
    takeSlot: async () => ({ ok: true, shared: true }),
  };
  const message = "explicit cache target regression";
  const ask = (query: string, token: string) => POST(makeRequest({ message, workflow: { type: "research", query } }, token), undefined, access, fakeRun, wf.impl);
  await ask("TCS", "cache-user-a");
  await ask("INFY", "cache-user-a");
  const b = await (await ask("TCS", "cache-user-b")).json();
  await ask("TCS", "cache-user-a");
  assert.equal(b.answer, "research for cache-user-b");
  assert.equal(wf.calls.length, 3);
});

test("a research question runs as a workflow for the verified account", async () => {
  const { access } = fakeAccess();
  const wf = fakeWorkflow(() => "research note");
  const response = await POST(makeRequest({ message: "Research TCS for the route test" }), undefined, access, fakeRun, wf.impl);
  assert.equal((await response.json()).answer, "research note");
  assert.deepEqual(wf.calls, [{ type: "research", userId: "user-1" }]);
});

test("a workflow that can't identify the company falls back to the tool loop", async () => {
  const { access } = fakeAccess();
  const wf = fakeWorkflow(() => null);
  const response = await POST(makeRequest({ message: "Research zzqx route fallback" }), undefined, access, fakeRun, wf.impl);
  assert.match((await response.json()).answer, /^answer/);
});

test("portfolio answers are never served from or stored in the shared cache", async () => {
  const wf = fakeWorkflow((userId) => `portfolio of ${userId}`);
  const tokens: Record<string, string> = { "tok-a": "user-a", "tok-b": "user-b" };
  const access: AgentAccess = { verifyToken: async (t) => tokens[t] ?? null, takeSlot: async () => ({ ok: true, shared: true }) };

  const a = await POST(makeRequest({ message: "Analyze my portfolio", portfolioConsent: true }, "tok-a"), undefined, access, fakeRun, wf.impl);
  const b = await POST(makeRequest({ message: "Analyze my portfolio", portfolioConsent: true }, "tok-b"), undefined, access, fakeRun, wf.impl);
  assert.equal((await a.json()).answer, "portfolio of user-a");
  assert.equal((await b.json()).answer, "portfolio of user-b");
  assert.deepEqual(wf.calls.map((c) => c.userId), ["user-a", "user-b"]);
});

test("a portfolio review reads nothing and calls no AI until the member has agreed", async () => {
  const { access, calls } = fakeAccess();
  const wf = fakeWorkflow(() => "your portfolio");
  let ran = false;
  const run = (async (input: Parameters<typeof fakeRun>[0]) => { ran = true; return fakeRun(input); }) as typeof fakeRun;

  // Typed, chosen in the UI, or with consent spelled any way but true: the notice, and nothing else happens.
  for (const body of [
    { message: "Analyze my portfolio" },
    { message: "x", workflow: { type: "portfolio" } },
    { message: "Analyze my portfolio", portfolioConsent: false },
  ]) {
    const json = await (await POST(makeRequest(body), undefined, access, run, wf.impl)).json();
    assert.equal(json.needsConsent, "portfolio");
    assert.match(json.answer, /sends your holdings .* to our AI provider/);
    assert.match(json.answer, /Nothing is sent unless you allow it/);
  }
  assert.equal((await POST(makeRequest({ message: "Analyze my portfolio", portfolioConsent: "yes" }), undefined, access, run, wf.impl)).status, 400);
  assert.deepEqual(wf.calls, []);
  assert.equal(ran, false);
  assert.equal(calls.length, 0); // no allowance used

  // With consent it runs, for the verified account.
  const allowed = await (await POST(makeRequest({ message: "Analyze my portfolio", portfolioConsent: true }), undefined, access, run, wf.impl)).json();
  assert.equal(allowed.answer, "your portfolio");
  assert.equal(allowed.needsConsent, undefined);
  assert.deepEqual(wf.calls, [{ type: "portfolio", userId: "user-1" }]);

  // Other questions never need it.
  const research = await (await POST(makeRequest({ message: "Research TCS for the consent test" }), undefined, access, run, wf.impl)).json();
  assert.equal(research.needsConsent, undefined);
});

test("an explicit workflow is validated, and the body can't choose whose data is read", async () => {
  const { access } = fakeAccess();
  const wf = fakeWorkflow((userId) => `for ${userId}`);
  const bad = await POST(makeRequest({ message: "x", workflow: { type: "compare", queries: ["TCS"] } }), undefined, access, fakeRun, wf.impl);
  assert.equal(bad.status, 400);
  const unknown = await POST(makeRequest({ message: "x", workflow: { type: "run_sql", query: "drop table" } }), undefined, access, fakeRun, wf.impl);
  assert.equal(unknown.status, 400);
  const sneaky = await POST(makeRequest({ message: "my portfolio please", workflow: { type: "portfolio" }, portfolioConsent: true, userId: "victim" }), undefined, access, fakeRun, wf.impl);
  assert.equal((await sneaky.json()).answer, "for user-1");
});

test("an 'open X' request is answered with a link and doesn't use the member's allowance", async () => {
  const { access, calls } = fakeAccess();
  const navigate = async () => ({ answer: "Here's the Heatmap page.", toolCalls: [], sources: [], warnings: [], conversationId: "n", links: [{ label: "Open Heatmap", href: "/heatmap", kind: "internal" as const, primary: true }] });
  let ran = false;
  const run = (async (input: Parameters<typeof fakeRun>[0]) => { ran = true; return fakeRun(input); }) as typeof fakeRun;
  const response = await POST(makeRequest({ message: "Open heatmap" }), undefined, access, run, undefined, navigate);
  const json = await response.json();
  assert.equal(json.links[0].href, "/heatmap");
  assert.equal(calls.length, 0);
  assert.equal(ran, false);
});

test("Zod migration preserves request boundaries, trimming and history", async () => {
  const { access, calls } = fakeAccess();
  const history = Array.from({ length: 20 }, (_, i) => ({
    role: i % 2 === 0 ? "user" as const : "assistant" as const,
    content: "  " + "a".repeat(500) + "  ",
  }));
  const run: typeof runAgent = async (input) => {
    assert.equal(input.message, "b".repeat(500));
    assert.equal(input.conversationId, "c".repeat(100));
    assert.equal(input.history?.length, 20);
    assert.equal(input.history?.[0].content, "a".repeat(500));
    return fakeRun(input);
  };
  const response = await POST(makeRequest({
    message: "  " + "b".repeat(500) + " ",
    conversationId: " " + "c".repeat(100) + " ",
    history,
  }), undefined, access, run);
  assert.equal(response.status, 200);
  assert.deepEqual(calls, ["user-1"]);
});

test("Zod migration rejects invalid nested requests before taking an AI slot", async () => {
  const { access, calls } = fakeAccess();
  const run: typeof runAgent = async () => { throw new Error("Unexpected model call"); };
  for (const invalid of [
    { message: " " },
    { message: "x".repeat(501) },
    { message: 123 },
    { conversationId: "x".repeat(101) },
    { history: Array.from({ length: 21 }, () => ({ role: "user", content: "x" })) },
    { history: [{ role: "tool", content: "x" }] },
    { history: [{ role: "assistant", content: " " }] },
    { workflow: { type: "research", query: "x".repeat(61) } },
    { workflow: { type: "compare", queries: ["A", "B", "C", "D"] } },
    { workflow: { type: "compare", queries: ["A", 2] } },
    { portfolioConsent: "true" },
  ]) {
    const response = await POST(makeRequest({ message: "Zod compatibility test", ...invalid }), undefined, access, run);
    assert.equal(response.status, 400, JSON.stringify(invalid));
    assert.equal((await response.json()).code, "INVALID_REQUEST");
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  }
  assert.equal(calls.length, 0);
});

test("watchlist scope is distinct, including in ongoing conversations, and not cached", async () => {
  const { access, calls } = fakeAccess();
  const wf = fakeWorkflow(userId => "watchlist for " + userId);
  const history = [{role: "user", content: "What is PE?"}];
  for (const body of [
    {message:"Brief me on my watchlist", history},
    {message:"Brief me on my watchlist", portfolioConsent:true},
    {message:"x", workflow:{type:"watchlist"}, watchlistConsent:false},
  ]) {
    const res = await POST(makeRequest(body), undefined, access, fakeRun, wf.impl);
    assert.equal((await res.json()).needsConsent, "watchlist");
    assert.equal(res.headers.get("Cache-Control"), "private, no-store");
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(wf.calls, []);
  for (let i=0; i<2; i++) {
    const res = await POST(makeRequest({message:"Brief me on my watchlist", watchlistConsent:true, userId:"victim"}), undefined, access, fakeRun, wf.impl);
    const json = await res.json();
    assert.equal(json.answer, "watchlist for user-1");
    assert.equal(json.personalContext, "watchlist");
  }
  assert.deepEqual(wf.calls, [{type:"watchlist", userId:"user-1"},{type:"watchlist", userId:"user-1"}]);
  assert.equal(calls.length, 2);
});

test("portfolio requires its own consent even with watchlist approval and history", async () => {
  const { access, calls } = fakeAccess();
  const wf = fakeWorkflow(() => "portfolio");
  const res = await POST(makeRequest({message:"Analyze my portfolio", watchlistConsent:true, history:[{role:"user",content:"Hello"}]}), undefined, access, fakeRun, wf.impl);
  assert.equal((await res.json()).needsConsent, "portfolio");
  assert.deepEqual(wf.calls, []);
  assert.deepEqual(calls, []);
});

test("private workflow failure does not replay conversation into generic model", async () => {
  const { access } = fakeAccess();
  const wf = fakeWorkflow(() => null);
  let ran = false;
  const run = (async (input: Parameters<typeof fakeRun>[0]) => { ran = true; return fakeRun(input); }) as typeof fakeRun;
  const res = await POST(makeRequest({message:"Brief me on my watchlist", watchlistConsent:true, history:[{role:"assistant",content:"private previous holdings"}]}), undefined, access, run, wf.impl);
  assert.equal((await res.json()).personalContext, "watchlist");
  assert.equal(ran, false);
});
