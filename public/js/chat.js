/* Copyright (c) 2026 VYRO. All Rights Reserved. */
(function () {
  "use strict";
  var MOBILE = 900;
  var PALETTE = [["#7C3AED", "#2563EB"], ["#2563EB", "#22D3EE"], ["#A855F7", "#EC4899"], ["#0EA5E9", "#7C3AED"], ["#7C3AED", "#F472B6"], ["#2563EB", "#14B8A6"]];
  var $ = function (id) { return document.getElementById(id); };
  var el = {
    contacts: $("contacts"), empty: $("contactsEmpty"), search: $("search"), clear: $("searchClear"),
    messages: $("messages"), composer: $("composer"), input: $("messageInput"), send: $("sendBtn"),
    chat: $("chat"), back: $("backBtn"), avatar: $("chatAvatar"), name: $("chatName"), status: $("chatStatus"),
    meName: $("meName"), meUser: $("meUser"), meBtn: $("meBtn"), toast: $("toast")
  };
  var state = { me: null, chats: [], peers: {}, msgs: {}, active: null, typing: {}, search: { q: "", users: [] }, sse: null, sseOpened: false };
  var toastTimer = null, searchTimer = null, lastTypingSent = 0;

  // ---------- util ----------
  function api(path, body, method) {
    return fetch(path, {
      method: method || (body ? "POST" : "GET"),
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined, credentials: "same-origin"
    }).then(function (r) {
      if (r.status === 401) { window.location.href = "login.html"; throw new Error("Sessione scaduta"); }
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error(d.error || "Errore di rete"); e.status = r.status; throw e; }
        return d;
      });
    });
  }
  function toast(msg) { el.toast.textContent = msg; el.toast.classList.add("is-visible"); clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.toast.classList.remove("is-visible"); }, 2400); }
  function isMobile() { return window.innerWidth <= MOBILE; }
  function pad(n) { return String(n).padStart(2, "0"); }
  function hhmm(ts) { var d = new Date(ts); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function dayLabel(ts) {
    var d = new Date(ts), n = new Date(), y = new Date(); y.setDate(n.getDate() - 1);
    if (sameDay(d, n)) return "Oggi"; if (sameDay(d, y)) return "Ieri";
    return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear();
  }
  function listTime(ts) { var d = new Date(ts), n = new Date(), y = new Date(); y.setDate(n.getDate() - 1); if (sameDay(d, n)) return hhmm(ts); if (sameDay(d, y)) return "Ieri"; return pad(d.getDate()) + "/" + pad(d.getMonth() + 1); }
  function initials(name) { var p = String(name || "?").trim().split(/\s+/); var s = p[0].charAt(0); if (p.length > 1) s += p[p.length - 1].charAt(0); return s.toUpperCase() || "?"; }
  function paint(node, peer, sm) {
    var c = PALETTE[peer.id % PALETTE.length];
    node.style.background = "linear-gradient(135deg," + c[0] + "," + c[1] + ")";
    node.textContent = peer.is_bot ? "VY" : initials(peer.name);
    node.classList.toggle("avatar--sm", Boolean(sm));
  }
  function statusText(p) {
    if (p.is_bot) return "canale ufficiale";
    if (p.online) return "online";
    if (!p.last_seen) return "offline";
    var d = new Date(p.last_seen);
    return sameDay(d, new Date()) ? "ultimo accesso alle " + hhmm(p.last_seen) : "ultimo accesso " + dayLabel(p.last_seen).toLowerCase();
  }
  var TICK1 = '<svg class="tick" viewBox="0 0 20 12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5 7.6 10 15 2"/></svg>';
  var TICK2 = '<svg class="tick is-read" viewBox="0 0 20 12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1 6.5 4.6 10 11 2"/><path d="M8.5 6.5 12 10 18.5 2"/></svg>';
  function tick(read) { return read ? TICK2 : TICK1; }

  // ---------- stato chat ----------
  function chatOf(id) { for (var i = 0; i < state.chats.length; i++) if (state.chats[i].peer.id === id) return state.chats[i]; return null; }
  function peerOf(id) { var c = chatOf(id); return (c && c.peer) || state.peers[id] || null; }
  function rememberPeer(p) { if (!p) return; state.peers[p.id] = p; var c = chatOf(p.id); if (c) c.peer = p; }
  function sortChats() { state.chats.sort(function (a, b) { return b.last.id - a.last.id; }); }
  function totalUnread() { return state.chats.reduce(function (n, c) { return n + (c.unread || 0); }, 0); }
  function updateTitle() { var n = totalUnread(); document.title = (n ? "(" + n + ") " : "") + "VYRO · Chat"; }
  function bumpChat(peer, msg, unreadDelta) {
    var c = chatOf(peer.id);
    var last = { id: msg.id, from_me: msg.from === state.me.id, text: msg.text, created_at: msg.created_at, read_at: msg.read_at };
    if (!c) { c = { peer: peer, last: last, unread: 0 }; state.chats.push(c); } else if (msg.id >= c.last.id) c.last = last;
    c.unread = Math.max(0, (c.unread || 0) + unreadDelta);
    sortChats();
  }
  function visible() { return document.visibilityState === "visible"; }

  // ---------- rendering ----------
  function contactRow(peer, last, unread) {
    var li = document.createElement("li"), btn = document.createElement("button");
    btn.type = "button"; btn.className = "contact" + (peer.id === state.active ? " is-active" : ""); btn.dataset.id = peer.id;
    var av = document.createElement("div"); av.className = "avatar"; paint(av, peer);
    if (peer.online && !peer.is_bot) { var b = document.createElement("span"); b.className = "avatar__badge"; av.appendChild(b); }
    var body = document.createElement("div"); body.className = "contact__body";
    var top = document.createElement("div"); top.className = "contact__top";
    var nm = document.createElement("span"); nm.className = "contact__name"; nm.textContent = peer.name || "@" + peer.username;
    var tm = document.createElement("span"); tm.className = "contact__time"; tm.textContent = last ? listTime(last.created_at) : "";
    top.appendChild(nm); top.appendChild(tm);
    var bottom = document.createElement("div"); bottom.className = "contact__bottom";
    var pv = document.createElement("span"); pv.className = "contact__preview";
    if (last) { if (last.from_me) { var you = document.createElement("span"); you.className = "you"; you.textContent = "Tu: "; pv.appendChild(you); } pv.appendChild(document.createTextNode(last.text)); }
    else pv.textContent = "@" + peer.username;
    bottom.appendChild(pv);
    if (unread > 0) { var bd = document.createElement("span"); bd.className = "contact__badge"; bd.textContent = unread > 99 ? "99+" : String(unread); bottom.appendChild(bd); }
    body.appendChild(top); body.appendChild(bottom); btn.appendChild(av); btn.appendChild(body); li.appendChild(btn);
    return li;
  }
  function renderContacts() {
    var q = el.search.value.trim().toLowerCase().replace(/^@/, "");
    var local = state.chats.filter(function (c) {
      if (!q) return true;
      return (c.peer.name || "").toLowerCase().indexOf(q) > -1 || (c.peer.username || "").toLowerCase().indexOf(q) > -1 || c.last.text.toLowerCase().indexOf(q) > -1;
    });
    el.contacts.textContent = "";
    local.forEach(function (c) { el.contacts.appendChild(contactRow(c.peer, c.last, c.unread)); });
    var shown = {}; local.forEach(function (c) { shown[c.peer.id] = true; });
    var global = state.search.q === q ? state.search.users.filter(function (u) { return !shown[u.id]; }) : [];
    if (global.length) {
      var lab = document.createElement("li"); lab.className = "sidebar__label"; lab.textContent = "Altri utenti"; el.contacts.appendChild(lab);
      global.forEach(function (u) { state.peers[u.id] = u; el.contacts.appendChild(contactRow(u, null, 0)); });
    }
    var none = !local.length && !global.length;
    el.empty.hidden = !none;
    if (none) el.empty.textContent = q ? (q.length < 3 ? "Scrivi almeno 3 lettere per cercare un @username." : "Nessun risultato per “" + q + "”.") : "Nessuna chat ancora. Cerca un amico con il suo @username per iniziare.";
  }
  function renderMessages(opts) {
    opts = opts || {};
    var peerId = state.active; if (peerId == null) return;
    var store = state.msgs[peerId] || { list: [], hasMore: false };
    var prevH = el.messages.scrollHeight, prevTop = el.messages.scrollTop;
    var nearBottom = prevH - prevTop - el.messages.clientHeight < 120;
    el.messages.textContent = "";
    if (store.hasMore) {
      var more = document.createElement("button"); more.type = "button"; more.className = "more-btn"; more.id = "loadMore"; more.textContent = "Carica messaggi precedenti"; el.messages.appendChild(more);
    }
    var lastDay = null;
    store.list.forEach(function (m) {
      var dl = dayLabel(m.created_at);
      if (dl !== lastDay) { var d = document.createElement("div"); d.className = "day"; d.textContent = dl; el.messages.appendChild(d); lastDay = dl; }
      var mine = m.from === state.me.id;
      var row = document.createElement("div"); row.className = "msg " + (mine ? "msg--me" : "msg--them");
      var bubble = document.createElement("div"); bubble.className = "bubble";
      var text = document.createElement("div"); text.className = "bubble__text"; text.textContent = m.text;
      var meta = document.createElement("div"); meta.className = "bubble__meta";
      var t = document.createElement("span"); t.textContent = hhmm(m.created_at); meta.appendChild(t);
      if (mine) meta.insertAdjacentHTML("beforeend", tick(Boolean(m.read_at)));
      bubble.appendChild(text); bubble.appendChild(meta); row.appendChild(bubble); el.messages.appendChild(row);
    });
    if (state.typing[peerId]) {
      var tr = document.createElement("div"); tr.className = "msg msg--them"; var tb = document.createElement("div"); tb.className = "typing"; tb.innerHTML = "<i></i><i></i><i></i>"; tr.appendChild(tb); el.messages.appendChild(tr);
    }
    if (opts.keepPosition) el.messages.scrollTop = el.messages.scrollHeight - prevH + prevTop;
    else if (opts.scroll || nearBottom) el.messages.scrollTop = el.messages.scrollHeight;
    else el.messages.scrollTop = prevTop;
  }
  function renderHeader() {
    var p = peerOf(state.active); if (!p) return;
    paint(el.avatar, p, true); el.name.textContent = p.name || "@" + p.username;
    el.status.textContent = state.typing[p.id] ? "sta scrivendo…" : statusText(p);
    el.status.classList.toggle("is-offline", !p.online && !p.is_bot);
    el.input.disabled = el.send.disabled = Boolean(p.is_bot);
    el.input.placeholder = p.is_bot ? "Canale ufficiale: sola lettura" : "Scrivi un messaggio…";
  }
  function syncLayout() {
    el.chat.classList.toggle("is-empty", state.active == null);
    if (!isMobile()) el.chat.classList.add("is-open"); else el.chat.classList.toggle("is-open", state.active != null);
  }

  // ---------- azioni ----------
  function loadChats() {
    return api("/api/chats").then(function (d) {
      state.chats = d.chats; d.chats.forEach(function (c) { state.peers[c.peer.id] = c.peer; });
      sortChats(); renderContacts(); updateTitle();
    });
  }
  function loadMessages(peerId, before) {
    return api("/api/messages?with=" + peerId + "&limit=40" + (before ? "&before=" + before : "")).then(function (d) {
      var store = state.msgs[peerId] || (state.msgs[peerId] = { list: [], hasMore: false });
      store.list = before ? d.messages.concat(store.list) : d.messages; store.hasMore = d.hasMore;
    });
  }
  function markRead(peerId) {
    var c = chatOf(peerId);
    if (c && c.unread > 0) { c.unread = 0; renderContacts(); updateTitle(); }
    api("/api/read", { with: peerId }).catch(function () {});
  }
  function openChat(peerId) {
    var peer = peerOf(peerId); if (!peer) return;
    state.active = peerId; try { localStorage.setItem("vyro.lastChat", String(peerId)); } catch (e) {}
    syncLayout(); renderHeader(); renderContacts();
    var go = function () { renderMessages({ scroll: true }); markRead(peerId); if (!isMobile() && !peer.is_bot) el.input.focus(); };
    if (state.msgs[peerId]) go(); else { el.messages.textContent = ""; loadMessages(peerId).then(go).catch(function (e) { toast(e.message); }); }
  }
  function closeChat() { state.active = null; syncLayout(); renderContacts(); }
  function addMessage(peerId, peer, msg) {
    var mine = msg.from === state.me.id;
    var store = state.msgs[peerId];
    if (store) {
      var dup = store.list.some(function (m) { return m.id === msg.id; });
      if (dup) return;
      store.list.push(msg); store.list.sort(function (a, b) { return a.id - b.id; });
    }
    var existing = chatOf(peerId);
    if (existing && existing.last.id >= msg.id) return; // già conteggiato
    var viewing = state.active === peerId && visible();
    bumpChat(peer, msg, mine || viewing ? 0 : 1);
    if (state.active === peerId) { delete state.typing[peerId]; renderHeader(); renderMessages({ scroll: mine }); }
    if (!mine && viewing) markRead(peerId);
    if (!mine && !viewing) toast("Nuovo messaggio da " + (peer.name || "@" + peer.username));
    renderContacts(); updateTitle();
  }
  function sendMessage() {
    var text = el.input.value.trim(); if (!text || state.active == null) return;
    var to = state.active; el.input.value = ""; el.send.disabled = true;
    api("/api/messages", { to: to, text: text }).then(function (d) { addMessage(to, peerOf(to), d.message); })
      .catch(function (e) { el.input.value = text; toast(e.message); })
      .then(function () { el.send.disabled = false; if (!isMobile()) el.input.focus(); });
  }

  // ---------- realtime ----------
  function connect() {
    var es = new EventSource("/api/events"); state.sse = es;
    es.onopen = function () {
      if (state.sseOpened) { // riconnessione: recupera ciò che si è perso
        loadChats().then(function () { if (state.active != null) return loadMessages(state.active).then(function () { renderMessages(); markRead(state.active); }); }).catch(function () {});
      }
      state.sseOpened = true;
    };
    es.addEventListener("msg", function (e) {
      var d = JSON.parse(e.data); rememberPeer(d.peer);
      var peerId = d.message.from === state.me.id ? d.message.to : d.message.from;
      addMessage(peerId, d.peer, d.message);
    });
    es.addEventListener("read", function (e) {
      var d = JSON.parse(e.data), store = state.msgs[d.by], c = chatOf(d.by);
      if (store) store.list.forEach(function (m) { if (m.from === state.me.id && m.id <= d.upTo && !m.read_at) m.read_at = d.at; });
      if (c && c.last.from_me && c.last.id <= d.upTo) c.last.read_at = d.at;
      if (state.active === d.by) renderMessages();
    });
    es.addEventListener("typing", function (e) {
      var d = JSON.parse(e.data); clearTimeout(state.typing[d.from]);
      state.typing[d.from] = setTimeout(function () { delete state.typing[d.from]; if (state.active === d.from) { renderHeader(); renderMessages(); } }, 4000);
      if (state.active === d.from) { renderHeader(); renderMessages(); }
    });
    es.addEventListener("presence", function (e) {
      var d = JSON.parse(e.data), p = peerOf(d.id); if (!p) return;
      p.online = d.online; p.last_seen = d.last_seen;
      if (state.active === d.id) renderHeader(); renderContacts();
    });
  }

  // ---------- profilo ----------
  var modal = $("profileModal");
  function openProfile() {
    var m = state.me; $("pfName").value = m.name; $("pfUser").value = m.username || "";
    $("profileContact").textContent = m.phone || m.email || ""; $("pfErr").textContent = ""; modal.hidden = false; $("pfName").focus();
  }
  function logout() { api("/api/auth/logout", {}).catch(function () {}).then(function () { window.location.href = "login.html"; }); }
  $("profileForm").addEventListener("submit", function (e) {
    e.preventDefault();
    api("/api/me", { name: $("pfName").value, username: $("pfUser").value }, "PATCH").then(function (d) {
      state.me = d.user; el.meName.textContent = d.user.name; el.meUser.textContent = "@" + d.user.username; paint(el.meBtn, d.user); modal.hidden = true; toast("Profilo aggiornato");
    }).catch(function (err) { $("pfErr").textContent = err.message; });
  });
  $("pfClose").addEventListener("click", function () { modal.hidden = true; });
  modal.addEventListener("click", function (e) { if (e.target === modal) modal.hidden = true; });

  // ---------- eventi UI ----------
  el.contacts.addEventListener("click", function (e) { var b = e.target.closest(".contact"); if (b) openChat(Number(b.dataset.id)); });
  el.composer.addEventListener("submit", function (e) { e.preventDefault(); sendMessage(); });
  el.input.addEventListener("input", function () {
    if (state.active == null || Date.now() - lastTypingSent < 3000) return;
    lastTypingSent = Date.now(); api("/api/typing", { to: state.active }).catch(function () {});
  });
  el.messages.addEventListener("click", function (e) {
    if (e.target.id !== "loadMore" || state.active == null) return;
    var id = state.active, first = state.msgs[id].list[0];
    loadMessages(id, first && first.id).then(function () { renderMessages({ keepPosition: true }); }).catch(function (err) { toast(err.message); });
  });
  el.search.addEventListener("input", function () {
    el.clear.hidden = !el.search.value; renderContacts();
    var q = el.search.value.trim().replace(/^@/, "").toLowerCase(); clearTimeout(searchTimer);
    if (q.length < 3) { state.search = { q: q, users: [] }; return; }
    searchTimer = setTimeout(function () {
      api("/api/users/search?q=" + encodeURIComponent(q)).then(function (d) { state.search = { q: q, users: d.users }; renderContacts(); }).catch(function () {});
    }, 300);
  });
  el.clear.addEventListener("click", function () { el.search.value = ""; el.clear.hidden = true; state.search = { q: "", users: [] }; renderContacts(); el.search.focus(); });
  el.back.addEventListener("click", closeChat);
  $("newChatBtn").addEventListener("click", function () { toast("Cerca un amico per @username nella barra di ricerca"); el.search.focus(); });
  $("callBtn").addEventListener("click", function () { toast("Chiamate: in arrivo"); });
  $("moreBtn").addEventListener("click", function () { toast("Altre opzioni: in arrivo"); });
  $("attachBtn").addEventListener("click", function () { toast("Allegati: in arrivo"); });
  el.meBtn.addEventListener("click", openProfile);
  $("logoutBtn").addEventListener("click", logout);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { if (!modal.hidden) modal.hidden = true; else if (isMobile()) closeChat(); } });
  window.addEventListener("resize", syncLayout);
  document.addEventListener("visibilitychange", function () { if (visible() && state.active != null) markRead(state.active); });

  // ---------- avvio ----------
  api("/api/me").then(function (d) {
    if (d.user.needsProfile) { window.location.href = "login.html"; return; }
    state.me = d.user; el.meName.textContent = d.user.name; el.meUser.textContent = "@" + d.user.username; paint(el.meBtn, d.user);
    return loadChats().then(function () {
      syncLayout(); connect();
      var last = null; try { last = Number(localStorage.getItem("vyro.lastChat")); } catch (e) {}
      if (!isMobile() && last && chatOf(last)) openChat(last);
    });
  }).catch(function () {});
})();
