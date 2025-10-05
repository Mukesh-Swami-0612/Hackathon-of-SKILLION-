import express from 'express';
import multer from 'multer';
import unzipper from 'unzipper';
import { PassThrough } from 'stream';
import { db } from '../utils/db.js';
import { apiError } from '../utils/errors.js';
import { authRequired } from './auth.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

function redactPII(text) {
  if (!text) return '';
  let t = text;
  t = t.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]');
  t = t.replace(/\b\+?\d[\d\s().-]{7,}\b/g, '[REDACTED_PHONE]');
  t = t.replace(/\b\d{1,3} [A-Za-z ]+,? [A-Za-z ]+\b/g, '[REDACTED_ADDRESS]');
  return t;
}

function toVector(text) {
  // Simple deterministic embedding: term frequency of normalized words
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

async function handleSingleBuffer(buffer, originalname, userId) {
  const text = buffer.toString('utf-8');
  const pii = redactPII(text);
  const embedding = toVector(text);
  const r = await db.run(
    'INSERT INTO resumes (user_id, original_filename, text, pii_redacted_text, embedding) VALUES (?,?,?,?,?)',
    [userId, originalname, text, pii, embedding]
  );
  return r.lastID;
}

router.post('/resumes', authRequired, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw apiError('FIELD_REQUIRED', 'file', 'file is required', 400);
    const userId = req.user?.id || null;
    const isZip = req.file.originalname.toLowerCase().endsWith('.zip');
    const createdIds = [];
    if (isZip) {
      const pass = new PassThrough();
      pass.end(req.file.buffer);
      const directory = await pass.pipe(unzipper.Parse({ forceStream: true }));
      for await (const entry of directory) {
        const { path: filePath, type } = entry;
        if (type === 'File') {
          const chunks = [];
          for await (const chunk of entry) chunks.push(chunk);
          const buffer = Buffer.concat(chunks);
          const id = await handleSingleBuffer(buffer, filePath, userId);
          createdIds.push(id);
        } else {
          entry.autodrain();
        }
      }
    } else {
      const id = await handleSingleBuffer(req.file.buffer, req.file.originalname, userId);
      createdIds.push(id);
    }
    res.json({ ids: createdIds });
  } catch (e) { next(e); }
});

router.get('/resumes', authRequired, async (req, res, next) => {
  try {
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit) || 10));
    const offset = Math.max(0, parseInt(req.query.offset) || 0);
    const q = (req.query.q || '').trim();
    const rows = await db.all('SELECT * FROM resumes ORDER BY id DESC LIMIT ? OFFSET ?', [limit, offset]);
    let items = rows.map(r => ({
      id: r.id,
      original_filename: r.original_filename,
      snippet: (req.user?.role === 'recruiter') ? r.text.slice(0, 300) : r.pii_redacted_text.slice(0, 300)
    }));
    if (q) {
      items = rows
        .map(r => ({ r, s: scoreQuery(r.embedding, q) }))
        .sort((a, b) => b.s.score - a.s.score || a.r.id - b.r.id)
        .slice(0, limit)
        .map(({ r, s }) => ({
          id: r.id,
          original_filename: r.original_filename,
          score: s.score,
          evidence: s.evidence,
          snippet: (req.user?.role === 'recruiter') ? r.text.slice(0, 300) : r.pii_redacted_text.slice(0, 300)
        }));
    }
    const next_offset = items.length < limit ? null : offset + items.length;
    res.json({ items, next_offset });
  } catch (e) { next(e); }
});

router.get('/resumes/:id', authRequired, async (req, res, next) => {
  try {
    const r = await db.get('SELECT * FROM resumes WHERE id = ?', [req.params.id]);
    if (!r) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not Found' } });
    const text = (req.user?.role === 'recruiter') ? r.text : r.pii_redacted_text;
    res.json({ id: r.id, original_filename: r.original_filename, text });
  } catch (e) { next(e); }
});

export default router;


