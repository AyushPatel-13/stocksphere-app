import { createWindowLimiter } from "../utils/rateLimit";
import { parseVital, type VitalReport } from "./vitals";

const MAX_BYTES = 512;
const limiter = createWindowLimiter({ limit: 120, windowMs: 60_000, maxKeys: 1 });
const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/** Same-origin, size-bounded, best-effort telemetry. No authentication, database,
 * provider calls, user identifiers, or user-supplied strings in the log. */
export async function receiveVital(request: Request, options: {
  enabled: boolean;
  take: () => boolean;
  log: (value: VitalReport) => void;
}): Promise<Response> {
  if (!options.enabled) return reply(404);
  // Next may normalize the internal request URL to localhost behind a proxy.
  // Match the routed Host and edge protocol, falling back to the URL for tests.
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  const protocol = request.headers.get("x-forwarded-proto") ?? url.protocol.slice(0, -1);
  if (!["https", "http"].includes(protocol) ||
      request.headers.get("origin") !== `${protocol}://${host}` ||
      request.headers.get("sec-fetch-site") === "cross-site") return reply(403);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return reply(415);
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return reply(413);
  if (!options.take()) return reply(429);
  if (!request.body) return reply(400);
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) {
        void reader.cancel().catch(() => {});
        return reply(413);
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    const report = parseVital(JSON.parse(body));
    if (!report) return reply(400);
    options.log(report);
    return reply(204);
  } catch {
    return reply(400);
  } finally {
    reader.releaseLock();
  }
}
export function ingestVital(request: Request) {
  return receiveVital(request, {
    enabled: process.env.NEXT_PUBLIC_PERFORMANCE_MONITORING === "true",
    take: () => limiter.take(),
    log: report => console.info(JSON.stringify({ event: "web_vital", ...report })),
  });
}
