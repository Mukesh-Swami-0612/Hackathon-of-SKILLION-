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

const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {
  await db.init();
  console.log(`Server listening on http://localhost:${PORT}`);
});


