/* Copyright (c) 2026 VYRO. All Rights Reserved. */
'use strict';

const crypto = require('node:crypto');
const { HttpError } = require('./util');

const PROD = process.env.NODE_ENV === 'production';
// Chiave per l'HMAC dei codici. Se manca viene generata all'avvio (i codici pendenti si invalidano al riavvio).
const SECRET = process.env.APP_SECRET || crypto.randomBytes(32).toString('hex');

const BREVO_READY = Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM);
const RESEND_READY = Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
const EMAIL_READY = BREVO_READY || RESEND_READY;
const SMS_READY = Boolean(
  process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN &&
  (process.env.TWILIO_MESSAGING_SERVICE_SID || process.env.TWILIO_FROM)
);
// Il login con telefono è attivo solo se Twilio è configurato (o ENABLE_PHONE=true per test in demo).
const PHONE_ENABLED = SMS_READY || process.env.ENABLE_PHONE === 'true';
// Se un canale non ha un provider configurato, il codice viene mostrato a schermo (solo per test).
// Imposta ALLOW_DEMO_CODES=false per disattivare del tutto questa modalità.
const DEMO_ALLOWED = process.env.ALLOW_DEMO_CODES !== 'false';

const hashCode = (identifier, code) =>
  crypto.createHmac('sha256', SECRET).update(identifier + ':' + code).digest('hex');

function codesMatch(identifier, code, storedHash) {
  const a = Buffer.from(hashCode(identifier, code), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const generateCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

function parseFrom(from) { // "Nome <a@b.it>" oppure "a@b.it"
  const m = String(from).match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].replace(/^"|"$/g, '') || 'VYRO', email: m[2] } : { name: 'VYRO', email: String(from).trim() };
}

async function sendEmailBrevo(to, code) {
  const sender = parseFrom(process.env.MAIL_FROM);
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender, to: [{ email: to }],
      subject: `${code} è il tuo codice VYRO`,
      textContent: `Il tuo codice di accesso VYRO è ${code}.\nScade tra 10 minuti. Non condividerlo con nessuno.\n\nSe non l'hai richiesto tu, ignora questa email.`,
      htmlContent: `<div style="font-family:sans-serif;max-width:420px;margin:auto"><h2>VYRO</h2><p>Il tuo codice di accesso è</p><p style="font-size:34px;letter-spacing:8px;font-weight:700">${code}</p><p style="color:#666">Scade tra 10 minuti. Non condividerlo con nessuno.<br>Se non l'hai richiesto tu, ignora questa email.</p></div>`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error('Brevo ' + res.status + ' ' + (await res.text()).slice(0, 200));
}

async function sendEmail(to, code) {
  if (BREVO_READY) return sendEmailBrevo(to, code);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to: [to],
      subject: `${code} è il tuo codice VYRO`,
      text: `Il tuo codice di accesso VYRO è ${code}.\nScade tra 10 minuti. Non condividerlo con nessuno.\n\nSe non l'hai richiesto tu, ignora questa email.`,
      html: `<div style="font-family:sans-serif;max-width:420px;margin:auto"><h2>VYRO</h2><p>Il tuo codice di accesso è</p><p style="font-size:34px;letter-spacing:8px;font-weight:700">${code}</p><p style="color:#666">Scade tra 10 minuti. Non condividerlo con nessuno.<br>Se non l'hai richiesto tu, ignora questa email.</p></div>`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error('Resend ' + res.status + ' ' + (await res.text()).slice(0, 200));
}

async function sendSms(to, code) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const params = new URLSearchParams({ To: to, Body: `VYRO: il tuo codice è ${code}. Non condividerlo con nessuno.` });
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) params.set('MessagingServiceSid', process.env.TWILIO_MESSAGING_SERVICE_SID);
  else params.set('From', process.env.TWILIO_FROM);
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(sid + ':' + process.env.TWILIO_AUTH_TOKEN).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params,
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error('Twilio ' + res.status + ' ' + (await res.text()).slice(0, 200));
}

/** Invia il codice. Ritorna { demo: true } se non c'è un provider e il codice va mostrato a schermo. */
async function sendCode(identity, code) {
  const ready = identity.channel === 'email' ? EMAIL_READY : SMS_READY;
  if (ready) {
    if (identity.channel === 'email') await sendEmail(identity.value, code);
    else await sendSms(identity.value, code);
    return { demo: false };
  }
  if (!DEMO_ALLOWED) throw new HttpError(503, 'Invio codici non configurato per questo canale.');
  console.log(`[DEMO] codice per ${identity.value}: ${code}`);
  return { demo: true };
}

const demoMode = () => ({
  email: !EMAIL_READY && DEMO_ALLOWED,
  phone: !SMS_READY && DEMO_ALLOWED,
});

const providerName = () => (BREVO_READY ? 'Brevo' : RESEND_READY ? 'Resend' : null);

module.exports = { generateCode, hashCode, codesMatch, sendCode, demoMode, providerName, PHONE_ENABLED, PROD };
