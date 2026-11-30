/* Copyright (c) 2026 VYRO. All Rights Reserved. */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const db = require('./db');
const otp = require('./otp');
const { hit, normalizeIdentifier, cleanName, cleanUsername, HttpError } = require('./util');

const PORT = Number(process.env.PORT) || 3000;
const PROD = process.env.NODE_ENV === 'production';
const TRUST_PROXY = process.env.TRUST_PROXY ? process.env.TRUST_PROXY === 'true' : PROD;
const SMS_HOURLY_CAP = Number(process.env.SMS_HOURLY_CAP) || 50; // tetto globale anti "SMS pumping"
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const COOKIE = 'vyro_session';
const MIN = 60_000;
const HOUR = 60 * MIN;
const OTP_TTL = 10 * MIN;
const RESEND_MS = 45_000;
const MAX_BODY = 32 * 1024;

// ---------- Helpers HTTP ----------
function sendJson(res, status, data, headers) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(headers || {}),
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    if (!String(req.headers['content-type'] || '').includes('application/json')) {
      return reject(new HttpError(415, 'Content-Type non valido'));
    }
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new HttpError(413, 'Richiesta troppo grande'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        reject(new HttpError(400, 'JSON non valido'));
      }
    });
    req.on('error', reject);
  });
}

function getCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

const isSecure = (req) => PROD || req.headers['x-forwarded-proto'] === 'https';

