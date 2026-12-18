/* 繁星校排門檻（/star/rank/）：學校清單由建置時寫進頁面，這裡只處理拉桿與搜尋。 */
(() => {
  const $ = (i) => document.getElementById(i), groups = document.querySelectorAll("[data-pct]"), total = document.querySelectorAll("#rk-list li").length;
  const update = () => {
    const x = +$("rk-r").value;
    let pass = 0;
    $("rk-v").firstChild.data = x;
    groups.forEach((e) => {
      const ok = x <= +e.dataset.pct, st = e.querySelector(".rk-st");
      if (ok) pass += e.querySelectorAll("li").length;
      e.classList.toggle("off", !ok);
      st.textContent = ok ? "過校排門檻" : "未達校排門檻";
      st.classList.toggle("no", !ok);
    });
    $("rk-sum").textContent = pass ? `${total} 校裡，${pass} 校過校排門檻` : `${total} 校都未達校排門檻`;
  };
  /* 打簡稱也找得到：「中央」「台大」的每個字依序出現即可 */
  const has = (t, q) => { let i = -1; return [...q].every((c) => (i = t.indexOf(c, i + 1)) >= 0); };
  const search = () => {
    const q = $("rk-q").value.trim().replace(/台/g, "臺");
    let hits = 0;
    for (const s of $("rk-list").children) {
      let n = 0;
      s.querySelectorAll("li").forEach((l) => { const m = !q || has(l.textContent, q); l.hidden = !m; l.classList.toggle("hit", !!q && m); n += m; });
      s.hidden = !n;
      hits += n;
    }
    $("rk-none").hidden = hits > 0;
  };
  $("rk-r").addEventListener("input", update);
  $("rk-q").addEventListener("input", search);
  update();
  search();
})();
