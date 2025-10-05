import express from 'express';
import { db } from '../utils/db.js';
import { authRequired } from './auth.js';
import { apiError } from '../utils/errors.js';

const router = express.Router();

function toVector(text) {
  const tokens = (text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const freq = {};
  for (const tok of tokens) freq[tok] = (freq[tok] || 0) + 1;
  return JSON.stringify(freq);
}

function scoreQuery(embeddingJson, query) {
  try {
    const emb = JSON.parse(embeddingJson || '{}');
    const qTokens = (query || '').toLowerCase().split(/\s+/).filter(Boolean);
    let score = 0;
    const evidence = [];
    for (const q of qTokens) {
      const s = emb[q] || 0;
      if (s > 0) evidence.push(q);
      score += s;
    }
    return { score, evidence };
  } catch {
    return { score: 0, evidence: [] };
  }
}

router.post('/jobs', authRequired, async (req, res, next) => {
  try {
    const { title, description } = req.body || {};
    if (!title) throw apiError('FIELD_REQUIRED', 'title', 'title is required', 400);
    if (!description) throw apiError('FIELD_REQUIRED', 'description', 'description is required', 400);
    const r = await db.run('INSERT INTO jobs (user_id, title, description) VALUES (?,?,?)', [req.user?.id || null, title, description]);
    res.json({ id: r.lastID, title, description });
  } catch (e) { next(e); }
});

router.get('/jobs/:id', authRequired, async (req, res, next) => {
  try {
    const j = await db.get('SELECT * FROM jobs WHERE id = ?', [req.params.id]);
    if (!j) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not Found' } });
    res.json({ id: j.id, title: j.title, description: j.description });
  } catch (e) { next(e); }
});

router.post('/jobs/:id/match', authRequired, async (req, res, next) => {
  try {
    const { top_n } = req.body || {};
    const n = Math.max(1, Math.min(20, parseInt(top_n) || 5));
    const j = await db.get('SELECT * FROM jobs WHERE id = ?', [req.params.id]);
    if (!j) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not Found' } });
    const jobEmbedding = toVector(j.description);
    const resumes = await db.all('SELECT * FROM resumes');
    const results = resumes.map(r => {
      const s = scoreQuery(r.embedding, j.description);
      // naive missing requirements: top tokens from job not in evidence
      const jobTokens = Object.keys(JSON.parse(jobEmbedding));
      const missing = jobTokens.filter(t => !s.evidence.includes(t)).slice(0, 10);
      return {
        resume_id: r.id,
        filename: r.original_filename,
        score: s.score,
        evidence: s.evidence,
        missing_requirements: missing,
        snippet: r.pii_redacted_text.slice(0, 300)
      };
    }).sort((a,b) => b.score - a.score || a.resume_id - b.resume_id).slice(0, n);
    res.json({ job_id: j.id, matches: results });
  } catch (e) { next(e); }
});

export default router;


