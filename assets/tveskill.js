/* 統測區：四技二專技優甄審（有技能競賽得獎或技術士證的高職生）115 校系查詢。
   技優甄審沒有公布各校系的錄取標準，所以這頁只查校系、名額、甄審方式與日期，不做落點、不收成績。
   資料：115「校系科(組)、學程資料檔」Excel（build/tools_tve/parse_skill.py，和簡章分則逐列核對）。 */
(function () {
  "use strict";
  var T = window.TSKILL;
  if (!T) return;
  var PAGE = 30;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fold = function (s) { return String(s).replace(/臺/g, "台").replace(/\s/g, "").toLowerCase(); };
  // 一列：[志願代碼, 學校索引, 類別索引, 系名, 名額, 甄審費, [[評分項目, 占比]], [同分參酌], 備審上傳截止, 指定項目甄審日期, 公告正備取]
  var rows = T.rows.map(function (x, i) {
    return { id: i, code: x[0], sidx: x[1], school: T.schools[x[1]], cidx: x[2], cat: T.cats[x[2]], dept: x[3], q: x[4], fee: x[5], items: x[6], tie: x[7], up: x[8], exam: x[9], res: x[10],
      tidx: T.sm[x[1]][0], ridx: T.sm[x[1]][1], key: fold(T.schools[x[1]] + x[3]) };
  });
  var state = { cat: "", q: "", school: "", type: "", region: "", sort: "code", shown: PAGE };
  var fav = window.TveFav("ptw_tskill_v1", rows, function (r) { return r.code; }, function (r) {
    return "<b>" + esc(r.school) + " " + esc(r.dept) + "</b><br>" + esc(r.cat) + "類　・　名額 " + r.q + "　・　備審上傳截止 " + esc(r.up || "—") + (r.exam ? "　・　面試等 " + esc(r.exam) : "");
  }, function () { render(); });

  function opt(el, first, list) { el.innerHTML = '<option value="">' + first + "</option>" + list.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + "</option>"; }).join(""); }
  function match(r) {
    if (state.cat !== "" && r.cidx !== +state.cat) return false;
    if (state.school !== "" && r.sidx !== +state.school) return false;
    if (state.type !== "" && r.tidx !== +state.type) return false;
    if (state.region !== "" && r.ridx !== +state.region) return false;
    if (state.q) { var ws = state.q.split(/\s+/).map(fold).filter(Boolean); if (!ws.every(function (w) { return qHit(r.key, w); })) return false; }
    return true;
  }
  var itemText = function (r) { return r.items.map(function (it) { return it[0].replace("學習歷程備審資料審查", "備審資料") + " " + it[1] + "%"; }).join("＋"); };
  function card(r) {
    var lim = T.lim[r.sidx];
    return '<article class="tc"><div class="tc-top"><div class="tc-name"><span class="tc-school">' + esc(r.school) + "</span><h3>" + esc(r.dept) + "</h3></div></div>" +
      '<p class="tc-sub">' + (state.cat === "" ? esc(r.cat) + "類　・　" : "") + "招生名額 " + r.q + "　・　" + esc(itemText(r)) + "　・　志願代碼 " + esc(r.code) + "</p>" +
      '<details class="howto sk-more"><summary>甄審費、日期與同分參酌</summary><ul>' +
      "<li>甄審費：" + (r.fee != null ? r.fee + " 元" : "—") + "</li>" +
      "<li>備審資料上傳與繳費截止：" + esc(r.up || "—") + "</li>" +
      (r.exam ? "<li>指定項目甄審（面試等）日期：" + esc(r.exam) + "</li>" : "") +
      "<li>公告正（備）取名單：" + esc(r.res || "—") + "</li>" +
      "<li>同分參酌順序：" + (r.tie.length ? esc(r.tie.join(" → ")) : "—") + "</li>" +
      "<li>" + esc(r.school) + "：同一校最多報 " + lim + " 個校系</li></ul></details>" + '<div class="tc-acts">' + fav.btn(r) + "</div></article>";
  }
  function render() {
    var list = rows.filter(match);
    if (state.sort === "quota") list.sort(function (a, b) { return b.q - a.q || (a.code < b.code ? -1 : 1); });
    var q = list.reduce(function (t, r) { return t + r.q; }, 0);
    $("sum").textContent = "共 " + list.length + " 個校系、名額 " + q + " 名" + (list.length === rows.length ? "" : "（全部 " + rows.length + " 個校系、" + T.total + " 名）");
    $("list").innerHTML = list.slice(0, state.shown).map(card).join("");
    $("empty").hidden = list.length > 0;
    $("empty").textContent = "沒有符合條件的校系。";
    var left = list.length - state.shown;
    $("more").hidden = left <= 0;
    $("more").textContent = "顯示更多（還有 " + left + " 筆）";
  }

  opt($("cat"), "全部招生類別", T.cats.map(function (c, i) { return [String(i), c + "類"]; }));
  opt($("school"), "全部學校", T.schools.map(function (s, i) { return [String(i), s]; }));
  opt($("type"), "全部類型", T.types.map(function (s, i) { return [String(i), s]; }).filter(function (o) { return rows.some(function (r) { return r.tidx === +o[0]; }); }));
  opt($("region"), "全部地區", T.regions.map(function (s, i) { return [String(i), s]; }).filter(function (o) { return rows.some(function (r) { return r.ridx === +o[0]; }); }));
  $("meta").textContent = T.year + " 學年度：" + T.schools.length + " 校、" + rows.length + " 個校系、招生名額 " + T.total + " 名（校系資料檔，和簡章分則核對過）";
  ["cat", "school", "type", "region", "sort"].forEach(function (id) { $(id).addEventListener("change", function (e) { state[id] = e.target.value; state.shown = PAGE; render(); }); });
  $("q").addEventListener("input", function (e) { state.q = e.target.value; state.shown = PAGE; render(); });
  $("more").addEventListener("click", function () { state.shown += PAGE; render(); });
  render();
  window.__tskill = { rows: rows, state: state };
})();
