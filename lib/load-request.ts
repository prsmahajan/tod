export function fetchWithTimeout(
  input: RequestInfo | URL,
  options?: RequestInit,
  timeoutMs = 10_000,
): Promise<Response> {
  return fetch(input, { ...options, signal: AbortSignal.timeout(timeoutMs) });
}
