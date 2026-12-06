interface Bucket {
  count: number;
  resetAt: number;
}

const globalRate = globalThis as unknown as {
  __glassplateRateLimits?: Map<string, Bucket>;
};

if (!globalRate.__glassplateRateLimits) {
  globalRate.__glassplateRateLimits = new Map<string, Bucket>();
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const store = globalRate.__glassplateRateLimits!;
  const now = Date.now();
  const current = store.get(key);

  if (!current || current.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (current.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  current.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}
