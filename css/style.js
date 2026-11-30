/* Copyright (c) 2026 VYRO. All Rights Reserved. */
*{margin:0;padding:0;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
:root{--grad:linear-gradient(90deg,#7C3AED,#2563EB);--text:#fff;--muted-2:#9CA3AF;--line-strong:#2A2A44;--ring:0 0 0 3px rgba(124,58,237,.35);--shadow:0 20px 50px rgba(0,0,0,.5)}
body{background:#0A0A14;color:#fff;min-height:100vh}
a{color:#fff;text-decoration:none}
.landing{display:flex;flex-direction:column;align-items:center;padding:24px 20px;text-align:center}
.logo{font-size:42px;font-weight:900;letter-spacing:4px;margin-top:40px;background:var(--grad);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.tag{color:var(--muted-2);margin-top:6px}
.landing h1{font-size:32px;margin-top:48px;line-height:1.2;max-width:420px}
.landing h1 span{background:var(--grad);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.landing p{color:var(--muted-2);margin-top:16px;line-height:1.6;max-width:420px}
.features{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:28px;max-width:440px}
.feat{background:#1A1A2E;border:1px solid var(--line-strong);padding:10px 14px;border-radius:20px;font-size:14px}
.gallery{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:28px;max-width:900px}
.gallery img{width:280px;border-radius:18px;border:1px solid var(--line-strong);object-fit:cover}
.box{background:#13131F;border:1px solid var(--line-strong);border-radius:20px;padding:22px;width:100%;max-width:420px;margin-top:32px}
.box h2{font-size:18px}.box p{font-size:14px}
input{width:100%;padding:15px;border-radius:12px;border:1px solid #333;background:#0A0A14;color:#fff;margin-top:16px;font-size:16px;outline:none}
input:focus{border-color:#7C3AED}
button{width:100%;padding:15px;border:none;border-radius:12px;margin-top:12px;background:var(--grad);color:#fff;font-weight:700;font-size:16px;cursor:pointer}
.small{font-size:12px;color:#6B7280;margin-top:12px}
.btn-enter{display:block;margin-top:14px;font-weight:700}
footer{margin-top:auto;padding-top:40px;color:var(--muted-2);font-size:14px;text-align:center;line-height:2}
footer a{margin:0 10px}
.auth-page{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px}
.auth__card{background:#13131F;border:1px solid var(--line-strong);border-radius:22px;padding:32px 26px;width:100%;max-width:400px}
.auth__logo-img{width:120px;display:block;margin:0 auto 12px}
.auth__title{font-size:1.7rem;text-align:center}.auth__sub{text-align:center;color:var(--muted-2);margin:8px 0 20px}
.field{margin-top:14px}.field label{display:block;font-size:14px;margin-bottom:6px}.field__row{display:flex;gap:8px}.field__row button{width:52px;margin:0}.field__error{color:#F87171;font-size:12px;min-height:16px}
.check{display:flex;gap:8px;align-items:center;margin-top:14px;font-size:14px}.check input{width:auto;margin:0}
.auth__links{display:flex;justify-content:space-between;margin-top:14px}.auth__links button{background:none;width:auto;padding:0;font-size:13px;color:#A78BFA}
.auth__hint{text-align:center;color:var(--muted-2);font-size:12px;margin-top:14px}
.app{display:flex;min-height:100vh}.sidebar{width:340px;border-right:1px solid var(--line-strong);display:flex;flex-direction:column;padding:14px;background:#0F0F1D}
.sidebar__top{display:flex;justify-content:space-between;align-items:center}.brand__logo-img{width:32px;height:32px;object-fit:contain}.brand__name{font-weight:900;letter-spacing:3px}
.sidebar__actions{display:flex;gap:8px}.icon-btn{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:#1A1A2E;padding:0}
.avatar{width:44px;height:44px;border-radius:50%;background:var(--grad);display:grid;place-items:center;font-weight:800;flex-shrink:0}.avatar--sm{width:40px;height:40px}.avatar--me{width:40px;height:40px}
.search{margin-top:14px}.search input{margin:0}.search__clear{margin-top:8px}
.sidebar__label{margin:16px 0 8px;color:var(--muted-2);font-size:13px}.contacts{list-style:none;flex:1;overflow:auto}.contact{display:flex;gap:10px;width:100%;background:none;text-align:left;padding:10px;border-radius:12px}.contact.is-active{background:#1A1A2E}.contact__body{flex:1;min-width:0}.contact__top,.contact__bottom{display:flex;justify-content:space-between;gap:8px}.contact__preview{color:var(--muted-2);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.contact__badge{background:var(--grad);min-width:20px;height:20px;border-radius:10px;display:grid;place-items:center;font-size:11px;padding:0 5px}
.sidebar__foot{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line-strong);padding-top:12px}.me-info__status{font-size:12px;color:var(--muted-2)}.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#22C55E}.link-btn{width:auto;background:none;padding:0;color:#A78BFA}
.chat{flex:1;display:flex;flex-direction:column}.chat__top{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line-strong)}.chat__who{flex:1}.chat__status{font-size:12px;color:#22C55E}.chat__actions{display:flex;gap:8px}.chat__actions .icon-btn{margin:0}
.messages{flex:1;overflow:auto;padding:18px;display:flex;flex-direction:column;gap:10px}.msg{display:flex}.msg--me{justify-content:flex-end}.msg--them{justify-content:flex-start}.bubble{max-width:70%;background:#1A1A2E;padding:10px 12px;border-radius:16px}.msg--me .bubble{background:var(--grad)}.bubble__meta{font-size:11px;opacity:.7;text-align:right;margin-top:4px}.day{text-align:center;color:var(--muted-2);font-size:12px;margin:8px 0}.typing{display:flex;gap:4px;background:#1A1A2E;padding:12px;border-radius:16px}.typing i{width:6px;height:6px;background:#fff;border-radius:50%;animation:blink 1s infinite}.typing i:nth-child(2){animation-delay:.2s}.typing i:nth-child(3){animation-delay:.4s}@keyframes blink{0%,100%{opacity:.3}50%{opacity:1}}
.composer{display:flex;gap:10px;padding:14px;border-top:1px solid var(--line-strong);align-items:center}.composer__plus{flex-shrink:0;margin:0}.composer__input{margin:0;flex:1}.composer__send{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;padding:0;margin:0;flex-shrink:0}
.toast{position:fixed;left:50%;bottom:26px;transform:translate(-50%,14px);background:#241A3D;border:1px solid var(--line-strong);padding:10px 16px;border-radius:12px;font-size:14px;opacity:0;pointer-events:none;transition:.2s;z-index:50}.toast.is-visible{opacity:1;transform:translate(-50%,0)}
@media(max-width:900px){.sidebar{flex:1 1 100%;width:100%;border-right:0}.chat{position:fixed;inset:0;z-index:20;width:100%;transform:translateX(100%);transition:.28s;background:#0A0A14}.chat.is-open{transform:translateX(0)}.chat__back{display:grid!important}.msg .bubble{max-width:82%}}
@media(prefers-reduced-motion:reduce){*{transition-duration:.001ms!important;animation-duration:.001ms!important}}

/* ===== Login a passi ===== */
.seg{display:flex;gap:4px;background:#0A0A14;border:1px solid var(--line-strong);border-radius:12px;padding:4px}
.seg__btn{margin:0;padding:10px;background:none;font-size:14px;font-weight:600;color:var(--muted-2);border-radius:9px}
.seg__btn.is-active{background:#241A3D;color:#fff}
.field__hint{font-size:12px;color:var(--muted-2);margin-top:6px;min-height:16px}
.field__hint.is-good{color:#22C55E}.field__hint.is-bad{color:#F87171}
.form-error{color:#F87171;font-size:13px;min-height:18px;margin-top:10px;text-align:center}
.btn{margin-top:6px}.btn:disabled{opacity:.6;cursor:default}
.btn--ghost{background:#1A1A2E;border:1px solid var(--line-strong)}
.code-input{text-align:center;font-size:28px;letter-spacing:12px;font-weight:700;padding-left:24px}
.demo-box{background:#241A3D;border:1px dashed #7C3AED;border-radius:12px;padding:12px;font-size:13px;line-height:1.5;margin-bottom:6px}
.demo-box__code{font-size:30px;letter-spacing:8px;font-weight:800;text-align:center;margin-top:6px}
.auth__links button:disabled{color:var(--muted-2);cursor:default}
.auth__hint a{color:#A78BFA}

/* ===== Chat reale ===== */
.avatar{position:relative;color:#fff}
.avatar__badge{position:absolute;right:0;bottom:0;width:12px;height:12px;border-radius:50%;background:#22C55E;border:2px solid #0F0F1D}
.contact{align-items:center;color:#fff}.contact:hover{background:#15152A}
.contact__name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.contact__time{font-size:12px;color:var(--muted-2);flex-shrink:0}
.contact .you{color:#A78BFA}
.contacts__empty{color:var(--muted-2);font-size:14px;text-align:center;padding:24px 12px;line-height:1.5}
.sidebar__label{list-style:none}
.chat__status.is-offline{color:var(--muted-2)}
.bubble{white-space:pre-wrap;overflow-wrap:anywhere}
.bubble__meta{display:flex;justify-content:flex-end;align-items:center;gap:4px}
.tick{width:16px;height:10px;opacity:.7}.tick.is-read{color:#67E8F9;opacity:1}
.more-btn{width:auto;align-self:center;margin:0 0 6px;padding:8px 14px;font-size:13px;background:#1A1A2E;border:1px solid var(--line-strong);color:#A78BFA}
.composer__input:disabled{opacity:.5}.composer__send:disabled{opacity:.5;cursor:default}
.chat__empty{display:none;flex:1;align-items:center;justify-content:center;text-align:center;color:var(--muted-2);padding:24px;line-height:1.6}
.chat__empty-title{color:#fff;font-size:20px;font-weight:700;margin-bottom:6px}
.chat.is-empty .chat__empty{display:flex}
.chat.is-empty .chat__top,.chat.is-empty .messages,.chat.is-empty .composer{display:none}
.chat__back{display:none}
.chat{min-width:0;height:100vh}.sidebar{height:100vh}

/* ===== Modale profilo ===== */
.modal{position:fixed;inset:0;background:rgba(0,0,0,.6);display:grid;place-items:center;padding:20px;z-index:60}
.modal[hidden]{display:none}
.modal__card{background:#13131F;border:1px solid var(--line-strong);border-radius:20px;padding:24px;width:100%;max-width:380px}
.modal__meta{color:var(--muted-2);font-size:14px;margin:4px 0 8px}

/* ===== Rifiniture ===== */
.avatar{padding:0;margin:0;font-size:15px;line-height:1;overflow:visible}
.avatar--sm{font-size:14px}
.search{position:relative}.search input{padding-right:46px}
.search__clear{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:30px;height:30px;padding:0;margin:0;border-radius:50%;background:#241A3D;font-size:16px;line-height:1}
.search__clear[hidden]{display:none}
.seg[hidden]{display:none}
