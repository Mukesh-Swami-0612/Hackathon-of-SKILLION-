import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRateLimiter } from './utils/rateLimit.js';
import { idempotencyMiddleware } from './utils/idempotency.js';
import { errorMiddleware, notFoundMiddleware } from './utils/errors.js';
import { db } from './utils/db.js';
import authRouter from './routes/auth.js';
import resumesRouter from './routes/resumes.js';
import askRouter from './routes/ask.js';
import jobsRouter from './routes/jobs.js';

const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// rate limit per user (by auth user id or ip)
app.use(createRateLimiter({ requestsPerMinute: 60 }));

// idempotency for POSTs
app.use(idempotencyMiddleware);

// static UI
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, 'public')));

// health and meta
app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.get('/api/_meta', (req, res) => {
  res.json({ name: 'ResumeRAG', version: '1.0.0' });
});

app.get('/.well-known/hackathon.json', (req, res) => {
  res.json({
    name: 'ResumeRAG',
    homepage: 'https://localhost',
    apis: [
      'POST /api/resumes',
      'GET /api/resumes?limit=&offset=&q=',
      'GET /api/resumes/:id',
      'POST /api/ask',
      'POST /api/jobs',
      'GET /api/jobs/:id',
      'POST /api/jobs/:id/match'
    ],
    auth: ['POST /api/register', 'POST /api/login']
  });
});

// routers
app.use('/api', authRouter);
app.use('/api', resumesRouter);
app.use('/api', askRouter);
app.use('/api', jobsRouter);

// 404 and error
app.use(notFoundMiddleware);
app.use(errorMiddleware);

// Initialize DB once per cold start in serverless / or on local start
let dbInitPromise;
export async function ensureDb() {
  if (!dbInitPromise) dbInitPromise = db.init();
  return dbInitPromise;
}

// Export the app for serverless handlers
export default app;

// Only listen when running locally via node src/server.js
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  ensureDb().then(() => {
    app.listen(PORT, () => {
      console.log(`Server listening on http://localhost:${PORT}`);
    });
  });
}


