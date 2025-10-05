import app, { ensureDb } from '../server.js';

// Vercel Node.js Serverless Function handler
export default async function handler(req, res) {
  await ensureDb();
  return app(req, res);
}


