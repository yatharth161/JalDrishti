export function createTtlCache(ttlMs) {
  const entries = new Map();

  return {
    async getOrLoad(key, loader) {
      const cached = entries.get(key);
      if (cached?.promise) return cached.promise;
      if (cached && cached.expiresAt > Date.now()) return cached.value;

      const entry = { promise: Promise.resolve().then(loader) };
      entries.set(key, entry);

      try {
        const value = await entry.promise;
        if (entries.get(key) === entry) {
          entries.set(key, { value, expiresAt: Date.now() + ttlMs });
        }
        return value;
      } catch (error) {
        if (entries.get(key) === entry) entries.delete(key);
        throw error;
      }
    },
    clear() {
      entries.clear();
    },
  };
}
