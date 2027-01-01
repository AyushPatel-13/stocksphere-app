import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPublicHistory } from "../contract";
import type { ChatMessage } from "../types";

test("private review resets replayable history but does not erase displayed turns", () => {
  const history: ChatMessage[] = [
    {id:"1",role:"user",content:"old"},
    {id:"2",role:"user",content:"Review my portfolio"},
    {id:"3",role:"assistant",content:"holdings and cost",privateContext:"portfolio"},
    {id:"4",role:"user",content:"What is PE?"},
    {id:"5",role:"assistant",content:"Public concept"},
    {id:"6",role:"user",content:"failed",failed:true},
  ];
  assert.deepEqual(buildPublicHistory(history), [
    {role:"user",content:"What is PE?"}, {role:"assistant",content:"Public concept"},
  ]);
  assert.equal(history.length, 6);
});

test("pending or declined consent notices break public history", () => {
  const turns: ChatMessage[] = [
    {id:"1",role:"user",content:"Brief me on my watchlist"},
    {id:"2",role:"assistant",content:"Permission required",consent:"watchlist"},
  ];
  assert.deepEqual(buildPublicHistory(turns), []);
});
