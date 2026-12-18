// 註冊主畫面 App 的背景程式（sw.js：沒網路時顯示離線提示頁）；不支援的瀏覽器就略過。
if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () { navigator.serviceWorker.register("/placementtw-brand-demo/sw.js").catch(function () {}); });
}
// Google 字型樣式表用 media="print" 載入，不擋畫面出現；載入後改成套用到螢幕（2026-12-15）。
(function () { var g = document.getElementById("gfont"); if (!g) return; if (g.sheet) g.media = "all"; else g.addEventListener("load", function () { g.media = "all"; }); })();
// 載入畫面 .nb-splash（2026-12-16）：整頁載入完就淡出再拿掉；從上一頁返回（bfcache）時也直接拿掉。
(function () {
  function done() { var e = document.querySelector(".nb-splash"); if (!e) return; e.classList.add("out"); setTimeout(function () { e.remove(); }, 400); }
  if (document.readyState === "complete") done(); else window.addEventListener("load", done);
  window.addEventListener("pageshow", function (ev) { if (ev.persisted) done(); });
})();
