/* 統測區：科技校院繁星計畫（技職繁星）116 校系查詢。
   技職繁星沒有公布各校系的錄取標準，所以這頁只查校系、名額、群別，不做落點、不收成績。
   資料：116 簡章附錄四（build/tools_tve/parse_star.py，和各群合計、總名額、各校介紹頁交叉驗算）；115 各輪錄取人數只是參考。 */
(function () {
  "use strict";
  var T = window.TSTAR;
  if (!T) return;
  var PAGE = 30;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fold = function (s) { return String(s).replace(/臺/g, "台").replace(/\s/g, "").toLowerCase(); };
  var rows = T.rows.map(function (x, i) {
    return { id: i, code: x[0], grp: x[0].slice(0, 2), school: T.schools[x[1]], sidx: x[1], dept: x[2], q: x[3], tidx: T.sm[x[1]][0], ridx: T.sm[x[1]][1], key: fold(T.schools[x[1]] + x[2]) };
  });
  var state = { grp: "", q: "", school: "", type: "", region: "", sort: "code", shown: PAGE };
  var GKEYS = Object.keys(T.groups).sort();
  var fav = window.TveFav("ptw_tstar_v1", rows, function (r) { return r.code; }, function (r) { return "<b>" + esc(r.school) + " " + esc(r.dept) + "</b><br>" + esc(r.grp + " " + T.groups[r.grp]) + "　・　名額 " + r.q + "　・　志願代碼 " + esc(r.code); }, function () { render(); });

  function opt(el, first, list) { el.innerHTML = '<option value="">' + first + "</option>" + list.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + "</option>"; }).join(""); }
  function match(r) {
    if (state.grp && r.grp !== state.grp) return false;
    if (state.school !== "" && r.sidx !== +state.school) return false;
    if (state.type !== "" && r.tidx !== +state.type) return false;
    if (state.region !== "" && r.ridx !== +state.region) return false;
    if (state.q) { var ws = state.q.split(/\s+/).map(fold).filter(Boolean); if (!ws.every(function (w) { return qHit(r.key, w); })) return false; }
    return true;
  }
  function card(r) {
    return '<article class="tc"><div class="tc-top"><div class="tc-name"><span class="tc-school">' + esc(r.school) + "</span><h3>" + esc(r.dept) + "</h3></div></div>" +
      '<p class="tc-sub">' + (state.grp ? "" : esc(r.grp + " " + T.groups[r.grp]) + "　・　") + "招生名額 " + r.q + "　・　志願代碼 " + esc(r.code) + "</p>" + '<div class="tc-acts">' + fav.btn(r) + "</div></article>";
  }
  function roundsHtml() {
    var R = T.rounds115 || {}, ks = state.grp ? [state.grp] : GKEYS.filter(function (k) { return R[k]; });
    ks = ks.filter(function (k) { return R[k]; });
    if (!ks.length) return '<p class="hint">115 年的各輪人數統計表沒有列這一群。</p>';
    return '<div class="tw"><table class="dt"><thead><tr><th>群別</th><th>第一輪</th><th>第二輪</th><th>第三輪</th><th>第四輪</th></tr></thead><tbody>' +
      ks.map(function (k) { return "<tr><td>" + esc(k + " " + T.groups[k]) + "</td>" + R[k].map(function (n) { return "<td>" + n + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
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
    $("rounds").innerHTML = roundsHtml();
  }

  opt($("grp"), "全部群別", GKEYS.map(function (k) { return [k, k + " " + T.groups[k]]; }));
  opt($("school"), "全部學校", T.schools.map(function (s, i) { return [String(i), s]; }));
  opt($("type"), "全部類型", T.types.map(function (s, i) { return [String(i), s]; }).filter(function (o) { return rows.some(function (r) { return r.tidx === +o[0]; }); }));
  opt($("region"), "全部地區", T.regions.map(function (s, i) { return [String(i), s]; }).filter(function (o) { return rows.some(function (r) { return r.ridx === +o[0]; }); }));
  $("meta").textContent = T.year + " 學年度：" + T.schools.length + " 校、" + rows.length + " 個校系、招生名額 " + T.total + " 名（簡章附錄四）";
  ["grp", "school", "type", "region", "sort"].forEach(function (id) { $(id).addEventListener("change", function (e) { state[id] = e.target.value; state.shown = PAGE; render(); }); });
  $("q").addEventListener("input", function (e) { state.q = e.target.value; state.shown = PAGE; render(); });
  $("more").addEventListener("click", function () { state.shown += PAGE; render(); });
  render();
  window.__tstar = { rows: rows, state: state };
})();
