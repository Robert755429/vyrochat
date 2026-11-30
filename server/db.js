/* Copyright (c) 2026 VYRO. All Rights Reserved. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { escapeLike } = require('./util');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'vyro.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT UNIQUE,
  email TEXT UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  username TEXT UNIQUE COLLATE NOCASE,
  is_bot INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS otps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  identifier TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_otps_ident ON otps(identifier);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  user_agent TEXT
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id INTEGER NOT NULL REFERENCES users(id),
  recipient_id INTEGER NOT NULL REFERENCES users(id),
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_msg_pair ON messages(sender_id, recipient_id, id);
CREATE INDEX IF NOT EXISTS idx_msg_rcpt ON messages(recipient_id, sender_id, read_at);
`);

const SESSION_TTL = 90 * 24 * 3600 * 1000;
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

const q = {
  userById: db.prepare('SELECT * FROM users WHERE id = ?'),
  userByPhone: db.prepare('SELECT * FROM users WHERE phone = ?'),
  userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
  userByUsername: db.prepare('SELECT id FROM users WHERE username = ?'),
  insertUser: db.prepare('INSERT INTO users (phone, email, name, created_at, last_seen) VALUES (?, ?, \'\', ?, ?)'),
  updateProfile: db.prepare('UPDATE users SET name = ?, username = ? WHERE id = ?'),
  touchSeen: db.prepare('UPDATE users SET last_seen = ? WHERE id = ?'),
  search: db.prepare(`SELECT id, name, username, is_bot, last_seen FROM users
    WHERE id != :me AND is_bot = 0 AND username IS NOT NULL AND username LIKE :p ESCAPE '\\'
    ORDER BY username LIMIT 20`),

  insertSession: db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, user_agent) VALUES (?, ?, ?, ?)'),
  sessionUser: db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.created_at > ?`),
  deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
  purgeSessions: db.prepare('DELETE FROM sessions WHERE created_at <= ?'),

  lastOtp: db.prepare('SELECT * FROM otps WHERE identifier = ? ORDER BY id DESC LIMIT 1'),
  insertOtp: db.prepare('INSERT INTO otps (identifier, code_hash, expires_at, created_at) VALUES (?, ?, ?, ?)'),
  validOtp: db.prepare('SELECT * FROM otps WHERE identifier = ? AND expires_at > ? ORDER BY id DESC LIMIT 1'),
  bumpOtp: db.prepare('UPDATE otps SET attempts = attempts + 1 WHERE id = ?'),
  deleteOtp: db.prepare('DELETE FROM otps WHERE id = ?'),
  deleteOtps: db.prepare('DELETE FROM otps WHERE identifier = ?'),
  purgeOtps: db.prepare('DELETE FROM otps WHERE expires_at <= ?'),

  chats: db.prepare(`SELECT u.id, u.name, u.username, u.is_bot, u.last_seen,
      m.id AS mid, m.sender_id, m.text, m.created_at, m.read_at,
      (SELECT COUNT(*) FROM messages x WHERE x.sender_id = u.id AND x.recipient_id = :me AND x.read_at IS NULL) AS unread
    FROM users u
    JOIN messages m ON m.id = (
      SELECT MAX(id) FROM messages
      WHERE (sender_id = :me AND recipient_id = u.id) OR (sender_id = u.id AND recipient_id = :me))
    ORDER BY m.id DESC`),
  history: db.prepare(`SELECT id, sender_id, recipient_id, text, created_at, read_at FROM messages
    WHERE ((sender_id = :me AND recipient_id = :peer) OR (sender_id = :peer AND recipient_id = :me))
      AND (:before IS NULL OR id < :before)
    ORDER BY id DESC LIMIT :limit`),
  insertMessage: db.prepare('INSERT INTO messages (sender_id, recipient_id, text, created_at) VALUES (?, ?, ?, ?)'),
  messageById: db.prepare('SELECT id, sender_id, recipient_id, text, created_at, read_at FROM messages WHERE id = ?'),
  maxUnreadId: db.prepare('SELECT MAX(id) AS id FROM messages WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL'),
  markRead: db.prepare('UPDATE messages SET read_at = ? WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL'),
  partners: db.prepare(`SELECT DISTINCT CASE WHEN sender_id = :me THEN recipient_id ELSE sender_id END AS id
    FROM messages WHERE sender_id = :me OR recipient_id = :me`),
  bot: db.prepare('SELECT * FROM users WHERE is_bot = 1 LIMIT 1'),
  insertBot: db.prepare('INSERT INTO users (name, username, is_bot, created_at, last_seen) VALUES (\'VYRO Team\', \'vyro\', 1, ?, ?)'),
};

const now = () => Date.now();

function ensureBot() {
  let bot = q.bot.get();
  if (!bot) {
    q.insertBot.run(now(), now());
    bot = q.bot.get();
  }
  return bot.id;
}
const BOT_ID = ensureBot();

module.exports = {
  BOT_ID,
  getUser: (id) => q.userById.get(id) || null,
  findUser: (channel, value) => (channel === 'phone' ? q.userByPhone : q.userByEmail).get(value) || null,
  createUser(channel, value) {
    const t = now();
    const r = q.insertUser.run(channel === 'phone' ? value : null, channel === 'email' ? value : null, t, t);
    const user = q.userById.get(Number(r.lastInsertRowid));
    // Messaggio di benvenuto dal canale ufficiale
    q.insertMessage.run(BOT_ID, user.id, 'Benvenuto su VYRO ✨', t);
    q.insertMessage.run(BOT_ID, user.id, 'Cerca un amico per username (es. @mario) dalla barra di ricerca e inizia a chattare.', t + 1);
    return user;
  },
  usernameTaken: (u, exceptId) => {
    const row = q.userByUsername.get(u);
    return Boolean(row && row.id !== exceptId);
  },
  updateProfile(id, name, username) {
    q.updateProfile.run(name, username, id);
    return q.userById.get(id);
  },
  touchSeen: (id) => q.touchSeen.run(now(), id),
  searchUsers: (me, prefix) => q.search.all({ me, p: escapeLike(prefix) + '%' }),

  createSession(userId, userAgent) {
    const token = crypto.randomBytes(32).toString('base64url');
    q.insertSession.run(sha256(token), userId, now(), String(userAgent || '').slice(0, 200));
    return token;
  },
  userFromToken: (token) => (token ? q.sessionUser.get(sha256(token), now() - SESSION_TTL) || null : null),
  deleteSession: (token) => token && q.deleteSession.run(sha256(token)),

  lastOtp: (identifier) => q.lastOtp.get(identifier) || null,
  createOtp(identifier, codeHash, ttlMs) {
    const r = q.insertOtp.run(identifier, codeHash, now() + ttlMs, now());
    return Number(r.lastInsertRowid);
  },
  validOtp: (identifier) => q.validOtp.get(identifier, now()) || null,
  bumpOtp: (id) => q.bumpOtp.run(id),
  deleteOtp: (id) => q.deleteOtp.run(id),
  deleteOtps: (identifier) => q.deleteOtps.run(identifier),

  chats: (me) => q.chats.all({ me }),
  history: (me, peer, before, limit) => q.history.all({ me, peer, before: before || null, limit }).reverse(),
  insertMessage(from, to, text) {
    const r = q.insertMessage.run(from, to, text, now());
    return q.messageById.get(Number(r.lastInsertRowid));
  },
  markRead(me, peer) {
    const row = q.maxUnreadId.get(peer, me);
    if (!row || !row.id) return 0;
    q.markRead.run(now(), peer, me);
    return row.id;
  },
  partners: (me) => q.partners.all({ me }).map((r) => r.id),

  cleanup() {
    q.purgeOtps.run(now());
    q.purgeSessions.run(now() - SESSION_TTL);
  },
};
