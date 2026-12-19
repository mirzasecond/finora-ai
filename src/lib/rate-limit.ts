import "server-only";

import { ApiError } from "@/lib/errors";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/**
 * In-memory sliding-window limiter. Per server instance — documented as
 * best-effort protection; Vercel's edge rate limiting can be layered on top.
 */
export function rateLimit(key: string, limit: number, windowMs: number): void {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 5000) {
      for (const [existingKey, value] of buckets) {
        if (value.resetAt <= now) buckets.delete(existingKey);
      }
    }
    return;
  }

  if (bucket.count >= limit) {
    const seconds = Math.ceil((bucket.resetAt - now) / 1000);
    throw new ApiError(429, `Batas permintaan tercapai. Coba lagi dalam ${seconds} detik.`, { code: "RATE_LIMITED" });
  }

  bucket.count += 1;
}
