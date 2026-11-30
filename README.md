# VYRO

Chat con accesso tramite **telefono o email** (codice a 6 cifre, come Telegram), messaggi in tempo reale, ricerca per @username, conferme di lettura, stato online e "sta scrivendo…".

Zero dipendenze npm: solo Node.js (>= 22.13) con SQLite integrato.

## Provarla in locale
```bash
npm start            # http://localhost:3000
```
Senza provider configurati il codice di verifica appare a schermo (modalità demo).

## Deploy su Render
Il vecchio servizio era uno **Static Site**: non può eseguire un server. Serve un nuovo **Web Service**.

1. Metti questa cartella in un repo GitHub.
2. Render → **New → Blueprint** → scegli il repo (legge `render.yaml`). In alternativa, Web Service manuale: Runtime Node, Build `echo ok`, Start `npm start`, Health check `/healthz`.
3. **Piano Free**: funziona, ma senza disco i dati (account e messaggi) si azzerano a ogni riavvio/deploy, e il servizio si addormenta dopo 15 min senza visite (il primo accesso è lento). Per conservarli passa a un piano a pagamento e decommenta `disk` e `DATA_DIR` in `render.yaml`.
4. Imposta le variabili d'ambiente (vedi sotto).

## Email gratis con Brevo (consigliato, senza dominio)
1. Crea un account su [brevo.com](https://brevo.com) (piano gratuito: 300 email/giorno).
2. *Senders* → aggiungi e **verifica** il tuo indirizzo email (arriva un link di conferma).
3. *SMTP & API* → **API Keys** → crea una chiave.
4. Su Render imposta `BREVO_API_KEY` = la chiave e `MAIL_FROM` = `VYRO <tuaemail@gmail.com>` (lo stesso indirizzo verificato).
5. Imposta `ALLOW_DEMO_CODES=false`.

Se la mail finisce in spam, il primo accesso va segnalato "non è spam": mittenti Gmail via Brevo sono meno affidabili di un dominio proprio.

Il **login con telefono è disattivato** finché non configuri Twilio (a pagamento): la pagina mostra solo l'email.

> Finché non configuri Brevo/Resend il codice appare a schermo (modalità demo): chiunque può entrare come chiunque. Solo per test.

## Sicurezza inclusa
Codici hashati (HMAC), scadenza 10 min, max 5 tentativi, cooldown 45 s, rate limit per IP/identificativo/utente, sessioni con token casuale (solo l'hash è nel DB) in cookie HttpOnly + SameSite + Secure, controllo Origin anti-CSRF, CSP e header di sicurezza, escape di tutto il testo dei messaggi. Numero/email non sono mai visibili agli altri utenti; la ricerca avviene solo per username.

## Limiti attuali
- I messaggi sono su HTTPS ma **non cifrati end-to-end** (il "Vault cifrato" non esiste ancora).
- Solo chat 1-a-1: niente gruppi, allegati, chiamate, notifiche push, bot.
- Una sola istanza (tempo reale e rate limit sono in memoria).
- `pages/privacy.html` è una bozza: va completata (titolare, basi giuridiche, conservazione) prima del lancio pubblico (GDPR).

## Struttura
`server/` API + SSE + file statici · `public/` sito e app · `render.yaml` blueprint
