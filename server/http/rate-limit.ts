/**
 * In-memory fixed-window rate limiter. Per process only: it protects a single server from
 * bursts but is not a distributed limit.
 */
export class RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 10_000,
  ) {}

  /** Records one request for `key` and reports whether it is within the limit. */
  hit(key: string, now = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      if (!window && this.windows.size >= this.maxKeys) this.evictExpired(now);
      if (!window && this.windows.size >= this.maxKeys) {
        // Refuse new keys instead of growing without bound.
        return { allowed: false, retryAfterSeconds: Math.ceil(this.windowMs / 1000) };
      }
      window = { count: 0, resetAt: now + this.windowMs };
      this.windows.set(key, window);
    }
    window.count++;
    return {
      allowed: window.count <= this.limit,
      retryAfterSeconds: Math.max(1, Math.ceil((window.resetAt - now) / 1000)),
    };
  }

  private evictExpired(now: number) {
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(key);
    }
  }
}
