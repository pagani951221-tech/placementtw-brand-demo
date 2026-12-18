/* 「寄信」連結：很多人的電腦沒有設定預設郵件程式，直接按 mailto: 會完全沒反應。
   所以點到 mailto 連結時，改開一個小視窗：用 Gmail 寫信、用預設郵件程式開啟、複製信箱／內容。
   本站不會幫你寄信，信都是從你自己的信箱寄出。 */
(function () {
  "use strict";
  var box = null, lastFocus = null;
  function parse(href) {
    var m = /^mailto:([^?]*)(?:\?(.*))?$/i.exec(href), q = {};
    if (!m) return null;
    (m[2] || "").split("&").forEach(function (kv) {
      var i = kv.indexOf("="); if (i < 0) return;
      try { q[kv.slice(0, i).toLowerCase()] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, "%20")); } catch (e) { q[kv.slice(0, i).toLowerCase()] = kv.slice(i + 1); }
    });
    var to = m[1]; try { to = decodeURIComponent(to); } catch (e) {}
    return { to: to, subject: q.subject || "", body: q.body || "", href: href };
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function copy(text, btn, label) {
    function done() { btn.textContent = "已複製"; setTimeout(function () { btn.textContent = label; }, 1600); }
    function fallback() {
      var t = el("textarea"); t.value = text; t.setAttribute("readonly", ""); t.className = "mail-tmp";
      document.body.appendChild(t); t.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(t);
      if (ok) done(); else { btn.textContent = "請自行選取複製"; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }
  function close() {
    if (!box) return;
    document.removeEventListener("keydown", onKey, true);
    box.parentNode && box.parentNode.removeChild(box); box = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key !== "Tab" || !box) return;
    var f = box.querySelectorAll("a[href],button,textarea,input"); if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function open(m) {
    close(); lastFocus = document.activeElement;
    var back = el("div", "mail-back"), dlg = el("div", "mail-box");
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "mail-t");
    var h = el("h2", "", "寄信給站長"); h.id = "mail-t"; dlg.appendChild(h);
    dlg.appendChild(el("p", "mail-note", "本站不會幫你寄信。選一種方式，信會從你自己的信箱寄出；如果按了沒有反應，是因為這台電腦沒有設定預設郵件程式，請改用 Gmail 或複製內容。"));
    var l1 = el("label", "", "收件信箱"), a = el("input"); a.type = "text"; a.readOnly = true; a.value = m.to; l1.appendChild(a); dlg.appendChild(l1);
    if (m.subject) { var l2 = el("label", "", "主旨"), s = el("input"); s.type = "text"; s.readOnly = true; s.value = m.subject; l2.appendChild(s); dlg.appendChild(l2); }
    if (m.body) { var l3 = el("label", "", "內容（已預先填好，開啟信件後可以再修改）"), t = el("textarea"); t.readOnly = true; t.rows = 6; t.value = m.body; l3.appendChild(t); dlg.appendChild(l3); }
    var row = el("div", "mail-btns");
    var g = el("a", "mail-btn primary", "用 Gmail 寫信");
    g.href = "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(m.to) + "&su=" + encodeURIComponent(m.subject) + "&body=" + encodeURIComponent(m.body);
    g.target = "_blank"; g.rel = "noopener noreferrer"; row.appendChild(g);
    var d = el("a", "mail-btn", "用預設郵件程式"); d.href = m.href; row.appendChild(d);
    var st = el("p", "mail-status"); st.setAttribute("role", "status");
    d.addEventListener("click", function () { st.textContent = "如果沒有跳出郵件程式，代表這台電腦沒有設定預設郵件程式（手機和 Mac 通常有，Windows 常常沒有）。請改按「用 Gmail 寫信」，或複製信箱和內容。"; });
    var c1 = el("button", "mail-btn", "複製信箱"); c1.type = "button"; c1.addEventListener("click", function () { copy(m.to, c1, "複製信箱"); }); row.appendChild(c1);
    if (m.body || m.subject) {
      var c2 = el("button", "mail-btn", "複製主旨與內容"); c2.type = "button";
      c2.addEventListener("click", function () { copy((m.subject ? "主旨：" + m.subject + "\n\n" : "") + m.body, c2, "複製主旨與內容"); }); row.appendChild(c2);
    }
    var x = el("button", "mail-btn quiet", "關閉"); x.type = "button"; x.addEventListener("click", close); row.appendChild(x);
    dlg.appendChild(row); dlg.appendChild(st); back.appendChild(dlg); document.body.appendChild(back); box = back;
    back.addEventListener("mousedown", function (e) { if (e.target === back) close(); });
    document.addEventListener("keydown", onKey, true);
    g.focus();
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="mailto:"]');
    if (!a || a.closest(".mail-box")) return;
    var m = parse(a.getAttribute("href")); if (!m || !m.to) return;
    e.preventDefault(); open(m);
  });
})();
