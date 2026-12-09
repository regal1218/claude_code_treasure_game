// Auth + score API (Express). Shared by the local server (server/index.mjs) and the
// Vercel Function (api/index.mjs). Storage is libSQL: Turso in the cloud when
// TURSO_DATABASE_URL is set, otherwise the local SQLite file data/game.db.
import express from 'express';
import { createClient } from '@libsql/client';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

function openDatabase() {
  if (process.env.TURSO_DATABASE_URL) {
    return createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  if (process.env.VERCEL) {
    // Vercel's filesystem is read-only and per-instance: a local file would silently lose data.
    throw new Error('TURSO_DATABASE_URL is not set');
  }
  const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
  mkdirSync(dataDir, { recursive: true });
  return createClient({ url: pathToFileURL(path.join(dataDir, 'game.db')).href });
}

const db = openDatabase();

// Runs once per process (cold start); every request waits for it.
const ready = db.batch(
  [
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      score INTEGER NOT NULL,
      played_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    'CREATE INDEX IF NOT EXISTS idx_scores_user ON scores(user_id)',
  ],
  'write',
);
ready.catch((err) => console.error('Database init failed:', err));

// Plain-object rows so res.json() output doesn't depend on libSQL's Row shape.
const toObjects = (rs) => rs.rows.map((row) => Object.fromEntries(rs.columns.map((c, i) => [c, row[i]])));
const all = async (sql, args) => toObjects(await db.execute({ sql, args }));
const get = async (sql, args) => (await all(sql, args))[0];
const run = (sql, args) => db.execute({ sql, args });

const q = {
  insertUser: 'INSERT INTO users (username, password_hash, salt) VALUES (?, ?, ?)',
  findUserByName: 'SELECT id, username, password_hash, salt FROM users WHERE username = ?',
  insertSession: 'INSERT INTO sessions (token, user_id) VALUES (?, ?)',
  deleteSession: 'DELETE FROM sessions WHERE token = ?',
  findSessionUser: 'SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?',
  insertScore: 'INSERT INTO scores (user_id, score) VALUES (?, ?)',
  recentScores: 'SELECT id, score, played_at FROM scores WHERE user_id = ? ORDER BY id DESC LIMIT 10',
  scoreStats:
    'SELECT COUNT(*) AS games, MAX(score) AS best, COALESCE(SUM(score), 0) AS total FROM scores WHERE user_id = ?',
};

const hashPassword = (password, salt) => scryptSync(password, salt, 64).toString('hex');

const createSession = async (userId) => {
  const token = randomBytes(32).toString('hex');
  await run(q.insertSession, [token, userId]);
  return token;
};

const getToken = (req) => {
  const header = req.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
};

const requireAuth = async (req, res, next) => {
  const token = getToken(req);
  const user = token && (await get(q.findSessionUser, [token]));
  if (!user) return res.status(401).json({ error: '請先登入' });
  req.user = user;
  req.token = token;
  next();
};

const app = express();
app.use(express.json());
app.use(async (_req, _res, next) => {
  await ready;
  next();
});

app.post('/api/signup', async (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || !/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return res.status(400).json({ error: '帳號需為 3–20 個英數字或底線' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: '密碼至少 6 個字元' });
  }
  if (await get(q.findUserByName, [username])) {
    return res.status(409).json({ error: '此帳號已被使用' });
  }
  const salt = randomBytes(16).toString('hex');
  const { lastInsertRowid } = await run(q.insertUser, [username, hashPassword(password, salt), salt]);
  const token = await createSession(Number(lastInsertRowid));
  res.status(201).json({ token, username });
});

app.post('/api/signin', async (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: '請輸入帳號與密碼' });
  }
  const user = await get(q.findUserByName, [username]);
  const ok =
    user &&
    timingSafeEqual(Buffer.from(hashPassword(password, user.salt), 'hex'), Buffer.from(user.password_hash, 'hex'));
  if (!ok) return res.status(401).json({ error: '帳號或密碼錯誤' });
  res.json({ token: await createSession(user.id), username: user.username });
});

app.post('/api/signout', requireAuth, async (req, res) => {
  await run(q.deleteSession, [req.token]);
  res.json({ ok: true });
});

app.get('/api/me', requireAuth, (req, res) => {
  res.json({ username: req.user.username });
});

app.post('/api/scores', requireAuth, async (req, res) => {
  const { score } = req.body ?? {};
  if (!Number.isInteger(score) || score < -100 || score > 100) {
    return res.status(400).json({ error: '分數格式錯誤' });
  }
  await run(q.insertScore, [req.user.id, score]);
  res.status(201).json({ ok: true });
});

app.get('/api/scores', requireAuth, async (req, res) => {
  const [stats, recent] = await Promise.all([get(q.scoreStats, [req.user.id]), all(q.recentScores, [req.user.id])]);
  res.json({ stats, recent });
});

export default app;
