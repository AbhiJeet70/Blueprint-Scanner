import { setTimeout as sleep } from "node:timers/promises";

type ApiError = {
  status?: number;
  error?: { metadata?: { limit_source?: unknown; headers?: Record<string, string> } };
  headers?: { get?: (name: string) => string | null };
};

/** OpenRouter reports its own limits with a source or a count. Other 429s mean that the model's host is busy. */
export function isOwnLimit(error: unknown): boolean {
  const { status, error: body, headers } = (error ?? {}) as ApiError;
  return (
    status === 429 &&
    Boolean(
      body?.metadata?.limit_source ||
        body?.metadata?.headers?.["X-RateLimit-Limit"] ||
        headers?.get?.("x-ratelimit-limit"),
    )
  );
}

export function isBusy(error: unknown): boolean {
  const status = (error as ApiError | null)?.status ?? 0;
  return (status === 429 && !isOwnLimit(error)) || status >= 500;
}

/** Free models are often busy for a moment, so wait and ask again. Other failures are passed on at once. */
export async function retryWhenBusy<T>(
  call: () => Promise<T>,
  signal?: AbortSignal,
  waits = [3_000, 8_000, 15_000, 25_000],
): Promise<T> {
  for (const wait of waits) {
    try {
      return await call();
    } catch (error) {
      if (!isBusy(error)) throw error;
      // The random part keeps tables that are read together from asking again together.
      await sleep(wait * (0.75 + Math.random() / 2), undefined, { signal });
    }
  }
  return call();
}
