import express from 'express';
import { db } from '../utils/db.js';
import { authRequired } from './auth.js';
import { apiError } from '../utils/errors.js';

const router = express.Router();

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

router.post('/ask', authRequired, async (req, res, next) => {
  try {
    const { query, k } = req.body || {};
    if (!query) throw apiError('FIELD_REQUIRED', 'query', 'query is required', 400);
    const kk = Math.max(1, Math.min(20, parseInt(k) || 5));
    const rows = await db.all('SELECT id, original_filename, text, pii_redacted_text, embedding FROM resumes');
    const scored = rows.map(r => ({ r, s: scoreQuery(r.embedding, query) }))
      .sort((a, b) => b.s.score - a.s.score || a.r.id - b.r.id)
      .slice(0, kk)
      .map(({ r, s }) => ({
        resume_id: r.id,
        filename: r.original_filename,
        score: s.score,
        evidence: s.evidence,
        snippet: r.pii_redacted_text.slice(0, 300)
      }));
    res.json({ query, answers: scored });
  } catch (e) { next(e); }
});

export default router;


