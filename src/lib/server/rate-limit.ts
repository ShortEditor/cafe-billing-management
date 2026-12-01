import { NextRequest } from 'next/server';
import { ApiError } from './auth';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function enforceRateLimit(
  request: NextRequest,
  scope: string,
  maxRequests = 30,
  windowMs = 60_000
): void {
  const forwarded = request.headers.get('x-forwarded-for');
  const ip = forwarded?.split(',')[0]?.trim() || 'local';
  const key = `${scope}:${ip}`;
  const now = Date.now();

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  existing.count += 1;
  if (existing.count > maxRequests) {
    throw new ApiError(
      429,
      'RATE_LIMITED',
      'Too many requests. Please wait a moment and try again.'
    );
  }
}
