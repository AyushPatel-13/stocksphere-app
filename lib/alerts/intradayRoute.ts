import { isCronAuthorized } from "../utils/cronAuth";
import { BodyTooLargeError, readBoundedJson } from "../validation/boundedBody";
import { parseIntradayFixtures, runIntradayShadow } from "./intraday";
import { batchedQuotes, type QuoteSource } from "./service";

type ShadowConfig = { deployment?: string; enabled?: string; secret?: string };

const reply = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** No DB access and no scheduler. Preview must opt in with a separate secret. */
export async function handleIntradayShadow(
  request: Request,
  config: ShadowConfig,
  quotes: QuoteSource = batchedQuotes,
  clock = Date.now
): Promise<Response> {
  if (config.deployment !== "preview" || config.enabled !== "true" || !config.secret) {
    return reply({ success: false, code: "DISABLED" }, 404);
  }
  if (!isCronAuthorized(request.headers.get("authorization"), config.secret)) {
    return reply({ success: false, code: "UNAUTHORIZED" }, 401);
  }
  let input: unknown;
  try {
    input = await readBoundedJson(request, 32_768);
  } catch (error) {
    return reply({ success: false, code: error instanceof BodyTooLargeError ? "TOO_LARGE" : "INVALID_JSON" }, error instanceof BodyTooLargeError ? 413 : 400);
  }

  const fixtures = parseIntradayFixtures(input, clock());
  if (!fixtures) return reply({ success: false, code: "INVALID_FIXTURES" }, 400);
  try {
    return reply({ success: true, mode: "shadow", ...(await runIntradayShadow(fixtures, quotes, clock)) });
  } catch {
    return reply({ success: false, code: "SHADOW_FAILED" }, 500);
  }
}
