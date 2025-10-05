import { db } from './db.js';

export async function idempotencyMiddleware(req, res, next) {
  if (req.method !== 'POST') return next();
  const key = req.header('Idempotency-Key');
  if (!key) return next();
  try {
    const existing = await db.get(
      'SELECT * FROM idempotency WHERE key = ? AND method = ? AND path = ?',
      [key, req.method, req.path]
    );
    if (existing) {
      res.status(existing.status).set('X-Idempotent-Replay', 'true');
      return res.json(JSON.parse(existing.response));
    }
    const originalJson = res.json.bind(res);
    res.json = async (body) => {
      try {
        await db.run(
          'INSERT OR REPLACE INTO idempotency (key, method, path, user_id, status, response) VALUES (?,?,?,?,?,?)',
          [key, req.method, req.path, req.user?.id || null, res.statusCode, JSON.stringify(body)]
        );
      } catch (e) {}
      return originalJson(body);
    };
    next();
  } catch (e) {
    next();
  }
}


