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
function embed(v) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(v.video_id)) return "";
  return '<iframe src="https://www.youtube-nocookie.com/embed/' + v.video_id + "?rel=0&modestbranding=1&playsinline=1" + (v.start_seconds ? "&start=" + (+v.start_seconds) : "") + '" title="' + esc(v.title) + '" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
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

/* ---------- the video window ---------- */
var cur2 = null; // { s, c, i }
function open(s, c) {
  close(); cur2 = { s: s, c: c, i: 0 };
  var m = document.createElement("div"); m.className = "vmodal"; m.id = "vmodal";
  m.innerHTML = '<div class="vcard" role="dialog" aria-modal="true" aria-label="Chapter videos"><div class="vhead"><div><b>' + esc(c) + "</b><small>" + esc(s) + '</small></div><button type="button" class="vx" data-vclose aria-label="Close">x</button></div><div class="vplayer" id="vplayer"></div><a class="vyt" id="vyt" target="_blank" rel="noopener noreferrer" hidden>Open on YouTube</a><div id="vlist"></div><div id="vadmin"></div></div>';
  document.body.appendChild(m); draw();
}
function close() { var m = document.getElementById("vmodal"); if (m) m.remove(); cur2 = null; }
function draw() {
  if (!cur2) return;
  var list = forChapter(cur2.s, cur2.c), pl = document.getElementById("vplayer"), yt = document.getElementById("vyt");
  if (cur2.i >= list.length) cur2.i = 0;
  var v = list[cur2.i];
  pl.innerHTML = v ? embed(v) : '<div class="vempty">No videos for this chapter yet.' + (isAdmin() ? " Add one below." : "") + "</div>";
  yt.hidden = !v; if (v) yt.href = "https://www.youtube.com/watch?v=" + v.video_id + (v.start_seconds ? "&t=" + v.start_seconds + "s" : "");
  document.getElementById("vlist").innerHTML = list.length > 1 || isAdmin() ? list.map(function (r, i) {
    return '<div class="vitem' + (i === cur2.i ? " on" : "") + '" role="button" tabindex="0" data-vpick="' + i + '"><span>' + esc(r.title) + "</span>" + (i === cur2.i ? "<em>Playing</em>" : "") + (isAdmin() ? '<button type="button" class="vdel" data-vdel="' + esc(r.id) + '">Remove</button>' : "") + "</div>";
  }).join("") : "";
  document.getElementById("vadmin").innerHTML = isAdmin() ? '<div class="vadd"><h3>Add a video (admin)</h3><input id="vurl" type="url" inputmode="url" placeholder="Paste a YouTube link" autocomplete="off"><input id="vtitle" maxlength="120" placeholder="Title (for example: Lecture 1)"><button type="button" class="vgo" data-vadd>Add video</button><p class="vnote">The video must allow embedding. Students can always tap Open on YouTube.</p></div>' : "";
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
  if (t.closest("[data-vadd]")) add();
});
document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });

var appEl = document.getElementById("app");
if (appEl) new MutationObserver(enhance).observe(appEl, { childList: true, subtree: true });
document.addEventListener("sbchange", function () { enhance(); });
window.Videos = { parse: parse, reload: function () { return load(true); } };
load(false);
window.__videos = 1;
})();
      
