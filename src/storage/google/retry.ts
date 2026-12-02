export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  isRetryable?: (error: unknown) => boolean;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export function isRetryableGoogleError(error: unknown): boolean {
  const err = error as {
    code?: number | string;
    status?: number;
    response?: { status?: number };
    errors?: Array<{ reason?: string }>;
    message?: string;
  };
  const status =
    err?.status ??
    err?.response?.status ??
    (typeof err?.code === "number" ? err.code : undefined);
  if (status === 429 || status === 500 || status === 502 || status === 503) {
    return true;
  }
  const reason = err?.errors?.[0]?.reason;
  if (reason === "rateLimitExceeded" || reason === "userRateLimitExceeded") {
    return true;
  }
  const message = (err?.message ?? "").toLowerCase();
  return message.includes("rate limit") || message.includes("quota");
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 4;
  const baseDelayMs = options.baseDelayMs ?? 400;
  const sleep = options.sleep ?? defaultSleep;
  const isRetryable = options.isRetryable ?? isRetryableGoogleError;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt >= maxAttempts || !isRetryable(error)) {
        throw error;
      }
      const delay = baseDelayMs * 2 ** (attempt - 1);
      await sleep(delay);
    }
  }
  throw lastError;
}
