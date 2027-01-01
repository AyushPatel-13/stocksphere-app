import { test } from "node:test";
import assert from "node:assert/strict";
import { BodyTooLargeError, readBoundedBody, readBoundedJson } from "../boundedBody";

function request(body: string, length?: string) {
  return new Request("https://stocksphere.invalid/api", {
    method: "POST",
    ...(length !== undefined ? { headers: { "content-length": length } } : {}),
    body,
  });
}

test("body limit measures encoded bytes rather than characters and permits the exact limit", async () => {
  assert.deepEqual(await readBoundedJson(request('{"x":"₹"}'), 11), { x: "₹" });
  await assert.rejects(readBoundedJson(request('{"x":"₹"}'), 10), BodyTooLargeError);
  assert.equal((await readBoundedBody(request("1234"), 4)).length, 4);
});

test("a declared oversized body is rejected before decoding", async () => {
  await assert.rejects(readBoundedJson(request("{}", "10000"), 16), BodyTooLargeError);
});

test("absent or understated content length cannot bypass the actual byte limit", async () => {
  for (const length of [undefined, "2", "invalid"]) {
    await assert.rejects(readBoundedJson(request(" ".repeat(33), length), 32), BodyTooLargeError);
  }
});

test("a chunked stream is cancelled at the first over-limit chunk", async () => {
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(8));
      controller.enqueue(new Uint8Array(9));
    },
    cancel() { cancelled = true; },
  });
  const req = new Request("https://stocksphere.invalid/api", {
    method: "POST", body, duplex: "half",
  } as RequestInit);
  await assert.rejects(readBoundedBody(req, 16), BodyTooLargeError);
  assert.equal(cancelled, true);
});

test("invalid JSON or malformed UTF-8 is not accepted", async () => {
  await assert.rejects(readBoundedJson(request("{no"), 16), SyntaxError);
  const req = new Request("https://stocksphere.invalid/api", {
    method: "POST", body: new Uint8Array([0xff, 0xfe]),
  });
  await assert.rejects(readBoundedJson(req, 16), TypeError);
});
