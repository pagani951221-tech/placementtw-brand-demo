// 「進階篩選（選填）」預設收合；裡面已有填寫或選取（例如瀏覽器還原上次的表單）就自動展開，免得看不到已套用的條件。
// 規則：輸入框有值、下拉選單不是第一個選項、勾選框有勾、篩選按鈕被選（「全部」那顆除外）。
function advOpenIfFilled() {
  document.querySelectorAll("details.adv").forEach(function (d) {
    if (d.open) return;
    var filled = [].some.call(d.querySelectorAll("input, select"), function (el) {
      return el.type === "checkbox" || el.type === "radio" ? el.checked : el.tagName === "SELECT" ? el.selectedIndex > 0 : el.value !== "";
    });
    if (filled || d.querySelector('.chip.on, [aria-pressed="true"]:not([data-v="all"]):not([data-g="all"])')) d.open = true;
  });
}
advOpenIfFilled();
window.addEventListener("pageshow", advOpenIfFilled);
