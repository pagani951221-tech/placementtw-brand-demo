// 「我的志願」：把落點工具裡收藏的校系，配上校系分則（/assets/s2/*.json）做撞期檢查、時程表、並排比較、
// 報名費合計、審查資料準備清單，並可匯出行事曆（.ics）。所有資料只在這個瀏覽器裡處理。
(function(){
"use strict";
const $ = id => document.getElementById(id);
const esc = s => String(s==null?"":s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const WD = ["日","一","二","三","四","五","六"];
const KIND = {GENERAL:"一般", APCS:"APCS", MUSIC:"音樂", ART:"美術", PE:"體育"};
const APPLY_LIMIT = 6;
// 115 年繁星＋個申沒招滿、流到分發的名額（分則資料的 fb，見 stage2_build.fenfa_back）；灰色小字，站長要求不要太突出
const fbTxt = r => r && r.fb ? `<span class="fb-q" title="115 年繁星推薦與個人申請沒招滿的名額，會流到分發入學">（115 年${r.fb[1] ? "整個學系" : ""}缺額 ${esc(r.fb[0])}，流到分發）</span>` : "";               // 簡章：申請校系數以六校系為限
const V = document.currentScript && document.currentScript.src.includes("?") ? document.currentScript.src.slice(document.currentScript.src.indexOf("?")) : "";

// 簡章總則寫明的全國時程；換學年度時要加在這裡（只顯示和校系分則同學年度的那一組）
const NATIONAL = {
  "116": [
    ["3/3",  "開放設定個人密碼（上午 9 時起）"],
    ["3/22", "報名費繳費開始（上午 0 時起）"],
    ["3/23", "網路報名（至 3/24）"],
    ["3/30", "第一階段篩選結果公告（上午 9 時起）"],
    ["3/31", "第一階段篩選結果複查申請截止（中午 12 時前）"],
    ["4/1",  "複查結果公布（上午 9 時起）"],
    ["4/29", "審查資料開始上傳（截止日依各校系）"],
    ["5/31", "各大學公告錄取名單的期限（5/31 前）"],
    ["6/10", "統一分發結果公告（上午 9 時起）"],
  ],
  "115": [
    ["3/3",  "開放設定個人密碼（上午 9 時起）"],
    ["3/19", "報名費繳費開始（上午 9 時起）"],
    ["3/24", "網路報名（至 3/25）"],
    ["3/31", "第一階段篩選結果公告（上午 9 時起）"],
    ["4/1",  "第一階段篩選結果複查申請截止（中午 12 時前）"],
    ["4/2",  "複查結果公布（上午 9 時起）"],
    ["4/30", "審查資料開始上傳（截止日依各校系）"],
    ["6/1",  "各大學公告錄取名單的期限（6/1 前）"],
    ["6/11", "統一分發結果公告（上午 9 時起）"],
  ],
};
const RULES = {
  "116": [
    "審查資料上傳起始日一律為 4/29，截止日依各校系規定；系統每天上午 9 時至晚上 9 時開放，請不要拖到最後一天。",
    "依各校系要求的大項，分別做成 PDF 再逐一上傳，每一大項的檔案大小以 5MB 為限。",
    "課程學習成果：至多 3 件（或整合成一個 PDF）。",
    "多元表現：從學習歷程中央資料庫勾選至多 10 件，另需上傳「多元表現綜整心得」（字數合計至多 800 字、圖片至多 3 張）。",
    "申請校系數以六校系為限；報名時請先看清楚各校系第二階段指定項目的甄試日期有沒有重疊。",
  ],
  "115": [
    "審查資料上傳起始日一律為 4/30，截止日依各校系規定；系統每天上午 9 時至晚上 9 時開放，請不要拖到最後一天。",
    "依各校系要求的大項，分別做成 PDF 再逐一上傳，每一大項的檔案大小以 5MB 為限。",
    "課程學習成果：至多 3 件（或整合成一個 PDF）。",
    "多元表現：從學習歷程中央資料庫勾選至多 10 件，另需上傳「多元表現綜整心得」（字數合計至多 800 字、圖片至多 3 張）。",
    "申請校系數以六校系為限；報名時請先看清楚各校系第二階段指定項目的甄試日期有沒有重疊。",
  ],
};

// ───────── 日期工具 ─────────
function parseDays(s, y){
  const out = {days:[], multi:false, range:false};
  if(!s || s === "--") return out;
  const m = [...String(s).matchAll(/\d{3}\.(\d{1,2})\.(\d{1,2})/g)].map(x=>new Date(Number(y)+1911, Number(x[1])-1, Number(x[2])));
  if(!m.length) return out;
  if(/至/.test(s) && m.length >= 2){
    out.range = true;
    for(let d = new Date(m[0]); d <= m[m.length-1]; d = new Date(d.getFullYear(), d.getMonth(), d.getDate()+1)) out.days.push(new Date(d));
  } else out.days = m;
  out.multi = out.days.length > 1;
  return out;
}
const md = d => `${d.getMonth()+1}/${d.getDate()}`;
const mdw = d => `${md(d)}（${WD[d.getDay()]}）`;
const keyOf = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const ymd = d => keyOf(d).replace(/-/g,"");
function addDay(d, n){ return new Date(d.getFullYear(), d.getMonth(), d.getDate()+n); }
function fmtDates(s, y){ const p = parseDays(s, y); if(!p.days.length) return "—"; if(p.range) return mdw(p.days[0]) + " ～ " + mdw(p.days[p.days.length-1]); return p.days.map(mdw).join("、"); }
const shortName = e => (e.fav.s||"").replace(/^國立/,"").replace(/大學$/,"大").replace(/學院$/,"院") + " " + e.fav.n;

// ───────── 資料載入 ─────────
const cache = {};
function loadSchool(sc){
  if(!cache[sc]) cache[sc] = fetch("/placementtw-brand-demo/assets/s2/"+sc+".json"+V).then(r=>{ if(!r.ok) throw 0; return r.json(); }).catch(()=>null);
  return cache[sc];
}
async function build(){
  const favs = PlanStore.list();
  const schools = [...new Set(favs.map(f=>f.c.slice(0,3)))];
  const files = {}; await Promise.all(schools.map(async sc=>{ files[sc] = await loadSchool(sc); }));
  return favs.map(f=>{
    const file = files[f.c.slice(0,3)];
    const rec = file && file.d && file.d[f.c] || null;
    const y = rec && rec.y || (file ? file.y : "116");
    const e = {fav:f, rec, y, loadFailed: file === null};
    if(rec){
      const dt = rec.dt || [];
      e.notify = parseDays(dt[0], y); e.submit = parseDays(dt[1], y); e.exam = parseDays(dt[2], y); e.result = parseDays(dt[3], y); e.recheck = parseDays(dt[4], y);
      e.items = (rec.s2||[]).map(x=>x[0]);
      e.onsite = e.items.filter(x=>x!=="審查資料");
      e.fee = Number(String(rec.fee||"").replace(/\D/g,"")) || 0;
    }
    return e;
  });
}

// ───────── 分析 ─────────
function conflicts(es){
  const out = [];
  for(let i=0;i<es.length;i++) for(let j=i+1;j<es.length;j++){
    const a = es[i], b = es[j]; if(!a.rec || !b.rec || !a.exam.days.length || !b.exam.days.length) continue;
    const ka = new Set(a.exam.days.map(keyOf)); const hit = b.exam.days.filter(d=>ka.has(keyOf(d)));
    if(!hit.length) continue;
    const sure = a.exam.days.length === 1 && b.exam.days.length === 1;
    out.push({a, b, days: hit, sure});
  }
  return out;
}
function submitClusters(es){
  const m = {};
  es.forEach(e=>{ if(e.rec && e.submit.days.length){ const k = keyOf(e.submit.days[0]); (m[k] = m[k] || []).push(e); } });
  return Object.entries(m).filter(x=>x[1].length >= 2).sort((a,b)=>a[0]<b[0]?-1:1);
}
function events(es, withNational){
  const ev = [];
  es.forEach(e=>{
    if(!e.rec) return;
    const nm = shortName(e);
    const add = (type, p, label) => p.days.forEach(d=>ev.push({d, type, label, e, nm}));
    add("notify", e.notify, "第二階段通知"); add("submit", e.submit, "審查資料繳交截止");
    add("exam", e.exam, "指定項目甄試"); add("result", e.result, "榜示"); add("recheck", e.recheck, "總成績複查截止");
  });
  const yr = es.find(e=>e.rec) ? es.reduce((m,e)=> e.rec && e.y > m ? e.y : m, "115") : "116";
  if(withNational && NATIONAL[yr]) NATIONAL[yr].forEach(([m,t])=>{ const [mm,dd] = m.split("/").map(Number); ev.push({d:new Date(Number(yr)+1911, mm-1, dd), type:"national", label:t, nm:""}); });
  ev.sort((x,y)=> x.d - y.d || ORDER.indexOf(x.type) - ORDER.indexOf(y.type));
  return ev;
}
const ORDER = ["national","notify","submit","exam","result","recheck"];
const TYPE_LABEL = {notify:"通知", submit:"截止", exam:"甄試", result:"榜示", recheck:"複查", national:"全國"};

// ───────── 畫面 ─────────
let withNational = true;
function feeText(n){ return n ? "NT$ " + n.toLocaleString("en-US") : "—"; }
function render(es){
  const app = $("planApp");
  if(!es.length){
    app.innerHTML = `<div class="panel empty-plan"><h2>還沒有收藏任何志願</h2><p>到「落點分析」輸入成績後，在校系列表右邊點 ☆，或打開校系詳細頁點「☆ 加入我的志願」，就會出現在這裡。</p><p><a class="btn-cta primary" href="/placementtw-brand-demo/tool/">前往落點分析</a></p></div>`;
    return;
  }
  const have = es.filter(e=>e.rec), none = es.filter(e=>!e.rec);
  const fee = have.reduce((a,e)=>a + e.fee, 0);
  const cf = conflicts(es), sc = submitClusters(es);
  const sure = cf.filter(c=>c.sure).length, maybe = cf.length - sure;
  let h = "";

  // 摘要
  h += `<section class="panel plan-sum" aria-label="摘要">
    <div class="sum-grid">
      <div class="sum"><div class="sum-n${es.length>APPLY_LIMIT?" bad":""}">${es.length}</div><div class="sum-l">收藏的志願${es.length>APPLY_LIMIT?`<br><span class="bad">超過 ${APPLY_LIMIT} 個，報名時只能選 ${APPLY_LIMIT} 個</span>`:`<br>（報名上限 ${APPLY_LIMIT} 個）`}</div></div>
      <div class="sum"><div class="sum-n${sure?" bad":""}">${sure}${maybe?`<small>＋${maybe}</small>`:""}</div><div class="sum-l">甄試撞期${sure?"":"（目前沒有確定撞期）"}${maybe?`<br>另有 ${maybe} 組可能撞期`:""}</div></div>
      <div class="sum"><div class="sum-n">${fee? fee.toLocaleString("en-US"):"—"}</div><div class="sum-l">指定項目甄試費合計（元）<br><span class="muted">假設每個都通過第一階段並參加</span></div></div>
    </div>
    <div class="row-btns">
      <button type="button" class="btn-s" id="btnIcs">匯出行事曆（.ics）</button>
      <button type="button" class="btn-s" id="btnCopy">複製成文字</button>
      <button type="button" class="btn-s" id="btnPrint">列印</button>
      <button type="button" class="btn-s danger" id="btnClear">清空清單</button>
      <span class="muted" id="planMsg" role="status"></span>
    </div>
  </section>`;
  if(none.length) h += `<div class="notice">有 ${none.length} 個志願查不到校系分則（${none.map(e=>esc(shortName(e))).join("、")}），下面的日期與比較不會包含它們。${es.some(e=>e.loadFailed)?"（可能是網路問題，重新整理看看。）":""}</div>`;

  // 志願清單
  h += `<section class="panel"><h2>志願清單</h2><ol class="plan-list">${es.map((e,i)=>{
    const r = e.rec;
    const way = r ? (e.onsite.length ? e.onsite.join("、") : "僅審查資料（無到校甄試）") : "";
    return `<li class="plan-item" data-id="${esc(e.fav.id)}">
      <div class="pi-main">
        <div class="pi-school">${esc(e.fav.s)}　<span class="pi-kind">${esc(KIND[e.fav.k]||e.fav.k)}</span></div>
        <div class="pi-name">${esc(e.fav.n)}</div>
        <div class="pi-meta">${r ? `名額 ${esc(r.q)}${fbTxt(r)}・預計甄試 ${esc(r.pl)} 人・甄試：${esc(way)}・甄試日 ${esc(fmtDates(r.dt[2], e.y))}` : "查不到分則資料"}</div>
      </div>
      <div class="pi-act">
        <button type="button" class="ib" data-act="up" aria-label="上移"${i===0?" disabled":""}>↑</button>
        <button type="button" class="ib" data-act="down" aria-label="下移"${i===es.length-1?" disabled":""}>↓</button>
        <a class="ib" href="/placementtw-brand-demo/interview/?target=${encodeURIComponent(e.fav.s+" "+e.fav.n)}&amp;code=${encodeURIComponent(e.fav.c)}" aria-label="模擬面試">面試</a>
        <button type="button" class="ib rm" data-act="rm" aria-label="移除">移除</button>
      </div></li>`; }).join("")}</ol></section>`;

  // 撞期檢查
  h += `<section class="panel"><h2>甄試撞期檢查</h2>`;
  if(!cf.length && !sc.length) h += `<p class="ok-line">目前收藏的志願中，沒有甄試日重疊，也沒有同一天截止的審查資料。</p>`;
  cf.forEach(c=>{
    h += `<div class="cf ${c.sure?"bad":"warn"}"><b>${c.sure?"撞期":"可能撞期"}　${c.days.map(mdw).join("、")}</b><div>${esc(shortName(c.a))}　與　${esc(shortName(c.b))}</div>${c.sure?"":`<div class="muted">其中至少一個校系的甄試日是多日或一段期間，通常會在期間內分梯次，實際場次以學校寄發的通知為準，可以先跟學校確認能不能錯開。</div>`}</div>`;
  });
  sc.forEach(([k,list])=>{ const d = new Date(k+"T00:00:00"); h += `<div class="cf info"><b>同日截止　${mdw(d)}</b><div>${list.map(e=>esc(shortName(e))).join("、")} 的審查資料都在這天截止，建議提早上傳。</div></div>`; });
  if(!cf.length) h += "";
  h += `<p class="hint">簡章提醒：報名時要審慎考量所申請校系的第二階段指定項目甄試日期有沒有重疊。只有日期相同才會被抓出來；時間（上午／下午）與地點請看各校通知。</p></section>`;

  // 時程表
  const ev = events(es, withNational);
  h += `<section class="panel"><h2>時程表</h2><label class="chk"><input type="checkbox" id="chkNat"${withNational?" checked":""}> 顯示全國時程（簡章總則）</label><div class="tl">`;
  let last = "";
  ev.forEach(x=>{
    const k = keyOf(x.d);
    if(k !== last){ if(last) h += "</div>"; h += `<div class="tl-day"><div class="tl-date">${esc(mdw(x.d))}</div>`; last = k; }
    h += `<div class="tl-ev t-${x.type}"><span class="tl-tag">${TYPE_LABEL[x.type]}</span><span>${x.nm?`<b>${esc(x.nm)}</b>　`:""}${esc(x.label)}</span></div>`;
  });
  if(last) h += "</div>";
  h += `</div></section>`;

  // 並排比較
  if(have.length){
    const row = (label, f) => `<tr><th scope="row">${label}</th>${have.map(e=>`<td>${f(e)}</td>`).join("")}</tr>`;
    const letters = e => (e.rec.rv||[]).flatMap(g=>g[0]==="其他"?[]:g[1].map(x=>x[0])).join("、") || "—";
    const others = e => ((e.rec.rv||[]).filter(g=>g[0]==="其他").flatMap(g=>g[1])).map(esc).join("<br>") || "—";
    h += `<section class="panel"><h2>並排比較</h2><div class="cmp-wrap"><table class="cmp"><thead><tr><th></th>${have.map(e=>`<th scope="col"><div class="c-s">${esc(e.fav.s)}</div><div class="c-n">${esc(e.fav.n)}</div></th>`).join("")}</tr></thead><tbody>
      ${row("招生名額／預計甄試", e=>`${esc(e.rec.q)}／${esc(e.rec.pl)}`)}
      ${row("115 年缺額", e=>e.rec.fb ? `${e.rec.fb[1] ? "整個學系 " : ""}${esc(e.rec.fb[0])} 名流到分發` : "—")}
      ${row("學測占比", e=>esc(e.rec.se||"—"))}
      ${row("第二階段項目", e=>(e.rec.s2||[]).map(x=>`${esc(x[0])} ${esc(x[2])}`).join("<br>") + (e.rec.sh?`<br>術科 ${esc(e.rec.sh.p)}`:""))}
      ${row("到校甄試", e=>e.onsite.length?esc(e.onsite.join("、")):"僅審查資料")}
      ${row("審查資料繳交截止", e=>esc(fmtDates(e.rec.dt[1], e.y)))}
      ${row("指定項目甄試日", e=>esc(fmtDates(e.rec.dt[2], e.y)))}
      ${row("榜示", e=>esc(fmtDates(e.rec.dt[3], e.y)))}
      ${row("指定項目甄試費", e=>esc(feeText(e.fee)))}
      ${row("審查資料大項代碼", letters)}
      ${row("其他自訂項目", others)}
      ${row("同分參酌第一順位", e=>esc((e.rec.tb||[])[0]||"—").replace(/^一、/,""))}
    </tbody></table></div><p class="hint">審查資料代碼 A–Q 的意思見下方「審查資料準備清單」。</p></section>`;

    // 審查資料準備清單
    const need = {}; // 代碼 → {label, list}
    have.forEach(e=>(e.rec.rv||[]).forEach(g=>{ if(g[0]==="其他") return; g[1].forEach(x=>{ const c = x[0]; (need[c] = need[c] || {cat:g[0], label:x.slice(2), list:[]}).list.push(e); }); }));
    const codes = Object.keys(need).sort();
    const oth = {}; have.forEach(e=>(e.rec.rv||[]).filter(g=>g[0]==="其他").forEach(g=>g[1].forEach(t=>{ (oth[t] = oth[t] || []).push(e); })));
    const yr = have[0].y;
    h += `<section class="panel"><h2>審查資料準備清單</h2><p class="hint" style="margin-top:0">依你收藏的 ${have.length} 個志願合併。「全部都要」的項目先做，一份資料可以用在好幾個志願。</p><div class="cmp-wrap"><table class="cmp need"><thead><tr><th>項目</th><th>幾個志願要</th><th>哪些志願</th></tr></thead><tbody>
      ${codes.map(c=>{ const n = need[c]; const all = n.list.length === have.length; return `<tr class="${all?"all":""}"><th scope="row"><b>${c}</b>　<span class="muted">${esc(n.cat)}</span><div>${esc(n.label)}</div></th><td class="num">${n.list.length}／${have.length}${all?`<div class="tag-all">全部都要</div>`:""}</td><td>${n.list.map(e=>esc(shortName(e))).join("、")}</td></tr>`; }).join("")}
      ${Object.keys(oth).map(t=>`<tr><th scope="row"><span class="muted">其他（各校自訂）</span><div>${esc(t)}</div></th><td class="num">${oth[t].length}／${have.length}</td><td>${oth[t].map(e=>esc(shortName(e))).join("、")}</td></tr>`).join("")}
    </tbody></table></div>
    ${RULES[yr]?`<div class="rules"><b>上傳規定（${esc(yr)} 學年度簡章總則）</b><ul>${RULES[yr].map(t=>`<li>${esc(t)}</li>`).join("")}</ul></div>`:""}
    <p class="hint">各校系可能在「審查資料說明」另有要求（例如個人資料表格式、推薦信份數），請回到落點分析的校系詳細頁看完整分則。</p></section>`;
  }
  $("planApp").innerHTML = h;
  wire(es);
}

// ───────── 動作 ─────────
function say(t){ const m = $("planMsg"); if(m){ m.textContent = t; clearTimeout(say.t); say.t = setTimeout(()=>{ if($("planMsg")) $("planMsg").textContent = ""; }, 4000); } }
function textOf(es){
  const L = ["我的志願（" + es.length + " 個）", ""];
  es.forEach((e,i)=>{
    L.push(`${i+1}. ${e.fav.s} ${e.fav.n}（${e.fav.c}）`);
    if(e.rec){
      L.push(`   名額 ${e.rec.q}、預計甄試 ${e.rec.pl} 人、甄試費 ${e.fee?e.fee+" 元":"—"}`);
      L.push(`   繳交截止 ${fmtDates(e.rec.dt[1], e.y)}｜甄試 ${fmtDates(e.rec.dt[2], e.y)}｜榜示 ${fmtDates(e.rec.dt[3], e.y)}`);
      L.push(`   項目：${(e.rec.s2||[]).map(x=>x[0]+" "+x[2]).join("、")}（學測 ${e.rec.se||"—"}）`);
    } else L.push("   （查不到分則資料）");
  });
  const cf = conflicts(es); if(cf.length){ L.push("", "撞期："); cf.forEach(c=>L.push(`- ${c.sure?"":"可能 "}${c.days.map(md).join("、")}：${shortName(c.a)} / ${shortName(c.b)}`)); }
  L.push("", "資料來源：本站整理自大學甄選入學委員會校系分則，實際以官方公告為準。");
  return L.join("\n");
}
function copyText(t){
  if(navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(()=>true).catch(()=>fallbackCopy(t));
  return Promise.resolve(fallbackCopy(t));
}
function fallbackCopy(t){ try{ const a = document.createElement("textarea"); a.value = t; a.setAttribute("readonly",""); a.style.position = "fixed"; a.style.opacity = "0"; document.body.appendChild(a); a.select(); const ok = document.execCommand("copy"); a.remove(); return ok; }catch(e){ return false; } }

// 行事曆（RFC 5545）。全天事件；甄試日是區間／多日時，每一天各一個事件，標題標示「第 n 天」。
function icsEscape(s){ return String(s).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n"); }
function fold(line){
  const enc = new TextEncoder(); let out = "", cur = "", bytes = 0;
  for(const ch of line){ const b = enc.encode(ch).length; if(bytes + b > 70){ out += cur + "\r\n "; cur = ""; bytes = 1; } cur += ch; bytes += b; }
  return out + cur;
}
function buildIcs(es, nat){
  const now = new Date(), stamp = now.toISOString().replace(/[-:]/g,"").replace(/\.\d+Z$/,"Z");
  const L = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//placementtw.com//我的志願//ZH","CALSCALE:GREGORIAN","METHOD:PUBLISH","X-WR-CALNAME:我的志願（個人申請）"];
  let n = 0;
  events(es, nat).forEach(x=>{
    const title = x.type === "national" ? "【全國】" + x.label : `【${TYPE_LABEL[x.type]}】${x.nm}`;
    let desc = x.type === "national" ? "依簡章總則整理，實際以甄選會公告為準。" : `${x.e.fav.s} ${x.e.fav.n}（${x.e.fav.c}）${x.label}。日期、時間與地點以學校通知與官方公告為準。`;
    L.push("BEGIN:VEVENT", `UID:${ymd(x.d)}-${x.type}-${n++}-${x.e?x.e.fav.id.replace(/\W/g,""):"nat"}@placementtw.com`, "DTSTAMP:"+stamp,
      "DTSTART;VALUE=DATE:"+ymd(x.d), "DTEND;VALUE=DATE:"+ymd(addDay(x.d,1)), "SUMMARY:"+icsEscape(title), "DESCRIPTION:"+icsEscape(desc), "TRANSP:TRANSPARENT", "END:VEVENT");
  });
  L.push("END:VCALENDAR");
  return L.map(fold).join("\r\n") + "\r\n";
}
function download(name, mime, text){
  const url = URL.createObjectURL(new Blob([text], {type:mime}));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 2000);
}
function wire(es){
  const on = (id, f) => { const el = $(id); if(el) el.addEventListener("click", f); };
  on("btnIcs", ()=>{ download("my-application-plan.ics", "text/calendar;charset=utf-8", buildIcs(es, withNational)); say("已產生行事曆檔，開啟後可匯入手機或電腦的行事曆。"); });
  on("btnCopy", ()=>{ copyText(textOf(es)).then(ok=>say(ok?"已複製。":"這個瀏覽器不允許複製，請手動選取文字。")); });
  on("btnPrint", ()=>window.print());
  let armed = false;
  on("btnClear", e=>{ if(!armed){ armed = true; e.target.textContent = "再按一次確定清空"; setTimeout(()=>{ armed = false; const b = $("btnClear"); if(b) b.textContent = "清空清單"; }, 3500); return; } PlanStore.clear(); });
  const nat = $("chkNat"); if(nat) nat.addEventListener("change", ()=>{ withNational = nat.checked; render(es); });
  document.querySelectorAll(".plan-item").forEach(li=>{
    li.querySelectorAll("button[data-act]").forEach(b=>b.addEventListener("click", ()=>{
      const id = li.dataset.id, a = b.dataset.act;
      if(a === "rm") PlanStore.remove(id); else PlanStore.move(id, a === "up" ? -1 : 1);
    }));
  });
}

let busy = false, again = false;
async function refresh(){
  if(busy){ again = true; return; }
  busy = true;
  try{ render(await build()); } finally { busy = false; if(again){ again = false; refresh(); } }
}
PlanStore.onChange(refresh);
refresh();
})();