function sessionCookie(req, token, maxAgeSec) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${isSecure(req) ? '; Secure' : ''}`;
}

function clientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  if (TRUST_PROXY && xf) return String(xf).split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

const currentUser = (req) => db.userFromToken(getCookie(req, COOKIE));

// ---------- Serializzazione ----------
const clients = new Map(); // userId -> Set<res>
const isOnline = (id) => id === db.BOT_ID || (clients.get(id) ? clients.get(id).size > 0 : false);

const pub = (u) => ({
  id: u.id,
  name: u.name,
  username: u.username,
  is_bot: Boolean(u.is_bot),
  online: isOnline(u.id),
  last_seen: u.last_seen,
});

const me = (u) => ({
  id: u.id,
  name: u.name,
  username: u.username,
  phone: u.phone,
  email: u.email,
  needsProfile: !u.name || !u.username,
});

const msgOut = (m) => ({ id: m.id, from: m.sender_id, to: m.recipient_id, text: m.text, created_at: m.created_at, read_at: m.read_at });

// ---------- SSE (tempo reale) ----------
function emit(userId, event, data) {
  const set = clients.get(userId);
  if (!set) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of set) res.write(payload);
}

function broadcastPresence(user, online) {
  const data = { id: user.id, online, last_seen: Date.now() };
  for (const peerId of db.partners(user.id)) emit(peerId, 'presence', data);
}

function handleEvents(req, res, user) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');

  let set = clients.get(user.id);
  if (!set) { set = new Set(); clients.set(user.id, set); }
  set.add(res);
  if (set.size === 1) broadcastPresence(user, true);

  const hb = setInterval(() => res.write(': hb\n\n'), 25_000);
  req.on('close', () => {
    clearInterval(hb);
    set.delete(res);
    if (set.size === 0) {
      clients.delete(user.id);
      db.touchSeen(user.id);
      broadcastPresence(user, false);
    }
  });
}

// ---------- API ----------
async function api(req, res, url) {
  const route = req.method + ' ' + url.pathname;

  // Protezione CSRF: se c'è un Origin deve coincidere con l'host.
  if (req.method !== 'GET' && req.headers.origin) {
    let host = '';
    try { host = new URL(req.headers.origin).host; } catch { /* ignora */ }
    if (host !== req.headers.host) throw new HttpError(403, 'Origine non consentita');
  }

  // --- Pubbliche ---
  if (route === 'GET /api/config') return sendJson(res, 200, { demo: otp.demoMode(), phoneEnabled: otp.PHONE_ENABLED });

  if (route === 'POST /api/auth/request') {
    const body = await readJson(req);
    const id = normalizeIdentifier(body.identifier);
    if (!id) throw new HttpError(400, "Inserisci un numero di telefono (es. +39 333 1234567) o un'email valida.");

    if (id.channel === 'phone' && !otp.PHONE_ENABLED) throw new HttpError(400, 'Il login con telefono non è disponibile: usa la tua email.');

    const ip = clientIp(req);
    if (!hit('otp:ip:' + ip, 20, HOUR).ok) throw new HttpError(429, 'Troppi tentativi. Riprova più tardi.');

    const last = db.lastOtp(id.value);
    if (last && Date.now() - last.created_at < RESEND_MS) {
      const retryAfter = Math.ceil((RESEND_MS - (Date.now() - last.created_at)) / 1000);
      throw new HttpError(429, `Attendi ${retryAfter}s prima di richiedere un nuovo codice.`, { retryAfter });
    }
    if (!hit('otp:id:' + id.value, 5, HOUR).ok) throw new HttpError(429, 'Troppi codici richiesti. Riprova tra un po\'.');
    if (id.channel === 'phone' && !hit('otp:sms:global', SMS_HOURLY_CAP, HOUR).ok) {
      throw new HttpError(503, 'Servizio SMS temporaneamente non disponibile. Prova con l\'email.');
    }

    const code = otp.generateCode();
    const otpId = db.createOtp(id.value, otp.hashCode(id.value, code), OTP_TTL);
    let result;
    try {
      result = await otp.sendCode(id, code);
    } catch (err) {
      db.deleteOtp(otpId);
      if (err instanceof HttpError) throw err;
      console.error('Invio codice fallito:', err.message);
      throw new HttpError(502, 'Impossibile inviare il codice. Riprova tra poco.');
    }
    return sendJson(res, 200, {
      ok: true,
      channel: id.channel,
      identifier: id.value,
      resendIn: RESEND_MS / 1000,
      demoCode: result.demo ? code : undefined,
    });
  }

  if (route === 'POST /api/auth/verify') {
    const body = await readJson(req);
    const id = normalizeIdentifier(body.identifier);
    const code = String(body.code == null ? '' : body.code).replace(/\s/g, '');
    if (!id || !/^\d{6}$/.test(code)) throw new HttpError(400, 'Inserisci il codice a 6 cifre.');
    if (!hit('verify:ip:' + clientIp(req), 30, 10 * MIN).ok) throw new HttpError(429, 'Troppi tentativi. Riprova più tardi.');

    const row = db.validOtp(id.value);
    if (!row) throw new HttpError(400, 'Codice scaduto o non richiesto. Richiedine uno nuovo.');
    if (row.attempts >= 5) {
      db.deleteOtp(row.id);
      throw new HttpError(429, 'Troppi tentativi errati. Richiedi un nuovo codice.');
    }
    if (!otp.codesMatch(id.value, code, row.code_hash)) {
      db.bumpOtp(row.id);
      throw new HttpError(400, 'Codice errato.');
    }

    db.deleteOtps(id.value);
    let user = db.findUser(id.channel, id.value);
    if (!user) user = db.createUser(id.channel, id.value);
    const token = db.createSession(user.id, req.headers['user-agent']);
    return sendJson(res, 200, { user: me(user) }, { 'Set-Cookie': sessionCookie(req, token, 90 * 24 * 3600) });
  }

  if (route === 'POST /api/auth/logout') {
    db.deleteSession(getCookie(req, COOKIE));
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
  }

  // --- Autenticate ---
  const user = currentUser(req);
  if (!user) throw new HttpError(401, 'Non autenticato');

  if (route === 'GET /api/me') return sendJson(res, 200, { user: me(user) });

  if (route === 'PATCH /api/me') {
    const body = await readJson(req);
    const name = cleanName(body.name);
    const username = cleanUsername(body.username);
    if (!name) throw new HttpError(400, 'Inserisci un nome (max 40 caratteri).');
    if (!username) throw new HttpError(400, 'Username non valido: 3-24 caratteri, lettere, numeri e _, deve iniziare con una lettera.');
    if (db.usernameTaken(username, user.id)) throw new HttpError(409, 'Questo username è già in uso.');
    let updated;
    try { updated = db.updateProfile(user.id, name, username); }
    catch { throw new HttpError(409, 'Questo username è già in uso.'); }
    return sendJson(res, 200, { user: me(updated) });
  }

  if (route === 'GET /api/username/check') {
    const raw = url.searchParams.get('u') || '';
    const u = cleanUsername(raw);
    if (!u) return sendJson(res, 200, { valid: false, available: false });
    return sendJson(res, 200, { valid: true, available: !db.usernameTaken(u, user.id) });
  }

  if (route === 'GET /api/users/search') {
    const term = (url.searchParams.get('q') || '').trim().replace(/^@/, '');
    if (term.length < 3 || term.length > 24) return sendJson(res, 200, { users: [] });
    if (!hit('search:' + user.id, 30, MIN).ok) throw new HttpError(429, 'Troppe ricerche, rallenta un attimo.');
    return sendJson(res, 200, { users: db.searchUsers(user.id, term).map(pub) });
  }

  if (route === 'GET /api/chats') {
    const chats = db.chats(user.id).map((r) => ({
      peer: pub(r),
      last: { id: r.mid, from_me: r.sender_id === user.id, text: r.text, created_at: r.created_at, read_at: r.read_at },
      unread: r.unread,
    }));
    return sendJson(res, 200, { chats });
  }

  if (route === 'GET /api/messages') {
    const peerId = Number(url.searchParams.get('with'));
    if (!Number.isInteger(peerId) || !db.getUser(peerId)) throw new HttpError(404, 'Utente non trovato');
    const before = Number(url.searchParams.get('before')) || null;
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 40, 1), 100);
    const rows = db.history(user.id, peerId, before, limit + 1);
    const hasMore = rows.length > limit;
    const slice = hasMore ? rows.slice(1) : rows; // history() è già in ordine cronologico
    return sendJson(res, 200, { messages: slice.map(msgOut), hasMore });
  }

  if (route === 'POST /api/messages') {
    const body = await readJson(req);
    const to = Number(body.to);
    const text = String(body.text == null ? '' : body.text).replace(/\r\n/g, '\n').trim();
    if (!text || text.length > 2000) throw new HttpError(400, 'Il messaggio deve avere da 1 a 2000 caratteri.');
    const peer = Number.isInteger(to) ? db.getUser(to) : null;
    if (!peer || !peer.username) throw new HttpError(404, 'Utente non trovato');
    if (peer.id === user.id) throw new HttpError(400, 'Non puoi scrivere a te stesso.');
    if (peer.is_bot) throw new HttpError(403, 'Questo canale è in sola lettura.');
    if (!hit('msg:' + user.id, 30, 10_000).ok) throw new HttpError(429, 'Stai scrivendo troppo velocemente.');

    const message = msgOut(db.insertMessage(user.id, peer.id, text));
    emit(peer.id, 'msg', { message, peer: pub(user) });
    emit(user.id, 'msg', { message, peer: pub(peer) }); // sincronizza le altre schede/dispositivi
    return sendJson(res, 201, { message });
  }

  if (route === 'POST /api/read') {
    const body = await readJson(req);
    const peerId = Number(body.with);
    if (!Number.isInteger(peerId)) throw new HttpError(400, 'Richiesta non valida');
    const upTo = db.markRead(user.id, peerId);
    if (upTo) emit(peerId, 'read', { by: user.id, upTo, at: Date.now() });
    return sendJson(res, 200, { ok: true });
  }

  if (route === 'POST /api/typing') {
    const body = await readJson(req);
    const peerId = Number(body.to);
    if (Number.isInteger(peerId) && hit('typing:' + user.id, 1, 1500).ok) emit(peerId, 'typing', { from: user.id });
    return sendJson(res, 200, { ok: true });
  }

  if (route === 'GET /api/events') return handleEvents(req, res, user);

  throw new HttpError(404, 'Endpoint non trovato');
}

// ---------- File statici ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.json', '.svg', '.txt']);
const gzCache = new Map();

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; " +
    "connect-src 'self'; form-action 'self' https://formspree.io; frame-ancestors 'none'; base-uri 'self'",
  ...(PROD ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
};

function redirect(res, location) {
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}

function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { rel = null; }
  if (!rel || rel.includes('\0')) throw new HttpError(400, 'Percorso non valido');

  if (rel === '/') rel = '/index.html';
  else if (rel === '/login') rel = '/login.html';
  else if (rel === '/chat') rel = '/chat.html';
  else if (rel.endsWith('/')) rel += 'index.html';

  // Gate lato server: niente chat senza sessione; niente login se già dentro con profilo completo.
  if (rel === '/chat.html' || rel === '/login.html') {
    const user = currentUser(req);
    if (rel === '/chat.html' && !user) return redirect(res, '/login.html');
    if (rel === '/login.html' && user && user.name && user.username) return redirect(res, '/chat.html');
  }

  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) throw new HttpError(403, 'Accesso negato');

  let stat;
  try { stat = fs.statSync(file); } catch { stat = null; }
  if (!stat || !stat.isFile()) throw new HttpError(404, 'Pagina non trovata');

  const ext = path.extname(file).toLowerCase();
  const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    ETag: etag,
    'Cache-Control': ['.png', '.jpg', '.jpeg', '.webp', '.ico'].includes(ext) ? 'public, max-age=86400' : 'no-cache',
    Vary: 'Accept-Encoding',
    ...SECURITY_HEADERS,
  };

  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }

  const wantsGzip = COMPRESSIBLE.has(ext) && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
  if (wantsGzip) {
    let entry = gzCache.get(file);
    if (!entry || entry.etag !== etag) {
      entry = { etag, buf: zlib.gzipSync(fs.readFileSync(file)) };
      gzCache.set(file, entry);
    }
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': entry.buf.length });
    return res.end(req.method === 'HEAD' ? undefined : entry.buf);
  }
  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

// ---------- Server ----------
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }

    if (url.pathname.startsWith('/api/')) {
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
      return await api(req, res, url);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Metodo non consentito');
    return serveStatic(req, res, url.pathname);
  } catch (err) {
    if (res.headersSent) return res.end();
    const status = err instanceof HttpError ? err.status : 500;
    if (status === 500) console.error(err);
    const wantsJson = String(req.url).startsWith('/api/');
    if (wantsJson) return sendJson(res, status, { error: status === 500 ? 'Errore interno' : err.message, ...(err.extra || {}) });
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', ...SECURITY_HEADERS });
    res.end(`<!DOCTYPE html><meta charset="utf-8"><link rel="stylesheet" href="/css/styles.css"><body style="padding:40px;text-align:center"><h1>${status}</h1><p>${status === 404 ? 'Pagina non trovata' : 'Errore'}</p><p><a href="/">← Torna a VYRO</a></p>`);
  }
});

server.keepAliveTimeout = 65_000; // > timeout del proxy di Render

server.listen(PORT, () => {
  const demo = otp.demoMode();
  console.log(`VYRO in ascolto sulla porta ${PORT}`);
  console.log(`Codici email: ${demo.email ? 'DEMO (mostrati a schermo)' : 'inviati via ' + otp.providerName()}`);
  console.log(`Login telefono: ${otp.PHONE_ENABLED ? (demo.phone ? 'attivo in DEMO' : 'attivo via Twilio') : 'disattivato (solo email)'}`);
});

setInterval(() => { try { db.cleanup(); } catch (e) { console.error(e); } }, HOUR).unref();
db.cleanup();

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    console.log(sig + ' ricevuto, chiusura…');
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
