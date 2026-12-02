import { createTtlCache } from './ttlCache.js';

export const ANALYTICS_CACHE_TTL_MS = 60_000;

const analyticsCache = createTtlCache(ANALYTICS_CACHE_TTL_MS);

export function getCachedAnalytics(key, loader) {
  return analyticsCache.getOrLoad(key, loader);
}

export function invalidateAnalyticsCache() {
  analyticsCache.clear();
}
