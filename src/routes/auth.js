import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db } from '../utils/db.js';
import { apiError } from '../utils/errors.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

function requireField(field, value) {
  if (!value) throw apiError('FIELD_REQUIRED', field, `${field} is required`, 400);
}

router.post('/register', async (req, res, next) => {
  try {
    const { email, password, role } = req.body || {};
    requireField('email', email);
    requireField('password', password);
    const existing = await db.get('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) throw apiError('EMAIL_EXISTS', 'email', 'Email already registered', 400);
    const password_hash = await bcrypt.hash(password, 10);
    const roleSafe = role === 'recruiter' ? 'recruiter' : 'candidate';
    await db.run('INSERT INTO users (email, password_hash, role) VALUES (?,?,?)', [email, password_hash, roleSafe]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    requireField('email', email);
    requireField('password', password);
    const user = await db.get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) throw apiError('INVALID_CREDENTIALS', null, 'Invalid credentials', 401);
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) throw apiError('INVALID_CREDENTIALS', null, 'Invalid credentials', 401);
    const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, email: user.email, role: user.role } });
  } catch (e) { next(e); }
});

export function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
  } catch {}
  next();
}

// Attach auth parser globally for routes after this require
router.use(authRequired);

export default router;


