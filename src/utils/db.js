import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveDbPath() {
  // Allow override via env
  if (process.env.SQLITE_FILE) return process.env.SQLITE_FILE;
  // In serverless environments, write to /tmp (ephemeral, but writable)
  const isServerless = !!(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.GCP_PROJECT);
  if (isServerless) return '/tmp/data.sqlite';
  // Default to repository data file for local/dev
  return path.join(__dirname, '../../data.sqlite');
}

const dbPath = resolveDbPath();

let connection;

function run(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

function all(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

function get(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

async function migrate(db) {
  await run(db, `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'candidate',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(db, `CREATE TABLE IF NOT EXISTS idempotency (
    key TEXT PRIMARY KEY,
    method TEXT,
    path TEXT,
    user_id INTEGER,
    status INTEGER,
    response TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(db, `CREATE TABLE IF NOT EXISTS resumes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    original_filename TEXT,
    text TEXT,
    pii_redacted_text TEXT,
    embedding TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(db, `CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    title TEXT,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
}

export const db = {
  async init() {
    if (!connection) {
      sqlite3.verbose();
      // Ensure directory exists for non-tmp absolute paths
      try {
        const dir = path.dirname(dbPath);
        if (dir && dir !== '/' && !dbPath.startsWith(':memory:')) {
          if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        }
      } catch {}
      connection = new sqlite3.Database(dbPath);
      await migrate(connection);
    }
    return connection;
  },
  get connection() {
    return connection;
  },
  run: (sql, params) => run(connection, sql, params),
  all: (sql, params) => all(connection, sql, params),
  get: (sql, params) => get(connection, sql, params)
};


