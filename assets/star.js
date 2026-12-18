/* 繁星推薦：輸入校排百分比與學測級分 → 先看有沒有通過各校系的學測、英聽檢定，
   再和「最後錄取者的校排百分比」（第一輪、第二輪取較寬鬆的那個）比較。
   所有計算都在瀏覽器裡完成，成績不會送出。保守／適中／冒險是歷年餘裕，不是錄取機率。 */
(function () {
  "use strict";
  var T = window.STAR, CFG = window.STAR_CFG || {};
  if (!T) return;
  var SUBJ = T.subj, YEARS = T.years, PAGE = 30;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fold = function (s) { return String(s).replace(/臺/g, "台").replace(/\s/g, "").toLowerCase(); };
  var r1d = function (x) { return Math.round(x * 10 + 1e-9) / 10; };
  var LISTEN = { A: 3, B: 2, C: 1, F: 0 };
  var STDN = { "頂": "頂標", "前": "前標", "均": "均標", "後": "後標", "底": "底標" };

  var state = { pct: null, lv: {}, sr: {}, listen: "", bad: [], q: "", school: "", groups: {}, types: {}, regions: {}, tab: "all", sort: "gap", shown: PAGE, open: {} };
  var rows = T.rows.map(function (r, i) {
    return { id: i, school: T.schools[r.s], sidx: r.s, gidx: r.g, tidx: T.sm[r.s][0], ridx: T.sm[r.s][1], dept: r.d, y: r.y, n6: r.n6, l6: r.l6, s6: r.s6, key: fold(T.schools[r.s] + r.d), ev: null, st: "none", lv: null, gap: null };
  });
  /* 116 才有的校系（新設或改名）：y 全空，只顯示 116 分則、不算落點 */
  var fresh = (T.fresh || []).map(function (r, i) {
    return { id: rows.length + i, school: T.schools[r.s], sidx: r.s, gidx: r.g, tidx: T.sm[r.s][0], ridx: T.sm[r.s][1], dept: r.d, y: [null, null, null], n6: r.n6, s6: r.s6, key: fold(T.schools[r.s] + r.d), ev: null, st: "none", lv: null, gap: null };
  });
  var rows115 = rows;
  var fav = window.TveFav("ptw_star_fav_v1", rows.concat(fresh), function (r) { return r.school + "|" + r.dept; }, function (r) { var y = r.y[0]; return "<b>" + esc(r.school) + " " + esc(r.dept) + "</b><br>115 年名額 " + (y && y.q != null ? y.q : "—"); }, function () { render(); });
  rows = rows.concat(fresh);
  var present = { types: {}, regions: {} };
  rows.forEach(function (r) { present.types[r.tidx] = true; present.regions[r.ridx] = true; });

  /* 最後錄取者的校排：第一輪、第二輪都有人錄取時取較寬鬆（數字較大）的；沒有人錄取就是 null */
  function cutOf(y) {
    if (!y) return null;
    var a = [];
    if (y.a1 && y.a1[0] > 0 && y.a1[1] != null) a.push(y.a1[1]);
    if (y.a2 && y.a2[0] > 0 && y.a2[1] != null) a.push(y.a2[1]);
    return a.length ? Math.max.apply(null, a) : null;
  }
  function evalYear(y, u) {
    if (!y) return null;
    var c = cutOf(y);
    if (c == null) return { s: "none" };
    var gap = r1d(c - u);
    return { s: u <= c + 1e-9 ? "pass" : "fail", cut: c, gap: gap };
  }
  /* 學測、英聽檢定（以 115 年為準）：回傳 {fail:[], miss:[]} */
  function chkEval(y) {
    var fail = [], miss = [], isM = function (k) { return /^數學/.test(SUBJ[k[0]]); }, ms = (y.k || []).filter(isM);
    /* 簡章：同時訂數學A、數學B檢定時，只要通過其中一科 */
    var either = ms.length === 2;
    if (either) {
      var seen = ms.filter(function (k) { return state.lv[k[0]] != null; });
      if (!seen.some(function (k) { return state.lv[k[0]] >= k[1]; })) {
        if (seen.length === 2) fail.push("數學A、數學B都未達（通過其中一科即可）");
        else ms.forEach(function (k) { if (state.lv[k[0]] == null) miss.push(SUBJ[k[0]]); });
      }
    }
    (y.k || []).forEach(function (k) {
      if (either && isM(k)) return;
      var v = state.lv[k[0]];
      if (v == null) miss.push(SUBJ[k[0]]);
      else if (v < k[1]) fail.push(SUBJ[k[0]] + "未達" + k[1] + "級");
    });
    if (y.l) {
      if (state.listen === "") miss.push("英聽");
      else if (LISTEN[state.listen] < LISTEN[y.l]) fail.push("英聽未達" + y.l + "級");
    }
    return { fail: fail, miss: miss };
  }
  function chkText(y) {
    var a = (y.k || []).map(function (k) { return SUBJ[k[0]] + STDN[k[2]] + k[1]; });
    if (y.l) a.push("英聽" + y.l + "級");
    return a.join("、");
  }
  function anyInput() { return state.pct != null || Object.keys(state.lv).length > 0 || state.listen !== ""; }

  function recompute() {
    var has = anyInput(), u = state.pct;
    rows.forEach(function (r) {
      r.lv = null; r.gap = null; r.chk = null; r.pass = 0; r.avail = 0;
      r.ev = r.y.map(function (y) { return (u == null) ? null : evalYear(y, u); });
      r.ev.forEach(function (x) { if (x && (x.s === "pass" || x.s === "fail")) { r.avail++; if (x.s === "pass") r.pass++; } });
      var y0 = r.y[0], neutral = function () { r.ev = r.y.map(function () { return null; }); r.pass = 0; r.avail = 0; };
      if (!has) { r.st = "none"; return; }
      if (!y0) { r.st = "new116"; return; }
      if (y0.sh) { r.st = "shu"; neutral(); return; }
      r.chk = chkEval(y0);
      if (r.chk.fail.length) { r.st = "chk"; neutral(); return; }
      if (r.chk.miss.length) { r.st = "missing"; neutral(); return; }
      if (u == null) { r.st = "nopct"; return; }
      var e = r.ev[0];
      if (e.s === "none") { r.st = "noadm"; return; }
      r.gap = e.gap;
      if (e.s === "pass") {
        r.st = "pass";
        /* 保守：115 年比最後錄取者好 20% 以上（校排數字 ≤ 0.8 倍），而且有資料的年份全都在標準內；其餘為適中 */
        r.lv = (u <= 0.8 * e.cut + 1e-9 && r.pass === r.avail) ? "safe" : "mid";
      } else if (u <= Math.max(e.cut * 1.25, e.cut + 2) + 1e-9 || r.pass > 0) { r.st = "near"; r.lv = "risk"; }
      else r.st = "fail";
    });
  }
  var TABOF = { chk: "fail", new116: "unk", shu: "unk", missing: "unk", noadm: "unk", nopct: "unk" };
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
    var s = state.sort, ca = cutOf(a.y[0]), cb = cutOf(b.y[0]);
    if (s === "gap") {
      var ga = a.gap == null ? -1e9 : a.gap, gb = b.gap == null ? -1e9 : b.gap;
      if (ga !== gb) return gb - ga;
    } else if (s === "quota") {
      var qa = a.y[0] ? a.y[0].q : a.s6.q, qb = b.y[0] ? b.y[0].q : b.s6.q;
      if (qa !== qb) return qb - qa;
    } else if (s === "cut") {
      if ((ca == null ? 1e9 : ca) !== (cb == null ? 1e9 : cb)) return (ca == null ? 1e9 : ca) - (cb == null ? 1e9 : cb);
    } else if (s === "cutdesc") {
      if ((cb == null ? -1 : cb) !== (ca == null ? -1 : ca)) return (cb == null ? -1 : cb) - (ca == null ? -1 : ca);
    }
    return a.sidx - b.sidx || a.id - b.id;  // 新系排在同校後面
  }

  /* ---------- 呈現 ---------- */
  var PILL = {
    pass: ["good", "115 在標準內"], near: ["warn", "邊緣"], fail: ["bad", "115 未達"], chk: ["bad", "檢定未通過"],
    missing: ["unknown", "分數未填齊"], new116: ["unknown", "無歷年資料"], shu: ["unknown", "需術科考試"], noadm: ["unknown", "115 年無人錄取"], nopct: ["unknown", "請輸入校排"], none: ["unknown", "尚未輸入成績"]
  };
  function gapText(g) { return (g >= 0 ? "+" : "−") + Math.abs(g).toFixed(1) + "%"; }
  function pctText(x) { return x == null ? "—" : (Math.round(x * 10) / 10) + "%"; }
  function roundTxt(y) {
    var a = [];
    if (y.a1 && y.a1[0] > 0) a.push("一輪 " + y.a1[0] + " 人" + (y.a1[1] != null ? " " + pctText(y.a1[1]) : ""));
    if (y.a2 && y.a2[0] > 0) a.push("二輪 " + y.a2[0] + " 人" + (y.a2[1] != null ? " " + pctText(y.a2[1]) : ""));
    return a.join("／");
  }
  function yearCell(r, k) {
    var y = r.y[k], yr = YEARS[k];
    if (!y) return '<div class="yr na"><span class="yr-y">' + yr + '</span><span class="yr-m">—</span><span class="yr-s">無對應校系</span></div>';
    var e = r.ev[k], c = cutOf(y), cls = "yr", lab = "最後錄取校排";
    if (e && e.s === "pass") { cls += " ok"; lab = "在標準內 " + gapText(e.gap); }
    else if (e && e.s === "fail") { cls += " no"; lab = "未達 " + gapText(e.gap); }
    if (c == null) lab = "該年無人錄取";
    var thin = (y.a != null && y.a <= 1 && c != null) ? ' <span class="thin">僅 ' + y.a + ' 人</span>' : "";
    return '<div class="' + cls + '"><span class="yr-y">' + yr + '</span><span class="yr-m">' + pctText(c) + '</span><span class="yr-s">' + lab + thin + '</span><span class="yr-r">' + esc(roundTxt(y) || "—") + "</span></div>";
  }
  function ordText(y) {
    var o = y.o || [];
    if (!o.length) return "";
    return o.map(function (x, i) { return i === 0 ? "校排" : x.replace(/^學測/, "學測 ").replace(/學業$/, " 校排"); }).join(" → ");
  }
  /* 總校排和 115 年最後錄取者落在同一個整數百分比（例如最後錄取 4%，你是 3.1–4%）時，提醒接下來比哪幾項、你的成績多少。
     官方沒有公布最後錄取者在這些項目的成績，所以只提醒、不改變判斷。 */
  var SC = { "國": 0, "英": 1, "數A": 2, "數B": 3, "社": 4, "自": 5 };
  function mineOf(item) {
    var m = /^學測((?:數A|數B|國|英|社|自)+)$/.exec(item.replace(/^學測(國|英)文$/, "學測$1").replace(/^學測社會$/, "學測社").replace(/^學測自然$/, "學測自").replace(/^學測數學([AB])$/, "學測數$1"));
    if (m) {
      var ks = m[1].match(/數A|數B|國|英|社|自/g), sum = 0;
      for (var i = 0; i < ks.length; i++) { var v = state.lv[SC[ks[i]]]; if (v == null) return "你還沒填"; sum += v; }
      return "你的 " + sum + " 級";
    }
    m = /^(.+)學業$/.exec(item);
    if (m && m[1] !== "在校") return state.sr[m[1]] != null ? "你的 " + state.sr[m[1]] + "%" : "還沒填，可在上方「各學科校排」填寫";
    return "";
  }
  function tieHtml(r, full) {
    if (!r.y[0]) return "";
    var e = r.ev && r.ev[0], o = (r.y[0].o || []).slice(1, 4);
    if (r.st !== "pass" || !e || state.pct == null || !o.length || !(state.pct > e.cut - 1 + 1e-9 && state.pct <= e.cut + 1e-9)) return "";
    var next = o.map(function (x) { var m = mineOf(x); return x.replace(/^學測/, "學測 ").replace(/學業$/, " 校排") + (m ? "（" + m + "）" : ""); }).join(" → ");
    var t = "你的校排和 115 年最後錄取者都在 " + pctText(e.cut) + " 附近：如果正式換算後剛好相同，接下來比 " + next + "。";
    return full ? "<p><b>同分時：</b>" + esc(t) + "官方沒有公布最後錄取者在這些項目的成績，所以這裡只提醒、不改變判斷。</p>" : '<p class="tc-tie">' + esc(t) + "</p>";
  }
  /* 116 學年度學測參採科目（預告，只有科目、沒有門檻）；不參與計算 */
  function n6Html(r, full) {
    var n = r.n6, S = T.y116.subj;
    if (!n) return full ? "<p><b>116 學年度：</b>甄選會公布的 116 年預告裡沒有名稱相同的校系（可能停招、改名或分組），請以 116 年簡章為準。</p>" : '<p class="tc-116">116 預告未列出這個校系（可能停招、改名或分組）</p>';
    var s = n.s.length ? n.s.map(function (i) { return S[i]; }).join("、") : "不採學測科目";
    /* 116 英聽檢定（甄選會已公布；名單不含 116 新增校系，所以只對 116 仍招生的校系下結論） */
    var l = r.l6, lis = "", lisFull = "";
    if (l && l[0]) {
      var low = state.listen !== "" && LISTEN[state.listen] < LISTEN[l[0]];
      lis = "・英聽 " + l[0] + " 級" + (l[1] ? ' <em class="chg">與 115 不同</em>' : "") + (low ? ' <em class="warn116">你的英聽未達 116 標準</em>' : "");
      lisFull = "116 年英聽檢定 " + l[0] + " 級" + (l[1] ? "（和 115 年不同）" : "") + (low ? "，你填的英聽等級不夠" : "") + "。";
    } else if (l && l[1]) { lis = '・<em class="chg">116 不檢定英聽</em>'; lisFull = "116 年取消英聽檢定。"; }
    if (!full) return '<p class="tc-116">116 學測參採：' + esc(s) + (n.c ? ' <em class="chg">與 115 不同</em>' : "") + lis + "</p>";
    return "<p><b>116 年學測參採科目（檢定與比序）：</b>" + esc(s) + (!r.y[0] ? "" : n.c ? '。<em class="chg">和 115 年用到的科目不同</em>，準備時以 116 年為準' : "。和 115 年相同") +
      "。" + (lisFull ? " " + esc(lisFull) : "") + "</p>";
  }
  /* 116 校系分則（站長手動存檔整理，有的校系才有）；不參與計算，因為標準對應的級分要等 116 學測放榜 */
  function s6Chk(r) {
    return r.s6.k.length ? r.s6.k.map(function (x) { return T.y116.subj[x[0]] + x[1]; }).join("、") : "沒有學測檢定";
  }
  /* 116 全校校排門檻（官方，全校同一標準）：不符合就不能報名；和其他 116 規定一樣只提醒，不改變依 115 年算出的標示 */
  function s6Pct(r) {
    var p = T.sp[r.sidx];
    if (p == null) return "";
    return "校排門檻前 " + p + "%" + (state.pct != null && state.pct > p + 1e-9 ? ' <em class="warn116">你的校排未達 116 門檻，不能報名</em>' : "");
  }
  /* 115 按主修樂器分列、116 合併成一個校系的音樂系：名額寫全系與這個主修各收幾名 */
  function s6Quota(r) {
    var mi = r.s6.mi;
    if (r.s6.gm) return "116 各組合併為「" + esc(r.s6.gm) + "」（全系名額 " + r.s6.q + "），115 各組的錄取校排只能參考";
    if (!mi) return "名額 " + r.s6.q;
    return "116 合併為一個校系（全系名額 " + r.s6.q + "）" + (mi[1] ? "，主修" + esc(mi[0]) + " " + mi[1] + " 名" : '，<em class="chg">116 不招收主修' + esc(mi[0]) + "</em>");
  }
  function s6Line(r) {
    if (!r.s6) return "";
    return '<p class="tc-116">116 檢定：' + esc(s6Chk(r)) + "・" + s6Quota(r) + "・" + s6Pct(r) + (r.s6.l ? "・英聽 " + esc(r.s6.l) + " 級" : "") + (r.s6.ch ? ' <em class="chg">檢定與 115 不同</em>' : "") + "</p>";
  }
  function s6Html(r) {
    if (!r.s6) return "";
    var df = r.s6.df || [];
    return '<div class="s6"><p><b>116 年校系分則（代碼 ' + esc(r.s6.c) + "）</b></p>" +
      "<p><b>檢定：</b>" + esc(s6Chk(r)) + (r.y[0] ? "（這裡不含英聽；標準對應的級分要等 116 學測放榜才知道，所以上面的落點仍用 115 年計算）" : (r.s6.l ? "；英聽 " + esc(r.s6.l) + " 級" : "") + "（標準對應的級分要等 116 學測放榜才知道）") + "</p>" +
      "<p><b>招生名額：</b>" + s6Quota(r) + "　<b>全校校排標準：</b>" + s6Pct(r) + "</p>" +
      (!r.y[0] ? "" : df.length ? '<p><b>和 115 年不同：</b><em class="chg">' + esc(df.join("；")) + "</em></p>" : "<p>檢定與招生名額和 115 年相同。</p>") +
      '<div data-s6="' + esc(r.s6.c) + '"><p class="fine2">載入 116 分則…<span class="nb-bar" aria-hidden="true"></span></p></div></div>';
  }
  function txtBr(s) { return esc(s).split("\n").join("<br>"); }
  function s6More(o) {
    var t = "<p><b>分發比序（116 年）：</b>" + esc(o.items.join(" → ")) + "</p>" +
      "<p><b>可填志願數：</b>" + o.pick + "<b>　外加名額：</b>" + (o.ext || "無") + (o.ext ? "（可填志願數 " + o.ext_pick + "）" : "") + "</p>";
    if (o.tech) t += "<p><b>術科：</b>" + esc(o.tech_note.split("\n")[0]) + (o.tech.some(function (x) { return x[1] !== "--"; }) ? "。檢定：" + esc(o.tech.filter(function (x) { return x[1] !== "--"; }).map(function (x) { return x[0] + x[1].replace("◎", "（按主修樂器分別檢定）"); }).join("、")) : "") + "</p>";
    if (o.major) t += "<p><b>主修名額：</b>" + esc(o.major.map(function (x) { return x[0] + " " + x[1] + " 名" + (x[2] !== "--" ? "（外加 " + x[2] + "）" : ""); }).join("、")) + "</p>";
    if (o.s8) t += "<p><b>第二階段甄試：</b>" + esc(o.s8.exam.map(function (x) { return x[0] + " " + x[1]; }).join("、")) + "；預計甄試 " + o.s8.plan + " 人；甄試費 " + esc(o.s8.fee) + " 元；通知 " + esc(o.s8.notify) + "<br>" + txtBr(o.s8.date) + "</p><p><b>甄試說明：</b>" + txtBr(o.s8.desc) + "</p>";
    return t + (o.note ? "<p><b>備註：</b>" + txtBr(o.note) + "</p>" : "");
  }
  var s6Cache = {};
  function fillS6(root) {
    root.querySelectorAll("[data-s6]").forEach(function (el) {
      var c = el.getAttribute("data-s6"), sc = c.slice(0, 3);
      if (!s6Cache[sc]) s6Cache[sc] = fetch("/placementtw-brand-demo/assets/star116/" + sc + ".json" + (CFG.v || "")).then(function (x) { if (!x.ok) throw new Error("HTTP " + x.status); return x.json(); });
      el.removeAttribute("data-s6");
      s6Cache[sc].then(function (d) { el.innerHTML = s6More(d[c]); }).catch(function () { delete s6Cache[sc]; el.innerHTML = '<p class="fine2">116 分則載入失敗，請收合後再開一次。</p>'; });
    });
  }
  /* 卡片和個申同一種排法（2026-11-30）：三年分數格移到「看詳細資料」，卡片上用一行列出三年 */
  function yrLine(r) {
    return '<p class="tc-yl">最後錄取校排：' + [0, 1, 2].map(function (k) {
      var y = r.y[k], c = y ? cutOf(y) : null;
      return YEARS[k] + " 年 <b>" + (!y ? "—" : c == null ? "無人錄取" : pctText(c)) + "</b>";
    }).join("・") + "</p>";
  }
  function card(r) {
    var y0 = r.y[0], p = PILL[r.st], ptxt = p[1], pcls = p[0];
    if (r.st === "pass" || r.st === "near") { ptxt = LVTXT[r.lv] + "・115 " + gapText(r.gap); pcls = r.lv === "safe" ? "good" : r.lv === "mid" ? "soft" : "warn"; }
    else if (r.st === "fail") ptxt = "未達・115 " + gapText(r.gap);
    var three = (r.avail < 2 || r.st === "none" || r.st === "missing" || r.st === "shu" || r.st === "noadm" || r.st === "nopct" || r.st === "chk") ? "" : '<span class="three" title="有資料的年份中，你的校排在最後錄取者之內的年數">' + r.pass + "/" + r.avail + " 年在標準內</span>";
    var miss = "";
    if (r.st === "missing") miss = '<p class="miss">尚未填：' + esc(r.chk.miss.join("、")) + "（這個校系有檢定）</p>";
    if (r.st === "shu") miss = '<p class="miss">這個校系要考術科，本頁不計算。</p>';
    if (r.st === "chk") miss = '<p class="miss">沒有通過檢定：' + esc(r.chk.fail.join("、")) + "。不符合檢定就不會被錄取。</p>";
    var ck = y0 ? chkText(y0) : "", open = !!state.open[r.id];
    var quota = '<span class="tc-q">115年名額 <br>' + (y0 && y0.q != null ? y0.q : "—") + "</span>";
    return '<article class="tc tc-r st-' + r.st + (r.lv ? " lv-" + r.lv : "") + (open ? " open" : "") + '" data-id="' + r.id + '">' +
      '<div class="tc-top"><div class="tc-name"><span class="tc-school">' + esc(r.school) + ' ・ <span class="tc-g">' + esc(T.groups[r.gidx]) + '</span></span><h3>' + esc(r.dept) + "</h3>" +
      (!y0 ? '<p class="tc-sub">' + (r.s6.mi ? "116 年新招收的主修，113–115 年沒有這個主修的資料" : "116 年新設、改名或重新分組的校系，113–115 年查無同名資料") + "，所以不判斷落點。</p>" + n6Html(r) + s6Line(r) :
      yrLine(r) + '<p class="tc-sub">115 年錄取 ' + (y0.a == null ? "—" : y0.a) + " 人" + (gapOf(y0) ? '<span class="tc-gap" title="繁星沒招滿的名額會流到個人申請">（缺額 ' + gapOf(y0) + "，流到個人申請）</span>" : "") + (y0.sc ? "（第八類學群：通過篩選後還要面試）" : "") + "</p>" +
      (ck ? '<p class="tc-chk">115 年檢定：' + esc(ck) + "</p>" : '<p class="tc-chk">115 年沒有學測檢定</p>') + n6Html(r) + s6Line(r) +
      (y0.o && y0.o.length ? '<p class="tc-ord">比序：' + esc(ordText(y0)) + "</p>" : "") + tieHtml(r) + miss) + "</div>" +
      '<div class="tc-side">' + fav.star(r) + quota + '<div class="tc-tags"><span class="pill ' + pcls + '">' + esc(ptxt) + "</span>" + three + "</div></div></div>" +
      '<button type="button" class="tc-more" aria-expanded="' + open + '" data-act="more">' + (open ? "收合詳細資料" : "看詳細資料") + "</button>" +
      '<div class="tc-detail"' + (open ? "" : " hidden") + ">" + (open ? detailFull(r) : "") + "</div></article>";
  }
  function numTxt(x) { return x == null ? "—" : x; }
  function gapOf(y) { return y && y.q != null && y.a != null && y.a < y.q ? y.q - y.a : 0; }   // 繁星缺額＝招生名額－錄取人數（流到個人申請）
  function detailFull(r, anim) { return (r.y[0] ? '<div class="tr-row">' + Trend.line([2, 1, 0].map(function (k) { var y = r.y[k]; return { y: YEARS[k], v: y ? cutOf(y) : null, ok: true }; }), { title: "最後錄取校排百分比（越小越難）", fmt: pctText, anim: anim, flip: true, note: "圖上下顛倒：越往上代表校排百分比越小、越難。" }) + Trend.bars([2, 1, 0].map(function (k) { return { y: YEARS[k], v: r.y[k] ? r.y[k].q : null }; }), anim) + "</div>" : "") + Trend.fold(detail(r)); }   // 趨勢圖＋名額長條（trend.js，2026-11-30）；anim 只在剛展開時放
  function detail(r) {
    if (!r.y[0]) return "<p>" + (r.s6.mi ? "這是 116 年新招收的主修，113–115 年沒有這個主修的資料" : "這個校系是 116 年新設、改名或重新分組，113–115 年查無同名資料") + "，沒有歷年錄取校排可以比較。</p>" + n6Html(r, true) + s6Html(r) + detailLinks(r);
    var t = '<div class="tw"><table class="dt"><thead><tr><th>學年度</th><th>招生<br>名額</th><th>錄取<br>人數</th><th>第一輪<br>人數／最後校排</th><th>第二輪<br>人數／最後校排</th><th>你的校排<br>與較寬鬆者的差距</th></tr></thead><tbody>';
    r.y.forEach(function (y, k) {
      if (!y) { t += '<tr class="na"><td>' + YEARS[k] + '</td><td colspan="5">這一年沒有名稱相同的校系（可能是新設、改名、分組或停招）</td></tr>'; return; }
      var e = r.ev[k], g = e && e.s !== "none" ? gapText(e.gap) : "—";
      t += "<tr><td>" + YEARS[k] + "</td><td>" + numTxt(y.q) + "</td><td>" + numTxt(y.a) + (gapOf(y) ? '<br><span class="tc-gap">缺額 ' + gapOf(y) + "</span>" : "") + "</td>" +
        "<td>" + (y.a1 && y.a1[0] > 0 ? y.a1[0] + "／" + pctText(y.a1[1]) : "—") + "</td>" +
        "<td>" + (y.a2 && y.a2[0] > 0 ? y.a2[0] + "／" + pctText(y.a2[1]) : "—") + "</td><td>" + g + "</td></tr>";
    });
    t += "</tbody></table></div>";
    var y0 = r.y[0], extra = "";
    var ck = chkText(y0);
    extra += "<p><b>115 年檢定標準：</b>" + (ck ? esc(ck) + ((y0.k || []).filter(function (k) { return /^數學/.test(SUBJ[k[0]]); }).length === 2 ? "（數學A、數學B通過其中一科即可；" : "（") + "沒通過檢定就不會被錄取）" : "沒有訂定學測或英聽檢定") + "</p>";
    extra += n6Html(r, true) + s6Html(r);
    if (y0.o && y0.o.length) extra += "<p><b>分發比序（115 年）：</b>" + esc(ordText(y0)) + "。先比校排；校排相同再依序比後面的項目，所以最後錄取者的後面項目，可能比表上的標準低。</p>";
    extra += tieHtml(r, true);
    if (y0.sc) extra += "<p><b>第八類學群：</b>這裡的「錄取」是通過篩選、取得第二階段的資格，通過後還要面試。</p>";
    extra += '<p class="fine2">校系代碼（115 年）：' + esc(y0.c) + "。「最後錄取校排」是當年最後被錄取的人的在校學業成績全校排名百分比；第一、二輪都有人錄取時，比較時取數字較大（較寬鬆）的那個。校排以學校提供的全校排名百分比為準，各年報名人數與錄取名額不同，也要看各高中推薦的名額，不能直接當成今年的門檻。</p>";
    return t + extra + detailLinks(r);
  }
  function detailLinks(r) {
    var y0 = r.y[0], tgt = encodeURIComponent(r.school + " " + r.dept);
    var links = '<a class="lk" href="/placementtw-brand-demo/interview/?target=' + tgt + '">針對此校系模擬面試</a>';
    links += ' <button type="button" class="lk plain" data-report="' + esc(JSON.stringify({ tool: "star", school: r.school, dept: r.dept, code: y0 ? y0.c : r.s6.c })) + '">回報資料有誤</button>';
    return '<div class="lks">' + links + "</div>";
  }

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
    if (!anyInput()) state.tab = "all";  // 沒有成績時每個校系都沒有狀態，停在別的分頁會變 0 筆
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
    var has = anyInput();
    $("tabs").hidden = !has; if ($("lvLegend")) $("lvLegend").hidden = !has;
    var shown = all.slice(0, state.shown);
    $("list").innerHTML = shown.map(card).join("");
    fillS6($("list"));
    $("empty").hidden = all.length > 0;
    $("empty").textContent = has ? "這個分類下沒有符合的校系。" : "沒有符合搜尋條件的校系。";
    var more = $("more"); more.hidden = all.length <= state.shown;
    more.textContent = "顯示更多（還有 " + (all.length - state.shown) + " 筆）";
    $("sum").textContent = has
      ? "共 " + all.length + " 個校系；其中保守 " + cnt.safe + " 個、適中 " + cnt.mid + " 個、冒險 " + cnt.risk + " 個、未達 " + cnt.fail + " 個、無法判定 " + cnt.unk + " 個（依目前的學校、學群、類型、地區與搜尋條件）。保守／適中／冒險是對照歷年最後錄取校排的餘裕，不是錄取機率。"
      : "共 " + all.length + " 個校系。輸入校排百分比與學測級分後，會顯示各校系的檢定與歷年對照。";
    var bad = state.bad.length ? "格式不對：" + state.bad.join("、") + "（校排要填 0.1–100 的數字，學測級分要填 0–15 的整數；這幾格先當作沒填）。" : "";
    $("err").textContent = bad; $("err").hidden = !bad;
  }

  /* ---------- 事件 ---------- */
  function readScores() {
    state.bad = []; state.lv = {}; state.sr = {}; state.pct = null;
    var raw = $("pct").value.trim().replace(/%$/, "");
    if (raw !== "") {
      var n = Number(raw);
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(raw) || n < 0.1 || n > 100) state.bad.push("校排百分比");
      else state.pct = n;
    }
    SUBJ.forEach(function (s, si) {
      var v = $("g-" + si).value.trim();
      if (v === "") return;
      var k = Number(v);
      if (!/^\d{1,2}$/.test(v) || k < 0 || k > 15) { state.bad.push(s + "（級分）"); return; }
      state.lv[si] = k;
    });
    (T.sr || []).forEach(function (n, i) {
      var v = $("sr-" + i).value.trim().replace(/%$/, "");
      if (v === "") return;
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(v) || +v < 0.1 || +v > 100) { state.bad.push(n + "校排"); return; }
      state.sr[n] = +v;
    });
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
      d.hidden = !state.open[id]; d.innerHTML = state.open[id] ? detailFull(r, true) : ""; if (state.open[id]) Trend.play(d); fillS6(d);
      art.classList.toggle("open", !!state.open[id]);
      b.setAttribute("aria-expanded", String(!!state.open[id]));
      b.textContent = state.open[id] ? "收合詳細資料" : "看詳細資料";
    });
    $("meta").textContent = "收錄：" + YEARS.join("、") + " 學年度（共 " + T.counts["115"] + "／" + T.counts["114"] + "／" + T.counts["113"] + " 個校系），以 115 年校系為主；已加入 116 年學測參採科目預告與 116 校系分則（其中 " + T.fresh.length + " 個是 116 年新設、改名或重新分組，沒有歷年資料）";
    readScores(); render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.__star = { evalYear: evalYear, cutOf: cutOf, rows: rows115, fresh: fresh, state: state, tieHtml: tieHtml };
})();
