import { test } from "node:test";
import assert from "node:assert/strict";
import { executeWithTimeout, runAgent } from "../orchestrator";
import type { LLMCompletionResult } from "../types";

function fakeLLM(script: LLMCompletionResult[]) {
  let call = 0;
  return async () => {
    const result = script[call];
    call += 1;
    if (!result) {
      throw new Error("fakeLLM called more times than scripted");
    }
    return result;
  };
}

test("runAgent returns the LLM's direct answer when it calls no tools", async () => {
  const getChatCompletion = fakeLLM([{ content: "Hello!", toolCalls: null }]);

  const result = await runAgent({ message: "hi" }, { getChatCompletion });

  assert.equal(result.answer, "Hello!");
  assert.deepEqual(result.toolCalls, []);
  assert.deepEqual(result.sources, []);
  assert.deepEqual(result.warnings, []);
});

test("runAgent executes a requested tool and feeds the result back for a final answer", async () => {
  const getChatCompletion = fakeLLM([
    {
      content: null,
      toolCalls: [
        { id: "call_1", name: "resolve_symbol", arguments: JSON.stringify({ query: "tcs" }) },
      ],
    },
    { content: "TCS likely refers to Tata Consultancy Services.", toolCalls: null },
  ]);

  const result = await runAgent({ message: "what is tcs" }, { getChatCompletion });

  assert.equal(result.toolCalls.length, 1);
  assert.equal(result.toolCalls[0].tool, "resolve_symbol");
  assert.equal(result.toolCalls[0].ok, true);
  assert.equal(result.sources.length, 1);
  assert.equal(result.answer, "TCS likely refers to Tata Consultancy Services.");
});

test("runAgent records a warning and a failed trace entry for an unknown tool name", async () => {
  const getChatCompletion = fakeLLM([
    { content: null, toolCalls: [{ id: "call_1", name: "not_a_real_tool", arguments: "{}" }] },
    { content: "Done.", toolCalls: null },
  ]);

  const result = await runAgent({ message: "hi" }, { getChatCompletion });

  assert.equal(result.toolCalls[0].ok, false);
  assert.ok(result.warnings.some((w) => w.includes("unknown tool")));
});

test("runAgent records a warning for invalid tool arguments instead of throwing", async () => {
  const getChatCompletion = fakeLLM([
    {
      content: null,
      // resolve_symbol requires a non-empty `query` string.
      toolCalls: [{ id: "call_1", name: "resolve_symbol", arguments: JSON.stringify({}) }],
    },
    { content: "Done.", toolCalls: null },
  ]);

  const result = await runAgent({ message: "hi" }, { getChatCompletion });

  assert.equal(result.toolCalls[0].ok, false);
  assert.ok(result.warnings.some((w) => w.includes("Invalid arguments")));
});

test("runAgent stops after the iteration cap and answers from the data it gathered", async () => {
  const infiniteToolCall: LLMCompletionResult = {
    content: null,
    toolCalls: [
      { id: "call_x", name: "resolve_symbol", arguments: JSON.stringify({ query: "a" }) },
    ],
  };

  // Eight tool rounds, then the reserved turn that withholds tools. The model
  // no longer has to produce its answer out of the tool budget itself, which is
  // what used to turn a cap into "I wasn't able to finish".
  const getChatCompletion = fakeLLM([
    ...Array(8).fill(infiniteToolCall),
    { content: "Answered from what was gathered.", toolCalls: null },
  ]);

  const result = await runAgent({ message: "hi" }, { getChatCompletion });

  // The repeated identical call is served from the first result, so the trace
  // records a single fetch even though the model asked eight times.
  assert.equal(result.toolCalls.length, 1);
  assert.equal(result.answer, "Answered from what was gathered.");
  assert.ok(
    !result.warnings.some((w) => w.includes("maximum number of tool-calling steps"))
  );
});

