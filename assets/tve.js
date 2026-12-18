/* 統測升科大（四技二專甄選入學第一階段）：選招生群類別、輸入統測五科級分 → 比對 113–115 學年度各校系的「第一階段篩選標準」。
   所有計算都在瀏覽器裡完成，成績不會送出。
   判定規則（115 簡章「參、成績處理」）：倍率由大到小一輪一輪篩選，倍率相同的科目合成一輪、比級分和；
   每一輪你的級分和都要達到當年通過者的最低級分才算「達標」。最後一輪剛好等於最低級分、而且當年有做同級分超額篩選時，
   再比「同級分超額篩選科目」的級分和。採計的科目你沒填就是「缺科目」，不會當成 0 級分。 */
(function () {
  "use strict";
  var T = window.TVE;
  if (!T) return;
  var SUBJ = T.subj, YEARS = T.years, PAGE = 30, N = SUBJ.length;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fold = function (s) { return String(s).replace(/臺/g, "台").replace(/\s/g, "").toLowerCase(); };

  var state = { cat: "", scores: [null, null, null, null, null], bad: [], q: "", school: "", types: {}, regions: {}, tab: "all", sort: "gap", shown: PAGE, open: {} };
  var rows = T.rows.map(function (r, i) {
    return { id: i, school: T.schools[r.s], sidx: r.s, cat: r.c, kind: r.k, tidx: T.sm[r.s][0], ridx: T.sm[r.s][1], dept: r.d, y: r.y, n: r.n || null, u: r.u || null, key: fold(T.schools[r.s] + r.d), ev: null, st: "none", gap: null };
  });
  var present = { types: {}, regions: {} };
  rows.forEach(function (r) { present.types[r.tidx] = true; present.regions[r.ridx] = true; });

  /* ---------- 計算 ---------- */
  function names(mask, sep) {
    var out = [];
    for (var i = 0; i < N; i++) if (mask >> i & 1) out.push(SUBJ[i]);
    return out.join(sep == null ? "" : sep);
  }
  function sumOf(mask, sc) {
    var s = 0, miss = [];
    for (var i = 0; i < N; i++) if (mask >> i & 1) { if (sc[i] == null) miss.push(SUBJ[i]); else s += sc[i]; }
    return { s: s, miss: miss };
  }
  function evalYear(y, sc) {
    if (!y) return null;
    if (!y.st.length) return { s: "nodata" };            // 當年沒有篩選結果（沒有人通過或沒有人報名）
    var miss = [], steps = [], margin = Infinity, at = -1;
    y.st.forEach(function (st, i) {
      var o = sumOf(st[0], sc);
      o.miss.forEach(function (m) { if (miss.indexOf(m) < 0) miss.push(m); });
      steps.push({ m: st[0], min: st[1], sum: o.miss.length ? null : o.s });
    });
    if (miss.length) return { s: "missing", miss: miss, steps: steps };
    steps.forEach(function (x, i) { var g = x.sum - x.min; if (g < margin) margin = g; if (g < 0 && at < 0) at = i; });
    if (at >= 0) return { s: "fail", steps: steps, margin: margin, at: at };
    var last = steps[steps.length - 1];
    if (y.t != null && last.sum === last.min) {            // 卡在最後一輪的門檻：再比同級分超額篩選
      var t = sumOf(y.ts, sc);
      if (t.miss.length) return { s: "tie", steps: steps, margin: 0, tmiss: t.miss };
      return { s: t.s >= y.t ? "pass" : "fail", steps: steps, margin: 0, tie: t.s };
    }
    return { s: "pass", steps: steps, margin: margin };
  }
  function sameAs115(r, k) {
    var a = r.y[0], b = r.y[k];
    if (!b) return null;
    if (!a) return true;   // 116 才有的校系，沒有 115 可比
    for (var i = 0; i < N; i++) if (a.r[i] !== b.r[i]) return false;
    return true;
  }
  /* 篩選順序（由倍率推出來）：「國文 ×6 → 英文＋數學 ×4 → 專一＋專二 ×3」 */
  function orderText(y) {
    var vs = [], out = [];
    y.r.forEach(function (v) { if (v > 0 && vs.indexOf(v) < 0) vs.push(v); });
    vs.sort(function (a, b) { return b - a; }).forEach(function (v) {
      var m = 0; y.r.forEach(function (x, i) { if (x === v) m |= 1 << i; });
      out.push(names(m, "＋") + " ×" + +v.toFixed(2));
    });
    return out.join(" → ") || "不以統測成績篩選";
  }
  function anyScore() { return state.scores.some(function (v) { return v != null; }); }
  function ready() { return state.cat !== "" && anyScore(); }

  function recompute() {
    var has = ready();
    rows.forEach(function (r) {
      r.ev = null; r.st = "none"; r.gap = null; r.pass = 0; r.avail = 0;
      if (!has || r.cat !== state.cat) return;
      r.ev = r.y.map(function (y) { return evalYear(y, state.scores); });
      r.ev.forEach(function (x) { if (x && (x.s === "pass" || x.s === "fail")) { r.avail++; if (x.s === "pass") r.pass++; } });
      var e = r.ev[0];
      if (!e) { r.st = "fresh"; return; }
      if (e.s === "nodata" || e.s === "missing") { r.st = e.s; return; }
      r.gap = e.margin;
      if (e.s === "pass") r.st = "pass";
      else if (e.s === "tie" || !r.y[0].f || r.pass > 0) r.st = "near";   // 只差同級分超額篩選、115 年沒招滿、或前兩年曾達標
      else r.st = "fail";
    });
  }

  /* 116 簡章有的用 116，沒有（改名、分組、停招）才用 115 */
  function cur(r) { return r.n || r.y[0]; }
  /* 116 與 115 的篩選科目、倍率一樣嗎（任一年沒有就不比） */
  function same116(r) { return !r.n || !r.y[0] || r.n.r.join() === r.y[0].r.join(); }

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
  function visible() {
    return rows.filter(function (r) { return base(r) && inType(r) && inReg(r) && (state.tab === "all" || r.st === state.tab); });
  }
  function cmp(a, b) {
    if (state.sort === "gap") {
      var ga = a.gap == null ? -1e9 : a.gap, gb = b.gap == null ? -1e9 : b.gap;
      if (ga !== gb) return gb - ga;
    } else if (state.sort === "quota") {
      if (cur(a).q !== cur(b).q) return cur(b).q - cur(a).q;
    }
    return a.id - b.id;
  }


  /* ---------- 我的志願（統測甄選）：收藏只存在這台裝置的瀏覽器 ---------- */
  var STORE = "ptw_tve_plan_v2", OLD = "ptw_tve_plan_v1", MAX = 6;   // 簡章：申請校系科(組)、學程至多 6 個
  var byCode = {}, to116 = {}; rows.forEach(function (r) { if (r.n) byCode[r.n.c] = r; if (r.n && r.y[0]) to116[r.y[0].c] = r.n.c; });
  /* v1 存的是 115 代碼，116 的代碼會給別的系用，所以第一次要用「學校＋系名＋群類別」換成 116 代碼；換不到的記數量，提醒一次 */
  var lost = 0;
  function migrate() {
    try {
      if (localStorage.getItem(STORE) != null) return;
      var o = JSON.parse(localStorage.getItem(OLD) || "[]");
      if (!Array.isArray(o) || !o.length) return;
      var v = o.map(function (c) { return to116[c]; }).filter(Boolean);
      lost = o.length - v.length;
      localStorage.setItem(STORE, JSON.stringify(v));
    } catch (x) {}
  }
  function loadPlan() { try { migrate(); var a = JSON.parse(localStorage.getItem(STORE) || "[]"); return Array.isArray(a) ? a.filter(function (c) { return typeof c === "string"; }) : []; } catch (x) { return []; } }
  var plan = loadPlan();
  function savePlan() { try { localStorage.setItem(STORE, JSON.stringify(plan)); } catch (x) {} }
  function inPlan(r) { return !!r.n && plan.indexOf(r.n.c) >= 0; }
  function togglePlan(code) { var i = plan.indexOf(code); if (i >= 0) plan.splice(i, 1); else plan.push(code); savePlan(); }
  var WD = "日一二三四五六";
  function when(s) {   // "2026-06-09 21:00" → "6/9（二）21:00"
    var m = /^(\d{4})-(\d\d)-(\d\d)(?: (\d\d:\d\d))?/.exec(s || ""); if (!m) return "—";
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return +m[2] + "/" + +m[3] + "（" + WD[d.getDay()] + "）" + (m[4] && m[4] !== "00:00" ? m[4] : "");
  }
  function renderMine() {
    var list = plan.map(function (c) { return byCode[c]; }).filter(Boolean), gone = plan.length - list.length;
    $("mine-n").textContent = list.length ? "（" + list.length + "）" : "";
    try { var u = JSON.parse(localStorage.getItem("ptw_union_plan_v1") || "[]"); $("other-n").textContent = Array.isArray(u) && u.length ? "（目前 " + u.length + " 個）" : ""; } catch (x) {}
    var h = "";
    if (!list.length) h = '<p class="hint">在下面的校系卡片按「加入我的志願」，這裡會列出甄試日期、上傳截止與甄試費，並檢查甄試有沒有撞期。甄選入學最多可以報 ' + MAX + " 個校系科組學程。</p>";
    else {
      var dates = {}, fee = 0;
      list.forEach(function (r) { var d = r.n.dt; if (d) dates[d] = (dates[d] || 0) + 1; fee += r.n.fee || 0; });
      var clash = Object.keys(dates).filter(function (d) { return dates[d] > 1; });
      h = '<div class="tw"><table class="dt mine"><thead><tr><th>校系（群類別）</th><th>學習歷程<br>上傳截止</th><th>公告第二階段<br>甄試名單</th><th>甄試日期</th><th>甄試費</th><th></th></tr></thead><tbody>';
      list.forEach(function (r) {
        var y = r.n, c = y.dt && dates[y.dt] > 1;
        // data-l：手機寬度時表格改成一張張小卡，用它在每格前面加欄名
        h += '<tr class="' + (c ? "clash" : "") + '"><td><b>' + esc(r.school) + "</b><br>" + esc(r.dept) + "（" + esc(r.cat + " " + T.cats[r.cat]) + '）</td><td data-l="上傳截止">' + when(y.up) + '</td><td data-l="公告甄試名單">' + when(y.ls) + '</td><td data-l="甄試日期">' +
          (y.dt ? when(y.dt) + (c ? ' <em class="chg">撞期</em>' : "") : "不用到校") + '</td><td data-l="甄試費">' + (y.fee ? y.fee + " 元" : "—") + '</td><td><button type="button" class="lk plain" data-rm="' + esc(y.c) + '">移除</button></td></tr>';
      });
      h += "</tbody></table></div>";
      h += "<p>共 " + list.length + " 個，指定項目甄試費合計 <b>" + fee + " 元</b>（不含報名費）。" + (clash.length ? '<b class="bad-t">' + clash.map(function (d) { return when(d); }).join("、") + "有 2 個以上校系同一天甄試，</b>同一天通常只能去一個，請確認各校的甄試時段或改選。" : "甄試日期沒有重疊。") + "</p>";
      if (list.length > MAX) h += '<p class="err">已經收藏 ' + list.length + " 個，但甄選入學最多只能報 " + MAX + " 個校系科組學程（有些學校另外限制可報的數量），報名前要刪到 " + MAX + " 個以內。</p>";
    }
    if (gone) h += '<p class="hint">有 ' + gone + " 個收藏的校系在目前的資料裡找不到（可能停招或改代碼），已略過。</p>";
    if (lost) h += '<p class="hint">你之前收藏的校系已換成 116 學年度的代碼；有 ' + lost + " 個在 116 簡章沒有同名的校系（可能改名、分組或停招），沒有帶過來。</p>";
    h += '<p class="fine2">日期與甄試費是 <b>116 學年度</b>簡章的資料，報名前請再確認簡章與各校公告（可能修訂）。收藏只存在這台裝置的瀏覽器，不會上傳。</p>';
    $("mine-body").innerHTML = h;
  }

  /* ---------- 呈現 ---------- */
  var PILL = { pass: ["good", "115 達標"], near: ["warn", "邊緣"], fail: ["bad", "115 未達"], missing: ["unknown", "級分未填齊"], nodata: ["unknown", "115 無篩選結果"], fresh: ["unknown", "116 新列，無 115 資料"], none: ["unknown", "尚未輸入級分"] };
  function gapText(g) { return (g >= 0 ? "+" : "−") + Math.abs(g); }
  function minsText(y) { return y.st.map(function (s) { return names(s[0]) + " " + s[1]; }).join("・"); }
  function yearCell(r, k) {
    var y = r.y[k], yr = YEARS[k];
    if (!y) return '<div class="yr na"><span class="yr-y">' + yr + '</span><span class="yr-m">—</span><span class="yr-s">無對應校系</span></div>';
    if (!y.st.length) return '<div class="yr na"><span class="yr-y">' + yr + '</span><span class="yr-m">—</span><span class="yr-s">無篩選結果</span></div>';
    var e = r.ev && r.ev[k], same = k === 0 ? true : sameAs115(r, k), cls = "yr", lab = "最低通過級分";
    if (e && e.s === "pass") { cls += " ok"; lab = "達標 " + gapText(e.margin); }
    else if (e && e.s === "fail") { cls += " no"; lab = e.tie != null ? "同級分超額篩選未達" : "未達 " + gapText(e.margin); }
    else if (e && e.s === "tie") { cls += " mi"; lab = "剛好在門檻"; }
    else if (e && e.s === "missing") { cls += " mi"; lab = "缺科目"; }
    if (!same) cls += " diff";
    return '<div class="' + cls + '"><span class="yr-y">' + yr + '</span><span class="yr-m">' + esc(minsText(y)) + '</span><span class="yr-s">' + lab + "</span>" +
      (y.f ? "" : '<span class="yr-f">當年沒招滿</span>') + (same ? "" : '<span class="yr-d">篩選科目與 115 不同</span>') + "</div>";
  }
  /* 卡片和個申同一種排法（2026-11-30）：三年格移到「看詳細資料」，卡片上用一行列出三年 */
  function yrLine(r) {
    return '<p class="tc-yl">最低通過級分：' + [0, 1, 2].map(function (k) {
      var y = r.y[k];
      return YEARS[k] + " 年 <b>" + (!y || !y.st.length ? "—" : esc(minsText(y))) + "</b>" + (y && y.st.length && k && !sameAs115(r, k) ? "（科目不同）" : "");
    }).join("・") + "</p>";
  }
  function favBtn(r) { if (!r.n) return ""; var on = inPlan(r); return '<button type="button" class="fav-btn fav" data-act="fav" aria-pressed="' + on + '" aria-label="' + (on ? "已加入我的志願，按一下移除" : "加入我的志願") + '" title="' + (on ? "已加入我的志願" : "加入我的志願") + '">' + (on ? "★" : "☆") + "</button>"; }
  function card(r) {
    var y0 = cur(r), p = PILL[r.st], ptxt = p[1], e = r.ev && r.ev[0];
    // 卡在同級分超額篩選沒過時差距是 0，寫「+0」會像剛好過，所以不加數字
    if (r.st === "pass" || (e && e.s === "fail" && e.tie == null)) ptxt += " " + gapText(r.gap);
    var three = (!r.ev || r.avail < 2) ? "" : '<span class="three" title="有篩選結果且科目都填齊的年份中，達標的年數">' + r.pass + "/" + r.avail + " 年達標</span>";
    var miss = r.st === "missing" ? '<p class="miss">尚未填：' + esc(e.miss.join("、")) + "</p>" : "";
    if (!r.n) miss += '<p class="miss">116 簡章沒有同名的校系（可能改名、分組、換群類別或停招），下面是 115 年的資料</p>';
    else if (!same116(r)) miss += '<p class="miss">116 的篩選科目或倍率和 115 不同，115 的結果只能參考</p>';
    var open = !!state.open[r.id];
    var quota = '<span class="tc-q">' + (r.n ? 116 : 115) + '年名額 <br>' + y0.q + (r.u ? '<span class="tc-gap" title="甄選入學等管道沒招滿的名額，會流到聯合登記分發' + ["", "（分發和甄選的分組不同，算整個系）", "（這個群類登記分發沒招，算整個系各群類合計）"][r.u[1]] + '">（' + (r.u[1] ? "整個系 " : "") + "115 年缺額 " + r.u[0] + "，流到登記分發）</span>" : "") + "</span>";
    return '<article class="tc tc-r st-' + r.st + (open ? " open" : "") + '" data-id="' + r.id + '">' +
      '<div class="tc-top"><div class="tc-name"><span class="tc-school">' + esc(r.school) + '</span><h3>' + esc(r.dept) + "</h3>" +
      yrLine(r) + '<p class="tc-sub">' + (state.cat === "" ? esc(r.cat + " " + T.cats[r.cat]) + "　・　" : "") + (r.kind === 2 ? "二專　・　" : "") + (r.n ? "116 篩選順序：" : "115 篩選順序：") + esc(orderText(y0)) + (same116(r) ? "" : "（115：" + esc(orderText(r.y[0])) + "）") + (r.n && r.n.ap ? "　・　可用 APCS 超額篩選" : "") + "</p>" + miss + "</div>" +
      '<div class="tc-side">' + favBtn(r) + quota + '<div class="tc-tags"><span class="pill ' + p[0] + '">' + esc(ptxt) + "</span>" + three + "</div></div></div>" +
      '<button type="button" class="tc-more" aria-expanded="' + open + '" data-act="more">' + (open ? "收合詳細資料" : "看詳細資料") + "</button>" +
      '<div class="tc-detail"' + (open ? "" : " hidden") + ">" + (open ? detailFull(r) : "") + "</div></article>";
  }
  /* 每一輪一張折線圖：以最近一年的篩選順序為準，其他年份找「同樣科目組合」的那一輪；找不到就不畫那一點 */
  function roundCharts(r, anim) {
    var base = null;
    for (var k = 0; k < 3 && !base; k++) if (r.y[k] && r.y[k].st.length) base = r.y[k];
    if (!base) return "";
    return base.st.map(function (s0, i) {
      return Trend.line([2, 1, 0].map(function (k) {
        var y = r.y[k], hit = y ? y.st.filter(function (s) { return s[0] === s0[0]; })[0] : null;
        return { y: YEARS[k], v: hit ? hit[1] : null, ok: true };
      }), { title: "第 " + (i + 1) + " 輪最低通過級分・" + names(s0[0], "＋"), fmt: function (v) { return String(v); }, anim: anim });
    }).join("");
  }
  function yrNote(r) {
    var parts = [0, 1, 2].map(function (k) {
      var y = r.y[k];
      if (!y || !y.st.length) return null;
      var e = r.ev && r.ev[k], lab = "";
      if (e && e.s === "pass") lab = "達標 " + gapText(e.margin);
      else if (e && e.s === "fail") lab = e.tie != null ? "同級分超額篩選未達" : "未達 " + gapText(e.margin);
      else if (e && e.s === "tie") lab = "剛好在門檻";
      else if (e && e.s === "missing") lab = "缺科目";
      var f = y.f ? "" : "當年沒招滿", d = k && !sameAs115(r, k) ? "篩選科目與 115 不同" : "";
      if (!lab && !f && !d) return null;
      return YEARS[k] + " 年：" + [lab, f, d].filter(Boolean).join("、");
    }).filter(Boolean);
    return parts.length ? '<p class="tr-yn"><b>各年結果：</b>' + esc(parts.join("　")) + "</p>" : "";
  }
  function detailFull(r, anim) { return '<div class="tr-row">' + roundCharts(r, anim) + Trend.bars([2, 1, 0].map(function (k) { return { y: YEARS[k], v: r.y[k] ? r.y[k].q : null }; }).concat([{ y: 116, v: r.n ? r.n.q : null }]), anim, "招生名額（116 為簡章名額）") + "</div>" + yrNote(r) + Trend.fold(detail(r)); }   // 每輪一張折線圖＋名額長條（trend.js）；anim 只在剛展開時放
  function detail(r) {
    var t = '<div class="tw"><table class="dt"><thead><tr><th>學年度</th><th>篩選順序（倍率）</th><th>各輪最低通過級分</th><th>你的級分和</th><th>同級分<br>超額篩選</th><th>招生<br>名額</th><th>預計<br>甄試人數</th><th>有沒有<br>招滿</th></tr></thead><tbody>';
    if (r.n) t += "<tr><td>116</td><td>" + esc(orderText(r.n)) + (same116(r) ? "" : ' <em class="chg">與 115 不同</em>') + "</td><td>還沒篩選</td><td>—</td><td>" + (r.n.ts ? "比 " + names(r.n.ts, "＋") : "沒有訂") + "</td><td>" + r.n.q + "</td><td>" + r.n.e + "</td><td>—</td></tr>";
    r.y.forEach(function (y, k) {
      if (!y) { t += '<tr class="na"><td>' + YEARS[k] + '</td><td colspan="7">這一年沒有名稱與群類別都相同的校系（可能是新設、改名、分組或停招）</td></tr>'; return; }
      var e = r.ev && r.ev[k], same = k === 0 || sameAs115(r, k);
      var mine = !e || !e.steps ? "—" : e.steps.map(function (s) { return names(s.m) + " " + (s.sum == null ? "缺" : s.sum); }).join("・");
      var tie = y.t == null ? "沒有做" : names(y.ts, "＋") + " 級分和 " + y.t + (e && e.tie != null ? "（你 " + e.tie + "）" : "");
      t += '<tr class="' + (e && (e.s === "pass" || e.s === "fail" || e.s === "missing") ? e.s : "") + '"><td>' + YEARS[k] + "</td><td>" + esc(orderText(y)) + (same ? "" : ' <em class="chg">與 115 不同</em>') + "</td>" +
        "<td>" + (y.st.length ? esc(minsText(y)) : "無篩選結果") + "</td><td>" + esc(mine) + "</td><td>" + esc(tie) + "</td><td>" + y.q + "</td><td>" + y.e + "</td><td>" + (y.f ? "有" : "沒招滿") + "</td></tr>";
    });
    t += "</tbody></table></div>";
    var n = r.n || {}, y0 = r.y[0], x = "";
    if (n.i && n.i.length) x += "<p><b>116 年第二階段：</b>統測成績占 " + n.p + "%；" + esc(n.i.map(function (it) { return it[0] + " " + it[1] + "%"; }).join("、")) +
      (n.fee ? "。指定項目甄試費 " + n.fee + " 元" : "") + (n.dt ? "，甄試日期 " + esc(n.dt.replace(/-/g, "/")) : "") + "。</p>";
    if (y0 && !y0.f) x += '<p class="chg-note"><b>115 年沒招滿：</b>通過第一階段的人數沒有達到預計甄試人數，代表符合資格的報名者都通過了，表上的級分只是當年通過者裡最低的，不是固定門檻。</p>';
    var diff = [1, 2].filter(function (k) { return sameAs115(r, k) === false; });
    if (diff.length) x += '<p class="chg-note"><b>注意：</b>' + diff.map(function (k) { return YEARS[k]; }).join("、") + " 年的篩選科目或倍率和 115 年不同，那一年的級分不能直接和 115 年比。</p>";
    if (r.n && !same116(r)) x += '<p class="chg-note"><b>116 改了篩選方式：</b>116 是「' + esc(orderText(n)) + "」，115 是「" + esc(orderText(y0)) + "」。達標與否是照 115 的方式比的，116 不能直接套用。</p>";
    if (n.ap) x += "<p><b>116 年 APCS 超額篩選：</b>統測篩選沒過、但 APCS 程式實作與程式識讀合計達 " + n.ap[1] + " 級分以上的考生，可另外爭取 " + n.ap[0] + " 個第二階段名額（依 APCS 級分高低，採計 113 年 3 月到 116 年 3 月的檢測）。落點沒有計算這個部分。</p>";
    if (n.up) x += "<p><b>116 年時程：</b>學習歷程備審資料上傳截止 " + when(n.up) + "、公告第二階段甄試名單 " + when(n.ls) + "、甄試 " + (n.dt ? when(n.dt) : "（不用到校）") + "、公告正備取 " + when(n.rs) + "。</p>";
    x += '<p class="fine2">校系科組學程代碼（' + (r.n ? 116 : 115) + " 年）：" + esc(cur(r).c) + "。最低通過級分是當年通過第一階段者的最低級分，<b>不是最後錄取成績</b>；各科級分的級距每年不同。</p>";
    // 統測版 AI 模擬面試：帶校系（和面試頁清單同樣的寫法）與代碼，面試頁會帶入該系的指定項目甄試與備審規定
    var iv = "/placementtw-brand-demo/tve/interview/?target=" + encodeURIComponent((r.school + " " + r.dept + "（" + T.cats[r.cat] + "）").slice(0, 60)) + (r.n ? "&code=" + encodeURIComponent(n.c) : "");
    var rep = '<div class="lks"><a class="lk" href="' + esc(iv) + '">練習這個系的面試</a><button type="button" class="lk plain" data-report="' + esc(JSON.stringify({ tool: "tve", school: r.school, dept: r.dept + "（" + r.cat + " " + T.cats[r.cat] + "）", code: cur(r).c })) + '">回報資料有誤</button></div>';
    return t + x + rep;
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
    renderChips($("types"), "types", T.types, tcnt, tall, "全部類型");
    renderChips($("regions"), "regions", T.regions, rcnt, rall, "全部地區");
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
    more.textContent = "顯示更多（還有 " + (all.length - state.shown) + " 筆）";
    $("sum").textContent = has
      ? "共 " + all.length + " 個校系；其中 115 年達標 " + cnt.pass + " 個、邊緣 " + cnt.near + " 個、未達 " + cnt.fail + " 個、級分未填齊 " + cnt.missing + " 個（依目前的群類別、學校、類型、地區與搜尋條件）。"
      : "共 " + all.length + " 個校系。" + (state.cat === "" ? "先選你報名的招生群類別，再輸入至少一科級分，就會顯示各校系的達標情況。" : "輸入至少一科級分後，會顯示各校系的達標情況。");
    var msg = state.bad.length ? "級分要填 0 到 15 的整數：" + state.bad.map(function (i) { return SUBJ[i]; }).join("、") + "（這幾科先當作沒填）。" : "";
    if (state.scores.filter(function (v) { return v === 0; }).length >= 2) msg += "提醒：116 簡章規定，校系採計的統測科目有 2 科以上 0 級分（或只採計 1 科而那科 0 級分），就沒有那個校系的第一階段篩選資格。";
    $("err").textContent = msg; $("err").hidden = !msg;
  }

  /* ---------- 事件 ---------- */
  function readScores() {
    state.bad = [];
    for (var i = 0; i < N; i++) {
      var raw = $("sc" + i).value.trim();
      if (raw === "") { state.scores[i] = null; continue; }
      var n = Number(raw);
      if (!/^\d{1,2}$/.test(raw) || n < 0 || n > 15) { state.scores[i] = null; state.bad.push(i); continue; }
      state.scores[i] = n;
    }
  }
  var timer = null;
  function reset() { state.shown = PAGE; }
  function onScore() { readScores(); reset(); clearTimeout(timer); timer = setTimeout(render, 120); }
  function fillSchools() {
    var counts = {}, n = 0;
    rows.forEach(function (r) { if (state.cat === "" || r.cat === state.cat) counts[r.sidx] = (counts[r.sidx] || 0) + 1; });
    var opts = T.schools.map(function (s, i) { if (!counts[i]) return ""; n++; return '<option value="' + i + '">' + esc(s) + "（" + counts[i] + "）</option>"; }).join("");
    $("school").innerHTML = '<option value="">全部學校（' + n + " 所）</option>" + opts;
    state.school = "";
  }
  function init() {
    var cc = {}; rows.forEach(function (r) { cc[r.cat] = (cc[r.cat] || 0) + 1; });
    $("cat").innerHTML = '<option value="">請選擇招生群類別</option>' + Object.keys(T.cats).filter(function (c) { return cc[c]; }).map(function (c) { return '<option value="' + c + '">' + c + " " + esc(T.cats[c]) + "（" + cc[c] + (c === "08" ? "，116 取消" : "") + "）</option>"; }).join("");
    fillSchools();
    for (var i = 0; i < N; i++) $("sc" + i).addEventListener("input", onScore);
    $("clear").addEventListener("click", function () { for (var i = 0; i < N; i++) $("sc" + i).value = ""; onScore(); });
    $("cat").addEventListener("change", function (e) { state.cat = e.target.value; state.tab = "all"; fillSchools(); reset(); render(); });
    $("q").addEventListener("input", function (e) { state.q = e.target.value; reset(); render(); });
    $("school").addEventListener("change", function (e) { state.school = e.target.value; reset(); render(); });
    $("sort").addEventListener("change", function (e) { state.sort = e.target.value; reset(); render(); });
    document.querySelectorAll("[data-tab]").forEach(function (b) {
      b.addEventListener("click", function () { state.tab = b.getAttribute("data-tab"); reset(); render(); });
    });
    ["types", "regions"].forEach(function (key) {
      $(key).addEventListener("click", function (e) {
        var b = e.target.closest("[data-v]"); if (!b) return;
        var v = b.getAttribute("data-v");
        if (v === "all") state[key] = {}; else if (state[key][v]) delete state[key][v]; else state[key][v] = true;
        reset(); render();
      });
    });
    $("more").addEventListener("click", function () { state.shown += PAGE; render(); });
    $("mine-body").addEventListener("click", function (e) {
      var b = e.target.closest("[data-rm]"); if (!b) return;
      togglePlan(b.getAttribute("data-rm")); renderMine(); render();
    });
    window.addEventListener("storage", function (e) { if (e.key === STORE) { plan = loadPlan(); renderMine(); render(); } else if (e.key === "ptw_union_plan_v1") renderMine(); });
    $("list").addEventListener("click", function (e) {
      var f = e.target.closest('[data-act="fav"]');
      if (f) {
        var rr = rows[+f.closest(".tc").getAttribute("data-id")]; togglePlan(rr.n.c);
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
    $("meta").textContent = "收錄：" + YEARS.join("、") + " 學年度四技二專甄選入學一般組（共 " + T.counts["115"] + "／" + T.counts["114"] + "／" + T.counts["113"] + " 個校系科組學程）；116 學年度簡章 " + T.counts["116"] + " 個校系科組學程（還沒有篩選結果）";
    readScores(); render(); renderMine();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.__tve = { evalYear: evalYear, rows: rows, state: state, plan: function () { return plan.slice(); } };
})();
