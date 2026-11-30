/* Copyright (c) 2026 VYRO. All Rights Reserved. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var steps = { id: $("stepId"), code: $("stepCode"), profile: $("stepProfile") };
  var state = { mode: "phone", identifier: "", channel: "phone", timer: null, demo: { phone: false, email: false } };

  function api(path, body, method) {
    return fetch(path, {
      method: method || (body ? "POST" : "GET"),
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin"
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) { var e = new Error(data.error || "Errore di rete. Riprova."); e.status = r.status; e.data = data; throw e; }
        return data;
      });
    });
  }

  function show(name) {
    Object.keys(steps).forEach(function (k) { steps[k].hidden = k !== name; });
    var t = { id: ["Accedi a VYRO", "Ti inviamo un codice di verifica. Niente password."], code: ["Inserisci il codice", ""], profile: ["Crea il tuo profilo", "Ultimo passo: come ti vedranno gli altri."] }[name];
    $("title").textContent = t[0]; $("sub").textContent = t[1]; $("sub").hidden = !t[1];
    var first = { id: "identifier", code: "code", profile: "pname" }[name];
    setTimeout(function () { $(first).focus(); }, 30);
  }

  function setBusy(btn, busy, label) { btn.disabled = busy; btn.classList.toggle("is-loading", busy); if (label) btn.textContent = label; }
  function setErr(id, msg) { $(id).textContent = msg || ""; }

  function mask(v) {
    if (v.indexOf("@") > -1) { var p = v.split("@"); return p[0].charAt(0) + "•••@" + p[1]; }
    return v.slice(0, 3) + " ••••" + v.slice(-3);
  }

  // ---- Passo 1 ----
  function setMode(mode) {
    state.mode = mode;
    Array.prototype.forEach.call(document.querySelectorAll(".seg__btn"), function (b) { b.classList.toggle("is-active", b.dataset.mode === mode); });
    var i = $("identifier");
    i.value = ""; setErr("err1", "");
    if (mode === "phone") {
      i.type = "tel"; i.inputMode = "tel"; i.placeholder = "+39 333 123 4567"; i.autocomplete = "tel";
      $("idLabel").textContent = "Numero di telefono"; $("idHint").textContent = "Senza prefisso useremo +39 (Italia).";
    } else {
      i.type = "email"; i.inputMode = "email"; i.placeholder = "tua@email.com"; i.autocomplete = "email";
      $("idLabel").textContent = "Email"; $("idHint").textContent = "Ti scriviamo un codice, non servono password.";
    }
    i.focus();
  }
  Array.prototype.forEach.call(document.querySelectorAll(".seg__btn"), function (b) { b.addEventListener("click", function () { setMode(b.dataset.mode); }); });

  function startCountdown(sec) {
    clearInterval(state.timer);
    var btn = $("resend"); var left = sec;
    function tick() { btn.disabled = left > 0; btn.textContent = left > 0 ? "Reinvia tra " + left + "s" : "Reinvia codice"; left--; if (left < -1) clearInterval(state.timer); }
    tick(); state.timer = setInterval(tick, 1000);
  }

  function requestCode(raw) {
    return api("/api/auth/request", { identifier: raw }).then(function (res) {
      state.identifier = res.identifier; state.channel = res.channel;
      $("codeSent").textContent = "Abbiamo inviato un codice a " + mask(res.identifier) + ".";
      $("demoBox").hidden = !res.demoCode;
      if (res.demoCode) $("demoCode").textContent = res.demoCode;
      $("code").value = ""; setErr("err2", "");
      startCountdown(res.resendIn || 45);
      show("code");
    });
  }

  steps.id.addEventListener("submit", function (e) {
    e.preventDefault();
    var raw = $("identifier").value.trim();
    if (!raw) { setErr("err1", state.mode === "phone" ? "Inserisci il tuo numero." : "Inserisci la tua email."); return; }
    setErr("err1", ""); setBusy($("btn1"), true, "Invio in corso…");
    requestCode(raw).catch(function (err) { setErr("err1", err.message); })
      .then(function () { setBusy($("btn1"), false, "Continua"); });
  });

  // ---- Passo 2 ----
  $("code").addEventListener("input", function () {
    this.value = this.value.replace(/\D/g, "").slice(0, 6);
    if (this.value.length === 6) steps.code.requestSubmit();
  });
  steps.code.addEventListener("submit", function (e) {
    e.preventDefault();
    var code = $("code").value;
    if (code.length !== 6) { setErr("err2", "Inserisci le 6 cifre del codice."); return; }
    setErr("err2", ""); setBusy($("btn2"), true, "Verifica…");
    api("/api/auth/verify", { identifier: state.identifier, code: code }).then(function (res) {
      if (res.user.needsProfile) { setBusy($("btn2"), false, "Verifica"); show("profile"); }
      else window.location.href = "chat.html";
    }).catch(function (err) {
      setErr("err2", err.message); setBusy($("btn2"), false, "Verifica"); $("code").select();
    });
  });
  $("back").addEventListener("click", function () { clearInterval(state.timer); show("id"); });
  $("resend").addEventListener("click", function () {
    $("resend").disabled = true;
    requestCode(state.identifier).catch(function (err) { setErr("err2", err.message); startCountdown((err.data && err.data.retryAfter) || 10); });
  });

  // ---- Passo 3 ----
  var checkTimer = null; var userOk = false;
  $("puser").addEventListener("input", function () {
    var v = this.value.trim().replace(/^@/, ""); userOk = false;
    clearTimeout(checkTimer); var hint = $("userHint"); hint.className = "field__hint";
    if (!v) { hint.textContent = "3-24 caratteri: lettere, numeri e _. Gli altri ti trovano con questo."; return; }
    checkTimer = setTimeout(function () {
      api("/api/username/check?u=" + encodeURIComponent(v)).then(function (r) {
        if ($("puser").value.trim().replace(/^@/, "") !== v) return; // risposta vecchia, l'utente ha già cambiato testo
        if (!r.valid) { hint.textContent = "Non valido: 3-24 caratteri, inizia con una lettera, solo lettere/numeri/_."; hint.className = "field__hint is-bad"; }
        else if (!r.available) { hint.textContent = "@" + v + " è già in uso."; hint.className = "field__hint is-bad"; }
        else { userOk = true; hint.textContent = "@" + v + " è disponibile ✓"; hint.className = "field__hint is-good"; }
      }).catch(function () {});
    }, 350);
  });
  steps.profile.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("pname").value.trim(); var username = $("puser").value.trim().replace(/^@/, "");
    if (!name) { setErr("err3", "Inserisci il tuo nome."); return; }
    if (!username) { setErr("err3", "Scegli uno username."); return; }
    setErr("err3", ""); setBusy($("btn3"), true, "Salvataggio…");
    api("/api/me", { name: name, username: username }, "PATCH").then(function () { window.location.href = "chat.html"; })
      .catch(function (err) { setErr("err3", err.message); setBusy($("btn3"), false, "Inizia a chattare"); });
  });

  // ---- Solo email se il telefono non è attivo ----
  fetch("/api/config").then(function (r) { return r.json(); }).then(function (cfg) {
    if (!cfg.phoneEnabled) { document.querySelector(".seg").hidden = true; setMode("email"); }
  }).catch(function () {});

  // ---- Avvio: sessione già aperta ma profilo incompleto? ----
  api("/api/me").then(function (res) {
    if (res.user && res.user.needsProfile) show("profile");
  }).catch(function () {});
})();
