// 站長管理頁：只有持有 ADMIN_TOKEN 的人能查看狀態、暫停／恢復 AI 模擬面試，並管理登入授權（邀請碼、白名單、使用者）、資料回報、花費。
// 2026-12-06 改版：上方總覽＋分頁；手機上表格變成一列一張卡（欄名放 data-l）。
// 密碼只放在這個分頁的 sessionStorage（關掉分頁就消失），只送給本站的 /api/admin。
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var KEY = "ptw_admin_tok", TAB = "ptw_admin_tab";
  var tok = "", last = null, codes = [], users = [], reports = [], rpTool = "";
  try { tok = sessionStorage.getItem(KEY) || ""; } catch(e){}
  function say(el, t, bad){ el.textContent = t || ""; el.className = "msg" + (bad ? " bad" : ""); }
  async function call(action, extra){
    var r = await fetch("/api/admin", { method: "POST", headers: { "content-type": "application/json", "authorization": "Bearer " + tok }, body: JSON.stringify(Object.assign({ action: action }, extra || {})) });
    var j = await r.json().catch(function(){ return {}; });
    if(!r.ok) throw Object.assign(new Error((j.error && j.error.message) || "發生錯誤"), { status: r.status, code: j.error && j.error.code });
    return j;
  }
  function fmt(iso){
    if(!iso) return "—";
    try { return new Date(iso).toLocaleString("zh-TW", { hour12: false }); } catch(e){ return String(iso); }
  }
  function day(ms){ if(!ms) return "不限"; try { return new Date(ms).toLocaleDateString("zh-TW"); } catch(e){ return "—"; } }
  function ntd(usd){ return Math.round(usd * 32 * 10) / 10; }
  function money(usd){ return "US$" + usd.toFixed(usd < 1 ? 3 : 2) + "（約 " + ntd(usd) + " 元）"; }
  function el(tag, text, cls){ var e = document.createElement(tag); if(text != null) e.textContent = text; if(cls) e.className = cls; return e; }
  function td(text, label, cls){ var c = el("td", text, cls); if(label) c.setAttribute("data-l", label); return c; }
  function btn(text, fn, cls){ var b = el("button", text, "sm" + (cls ? " " + cls : "")); b.type = "button"; b.addEventListener("click", fn); return b; }
  function copy(text, b){
    var done = function(){ if(b){ var t = b.textContent; b.textContent = "已複製"; setTimeout(function(){ b.textContent = t; }, 1500); } };
    if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function(){ prompt("請手動複製：", text); });
    else prompt("請手動複製：", text);
  }
  // 給買家的訊息：碼、怎麼用、每天幾場、到期日
  function buyerMsg(code, daily, exp){
    return "您好，這是您的 AI 模擬面試邀請碼：" + code + "\n" +
      "使用方式：到 https://placementtw.com/interview/ 用 Google 帳號登入，畫面出現「輸入邀請碼」時貼上就可以開始練習。\n" +
      "每天可以練習 " + daily + " 場" + (exp ? "，有效期限到 " + day(exp) : "") + "。有問題隨時跟我說！";
  }
  // 手機型號：把一長串瀏覽器資訊縮成「iPhone・IG 內建瀏覽器」這樣
  function device(ua){
    ua = String(ua || ""); if(!ua) return "";
    var os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Macintosh/.test(ua) ? "Mac" : "";
    var br = /Instagram/.test(ua) ? "IG 內建瀏覽器" : /FBAN|FBAV/.test(ua) ? "FB 內建瀏覽器" : /Line\//.test(ua) ? "LINE 內建瀏覽器" : /Barcelona/.test(ua) ? "Threads 內建瀏覽器"
      : /EdgA?\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
    return [os, br].filter(Boolean).join("・") || "其他裝置";
  }

  // ---------- 分頁 ----------
  function showTab(name){
    document.querySelectorAll(".tabs [data-tab]").forEach(function(b){ b.setAttribute("aria-selected", b.dataset.tab === name ? "true" : "false"); });
    document.querySelectorAll("[data-pane]").forEach(function(p){ p.hidden = p.dataset.pane !== name; });
    try { sessionStorage.setItem(TAB, name); } catch(e){}
  }
  document.querySelectorAll(".tabs [data-tab]").forEach(function(b){ b.addEventListener("click", function(){ showTab(b.dataset.tab); }); });
  document.querySelectorAll("[data-go]").forEach(function(b){ b.addEventListener("click", function(){ showTab(b.dataset.go); document.querySelector(".tabs").scrollIntoView({ block: "start" }); }); });
  function tile(id, v, s, cls){ var t = $(id); t.querySelector(".v").textContent = v; t.querySelector(".s").textContent = s || ""; t.className = "tile" + (cls ? " " + cls : ""); }

  // ---------- 狀態 ----------
  function render(s){
    last = s;
    $("login").hidden = true; $("panel").hidden = false; $("refresh").hidden = false; $("logout").hidden = false;
    $("updated").textContent = "更新於 " + new Date().toLocaleTimeString("zh-TW", { hour12: false });
    var on = !!s.ai_on;
    $("state").textContent = on ? "開放中" : "已暫停";
    $("state").className = "state " + (on ? "on" : "off");
    $("sub").textContent = s.forced_off
      ? "目前被緊急開關（AI_ENABLED=0）強制關閉，這裡的按鈕無法改變它；請到 Cloudflare 後台把 AI_ENABLED 刪除或改成 1。"
      : (on ? "使用者可以正常使用 AI 模擬面試，每次出題與總評都會產生 Claude 的費用。" : "使用者看到「暫停開放」，不會再呼叫 Claude，也不會產生 AI 費用。");
    $("toggle").textContent = on ? "暫停 AI 模擬面試" : "恢復 AI 模擬面試";
    $("toggle").className = "big " + (on ? "danger" : "go");
    $("toggle").disabled = !!s.forced_off;
    $("toggle").dataset.action = on ? "off" : "on";
    $("calls").textContent = s.today_calls + " / " + s.daily_limit;
    $("yest").textContent = String(s.yesterday_calls);
    $("changed").textContent = fmt(s.changed_at);
    var tc = Number(s.tts_month_chars) || 0, tf = Number(s.tts_free_monthly) || 500000, pct = Math.round(tc * 100 / tf);
    $("ttsUse").textContent = tc.toLocaleString("zh-TW") + " / " + tf.toLocaleString("zh-TW") + " 字（" + pct + "%）" + (pct >= 80 ? "：快用完了，用完會改用瀏覽器語音，不會被收費" : "");
    $("keys").textContent = (s.key_set ? "Claude 金鑰已設定" : "Claude 金鑰未設定") + "；" + (s.tts_set ? "擬真語音已設定" : "擬真語音未啟用");
    var u = s.usage || [], t0 = u[0] || { usd: 0, sessions: 0 }, m30 = u.reduce(function(a, x){ return a + (x.usd || 0); }, 0);
    tile("tAi", on ? "開放中" : "已暫停", s.forced_off ? "被緊急開關關閉" : (on ? "點這裡可以暫停" : "使用者目前不能用"), on ? "on" : "off");
    tile("tToday", ntd(t0.usd) + " 元", t0.sessions + " 場・AI 呼叫 " + s.today_calls + " / " + s.daily_limit, s.today_calls >= s.daily_limit * 0.8 ? "alert" : "");
    tile("tMonth", ntd(m30) + " 元", "共 " + u.reduce(function(a, x){ return a + (x.sessions || 0); }, 0) + " 場");
    renderUsage(u);
    renderAuth(s);
  }
  function renderUsage(rows){
    var tb = $("useTbl").querySelector("tbody"); tb.textContent = "";
    rows.forEach(function(u){
      var tr = el("tr");
      [[u.day, "日期"], [String(u.sessions), "場數"], [String(u.reports), "總評"], [String(u.calls), "AI 呼叫"],
       [u.calls ? money(u.usd) + (u.known ? "" : "＋未知模型") : "—", "花費"], [u.sessions ? money(u.usd / u.sessions) : "—", "平均每場"]]
        .forEach(function(x){ tr.appendChild(td(x[0], x[1], "num")); });
      tb.appendChild(tr);
    });
    var sum = function(n){ return rows.slice(0, n).reduce(function(a, x){ return a + (x.usd || 0); }, 0); };
    var ses = function(n){ return rows.slice(0, n).reduce(function(a, x){ return a + (x.sessions || 0); }, 0); };
    var month = (rows[0] && rows[0].day || "").slice(0, 7), mUsd = 0, mSes = 0;
    rows.forEach(function(x){ if(x.day.slice(0, 7) === month){ mUsd += x.usd || 0; mSes += x.sessions || 0; } });
    var box = $("sums"); box.textContent = "";
    [["今天", sum(1), ses(1)], ["近 7 天", sum(7), ses(7)], ["本月", mUsd, mSes], ["近 30 天", sum(30), ses(30)]].forEach(function(x){
      var d = el("div"); d.appendChild(el("span", x[0])); d.appendChild(el("b", ntd(x[1]) + " 元")); d.appendChild(el("span", x[2] + " 場・US$" + x[1].toFixed(2))); box.appendChild(d);
    });
    var ch = $("chart"), max = Math.max.apply(null, rows.map(function(x){ return x.usd || 0; }).concat([0.0001]));
    ch.textContent = "";
    rows.slice().reverse().forEach(function(x, i, arr){
      var b = el("i", null, (x.usd ? "" : "zero") + (i === arr.length - 1 ? " today" : ""));
      b.style.height = Math.max(2, Math.round((x.usd || 0) / max * 100)) + "%"; b.title = x.day + "：" + ntd(x.usd || 0) + " 元";
      ch.appendChild(b);
    });
    if(rows.length){ var a = el("span", rows[rows.length - 1].day.slice(5), "lab"); a.style.left = "0"; ch.appendChild(a); var z = el("span", "今天", "lab"); z.style.right = "0"; ch.appendChild(z); }
  }

  // ---------- 登入與授權（邀請碼／白名單／使用者） ----------
  function fill(tbl, rows, empty, cols){
    var tb = tbl.querySelector("tbody"); tb.textContent = "";
    if(!rows.length){ var tr = el("tr"), c = el("td", empty); c.colSpan = cols; c.style.color = "var(--muted)"; tr.appendChild(c); tb.appendChild(tr); return; }
    rows.forEach(function(r){ tb.appendChild(r); });
  }
  function renderAuth(s){
    var on = !!s.auth_on;
    $("authOff").hidden = on; $("accessOn").hidden = !on; $("authOff2").hidden = on; $("authOn").hidden = !on;
    document.querySelectorAll("[data-auth]").forEach(function(c){ c.hidden = !on; });
    if(!on){ tile("tCodes", "—", "沒有啟用登入"); tile("tUsers", "—", "沒有啟用登入"); return; }
    $("openState").textContent = s.open_login ? "目前：所有登入的人都可以使用" : "目前：只有邀請碼或白名單的人可以使用";
    $("openSub").textContent = s.open_login ? "每人每天的場數用預設值；費用風險較高，不需要時請關閉。" : "沒有邀請碼、也不在白名單的人，登入後會被要求輸入邀請碼。";
    $("openBtn").textContent = s.open_login ? "關閉開放" : "開放所有登入者";
    $("openBtn").dataset.next = s.open_login ? "0" : "1";
    $("trialState").textContent = s.trial ? "免費試用：開放中" : "免費試用：關閉";
    $("trialSub").textContent = (s.trial ? "沒有邀請碼的人登入後，每個帳號可以免費試用一場（" + s.trial_questions + " 題），用過就不能再用。" : "打開後，沒有邀請碼的人每個帳號可以免費試用一場（" + s.trial_questions + " 題）。") + "已用過試用的帳號：" + s.trial_used + " 個。";
    $("trialBtn").textContent = s.trial ? "關閉免費試用" : "開放免費試用";
    $("trialBtn").dataset.next = s.trial ? "0" : "1";
    loadLists();
  }
  function codeLive(x){ return !x.disabled && !(x.exp && x.exp < Date.now()) && !(x.max && x.used >= x.max); }
  async function loadLists(){
    try {
      var bad = function(){ return null; }, c = await call("code_list").catch(bad) || { codes: [] }, a = await call("allow_list").catch(bad) || { list: [] }, u = await call("user_list").catch(bad) || { users: [], fail: true };
      if(u.fail) say($("umsg"), "使用者清單讀取失敗，請按「重新整理」再試。", true);
      codes = c.codes; users = u.users;
      fill($("codeTbl"), codes.map(function(x){
        var tr = el("tr"), expired = x.exp && x.exp < Date.now(), full = x.max && x.used >= x.max;
        tr.appendChild(td(x.code, "邀請碼", "num")); tr.appendChild(td(x.name, "名稱"));
        tr.appendChild(td(x.used + " / " + (x.max || "不限"), "已兌換", "num")); tr.appendChild(td(String(x.daily), "每天", "num")); tr.appendChild(td(day(x.exp), "到期"));
        var st = td("", "狀態"); st.appendChild(el("span", x.disabled ? "已停用" : (expired ? "已過期" : (full ? "已額滿" : "可用")), "tag " + (codeLive(x) ? "ok" : "no"))); tr.appendChild(st);
        var ac = td("", "", "act");
        ac.appendChild(btn(x.disabled ? "啟用" : "停用", async function(){ if(x.disabled || confirm("確定停用邀請碼「" + x.name + "」？用這組碼的人會立刻不能開始新的一場。")) await act("code_set", { code: x.code, disabled: !x.disabled }, "cmsg"); }));
        var cp = btn("複製訊息", function(){ copy(buyerMsg(x.code, x.daily, x.exp), cp); }); ac.appendChild(cp);
        tr.appendChild(ac);
        return tr;
      }), "還沒有邀請碼", 7);
      fill($("allowTbl"), a.list.map(function(x){
        var tr = el("tr"); tr.appendChild(td(x.email, "Email")); tr.appendChild(td(x.grp, "群組")); tr.appendChild(td(String(x.daily), "每天", "num"));
        var ac = td("", "", "act"); ac.appendChild(btn("移除", async function(){ if(confirm("確定把 " + x.email + " 移出白名單？")) await act("allow_remove", { email: x.email }, "cmsg"); }, "warn")); tr.appendChild(ac); return tr;
      }), "白名單是空的", 4);
      renderUsers();
      var live = codes.filter(codeLive).length, today = users.filter(function(x){ return x.today > 0; }).length;
      tile("tCodes", String(live), "共 " + codes.length + " 組・已兌換 " + codes.reduce(function(s, x){ return s + (x.used || 0); }, 0) + " 人");
      tile("tUsers", String(users.length) + (users.length >= 300 ? "+" : ""), "今天有 " + today + " 人練習");
    } catch(e){ say($("amsg"), e.message || "讀取失敗", true); }
  }
  function renderUsers(){
    var q = $("userQ").value.trim().toLowerCase();
    var list = users.filter(function(x){ return !q || String(x.email || x.uid).toLowerCase().indexOf(q) >= 0 || String(x.code || "").toLowerCase().indexOf(q) >= 0; });
    fill($("userTbl"), list.map(function(x){
      var tr = el("tr"); tr.appendChild(td(x.email || x.uid, "Email")); tr.appendChild(td(x.code || "—", "邀請碼", "num")); tr.appendChild(td(String(x.today), "今天已用", "num")); tr.appendChild(td(fmt(x.last), "最後登入"));
      var st = td("", "狀態"); st.appendChild(el("span", x.blocked ? "已停權" : "正常", "tag " + (x.blocked ? "no" : "ok"))); tr.appendChild(st);
      var ac = td("", "", "act"); ac.appendChild(btn(x.blocked ? "解除停權" : "停權", async function(){ if(x.blocked || confirm("確定把 " + (x.email || x.uid) + " 停權？")) await act("user_block", { uid: x.uid, blocked: !x.blocked }, "umsg"); }, x.blocked ? "" : "warn")); tr.appendChild(ac); return tr;
    }), q ? "找不到符合的帳號" : "還沒有人登入過", 6);
    $("userNote").textContent = users.length >= 300 ? "帳號超過 300 位，這裡只列出其中 300 位（不一定是最近登入的）。" : "";
  }
  $("userQ").addEventListener("input", renderUsers);
  async function act(action, extra, where){
    var m = $(where || "amsg");
    try { await call(action, extra); await loadLists(); say(m, "已更新。"); }
    catch(e){ say(m, e.message || "失敗", true); }
  }
  async function flip(action, b){
    if(b.dataset.next === "1" && !confirm(action === "trial" ? "確定開放免費試用？沒有邀請碼的人每個帳號可以試用一場，會增加 AI 費用。" : "確定開放所有登入的人使用？會增加 AI 費用。")) return;
    try { await call(action, { on: b.dataset.next === "1" }); await refresh(); say($("smsg"), "已更新。"); }
    catch(e){ say($("smsg"), e.message || "失敗", true); }
  }
  $("trialBtn").addEventListener("click", function(){ flip("trial", $("trialBtn")); });
  $("openBtn").addEventListener("click", function(){ flip("open_login", $("openBtn")); });
  var lastNew = null;
  $("codeForm").addEventListener("submit", async function(ev){
    ev.preventDefault();
    try {
      var daily = Number($("cDaily").value), days = Number($("cDays").value);
      var r = await call("code_create", { name: $("cName").value, daily: daily, max: Number($("cMax").value), days: days });
      lastNew = { code: r.code, daily: Math.max(1, Math.min(20, daily || 3)), exp: r.exp || 0 };   // 到期日以伺服器算的為準（到當天結束）
      $("newCodeText").textContent = r.code; $("newCode").hidden = false; $("cName").value = ""; say($("amsg"), "");
      await loadLists();
    } catch(e){ say($("amsg"), e.message || "失敗", true); }
  });
  $("copyCode").addEventListener("click", function(){ copy($("newCodeText").textContent, $("copyCode")); });
  $("copyMsg").addEventListener("click", function(){ if(lastNew) copy(buyerMsg(lastNew.code, lastNew.daily, lastNew.exp), $("copyMsg")); });
  $("allowForm").addEventListener("submit", async function(ev){
    ev.preventDefault();
    try { await call("allow_add", { email: $("aEmail").value, group: $("aGroup").value, daily: Number($("aDaily").value) }); $("aEmail").value = ""; say($("amsg"), "已加入白名單。"); await loadLists(); }
    catch(e){ say($("amsg"), e.message || "失敗", true); }
  });

  // ---------- 資料回報 ----------
  var TOOL = { apply: "個人申請", tech: "四技", fenfa: "分科", star: "繁星", tve: "統測" };
  function renderReports(){
    var all = $("rpAll").checked, open = reports.filter(function(x){ return !x.done; });
    var list = reports.filter(function(x){ return (all || !x.done) && (!rpTool || x.tool === rpTool); }).sort(function(a, b){ return String(b.t).localeCompare(String(a.t)); });
    say($("rpmsg"), reports.length ? ("共 " + reports.length + " 則，未處理 " + open.length + " 則") : "還沒有回報。");
    $("rpBadge").textContent = String(open.length); $("rpBadge").hidden = !open.length;
    tile("tRp", String(open.length), reports.length ? "共 " + reports.length + " 則" : "還沒有回報", open.length ? "alert" : "");
    // 篩選按鈕：只列有回報的工具
    var chips = $("rpTools"); chips.textContent = "";
    var tools = []; reports.forEach(function(x){ if(tools.indexOf(x.tool) < 0) tools.push(x.tool); });
    if(tools.length > 1) [""].concat(tools).forEach(function(t){
      var b = btn(t ? (TOOL[t] || t) : "全部", function(){ rpTool = t; renderReports(); }); b.setAttribute("aria-pressed", rpTool === t ? "true" : "false"); chips.appendChild(b);
    });
    var box = $("rpList"); box.textContent = "";
    list.forEach(function(x){
      var d = el("div", null, "rp-item" + (x.done ? " done" : ""));
      d.appendChild(el("div", [TOOL[x.tool] || x.tool, x.school, x.dept, x.code ? "代碼 " + x.code : ""].filter(Boolean).join("・"), "rp-h"));
      d.appendChild(el("div", x.text, "rp-t"));
      var meta = el("div", fmt(x.t) + "・" + (device(x.ua) || "未知裝置") + "・", "fine");
      if(x.email){ var m = el("a", "回信給 " + x.email); m.href = "mailto:" + encodeURIComponent(x.email) + "?subject=" + encodeURIComponent("關於你回報的資料：" + [x.school, x.dept].filter(Boolean).join(" ")); meta.appendChild(m); }
      else meta.appendChild(document.createTextNode("沒有留 Email"));
      if(x.ua) meta.title = x.ua;
      d.appendChild(meta);
      var row = el("div", null, "row");
      row.appendChild(btn(x.done ? "改回未處理" : "標記已處理", async function(){ await reportAct("report_set", { id: x.id, done: !x.done }); }));
      row.appendChild(btn("刪除", async function(){ if(confirm("確定刪除這則回報？刪除後無法復原。")) await reportAct("report_delete", { id: x.id }); }, "warn"));
      d.appendChild(row); box.appendChild(d);
    });
  }
  async function loadReports(){
    try { reports = (await call("report_list")).list; renderReports(); }
    catch(e){ say($("rpmsg"), e.message || "讀取失敗", true); }
  }
  async function reportAct(action, extra){
    try { await call(action, extra); await loadReports(); } catch(e){ say($("rpmsg"), e.message || "失敗", true); }
  }
  $("rpReload").addEventListener("click", loadReports);
  $("rpAll").addEventListener("change", renderReports);

  async function refresh(){
    try { render(await call("status")); say($("pmsg"), ""); loadReports(); }
    catch(e){
      if(e.status === 401 || e.status === 404 || e.status === 429){ $("login").hidden = false; $("panel").hidden = true; $("refresh").hidden = true; $("logout").hidden = true; say($("lmsg"), e.status === 404 ? (e.code === "admin_weak" ? "管理密碼（ADMIN_TOKEN）太短，至少要 12 個字元。請重新設定一個長一點的密碼。" : "網站尚未設定管理密碼（ADMIN_TOKEN）。請先雙擊 set-admin-password.bat 設定。") : e.message, true); try { sessionStorage.removeItem(KEY); } catch(_){} }
      else say($("panel").hidden ? $("lmsg") : $("pmsg"), e.status ? (e.message || "讀取失敗，請稍後再試。") : "連線失敗，請檢查網路後再試。", true);
    }
  }
  $("loginForm").addEventListener("submit", function(ev){
    ev.preventDefault(); tok = $("pw").value.trim(); $("pw").value = "";
    if(!tok) return;
    try { sessionStorage.setItem(KEY, tok); } catch(e){}
    say($("lmsg"), "確認中…"); refresh();
  });
  $("toggle").addEventListener("click", async function(){
    var a = $("toggle").dataset.action; if(!a) return;
    if(a === "off" && !confirm("確定暫停 AI 模擬面試？使用者會看到「暫停開放」。")) return;
    $("toggle").disabled = true; say($("pmsg"), "處理中…");
    try { render(await call(a)); say($("pmsg"), a === "off" ? "已暫停。因為全球快取，最多約 1 分鐘後所有使用者都會看到暫停。" : "已恢復開放。最多約 1 分鐘後所有使用者都可以使用。"); }
    catch(e){ say($("pmsg"), e.message || "失敗", true); $("toggle").disabled = false; }
  });
  $("refresh").addEventListener("click", refresh);
  $("logout").addEventListener("click", function(){ tok = ""; try { sessionStorage.removeItem(KEY); } catch(e){} $("panel").hidden = true; $("login").hidden = false; $("refresh").hidden = true; $("logout").hidden = true; $("updated").textContent = ""; say($("lmsg"), ""); });
  try { var t = sessionStorage.getItem(TAB); if(t && document.querySelector('[data-pane="' + t + '"]')) showTab(t); } catch(e){}
  if(tok) refresh();
})();
