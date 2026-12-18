/* 「我的收藏」小工具：統測區查詢頁（技職繁星、技優甄審、技優保送、特殊選才）與學測區的繁星、分發頁共用：每頁各存一份在這台裝置的瀏覽器（localStorage），不上傳。
   用法：var fav = TveFav("ptw_xxx_v1", rows, idOf, line, onChange)
     idOf(r)  → 收藏用的唯一鍵；line(r) → 收藏清單裡這一列的 HTML（已跳脫）
     fav.btn(r) 產生卡片上的按鈕；點按鈕或清單的「移除」會呼叫 onChange() 讓頁面重畫。頁面要有 #fav、#fav-n。 */
window.TveFav = function (key, rows, idOf, line, onChange) {
  "use strict";
  var list = [];
  try { list = JSON.parse(localStorage.getItem(key) || "[]"); if (!Array.isArray(list)) list = []; } catch (e) { list = []; }
  var byId = {}; rows.forEach(function (r) { byId[idOf(r)] = r; });
  var tmp = document.createElement("div");
  function label(id) { var r = byId[id]; if (!r) return ""; tmp.innerHTML = line(r).replace(/<br>/g, "　・　"); return tmp.textContent; }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(list));
      var L = {}; list.forEach(function (id) { var t = label(id); if (t) L[id] = t; });
      localStorage.setItem(key + ":l", JSON.stringify(L));
    } catch (e) {}
  }
  function has(r) { return list.indexOf(idOf(r)) >= 0; }
  function toggle(id) { var i = list.indexOf(id); if (i >= 0) list.splice(i, 1); else list.push(id); save(); render(); onChange(); }
  function render() {
    var box = document.getElementById("fav"), items = list.map(function (id) { return byId[id]; }).filter(Boolean), gone = list.length - items.length;
    document.getElementById("fav-n").textContent = list.length ? "（" + items.length + "）" : "";
    box.innerHTML = items.length ? '<ul class="fav-list">' + items.map(function (r) {
      return '<li><div class="fav-main">' + line(r) + '</div><button type="button" class="lk fav-rm" data-fav="' + idOf(r).replace(/"/g, "&quot;") + '" aria-label="從收藏移除">移除</button></li>';
    }).join("") + "</ul>" + (gone ? '<p class="hint">有 ' + gone + " 個收藏在新資料裡找不到（可能停招或改名），已略過。</p>" : "")
      : '<p class="hint">還沒有收藏。在下面的校系卡片按「☆」收藏，就會列在這裡（只存在這台裝置的瀏覽器）。</p>';
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-fav]");
    if (b) toggle(b.getAttribute("data-fav"));
  });
  render();
  return {
    has: has,
    ids: function () { return list.slice(); },
    star: function (r) { var on = has(r); return '<button type="button" class="fav-btn fav" data-fav="' + idOf(r).replace(/"/g, "&quot;") + '" aria-pressed="' + on + '" aria-label="' + (on ? "已收藏，按一下取消" : "收藏") + '" title="' + (on ? "已收藏" : "收藏") + '">' + (on ? "★" : "☆") + "</button>"; },
    btn: function (r) { var on = has(r); return '<button type="button" class="lk fav" data-fav="' + idOf(r).replace(/"/g, "&quot;") + '" aria-pressed="' + on + '">' + (on ? "★ 已收藏" : "☆ 收藏") + "</button>"; },
  };
};
