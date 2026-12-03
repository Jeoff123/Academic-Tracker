/* Admin panel: list users, reset a password, delete a user. Only works for accounts in the admins table. */
(function () {
"use strict";
var users = [], q = "";
function sb() { return window.SB; }
function esc(s) { return sb().esc(s); }
function dt(x) { return x ? new Date(x).toLocaleDateString() : ""; }
function close() { var m = document.getElementById("admodal"); if (m) m.remove(); }
function open() {
  close(); q = "";
  var m = document.createElement("div"); m.className = "amodal"; m.id = "admodal";
  m.innerHTML = '<div class="acard adm" role="dialog" aria-modal="true" aria-label="Manage users"><h2>Manage users</h2><p class="asub" id="adcount">Loading...</p><input id="adq" class="adq" type="search" placeholder="Search by name or email" autocomplete="off"><div id="adlist"></div><div class="abtns" style="margin-top:12px"><button type="button" class="alink" data-adclose>Close</button></div></div>';
  document.body.appendChild(m); load();
}
function load() {
  sb().call("/rest/v1/rpc/admin_list_users", "POST", {}).then(function (r) { users = r || []; draw(); })
    .catch(function (e) { var c = document.getElementById("adcount"); if (c) c.textContent = sb().nice(e); });
}
function draw() {
  var list = document.getElementById("adlist"), c = document.getElementById("adcount"); if (!list) return;
  var t = q.toLowerCase(), rows = users.filter(function (u) { return !t || (u.name || "").toLowerCase().indexOf(t) > -1 || (u.email || "").toLowerCase().indexOf(t) > -1; });
  c.textContent = users.length + " user" + (users.length === 1 ? "" : "s") + (t ? ", " + rows.length + " shown" : "");
  list.innerHTML = rows.map(function (u) {
    return '<div class="adrow"><div class="adav">' + esc((u.name || "?").charAt(0).toUpperCase()) + '</div><div class="adtx"><b>' + esc(u.name || "Student") + (u.is_admin ? ' <span class="adtag">admin</span>' : "") + "</b><small>" + esc(u.email) + "</small><small>Joined " + dt(u.created_at) + (u.last_sign_in_at ? ", last sign-in " + dt(u.last_sign_in_at) : "") + "</small></div>" +
      (u.is_admin ? "" : '<div class="adbt"><button type="button" class="adb" data-adstudy="' + esc(u.user_id) + '" data-name="' + esc(u.name || "") + '">Study time</button><button type="button" class="adb" data-adreset="' + esc(u.user_id) + '">Reset password</button><button type="button" class="adb del" data-addel="' + esc(u.user_id) + '">Delete</button></div>') + "</div>";
  }).join("") || '<p class="asub">No users found.</p>';
}
function find(id) { return users.filter(function (u) { return u.user_id === id; })[0]; }
document.addEventListener("click", function (e) {
  var t = e.target.closest ? e.target : null; if (!t) return;
  var m = document.getElementById("admodal"); if (!m || !m.contains(t)) return;
  if (t === m || t.closest("[data-adclose]")) { close(); return; }
  var b = t.closest("[data-adreset]"), u;
  if (b) {
    u = find(b.dataset.adreset); var pw = prompt("New password for " + (u ? u.name : "this user") + " (at least 6 characters):");
    if (pw === null) return; if (pw.length < 6) { sb().toast("Password must be at least 6 characters"); return; }
    sb().call("/rest/v1/rpc/admin_set_password", "POST", { target: b.dataset.adreset, new_password: pw }).then(function () { sb().toast("Password changed"); }).catch(function (er) { sb().toast(sb().nice(er)); });
    return;
  }
  b = t.closest("[data-addel]");
  if (b) {
    u = find(b.dataset.addel);
    if (!confirm("Delete " + (u ? u.name + " (" + u.email + ")" : "this user") + "?\n\nTheir account and all saved data are removed permanently.")) return;
    sb().call("/rest/v1/rpc/admin_delete_user", "POST", { target: b.dataset.addel }).then(function () { sb().toast("User deleted"); load(); }).catch(function (er) { sb().toast(sb().nice(er)); });
  }
});
document.addEventListener("input", function (e) { if (e.target && e.target.id === "adq") { q = e.target.value; draw(); } });
document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
/* ---------- remove fake study time ---------- */
var sUser = null;
function dur(s) { var m = Math.round(s / 60), h = Math.floor(m / 60); return h ? h + "h " + (m % 60) + "m" : m + "m"; }
function dayLabel(d) { return new Date(d + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }); }
function closeStudy() { var m = document.getElementById("stmodal"); if (m) m.remove(); sUser = null; }
function study(uid, name) {
  closeStudy(); sUser = { id: uid, name: name || "Student" };
  var m = document.createElement("div"); m.className = "amodal"; m.id = "stmodal";
  m.innerHTML = '<div class="acard adm" role="dialog" aria-modal="true" aria-label="Study time"><h2>Study time</h2><p class="asub" id="stsub">' + esc(sUser.name) + '</p><div id="stbody"><p class="asub">Loading...</p></div><div class="abtns" style="margin-top:12px"><button type="button" class="alink" data-stclose>Close</button></div></div>';
  document.body.appendChild(m); loadStudy();
}
function loadStudy() {
  if (!sUser) return;
  sb().call("/rest/v1/rpc/admin_study_info", "POST", { p_user: sUser.id }).then(drawStudy).catch(function (e) { var b = document.getElementById("stbody"); if (b) b.textContent = sb().nice(e); });
}
function drawStudy(r) {
  if (!sUser || !document.getElementById("stbody")) return;
  var days = r.days || [], tot = 0; days.forEach(function (d) { if (!d.voided) tot += d.seconds; });
  document.getElementById("stsub").innerHTML = esc(sUser.name) + ": " + dur(tot) + " counted" + (r.banned ? ' <span class="adtag" style="background:#c2410c">blocked</span>' : "");
  document.getElementById("stbody").innerHTML = '<div class="abtns" style="grid-template-columns:1fr 1fr"><button type="button" class="aghost" data-stall>Remove all</button><button type="button" class="aghost" data-stban="' + (r.banned ? 0 : 1) + '">' + (r.banned ? "Allow again" : "Block from board") + "</button></div>" +
    (days.map(function (d) {
      var long = !d.voided && d.seconds >= 36000;
      return '<div class="adrow"><div class="adtx"><b>' + esc(dayLabel(d.day)) + "</b><small>" + (d.voided ? "Removed by admin" : dur(d.seconds) + (long ? " (very long day)" : "")) + '</small></div><div class="adbt" style="width:auto;padding:0">' + (d.voided ? '<button type="button" class="adb" data-stallow="' + esc(d.day) + '">Allow day</button>' : '<button type="button" class="adb del" data-stvoid="' + esc(d.day) + '">Remove</button>') + "</div></div>";
    }).join("") || '<p class="asub">No study time reported.</p>');
}
function act(rpc, args, msg) {
  sb().call("/rest/v1/rpc/" + rpc, "POST", args).then(function () { sb().toast(msg); loadStudy(); if (location.hash === "#community" && typeof route === "function") route(); }).catch(function (e) { sb().toast(sb().nice(e)); });
}
document.addEventListener("click", function (e) {
  var t = e.target.closest ? e.target : null; if (!t) return;
  var b = t.closest("[data-lrev]") || t.closest("[data-adstudy]");
  if (b) { if (b.dataset.adstudy) { var ad = document.getElementById("admodal"); if (ad) ad.remove(); } study(b.dataset.lrev || b.dataset.adstudy, b.dataset.name); return; }
  var m = document.getElementById("stmodal"); if (!m || !m.contains(t) || !sUser) return;
  if (t === m || t.closest("[data-stclose]")) { closeStudy(); return; }
  if ((b = t.closest("[data-stvoid]"))) { if (confirm("Remove " + dayLabel(b.dataset.stvoid) + " for " + sUser.name + "?\n\nThe student cannot add that day again.")) act("admin_void_study", { p_user: sUser.id, p_day: b.dataset.stvoid }, "Study time removed"); }
  else if ((b = t.closest("[data-stallow]"))) act("admin_void_study", { p_user: sUser.id, p_day: b.dataset.stallow, p_void: false }, "Day allowed again");
  else if (t.closest("[data-stall]")) { if (confirm("Remove ALL study time for " + sUser.name + "?\n\nThis clears the last week too and cannot be undone.")) act("admin_void_study", { p_user: sUser.id, p_day: null }, "All study time removed"); }
  else if ((b = t.closest("[data-stban]"))) act("admin_set_ban", { p_user: sUser.id, p_banned: b.dataset.stban === "1" }, b.dataset.stban === "1" ? "Blocked from the leaderboard" : "Allowed on the leaderboard");
});
window.Admin = { open: open, study: study };
window.__admin = 1;
})();
