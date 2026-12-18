/* 科大四技申請：輸入學測級分 → 比對 113–115 學年度「第一階段最低篩選標準」。
   所有計算都在瀏覽器裡完成，成績不會送出。
   判定規則：每一年都用「當年的採計科目與權重」算學測加權平均，換成百分制（÷15×100，四捨五入到小數 2 位），
   再和「當年的第一階段最低篩選標準」比；達到或超過就是「達標」。採計科目你沒填就是「缺科目」。 */
(function () {
  "use strict";
  var T = window.TECH, CFG = window.TECH_CFG || {};
  if (!T) return;
  var SUBJ = T.subj, YEARS = T.years, PAGE = 30;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fold = function (s) { return String(s).replace(/臺/g, "台").replace(/\s/g, "").toLowerCase(); };
  var r2 = function (x) { return Math.round(x * 100 + 1e-9) / 100; };
  var fw = function (v) { return String(+v.toFixed(2)); };

  var state = { scores: [null, null, null, null, null, null], bad: [], q: "", school: "", groups: {}, types: {}, regions: {}, tab: "all", sort: "gap", shown: PAGE, open: {} };
  var rows = T.rows.map(function (r, i) {
    return { id: i, school: T.schools[r.s], sidx: r.s, gidx: r.g, tidx: T.sm[r.s][0], ridx: T.sm[r.s][1], dept: r.d, y: r.y, u: r.u || null, key: fold(T.schools[r.s] + r.d), ev: null, st: "none", gap: null };
  });
  var present = { types: {}, regions: {} };
  rows.forEach(function (r) { present.types[r.tidx] = true; present.regions[r.ridx] = true; });

  /* ---------- 計算 ---------- */
  function evalYear(y, sc) {
    if (!y) return null;
    var sum = 0, wsum = 0, miss = [], i;
    for (i = 0; i < 6; i++) {
      var w = y.w[i];
      if (w > 0) { wsum += w; if (sc[i] == null) miss.push(SUBJ[i]); else sum += w * sc[i]; }
    }
    if (miss.length) return { s: "missing", miss: miss };
    var avg = sum / wsum, pct = r2(avg / 15 * 100), gap = r2(pct - y.m);
    return { s: pct >= y.m ? "pass" : "fail", avg: avg, pct: pct, gap: gap };
  }
  function sameAs115(r, k) {
    var a = r.y[0], b = r.y[k];
    if (!b) return null;
    for (var i = 0; i < 6; i++) if (a.w[i] !== b.w[i]) return false;
    return true;
  }
  function weightText(y) {
    var out = [];
    for (var i = 0; i < 6; i++) if (y.w[i] > 0) out.push(SUBJ[i] + "×" + +y.w[i].toFixed(2));
    return out.join("、") || "—";
  }
  function anyScore() { return state.scores.some(function (v) { return v != null; }); }

  function recompute() {
    var has = anyScore();
    rows.forEach(function (r) {
      r.ev = r.y.map(function (y) { return evalYear(y, state.scores); });
      var e = r.ev[0];
      r.pass = 0; r.avail = 0;
      r.ev.forEach(function (x) { if (x && x.s !== "missing") { r.avail++; if (x.s === "pass") r.pass++; } });
      if (!has) { r.st = "none"; r.gap = null; return; }
      if (e.s === "missing") { r.st = "missing"; r.gap = null; return; }
      r.gap = e.gap;
      if (e.s === "pass") r.st = "pass";
      else if (e.gap >= -3 || r.pass > 0) r.st = "near";
      else r.st = "fail";
    });
  }

  /* ---------- 篩選、排序 ---------- */
  /* 搜尋：用空白分開的每一個詞都要出現在「學校＋系名」裡（臺／台視為相同） */
  function matchQ(r) {
    var toks = state.q.split(/\s+/).map(fold).filter(Boolean);
    for (var i = 0; i < toks.length; i++) if (!qHit(r.key, toks[i])) return false;
    return true;
  }
  function groupOn() { return Object.keys(state.groups).length > 0; }
  function inGroup(r) { return !groupOn() || !!state.groups[r.gidx]; }
  function typeOn() { return Object.keys(state.types).length > 0; }
  function regOn() { return Object.keys(state.regions).length > 0; }
  function inType(r) { return !typeOn() || !!state.types[r.tidx]; }
  function inReg(r) { return !regOn() || !!state.regions[r.ridx]; }
  function visible() {
    return rows.filter(function (r) {
      if (state.school !== "" && r.sidx !== +state.school) return false;
      if (!matchQ(r)) return false;
      if (!inGroup(r)) return false;
      if (!inType(r) || !inReg(r)) return false;
      if (state.tab !== "all" && r.st !== state.tab) return false;
      return true;
    });
  }
  function cmp(a, b) {
    var s = state.sort;
    if (s === "gap") {
      var ga = a.gap == null ? -1e9 : a.gap, gb = b.gap == null ? -1e9 : b.gap;
      if (ga !== gb) return gb - ga;
    } else if (s === "quota") {
      if (a.y[0].q !== b.y[0].q) return b.y[0].q - a.y[0].q;
    } else if (s === "min") {
      if (a.y[0].m !== b.y[0].m) return b.y[0].m - a.y[0].m;
    } else if (s === "minasc") {
      if (a.y[0].m !== b.y[0].m) return a.y[0].m - b.y[0].m;
    }
    return a.id - b.id;
  }

  /* ---------- 呈現 ---------- */
  var PILL = {
    pass: ["good", "115 達標"], near: ["warn", "邊緣"], fail: ["bad", "115 未達"], missing: ["unknown", "分數未填齊"], none: ["unknown", "尚未輸入成績"]
  };
  function gapText(g) { return (g >= 0 ? "+" : "−") + Math.abs(g).toFixed(2); }
  function yearCell(r, k) {
    var y = r.y[k], yr = YEARS[k];
    if (!y) return '<div class="yr na"><span class="yr-y">' + yr + '</span><span class="yr-m">—</span><span class="yr-s">無對應校系</span></div>';
    var e = r.ev[k], same = k === 0 ? true : sameAs115(r, k);
    var cls = "yr", lab = "";
    if (e && e.s === "pass") { cls += " ok"; lab = "達標 " + gapText(e.gap); }
    else if (e && e.s === "fail") { cls += " no"; lab = "未達 " + gapText(e.gap); }
    else if (e && e.s === "missing") { cls += " mi"; lab = "缺科目"; }
    else lab = "最低篩選標準";
    if (!same) cls += " diff";
    var minTxt = y.m <= 0 ? "無門檻" : y.m.toFixed(2);
    return '<div class="' + cls + '"><span class="yr-y">' + yr + '</span><span class="yr-m">' + minTxt + '</span><span class="yr-s">' + lab + "</span>" +
      (same ? "" : '<span class="yr-d">採計與 115 不同</span>') + "</div>";
  }
  /* 卡片和個申同一種排法（2026-11-30）：左邊校系與重點，右邊名額與結果；三年分數格移到「看詳細資料」，卡片上用一行列出三年 */
  function yrLine(r) {
    return '<p class="tc-yl">最低篩選標準：' + [0, 1, 2].map(function (k) {
      var y = r.y[k];
      return YEARS[k] + " 年 <b>" + (!y ? "—" : y.m <= 0 ? "無門檻" : y.m.toFixed(2)) + "</b>" + (y && k && !sameAs115(r, k) ? "（採計不同）" : "");
    }).join("・") + "</p>";
  }
  function card(r) {
    var y0 = r.y[0], p = PILL[r.st];
    var ptxt = p[1];
    if (r.st === "pass" || r.st === "near" || r.st === "fail") ptxt = "115 " + (r.st === "pass" ? "達標" : r.st === "near" ? "邊緣" : "未達") + " " + gapText(r.gap);
    var three = (r.st === "none" || r.st === "missing" || r.avail < 2) ? "" : '<span class="three" title="有資料且科目都填齊的年份中，達標的年數">' + r.pass + "/" + r.avail + " 年達標</span>";
    var miss = "";
    if (r.st === "missing") miss = '<p class="miss">尚未填：' + esc(r.ev[0].miss.join("、")) + "</p>";
    var open = !!state.open[r.id];
    var quota = '<span class="tc-q">115年名額 <br>' + y0.q + (r.u ? '<span class="tc-gap" title="四技申請、統測甄選入學等管道沒招滿的名額，會流到統測的聯合登記分發（各管道合計' + (r.u[1] ? "；登記分發的分組不同，算整個系" : "") + '）">（' + (r.u[1] ? "整個系" : "") + "缺額 " + r.u[0] + "，流到統測登記分發）</span>" : "") + "</span>";
    return '<article class="tc tc-r st-' + r.st + (open ? " open" : "") + '" data-id="' + r.id + '">' +
      '<div class="tc-top"><div class="tc-name"><span class="tc-school">' + esc(r.school) + '</span><h3>' + esc(r.dept) + "</h3>" +
      yrLine(r) + '<p class="tc-sub">採計：' + esc(weightText(y0)) + (y0.al != null ? '　・　<span class="apcs">有 APCS 超額篩選</span>' : "") + "</p>" + miss + "</div>" +
      '<div class="tc-side">' + quota + '<div class="tc-tags"><span class="pill ' + p[0] + '">' + esc(ptxt) + "</span>" + three + "</div></div></div>" +
      '<button type="button" class="tc-more" aria-expanded="' + open + '" data-act="more">' + (open ? "收合詳細資料" : "看詳細資料") + "</button>" +
      '<div class="tc-detail"' + (open ? "" : " hidden") + ">" + (open ? detailFull(r) : "") + "</div></article>";
  }

  /* ---------- 第二階段指引 ---------- */
  function parseItems(s) {
    return String(s || "").split("、").map(function (p) {
      var m = p.trim().match(/^(.*?)\s*(\d+(?:\.\d+)?)%$/); return m ? { n: m[1], p: +m[2] } : null;
    }).filter(Boolean);
  }
  function itemKind(n) {
    if (n === "學測加權平均") return "exam";
    if (n === "學習歷程備審") return "file";
    if (/學科能力測驗成績$/.test(n)) return "single";
    if (/面試$/.test(n)) return "iv";
    if (/筆試$/.test(n)) return "write";
    return "prac";
  }
  var S2TIP = {
    exam: "第一階段用過的學測成績，在總成績裡還是要算，已經定了，不用再準備。",
    file: "書面審查，通常是最值得花時間的一項。要準備的有修課紀錄、課程學習成果（最多 3 件）、多元表現（最多 10 件）、綜整心得、學習歷程自述（動機、反思、學習計畫、生涯規劃）；全部在期限內以 PDF 上傳。自述寫清楚「為什麼選這個系、你做過什麼、之後想學什麼」，面試也會從這裡追問。",
    iv: "要面談（地點、時間、方式依該校公告）。常被問到的方向：自我介紹、為什麼選這個系、對系所的認識、備審資料裡的內容。可以先用本站的 AI 模擬面試練習。",
    write: "要到校筆試，科目就是項目名稱裡寫的那一科；範圍、題型和時間看該校的複試說明。",
    prac: "要到校現場表現或操作（項目名稱就是考的內容）；要帶什麼工具或作品、考多久，以該校的複試說明為準。",
    single: "用你的學測單科成績計分，不用另外準備（各校不得向考生收學測成績單）。"
  };
  var S2NAME = { exam: "學測成績（已定）", file: "書面備審", iv: "面試", write: "筆試", prac: "現場實作／表現", single: "學測單科成績" };
  function s2Panel(y0, y1, y2) {
    var it = parseItems(y0.i); if (!it.length) return "";
    var kinds = {}, tot = 0;
    it.forEach(function (x) { kinds[itemKind(x.n)] = true; tot += x.p; });
    var onsite = !!(kinds.iv || kinds.write || kinds.prac);
    var top = it.filter(function (x) { return itemKind(x.n) !== "exam" && itemKind(x.n) !== "single"; }).sort(function (a, b) { return b.p - a.p; })[0];
    var bar = it.map(function (x, i) {
      return '<span class="s2seg k-' + itemKind(x.n) + '" style="flex:' + x.p + ' 1 0" title="' + esc(x.n) + " " + x.p + '%">' + (x.p >= 10 ? "<b>" + x.p + "%</b>" : "") + "</span>";
    }).join("");
    var leg = it.map(function (x) { return '<li><i class="s2dot k-' + itemKind(x.n) + '"></i>' + esc(x.n) + " " + x.p + "%</li>"; }).join("");
    var h = '<div class="s2"><h4>第二階段指引</h4>';
    h += '<div class="s2bar" role="img" aria-label="' + esc(y0.i) + '">' + bar + "</div><ul class=\"s2leg\">" + leg + "</ul>";
    if (top) h += '<p>除了學測成績，影響最大的是<b>' + esc(top.n) + "（" + top.p + "%）</b>。" + (onsite ? "這個系有要到校的項目，複試要選日期。" : "評分項目看起來都是書面，不用到校；到校與否仍以該校複試說明為準。") + "</p>";
    h += '<ul class="s2tips">';
    var seen = {};
    it.forEach(function (x) {
      var k = itemKind(x.n); if (k === "single" && seen.single) return; seen[k] = true;
      var nm = k === "single" || k === "exam" || k === "file" ? S2NAME[k] : x.n;
      h += "<li><b>" + esc(nm) + "：</b>" + S2TIP[k] + "</li>";
    });
    h += "</ul>";
    if (y0.e && y0.q) h += "<p>預計複試 " + y0.e + " 人、招生名額 " + y0.q + " 人（約 " + (y0.e / y0.q).toFixed(1).replace(/\.0$/, "") + " 倍）：學校預計讓這麼多人進複試，最後只錄取名額內的人數。實際人數以各校公告為準。</p>";
    var old = [[y1, 114], [y2, 113]].filter(function (p) { return p[0] && p[0].i && p[0].i !== y0.i; });
    if (old.length) h += '<p class="chg-note">' + old.map(function (p) { return p[1] + " 年的評分項目是：" + esc(p[0].i); }).join("；") + "（和 115 年不同，準備時以今年簡章為準）。</p>";
    return h + "</div>";
  }
  function detailFull(r, anim) { return '<div class="tr-row">' + Trend.line([2, 1, 0].map(function (k) { var y = r.y[k]; return { y: YEARS[k], v: y && y.m > 0 ? y.m : null, ok: k === 0 || !!(y && sameAs115(r, k)) }; }), { title: "最低篩選標準（百分制）", fmt: function (v) { return v.toFixed(2); }, anim: anim }) + Trend.bars([2, 1, 0].map(function (k) { return { y: YEARS[k], v: r.y[k] ? r.y[k].q : null }; }), anim) + "</div>" + Trend.fold(detail(r)); }   // 趨勢圖＋名額長條（trend.js，2026-11-30）；anim 只在剛展開時放
  function detail(r) {
    var t = '<div class="tw"><table class="dt"><thead><tr><th>學年度</th><th>採計科目與權重</th><th>最低篩選標準<br>(百分制)</th><th>約當<br>加權級分</th><th>你的加權<br>平均級分</th><th>你的<br>百分制</th><th>差距</th><th>招生<br>名額</th><th>預計<br>複試人數</th></tr></thead><tbody>';
    r.y.forEach(function (y, k) {
      if (!y) { t += '<tr class="na"><td>' + YEARS[k] + '</td><td colspan="8">這一年沒有名稱相同的校系（可能是新設、改名、分組或停招）</td></tr>'; return; }
      var e = r.ev[k], same = k === 0 || sameAs115(r, k);
      var mine = e && e.s !== "missing" ? [e.avg.toFixed(2), e.pct.toFixed(2), gapText(e.gap)] : [e && e.s === "missing" ? "缺 " + esc(e.miss.join("、")) : "—", "—", "—"];
      t += '<tr class="' + (e ? e.s : "") + '"><td>' + YEARS[k] + "</td><td>" + esc(weightText(y)) + (same ? "" : ' <em class="chg">與 115 不同</em>') + "</td>" +
        "<td>" + (y.m <= 0 ? "無門檻" : y.m.toFixed(2)) + "</td><td>" + (y.m * 15 / 100).toFixed(2) + "</td><td>" + mine[0] + "</td><td>" + mine[1] + "</td><td>" + mine[2] + "</td><td>" + y.q + "</td><td>" + y.e + "</td></tr>";
    });
    t += "</tbody></table></div>";
    var y0 = r.y[0], extra = "";
    extra += "<p><b>115 年第二階段評分項目與占比：</b>" + esc(y0.i || "—") + "</p>";
    if (y0.al != null) extra += '<p class="apcs-note"><b>APCS 超額篩選：</b>這個系有採計大學程式設計先修檢測。學測沒有通過第一階段、但 APCS（實作題＋觀念題）合計達 ' + y0.al + " 級分的申請生，可另外進入複試（名額很少）。完整條件請看簡章。</p>";
    var diff = [1, 2].filter(function (k) { return sameAs115(r, k) === false; });
    if (diff.length) extra += '<p class="chg-note"><b>注意：</b>' + diff.map(function (k) { return YEARS[k]; }).join("、") + " 年的採計科目或權重和 115 年不同，那一年的標準和 115 年不能直接比較。</p>";
    extra += '<p class="fine2">志願代碼（115 年）：' + esc(y0.c) + "。最低篩選標準是當年通過第一階段者的最低成績，<b>不是最後錄取分數</b>。</p>";
    extra += s2Panel(y0, r.y[1], r.y[2]);
    var tgt = encodeURIComponent(r.school + " " + r.dept);
    var links = '<a class="lk" href="/placementtw-brand-demo/interview/?target=' + tgt + '">針對此校系模擬面試</a>';
    links += ' <button type="button" class="lk plain" data-report="' + esc(JSON.stringify({ tool: "tech", school: r.school, dept: r.dept, code: y0.c })) + '">回報資料有誤</button>';
    return t + extra + '<div class="lks">' + links + "</div>";
  }

  /* 學校類型、地區按鈕：數字是「其他條件都套用後」該選項的校系數；沒選任何一個＝全部 */
  function renderChips(el, key, labels, cnt, all, allLabel) {
    var sel = state[key], any = Object.keys(sel).length > 0;
    var h = '<button type="button" class="gchip" data-k="' + key + '" data-v="all" aria-pressed="' + String(!any) + '">' + allLabel + " <i>" + all + "</i></button>";
    labels.forEach(function (name, i) {
      var n = cnt[i] || 0, on = !!sel[i];
      if (!on && !present[key][i]) return;
      h += '<button type="button" class="gchip' + (n === 0 && !on ? " zero" : "") + '" data-k="' + key + '" data-v="' + i + '" aria-pressed="' + String(on) + '">' + esc(name) + " <i>" + n + "</i></button>";
    });
    el.innerHTML = h;
  }
  /* 學群按鈕：數字是「目前學校＋搜尋條件下」各學群的校系數；沒選任何學群＝全部 */
  function renderGroups(gcnt, gall) {
    var h = '<button type="button" class="gchip" data-g="all" aria-pressed="' + String(!groupOn()) + '">全部學群 <i>' + gall + "</i></button>";
    T.groups.forEach(function (name, i) {
      var n = gcnt[i] || 0, on = !!state.groups[i];
      h += '<button type="button" class="gchip' + (n === 0 && !on ? " zero" : "") + '" data-g="' + i + '" aria-pressed="' + String(on) + '">' + esc(name) + " <i>" + n + "</i></button>";
    });
    $("groups").innerHTML = h;
  }
  var lastList = [];
  function render() {
    recompute();
    if (!anyScore()) state.tab = "all";  // 沒有成績時每個校系都沒有狀態，停在別的分頁會變 0 筆
    var all = visible().sort(cmp);
    lastList = all;
    var cnt = { all: 0, pass: 0, near: 0, fail: 0, missing: 0 }, gcnt = {}, gall = 0, tcnt = {}, tall = 0, rcnt = {}, rall = 0;
    rows.forEach(function (r) {
      if (state.school !== "" && r.sidx !== +state.school) return;
      if (!matchQ(r)) return;
      var ig = inGroup(r), it = inType(r), ir = inReg(r);
      if (it && ir) { gcnt[r.gidx] = (gcnt[r.gidx] || 0) + 1; gall++; }
      if (ig && ir) { tcnt[r.tidx] = (tcnt[r.tidx] || 0) + 1; tall++; }
      if (ig && it) { rcnt[r.ridx] = (rcnt[r.ridx] || 0) + 1; rall++; }
      if (!ig || !it || !ir) return;
      cnt.all++; if (cnt[r.st] != null) cnt[r.st]++;
    });
    renderGroups(gcnt, gall);
    renderChips($("types"), "types", T.types, tcnt, tall, "全部類型");
    renderChips($("regions"), "regions", T.regions, rcnt, rall, "全部地區");
    document.querySelectorAll("[data-tab]").forEach(function (b) {
      var t = b.getAttribute("data-tab");
      b.setAttribute("aria-pressed", String(t === state.tab));
      b.querySelector("i").textContent = cnt[t] != null ? cnt[t] : "";
    });
    var has = anyScore();
    $("tabs").hidden = !has;
    var list = $("list"), shown = all.slice(0, state.shown);
    list.innerHTML = shown.map(card).join("");
    $("empty").hidden = all.length > 0;
    $("empty").textContent = has ? "這個分類下沒有符合的校系。" : "沒有符合搜尋條件的校系。";
    var more = $("more"); more.hidden = all.length <= state.shown;
    more.textContent = "顯示更多（還有 " + (all.length - state.shown) + " 筆）";
    $("sum").textContent = has
      ? "共 " + all.length + " 個校系；其中 115 年達標 " + cnt.pass + " 個、邊緣 " + cnt.near + " 個、未達 " + cnt.fail + " 個、分數未填齊 " + cnt.missing + " 個（依目前的學校、學群、類型、地區與搜尋條件）。"
      : "共 " + all.length + " 個校系。輸入至少一科級分後，會顯示各校系的達標情況。";
    var bad = state.bad.length ? "級分要填 0 到 15 的整數：" + state.bad.map(function (i) { return SUBJ[i]; }).join("、") + "（這幾科先當作沒填）。" : "";
    $("err").textContent = bad; $("err").hidden = !bad;
  }

  /* ---------- 事件 ---------- */
  function readScores() {
    state.bad = [];
    for (var i = 0; i < 6; i++) {
      var raw = $("sc" + i).value.trim();
      if (raw === "") { state.scores[i] = null; continue; }
      var n = Number(raw);
      if (!/^\d{1,2}$/.test(raw) || n < 0 || n > 15) { state.scores[i] = null; state.bad.push(i); continue; }
      state.scores[i] = n;
    }
  }
  var timer = null;
  function onScore() { readScores(); state.shown = PAGE; clearTimeout(timer); timer = setTimeout(render, 120); }
  function init() {
    var sch = $("school");
    var counts = {}; rows.forEach(function (r) { counts[r.sidx] = (counts[r.sidx] || 0) + 1; });
    sch.innerHTML = '<option value="">全部學校（' + T.schools.length + " 所）</option>" + T.schools.map(function (s, i) { return '<option value="' + i + '">' + esc(s) + "（" + counts[i] + "）</option>"; }).join("");
    for (var i = 0; i < 6; i++) $("sc" + i).addEventListener("input", onScore);
    $("clear").addEventListener("click", function () { for (var i = 0; i < 6; i++) $("sc" + i).value = ""; onScore(); });
    $("q").addEventListener("input", function (e) { state.q = e.target.value; state.shown = PAGE; render(); });
    sch.addEventListener("change", function (e) { state.school = e.target.value; state.shown = PAGE; render(); });
    $("sort").addEventListener("change", function (e) { state.sort = e.target.value; state.shown = PAGE; render(); });
    document.querySelectorAll("[data-tab]").forEach(function (b) {
      b.addEventListener("click", function () { state.tab = b.getAttribute("data-tab"); state.shown = PAGE; render(); });
    });
    ["types", "regions"].forEach(function (key) {
      $(key).addEventListener("click", function (e) {
        var b = e.target.closest("[data-v]"); if (!b) return;
        var v = b.getAttribute("data-v");
        if (v === "all") state[key] = {}; else if (state[key][v]) delete state[key][v]; else state[key][v] = true;
        state.shown = PAGE; render();
      });
    });
    $("groups").addEventListener("click", function (e) {
      var b = e.target.closest("[data-g]"); if (!b) return;
      var g = b.getAttribute("data-g");
      if (g === "all") state.groups = {};
      else if (state.groups[g]) delete state.groups[g];
      else state.groups[g] = true;
      state.shown = PAGE; render();
    });
    $("more").addEventListener("click", function () { state.shown += PAGE; render(); });
    $("list").addEventListener("click", function (e) {
      var b = e.target.closest('[data-act="more"]'); if (!b) return;
      var art = b.closest(".tc"), id = +art.getAttribute("data-id"), r = rows[id];
      state.open[id] = !state.open[id];
      var d = art.querySelector(".tc-detail");
      d.hidden = !state.open[id]; d.innerHTML = state.open[id] ? detailFull(r, true) : ""; if (state.open[id]) Trend.play(d);
      art.classList.toggle("open", !!state.open[id]);
      b.setAttribute("aria-expanded", String(!!state.open[id]));
      b.textContent = state.open[id] ? "收合詳細資料" : "看詳細資料";
    });
    $("meta").textContent = "收錄：" + YEARS.join("、") + " 學年度（共 " + T.counts["115"] + "／" + T.counts["114"] + "／" + T.counts["113"] + " 個校系），以 115 年校系為主";
    readScores(); render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.__tech = { evalYear: evalYear, rows: rows, state: state };
})();
