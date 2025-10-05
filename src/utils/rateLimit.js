const WINDOW_MS = 60 * 1000;

export function createRateLimiter({ requestsPerMinute }) {
  const store = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const userKey = (req.user && req.user.id) || req.ip || 'anon';
    const entry = store.get(userKey) || { count: 0, start: now };
    if (now - entry.start > WINDOW_MS) {
      entry.count = 0;
      entry.start = now;
    }
    entry.count += 1;
    store.set(userKey, entry);
    if (entry.count > requestsPerMinute) {
      return res.status(429).json({ error: { code: 'RATE_LIMIT' } });
    }
    next();
  };
}