test("runAgent still falls back when the reserved final turn produces no answer", async () => {
  const infiniteToolCall: LLMCompletionResult = {
    content: null,
    toolCalls: [
      { id: "call_x", name: "resolve_symbol", arguments: JSON.stringify({ query: "a" }) },
    ],
  };
  const getChatCompletion = fakeLLM([
    ...Array(8).fill(infiniteToolCall),
    { content: null, toolCalls: null },
  ]);

  const result = await runAgent({ message: "hi" }, { getChatCompletion });

  assert.ok(result.warnings.some((w) => w.includes("maximum number of tool-calling steps")));
  assert.match(result.answer, /wasn't able to finish/);
});

test("runAgent passes through a caller-supplied conversationId", async () => {
  const getChatCompletion = fakeLLM([{ content: "ok", toolCalls: null }]);

  const result = await runAgent(
    { message: "hi", conversationId: "my-id-123" },
    { getChatCompletion }
  );

  assert.equal(result.conversationId, "my-id-123");
});

test("runAgent stops gathering data once its time budget is spent and answers with what it has", async () => {
  let clock = 0;
  const calls: { toolChoice?: string }[] = [];
  const getChatCompletion = async (_messages: unknown, _tools: unknown, options?: { toolChoice?: string }) => {
    calls.push({ toolChoice: options?.toolChoice });
    clock += 30_000; // each model turn takes 30s
    if (options?.toolChoice === "none") return { content: "Answer from data in hand.", toolCalls: null };
    return {
      content: null,
      toolCalls: [{ id: `c${calls.length}`, name: "calculate", arguments: JSON.stringify({ operation: "sum", values: [calls.length, 1] }) }],
    };
  };

  const result = await runAgent(
    { message: "compare" },
    { getChatCompletion: getChatCompletion as never, now: () => clock, budgetMs: 40_000 }
  );

  // Turn 1 at 30s, turn 2 at 60s (over budget) → stop, then the reserved final turn.
  assert.equal(calls.filter((c) => c.toolChoice !== "none").length, 2);
  assert.equal(calls.at(-1)?.toolChoice, "none");
  assert.equal(result.answer, "Answer from data in hand.");
  assert.ok(result.warnings.some((w) => w.includes("answer in time")));
});

test("the calculate tool is available to the model and its result is traced", async () => {
  const getChatCompletion = fakeLLM([
    { content: null, toolCalls: [{ id: "c1", name: "calculate", arguments: JSON.stringify({ operation: "percent_change", values: [1060, 1161.2] }) }] },
    { content: "Infosys returned 9.55%.", toolCalls: null },
  ]);

  const result = await runAgent({ message: "return?" }, { getChatCompletion });
  assert.deepEqual(result.toolCalls.map((t) => [t.tool, t.ok]), [["calculate", true]]);
  assert.ok(result.sources.includes("StockSphere Calculator"));
});


test("a rejecting tool is reported as unavailable instead of rejecting the agent", async () => {
  const result = await executeWithTimeout(async () => { throw new Error("provider outage"); }, "test-source", 100);
  assert.equal(result.ok, false);
  assert.equal(result.data, null);
  assert.equal(result.source, "test-source");
});

test("a model tool request arriving after the gathering deadline does not start another fetch", async () => {
  let clock = 0;
  const getChatCompletion = async (_messages: unknown, _tools: unknown, options?: { toolChoice?: string }) => {
    if (options?.toolChoice === "none") return { content: "Partial response.", toolCalls: null };
    clock = 31_000;
    return { content: null, toolCalls: [{ id: "late", name: "calculate", arguments: JSON.stringify({ operation: "sum", values: [1, 2] }) }] };
  };
  const result = await runAgent({ message: "calculate" }, { getChatCompletion: getChatCompletion as never, now: () => clock });
  assert.equal(result.toolCalls[0]?.ok, false);
  assert.equal(result.sources.length, 0);
  assert.ok(result.warnings.some(w => w.includes("answer in time")));
});
