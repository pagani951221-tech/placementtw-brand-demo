/* 統測區：四技二專日間部聯合登記分發。選招生群類別、輸入統測五科「原始分數」→ 對照 113–115 學年度各校系的最低錄取總分數。
   所有計算都在瀏覽器裡完成，成績不會送出。
   規則（115 簡章「陸、成績核計」）：各科原始分數 × 該校系的科目權重，加總成「總分數」，四捨五入到小數第 2 位。
   每一年都用當年的權重算一次，和當年的「錄取總分數」（最後一名錄取者的總分數）比。 */
(function () {
  "use strict";
  var U = window.UNION;
  if (!U) return;
  var SUBJ = U.subj, YEARS = U.years, PAGE = 30, N = SUBJ.length;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fold = function (s) { return String(s).replace(/臺/g, "台").replace(/\s/g, "").toLowerCase(); };
  var r2 = function (x) { return Math.round(x * 100 + 1e-9) / 100; };
  var f2 = function (x) { return x.toFixed(2); };

  /* 特種身分（115 簡章表二，113–115 相同）：[外加名額欄（data 的 y.x 順序）, 加分百分比, 選項文字]。
     分發方式（簡章拾、十一）：先用一般生身分、不加分的總分數和一般生一起分；沒分到時，若該校系有這類外加名額、
     且加分後的總成績達到一般生的錄取總分數，再依總成績高低分發外加名額，額滿為止。 */
  var XN = ["原住民生", "退伍軍人", "僑生", "境外優秀科學技術人才子女", "蒙藏生", "政府派外工作人員子女"];
  var WHO = [[-1, 0, "一般生（沒有特種身分）"], [0, 10, "原住民生：加 10%（沒有文化及語言能力證明）"], [0, 35, "原住民生：加 35%（有文化及語言能力證明）"]]
    .concat([25, 20, 15, 10, 5, 3].map(function (p) { return [1, p, "退伍軍人：加 " + p + "%（依服役年資與退伍時間，見簡章表二）"]; }))
    .concat([[2, 25, "僑生：加 25%"], [4, 25, "蒙藏生：加 25%"]])
    .concat([25, 15, 10].map(function (p) { return [5, p, "政府派外工作人員子女：加 " + p + "%（依返國就讀時間）"]; }))
    .concat([25, 15, 10].map(function (p) { return [3, p, "境外優秀科學技術人才子女：加 " + p + "%（依來臺就讀時間）"]; }));
  var state = { cat: "", who: 0, scores: [null, null, null, null, null], bad: [], q: "", school: "", types: {}, regions: {}, tab: "all", sort: "gap", shown: PAGE, open: {} };
  var rows = U.rows.map(function (r, i) {
    return { id: i, school: U.schools[r.s], sidx: r.s, cat: r.c, kind: r.k, tidx: U.sm[r.s][0], ridx: U.sm[r.s][1], dept: r.d, y: r.y, key: fold(U.schools[r.s] + r.d), ev: null, st: "none", gap: null };
  });
  var present = { types: {}, regions: {} };
  rows.forEach(function (r) { present.types[r.tidx] = true; present.regions[r.ridx] = true; });

  /* ---------- 計算 ---------- */
  function total(w, sc) { var s = 0; for (var i = 0; i < N; i++) s += w[i] * sc[i]; return r2(s); }
  function evalYear(y, sc) {
    if (!y) return null;
    var miss = [];
    for (var i = 0; i < N; i++) if (y.w[i] > 0 && sc[i] == null) miss.push(SUBJ[i]);
    if (miss.length) return { s: "missing", miss: miss };
    var t = total(y.w, sc);
    if (y.m == null) return { s: "noadm", t: t };       // 當年 0 人錄取，沒有錄取總分數
    var g = r2(t - y.m);
    if (g >= 0) return { s: g > 0 ? "pass" : "tie", t: t, gap: g };
    var w = WHO[state.who];
    if (w[0] < 0) return { s: "fail", t: t, gap: g };
    var b = Math.round(Math.round(t * 100) * (100 + w[1]) / 100) / 100, n = y.x ? y.x[w[0]] : 0;   // 總成績＝總分數×(1+加分比率)，四捨五入到小數 2 位（用整數「分」算，避免小數誤差）
    return { s: n > 0 && b >= y.m ? "bonus" : "fail", t: t, gap: g, b: b, n: n };
  }
  function sameAs115(r, k) {
    var a = r.y[0], b = r.y[k];
    if (!b) return null;
    for (var i = 0; i < N; i++) if (a.w[i] !== b.w[i]) return false;
    return true;
  }
  function wText(w) { return w.map(function (v, i) { return SUBJ[i] + "×" + +v.toFixed(2); }).join("、"); }
  function anyScore() { return state.scores.some(function (v) { return v != null; }); }
  function ready() { return state.cat !== "" && anyScore(); }

  function recompute() {
    var has = ready();
    rows.forEach(function (r) {
      r.ev = null; r.st = "none"; r.gap = null; r.pass = 0; r.avail = 0;
      if (!has || r.cat !== state.cat) return;
      r.ev = r.y.map(function (y) { return evalYear(y, state.scores); });
      r.bonus = 0;
      r.ev.forEach(function (x) { if (x && (x.s === "pass" || x.s === "fail" || x.s === "tie" || x.s === "bonus")) { r.avail++; if (x.s === "pass") r.pass++; if (x.s === "bonus") r.bonus++; } });
      var e = r.ev[0], y0 = r.y[0];
      if (e.s === "missing" || e.s === "noadm") { r.st = e.s; return; }
      r.gap = e.gap;
      if (e.s === "pass") r.st = "pass";
      // 同分（要看同分參酌）、115 沒招滿、前兩年曾達到、或特種生加分後達到（外加名額有人數上限，報名人數沒公布）
      else if (e.s === "tie" || y0.a < y0.q || r.pass > 0 || r.bonus > 0) r.st = "near";
      else r.st = "fail";
    });
  }

  /* ---------- 篩選、排序 ---------- */
  function matchQ(r) {
    var toks = state.q.split(/\s+/).map(fold).filter(Boolean);
    for (var i = 0; i < toks.length; i++) if (!qHit(r.key, toks[i])) return false;
    return true;
  }
  function on(key) { return Object.keys(state[key]).length > 0; }
  function inType(r) { return !on("types") || !!state.types[r.tidx]; }
  function inReg(r) { return !on("regions") || !!state.regions[r.ridx]; }
  function base(r) { return (state.cat === "" || r.cat === state.cat) && (state.school === "" || r.sidx === +state.school) && matchQ(r); }
  function visible() { return rows.filter(function (r) { return base(r) && inType(r) && inReg(r) && (state.tab === "all" || r.st === state.tab); }); }
  function cmp(a, b) {
    if (state.sort === "gap") {
      var ga = a.gap == null ? -1e9 : a.gap, gb = b.gap == null ? -1e9 : b.gap;
      if (ga !== gb) return gb - ga;
    } else if (state.sort === "min") {
      var ma = a.y[0].m == null ? -1 : a.y[0].m, mb = b.y[0].m == null ? -1 : b.y[0].m;
      if (ma !== mb) return mb - ma;
    } else if (state.sort === "quota") {
      if (a.y[0].q !== b.y[0].q) return b.y[0].q - a.y[0].q;
    }
    return a.id - b.id;
  }

  /* ---------- 我的志願（登記分發）：收藏與順序只存在這台裝置的瀏覽器 ---------- */
  var CROSS = ["03", "04", "09", "12", "13", "15", "16"];   // 簡章拾、二：電機與電子群、家政群、商管外語群可跨群（類）選填
  var STORE = "ptw_union_plan_v1", OTHER = "ptw_tve_plan_v2", MAX = 199;   // 簡章：各群（類）登記志願總數最多 199 個
  var byCode = {}; rows.forEach(function (r) { byCode[r.y[0].c] = r; });
  function loadPlan() { try { var a = JSON.parse(localStorage.getItem(STORE) || "[]"); return Array.isArray(a) ? a.filter(function (c) { return typeof c === "string"; }) : []; } catch (x) { return []; } }
  var plan = loadPlan();
  function otherCount() { try { var a = JSON.parse(localStorage.getItem(OTHER) || "[]"); return Array.isArray(a) && a.length ? "（目前 " + a.length + " 個）" : ""; } catch (x) { return ""; } }
  function savePlan() { try { localStorage.setItem(STORE, JSON.stringify(plan)); } catch (x) {} }
  function inPlan(r) { return plan.indexOf(r.y[0].c) >= 0; }
  function togglePlan(code) { var i = plan.indexOf(code); if (i >= 0) plan.splice(i, 1); else plan.push(code); savePlan(); }
  function movePlan(code, d) { var i = plan.indexOf(code), j = i + d; if (i < 0 || j < 0 || j >= plan.length) return; plan[i] = plan[j]; plan[j] = code; savePlan(); }
  function renderMine() {
    var list = plan.map(function (c) { return byCode[c]; }).filter(Boolean), gone = plan.length - list.length;
    $("mine-n").textContent = list.length ? "（" + list.length + "）" : "";
    $("other-n").textContent = otherCount();
    var h = "";
    if (!list.length) h = '<p class="hint">在下面的校系卡片按「加入我的志願」，這裡會依你排的順序列出來，並用你輸入的分數標出每個志願的對照結果。登記分發每個群（類）最多可以選填 ' + MAX + " 個志願。</p>";
    else {
      var cats = {};
      h = '<div class="tw"><table class="dt mine"><thead><tr><th>順序</th><th>校系（群類別）</th><th>115 對照結果</th><th>115 錄取總分數</th><th></th></tr></thead><tbody>';
      list.forEach(function (r, i) {
        cats[r.cat] = 1;
        var c = r.y[0].c, p = r.cat === state.cat && ready() ? PILL[r.st] : null;
        h += "<tr><td data-l=\"順序\">" + (i + 1) + "</td><td><b>" + esc(r.school) + "</b><br>" + esc(r.dept) + "（" + esc(r.cat + " " + U.cats[r.cat]) + "）</td>" +
          '<td data-l="115 對照結果">' + (p ? '<span class="pill ' + p[0] + '">' + esc(p[1]) + "</span>" : "選這個群類別並輸入分數後顯示") + '</td><td data-l="115 錄取總分數">' + (r.y[0].m == null ? "0 人錄取" : f2(r.y[0].m)) + "</td>" +
          '<td class="mv"><button type="button" class="lk plain" data-mv="-1" data-c="' + esc(c) + '"' + (i ? "" : " disabled") + ' aria-label="往前移">↑</button>' +
          '<button type="button" class="lk plain" data-mv="1" data-c="' + esc(c) + '"' + (i < list.length - 1 ? "" : " disabled") + ' aria-label="往後移">↓</button>' +
          '<button type="button" class="lk plain" data-rm="' + esc(c) + '">移除</button></td></tr>';
      });
      h += "</tbody></table></div>";
      if (Object.keys(cats).length > 1) h += '<p class="hint">清單裡有不同群類別的校系。只有你考的群類別（或可跨考的群類別）才能選填，其他的會不採計成績。</p>';
      if (list.length > MAX) h += '<p class="err">已經收藏 ' + list.length + " 個，但每個群（類）最多只能選填 " + MAX + " 個志願。</p>";
    }
    if (gone) h += '<p class="hint">有 ' + gone + " 個收藏的校系在目前的資料裡找不到（可能停招或改代碼），已略過。</p>";
    h += '<p class="fine2">登記分發會<b>依志願順序</b>分發，每人最多錄取 1 個：排在前面、分數又達到的志願會先錄取，後面的就不看了。這份清單只是草稿，正式選填要到聯合登記分發委員會網站，志願代碼以 116 學年度簡章為準。收藏只存在這台裝置的瀏覽器，不會上傳。</p>';
    $("mine-body").innerHTML = h;
  }

  /* ---------- 呈現 ---------- */
  var PILL = { pass: ["good", "115 達到"], near: ["warn", "邊緣"], fail: ["bad", "115 未達"], missing: ["unknown", "分數未填齊"], noadm: ["unknown", "115 沒有人錄取"], none: ["unknown", "尚未輸入分數"] };
  function gapText(g) { return (g >= 0 ? "+" : "−") + f2(Math.abs(g)); }
  function yearCell(r, k) {
    var y = r.y[k], yr = YEARS[k];
    if (!y) return '<div class="yr na"><span class="yr-y">' + yr + '</span><span class="yr-m">—</span><span class="yr-s">無對應校系</span></div>';
    var e = r.ev && r.ev[k], same = k === 0 ? true : sameAs115(r, k), cls = "yr", lab = "最低錄取總分";
    if (y.m == null) { cls += " na"; lab = "0 人錄取"; }
    else if (e && e.s === "pass") { cls += " ok"; lab = "達到 " + gapText(e.gap); }
    else if (e && e.s === "fail") { cls += " no"; lab = "未達 " + gapText(e.gap); }
    else if (e && e.s === "tie") { cls += " mi"; lab = "同分，看同分參酌"; }
    else if (e && e.s === "bonus") { cls += " mi"; lab = "加分後達到（外加 " + e.n + " 名）"; }
    else if (e && e.s === "missing") { cls += " mi"; lab = "缺科目"; }
    if (!same) cls += " diff";
    return '<div class="' + cls + '"><span class="yr-y">' + yr + '</span><span class="yr-m">' + (y.m == null ? "—" : f2(y.m)) + '</span><span class="yr-s">' + lab + "</span>" +
      (y.m != null && y.a < y.q ? '<span class="yr-f">沒招滿（' + y.a + "/" + y.q + "）</span>" : "") + (same ? "" : '<span class="yr-d">權重與 115 不同</span>') + "</div>";
  }
  /* 趨勢圖下面的「各年結果」：原本三年格裡的判斷（同分看參酌、加分後達到、沒招滿），圖畫不出來，用一行文字列出（2026-11-30） */
  function yrNote(r) {
    var parts = [0, 1, 2].map(function (k) {
      var y = r.y[k];
      if (!y) return null;
      var e = r.ev && r.ev[k], lab = "";
      if (y.m == null) lab = "0 人錄取";
      else if (e && e.s === "pass") lab = "達到 " + gapText(e.gap);
      else if (e && e.s === "fail") lab = "未達 " + gapText(e.gap);
      else if (e && e.s === "tie") lab = "同分，看同分參酌";
      else if (e && e.s === "bonus") lab = "加分後達到（外加 " + e.n + " 名）";
      else if (e && e.s === "missing") lab = "缺科目";
      var f = y.m != null && y.a < y.q ? "沒招滿（" + y.a + "/" + y.q + "）" : "";
      if (!lab && !f) return null;
      return YEARS[k] + " 年：" + [lab, f].filter(Boolean).join("、");
    }).filter(Boolean);
    return parts.length ? '<p class="tr-yn"><b>各年結果：</b>' + esc(parts.join("　")) + "</p>" : "";
  }
  /* 卡片和個申同一種排法（2026-11-30）：三年格移到「看詳細資料」，卡片上用一行列出三年 */
  function yrLine(r) {
    return '<p class="tc-yl">最低錄取總分：' + [0, 1, 2].map(function (k) {
      var y = r.y[k];
      return YEARS[k] + " 年 <b>" + (!y ? "—" : y.m == null ? "0 人錄取" : f2(y.m)) + "</b>" + (y && k && !sameAs115(r, k) ? "（權重不同）" : "");
    }).join("・") + "</p>";
  }
  function favBtn(r) { var on = inPlan(r); return '<button type="button" class="fav-btn fav" data-act="fav" aria-pressed="' + on + '" aria-label="' + (on ? "已加入我的志願，按一下移除" : "加入我的志願") + '" title="' + (on ? "已加入我的志願" : "加入我的志願") + '">' + (on ? "★" : "☆") + "</button>"; }
  function card(r) {
    var y0 = r.y[0], p = PILL[r.st], ptxt = p[1], e = r.ev && r.ev[0];
    if (e && (e.s === "pass" || e.s === "fail")) ptxt += " " + gapText(e.gap);
    var three = (!r.ev || r.avail < 2) ? "" : '<span class="three" title="有錄取分數且科目都填齊的年份中，總分數高於錄取總分數的年數">' + r.pass + "/" + r.avail + " 年達到</span>";
    var mine = e && e.t != null ? "　・　你的總分數 <b>" + f2(e.t) + "</b>" + (e.b != null ? "（加分後 <b>" + f2(e.b) + "</b>）" : "") : "";
    var miss = r.st === "missing" ? '<p class="miss">尚未填：' + esc(e.miss.join("、")) + "</p>" : "";
    var open = !!state.open[r.id];
    var quota = '<span class="tc-q">115年名額 <br>' + y0.q + (y0.g ? '<span class="tc-gap" title="簡章預定 ' + (y0.q - y0.g) + ' 名，加上甄選入學等管道沒招滿流進來的 ' + y0.g + ' 名">（含缺額 ' + y0.g + "）</span>" : "") + "</span>";
    return '<article class="tc tc-r st-' + r.st + (open ? " open" : "") + '" data-id="' + r.id + '">' +
      '<div class="tc-top"><div class="tc-name"><span class="tc-school">' + esc(r.school) + '</span><h3>' + esc(r.dept) + "</h3>" +
      yrLine(r) + '<p class="tc-sub">' + (state.cat === "" ? esc(r.cat + " " + U.cats[r.cat]) + "　・　" : "") + (r.kind !== "四技" ? esc(r.kind) + "　・　" : "") + "權重：" + esc(wText(y0.w)) + mine + "</p>" + miss + "</div>" +
      '<div class="tc-side">' + favBtn(r) + quota + '<div class="tc-tags"><span class="pill ' + p[0] + '">' + esc(ptxt) + "</span>" + three + "</div></div></div>" +
      '<button type="button" class="tc-more" aria-expanded="' + open + '" data-act="more">' + (open ? "收合詳細資料" : "看詳細資料") + "</button>" +
      '<div class="tc-detail"' + (open ? "" : " hidden") + ">" + (open ? detailFull(r) : "") + "</div></article>";
  }
  function detailFull(r, anim) { return '<div class="tr-row">' + Trend.line([2, 1, 0].map(function (k) { var y = r.y[k]; return { y: YEARS[k], v: y && y.m != null ? y.m : null, ok: k === 0 || !!(y && sameAs115(r, k)) }; }), { title: "最低錄取總分", fmt: f2, anim: anim }) + Trend.bars([2, 1, 0].map(function (k) { return { y: YEARS[k], v: r.y[k] ? r.y[k].q : null }; }), anim) + "</div>" + yrNote(r) + Trend.fold(detail(r)); }   // 趨勢圖＋名額長條（trend.js，2026-11-30）；anim 只在剛展開時放
  function detail(r) {
    var t = '<div class="tw"><table class="dt"><thead><tr><th>學年度</th><th>科目權重</th><th>你的總分數</th><th>錄取總分數<br>（最後一名）</th><th>差距</th><th>同分參酌<br>分數</th><th>招生<br>名額</th><th>錄取<br>人數</th></tr></thead><tbody>';
    r.y.forEach(function (y, k) {
      if (!y) { t += '<tr class="na"><td>' + YEARS[k] + '</td><td colspan="7">這一年沒有名稱與群類別都相同的校系（可能是新設、改名、分組或停招）</td></tr>'; return; }
      var e = r.ev && r.ev[k], same = k === 0 || sameAs115(r, k);
      t += '<tr class="' + (e && (e.s === "pass" || e.s === "fail" || e.s === "missing") ? e.s : "") + '"><td>' + YEARS[k] + "</td><td>" + esc(wText(y.w)) + (same ? "" : ' <em class="chg">與 115 不同</em>') + "</td><td>" +
        (e && e.t != null ? f2(e.t) + (e.b != null ? "<br>加分後 " + f2(e.b) + (e.n ? "（外加 " + e.n + " 名）" : "（沒有這類外加名額）") : "") : e && e.s === "missing" ? "缺 " + esc(e.miss.join("、")) : "—") + "</td><td>" + (y.m == null ? "0 人錄取" : f2(y.m)) + "</td><td>" + (e && e.gap != null ? gapText(e.gap) : "—") + "</td><td>" +
        (y.t == null ? "—" : f2(y.t)) + "</td><td>" + y.q + (y.g ? '<br><span class="yr-f" title="簡章預定 ' + (y.q - y.g) + ' 名，加上甄選入學等管道沒招滿流進來的 ' + y.g + ' 名">含缺額 ' + y.g + "</span>" : "") + "</td><td>" + y.a + "</td></tr>";
    });
    t += "</tbody></table></div>";
    var y0 = r.y[0], x = "";
    if (y0.m != null && y0.a < y0.q) x += '<p class="chg-note"><b>115 年沒招滿：</b>錄取 ' + y0.a + " 人、名額 " + y0.q + " 人，代表選填這個校系、又沒被前面志願錄取的人都錄取了，表上的分數只是當年錄取者裡最低的，不是固定門檻。</p>";
    if (y0.m == null) x += '<p class="chg-note"><b>115 年沒有人錄取：</b>當年沒有考生分發到這個校系，所以沒有錄取總分數可以對照。</p>';
    var w = WHO[state.who], e0 = r.ev && r.ev[0];
    if (w[0] >= 0 && e0 && e0.b != null) x += '<p class="chg-note"><b>' + XN[w[0]] + "加分：</b>" + (e0.n
      ? "這個校系 115 年有 " + e0.n + " 名" + XN[w[0]] + "外加名額。你會先用一般生身分、不加分的總分數 " + f2(e0.t) + " 和一般生一起比；沒分到時，加分後的總成績 " + f2(e0.b) + (e0.s === "bonus" ? " 達到" : " 沒達到") + "一般生的錄取總分數 " + f2(y0.m) + "，" + (e0.s === "bonus" ? "可以再依總成績高低搶外加名額，額滿為止。每年有多少人用外加名額沒有公布，所以只能算邊緣。" : "不能用外加名額。")
      : "這個校系 115 年沒有" + XN[w[0]] + "外加名額，只能用一般生身分、不加分的總分數比。") + "</p>";
    var diff = [1, 2].filter(function (k) { return sameAs115(r, k) === false; });
    if (diff.length) x += '<p class="chg-note"><b>注意：</b>' + diff.map(function (k) { return YEARS[k]; }).join("、") + " 年的科目權重和 115 年不同，那一年的分數不能直接和 115 年比。</p>";
    x += '<p class="fine2">志願代碼（115 年）：' + esc(y0.c) + "。錄取總分數是當年最後一名錄取者的總分數；總分數相同時，依權重最大的科目開始比原始分數（同分參酌）。各年度試題難易不同，跨年比較只能當參考。</p>";
    x += '<div class="lks"><button type="button" class="lk plain" data-report="' + esc(JSON.stringify({ tool: "tve", school: r.school, dept: r.dept + "（登記分發 " + r.cat + " " + U.cats[r.cat] + "）", code: y0.c })) + '">回報資料有誤</button></div>';
    return t + x;
  }

  function renderChips(el, key, labels, cnt, all, allLabel) {
    var sel = state[key], any = on(key);
    var h = '<button type="button" class="gchip" data-k="' + key + '" data-v="all" aria-pressed="' + String(!any) + '">' + allLabel + " <i>" + all + "</i></button>";
    labels.forEach(function (name, i) {
      var n = cnt[i] || 0, isOn = !!sel[i];
      if (!isOn && !present[key][i]) return;
      h += '<button type="button" class="gchip' + (n === 0 && !isOn ? " zero" : "") + '" data-k="' + key + '" data-v="' + i + '" aria-pressed="' + String(isOn) + '">' + esc(name) + " <i>" + n + "</i></button>";
    });
    el.innerHTML = h;
  }
  function render() {
    recompute();
    if (!ready()) state.tab = "all";  // 沒有成績時每個校系都沒有狀態，停在別的分頁會變 0 筆
    var all = visible().sort(cmp);
    var cnt = { all: 0, pass: 0, near: 0, fail: 0, missing: 0 }, tcnt = {}, tall = 0, rcnt = {}, rall = 0;
    rows.forEach(function (r) {
      if (!base(r)) return;
      var it = inType(r), ir = inReg(r);
      if (ir) { tcnt[r.tidx] = (tcnt[r.tidx] || 0) + 1; tall++; }
      if (it) { rcnt[r.ridx] = (rcnt[r.ridx] || 0) + 1; rall++; }
      if (!it || !ir) return;
      cnt.all++; if (cnt[r.st] != null) cnt[r.st]++;
    });
    renderChips($("types"), "types", U.types, tcnt, tall, "全部類型");
    renderChips($("regions"), "regions", U.regions, rcnt, rall, "全部地區");
    document.querySelectorAll("[data-tab]").forEach(function (b) {
      var t = b.getAttribute("data-tab");
      b.setAttribute("aria-pressed", String(t === state.tab));
      b.querySelector("i").textContent = cnt[t] != null ? cnt[t] : "";
    });
    var has = ready();
    $("tabs").hidden = !has;
    $("list").innerHTML = all.slice(0, state.shown).map(card).join("");
    $("empty").hidden = all.length > 0;
    $("empty").textContent = has ? "這個分類下沒有符合的校系。" : "沒有符合條件的校系。";
    var more = $("more"); more.hidden = all.length <= state.shown;
    more.textContent = "顯示更多（還有 " + Math.max(0, all.length - state.shown) + " 筆）";
    $("sum").textContent = has
      ? "共 " + all.length + " 個校系；其中 115 年達到 " + cnt.pass + " 個、邊緣 " + cnt.near + " 個、未達 " + cnt.fail + " 個、分數未填齊 " + cnt.missing + " 個（依目前的群類別、學校、類型、地區與搜尋條件）。"
      : "共 " + all.length + " 個校系。" + (state.cat === "" ? "先選你的招生群類別，再輸入統測五科原始分數，就會顯示各校系的對照結果。" : "輸入統測五科原始分數後，會顯示各校系的對照結果。");
    $("err").textContent = state.bad.length ? "原始分數要填 0 到 100 的數字（最多小數 2 位）：" + state.bad.map(function (i) { return SUBJ[i]; }).join("、") + "（這幾科先當作沒填）。" : "";
    $("err").hidden = !state.bad.length;
    $("cross").hidden = CROSS.indexOf(state.cat) < 0;
    renderMine();
  }

  /* ---------- 事件 ---------- */
  function readScores() {
    state.bad = [];
    for (var i = 0; i < N; i++) {
      var raw = $("sc" + i).value.trim();
      if (raw === "") { state.scores[i] = null; continue; }
      var n = Number(raw);
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(raw) || n < 0 || n > 100) { state.scores[i] = null; state.bad.push(i); continue; }
      state.scores[i] = n;
    }
  }
  var timer = null;
  function reset() { state.shown = PAGE; }
  function onScore() { readScores(); reset(); clearTimeout(timer); timer = setTimeout(render, 120); }
  function fillSchools() {
    var counts = {}, n = 0;
    rows.forEach(function (r) { if (state.cat === "" || r.cat === state.cat) counts[r.sidx] = (counts[r.sidx] || 0) + 1; });
    var opts = U.schools.map(function (s, i) { if (!counts[i]) return ""; n++; return '<option value="' + i + '">' + esc(s) + "（" + counts[i] + "）</option>"; }).join("");
    $("school").innerHTML = '<option value="">全部學校（' + n + " 所）</option>" + opts;
    state.school = "";
  }
  function init() {
    var cc = {}; rows.forEach(function (r) { cc[r.cat] = (cc[r.cat] || 0) + 1; });
    $("cat").innerHTML = '<option value="">請選擇招生群類別</option>' + Object.keys(U.cats).filter(function (c) { return cc[c]; }).map(function (c) { return '<option value="' + c + '">' + c + " " + esc(U.cats[c]) + "（" + cc[c] + "）</option>"; }).join("");
    fillSchools();
    for (var i = 0; i < N; i++) $("sc" + i).addEventListener("input", onScore);
    $("clear").addEventListener("click", function () { for (var i = 0; i < N; i++) $("sc" + i).value = ""; onScore(); });
    $("cat").addEventListener("change", function (e) { state.cat = e.target.value; state.tab = "all"; fillSchools(); reset(); render(); });
    $("who").innerHTML = WHO.map(function (w, i) { return '<option value="' + i + '">' + esc(w[2]) + "</option>"; }).join("");
    $("who").addEventListener("change", function (e) { state.who = +e.target.value; reset(); render(); });
    $("mine-body").addEventListener("click", function (e) {
      var m = e.target.closest("[data-mv]"), x = e.target.closest("[data-rm]");
      if (m) movePlan(m.getAttribute("data-c"), +m.getAttribute("data-mv"));
      else if (x) togglePlan(x.getAttribute("data-rm"));
      else return;
      render();
    });
    window.addEventListener("storage", function (e) { if (e.key === STORE) plan = loadPlan(); if (e.key === STORE || e.key === OTHER) render(); });
    $("q").addEventListener("input", function (e) { state.q = e.target.value; reset(); render(); });
    $("school").addEventListener("change", function (e) { state.school = e.target.value; reset(); render(); });
    $("sort").addEventListener("change", function (e) { state.sort = e.target.value; reset(); render(); });
    document.querySelectorAll("[data-tab]").forEach(function (b) { b.addEventListener("click", function () { state.tab = b.getAttribute("data-tab"); reset(); render(); }); });
    ["types", "regions"].forEach(function (key) {
      $(key).addEventListener("click", function (e) {
        var b = e.target.closest("[data-v]"); if (!b) return;
        var v = b.getAttribute("data-v");
        if (v === "all") state[key] = {}; else if (state[key][v]) delete state[key][v]; else state[key][v] = true;
        reset(); render();
      });
    });
    $("more").addEventListener("click", function () { state.shown += PAGE; render(); });
    $("list").addEventListener("click", function (e) {
      var f = e.target.closest('[data-act="fav"]');
      if (f) {
        var rr = rows[+f.closest(".tc").getAttribute("data-id")]; togglePlan(rr.y[0].c);
        var on = inPlan(rr); f.setAttribute("aria-pressed", String(on)); f.setAttribute("aria-label", on ? "已加入我的志願，按一下移除" : "加入我的志願"); f.title = on ? "已加入我的志願" : "加入我的志願"; f.textContent = on ? "★" : "☆";
        renderMine(); return;
      }
      var b = e.target.closest('[data-act="more"]'); if (!b) return;
      var art = b.closest(".tc"), id = +art.getAttribute("data-id");
      state.open[id] = !state.open[id];
      var d = art.querySelector(".tc-detail");
      d.hidden = !state.open[id]; d.innerHTML = state.open[id] ? detailFull(rows[id], true) : ""; if (state.open[id]) Trend.play(d);
      art.classList.toggle("open", !!state.open[id]);
      b.setAttribute("aria-expanded", String(!!state.open[id]));
      b.textContent = state.open[id] ? "收合詳細資料" : "看詳細資料";
    });
    $("meta").textContent = "收錄：" + YEARS.join("、") + " 學年度四技二專日間部聯合登記分發（一般生，共 " + U.counts["115"] + "／" + U.counts["114"] + "／" + U.counts["113"] + " 個校系科組學程），以 115 年為主";
    readScores(); render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.__union = { evalYear: evalYear, rows: rows, state: state, WHO: WHO, plan: function () { return plan.slice(); } };
})();
