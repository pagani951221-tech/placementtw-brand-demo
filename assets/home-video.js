/* 首頁「30 秒看懂這個網站」與統測首頁的介紹影片：按鈕上的 data-h／data-v（影片）與 data-ph／data-pv（封面）指定檔案，沒寫就用學測版。先只顯示封面，按下才下載影片（約 8–9 MB），不浪費手機流量。窄螢幕播直式、寬螢幕播橫式，與 /promo/ 相同。 */
(function () {
  "use strict";
  var b = document.querySelector(".hv-play");
  if (!b) return;
  b.addEventListener("click", function () {
    var narrow = window.matchMedia("(max-width:700px)").matches;
    var v = document.createElement("video");
    v.className = "hv-vid" + (narrow ? " tall" : "");
    v.controls = true; v.playsInline = true; v.preload = "auto";
    var d = b.dataset;
    v.poster = narrow ? (d.pv || "/placementtw-brand-demo/promo/poster-vertical.jpg?v=20261130") : (d.ph || "/placementtw-brand-demo/promo/poster-horizontal.jpg?v=20261130");
    v.src = narrow ? (d.v || "/placementtw-brand-demo/promo/placementtw-promo-vertical.mp4?v=20261125") : (d.h || "/placementtw-brand-demo/promo/placementtw-promo-horizontal.mp4?v=20261125");
    v.setAttribute("aria-label", "30 秒介紹影片");
    b.replaceWith(v);
    var p = v.play(); if (p && p.catch) p.catch(function () {});   // 瀏覽器擋自動播放時，使用者再按一次播放鍵即可
    v.focus();
  });
})();
