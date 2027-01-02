/** Synthetic UI only: server-side, hard-deny production. No flag enables data
 * provider access; the only supported input is repository-owned fixtures. */
export function discoveryDemoAvailable(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  if (env.VERCEL_ENV === "production" || env.VERCEL_TARGET_ENV === "production") return false;
  return env.VERCEL_ENV === "preview" || (!env.VERCEL_ENV && env.NODE_ENV === "development");
}

/** Separate, default-off preview-only model ordering. Never enables production,
 * including when an environment variable is accidentally copied there. */
export function discoveryModelPreviewEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return discoveryDemoAvailable(env) && env.VERCEL_ENV === "preview" && env.AI_DISCOVERY_MODEL_PREVIEW === "true";
}
