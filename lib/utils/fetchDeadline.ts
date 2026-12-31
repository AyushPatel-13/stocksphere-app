/** Limit upstream fetches, including response-body reads. Preserve caller cancellation. */
export const PROVIDER_TIMEOUT_MS = 8_000;

export function fetchWithDeadline(input: string, init?: RequestInit, timeoutMs = PROVIDER_TIMEOUT_MS): Promise<Response> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(input, { ...init, signal });
}
