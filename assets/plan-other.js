// 「我的志願」頁下方：列出在繁星推薦、分科分發頁收藏的校系（tvefav.js 存的 key + ":l" 純文字標籤），附連結回各頁。
// 只讀這台裝置的 localStorage，不上傳。個人申請的志願由 plan.js 處理（撞期、時程等），這兩個管道沒有分則日期，所以只列清單。
(function () {
  "use strict";
  var box = document.getElementById("planOther");
  if (!box) return;
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  function read(key) {
    try { var ids = JSON.parse(localStorage.getItem(key) || "[]"), L = JSON.parse(localStorage.getItem(key + ":l") || "{}"); return ids.map(function (id) { return L[id]; }).filter(Boolean); } catch (e) { return []; }
  }
  var parts = [["繁星推薦", "/placementtw-brand-demo/star/", read("ptw_star_fav_v1")], ["分科分發入學", "/placementtw-brand-demo/fenfa/", read("ptw_fenfa_fav_v1")]];
  var any = parts.some(function (p) { return p[2].length; });
  box.innerHTML = '<h2>其他管道的收藏</h2>' + (any ? parts.filter(function (p) { return p[2].length; }).map(function (p) {
    return "<h3>" + esc(p[0]) + "（" + p[2].length + '）<a class="lk" href="' + p[1] + '#fav-h">到' + esc(p[0]) + "頁修改</a></h3><ul class=\"fav-list\">" +
      p[2].map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>";
  }).join("") : '<p class="hint">在<a class="in-text" href="/placementtw-brand-demo/star/">繁星推薦</a>或<a class="in-text" href="/placementtw-brand-demo/fenfa/">分科分發</a>的校系卡片按「☆ 收藏」，也會列在這裡。</p>');
})();
