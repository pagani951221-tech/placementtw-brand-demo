/* 分科分發：輸入學測與分科測驗成績 → 用每個系組各年的「採計科目與倍率」算加權總分，
   和當年的「最低錄取分數」比。所有計算都在瀏覽器裡完成，成績不會送出。
   學測成績分發時是用 60 級分制：有填 60 級分就用它；只填 15 級分時，用 4×級分−3 到 4×級分 的範圍估算（取中間值判定）。 */
(function () {
  "use strict";
  var T = window.FENFA, CFG = window.FENFA_CFG || {};
  if (!T) return;
  var SUBJ = T.subj, YEARS = T.years, PAGE = 30;
  var GSUB = [0, 1, 2, 3, 4, 5];            // 學測：國 英 數A 數B 社 自
  var FSUB = [6, 7, 8, 9, 10, 11, 12, 13];  // 分科：數甲 數乙 物 化 生 歷 地 公
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fold = function (s) { return String(s).replace(/臺/g, "台").replace(/\s/g, "").toLowerCase(); };
  var r2 = function (x) { return Math.round(x * 100 + 1e-9) / 100; };
  var f2 = function (x) { return x.toFixed(2); };
  var LISTEN = { A: 3, B: 2, C: 1, F: 0 };

  var state = { v15: {}, v60: {}, fk: {}, listen: "", bad: [], q: "", school: "", groups: {}, types: {}, regions: {}, tab: "all", sort: "gap", shown: PAGE, open: {} };
  var rows = T.rows.map(function (r, i) {
    return { id: i, school: T.schools[r.s], sidx: r.s, gidx: r.g, tidx: T.sm[r.s][0], ridx: T.sm[r.s][1], dept: r.d, y: r.y, n6: r.n6, l6: r.l6, s6: r.s6, key: fold(T.schools[r.s] + r.d), ev: null, st: "none", gap: null };
  });
  var fav = window.TveFav("ptw_fenfa_fav_v1", rows, function (r) { return r.y[0].c; }, function (r) { var y = r.y[0]; return "<b>" + esc(r.school) + " " + esc(r.dept) + "</b><br>核定名額 " + y.q + "　・　代碼 " + esc(y.c); }, function () { render(); });
  var present = { types: {}, regions: {} };
  rows.forEach(function (r) { present.types[r.tidx] = true; present.regions[r.ridx] = true; });

  /* ---------- 成績 → 60 級分（lo / hi / mid；null 表示沒填） ---------- */
  function val(si) {
    if (SUBJ[si] === "術") return null;
    if (FSUB.indexOf(si) >= 0) { var f = state.fk[si]; return f == null ? null : { lo: f, hi: f, mid: f }; }
    var e = state.v60[si]; if (e != null) return { lo: e, hi: e, mid: e };
    var k = state.v15[si]; if (k == null) return null;
    if (k === 0) return { lo: 0, hi: 0, mid: 0 };
    return { lo: 4 * k - 3, hi: 4 * k, mid: 4 * k - 1.5 };
  }
  function anyScore() { return Object.keys(state.v15).length + Object.keys(state.v60).length + Object.keys(state.fk).length > 0; }

  /* ---------- 計算 ---------- */
  function evalYear(y, V) {
    if (!y) return null;
    var lo = 0, hi = 0, mid = 0, miss = [], i, wsum = 0;
    for (i = 0; i < y.w.length; i++) {
      var si = y.w[i][0], m = y.w[i][1]; wsum += m;
      if (SUBJ[si] === "術") return { s: "shu" };
      var v = V[si];
      if (!v) { miss.push(SUBJ[si]); continue; }
      lo += m * v.lo; hi += m * v.hi; mid += m * v.mid;
    }
    if (miss.length) return { s: "missing", miss: miss };
    if (y.m == null) return { s: "noadm" };
    lo = r2(lo); hi = r2(hi); mid = r2(mid);
    var gap = r2(mid - y.m);
    return { s: mid >= y.m ? "pass" : "fail", lo: lo, hi: hi, mid: mid, gap: gap, wsum: wsum, cross: lo < y.m && hi >= y.m };
  }
  function sameAs115(r, k) {
    var a = r.y[0].w, b = r.y[k] && r.y[k].w;
    if (!b) return null;
    if (a.length !== b.length) return false;
    var A = {}, i; for (i = 0; i < a.length; i++) A[a[i][0]] = a[i][1];
    for (i = 0; i < b.length; i++) if (A[b[i][0]] !== b[i][1]) return false;
    return true;
  }
  function weightText(y) {
    return y.w.map(function (p) { return SUBJ[p[0]] + "×" + +p[1].toFixed(2); }).join("、");
  }
  function chkText(y) {
    if (!y.k || !y.k.length) return "";
    return y.k.map(function (it) {
      return it.map(function (a) { return a[0] === "英聽" ? "英聽" + a[1] : a[0] + a[1]; }).join("或");
    }).join("、");
  }
  function listenFail(y) {
    if (state.listen === "" || !y.k) return false;
    var mine = LISTEN[state.listen];
    return y.k.some(function (it) { return it.length === 1 && it[0][0] === "英聽" && mine < LISTEN[it[0][1].charAt(0)]; });
  }

  function recompute() {
    var has = anyScore(), V = {}, i;
    for (i = 0; i < SUBJ.length; i++) V[i] = val(i);
    rows.forEach(function (r) {
      r.lv = null;
      r.ev = r.y.map(function (y) { return evalYear(y, V); });
      var e = r.ev[0];
      r.pass = 0; r.avail = 0;
      r.ev.forEach(function (x) { if (x && (x.s === "pass" || x.s === "fail")) { r.avail++; if (x.s === "pass") r.pass++; } });
      r.lfail = listenFail(r.y[0]);
      if (!has) { r.st = "none"; r.gap = null; return; }
      if (e.s === "shu") { r.st = "shu"; r.gap = null; return; }
      if (e.s === "missing") { r.st = "missing"; r.gap = null; return; }
      if (e.s === "noadm") { r.st = "noadm"; r.gap = null; return; }
      r.gap = e.gap;
      if (r.lfail) r.st = "chk";
      else if (e.s === "pass") r.st = "pass";
      else if (e.cross || e.gap >= -3 * e.wsum || r.pass > 0) r.st = "near";
      else r.st = "fail";
      /* 保守／適中／冒險：把「對照歷年最低錄取分數的餘裕」分成三級（不是錄取機率）。
         保守：115 年高出去年最低錄取分數、平均每科高 1 級分（4 個 60 級分）以上，而且有資料的年份全都達標；
         適中：115 年達標，但領先不多，或有些年份沒達標；
         冒險：115 年差一點（平均每科差不到 0.75 級分，或估算範圍跨過最低錄取分數，或前幾年曾達標）。*/
      r.lv = null;
      if (r.st === "pass") r.lv = (e.gap >= 4 * e.wsum && r.pass === r.avail) ? "safe" : "mid";
      else if (r.st === "near") r.lv = "risk";
    });
  }
  var TABOF = { chk: "fail", shu: "unk", missing: "unk", noadm: "unk" };
  function tabOf(r) { return r.lv || TABOF[r.st] || r.st; }
  var LVTXT = { safe: "保守", mid: "適中", risk: "冒險" };

  /* ---------- 篩選、排序 ---------- */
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
      if (state.tab !== "all" && tabOf(r) !== state.tab) return false;
      return true;
    });
  }
  function cmp(a, b) {
    var s = state.sort, ma = a.y[0].m, mb = b.y[0].m;
    if (s === "gap") {
      var ga = a.gap == null ? -1e9 : a.gap, gb = b.gap == null ? -1e9 : b.gap;
      if (ga !== gb) return gb - ga;
    } else if (s === "quota") {
      if (a.y[0].q !== b.y[0].q) return b.y[0].q - a.y[0].q;
    } else if (s === "min") {
      if ((mb == null ? -1 : mb) !== (ma == null ? -1 : ma)) return (mb == null ? -1 : mb) - (ma == null ? -1 : ma);
    } else if (s === "minasc") {
      if ((ma == null ? 1e9 : ma) !== (mb == null ? 1e9 : mb)) return (ma == null ? 1e9 : ma) - (mb == null ? 1e9 : mb);
    }
    return a.id - b.id;
  }

  /* ---------- 呈現 ---------- */
  var PILL = {
    pass: ["good", "115 達標"], near: ["warn", "邊緣"], fail: ["bad", "115 未達"], chk: ["bad", "英聽未達"],
    missing: ["unknown", "分數未填齊"], shu: ["unknown", "需術科考試"], noadm: ["unknown", "115 年無人錄取"], none: ["unknown", "尚未輸入成績"]
  };
  function gapText(g) { return (g >= 0 ? "+" : "−") + Math.abs(g).toFixed(2); }
  function yearCell(r, k) {
    var y = r.y[k], yr = YEARS[k];
    if (!y) return '<div class="yr na"><span class="yr-y">' + yr + '</span><span class="yr-m">—</span><span class="yr-s">無對應系組</span></div>';
    var e = r.ev[k], same = k === 0 ? true : sameAs115(r, k);
    var cls = "yr", lab = "";
    if (e && e.s === "pass") { cls += " ok"; lab = "達標 " + gapText(e.gap); }
    else if (e && e.s === "fail") { cls += " no"; lab = "未達 " + gapText(e.gap); }
    else if (e && e.s === "missing") { cls += " mi"; lab = "缺科目"; }
    else if (e && e.s === "shu") { cls += " mi"; lab = "需術科"; }
    else lab = "最低錄取分數";
    if (y.m == null) lab = "該年無人錄取";
    if (!same) cls += " diff";
    var minTxt = y.m == null ? "—" : f2(y.m);
    return '<div class="' + cls + '"><span class="yr-y">' + yr + '</span><span class="yr-m">' + minTxt + '</span><span class="yr-s">' + lab + "</span>" +
      (same ? "" : '<span class="yr-d">採計與 115 不同</span>') + "</div>";
  }
  /* 116 學年度學測參採科目（預告，只有科目、沒有門檻）；不參與計算 */
  /* 116 校系分則（考分會 116 簡章）：核定名額、採計、檢定；和 115 不同的標出來。只顯示，落點仍用 115 年計算 */
  function s6Line(r) {
    var s = r.s6;
    if (!s) return "";
    var w = s.w.map(function (p) { return SUBJ[p[0]] + "×" + +p[1].toFixed(2); }).join("、");
    return '<p class="tc-116">116 分則：核定名額 ' + s.q + "・採計 " + esc(w) + (s.k ? "・檢定 " + esc(s.k.replace(/^1\./, "").replace(/\d\./g, "、")) : "") +
      (s.df ? ' <em class="chg">' + esc(s.df.join("、")) + "</em>" : "") + "</p>";
  }
  function n6Html(r, full) {
    var n = r.n6, S = T.y116.subj;
    if (!n) return full ? "<p><b>116 學年度：</b>甄選會公布的 116 年預告裡沒有名稱相同的系組（可能停招、改名或分組），請以 116 年簡章為準。</p>" : '<p class="tc-116">116 預告未列出這個系組（可能停招、改名或分組）</p>';
    var s = n.s.length ? n.s.map(function (i) { return S[i]; }).join("、") : "不採學測科目";
    /* 116 英聽檢定（分發委員會已公布：依 115 系組調查，未列出的系組不檢定英聽） */
    var l = r.l6, lis = "", lisFull = "";
    if (l && l[0]) {
      var low = state.listen !== "" && LISTEN[state.listen] < LISTEN[l[0]];
      lis = "・英聽 " + l[0] + " 級" + (l[1] ? ' <em class="chg">與 115 不同</em>' : "") + (low ? ' <em class="warn116">你的英聽未達 116 標準</em>' : "");
      lisFull = "116 年英聽檢定 " + l[0] + " 級" + (l[1] ? "（和 115 年不同）" : "") + (low ? "，你選的英聽等級不夠" : "") + "。";
    } else if (l && l[1]) { lis = '・<em class="chg">116 不檢定英聽</em>'; lisFull = "116 年取消英聽檢定。"; }
    if (!full) return '<p class="tc-116">116 學測參採：' + esc(s) + (n.c ? ' <em class="chg">與 115 不同</em>' : "") + lis + "</p>";
    return "<p><b>116 年學測參採科目（檢定與採計）：</b>" + esc(s) + (n.c ? '。<em class="chg">和 115 年用到的科目不同</em>，準備時以 116 年為準' : "。和 115 年相同") +
      "。這是甄選會的預告，只有科目、還沒有標準（例如均標、前標）和倍率，上面的落點仍是用 115 年以前的資料計算；確切內容以 116 學年度簡章為準。" + (lisFull ? " " + esc(lisFull) : "") + "</p>";
  }
  /* 卡片和個申同一種排法（2026-11-30）：三年分數格移到「看詳細資料」，卡片上用一行列出三年 */
  function yrLine(r) {
    return '<p class="tc-yl">最低錄取分數：' + [0, 1, 2].map(function (k) {
      var y = r.y[k];
      return YEARS[k] + " 年 <b>" + (!y ? "—" : y.m == null ? "無人錄取" : f2(y.m)) + "</b>" + (y && k && !sameAs115(r, k) ? "（採計不同）" : "");
    }).join("・") + "</p>";
  }
  function card(r) {
    var y0 = r.y[0], p = PILL[r.st], ptxt = p[1];
    var pcls = p[0];
    if (r.st === "pass" || r.st === "near") { ptxt = LVTXT[r.lv] + "・115 " + gapText(r.gap); pcls = r.lv === "safe" ? "good" : r.lv === "mid" ? "soft" : "warn"; }
    else if (r.st === "fail") ptxt = "未達・115 " + gapText(r.gap);
    var three = (r.avail < 2 || r.st === "none" || r.st === "missing" || r.st === "shu" || r.st === "noadm") ? "" : '<span class="three" title="有資料且科目都填齊的年份中，達標的年數">' + r.pass + "/" + r.avail + " 年達標</span>";
    var miss = "";
    if (r.st === "missing") miss = '<p class="miss">尚未填：' + esc(r.ev[0].miss.join("、")) + "</p>";
    if (r.st === "shu") miss = '<p class="miss">這個系組採計術科考試，本頁不計算。</p>';
    if (r.st === "chk") miss = '<p class="miss">英聽未達這個系組的檢定標準（' + esc(chkText(y0)) + "），不會被分發到這個系組。</p>";
    var ck = chkText(y0);
    var open = !!state.open[r.id];
    var quota = '<span class="tc-q">核定名額 <br>' + y0.q + (y0.g ? '<span class="tc-gap" title="繁星推薦、個人申請沒招滿的名額流進分發入學">（含缺額 ' + y0.g + "，回流後 " + (y0.q + y0.g) + "）</span>" : "") + "</span>";
    return '<article class="tc tc-r st-' + r.st + (r.lv ? " lv-" + r.lv : "") + (open ? " open" : "") + '" data-id="' + r.id + '">' +
      '<div class="tc-top"><div class="tc-name"><span class="tc-school">' + esc(r.school) + ' ・ <span class="tc-g">' + esc(T.groups[r.gidx]) + '</span></span><h3>' + esc(r.dept) + "</h3>" +
      yrLine(r) + '<p class="tc-sub">採計：' + esc(weightText(y0)) + "</p>" +
      (ck ? '<p class="tc-chk">115 年檢定：' + esc(ck) + "</p>" : "") + n6Html(r) + s6Line(r) + miss + "</div>" +
      '<div class="tc-side">' + fav.star(r) + quota + '<div class="tc-tags"><span class="pill ' + pcls + '">' + esc(ptxt) + "</span>" + three + "</div></div></div>" +
      '<button type="button" class="tc-more" aria-expanded="' + open + '" data-act="more">' + (open ? "收合詳細資料" : "看詳細資料") + "</button>" +
      '<div class="tc-detail"' + (open ? "" : " hidden") + ">" + (open ? detailFull(r) : "") + "</div></article>";
  }
  function mineText(e) {
    if (!e) return ["—", "—"];
    if (e.s === "missing") return ["缺 " + esc(e.miss.join("、")), "—"];
    if (e.s === "shu") return ["需術科", "—"];
    if (e.s === "noadm") return ["—", "—"];
    return [e.lo === e.hi ? f2(e.mid) : f2(e.mid) + "（" + f2(e.lo) + "–" + f2(e.hi) + "）", gapText(e.gap)];
  }
  function detailFull(r, anim) { return '<div class="tr-row">' + Trend.line([2, 1, 0].map(function (k) { var y = r.y[k]; return { y: YEARS[k], v: y && y.m != null ? y.m : null, ok: k === 0 || !!(y && sameAs115(r, k)) }; }), { title: "最低錄取分數", fmt: f2, anim: anim }) + Trend.bars([2, 1, 0].map(function (k) { return { y: YEARS[k], v: r.y[k] ? r.y[k].n : null }; }), anim, "近三年錄取人數") + "</div>" + Trend.fold(detail(r)); }   // 趨勢圖＋名額長條（trend.js，2026-11-30）；anim 只在剛展開時放
  function detail(r) {
    var t = '<div class="tw"><table class="dt"><thead><tr><th>學年度</th><th>採計科目與倍率</th><th>最低錄取分數</th><th>錄取人數<br>(含外加)</th><th>你的加權總分<br>(估算範圍)</th><th>差距</th></tr></thead><tbody>';
    r.y.forEach(function (y, k) {
      if (!y) { t += '<tr class="na"><td>' + YEARS[k] + '</td><td colspan="5">這一年沒有名稱相同的系組（可能是新設、改名、分組或停招）</td></tr>'; return; }
      var e = r.ev[k], same = k === 0 || sameAs115(r, k), mt = mineText(e);
      t += '<tr class="' + (e ? e.s : "") + '"><td>' + YEARS[k] + "</td><td>" + esc(weightText(y)) + (same ? "" : ' <em class="chg">與 115 不同</em>') + "</td>" +
        "<td>" + (y.m == null ? "無人錄取" : f2(y.m)) + "</td><td>" + y.n + "</td><td>" + mt[0] + "</td><td>" + mt[1] + "</td></tr>";
    });
    t += "</tbody></table></div>";
    var y0 = r.y[0], extra = "";
    var ck = chkText(y0);
    extra += "<p><b>115 年檢定標準：</b>" + (ck ? esc(ck) + "（沒有通過檢定，這個系組不會分發給你；學測各科標準用你自己的成績單對照，這裡只能判斷英聽）" : "沒有訂定學測或英聽檢定") + "</p>";
    extra += n6Html(r, true);
    if (y0.t && y0.t.length) extra += "<p><b>同分參酌順序：</b>" + esc(y0.t.map(function (i) { return SUBJ[i]; }).join(" → ")) + "（加權總分相同時，依序比各科 60 級分）</p>";
    var diff = [1, 2].filter(function (k) { return sameAs115(r, k) === false; });
    if (diff.length) extra += '<p class="chg-note"><b>注意：</b>' + diff.map(function (k) { return YEARS[k]; }).join("、") + " 年的採計科目或倍率和 115 年不同，那一年的分數不能直接和 115 年比。</p>";
    extra += '<p class="fine2">系組代碼（115 年）：' + esc(y0.c) + "。「最低錄取分數」是當年普通生最後一名的加權總分；各年分科難度不同，分數不能直接當成今年的門檻。</p>";
    var tgt = encodeURIComponent(r.school + " " + r.dept);
    var links = '<a class="lk" href="/placementtw-brand-demo/interview/?target=' + tgt + '">針對此系組模擬面試</a>';
    links += ' <button type="button" class="lk plain" data-report="' + esc(JSON.stringify({ tool: "fenfa", school: r.school, dept: r.dept, code: y0.c })) + '">回報資料有誤</button>';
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
  function renderGroups(gcnt, gall) {
    var h = '<button type="button" class="gchip" data-g="all" aria-pressed="' + String(!groupOn()) + '">全部學群 <i>' + gall + "</i></button>";
    T.groups.forEach(function (name, i) {
      var n = gcnt[i] || 0, on = !!state.groups[i];
      if (n === 0 && !on) return;
      h += '<button type="button" class="gchip" data-g="' + i + '" aria-pressed="' + String(on) + '">' + esc(name) + " <i>" + n + "</i></button>";
    });
    $("groups").innerHTML = h;
  }
  function render() {
    recompute();
    if (!anyScore()) state.tab = "all";  // 沒有成績時每個校系都沒有狀態，停在別的分頁會變 0 筆
    var all = visible().sort(cmp), cnt = { all: 0, safe: 0, mid: 0, risk: 0, fail: 0, unk: 0 }, gcnt = {}, gall = 0, tcnt = {}, tall = 0, rcnt = {}, rall = 0;
    rows.forEach(function (r) {
      if (state.school !== "" && r.sidx !== +state.school) return;
      if (!matchQ(r)) return;
      var ig = inGroup(r), it = inType(r), ir = inReg(r);
      if (it && ir) { gcnt[r.gidx] = (gcnt[r.gidx] || 0) + 1; gall++; }
      if (ig && ir) { tcnt[r.tidx] = (tcnt[r.tidx] || 0) + 1; tall++; }
      if (ig && it) { rcnt[r.ridx] = (rcnt[r.ridx] || 0) + 1; rall++; }
      if (!ig || !it || !ir) return;
      cnt.all++; var t = tabOf(r); if (cnt[t] != null) cnt[t]++;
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
    $("tabs").hidden = !has; if ($("lvLegend")) $("lvLegend").hidden = !has;
    var shown = all.slice(0, state.shown);
    $("list").innerHTML = shown.map(card).join("");
    $("empty").hidden = all.length > 0;
    $("empty").textContent = has ? "這個分類下沒有符合的系組。" : "沒有符合搜尋條件的系組。";
    var more = $("more"); more.hidden = all.length <= state.shown;
    more.textContent = "顯示更多（還有 " + (all.length - state.shown) + " 筆）";
    $("sum").textContent = has
      ? "共 " + all.length + " 個系組；其中保守 " + cnt.safe + " 個、適中 " + cnt.mid + " 個、冒險 " + cnt.risk + " 個、未達 " + cnt.fail + " 個、無法判定 " + cnt.unk + " 個（依目前的學校、學群、類型、地區與搜尋條件）。保守／適中／冒險是對照歷年最低錄取分數的餘裕，不是錄取機率。"
      : "共 " + all.length + " 個系組。輸入至少一科成績後，會顯示各系組的達標情況。";
    var bad = state.bad.length ? "成績格式不對：" + state.bad.join("、") + "（學測 15 級分要填 0–15，60 級分要填 0–60 的整數；這幾格先當作沒填）。" : "";
    $("err").textContent = bad; $("err").hidden = !bad;
  }

  /* ---------- 事件 ---------- */
  function readScores() {
    state.bad = []; state.v15 = {}; state.v60 = {}; state.fk = {};
    function rd(id, max, label, into, key) {
      var raw = $(id).value.trim();
      if (raw === "") return;
      var n = Number(raw);
      if (!/^\d{1,2}$/.test(raw) || n < 0 || n > max) { state.bad.push(label); return; }
      into[key] = n;
    }
    GSUB.forEach(function (si) {
      rd("g15-" + si, 15, SUBJ[si] + "（15 級分）", state.v15, si);
      rd("g60-" + si, 60, SUBJ[si] + "（60 級分）", state.v60, si);
    });
    FSUB.forEach(function (si) { rd("f-" + si, 60, SUBJ[si] + "（分科）", state.fk, si); });
    state.listen = $("listen").value;
  }
  var timer = null;
  function onScore() { readScores(); state.shown = PAGE; clearTimeout(timer); timer = setTimeout(render, 120); }
  function init() {
    var sch = $("school"), counts = {};
    rows.forEach(function (r) { counts[r.sidx] = (counts[r.sidx] || 0) + 1; });
    sch.innerHTML = '<option value="">全部學校（' + T.schools.length + " 所）</option>" + T.schools.map(function (s, i) { return '<option value="' + i + '">' + esc(s) + "（" + counts[i] + "）</option>"; }).join("");
    document.querySelectorAll("#score-form input, #listen").forEach(function (el) { el.addEventListener("input", onScore); el.addEventListener("change", onScore); });
    $("clear").addEventListener("click", function () { document.querySelectorAll("#score-form input").forEach(function (el) { el.value = ""; }); $("listen").value = ""; onScore(); });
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
      if (g === "all") state.groups = {}; else if (state.groups[g]) delete state.groups[g]; else state.groups[g] = true;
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
    $("meta").textContent = "收錄：" + YEARS.join("、") + " 學年度（共 " + T.counts["115"] + "／" + T.counts["114"] + "／" + T.counts["113"] + " 個系組），以 115 年系組為主；已加入 116 學年度簡章的校系分則（另有 " + T.y116.new + " 個 116 年新設或改名的系組沒有歷年分數，這一頁沒有列出，請查 116 簡章）";
    readScores(); render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.__fenfa = { evalYear: evalYear, rows: rows, state: state, val: val };
})();
