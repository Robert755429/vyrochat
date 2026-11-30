/* Copyright (c) 2026 VYRO. All Rights Reserved. */
(function () {
  "use strict";
  var STORE_USER = "vyro.user";
  var form = document.getElementById("loginForm");
  var email = document.getElementById("email");
  var password = document.getElementById("password");
  var toggle = document.getElementById("togglePassword");
  var submitBtn = document.getElementById("submitBtn");
  var toastEl = document.getElementById("toast");
  var toastTimer = null;
  function toast(msg){toastEl.textContent=msg;toastEl.classList.add("is-visible");clearTimeout(toastTimer);toastTimer=setTimeout(function(){toastEl.classList.remove("is-visible")},2400)}
  function fieldOf(input){return input.closest(".field")}
  function setError(input,msg){var field=fieldOf(input);var slot=field.querySelector('[data-error-for="'+input.id+'"]');field.classList.toggle("has-error",Boolean(msg));if(slot)slot.textContent=msg||"";input.setAttribute("aria-invalid",msg?"true":"false")}
  function clearError(input){if(fieldOf(input).classList.contains("has-error"))setError(input,"")}
  function isEmail(v){return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v)}
  function nameFromEmail(v){var local=String(v).split("@")[0]||"Ospite";return local.replace(/[._-]+/g," ").trim().split(" ").filter(Boolean).map(function(w){return w.charAt(0).toUpperCase()+w.slice(1)}).join(" ").slice(0,28)||"Ospite"}
  function initials(name){var p=String(name).trim().split(/\s+/);var out=(p[0]||"").charAt(0);if(p.length>1)out+=p[p.length-1].charAt(0);return out.toUpperCase()||"V"}
  try{var saved=JSON.parse(localStorage.getItem(STORE_USER)||"null");if(saved&&saved.email){email.value=saved.email;password.focus()}}catch(err){}
  toggle.addEventListener("click",function(){var show=password.type==="password";password.type=show?"text":"password";toggle.setAttribute("aria-pressed",String(show));password.focus()});
  email.addEventListener("input",function(){clearError(email)});password.addEventListener("input",function(){clearError(password)});
  email.addEventListener("blur",function(){var v=email.value.trim();if(v&&!isEmail(v))setError(email,"Inserisci un indirizzo email valido.")});
  function validate(){var ok=true;var v=email.value.trim();if(!v){setError(email,"Inserisci la tua email.");ok=false}else if(!isEmail(v)){setError(email,"Inserisci un indirizzo email valido.");ok=false}else setError(email,"");if(!password.value){setError(password,"Inserisci la password.");ok=false}else if(password.value.length<4){setError(password,"La password deve avere almeno 4 caratteri.");ok=false}else setError(password,"");return ok}
  form.addEventListener("submit",function(e){e.preventDefault();if(submitBtn.disabled)return;if(!validate()){var f=form.querySelector(".field.has-error input");if(f)f.focus();return}var name=nameFromEmail(email.value.trim());var user={email:email.value.trim(),name:name,initials:initials(name),remember:document.getElementById("remember").checked};try{localStorage.setItem(STORE_USER,JSON.stringify(user))}catch(err){}submitBtn.disabled=true;submitBtn.classList.add("is-loading");submitBtn.querySelector(".btn__label").textContent="Accesso in corso…";setTimeout(function(){window.location.href="chat.html"},650)});
  document.getElementById("forgot").addEventListener("click",function(){toast("È una demo: usa qualsiasi password per entrare.")});
  document.getElementById("signup").addEventListener("click",function(){toast("Registrazione non disponibile nella demo.")});
})();
