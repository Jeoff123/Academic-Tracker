/* Timer start window: choose a duration or an end time, and Pomodoro settings. */
(function () {
"use strict";
var K = window.TimerCore;
function tfmt(d) { return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
function p2(n) { return (n < 10 ? "0" : "") + n; }
/* "until" mode: minutes from now to a clock time (a time already passed means tomorrow only for a short wrap past midnight) */
function untilMins(val) {
  if (!val) return { err: "Pick a time first." };
  var p = val.split(":"), now = new Date(), d = new Date(); d.setHours(+p[0], +p[1], 0, 0);
  if (d <= now) { d.setDate(d.getDate() + 1); if (d - now > 6 * 3600000) return { err: "That time has already passed today." }; }
  var mins = Math.round((d - now) / 60000);
  if (mins < 1) return { err: "Pick a time at least a minute from now." };
  if (mins > 720) return { err: "Please choose 12 hours or less." };
  return { mins: mins, at: d };
}
function untilChips() {
  var t = new Date(Date.now() + 10 * 60000), mn; t.setSeconds(0, 0); mn = t.getMinutes(); t.setMinutes(mn === 0 || mn === 30 ? mn : mn < 30 ? 30 : 60);
  var out = ""; for (var i = 0; i < 4; i++) { out += '<button type="button" class="topt tuc" data-t="' + p2(t.getHours()) + ":" + p2(t.getMinutes()) + '">' + tfmt(t) + "</button>"; t = new Date(t.getTime() + 30 * 60000); }
  return out;
}
function ask(s, c, k) {
  if (K.running()) { K.toast("A timer is already running."); return; }
  var ex = ""; try { ex = (upcoming()[0] || {}).name || ""; } catch (e) {}
  var hard = !!(window.HardFlags && window.HardFlags.is(s, c)), sel = hard ? 90 : 60, pm = false;
  var pc = { s: 25, b: 5 };
  try { pm = localStorage.getItem("pomo") === "1"; var sv0 = JSON.parse(localStorage.getItem("pomocfg")); if (sv0 && sv0.s > 0 && sv0.b > 0) pc = sv0; } catch (e) {}
  var m = K.el("div", "tmodal",
    '<div class="tcard" role="dialog" aria-modal="true" aria-label="Study timer"><h2>How much time do you need?</h2>' +
    '<p class="tsub"><b>' + c + "</b><br>" + s + (ex ? ", " + ex : "") + "</p>" +
    (hard ? '<p class="thard">Starred as hard, so more time (1 h 30 min) is suggested.</p>' : "") +
    '<div class="tmodes"><button type="button" class="tmode on" data-mode="for">For a time</button><button type="button" class="tmode" data-mode="until">Until a time</button></div>' +
    '<div id="tfor"><div class="topts">' + [30, 45, 60, 90, 120].map(function (n) { return '<button class="topt' + (n === sel ? " on" : "") + '" data-min="' + n + '">' + n + " min</button>"; }).join("") + "</div>" +
    '<label class="tcustom">Or type minutes <input type="number" min="1" max="600" inputmode="numeric" id="tmin" placeholder="e.g. 40"></label></div>' +
    '<div id="tuntil" hidden><div class="topts">' + untilChips() + '</div><label class="tcustom">Or pick a time <input type="time" id="tuat"></label><p class="tleft" id="tuinfo">Study until this time. Pausing moves the end later.</p></div>' +
    '<label class="tpomo"><input type="checkbox" id="tpomo"' + (pm ? " checked" : "") + '><span>Pomodoro mode<small>Study in blocks with short breaks, repeated until your time is used.</small></span></label>' +
    '<div class="tpcfg" id="tpcfg"' + (pm ? "" : " hidden") + '><label>Study block <input type="number" id="tps" min="1" max="180" inputmode="numeric" value="' + pc.s + '"> min</label><label>Break <input type="number" id="tbk" min="1" max="60" inputmode="numeric" value="' + pc.b + '"> min</label></div>' +
    '<div class="tbtns"><button class="go2" data-tgo="0">Start timer</button><button class="ghost" data-tgo="1">Start in screen saver mode</button><button class="linkbtn" data-tcancel>Cancel</button></div></div>');
  document.body.appendChild(m);
  var inp = m.querySelector("#tmin"), mode = "for", uat = m.querySelector("#tuat");
  function uinfo() { var r = untilMins(uat.value), i = m.querySelector("#tuinfo"); if (!uat.value) { i.className = "tleft"; i.textContent = "Study until this time. Pausing moves the end later."; return; } i.className = "tleft" + (r.err ? " terr" : ""); i.textContent = r.err ? r.err : r.mins + " min from now, ends " + tfmt(r.at); }
  uat.addEventListener("input", function () { m.querySelectorAll(".tuc").forEach(function (x) { x.classList.remove("on"); }); uinfo(); });
  m.querySelector("#tpomo").addEventListener("change", function (e) { m.querySelector("#tpcfg").hidden = !e.target.checked; });
  inp.addEventListener("input", function () { m.querySelectorAll("#tfor .topt").forEach(function (x) { x.classList.remove("on"); }); });
  m.addEventListener("click", function (e) {
    var md = e.target.closest("[data-mode]");
    if (md) { mode = md.dataset.mode; m.querySelectorAll(".tmode").forEach(function (x) { x.classList.toggle("on", x === md); }); m.querySelector("#tfor").hidden = mode !== "for"; m.querySelector("#tuntil").hidden = mode !== "until"; return; }
    var uc = e.target.closest(".tuc");
    if (uc) { uat.value = uc.dataset.t; m.querySelectorAll(".tuc").forEach(function (x) { x.classList.toggle("on", x === uc); }); uinfo(); return; }
    var o = e.target.closest("#tfor .topt");
    if (o) { sel = +o.dataset.min; inp.value = ""; m.querySelectorAll("#tfor .topt").forEach(function (x) { x.classList.toggle("on", x === o); }); return; }
    if (e.target === m || e.target.closest("[data-tcancel]")) { m.remove(); return; }
    var g = e.target.closest("[data-tgo]");
    if (g) { var v = parseInt(inp.value, 10), mins = v > 0 ? Math.min(v, 600) : sel, ur = mode === "until" ? untilMins(uat.value) : null, pomo = m.querySelector("#tpomo").checked, ps = Math.min(180, Math.max(1, parseInt(m.querySelector("#tps").value, 10) || 25)), bk = Math.min(60, Math.max(1, parseInt(m.querySelector("#tbk").value, 10) || 5)); if (ur) { if (ur.err) { K.toast(ur.err); return; } mins = ur.mins; } m.remove(); K.begin(s, c, k, ex, mins, g.dataset.tgo === "1", pomo, ps, bk); }
  });
}
window.TimerStart = { ask: ask };
window.__tstart = 1;
})();
