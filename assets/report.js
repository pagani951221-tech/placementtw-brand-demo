/* 「回報資料有誤」：按鈕帶 data-report（管道、學校、校系、代碼），按下後在頁面上開一個小視窗，直接送到本站 /api/report。
   不用登入；不會附上你填的成績。站長在 /admin/ 看回報。 */
(function () {
  "use strict";
  var TOOL = { apply: "大學個人申請", tech: "科大四技申請", fenfa: "分科分發入學", star: "繁星推薦", tve: "統測升科大" };
  var dlg, ctx, lastFocus;
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function style() {
    var s = el("style", { "data-rp": "" });
    s.textContent = ".rp-bg{position:fixed;inset:0;background:rgba(20,25,40,.45);display:flex;align-items:center;justify-content:center;padding:16px;z-index:9999}" +
      ".rp{background:var(--surface,#fff);color:var(--ink,#1d2742);border-radius:16px;max-width:460px;width:100%;max-height:90vh;overflow:auto;padding:20px 20px 16px;box-shadow:0 20px 60px rgba(0,0,0,.25)}" +
      ".rp h2{font-size:20px;margin:0 0 6px}.rp p{margin:6px 0;font-size:14px;line-height:1.6}.rp .rp-ctx{color:var(--ink-2,#4b5473);background:var(--surface-2,#ebeff8);border-radius:10px;padding:8px 10px;font-size:13px}" +
      ".rp label{display:block;font-size:14px;font-weight:600;margin:12px 0 4px}.rp textarea,.rp input{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:10px;border:1px solid var(--line,#d9dfec);border-radius:10px;background:#fff;color:inherit}" +
      ".rp textarea{min-height:110px;resize:vertical}.rp .rp-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}" +
      ".rp .rp-row{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}.rp button{font:inherit;font-size:15px;padding:9px 16px;border-radius:10px;border:1px solid var(--line,#d9dfec);background:#fff;color:inherit;cursor:pointer}" +
      ".rp button.rp-send{background:var(--accent,#2f55c8);border-color:var(--accent,#2f55c8);color:#fff}.rp button:disabled{opacity:.6;cursor:default}.rp .rp-msg{min-height:1.4em;font-size:14px}.rp .rp-msg.bad{color:#b42318}";
    document.head.appendChild(s);
  }
  function close() {
    if (!dlg) return;
    dlg.remove(); dlg = null;
    document.removeEventListener("keydown", onKey);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function onKey(e) {
    if (e.key === "Escape") { close(); return; }
    if (e.key !== "Tab" || !dlg) return;
    var f = dlg.querySelectorAll("textarea,input:not(.rp-hp),button:not(:disabled)"); if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !dlg.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  }
  function open(c, from) {
    if (!document.querySelector("style[data-rp]")) style();
    close();
    ctx = c; lastFocus = from;
    var where = [TOOL[c.tool] || "", [c.school, c.dept].filter(Boolean).join(" "), c.code ? "代碼 " + c.code : ""].filter(Boolean).join("・");
    dlg = el("div", { "class": "rp-bg" });
    var box = el("div", { "class": "rp", role: "dialog", "aria-modal": "true", "aria-labelledby": "rpTtl" });
    var ta = el("textarea", { id: "rpText", maxlength: "1000", placeholder: "例如：115 年的招生名額應該是 12，不是 10（附上簡章頁碼或連結更好）" });
    var mail = el("input", { id: "rpMail", type: "email", maxlength: "120", autocomplete: "email", placeholder: "想收到回覆再填" });
    var hp = el("input", { "class": "rp-hp", name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" });
    var msg = el("p", { "class": "rp-msg", role: "status" });
    var send = el("button", { type: "button", "class": "rp-send" }, "送出");
    var cancel = el("button", { type: "button" }, "取消");
    box.append(el("h2", { id: "rpTtl" }, "回報資料有誤"),
      el("p", null, "哪裡和簡章不一樣？寫得越清楚越好，例如哪一年、哪一欄。"),
      el("p", { "class": "rp-ctx" }, "會一起附上：" + where + "、你的裝置與瀏覽器類型。不會附上你填的成績。"),
      el("label", { "for": "rpText" }, "哪裡不對"), ta,
      el("label", { "for": "rpMail" }, "Email（選填）"), mail, hp, msg,
      el("div", { "class": "rp-row" }));
    box.lastChild.append(cancel, send);
    dlg.appendChild(box); document.body.appendChild(dlg);
    dlg.addEventListener("click", function (e) { if (e.target === dlg) close(); });
    cancel.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    send.addEventListener("click", async function () {
      if (ta.value.trim().length < 4) { msg.className = "rp-msg bad"; msg.textContent = "請寫下哪裡不對。"; ta.focus(); return; }
      send.disabled = true; msg.className = "rp-msg"; msg.textContent = "送出中…";
      try {
        var r = await fetch("/api/report", { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify(Object.assign({}, ctx, { text: ta.value, email: mail.value, website: hp.value, page: location.pathname })) });
        var j = await r.json().catch(function () { return {}; });
        if (!r.ok) throw new Error((j.error && j.error.message) || "送出失敗，請稍後再試。");
        box.textContent = "";
        box.append(el("h2", { id: "rpTtl" }, "已收到，謝謝你！"), el("p", null, mail.value.trim() ? "站長確認後會回信給你。" : "站長會盡快確認並修正。"));
        var ok = el("button", { type: "button" }, "關閉"); ok.addEventListener("click", close);
        var row = el("div", { "class": "rp-row" }); row.appendChild(ok); box.appendChild(row); ok.focus();
      } catch (e) { send.disabled = false; msg.className = "rp-msg bad"; msg.textContent = e.message; }
    });
    ta.focus();
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-report]");
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var c = {}; try { c = JSON.parse(b.getAttribute("data-report")); } catch (x) {}
    open(c, b);
  });
})();
