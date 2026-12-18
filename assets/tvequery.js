/* 統測區：技優保送、特殊選才的校系查詢（兩頁共用）。資料在 window.TQUERY（tve_build.py 的 query_data）；
   頁面上 #cat 的第一個選項文字由 data-all 指定（例如「全部招生類別」「全部組別」）。
   這兩個管道都沒有公布各校系的錄取標準，所以只查校系、名額與條件，不做落點、不收成績。 */
(function () {
  "use strict";
  var T = window.TQUERY;
  if (!T) return;
  var PAGE = 30;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fold = function (s) { return String(s).replace(/臺/g, "台").replace(/\s/g, "").toLowerCase(); };
  var rows = T.rows.map(function (x, i) {
    return { id: i, code: x[0], sidx: x[1], school: T.schools[x[1]], cidx: x[2], cat: T.cats[x[2]], dept: x[3], q: x[4], sub: x[5], detail: x[6],
      tidx: T.sm[x[1]][0], ridx: T.sm[x[1]][1], key: fold(T.schools[x[1]] + x[3]) };
  });
  var state = { cat: "", q: "", school: "", type: "", region: "", sort: "code", shown: PAGE };
  var dOf = function (r, k) { var d = r.detail.filter(function (x) { return x[0] === k; })[0]; return d ? d[1] : ""; };
  var fav = window.TveFav($("fav").getAttribute("data-key"), rows, function (r) { return r.cat + "|" + r.code; }, function (r) {
    var up = dOf(r, "繳費與備審資料上傳截止"), ex = dOf(r, "指定項目甄審日期");
    return "<b>" + esc(r.school) + " " + esc(r.dept) + "</b><br>" + esc(r.cat) + "　・　名額 " + r.q + (up ? "　・　上傳截止 " + esc(up) : "") + (ex ? "　・　甄審 " + esc(ex) : "");
  }, function () { render(); });

  function opt(el, first, list) { el.innerHTML = '<option value="">' + esc(first) + "</option>" + list.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + "</option>"; }).join(""); }
  function match(r) {
    if (state.cat !== "" && r.cidx !== +state.cat) return false;
    if (state.school !== "" && r.sidx !== +state.school) return false;
    if (state.type !== "" && r.tidx !== +state.type) return false;
    if (state.region !== "" && r.ridx !== +state.region) return false;
    if (state.q) { var ws = state.q.split(/\s+/).map(fold).filter(Boolean); if (!ws.every(function (w) { return qHit(r.key, w); })) return false; }
    return true;
  }
  var para = function (s) { return esc(s).replace(/\n/g, "<br>"); };
  function card(r) {
    return '<article class="tc"><div class="tc-top"><div class="tc-name"><span class="tc-school">' + esc(r.school) + "</span><h3>" + esc(r.dept) + "</h3></div></div>" +
      '<p class="tc-sub">' + (state.cat === "" ? esc(r.cat) + "　・　" : "") + "招生名額 " + r.q + (r.sub ? "　・　" + esc(r.sub) : "") + "　・　志願代碼 " + esc(r.code) + "</p>" +
      (r.detail.length ? '<details class="howto sk-more"><summary>報名資格、甄審方式與日期</summary><dl class="q-dl">' +
        r.detail.map(function (d) { return "<dt>" + esc(d[0]) + "</dt><dd>" + para(d[1]) + "</dd>"; }).join("") + "</dl></details>" : "") + '<div class="tc-acts">' + fav.btn(r) + "</div></article>";
  }
  function render() {
    var list = rows.filter(match);
    if (state.sort === "quota") list.sort(function (a, b) { return b.q - a.q || a.id - b.id; });
    var q = list.reduce(function (t, r) { return t + r.q; }, 0);
    $("sum").textContent = "共 " + list.length + " 個校系、名額 " + q + " 名" + (list.length === rows.length ? "" : "（全部 " + rows.length + " 個、" + T.total + " 名）");
    $("list").innerHTML = list.slice(0, state.shown).map(card).join("");
    $("empty").hidden = list.length > 0;
    $("empty").textContent = "沒有符合條件的校系。";
    var left = list.length - state.shown;
    $("more").hidden = left <= 0;
    $("more").textContent = "顯示更多（還有 " + left + " 筆）";
  }

  opt($("cat"), $("cat").getAttribute("data-all") || "全部", T.cats.map(function (c, i) { return [String(i), c]; }));
  opt($("school"), "全部學校", T.schools.map(function (s, i) { return [String(i), s]; }));
  opt($("type"), "全部類型", T.types.map(function (s, i) { return [String(i), s]; }).filter(function (o) { return rows.some(function (r) { return r.tidx === +o[0]; }); }));
  opt($("region"), "全部地區", T.regions.map(function (s, i) { return [String(i), s]; }).filter(function (o) { return rows.some(function (r) { return r.ridx === +o[0]; }); }));
  $("meta").textContent = T.year + " 學年度：" + T.schools.length + " 校、" + rows.length + " 個校系、招生名額 " + T.total + " 名";
  ["cat", "school", "type", "region", "sort"].forEach(function (id) { $(id).addEventListener("change", function (e) { state[id] = e.target.value; state.shown = PAGE; render(); }); });
  $("q").addEventListener("input", function (e) { state.q = e.target.value; state.shown = PAGE; render(); });
  $("more").addEventListener("click", function () { state.shown += PAGE; render(); });
  render();
  window.__tquery = { rows: rows, state: state };
})();
