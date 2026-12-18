/* /promo/ 頁：橫式、直式各有一支影片，只給畫面上看得到的那支補上封面與影片網址，
   藏起來的那支不下載（以前手機也會下載橫式的封面與影片開頭）。 */
(function () {
  "use strict";
  function fill() {
    document.querySelectorAll(".promo-vid").forEach(function (v) {
      if (v.offsetParent && !v.getAttribute("src")) { v.poster = v.dataset.poster; v.src = v.dataset.src; }
    });
  }
  fill();
  window.matchMedia("(max-width:700px)").addEventListener("change", fill);
})();
