/* 116 變更提醒：分科分發（/fenfa/change/）與個人申請（/tool/change/）共用。頁面有 window.APCH 就是個申模式。
   分科：資料沿用 /assets/fenfa-data.js，115 年採計（y[0].w）對照 116 校系分則（s6.w），分成六種變更；
     「去年分數通常差多少」用曾子安 115-1 大數據期末探究報告 RQ5：114→115 各變更種類「沿用去年」的平均絕對誤差（每倍率分）。
   個申：資料是 /assets/apchange-data.js（build/apchange_build.py），比第一階段篩選項目；
     誤差是同一方法在 113→114、114→115 個申第一輪篩選分數上的延伸分析（每科平均級分，大數據期末提案/個申延伸/apply_change.py）。
   都只是歷年差距的大小，不是錄取機率。 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fold = function (s) { return String(s).replace(/臺/g, "台").replace(/\s/g, "").toLowerCase(); };
  var r1 = function (x) { return Math.round(x * 10) / 10; };
  var PAGE = 30, ART = 14;   // FENFA.subj 的「術」
  var FENFA_M = {
    word: "採計", unit: "每倍率", span: 6, cap: "每倍率平均分（最低錄取分數 ÷ 倍率總和）", trendLabel: "113 到 115 年最低錄取分數",
    /* 報告 RQ5：114→115 各變更種類「沿用去年」的平均絕對誤差（每倍率分）；加減混合只有 13 筆，按換科看待 */
    TYPES: {
      "未變更": { mae: 1.88, lv: "ok", tip: "採計和 115 年完全一樣，去年的分數最有參考價值。" },
      "只改倍率": { mae: 1.90, lv: "ok", tip: "科目一樣、只改倍率。研究發現這類和沒變的差不多，去年分數仍可參考。" },
      "加科": { mae: 2.42, lv: "mid", tip: "多採計科目。去年分數參考價值稍低，差距約是沒變的 1.3 倍。" },
      "減科": { mae: 3.11, lv: "low", tip: "少採計科目。去年分數參考價值低，差距約是沒變的 1.7 倍。" },
      "換科": { mae: 3.21, lv: "low", tip: "換了採計科目。去年分數參考價值低，差距約是沒變的 1.7 倍。" },
      "加減混合": { mae: 3.21, lv: "low", tip: "同時加科又減科。資料太少，按換科看待：去年分數參考價值低。" }
    },
    ORDER: ["換科", "減科", "加減混合", "加科", "只改倍率", "未變更"]
  };
  var APPLY_M = {
    word: "篩選", unit: "每科", span: 2, cap: "第一輪篩選每科平均級分（篩選分數 ÷ 科目數）", trendLabel: "113 到 115 年第一輪篩選分數",
    /* 個申延伸分析：113→114、114→115 合併，第一輪篩選每科平均級分「沿用去年」的平均絕對誤差 */
    TYPES: {
      "未變更": { mae: 0.66, lv: "ok", tip: "篩選科目和組合跟 115 年一樣（倍率可能有調整），去年的篩選分數最有參考價值。" },
      "改組合": { mae: 0.92, lv: "low", tip: "科目一樣、但組合方式變了（例如分開篩改成加總篩）。去年分數參考價值低，差距約是沒變的 1.4 倍。" },
      "加科": { mae: 1.03, lv: "low", tip: "多了篩選科目。去年分數參考價值低，差距約是沒變的 1.5 倍。" },
      "減科": { mae: 0.91, lv: "low", tip: "少了篩選科目。去年分數參考價值低，差距約是沒變的 1.4 倍。" },
      "換科": { mae: 0.98, lv: "low", tip: "換了篩選科目。去年分數參考價值低，差距約是沒變的 1.5 倍。" }
    },
    ORDER: ["換科", "減科", "改組合", "加科", "未變更"]
  };
  var M = window.APCH ? APPLY_M : FENFA_M, TYPES = M.TYPES, ORDER = M.ORDER;
  var GROUPS, ROWS = { y6: [], back: [] }, rows, state = { m: location.hash === "#back" ? "back" : "y6", q: "", t: "changed", g: "", page: 1 };
  /* 兩種看法：y6＝116 和 115 比（提醒），back＝114 和 115 比（已經發生的實際變化） */
  var BACK = function () { return state.m === "back"; }, UNIT = window.APCH ? "級分" : "分";

  function wstr(w, F) { return w.map(function (x) { return F.subj[x[0]] + (x[1] === 1 ? "" : "×" + x[1]); }).join("、"); }
  function wsum(w) { return w.reduce(function (a, x) { return a + x[1]; }, 0); }
  function fkind(a, b) {
    var key = function (w) { return w.map(function (x) { return x[0] + ":" + x[1]; }).sort().join(); };
    if (key(a) === key(b)) return "未變更";
    var A = a.map(function (x) { return x[0]; }), B = b.map(function (x) { return x[0]; });
    var inA = function (x) { return A.indexOf(x) >= 0; }, inB = function (x) { return B.indexOf(x) >= 0; };
    if (A.length === B.length && A.every(inB)) return "只改倍率";
    if (A.every(inB)) return "加科";
    if (B.every(inA)) return "減科";
    return A.length === B.length ? "換科" : "加減混合";
  }
  /* 兩種資料都整理成同一種列：per／vals 依 113、114、115 排 */
  function diffTxt(x, a, b) {
    if (x.art || x.per[1] == null || x.per[2] == null) return "114 或 115 年沒有可比的分數。";
    var d = x.per[2] - x.per[1], u = TYPES["未變更"].mae;
    return "實際：115 比 114 " + M.unit + " <b>" + (d >= 0 ? "+" : "−") + Math.abs(d).toFixed(1) + " " + UNIT + "</b>（" + esc(a) + " → " + esc(b) + "）" +
      (Math.abs(d) > u ? "，超過沒改" + M.word + "時的常見差距 " + u.toFixed(1) + "。" : "，在沒改" + M.word + "時的常見差距 " + u.toFixed(1) + " 以內。");
  }
  function prepFenfa(F) {
    GROUPS = F.groups;
    F.rows.forEach(function (r) {
      var y4 = r.y[1], y5 = r.y[0];
      if (y4 && y5 && y4.w && y5.w) {
        var ys4 = [r.y[2], y4, y5], art4 = y4.w.concat(y5.w).some(function (x) { return x[0] === ART; });
        var b = { s: r.s, school: F.schools[r.s], dept: r.d, g: r.g, k: fkind(y4.w, y5.w), t5: wstr(y4.w, F), t6: wstr(y5.w, F), art: art4,
          per: ys4.map(function (y) { return y && y.m != null ? y.m / wsum(y.w) : null; }),
          vals: ys4.map(function (y) { return y && y.m != null ? String(y.m) : null; }), q: "", fold: fold(F.schools[r.s] + r.d) };
        b.swing = art4 ? "含術科，不比較。" : diffTxt(b, y4.m, y5.m);
        ROWS.back.push(b);
      }
      if (!r.s6) return;   // 116 沒有同名校系（停招、改名、拆併），不比
      var w5 = r.y[0].w, w6 = r.s6.w, k = fkind(w5, w6), T = TYPES[k], ys = [r.y[2], r.y[1], r.y[0]];
      var art = w6.some(function (x) { return x[0] === ART; }) || w5.some(function (x) { return x[0] === ART; }), ws = wsum(w6);
      ROWS.y6.push({ s: r.s, school: F.schools[r.s], dept: r.d, g: r.g, k: k, t5: wstr(w5, F), t6: wstr(w6, F), art: art,
        per: ys.map(function (y) { return y && y.m != null ? y.m / wsum(y.w) : null; }),
        vals: ys.map(function (y) { return y && y.m != null ? String(y.m) : null; }),
        swing: art ? "含術科，不估計差距。" : "用去年分數看 116 年，歷年平均會差約 <b>±" + Math.round(T.mae * ws) + " 分</b>（每倍率 ±" + T.mae.toFixed(1) + " × 116 倍率總和 " + r1(ws) + "）。",
        q: r.y[0].q != null && r.s6.q != null && r.y[0].q !== r.s6.q ? "核定名額 " + r.y[0].q + " → " + r.s6.q : "",
        fold: fold(F.schools[r.s] + r.d) });
    });
  }
  function prepApply(A) {
    GROUPS = A.groups;
    A.rows.forEach(function (r) {
      var T = TYPES[r.k], f = r.h[2], n = f ? Math.round(f[1] / f[2]) : 0;
      ROWS.y6.push({ s: r.s, school: A.schools[r.s], dept: r.d, g: r.g, k: r.k, t5: r.a, t6: r.b, art: !f,
        per: r.h.map(function (h) { return h ? h[2] : null; }),
        vals: r.h.map(function (h) { return h ? h[0] + " " + h[1] : null; }),
        swing: f ? "用去年分數看 116 年，第一輪篩選歷年平均會差約 <b>±" + Math.max(1, Math.round(T.mae * n)) + " 級分</b>（每科 ±" + T.mae.toFixed(1) + " × 115 第一輪 " + esc(f[0]) + " " + n + " 科）。" : "115 年沒有第一輪篩選分數，不估計差距。",
        q: "", fold: fold(A.schools[r.s] + r.d) });
    });
    A.back.forEach(function (r) {
      var b = { s: r.s, school: A.schools[r.s], dept: r.d, g: r.g, k: r.k, t5: r.a, t6: r.b, art: false,
        per: r.h.map(function (h) { return h ? h[2] : null; }), vals: r.h.map(function (h) { return h ? h[0] + " " + h[1] : null; }), q: "", fold: fold(A.schools[r.s] + r.d) };
      b.swing = diffTxt(b, r.h[1] ? r.h[1][0] + " " + r.h[1][1] : "", r.h[2] ? r.h[2][0] + " " + r.h[2][1] : "");
      ROWS.back.push(b);
    });
  }
  function counts() {
    var c = {}; ORDER.forEach(function (k) { c[k] = 0; });
    var e = {}; ORDER.forEach(function (k) { e[k] = []; });
    rows.forEach(function (x) { c[x.k]++; if (!x.art && x.per[1] != null && x.per[2] != null) e[x.k].push(Math.abs(x.per[2] - x.per[1])); });
    $("cg-h2").textContent = BACK() ? "114 年和 115 年比：各種變更有幾個，115 實際平均差多少（" + M.unit + "）" : (window.APCH ? "116 年和 115 年比，各種變更有幾個校系" : "116 年和 115 年比，各種變更有幾個系組");
    $("cg-counts").innerHTML = ORDER.filter(function (k) { return !BACK() || c[k]; }).map(function (k) {
      var avg = e[k].length ? e[k].reduce(function (a, v) { return a + v; }, 0) / e[k].length : null;
      return '<li class="cg-c lv-' + TYPES[k].lv + '"><b>' + c[k] + '</b><span>' + k + '</span>' + (BACK() && avg != null ? '<small>平均差 ' + avg.toFixed(2) + '</small>' : "") + '</li>';
    }).join("");
  }
  var gap = function (x) { return x.art || x.per[1] == null || x.per[2] == null ? -1 : Math.abs(x.per[2] - x.per[1]); };
  function filtered() {
    var qs = state.q.split(/\s+/).map(fold).filter(Boolean);
    return rows.filter(function (x) {
      if (state.t === "changed" && (x.k === "未變更")) return false;
      if (state.t && state.t !== "changed" && x.k !== state.t) return false;
      if (state.g !== "" && x.g !== +state.g) return false;
      if (qs.length && !qs.every(function (q) { return (window.qHit ? window.qHit(x.fold, q) : x.fold.indexOf(q) >= 0); })) return false;
      return true;
    }).sort(function (a, b) { return ORDER.indexOf(a.k) - ORDER.indexOf(b.k) || (BACK() ? gap(b) - gap(a) : 0) || a.s - b.s; });   // 114→115 先列實際變動最大的
  }
  /* 每倍率平均分折線圖：113–115 實際值，116 位置畫「去年 ± 常見差距」的範圍（不是預測，也不是錄取機率） */
  function chart(x) {
    var T = TYPES[x.k], P = x.per, bk = BACK(), N = bk ? 3 : 4, bi = N - 1, c0 = P[bi - 1], mae = bk ? TYPES["未變更"].mae : T.mae, W = 280, H = 120, L = 30, R = 14, TP = 14, BT = 30, IN = 22;   // IN：第一個點離 Y 軸數字的距離
    var have = P.filter(function (v) { return v != null; });
    if (!have.length) return "";
    var lo = Math.min.apply(null, have), hi = Math.max.apply(null, have);
    if (!x.art && c0 != null) { lo = Math.min(lo, c0 - mae); hi = Math.max(hi, c0 + mae); }
    var mid = (lo + hi) / 2, span = Math.max(hi - lo, M.span) * 1.15; lo = mid - span / 2; hi = mid + span / 2;   // 最小寬度（分科 6 分、個申 2 級），小變動不會被放大成大起伏
    var X = function (i) { return L + IN + i * (W - L - IN - R - 9) / (N - 1); }, Y = function (v) { return TP + (hi - v) / (hi - lo) * (H - TP - BT); };
    var pts = [], d = "";
    P.forEach(function (v, i) { if (v == null) return; d += (d ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); pts.push([i, v]); });
    var len = 0; for (var i = 1; i < pts.length; i++) len += Math.hypot(X(pts[i][0]) - X(pts[i - 1][0]), Y(pts[i][1]) - Y(pts[i - 1][1]));
    var g = [Math.ceil(lo), Math.floor(hi)], ax = "";
    if (g[0] <= g[1]) [g[0], g[1]].filter(function (v, i, a) { return a.indexOf(v) === i; }).forEach(function (v) {
      ax += '<line class="cg-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text class="cg-ax" x="' + (L - 5) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + v + '</text>';
    });
    var band = "";
    if (!x.art && c0 != null) {
      var y1 = Y(c0 + mae), y2 = Y(c0 - mae);
      band = '<rect class="cg-band ' + (bk ? "cg-band-b" : "lv-" + T.lv) + '" x="' + (X(bi) - 9) + '" y="' + y1.toFixed(1) + '" width="18" height="' + (y2 - y1).toFixed(1) + '" rx="4"/>' +
        '<line class="cg-link" x1="' + X(bi - 1) + '" y1="' + Y(c0).toFixed(1) + '" x2="' + (X(bi) - 9) + '" y2="' + Y(c0).toFixed(1) + '"/>';
    }
    var dots = pts.map(function (p, k) { return '<circle class="cg-dot" style="--i:' + k + '" cx="' + X(p[0]).toFixed(1) + '" cy="' + Y(p[1]).toFixed(1) + '" r="4"/>'; }).join("");
    var lab = [113, 114, 115, 116].slice(0, N).map(function (yr, i) { return '<text class="cg-ax' + (i === bi ? ' cg-ax6' : '') + '" x="' + X(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + yr + '</text>'; }).join("");
    var desc = M.cap.replace(/（.*/, "") + "：" + [113, 114, 115].map(function (yr, i) { return yr + " 年 " + (P[i] == null ? "沒有資料" : r1(P[i])); }).join("、") + (band ? (bk ? "；115 的色塊是 114 年 ± 沒改時的常見差距 " : "；116 年常見差距 ±") + mae.toFixed(1) : "");
    return '<figure class="cg-fig"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + desc + '">' + ax + band +
      (pts.length > 1 ? '<path class="cg-line" d="' + d + '" style="--len:' + Math.ceil(len) + '"/>' : "") + dots + lab + '</svg>' +
      '<figcaption>' + M.cap + (band ? (bk ? '；115 的色塊是「114 年 ± 沒改' + M.word + '時的常見差距」，點跑出色塊代表變動比平常大' : '；116 的色塊是「115 年 ± 常見差距」') : "") + '</figcaption></figure>';
  }
  /* 圖進到畫面才播動畫；不支援 IntersectionObserver 或減少動態效果時直接顯示 */
  var io = ("IntersectionObserver" in window) && !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) ?
    new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("go"); io.unobserve(e.target); } }); }, { threshold: 0.35 }) : null;
  function animate() {
    [].forEach.call(document.querySelectorAll(".cg-fig:not(.go):not(.wait)"), function (f) { if (io) { f.classList.add("wait"); io.observe(f); } else f.classList.add("go"); });
  }
  function card(x) {
    var T = TYPES[x.k];
    var trend = [113, 114, 115].map(function (yr, i) {
      return '<li><span class="cg-yr">' + yr + '</span>' + (x.vals[i] != null ? '<b>' + esc(x.vals[i]) + '</b><small>' + M.unit + ' ' + r1(x.per[i]) + '</small>' : '<b>—</b><small>沒有資料</small>') + '</li>';
    }).join("");
    return '<article class="cg-card lv-' + T.lv + '">' +
      '<header><span class="cg-school">' + esc(x.school) + '</span><h3>' + esc(x.dept) + '</h3><span class="cg-tag">' + x.k + '</span></header>' +
      '<dl class="cg-w"><div><dt>' + (BACK() ? 114 : 115) + ' ' + M.word + '</dt><dd>' + esc(x.t5) + '</dd></div><div><dt>' + (BACK() ? 115 : 116) + ' ' + M.word + '</dt><dd>' + esc(x.t6) + '</dd></div></dl>' +
      (BACK() ? "" : '<p class="cg-tip">' + T.tip + '</p>') + '<p class="cg-swing">' + x.swing + '</p>' + (x.q ? '<p class="cg-q">' + x.q + '</p>' : "") + chart(x) +
      '<ul class="cg-trend" aria-label="' + M.trendLabel + '">' + trend + '</ul></article>';
  }
  function render() {
    var list = filtered(), n = list.length, show = list.slice(0, state.page * PAGE);
    $("cg-sum").textContent = n ? "符合 " + n + " 個校系" + (n > show.length ? "，先顯示 " + show.length + " 個" : "") : "沒有符合的校系，換個關鍵字或篩選試試。";
    $("cg-list").innerHTML = show.map(card).join("");
    $("cg-more").hidden = n <= show.length;
    animate();
  }
  function init() {
    if (window.APCH) prepApply(window.APCH); else prepFenfa(window.FENFA);
    var h2 = document.querySelector(".cg-h2"); h2.id = "cg-h2";
    h2.insertAdjacentHTML("beforebegin", '<div class="cg-mode" role="group" aria-label="要比哪兩年"><button type="button" data-m="y6">116 變更提醒（116 和 115 比）</button><button type="button" data-m="back">114→115 實際變化（已經發生）</button></div>');
    var mode = function (m) {
      state.m = m; rows = ROWS[m]; state.t = "changed"; state.page = 1;
      [].forEach.call(document.querySelectorAll(".cg-mode button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.m === m)); });
      $("f-t").innerHTML = '<option value="changed">' + (m === "back" ? 115 : 116) + ' 有改' + M.word + '的（全部）</option><option value="">全部校系</option>' + ORDER.filter(function (k) { return rows.some(function (x) { return x.k === k; }); }).map(function (k) { return '<option value="' + k + '">只看「' + k + '」</option>'; }).join("");
      counts(); render();
    };
    [].forEach.call(document.querySelectorAll(".cg-mode button"), function (b) { b.addEventListener("click", function () { history.replaceState(null, "", b.dataset.m === "back" ? "#back" : location.pathname); mode(b.dataset.m); }); });
    $("f-g").innerHTML = '<option value="">全部學群</option>' + GROUPS.map(function (g, i) { return '<option value="' + i + '">' + esc(g) + '</option>'; }).join("");
    var go = function () { state.page = 1; render(); };
    $("f-q").addEventListener("input", function () { state.q = this.value; go(); });
    $("f-t").addEventListener("change", function () { state.t = this.value; go(); });
    $("f-g").addEventListener("change", function () { state.g = this.value; go(); });
    $("cg-more").addEventListener("click", function () { state.page++; render(); });
    mode(state.m);
  }
  if (window.FENFA || window.APCH) init(); else window.addEventListener("load", init);
})();
