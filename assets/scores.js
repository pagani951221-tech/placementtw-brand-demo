/* 歷年分數查詢（/scores/）：不用輸入成績，直接看各管道、各校系 113–115 學年度的門檻與變化。
   資料直接沿用四個工具的資料檔（切到哪個管道才載入哪一份），所以每年更新資料時這頁會跟著更新。
   每個管道都整理成同一種列：學校、系名、類別、地區、三年的「門檻」數值，以及哪幾年和 115 年的算法相同、可以直接比。
   門檻只是當年的結果，不是錄取機率；算法（篩選公式、採計科目或倍率）不同的年份不比較。 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fold = function (s) { return String(s).replace(/臺/g, "台").replace(/\s/g, "").toLowerCase(); };
  var V = (document.querySelector("[data-v]") || { getAttribute: function () { return ""; } }).getAttribute("data-v") || "";
  var YEARS = [113, 114, 115], PAGE = 30;
  var r2 = function (x) { return Math.round(x * 100) / 100; };
  var fmt = function (x) { return x == null ? "—" : String(r2(x)); };

  /* ---------- 各管道：資料檔與轉換 ---------- */
  var REGION_S = { "北": "北部", "中": "中部", "南": "南部", "東": "東部", "離島": "離島" };
  var KIND = { GENERAL: "一般", APCS: "APCS", MUSIC: "音樂", ART: "美術", PE: "體育" };
  var ABBR = { "數A": "數學A", "數B": "數學B", "國": "國文", "英": "英文", "社": "社會", "自": "自然" };
  var CORE = ["國文", "英文", "數學A", "數學B", "社會", "自然"];
  /* 個申篩選公式的科目數（只算學測六科；含術科、APCS、英聽等就回傳 null，不換算成每科平均） */
  function coreCount(label) {
    var inner = label.replace(/^\(|\)$/g, "");
    if (inner.indexOf("+") >= 0) { var ps = inner.split("+"); return ps.every(function (p) { return CORE.indexOf(p) >= 0; }) ? ps.length : null; }
    if (CORE.indexOf(inner) >= 0) return 1;
    var n = 0, i = 0;
    while (i < inner.length) {
      if (ABBR[inner.substr(i, 2)]) { n++; i += 2; } else if (ABBR[inner[i]]) { n++; i++; } else return null;
    }
    return n || null;
  }
  var fkey = function (label) { var l = label.replace(/[\s()（）]/g, ""); return l.split("+").sort().join("+"); };
  function parseSel(v) {
    if (v == null || v === "--" || v === "") return null;
    var m = /^(.*?)(\d+(?:\.\d+)?)$/.exec(String(v).trim());
    return m && m[1] ? { label: m[1], value: +m[2] } : null;
  }

  var PATHS = {
    apply: {
      name: "個人申請", src: ["/placementtw-brand-demo/assets/data.js", "/placementtw-brand-demo/assets/y116-apply.js"], ready: function () { return typeof PLACEMENT_DATA !== "undefined" && !!window.Y116A; },
      what: "第一階段篩選分數", dir: 1,
      note: "個人申請的「門檻」是第一階段篩選結果：以 115 年第一輪的篩選公式為準（例如「國英社 37」＝國文、英文、社會級分加總 37），113、114 年找同一條公式對齊；公式不同的年份不比較。排序用「每科平均級分」（篩選分數 ÷ 科目數），不同公式之間才能大致比較；含術科、APCS 的公式不換算。",
      build: function () {
        var D = PLACEMENT_DATA, out = [], groups = [];
        D.schools.forEach(function (s) {
          Object.keys(s.kinds).forEach(function (kind) {
            var k = s.kinds[kind], h = k.header, cols = [];
            h.forEach(function (c, i) { if (c && c.indexOf("篩選順序") === 0) cols.push(i); });
            k.majors.forEach(function (m) {
              var y115 = m.years["115"]; if (!y115) return;
              if (groups.indexOf(m.category) < 0) groups.push(m.category);
              var ent = {};
              YEARS.forEach(function (y) {
                var row = m.years[String(y)]; if (!row) return;
                ent[y] = cols.map(function (i) { return parseSel(row[i]); }).filter(Boolean);
              });
              var first = (ent[115] || [])[0], vals = [null, null, null], same = [false, false, true], text = {};
              YEARS.forEach(function (y, yi) {
                var es = ent[y]; if (!es) return;
                text[y] = es.length ? es.map(function (e) { return e.label + " " + e.value; }).join(" → ") : "沒有篩選資料";
                if (!first) return;
                var hit = es.filter(function (e) { return fkey(e.label) === fkey(first.label); });
                if (hit.length) {
                  hit.sort(function (a, b) { return Math.abs(a.value - first.value) - Math.abs(b.value - first.value); });
                  vals[yi] = hit[0].value; same[yi] = true;
                } else if (yi < 2) same[yi] = false;
              });
              if (!first) same = [true, true, true];          // 115 年沒有篩選資料：各年都只顯示「無篩選資料」，不是算法不同
              var n = first ? coreCount(first.label) : null, flag = [null, null, null];
              /* 資料保護（和工具的 isImpossibleComposite 同一個原則，再多一道）：
                 1. 學測科目加總超過上限（每科 15 級）＝不可能，不排序、不比較
                 2. 同一條公式、和 115 年差太多（學測公式每科平均差超過 2.5 級；術科等差超過 1.5 倍）：多半是那一年記的是倍率等不同單位，不比較 */
              vals.forEach(function (v, yi) { if (v != null && n && v > 15 * n) { flag[yi] = "超過科目上限"; same[yi] = yi === 2; } });
              [0, 1].forEach(function (yi) {
                var a = vals[yi], b = vals[2];
                var odd = n ? Math.abs(a - b) / n > 2.5 : Math.max(a, b) / Math.min(a, b) > 1.5;   // 學測公式看每科平均差幾級；術科等看倍數
                if (same[yi] && !flag[yi] && !flag[2] && a && b && odd) { flag[yi] = "數值不一致"; same[yi] = false; }
              });
              out.push({
                school: s.name, dept: m.name + (m.instrument ? "・" + m.instrument : ""), code: m.code || "", grp: m.category, sub: KIND[kind] || kind,
                type: s.type, region: REGION_S[s.region] || s.region, has: YEARS.map(function (y) { return !!ent[y]; }),
                vals: vals, same: same, flag: flag, label: first ? first.label : "", per: first && n && !flag[2] ? first.value / n : null,
                div: n || null,
                unit: first ? (n ? "級分加總（" + n + " 科）" : "") : "", text: text,
                gap: gapApply(m.code),
              });
            });
          });
        });
        return { rows: out, groups: groups.sort() };
      },
    },
    tech: {
      name: "科大四技", src: "/placementtw-brand-demo/assets/tech-data.js", ready: function () { return !!window.TECH; },
      what: "第一階段最低篩選標準", dir: 1,
      note: "科大四技的「門檻」是第一階段最低篩選標準：把學測依各系權重算成加權平均，換成百分制。採計科目或權重和 115 年不同的年份不比較。",
      build: function () {
        var T = window.TECH, res = yxRows(T, function (y) { return y.m; }, function (y, T) { return wText(y.w, T.subj); }, function (a, b) { return a.w.join() === b.w.join(); });
        res.rows.forEach(function (r, i) { var u = T.rows[i].u; if (u) r.gap = (u[1] ? "整個系" : "") + "缺額 " + u[0] + "，流到統測登記分發"; });
        return res;
      },
    },
    fenfa: {
      name: "分科分發", src: "/placementtw-brand-demo/assets/fenfa-data.js", ready: function () { return !!window.FENFA; },
      what: "最低錄取分數", dir: 1,
      note: "分科分發的「門檻」是最低錄取分數（當年普通生最後一名的加權總分，學測與分科都用 60 級分制）。不同系組採計的科目和倍率不同，排序用「每單位倍率的平均」（最低錄取分數 ÷ 倍率總和，約等於平均每科 60 級分）。採計科目或倍率和 115 年不同的年份不比較；採計術科的系組不換算。",
      build: function () {
        var T = window.FENFA;
        var res = yxRows(T, function (y) { return y.m; }, function (y) { return y.w.map(function (w) { return T.subj[w[0]] + "×" + w[1]; }).join("、"); },
          function (a, b) { return JSON.stringify(a.w) === JSON.stringify(b.w); });
        res.rows.forEach(function (r, i) {
          var y = T.rows[i].y[0], ws = 0, shu = false;
          y.w.forEach(function (w) { ws += w[1]; if (T.subj[w[0]] === "術") shu = true; });
          r.per = (!shu && y.m != null && ws) ? y.m / ws : null;
          r.div = (!shu && ws) ? ws : null;
          r.unit = shu ? "含術科，不換算" : "加權總分";
          if (y.g) r.gap = "含缺額 " + y.g + "，回流後 " + (y.q + y.g);
        });
        return res;
      },
    },
    star: {
      name: "繁星推薦", src: "/placementtw-brand-demo/assets/star-data.js", ready: function () { return !!window.STAR; },
      what: "最後錄取校排", dir: -1,
      note: "繁星推薦的「門檻」是最後被錄取的人的在校學業成績全校排名百分比（第一、二輪都有人時取較寬鬆的）。數字越小越難；百分比變小代表「變嚴」。",
      build: function () {
        var cut = function (y) { var a = []; if (y.a1 && y.a1[0] > 0 && y.a1[1] != null) a.push(y.a1[1]); if (y.a2 && y.a2[0] > 0 && y.a2[1] != null) a.push(y.a2[1]); return a.length ? Math.max.apply(null, a) : null; };
        var res = yxRows(window.STAR, cut, function (y) {
          var a = []; if (y.a1 && y.a1[0] > 0) a.push("第一輪 " + y.a1[0] + " 人" + (y.a1[1] != null ? " " + y.a1[1] + "%" : "")); if (y.a2 && y.a2[0] > 0) a.push("第二輪 " + y.a2[0] + " 人" + (y.a2[1] != null ? " " + y.a2[1] + "%" : ""));
          return a.join("、") || "無人錄取";
        }, function () { return true; });
        res.rows.forEach(function (r, i) {
          var y = window.STAR.rows[i].y[0];
          r.per = r.vals[2]; r.unit = "全校排名百分比";
          if (y && y.q != null && y.a != null && y.a < y.q) r.gap = "缺額 " + (y.q - y.a) + "，流到個人申請";
        });
        return res;
      },
    },
    union: {
      name: "統測登記分發", src: "/placementtw-brand-demo/assets/union-data.js", ready: function () { return !!window.UNION; },
      what: "最低錄取總分數", dir: 1,
      note: "統測登記分發（四技二專日間部聯合登記分發，一般生）的「門檻」是最低錄取總分數：當年最後一名錄取者的統測五科原始分數 × 校系權重的總和。各校系權重不同，排序用「每單位權重的平均」（錄取總分數 ÷ 權重總和，約等於平均每科原始分數）。權重和 115 年不同的年份不比較；0 人錄取的年份沒有分數。",
      build: function () {
        var T = window.UNION, groups = [];
        var rows = T.rows.map(function (r) {
          var ys = [r.y[2], r.y[1], r.y[0]], y0 = r.y[0], ws = y0.w.reduce(function (a, b) { return a + b; }, 0), text = {}, grp = r.c + " " + T.cats[r.c];
          if (groups.indexOf(grp) < 0) groups.push(grp);
          ys.forEach(function (y, yi) { if (y) text[YEARS[yi]] = wText(y.w, T.subj) + "；" + (y.m == null ? "0 人錄取" : "錄取 " + y.a + "／名額 " + y.q + " 人"); });
          return {
            school: T.schools[r.s], dept: r.d + (r.k !== "四技" ? "（" + r.k + "）" : ""), code: y0.c, grp: grp, sub: "", type: T.types[T.sm[r.s][0]], region: T.regions[T.sm[r.s][1]],
            has: ys.map(function (y) { return !!y; }), vals: ys.map(function (y) { return y ? y.m : null; }),
            same: ys.map(function (y, yi) { return !!y && (yi === 2 || y.w.join() === y0.w.join()); }),
            label: "", per: y0.m != null ? y0.m / ws : null, div: ws, unit: "加權總分", text: text,
            gap: y0.g ? "含缺額 " + y0.g : "",
          };
        });
        return { rows: rows, groups: groups.sort() };
      },
    },
  };
  /* 缺額（2026-11-27，和各工具卡片同一種寫法）：沒招滿流到下一個管道，或從別的管道流進來的名額 */
  function gapApply(code) {
    var f = window.Y116A && Y116A.fb && Y116A.fb[code];
    return f ? (f[1] ? "整個學系" : "") + "缺額 " + f[0] + "，流到分發" : "";
  }
  function wText(w, subj) { return w.map(function (x, i) { return x ? subj[i] + "×" + x : ""; }).filter(Boolean).join("、"); }
  /* 四技、分發、繁星：工具資料的列 y 依序是 115、114、113 */
  function yxRows(T, val, txt, sameAs) {
    var rows = T.rows.map(function (r) {
      var ys = [r.y[2], r.y[1], r.y[0]], vals = [], same = [], text = {};
      ys.forEach(function (y, yi) {
        vals.push(y ? val(y) : null);
        same.push(!!y && (yi === 2 || sameAs(y, r.y[0])));
        if (y) text[YEARS[yi]] = txt(y, T);
      });
      return {
        school: T.schools[r.s], dept: r.d, code: (r.y[0] && r.y[0].c) || "", grp: T.groups[r.g], sub: "", type: T.types[T.sm[r.s][0]], region: T.regions[T.sm[r.s][1]],
        has: ys.map(function (y) { return !!y; }), vals: vals, same: same, label: "", per: vals[2], div: 1, unit: "", text: text,
      };
    });
    return { rows: rows, groups: T.groups.slice() };
  }

  /* ---------- 狀態 ---------- */
  var state = { path: "apply", q: "", school: "", grp: "", region: "", type: "", sort: "hard", shown: PAGE, open: {} };
  var cache = {};
  function load(p, done) {
    var P = PATHS[p];
    if (cache[p]) return done(cache[p]);
    if (P.ready()) { cache[p] = P.build(); return done(cache[p]); }
    $("list").innerHTML = '<p class="sc-empty">正在載入' + esc(P.name) + "的資料…<span class=\"nb-bar\" aria-hidden=\"true\"></span></p>";
    var srcs = [].concat(P.src), left = srcs.length;   // 個人申請要兩個檔（落點資料＋缺額）
    srcs.forEach(function (src) {
      var s = document.createElement("script");
      s.src = src + V;
      s.onload = function () { if (--left === 0) { cache[p] = P.build(); done(cache[p]); } };
      s.onerror = function () { $("list").innerHTML = '<p class="sc-empty">資料載入失敗，請重新整理再試一次。</p>'; };
      document.body.appendChild(s);
    });
  }
  /* 和 114 年比的變化（算法相同才算）；正數代表門檻「變高／變嚴」 */
  function delta(r, dir) {
    if (!r.same[1] || r.vals[1] == null || r.vals[2] == null) return null;
    if (r.flag && (r.flag[1] || r.flag[2])) return null;
    return r2((r.vals[2] - r.vals[1]) * dir);
  }

  /* ---------- 呈現 ---------- */
  function cell(r, yi) {
    var y = YEARS[yi];
    if (!r.has[yi]) return '<td class="sc-y na" data-y="' + y + '">—<small>無對應校系</small></td>';
    var fl = r.flag && r.flag[yi];
    if (fl) return '<td class="sc-y diff" data-y="' + y + '">' + fmt(r.vals[yi]) + "<small>" + fl + "</small></td>";
    if (!r.same[yi]) return '<td class="sc-y diff" data-y="' + y + '">—<small>算法不同</small></td>';
    if (r.vals[yi] == null) return '<td class="sc-y na" data-y="' + y + '">—<small>' + (r.text[y] === "沒有篩選資料" ? "無篩選資料" : "無資料") + "</small></td>";
    return '<td class="sc-y" data-y="' + y + '">' + fmt(r.vals[yi]) + (PATHS[state.path].dir < 0 ? "%" : "") + "</td>";
  }
  function chip(d, dir) {
    if (d == null) return '<span class="sc-chg none">—</span>';
    if (d === 0) return '<span class="sc-chg flat">持平</span>';
    var up = d > 0, word = dir < 0 ? (up ? "變嚴" : "變寬") : (up ? "變高" : "變低");
    return '<span class="sc-chg ' + (up ? "up" : "down") + '"><b aria-hidden="true">' + (up ? "▲" : "▼") + "</b>" + fmt(Math.abs(d)) + (dir < 0 ? "%" : "") + " " + word + "</span>";
  }
  function rowHtml(r, id) {
    var P = PATHS[state.path], d = delta(r, P.dir), open = !!state.open[id];
    var sub = [r.grp, r.sub, r.region + "・" + r.type].filter(Boolean).join("　");
    return '<tr class="sc-row' + (open ? " open" : "") + '" data-id="' + id + '" tabindex="0" aria-expanded="' + open + '">' +
      '<th scope="row" class="sc-name"><span class="sc-school">' + esc(r.school) + "</span><span class=\"sc-dept\">" + esc(r.dept) + '</span><span class="sc-meta">' + esc(sub) + (r.label ? "　公式：" + esc(r.label) : "") + (r.gap ? "　（" + esc(r.gap) + "）" : "") + "</span></th>" +
      cell(r, 0) + cell(r, 1) + cell(r, 2) + '<td class="sc-d">' + chip(d, P.dir) + "</td></tr>" +
      (open ? '<tr class="sc-detail"><td colspan="5">' + detail(r, state.anim === id) + "</td></tr>" : "");
  }
  /* 三年小折線圖：只畫和 115 年算法相同的年份；不同的年份斷開不連線。單一系列，不需要圖例。
     anim（2026-11-29）：剛點開的那一列，線一段一段畫出來、115 年的數字從 114 年滾到 115 年；其他時候（打字篩選重畫）不動。 */
  function chart(r, anim) {
    var P = PATHS[state.path], pts = [];
    r.vals.forEach(function (v, i) { if (v != null && r.same[i] && !(r.flag && r.flag[i])) pts.push([i, v]); });
    if (pts.length < 2) return '<p class="sc-nochart">可以比較的年份不到兩年，沒有畫趨勢圖。</p>';
    var W = 300, H = 120, L = 44, R = 46, T = 14, B = 26;
    var vs = pts.map(function (p) { return p[1]; }), lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs);
    var pad = (hi - lo) * 0.25 || Math.max(Math.abs(hi) * 0.05, 1); lo -= pad; hi += pad;
    var x = function (i) { return L + i * (W - L - R) / 2; };
    var y = function (v) { var t = (v - lo) / (hi - lo); return P.dir < 0 ? T + t * (H - T - B) : H - B - t * (H - T - B); };
    var unit = P.dir < 0 ? "%" : "";
    var g = "";
    // 三年一樣時只畫一條格線
    (hi - pad > lo + pad + 1e-9 ? [lo + pad, hi - pad] : [lo + pad]).forEach(function (v) { g += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>' + '<text class="ax" x="' + (L - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + fmt(v) + unit + "</text>"; });
    YEARS.forEach(function (yy, i) { g += '<text class="ax" x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + yy + "</text>"; });
    var segs = "", area = "", prev = null, k = 0, base = H - B;
    var delay = function (ms) { return anim ? ' style="animation-delay:' + ms + 'ms"' : ""; };
    pts.forEach(function (p) {
      if (prev && p[0] - prev[0] === 1) {
        var x1 = x(prev[0]), y1 = y(prev[1]), x2 = x(p[0]), y2 = y(p[1]), len = Math.hypot(x2 - x1, y2 - y1).toFixed(1);
        area += '<polygon class="ar" points="' + [x1, y1.toFixed(1), x2, y2.toFixed(1), x2, base, x1, base].join(" ") + '"' + delay(450) + "/>";
        segs += '<line class="ln" x1="' + x1 + '" y1="' + y1.toFixed(1) + '" x2="' + x2 + '" y2="' + y2.toFixed(1) + '"' + (anim ? ' style="--len:' + len + ";animation-delay:" + (k * 450) + 'ms"' : "") + "/>";
        k++;
      }
      prev = p;
    });
    var dots = pts.map(function (p) { return '<circle class="pt" cx="' + x(p[0]) + '" cy="' + y(p[1]).toFixed(1) + '" r="4.5"' + delay(p[0] * 450) + "><title>" + YEARS[p[0]] + " 年：" + fmt(p[1]) + unit + "</title></circle>"; }).join("");
    var last = pts[pts.length - 1], before = pts.length > 1 && pts[pts.length - 2][0] === 1 ? pts[pts.length - 2][1] : last[1];
    var lt = fmt(last[1]) + unit, lx = x(2) + 9, ly = y(last[1]) + 4;
    // 螢光筆底線（全站「讀書筆記」風格）：寬度照字數估，12px 粗體數字一個字約 6.6px
    var lab = last[0] === 2 ? '<rect class="hl" x="' + (lx - 2) + '" y="' + (ly - 5).toFixed(1) + '" width="' + (lt.length * 6.6 + 3).toFixed(1) + '" height="7" rx="1.5"' + delay(900) + "/>" +
      '<text class="lab" x="' + lx + '" y="' + ly.toFixed(1) + '" data-from="' + before + '" data-to="' + last[1] + '" data-unit="' + unit + '"' + delay(900) + ">" + lt + "</text>" : "";
    return '<svg class="sc-chart' + (anim ? " anim" : "") + '" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(r.school + r.dept + " 近三年" + P.what + "：" + pts.map(function (p) { return YEARS[p[0]] + " 年 " + fmt(p[1]) + unit; }).join("、")) + '">' + g + area + segs + dots + lab + "</svg>" +
      (P.dir < 0 ? '<p class="sc-axnote">繁星的圖上下顛倒：越往上代表校排百分比越小、越難。</p>' : "");
  }
  function detail(r, anim) {
    var P = PATHS[state.path];
    var lines = YEARS.slice().reverse().map(function (y) {
      var yi = YEARS.indexOf(y);
      return "<li><b>" + y + " 年</b>：" + (r.has[yi] ? esc(r.text[y] || "—") + (r.flag && r.flag[yi] ? ' <em class="sc-diff">（' + (r.flag[yi] === "超過科目上限" ? "數字超過這些科目的級分上限，可能是轉錄或公告的寫法不同，不排序、不比較" : "和 115 年同一條公式卻差很多，可能記的是倍率等不同單位，不比較") + "）</em>" : r.same[yi] ? "" : ' <em class="sc-diff">（算法和 115 年不同，不比較）</em>') : "沒有名稱相同的校系（可能新設、改名、分組或停招）") + "</li>";
    }).join("");
    var per = (state.path === "apply" || state.path === "fenfa" || state.path === "union") && r.per != null ? '<p class="sc-per">排序用的換算值：' + fmt(r.per) + (state.path === "apply" ? "（每科平均級分）" : state.path === "union" ? "（每單位權重的平均，約等於平均每科原始分數）" : "（每單位倍率的平均，約等於平均每科 60 級分）") + "</p>" : "";
    var link = { apply: "/placementtw-brand-demo/tool/", tech: "/placementtw-brand-demo/tech/", fenfa: "/placementtw-brand-demo/fenfa/", star: "/placementtw-brand-demo/star/", union: "/placementtw-brand-demo/tve/union/" }[state.path];
    return '<div class="sc-dwrap"><div>' + chart(r, anim) + '</div><div><p class="sc-dt">各年' + esc(P.what) + (state.path === "apply" ? "（篩選順序）" : state.path === "star" ? "" : state.path === "union" ? "與科目權重" : "與採計") + "</p><ul class=\"sc-lines\">" + lines + "</ul>" + per +
      '<p class="sc-go"><a href="' + link + '">用自己的成績到「' + esc(P.name) + "」工具比對 →</a>" +
      '<button type="button" class="sc-rp" data-report="' + esc(JSON.stringify({ tool: state.path === "union" ? "tve" : state.path, school: r.school, dept: state.path === "union" ? r.dept + "（登記分發 " + r.grp + "）" : r.dept, code: r.code })) + '">回報資料有誤</button></p></div></div>';
  }

  function visible() {
    var D = cache[state.path], toks = state.q.split(/\s+/).map(fold).filter(Boolean);
    return D.rows.map(function (r, i) { r._i = i; return r; }).filter(function (r) {
      if (state.school && r.school !== state.school) return false;
      if (state.grp && r.grp !== state.grp) return false;
      if (state.region && r.region !== state.region) return false;
      if (state.type && r.type !== state.type) return false;
      if (toks.length) { var k = fold(r.school + r.dept); for (var i = 0; i < toks.length; i++) if (!qHit(k, toks[i])) return false; }
      return true;
    });
  }
  function sortRows(a) {
    var P = PATHS[state.path], s = state.sort;
    var hard = function (r) { return r.per == null ? null : r.per * P.dir; };
    var by = function (f, desc) { return function (x, y) { var fx = f(x), fy = f(y); if (fx == null && fy == null) return x._i - y._i; if (fx == null) return 1; if (fy == null) return -1; return desc ? fy - fx || x._i - y._i : fx - fy || x._i - y._i; }; };
    /* 變化排序用換算後的值（個申÷科目數、分發÷倍率總和），不同公式之間才比得起來；術科等無法換算的排在最後 */
    var dn = function (r) { var d = delta(r, P.dir); return d == null || !r.div ? null : d / r.div; };
    if (s === "hard") a.sort(by(hard, true));
    else if (s === "easy") a.sort(by(hard, false));
    else if (s === "up") a.sort(by(dn, true));
    else if (s === "down") a.sort(by(dn, false));
    else a.sort(function (x, y) { return x._i - y._i; });
    return a;
  }
  function render() {
    var D = cache[state.path], P = PATHS[state.path];
    var all = sortRows(visible()), shown = all.slice(0, state.shown);
    $("note").textContent = P.note;
    $("col-what").textContent = P.what + (P.dir < 0 ? "（%）" : "");
    $("sum").textContent = "共 " + all.length + " 個校系" + (all.length < D.rows.length ? "（全部 " + D.rows.length + " 個）" : "") + "。點一列可以看三年變化圖與各年的算法。";
    $("list").innerHTML = shown.length ? shown.map(function (r) { return rowHtml(r, r._i); }).join("") : '<tr><td colspan="5" class="sc-empty">沒有符合條件的校系。</td></tr>';
    var more = $("more"); more.hidden = all.length <= state.shown; more.textContent = "顯示更多（還有 " + (all.length - state.shown) + " 筆）";
    if (state.anim != null) { document.querySelectorAll(".sc-chart.anim .lab").forEach(rollLabel); state.anim = null; }
  }
  /* 115 年的數字從前一年滾到 115 年；字一開始就是最終值，關掉動態效果的人直接看到結果 */
  function rollLabel(t) {
    if (!window.matchMedia || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var from = +t.getAttribute("data-from"), to = +t.getAttribute("data-to"), unit = t.getAttribute("data-unit") || "";
    if (from === to) return;
    var t0 = null, dur = 700, wait = 900;
    var step = function (now) {
      if (t0 == null) t0 = now + wait;
      var p = Math.min(1, Math.max(0, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 3);
      t.textContent = (p < 1 ? fmt(from + (to - from) * e) : fmt(to)) + unit;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function fillFilters() {
    var D = cache[state.path];
    var opt = function (id, label, vals) { $(id).innerHTML = '<option value="">' + label + "</option>" + vals.map(function (v) { return '<option value="' + esc(v) + '">' + esc(v) + "</option>"; }).join(""); };
    var uniq = function (f) { var s = []; D.rows.forEach(function (r) { var v = f(r); if (v && s.indexOf(v) < 0) s.push(v); }); return s; };
    opt("f-school", "全部學校", uniq(function (r) { return r.school; }));
    opt("f-grp", "全部類別", D.groups);
    opt("f-region", "全部地區", ["北部", "中部", "南部", "東部", "離島"].filter(function (v) { return uniq(function (r) { return r.region; }).indexOf(v) >= 0; }));
    opt("f-type", "全部屬性", uniq(function (r) { return r.type; }));
    var hardTxt = PATHS[state.path].dir < 0 ? ["115 門檻：嚴 → 寬", "115 門檻：寬 → 嚴", "比 114 年變嚴最多", "比 114 年變寬最多"] : ["115 門檻：高 → 低", "115 門檻：低 → 高", "比 114 年變高最多", "比 114 年變低最多"];
    $("f-sort").innerHTML = ["hard", "easy", "up", "down"].map(function (v, i) { return '<option value="' + v + '">' + hardTxt[i] + "</option>"; }).join("") + '<option value="school">依學校順序</option>';
    ["f-school", "f-grp", "f-region", "f-type"].forEach(function (id) { $(id).value = ""; });
    $("f-sort").value = state.sort;
  }
  function choose(p) {
    state.path = p; state.school = state.grp = state.region = state.type = ""; state.shown = PAGE; state.open = {};
    document.querySelectorAll("[data-path]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-path") === p)); });
    try { history.replaceState(null, "", "#" + p); } catch (e) {}
    load(p, function () { if (state.path !== p) return; fillFilters(); render(); });
  }
  function init() {
    document.querySelectorAll("[data-path]").forEach(function (b) { b.addEventListener("click", function () { choose(b.getAttribute("data-path")); }); });
    $("f-q").addEventListener("input", function (e) { state.q = e.target.value; state.shown = PAGE; render(); });
    [["f-school", "school"], ["f-grp", "grp"], ["f-region", "region"], ["f-type", "type"], ["f-sort", "sort"]].forEach(function (x) {
      $(x[0]).addEventListener("change", function (e) { state[x[1]] = e.target.value; state.shown = PAGE; render(); });
    });
    $("more").addEventListener("click", function () { state.shown += PAGE; render(); });
    var toggle = function (tr) { var id = +tr.getAttribute("data-id"); state.open[id] = !state.open[id]; state.anim = state.open[id] ? id : null; render(); var again = document.querySelector('.sc-row[data-id="' + id + '"]'); if (again) again.focus(); };
    $("list").addEventListener("click", function (e) { var tr = e.target.closest(".sc-row"); if (tr && !e.target.closest("a")) toggle(tr); });
    $("list").addEventListener("keydown", function (e) { var tr = e.target.closest(".sc-row"); if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggle(tr); } });
    var h = (location.hash || "").slice(1);
    choose(PATHS[h] ? h : "apply");
  }
  window.__scores = { PATHS: PATHS, cache: cache, state: state, delta: delta, coreCount: coreCount };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
