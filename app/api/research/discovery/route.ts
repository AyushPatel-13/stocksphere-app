import { discoveryModelPreviewEnabled } from "@/lib/agent/discovery/access";
import { getResearchReport, LENSES, type Lens } from "@/lib/agent/discovery/research";
import { PRESETS, type Preset } from "@/lib/agent/discovery/engine";
import { planResearch } from "@/lib/agent/discovery/planner";
import { bearerToken, defaultAgentAccess, type AgentAccess } from "@/lib/agent/access";
import { getChatCompletion } from "@/lib/agent/llm/client";
import { BodyTooLargeError, readBoundedJson } from "@/lib/validation/boundedBody";
import { z } from "zod";

export const maxDuration = 30;
const schema = z.object({ companyId: z.string().max(32), preset: z.enum(["baseline", "growth", "cash"]), lens: z.enum(["balanced", "growth", "earnings", "valuation"]) }).strict();
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
type Deps = { enabled: () => boolean; access: AgentAccess; complete: typeof getChatCompletion };
const defaults: Deps = { enabled: discoveryModelPreviewEnabled, access: defaultAgentAccess, complete: getChatCompletion };

export async function POST(request: Request, _context?: unknown, deps: Deps = defaults) {
  if (!deps.enabled()) return json({ code: "DISABLED" }, 404);
  const token = bearerToken(request);
  const userId = token ? await deps.access.verifyToken(token) : null;
  if (!userId) return json({ code: "SIGNED_OUT" }, 401);
  let input: unknown;
  try { input = await readBoundedJson(request, 1024); }
  catch (error) { return json({ code: "INVALID_REQUEST" }, error instanceof BodyTooLargeError ? 413 : 400); }
  const parsed = schema.safeParse(input);
  if (!parsed.success) return json({ code: "INVALID_REQUEST" }, 400);
  const { companyId, preset, lens } = parsed.data;
  if (!Object.hasOwn(PRESETS, preset) || !Object.hasOwn(LENSES, lens)) return json({ code: "INVALID_REQUEST" }, 400);
  const report = getResearchReport(companyId, preset as Preset, lens as Lens);
  if (!report?.eligible || report.known === 0) return json({ code: "UNAVAILABLE" }, 422);
  const slot = await deps.access.takeSlot(userId);
  if (!slot.ok) return json({ code: "RATE_LIMITED", retryAfterSeconds: slot.retryAfterSeconds }, 429);
  const result = await planResearch(report, lens, messages => deps.complete(messages, [], { toolChoice: "none", deadline: Date.now() + 22_000 }));
  return json(result);
}
