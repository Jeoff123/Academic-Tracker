/* Chapter videos: watch YouTube lessons inside the app, chapter by chapter. The admin adds the links. */
(function () {
"use strict";
var rows = [], PLAY = '<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="M7 4.8v10.4a.8.8 0 0 0 1.2.7l8.3-5.2a.8.8 0 0 0 0-1.4L8.2 4.1A.8.8 0 0 0 7 4.8z" fill="currentColor"/></svg>';
function sb() { return window.SB; }
function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function isAdmin() { var s = sb() && sb().session(); return !!(s && s.admin); }
function ld(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
function toast(t) { if (sb()) sb().toast(t); }

/* youtube.com/watch, youtu.be, /live/, /embed/, /shorts/ links, with an optional start time (t=1h2m3s) */
function parse(url) {
  var u = String(url || "").trim(), m = u.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|live\/|embed\/|shorts\/|v\/))([A-Za-z0-9_-]{11})/i);
  if (!m) return null;
  var st = 0, t = u.match(/[?&#](?:t|start)=([0-9hms]+)/i);
  if (t) { if (/^\d+$/.test(t[1])) st = +t[1]; else { var p = t[1].match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i); if (p) st = (+p[1] || 0) * 3600 + (+p[2] || 0) * 60 + (+p[3] || 0); } }
  return { id: m[1], start: Math.min(st, 86400) };
}
function forChapter(s, c) { return rows.filter(function (r) { return r.subject === s && r.chapter === c; }); }

/* ---------- data ---------- */
function load(force) {
  var cache = ld("vids-cache", null);
  if (cache && !force && Date.now() - cache.ts < 600000) { rows = cache.rows || []; enhance(); return Promise.resolve(); }
  if (!sb() || !sb().read) return Promise.resolve();
  return sb().read("/rest/v1/chapter_videos?select=id,subject,chapter,title,video_id,start_seconds,sort&order=sort.asc,created_at.asc").then(function (r) {
    rows = r || []; try { localStorage.setItem("vids-cache", JSON.stringify({ ts: Date.now(), rows: rows })); } catch (e) {}
    enhance();
  }).catch(function () { if (cache) rows = cache.rows || []; enhance(); });
}

/* ---------- play button on chapter rows ---------- */
function addBtn(row, s, c) {
  if (!s || !c) return;
  var n = forChapter(s, c).length, old = row.querySelector(".vbtn");
  if (!n && !isAdmin()) { if (old) old.remove(); return; }
  if (old) { old.classList.toggle("none", !n); old.title = n ? n + " video" + (n > 1 ? "s" : "") : "Add a video"; return; }
  var b = document.createElement("button"); b.type = "button"; b.className = "vbtn" + (n ? "" : " none");
  b.title = n ? n + " video" + (n > 1 ? "s" : "") : "Add a video"; b.setAttribute("aria-label", "Videos for " + c);
  b.setAttribute("data-vopen", s + "|" + c); b.innerHTML = PLAY;
  var sp = row.firstElementChild, star = sp.querySelector(".star"); sp.insertBefore(b, star ? star.nextSibling : sp.firstChild);
}
function enhance() {
  document.querySelectorAll("#app .row .chip[data-t]").forEach(function (chip) {
    var row = chip.closest(".row"); if (row) addBtn(row, chip.dataset.s || (typeof cur !== "undefined" ? cur : ""), chip.dataset.ch);
  });
  document.querySelectorAll("#app .row.plan [data-plan]").forEach(function (chip) {
    var row = chip.closest(".row"), p = chip.dataset.plan.split("|"); if (row) addBtn(row, p[0], p.slice(1).join("|"));
  });
}

/* ---------- locked player: YouTube controls, titles, logo and suggestions are all unreachable ---------- */
var P = null, tick = null, seeking = false, rates = [1, 1.25, 1.5, 2, 0.75], rate = 0, apiP = null;
var PLAYER = '<div id="vyt"></div><div class="vshield" data-vtap></div><div class="vcover" id="vcover" data-vtap></div>';
var BIG = '<button type="button" class="vbig" data-vtap aria-label="Play"><svg viewBox="0 0 20 20" width="30" height="30" aria-hidden="true"><path d="M7 4.8v10.4a.8.8 0 0 0 1.2.7l8.3-5.2a.8.8 0 0 0 0-1.4L8.2 4.1A.8.8 0 0 0 7 4.8z" fill="currentColor"/></svg></button>';
function svg(d, fill) { return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' + d + "</svg>"; }
var I_VOL = svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>');
var I_MUTE = svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>');
var I_FULL = svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>');
var I_EXIT = svg('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>');
function setIcon(a, html, label) { var b = document.querySelector('[data-vc="' + a + '"]'); if (b) { b.innerHTML = html; b.setAttribute("aria-label", label); b.title = label; } }
function loadAPI() {
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (apiP) return apiP;
  apiP = new Promise(function (res, rej) {
    window.onYouTubeIframeAPIReady = res;
    var s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; s.onerror = function () { apiP = null; rej(new Error("blocked")); }; document.head.appendChild(s);
  });
  return apiP;
}
function cover(html) { var c = document.getElementById("vcover"); if (c) { c.innerHTML = html || ""; c.hidden = !html; } }
function fmt(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60); }
function stopPlayer() { clearInterval(tick); tick = null; if (P && P.destroy) { try { P.destroy(); } catch (e) {} } P = null; }
function mount(v) {
  stopPlayer(); setIcon("mute", I_VOL, "Mute"); document.getElementById("vplayer").innerHTML = PLAYER; cover('<span class="vmsg">Loading video...</span>');
  document.getElementById("vctl").hidden = false;
  loadAPI().then(function () {
    if (!document.getElementById("vyt")) return;
    var pv = { controls: 0, disablekb: 1, fs: 0, rel: 0, iv_load_policy: 3, playsinline: 1, cc_load_policy: 0, start: v.start_seconds || 0 };
    if (/^https?:$/.test(location.protocol)) pv.origin = location.origin;
    P = new window.YT.Player("vyt", { host: "https://www.youtube-nocookie.com", videoId: v.video_id, width: "100%", height: "100%", playerVars: pv, events: {
      onReady: function () { var f = P.getIframe && P.getIframe(); if (f) { f.setAttribute("tabindex", "-1"); f.setAttribute("title", v.title); } try { P.setPlaybackRate(rates[rate]); } catch (e) {} cover(BIG); tick = setInterval(progress, 500); },
      onStateChange: function (e) { var s = e.data; cover(s === 1 || s === 3 ? "" : s === 0 ? BIG.replace('aria-label="Play"', 'aria-label="Replay"') + '<span class="vmsg">Finished. Tap to watch again.</span>' : BIG); var b = document.querySelector('[data-vc="play"]'); if (b) b.textContent = s === 1 ? "Pause" : "Play"; },
      onError: function (e) { cover('<span class="vmsg">This video cannot be played here. Please tell your teacher.' + (isAdmin() ? " (error " + e.data + ")" : "") + "</span>"); }
    } });
  }).catch(function () { cover('<span class="vmsg">Videos could not load. Check your internet and try again.</span>'); });
}
function progress() {
  if (!P || !P.getCurrentTime || seeking) return;
  var d = P.getDuration() || 0, t = P.getCurrentTime() || 0, r = document.getElementById("vseek");
  if (r) { r.max = Math.max(1, Math.round(d)); r.value = Math.round(t); }
  var l = document.getElementById("vtime"); if (l) l.textContent = fmt(t) + " / " + fmt(d);
}
function ctl(a) {
  if (!P) return;
  try {
    var st = P.getPlayerState();
    if (a === "play") { if (st === 1 || st === 3) P.pauseVideo(); else P.playVideo(); }
    else if (a === "back") P.seekTo(Math.max(0, P.getCurrentTime() - 10), true);
    else if (a === "fwd") P.seekTo(P.getCurrentTime() + 10, true);
    else if (a === "speed") { rate = (rate + 1) % rates.length; P.setPlaybackRate(rates[rate]); document.querySelector('[data-vc="speed"]').textContent = rates[rate] + "x"; }
    else if (a === "mute") { var m = P.isMuted(); if (m) P.unMute(); else P.mute(); setIcon("mute", m ? I_VOL : I_MUTE, m ? "Mute" : "Unmute"); }
    else if (a === "full") { var w = document.getElementById("vwrap"); if (document.fullscreenElement) document.exitFullscreen(); else if (w.requestFullscreen) w.requestFullscreen(); }
  } catch (e) {}
}

var lastTap = { t: 0, side: "", timer: null }, lastSkip = { t: 0, side: "" };
function skip(side) {
  if (!P) return;
  try { var d = P.getDuration() || 0, t = P.getCurrentTime() + (side === "L" ? -10 : 10); P.seekTo(Math.min(Math.max(0, t), d || t), true); } catch (e) {}
  lastSkip = { t: Date.now(), side: side };
  var pl = document.getElementById("vplayer"); if (!pl) return;
  var fx = document.createElement("div"); fx.className = "vfx " + (side === "L" ? "l" : "r"); fx.textContent = side === "L" ? "-10 s" : "+10 s"; pl.appendChild(fx);
  setTimeout(function () { fx.remove(); }, 650);
}
function tap(e) {
  var pl = document.getElementById("vplayer"); if (!pl) return;
  var r = pl.getBoundingClientRect(), x = e.clientX - r.left, side = x < r.width * 0.4 ? "L" : x > r.width * 0.6 ? "R" : "M", now = Date.now();
  if (side !== "M" && lastSkip.side === side && now - lastSkip.t < 700) { clearTimeout(lastTap.timer); lastTap.timer = null; skip(side); return; }   // keep tapping to keep skipping
  if (side !== "M" && lastTap.timer && lastTap.side === side && now - lastTap.t < 320) { clearTimeout(lastTap.timer); lastTap.timer = null; skip(side); return; }   // double tap
  clearTimeout(lastTap.timer);
  lastTap = { t: now, side: side, timer: setTimeout(function () { lastTap.timer = null; ctl("play"); }, 320) };
}

/* ---------- the video window ---------- */
var cur2 = null; // { s, c, i, vid }
function open(s, c) {
  close(); cur2 = { s: s, c: c, i: 0 };
  var m = document.createElement("div"); m.className = "vmodal"; m.id = "vmodal";
  m.innerHTML = '<div class="vcard" role="dialog" aria-modal="true" aria-label="Chapter videos"><div class="vhead"><div><b>' + esc(c) + "</b><small>" + esc(s) + '</small></div><button type="button" class="vx" data-vclose aria-label="Close">x</button></div><div class="vwrap" id="vwrap"><div class="vplayer" id="vplayer"></div><div class="vctl" id="vctl" hidden><button type="button" data-vc="back">-10s</button><button type="button" data-vc="play">Play</button><button type="button" data-vc="fwd">+10s</button><input type="range" id="vseek" min="0" max="1" value="0" step="1" aria-label="Seek"><span id="vtime">0:00 / 0:00</span><button type="button" data-vc="speed">1x</button><button type="button" class="vi" data-vc="mute" aria-label="Mute" title="Mute">' + I_VOL + '</button>' + (document.fullscreenEnabled ? '<button type="button" class="vi" data-vc="full" aria-label="Full screen" title="Full screen">' + I_FULL + '</button>' : "") + '</div></div><p class="vnote">Double-tap the left or right side of the video to go back or forward 10 seconds.</p><div id="vlist"></div><div id="vadmin"></div></div>';
  document.body.appendChild(m); draw();
}
function close() { stopPlayer(); var m = document.getElementById("vmodal"); if (m) m.remove(); cur2 = null; }
function draw() {
  if (!cur2) return;
  var list = forChapter(cur2.s, cur2.c), pl = document.getElementById("vplayer");
  if (cur2.i >= list.length) cur2.i = 0;
  var v = list[cur2.i];
  if (!v) { stopPlayer(); cur2.vid = null; pl.innerHTML = '<div class="vempty">No videos for this chapter yet.' + (isAdmin() ? " Add one below." : "") + "</div>"; document.getElementById("vctl").hidden = true; }
  else if (cur2.vid !== v.id) { cur2.vid = v.id; mount(v); }
  document.getElementById("vlist").innerHTML = list.length > 1 || isAdmin() ? list.map(function (r, i) {
    return '<div class="vitem' + (i === cur2.i ? " on" : "") + '" role="button" tabindex="0" data-vpick="' + i + '"><span>' + esc(r.title) + "</span>" + (i === cur2.i ? "<em>Playing</em>" : "") + (isAdmin() ? '<button type="button" class="vdel" data-vdel="' + esc(r.id) + '">Remove</button>' : "") + "</div>";
  }).join("") : "";
  document.getElementById("vadmin").innerHTML = isAdmin() ? '<div class="vadd"><h3>Add a video (admin)</h3><input id="vurl" type="url" inputmode="url" placeholder="Paste a YouTube link" autocomplete="off"><input id="vtitle" maxlength="120" placeholder="Title (for example: Lecture 1)"><button type="button" class="vgo" data-vadd>Add video</button><p class="vnote">The video must allow embedding on other websites, otherwise students see a message instead of the video.</p></div>' : "";
}
function add() {
  var u = document.getElementById("vurl").value, p = parse(u);
  if (!p) { toast("That is not a YouTube link"); return; }
  var t = document.getElementById("vtitle").value.trim() || "Video " + (forChapter(cur2.s, cur2.c).length + 1), btn = document.querySelector("[data-vadd]");
  btn.disabled = true;
  sb().call("/rest/v1/chapter_videos", "POST", { subject: cur2.s, chapter: cur2.c, title: t, video_id: p.id, start_seconds: p.start, sort: forChapter(cur2.s, cur2.c).length })
    .then(function () { toast("Video added"); var keep = cur2; return load(true).then(function () { if (cur2) { cur2.i = Math.max(0, forChapter(keep.s, keep.c).length - 1); draw(); } }); })
    .catch(function (e) { btn.disabled = false; toast(sb().nice(e)); });
}
function remove(id) {
  if (!confirm("Remove this video from the chapter?")) return;
  sb().call("/rest/v1/chapter_videos?id=eq." + encodeURIComponent(id), "DELETE").then(function () { toast("Video removed"); return load(true).then(draw); }).catch(function (e) { toast(sb().nice(e)); });
}

document.addEventListener("click", function (e) {
  var t = e.target.closest ? e.target : null; if (!t) return;
  var b = t.closest("[data-vopen]");
  if (b) { var p = b.dataset.vopen.split("|"); open(p[0], p.slice(1).join("|")); return; }
  var m = document.getElementById("vmodal"); if (!m || !m.contains(t)) return;
  if (t === m || t.closest("[data-vclose]")) { close(); return; }
  if ((b = t.closest("[data-vdel]"))) { remove(b.dataset.vdel); return; }
  if ((b = t.closest("[data-vpick]"))) { cur2.i = +b.dataset.vpick; draw(); return; }
  if (t.closest("[data-vadd]")) { add(); return; }
  if (t.closest(".vbig")) { ctl("play"); return; }
  if (t.closest("[data-vtap]")) { tap(e); return; }
  if ((b = t.closest("[data-vc]"))) ctl(b.dataset.vc);
});
document.addEventListener("input", function (e) { if (e.target.id === "vseek") { seeking = true; var l = document.getElementById("vtime"); if (l && P) l.textContent = fmt(e.target.value) + " / " + fmt(P.getDuration()); } });
document.addEventListener("change", function (e) { if (e.target.id === "vseek" && P) { P.seekTo(+e.target.value, true); seeking = false; } });
document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
document.addEventListener("fullscreenchange", function () { if (document.getElementById("vmodal")) { var f = !!document.fullscreenElement; setIcon("full", f ? I_EXIT : I_FULL, f ? "Exit full screen" : "Full screen"); } });

var appEl = document.getElementById("app");
if (appEl) new MutationObserver(enhance).observe(appEl, { childList: true, subtree: true });
document.addEventListener("sbchange", function () { enhance(); });
window.Videos = { parse: parse, reload: function () { return load(true); } };
load(false);
window.__videos = 1;
})();
       
