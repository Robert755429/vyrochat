/* Copyright (c) 2026 VYRO. All Rights Reserved. */
'use strict';

// ---------- Rate limiting (in memoria, sufficiente per una singola istanza) ----------
const buckets = new Map();

function hit(key, limit, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset <= now) {
    b = { count: 0, reset: now + windowMs };
    buckets.set(key, b);
  }
  b.count++;
  return { ok: b.count <= limit, retryAfter: Math.max(1, Math.ceil((b.reset - now) / 1000)) };
}

setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
}, 60_000).unref();

// ---------- Identificatori (telefono / email) ----------
function normalizeIdentifier(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s || s.length > 254) return null;

  if (s.includes('@')) {
    const email = s.toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { channel: 'email', value: email };
    return null;
  }

  // Telefono: accetta spazi, trattini, parentesi. Senza prefisso assume +39 (Italia).
  if (/[^\d\s().+-]/.test(s)) return null;
  let d = s.replace(/[\s().-]/g, '');
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (!d.startsWith('+')) d = '+39' + d;
  if (!/^\+[1-9]\d{7,14}$/.test(d)) return null;
  return { channel: 'phone', value: d };
}

// ---------- Profilo ----------
const USERNAME_RE = /^[a-z][a-z0-9_]{2,23}$/i;
const RESERVED = new Set(['vyro', 'admin', 'administrator', 'support', 'help', 'staff', 'team', 'root', 'system', 'moderator', 'official', 'api']);

function cleanName(s) {
  const n = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
  return n.length >= 1 && n.length <= 40 ? n : null;
}

function cleanUsername(s) {
  const u = String(s == null ? '' : s).trim().replace(/^@/, '');
  if (!USERNAME_RE.test(u) || RESERVED.has(u.toLowerCase())) return null;
  return u;
}

function escapeLike(s) {
  return String(s).replace(/[\\%_]/g, (c) => '\\' + c);
}

class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra || {};
  }
}

module.exports = { hit, normalizeIdentifier, cleanName, cleanUsername, escapeLike, HttpError, RESERVED };
