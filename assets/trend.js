/* 「看詳細資料」裡的三年趨勢圖（2026-11-30，和個申詳細頁同一種樣子）：四技、分科、繁星、統測登記分發、統測甄選共用。
   Trend.line(pts, opt)：pts 依 113→115 排，{ y:"113", v:數字或 null, ok:採計是否和 115 相同 }；採計不同的年份畫空心點、不連線。
   Trend.bars(items)：近三年招生名額長條，{ y:"113", v:數字或 null }。
   anim=true 時才放動畫（剛展開的那張卡）；Trend.play(root) 讓最後一年數字從前一年滾上去、名額數字從 0 數上去。
   關掉動態效果（prefers-reduced-motion）的人直接看到完整的圖；CSS 在 theme.css 的 .tr-*。 */
window.Trend = (function () {
  "use strict";
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function line(pts, opt) {
    opt = opt || {};
    var fmt = opt.fmt || function (v) { return String(v); };
    var have = pts.filter(function (p) { return p.v != null; });
    if (!have.length) return "";
    var sg = opt.flip ? -1 : 1;   // flip：小的數字畫在上面（繁星校排百分比，越小越難）；位置和標數字都用 sg*v 算，顯示仍是原數字
    var vs = have.map(function (p) { return sg * p.v; }), lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs);
    var pad = hi > lo ? (hi - lo) * 0.25 : Math.max(Math.abs(hi) * 0.15, 1);
    var yMin = lo - pad, yMax = hi + pad, W = 300, H = 136, L = 16, R = 16, T = 24, B = 36, pw = W - L - R, ph = H - T - B;
    var X = function (i) { return L + pw * i / (pts.length - 1); };
    var Y = function (v) { return T + ph * (yMax - sg * v) / (yMax - yMin); };
    var anim = !!opt.anim, base = H - B, k = 0, area = "", path = "", dots = "", labs = "", ax = "";
    var dl = function (ms) { return anim ? ' style="animation-delay:' + ms + 'ms"' : ""; };
    pts.forEach(function (p, i) {
      ax += '<text class="tr-ax" x="' + X(i) + '" y="' + (H - 6) + '" text-anchor="' + (i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle") + '">' + esc(p.y) + "年</text>";
      if (p.v == null) return;
      var x = X(i), y = Y(p.v), prev = i > 0 ? pts[i - 1] : null;
      if (prev && prev.v != null && prev.ok && p.ok) {
        var px = X(i - 1), py = Y(prev.v), len = Math.hypot(x - px, y - py).toFixed(1);
        area += '<polygon class="tr-ar" points="' + px + "," + py.toFixed(1) + " " + x + "," + y.toFixed(1) + " " + x + "," + base + " " + px + "," + base + '"' + dl(450) + "/>";
        path += '<line class="tr-ln" x1="' + px + '" y1="' + py.toFixed(1) + '" x2="' + x + '" y2="' + y.toFixed(1) + '" style="--len:' + len + (anim ? ";animation-delay:" + k * 450 + "ms" : "") + '"/>';
        k++;
      }
      var last = i === pts.length - 1, roll = last && anim && prev && prev.v != null && prev.ok && p.ok && prev.v !== p.v;
      dots += '<circle class="tr-pt' + (p.ok ? "" : " off") + '" cx="' + x + '" cy="' + y.toFixed(1) + '" r="4.5"' + dl(i * 450) + "><title>" + esc(p.y) + " 年：" + esc(fmt(p.v)) + (p.ok ? "" : "（採計和 115 年不同）") + "</title></circle>";
      // 數字避開線（2026-12-01 站長：數字會和線卡在一起）：看左右相連的點——
      // 兩邊都比較低（山頂）放上面、兩邊都比較高（谷底）放下面；一邊高一邊低（線穿過）放上面、往沒有線的那一側偏；
      // 頭尾只看一個鄰居：鄰居比較高（線往上走）放下面。最左、最右的數字往內對齊，不會被圖框切掉。
      var nb = function (j) { var q = pts[j]; return q && q.v != null && q.ok && p.ok ? sg * q.v : null; };
      var lv = nb(i - 1), rv = nb(i + 1), up = lv != null && lv > sg * p.v, rup = rv != null && rv > sg * p.v;
      var below = (lv == null || up) && (rv == null || rup) && (lv != null || rv != null);
      var anc = i === 0 ? "start" : last ? "end" : "middle", lx = i === 0 ? x - 6 : last ? x + 6 : x;
      if (!below && i > 0 && !last && lv != null && rv != null && up !== rup) { anc = up ? "start" : "end"; lx = up ? x + 7 : x - 7; }
      var ly = below ? y + 17 : y - 9;
      labs += '<text class="tr-lab' + (roll ? " tr-roll" : "") + '" x="' + lx + '" y="' + ly.toFixed(1) + '" text-anchor="' + anc + '"' + (roll ? ' data-from="' + prev.v + '" data-to="' + p.v + '"' : "") + dl(i * 450) + ">" + esc(fmt(p.v)) + "</text>";
    });
    var off = pts.some(function (p) { return p.v != null && !p.ok; });
    return '<div class="tr-card"><div class="tr-title">' + esc(opt.title || "") + "</div>" +
      '<svg class="tr-svg' + (anim ? " anim" : "") + '" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc((opt.title || "") + "：" + have.map(function (p) { return p.y + " 年 " + fmt(p.v); }).join("、")) + '">' + ax + area + path + dots + labs + "</svg>" +
      (opt.note || off ? '<p class="tr-note">' + esc(opt.note || "") + (off ? (opt.note ? "　" : "") + "空心點的年份採計方式和 115 年不同，數字不能直接比，所以不連線。" : "") + "</p>" : "") + "</div>";
  }
  function bars(items, anim, title) {
    var vs = items.map(function (o) { return o.v == null ? 0 : +o.v; }), max = Math.max.apply(null, vs.concat([1]));
    return '<div class="tr-card"><div class="tr-title">' + esc(title || "近三年招生名額") + '</div><div class="tr-bars' + (anim ? " anim" : "") + '">' + items.map(function (o, i) {
      var h = o.v == null ? 2 : Math.max(4, Math.round(+o.v / max * 72));
      return '<div class="tr-bc"><div class="tr-bv"' + (o.v == null ? "" : ' data-v="' + o.v + '"') + (anim ? ' style="animation-delay:' + (i * 150 + 250) + 'ms"' : "") + ">" + (o.v == null ? "—" : esc(o.v)) + '</div><div class="tr-b" style="height:' + h + "px" + (anim ? ";animation-delay:" + i * 150 + "ms" : "") + '"></div><div class="tr-bl">' + esc(o.y) + "年</div></div>";
    }).join("") + "</div></div>";
  }
  function count(t, from, to, delay, dec) {
    var t0 = null, dur = 650, unit = String(t.getAttribute("data-final")).replace(/^[\d.]+/, "");   // 例如繁星的「%」
    var step = function (now) {
      if (t0 == null) t0 = now + delay;
      var p = Math.min(1, Math.max(0, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 3);
      t.textContent = p < 1 ? (from + (to - from) * e).toFixed(dec) + unit : t.getAttribute("data-final");
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function play(root) {
    if (!root || !window.matchMedia || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    root.querySelectorAll(".tr-roll").forEach(function (t) {
      var to = +t.getAttribute("data-to"), from = +t.getAttribute("data-from");
      if (!isFinite(to) || !isFinite(from)) return;
      t.setAttribute("data-final", t.textContent);
      var dec = (String(t.textContent).match(/\.(\d+)/) || ["", ""])[1].length;
      count(t, from, to, 900, dec);
    });
    root.querySelectorAll(".tr-bars.anim .tr-bv[data-v]").forEach(function (t, i) {
      var to = +t.getAttribute("data-v");
      if (!isFinite(to) || to <= 0) return;
      t.setAttribute("data-final", t.textContent);
      count(t, 0, to, i * 150, 0);
    });
  }
  /* 詳細資料下方的小字說明（.fine2）預設收起來，按「資料說明」才展開（和個申詳細頁一樣） */
  function fold(html) {
    return String(html).replace(/<p class="fine2">([\s\S]*?)<\/p>/g, function (m, t) { if (/^載入|載入失敗/.test(t)) return m;   // 「載入中…」「載入失敗」要直接看得到
      return '<details class="hint-more"><summary>資料說明</summary><p class="fine2">' + t + "</p></details>"; });
  }
  return { line: line, bars: bars, play: play, fold: fold };
})();
