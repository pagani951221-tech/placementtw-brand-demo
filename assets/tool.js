
(function(){
"use strict";
const D = PLACEMENT_DATA;
const YEARS = ["113","114","115"];
const YEAR_LABEL = {"113":"113學年","114":"114學年","115":"115學年"};
const YEAR_COLOR = {"113":"var(--s1)","114":"var(--s2)","115":"var(--s3)"};
const LEVEL_WORDS = {"底標":1,"後標":2,"均標":3,"前標":4,"頂標":5};
const LEVEL_NAMES = ["","底標","後標","均標","前標","頂標"];
const CORE_SUBJECTS = ["國文","英文","數學A","數學B","社會","自然"];

// ---------- independent scrolling: cap the ticket / results columns to the
// visible viewport height so each has its own scrollbar, instead of one long
// page scroll (only kicks in on wide layouts — see the min-width:861px rules) ----------
function updateGridHeight(){
  const grid = document.querySelector(".grid");
  if(!grid) return;
  if(window.matchMedia("(min-width:861px) and (min-height:800px)").matches){
    const top = grid.getBoundingClientRect().top;
    const h = Math.max(360, Math.round(window.innerHeight - top - 20));
    document.documentElement.style.setProperty("--grid-h", h + "px");
  } else {
    document.documentElement.style.removeProperty("--grid-h");
  }
}
window.addEventListener("resize", updateGridHeight);
window.addEventListener("load", updateGridHeight);
updateGridHeight();

// ---------- populate level selects (skill inputs) ----------
const SKILL_SELECT_IDS = ["f-musicMajor","f-musicMinor","f-musicTheory","f-musicSight","f-musicDictation",
  "f-artSketch","f-artColor","f-artCreative","f-artInk","f-artAppreciation","f-peLevel"];
SKILL_SELECT_IDS.forEach(id=>{
  const el = document.getElementById(id);
  el.innerHTML = '<option value="">未填</option>' +
    [5,4,3,2,1].map(v=>`<option value="${v}">${LEVEL_NAMES[v]}</option>`).join("");
});

// 音樂組「主修」依樂器分開：選項取自資料裡實際出現的樂器（排除「一般組」這類非樂器的列）
function isInstrumentRow(kind, major){ return kind==="MUSIC" && !!major.instrument && !/^[（(]/.test(major.instrument); }

// ---------- filter chips (category / region / school type) ----------
function buildChipSet(containerId, values, selectedSet){
  const el = document.getElementById(containerId);
  values.forEach(val=>{
    const chip = document.createElement("button");
    chip.type = "button"; chip.className = "chip"; chip.textContent = val;
    chip.addEventListener("click", ()=>{
      if(selectedSet.has(val)){ selectedSet.delete(val); chip.classList.remove("on"); }
      else { selectedSet.add(val); chip.classList.add("on"); }
    });
    el.appendChild(chip);
  });
}
const selectedCats = new Set();
const selectedRegions = new Set();
const selectedTypes = new Set();
buildChipSet("catChips", D.categories, selectedCats);
buildChipSet("regionChips", D.regions, selectedRegions);
buildChipSet("typeChips", D.schoolTypes, selectedTypes);

// ---------- 指定學校（選擇學校頁籤）----------
// 依「學校聲望分級」分組列出全部 64 校的名稱 chip，並附搜尋框即時隱藏不符合的 chip，
// 方便在 64 校裡快速找到想選的學校；選取結果與地區／學校屬性／科系類型篩選條件同時套用（交集）。
const selectedSchools = new Set();
const SCHOOL_TIER_ORDER = [1, 2, 3, 4];
function buildSchoolGroups(){
  const el = document.getElementById("schoolGroups");
  el.innerHTML = "";
  const byTier = {1:[], 2:[], 3:[], 4:[]};
  D.schools.forEach(s=> byTier[s.tier]?.push(s));
  SCHOOL_TIER_ORDER.forEach(tier=>{
    const list = byTier[tier];
    if(!list || list.length===0) return;
    const title = document.createElement("div");
    title.className = "school-group-title";
    title.textContent = `${list[0].tierLabel}（${list.length}校）`;
    el.appendChild(title);
    const wrap = document.createElement("div");
    wrap.className = "chipset";
    list.forEach(s=>{
      const chip = document.createElement("button");
      chip.type = "button"; chip.className = "chip"; chip.textContent = s.name;
      chip.dataset.schoolName = s.name;
      chip.addEventListener("click", ()=>{
        if(selectedSchools.has(s.name)){ selectedSchools.delete(s.name); chip.classList.remove("on"); }
        else { selectedSchools.add(s.name); chip.classList.add("on"); }
        updateSchoolSelCount();
      });
      wrap.appendChild(chip);
    });
    el.appendChild(wrap);
  });
}
// 依學校分級一鍵全選：頂大（台成清交政）、中字輩（中央／中興／中山／中正）等；
// 已全部選取時再按一次＝取消這一級的選取；只加選／取消該級，不影響其他已選的學校
const TIER_BTN_LABEL = {1:"頂大全選", 2:"中字輩全選", 3:"一般國立／市立全選", 4:"私立全選"};
function schoolsOfTier(tier){ return D.schools.filter(s=> s.tier===tier).map(s=> s.name); }
function buildTierButtons(){
  const el = document.getElementById("tierQuick");
  el.innerHTML = "";
  SCHOOL_TIER_ORDER.forEach(tier=>{
    const names = schoolsOfTier(tier);
    if(!names.length) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "tier-btn"; b.dataset.tier = String(tier);
    b.textContent = TIER_BTN_LABEL[tier] + "（" + names.length + "）";
    b.addEventListener("click", ()=>{
      const allOn = names.every(n=> selectedSchools.has(n));
      names.forEach(n=>{ if(allOn) selectedSchools.delete(n); else selectedSchools.add(n); });
      document.querySelectorAll("#schoolGroups .chip").forEach(chip=>{
        chip.classList.toggle("on", selectedSchools.has(chip.dataset.schoolName));
      });
      updateSchoolSelCount();
    });
    el.appendChild(b);
  });
}
function refreshTierButtons(){
  document.querySelectorAll("#tierQuick .tier-btn").forEach(b=>{
    const names = schoolsOfTier(Number(b.dataset.tier));
    const allOn = names.length>0 && names.every(n=> selectedSchools.has(n));
    b.classList.toggle("on", allOn);
    b.setAttribute("aria-pressed", allOn ? "true" : "false");
  });
}
function updateSchoolSelCount(){
  const badge = document.getElementById("schoolSelCount");
  badge.textContent = selectedSchools.size>0? `（${selectedSchools.size}）` : "";
  refreshTierButtons();
}
buildSchoolGroups();
buildTierButtons();

document.getElementById("schoolSearch").addEventListener("input", (e)=>{
  const q = e.target.value.trim().toLowerCase();
  document.querySelectorAll("#schoolGroups .chip").forEach(chip=>{
    const match = !q || chip.dataset.schoolName.toLowerCase().includes(q);
    chip.classList.toggle("school-hidden", !match);
  });
  document.querySelectorAll("#schoolGroups .school-group-title").forEach(title=>{
    const wrap = title.nextElementSibling;
    const anyVisible = wrap && Array.from(wrap.children).some(c=>!c.classList.contains("school-hidden"));
    title.style.display = anyVisible? "" : "none";
    if(wrap) wrap.style.display = anyVisible? "" : "none";
  });
});
document.getElementById("schoolSelectAll").addEventListener("click", ()=>{
  document.querySelectorAll("#schoolGroups .chip").forEach(chip=>{
    if(chip.classList.contains("school-hidden")) return;
    selectedSchools.add(chip.dataset.schoolName);
    chip.classList.add("on");
  });
  updateSchoolSelCount();
});
document.getElementById("schoolClearAll").addEventListener("click", ()=>{
  selectedSchools.clear();
  document.querySelectorAll("#schoolGroups .chip").forEach(chip=> chip.classList.remove("on"));
  updateSchoolSelCount();
});

// ---------- ticket 頁籤切換（成績輸入 ↔ 選擇學校）----------
function setTicketTab(which){
  document.getElementById("ticketTabScores").classList.toggle("on", which==="scores");
  document.getElementById("ticketTabSchools").classList.toggle("on", which==="schools");
  document.getElementById("ticketTabScores").setAttribute("aria-pressed", which==="scores");
  document.getElementById("ticketTabSchools").setAttribute("aria-pressed", which==="schools");
  document.getElementById("panelScores").classList.toggle("active", which==="scores");
  document.getElementById("panelSchools").classList.toggle("active", which==="schools");
}
document.getElementById("ticketTabScores").addEventListener("click", ()=> setTicketTab("scores"));
document.getElementById("ticketTabSchools").addEventListener("click", ()=> setTicketTab("schools"));

document.getElementById("metaBadge").textContent = `${D.meta.totalSchools} 校・${D.meta.totalMajors} 個招生管道`;
document.getElementById("fnMajors").textContent = D.meta.totalMajors;

// ---------- field key -> column subject name mapping ----------
const SUBJECT_TO_FIELD = {
  "國文":"chinese","英文":"english","數學A":"mathA","數學B":"mathB","社會":"social","自然":"science",
  "英聽":"listening",
  "APCS觀念題":"apcsConcept","APCS實作題":"apcsImpl","APCS識讀":"apcsConcept","APCS實作":"apcsImpl",
  "體育百分等級":"peLevel",
  "主修":"musicMajor","副修":"musicMinor","樂理":"musicTheory","視唱":"musicSight","聽寫":"musicDictation",
  "素描":"artSketch","彩繪技法":"artColor","創意表現":"artCreative","水墨畫":"artInk","水墨書畫":"artInk","美術鑑賞":"artAppreciation",
};
const FIELD_LABEL = {
  chinese:"國文", english:"英文", mathA:"數學A", mathB:"數學B", social:"社會", science:"自然", listening:"英聽",
  apcsConcept:"APCS觀念題／識讀", apcsImpl:"APCS實作題／實作", peLevel:"體育百分等級",
  musicInstrument:"主修樂器", musicMajor:"主修", musicMinor:"副修", musicTheory:"樂理", musicSight:"視唱", musicDictation:"聽寫",
  artSketch:"素描", artColor:"彩繪技法", artCreative:"創意表現", artInk:"水墨(書)畫", artAppreciation:"美術鑑賞",
};

function readInputs(){
  // num() 會把讀到的數字再依該欄位 input 的 min/max 屬性夾一次，當作第二道防線
  // （即使使用者用貼上等方式繞過即時輸入限制，這裡仍會把值收斂回合理範圍）
  const num = id => {
    const el = document.getElementById(id);
    const v = el.value;
    if(v==="") return null;
    let n = parseFloat(v);
    if(isNaN(n)) return null;
    if(el.min!=="" && n<Number(el.min)) n = Number(el.min);
    if(el.max!=="" && n>Number(el.max)) n = Number(el.max);
    return n;
  };
  const sel = id => { const v = document.getElementById(id).value; return v===""? null : v; };
  return {
    chinese:num("f-chinese"), english:num("f-english"), mathA:num("f-mathA"), mathB:num("f-mathB"),
    social:num("f-social"), science:num("f-science"),
    listening: sel("f-listen"),
    gender: sel("f-gender"),
    stdYear: (sel("f-stdYear")||"115"),
    useTier: document.getElementById("f-useTier").checked,
    musicInstrument:sel("f-musicInstrument"),
    musicMajor:sel("f-musicMajor"), musicMinor:sel("f-musicMinor"), musicTheory:sel("f-musicTheory"),
    musicSight:sel("f-musicSight"), musicDictation:sel("f-musicDictation"),
    artSketch:sel("f-artSketch"), artColor:sel("f-artColor"), artCreative:sel("f-artCreative"),
    artInk:sel("f-artInk"), artAppreciation:sel("f-artAppreciation"),
    peLevel:sel("f-peLevel"),
    apcsConcept:num("f-apcsConcept"), apcsImpl:num("f-apcsImpl"),
  };
}

// score (0-15) -> standard ordinal 0-5, using the selected year's table (default 115 = latest)
function scoreToOrdinal(subject, score, year){
  if(score==null || isNaN(score)) return null;
  const tbl = D.fiveStandards[year||"115"] || D.fiveStandards["115"];
  const t = tbl[subject]; // [頂,前,均,後,底]
  if(!t) return null;
  if(score>=t[0]) return 5;
  if(score>=t[1]) return 4;
  if(score>=t[2]) return 3;
  if(score>=t[3]) return 2;
  if(score>=t[4]) return 1;
  return 0;
}
const LISTEN_ORD = {"A":3,"B":2,"C":1,"F":0};

// user ordinal value for a given subject/field key; skill selects already store 1-5 as string
function userOrdinal(inputs, field){
  if(field==="listening") return inputs.listening==null? null : LISTEN_ORD[inputs.listening];
  if(["musicMajor","musicMinor","musicTheory","musicSight","musicDictation",
      "artSketch","artColor","artCreative","artInk","artAppreciation","peLevel"].includes(field)){
    const v = inputs[field]; return v==null? null : parseInt(v,10);
  }
  if(CORE_SUBJECTS.includes(FIELD_LABEL[field])) return scoreToOrdinal(FIELD_LABEL[field], inputs[field], inputs.stdYear);
  return null;
}

// parse one raw requirement cell into list of {type, val}
function parseReqCell(raw){
  if(raw==null) return [];
  const s = String(raw).trim();
  if(s==="" || s==="--") return [];
  const parts = s.split("/").map(p=>p.trim()).filter(p=>p!=="" && p!=="--");
  const out = [];
  parts.forEach(p=>{
    if(LEVEL_WORDS[p]!=null) out.push({type:"level", val:LEVEL_WORDS[p]});
    else if(/^[A-C]$/.test(p)) out.push({type:"letter", val:LISTEN_ORD[p]});
    else if(/^-?\d+(\.\d+)?$/.test(p)) out.push({type:"num", val:parseFloat(p)});
    else out.push({type:"text", raw:p});
  });
  return out;
}

// parse one "篩選順序" cell into {label, value, raw} — the label is the leading
// subject/formula text, the value is the trailing number (a screening multiplier
// or a summed score, depending on how the school wrote it — this dataset can't
// tell the two apart). null for empty/"--"/"*" or text with no trailing number.
function parseSelValue(raw){
  if(raw==null) return null;
  const s = String(raw).trim();
  if(s==="" || s==="--" || s==="*") return null;
  const m = s.match(/^(.*?)([0-9]+(?:\.[0-9]+)?)\s*$/);
  if(!m) return null;
  const value = parseFloat(m[2]);
  if(isNaN(value)) return null;
  return {label: m[1].trim(), value, raw: s};
}

// ---------- 複合篩選門檻「數學上不可能」偵測（v1.9）----------
// 使用者兩次發現「篩選順序」複合門檻數字超過科目數上限的資料錯誤（如「國英數A50」卻只有
// 三科、上限45）。絕大多數已在 prep_data.py 用113-115三年交叉比對修正，但少數找不到可信
// 證據、無法確定正確答案的案例（且科系本身有2年以上資料，並非單純缺資料）仍會出現這類
// 看起來不合理的數字。與其讓使用者每次自己發現才回報，這裡在前端也做同樣的偵測，只要符合
// 「國文/英文/數學A/數學B/社會/自然」六科（0–15級分制）複合門檻、且數字超過科目數×15 上限，
// 就在圖表與原始公式文字旁標示「⚠ 資料疑慮」，並附上原因說明，而不是靜默顯示一個看似錯誤
// 卻無法判斷真偽的數字。音樂/美術/體育術科複合門檻使用各校自訂的原始分數量尺、無固定上限，
// 不在此次偵測範圍內。
const CORE15_SET = new Set(["國文","英文","數學A","數學B","社會","自然"]);
const ABBR1 = {"國":"國文","英":"英文","社":"社會","自":"自然"};
const ABBR2 = {"數A":"數學A","數B":"數學B","英聽":"英聽"};
function tokenizeAbbrev(label){
  let i=0; const tokens=[];
  while(i<label.length){
    const two = label.slice(i,i+2);
    if(ABBR2[two]){ tokens.push(ABBR2[two]); i+=2; continue; }
    const one = label[i];
    if(ABBR1[one]){ tokens.push(ABBR1[one]); i+=1; continue; }
    return null;
  }
  return tokens.length? tokens : null;
}
// 回傳 {subjects:[全名...], max} 或 null（非純六科複合／單科公式，不檢查）
function parseCore15Subjects(label){
  const inner = (label.startsWith("(") && label.endsWith(")")) ? label.slice(1,-1) : label;
  let subjects;
  if(inner.includes("+")) subjects = inner.split("+").map(s=>s.trim());
  else subjects = tokenizeAbbrev(inner) || (CORE15_SET.has(inner) ? [inner] : null);
  if(!subjects || subjects.some(s=>!CORE15_SET.has(s))) return null;
  return {subjects, max: 15*subjects.length};
}
// 檢查某校系（需至少2個學年度有資料，單一年度資料的科系無從交叉比對，不檢查）某欄位某年度
// 的篩選順序數字是否數學上不可能（超過科目數上限）
function isImpossibleComposite(major, colIndex, year){
  const yearsPresent = ["113","114","115"].filter(y=>major.years[y]);
  if(yearsPresent.length<2) return false;
  const row = major.years[year];
  if(!row) return false;
  const parsed = parseSelValue(row[colIndex]);
  if(!parsed) return false;
  const core = parseCore15Subjects(parsed.label);
  if(!core) return false;
  return parsed.value > core.max;
}

// 把一條「篩選順序」公式文字（如「(數學A+自然)」「國英數A自」「主修」）拆成它用到的欄位 key 清單；
// 看不懂的寫法回傳空陣列（不亂猜）。
function screenFields(label){
  if(!label) return [];
  const inner = (label.startsWith("(") && label.endsWith(")")) ? label.slice(1,-1) : label;
  let names = null;
  if(inner.includes("+")) names = inner.split("+").map(s=>s.trim());
  else if(SUBJECT_TO_FIELD[inner]) names = [inner];
  else names = tokenizeAbbrev(inner);
  if(!names) return [];
  const out = [];
  for(const n of names){
    const f = SUBJECT_TO_FIELD[n];
    if(!f) return [];          // 有任何一段看不懂就整條不檢查
    if(!out.includes(f)) out.push(f);
  }
  return out;
}

// 116 檢定（window.Y116A.k，由 116 校系分則產生）：有列的欄位用 116 年；公式變了（sc）或 116 新校系就不比 115 年的篩選分數
function y116K(major){ const T = window.Y116A; return T && T.k && T.k[major.code+"|"+major.name]; }
function req116(major, col, cell){ const k = y116K(major); return k && col in k ? k[col] : cell; }
function screen116Changed(major){ const k = y116K(major); return !!major.new116 || !!(k && k.sc); }
// 簡章總則：校系同時訂「數學A」「數學B」檢定時，考生只要通過其中一科
function eitherMath(major, header, row){
  const has = s => { const i = header.indexOf("檢定-"+s); return i>=0 && parseReqCell(req116(major, "檢定-"+s, row[i])).length>0; };
  return has("數學A") && has("數學B");
}
// evaluate a major's row (檢定用 116 年、篩選分數對照 115 年) against user inputs
// returns {status: 'pass'|'borderline'|'fail'|'unknown', checks:[{subject,label,req,userVal,pass}], margin}
function evaluateMajor(major, kind, header, inputs){
  const row = major.years["115"] || (major.new116 ? [] : null);
  if(!row) return {status:"unknown", checks:[], margin:null};
  if(inputs.gender && major.gender && major.gender!=="無" && major.gender!==inputs.gender){
    return {status:"gender", checks:[], margin:null};
  }
  // 音樂組：每一列是「某校系的某個主修樂器」。選了樂器就只看該樂器的列；沒選樂器就不判斷「主修」，改列為「尚未填：主修樂器」
  const instRow = isInstrumentRow(kind, major);
  if(instRow && inputs.musicInstrument && inputs.musicInstrument!==major.instrument){
    return {status:"instrument", checks:[], margin:null};
  }
  const needInstrument = instRow && !inputs.musicInstrument;
  const checks = [];
  if(needInstrument) checks.push({subject:"主修樂器", field:"musicInstrument", label:"主修樂器", req:major.instrument, reqOrd:null, userOrd:null, pass:null, instrument:true});
  let anyFail = false, knownCount=0, marginSum=0;
  const either = eitherMath(major, header, row), mathSeen = [];
  header.forEach((colName, i)=>{
    if(!colName || !colName.startsWith("檢定")) return;
    const subject = colName.replace(/^檢定-/, "");
    const field = SUBJECT_TO_FIELD[subject];
    if(needInstrument && field==="musicMajor") return;   // 還沒選樂器，主修級別沒有意義
    const reqCell = req116(major, colName, row[i]);
    const reqParts = parseReqCell(reqCell);
    if(reqParts.length===0) return; // no requirement on this column
    // pick the strictest comparable part (level/letter/num) we can auto-check
    const comparable = reqParts.filter(p=>p.type==="level"||p.type==="letter"||p.type==="num");
    if(comparable.length===0) return;
    // for APCS combined level+num cells, prefer the num part if a numeric user field exists
    let part = comparable[0];
    if(field==="apcsConcept"||field==="apcsImpl"){
      const numPart = comparable.find(p=>p.type==="num");
      if(numPart) part = numPart;
    } else {
      // take strictest (max) among level/letter parts
      part = comparable.reduce((a,b)=> b.val>a.val? b : a, comparable[0]);
    }
    if(!field){ return; } // unmapped subject, skip auto-check
    const uOrd = userOrdinal(inputs, field);
    const reqVal = part.val;
    const isApcsNum = (field==="apcsConcept"||field==="apcsImpl") && part.type==="num";
    if(uOrd==null){
      checks.push({subject, field, label: FIELD_LABEL[field]||subject, req: reqCell, reqOrd:reqVal, userOrd:null, pass:null});
      return;
    }
    const ok = isApcsNum ? (uOrd>=reqVal) : (uOrd>=reqVal);
    const chk = {subject, field, label: FIELD_LABEL[field]||subject, req: reqCell, reqOrd:reqVal, userOrd:uOrd, pass:ok, score: inputs[field], core: CORE_SUBJECTS.includes(FIELD_LABEL[field])};
    if(either && (subject==="數學A"||subject==="數學B")){ mathSeen.push(chk); return; }
    knownCount++;
    if(!ok) anyFail = true;
    marginSum += (uOrd-reqVal);
    checks.push(chk);
  });
  if(mathSeen.length){
    const best = mathSeen.reduce((a,b)=> (b.userOrd-b.reqOrd) > (a.userOrd-a.reqOrd) ? b : a);
    if(best.pass){
      // 過了一科就夠：另一科沒填也不算缺，只留過的那一科
      for(let j=checks.length-1; j>=0; j--) if(checks[j].pass===null && (checks[j].subject==="數學A"||checks[j].subject==="數學B")) checks.splice(j,1);
      checks.push(best); knownCount++; marginSum += best.userOrd-best.reqOrd;
    } else {
      checks.push(...mathSeen);
      if(mathSeen.length===2){ anyFail = true; knownCount++; marginSum += best.userOrd-best.reqOrd; }  // 只填一科又沒過：另一科還有機會，算未填齊
    }
  }

  // 第二階段「篩選順序」：每一輪公式後面的數字，是該校系當年實際的篩選分數（科目級分加總，
  // 例如「國英數A自49」＝國文＋英文＋數學A＋自然四科級分加總 49，低於它就在第一階段被篩掉）。
  // 1) 公式用到的科目你沒填 → 列為「未填」（只會讓結果變成「分數未填齊」）。
  // 2) 純學測科目（國英數A數B社自）組成的公式、數字沒有超過科目數×15 上限 → 拿你的級分加總去比，
  //    低於 115 年的篩選分數就判「未達」。依序比每一輪；前面有一輪因缺科目無法比，後面的就不比。
  //    （「同級分超額」時的同分參酌、各校實際倍率，會隨當年報名人數改變，所以這是「對照 115 年實際篩選分數」，不是保證。）
  let screenFailLabel = null, screenBlocked = false;
  const skipScreen = screen116Changed(major);
  header.forEach((colName, i)=>{
    if(skipScreen || !colName || !colName.startsWith("篩選順序")) return;
    const parsed = parseSelValue(row[i]);
    if(!parsed) return;
    let missing = false;
    screenFields(parsed.label).forEach(field=>{
      if(needInstrument && field==="musicMajor") return;
      if(userOrdinal(inputs, field)!=null) return;
      missing = true;
      if(checks.some(c=>c.field===field)) return;
      checks.push({subject:FIELD_LABEL[field]||field, field, label: FIELD_LABEL[field]||field, req: row[i], reqOrd:null, userOrd:null, pass:null, screen:true});
    });
    if(missing){ screenBlocked = true; return; }
    if(screenBlocked) return;
    const core = parseCore15Subjects(parsed.label);
    if(!core || parsed.value > core.max) return;               // 不是純學測科目的公式，或數字不合理（已另外標示資料疑慮）
    const fields = core.subjects.map(n=>SUBJECT_TO_FIELD[n]);
    if(fields.some(f=>!f || inputs[f]==null)) return;
    const sum = fields.reduce((a,f)=>a+inputs[f], 0), diff = sum - parsed.value;
    const ok = diff >= 0;
    if(!ok){ anyFail = true; if(!screenFailLabel) screenFailLabel = parsed.label; }
    knownCount++; marginSum += diff / (core.subjects.length*1.5);
    checks.push({subject:parsed.label, field:"screen:"+i, label:"篩選分數　"+parsed.label.replace(/^\((.*)\)$/,"$1"), req:String(parsed.value), reqOrd:parsed.value, userOrd:sum, pass:ok, screenRound:true, round:colName.replace("篩選順序",""), sum, cutoff:parsed.value, diff, nSub:core.subjects.length});
  });

  const levelFail = checks.some(c=>c.pass===false && !c.screenRound);
  if(anyFail) return {status:"fail", checks, margin:null, screenFail: !!screenFailLabel, screenOnly: !levelFail};
  if(knownCount===0) return {status: checks.some(c=>c.pass===null) ? "partial-unknown" : "unknown", checks, margin:null};
  const margin = marginSum/knownCount;
  let status;
  if(margin>=2) status="good";
  else if(margin>=1) status="mid";
  else status="borderline";
  // if some requirements exist but weren't knowable, tag as partial
  const hasUnknownReq = checks.some(c=>c.pass===null);
  return {status: hasUnknownReq? "partial-"+status : status, checks, margin, isNew: !!major.new116};
}

// 這個校系的檢定門檻中，使用者「還沒填」的科目名稱（去重、依門檻欄位順序）
function missingSubjects(ev){
  const out = [];
  (ev && ev.checks || []).forEach(c=>{ if(c.pass===null && !out.includes(c.label)) out.push(c.label); });
  return out;
}

// ---------- 競爭力指數（0–100，試算用，非真實錄取機率） ----------
// 使用者要求依「招生名額」「篩選倍率／超額篩選」「檢定達標程度」等用公式算出「錄取機率」；
// 但本資料集只有各校系公告的門檻與公式，沒有「報名人數」與「歷年實際上榜考生的分數分布」——
// 這兩項才是換算成真正機率必須要有的東西。所以這裡改做一個透明、可拆解的「競爭力指數」，把四項
// 可得資料量化合併成 0–100 分，分數越高代表綜合條件相對越有利，但明確不是統計意義上的機率。
// 四個因子：
//  1) 加權檢定達標程度：使用者在「檢定」各科目的等第差距（達標=正，未達=負），凡是同時出現在
//     該校系「篩選順序」欄位（第二階段真正用來刷人的科目）中的科目，權重加倍——因為那才是真正
//     決定能否留到最後的科目，而不只是「有沒有跨過報名門檻」而已。
//  2) 篩選寬鬆度：從「篩選順序」欄位反推出的最嚴格一輪篩選倍率（例如「自然13」代表以自然科篩出
//     名額13倍的人繼續下一關），倍率越小代表該輪篩選越嚴格、可迴旋空間越小。
//  3) 名額規模：招生名額越多，同分幾人一般而言競爭沒那麼白熱化，給予小幅加分。
//  4) 學校聲望加權（新增）：使用者明確要求綜合評分要反映台灣常見的「頂大 > 中字輩 > 一般國立/
//     市立（地名大學） > 私立」選校習慣（即 prep_data.py 的 school_tier() 分級），同樣校系條件下，
//     聲望分級較高的學校會得到較高的綜合分數。這一項是主觀、通俗的分級加權，不代表校系品質的客觀
//     排名，純粹是把台灣申請者普遍的選校排序偏好量化進分數，供排序與比較參考。
const TIER_BONUS = {1:10, 2:5, 3:0, 4:-6};
function computeIndex(major, kind, header, inputs, tier){
  const row = major.years["115"];
  if(!row) return null;
  if(inputs.gender && major.gender && major.gender!=="無" && major.gender!==inputs.gender) return null;
  if(isInstrumentRow(kind, major) && inputs.musicInstrument && inputs.musicInstrument!==major.instrument) return null;

  const screenLabels = [];
  let minMultiplier = null;
  header.forEach((colName,i)=>{
    if(!colName || !colName.startsWith("篩選順序")) return;
    const parsed = parseSelValue(row[i]);
    if(!parsed) return;
    if(parsed.label) screenLabels.push(parsed.label);
    if(Number.isInteger(parsed.value) && parsed.value>=2 && parsed.value<=50){
      if(minMultiplier==null || parsed.value<minMultiplier) minMultiplier = parsed.value;
    }
  });

  let wSum=0, wMarginSum=0, known=0, mathBest=null;
  const either = eitherMath(major, header, row);
  header.forEach((colName,i)=>{
    if(!colName || !colName.startsWith("檢定")) return;
    const subject = colName.replace(/^檢定-/, "");
    const field = SUBJECT_TO_FIELD[subject];
    if(!field) return;
    const comparable = parseReqCell(req116(major, colName, row[i])).filter(p=>p.type==="level"||p.type==="letter"||p.type==="num");
    if(comparable.length===0) return;
    let part = comparable[0];
    if(field==="apcsConcept"||field==="apcsImpl"){
      const numPart = comparable.find(p=>p.type==="num");
      if(numPart) part = numPart;
    } else {
      part = comparable.reduce((a,b)=> b.val>a.val? b : a, comparable[0]);
    }
    const uOrd = userOrdinal(inputs, field);
    if(uOrd==null) return;
    const margin = uOrd - part.val;
    const weight = screenLabels.some(l=> l.includes(subject)) ? 2 : 1;
    if(either && (subject==="數學A"||subject==="數學B")){ if(!mathBest || margin>mathBest.margin) mathBest = {margin, weight}; return; }
    known++;
    wSum += weight; wMarginSum += margin*weight;
  });
  if(mathBest){ known++; wSum += mathBest.weight; wMarginSum += mathBest.margin*mathBest.weight; }
  if(known===0) return null;

  const weightedMargin = wMarginSum/wSum;
  const selTerm = minMultiplier!=null ? Math.max(-12, Math.min(12, (minMultiplier-8)*1.2)) : 0;
  const quota = Number(row[3]) || 0;
  const quotaTerm = Math.max(-6, Math.min(10, (quota-5)*0.6));
  const tierTerm = inputs.useTier ? (TIER_BONUS[tier] ?? 0) : 0;
  const raw = 50 + weightedMargin*12 + selTerm + quotaTerm + tierTerm;
  const score = Math.round(Math.max(3, Math.min(97, raw)));
  return {score, weightedMargin, selTerm, quotaTerm, tierTerm, minMultiplier, quota, tier, known};
}

// ---------- flatten all majors with school/kind context ----------
function allMajors(){
  const out = [];
  D.schools.forEach(school=>{
    Object.entries(school.kinds).forEach(([kind,obj])=>{
      obj.majors.forEach(m=>{
        out.push({
          school:school.name, prevName:school.prev_name, region:school.region, schoolType:school.type,
          tier:school.tier, tierLabel:school.tierLabel,
          kind, header:obj.header, major:m,
          onlyLatestYear: !m.years["113"] && !m.years["114"],
        });
      });
    });
  });
  // 116 才有的校系：沒有歷年資料（years 是空的），落點只比對 116 檢定
  ((window.Y116A && window.Y116A.nw) || []).forEach(n=>{
    const school = D.schools.find(s=>s.name===n.s);
    const header = D.schools.map(s=>s.kinds[n.k]).find(Boolean).header;
    out.push({
      school:school.name, prevName:school.prev_name, region:school.region, schoolType:school.type,
      tier:school.tier, tierLabel:school.tierLabel,
      kind:n.k, header, major:{code:n.c, gender:n.g, instrument:null, name:n.n, category:n.cat, years:{}, new116:true, q116:n.q},
      onlyLatestYear:false,
    });
  });
  return out;
}
const MAJORS = allMajors();
(function(){
  const cnt = {};
  MAJORS.forEach(it=>{ if(isInstrumentRow(it.kind, it.major) && it.major.years["115"]) cnt[it.major.instrument] = (cnt[it.major.instrument]||0)+1; });
  const names = Object.keys(cnt).sort((a,b)=> cnt[b]-cnt[a] || a.localeCompare(b, "zh-Hant"));
  document.getElementById("f-musicInstrument").innerHTML = '<option value="">未選</option>' + names.map(n=>`<option value="${n.replace(/"/g,"&quot;")}">${n}</option>`).join("");
})();

// ---------- run analysis ----------
let currentResults = [];
let currentTier = "all";
let majorQuery = "";
let searchNote = "";   // 搜尋後自動切換分頁時的提示

// ---------- 成績換算結果（級分 → 頂/前/均/後/底標，三個年度並列） ----------
const LEVEL_NAME = ["未達底標","底標","後標","均標","前標","頂標"];
const CONV_FIELDS = [["國文","f-chinese"],["英文","f-english"],["數學A","f-mathA"],["數學B","f-mathB"],["社會","f-social"],["自然","f-science"]];
// 跨年度「同等級分」換算（估算）：大考中心只公布頂／前／均／後／底五個標準，沒有逐級分的累計人數，
// 所以這裡把 0、底、後、均、前、頂、15 當成七個錨點（位置 0–6），在錨點之間做線性內插：
// 先把使用者的級分放到「採用年度」的位置，再反推其他年度同一位置對應的級分，四捨五入到整數。
// 15 級分永遠對應 15（沒有更高的錨點）；結果是「約略同等」，不是官方的逐級分對照表。
function convNodes(sub, year){
  const t = D.fiveStandards[year][sub];            // [頂,前,均,後,底]
  return [[0,0],[t[4],1],[t[3],2],[t[2],3],[t[1],4],[t[0],5],[15,6]];
}
function scoreToPos(nodes, s){
  for(let i=nodes.length-1;i>=0;i--){
    if(s>=nodes[i][0]){
      if(s===nodes[i][0] || i===nodes.length-1) return nodes[i][1];
      const [s0,p0]=nodes[i],[s1,p1]=nodes[i+1];
      return s1===s0 ? p0 : p0 + (s-s0)/(s1-s0)*(p1-p0);
    }
  }
  return 0;
}
function posToScore(nodes, pos){
  for(let i=nodes.length-1;i>=0;i--){
    if(pos>=nodes[i][1]){
      if(pos===nodes[i][1] || i===nodes.length-1) return nodes[i][0];
      const [s0,p0]=nodes[i],[s1,p1]=nodes[i+1];
      return s0 + (pos-p0)/(p1-p0)*(s1-s0);
    }
  }
  return 0;
}
// 2026-12-01 起：兩個年度都有「各科級分人數百分比」（data/gsat_dist.json → /assets/gsat-dist.js 的 GSAT_DIST）時，
// 改用同百分位換算：你在原年度的位置＝比你高的人％＋同級分人數％的一半，到另一年找涵蓋這個位置的級分。
// 官方百分比四捨五入後加總不是剛好 100，先各自除以加總；有考到分（≥1）不會換成 0。沒有分布資料的年份沿用下面的五標內插。
function distEquiv(sub, score, fromYear, toYear){
  const G = window.GSAT_DIST, a = G && G[fromYear] && G[fromYear][sub], b = G && G[toYear] && G[toYear][sub];
  if(!a || !b) return null;
  const s = Math.max(0, Math.min(15, Math.round(score))), ta = a.reduce((x,y)=>x+y,0), tb = b.reduce((x,y)=>x+y,0);
  let mid = a[s]/ta/2; for(let k=15;k>s;k--) mid += a[k]/ta;
  let acc = 0; for(let k=15;k>0;k--){ acc += b[k]/tb; if(mid < acc) return k; }
  return s > 0 ? 1 : 0;
}
function hasDist(fromYear, toYear){ return !!(window.GSAT_DIST && GSAT_DIST[fromYear] && GSAT_DIST[toYear]); }
function equivScore(sub, score, fromYear, toYear){
  if(fromYear===toYear) return score;
  const d = distEquiv(sub, score, fromYear, toYear);
  if(d != null) return d;
  const pos = scoreToPos(convNodes(sub, fromYear), score);
  return Math.max(0, Math.min(15, Math.round(posToScore(convNodes(sub, toYear), pos))));
}
function renderConv(){
  const box = document.getElementById("convBox");
  if(!box) return;
  const sel = document.getElementById("f-stdYear").value || "115";
  const rows = [];
  CONV_FIELDS.forEach(([sub,id])=>{
    const raw = document.getElementById(id).value;
    if(raw==="") return;
    let v = Number(raw); if(isNaN(v)) return; v = Math.max(0, Math.min(15, v));
    const cells = ["115","114","113"].map(y=>{
      const t = D.fiveStandards[y][sub];
      const eq = equivScore(sub, v, sel, y);
      return `<td class="${y===sel?'sel':''}" title="${y} 學年度 ${sub}：頂${t[0]}／前${t[1]}／均${t[2]}／後${t[3]}／底${t[4]}；你的成績在該年約為${LEVEL_NAME[scoreToOrdinal(sub, eq, y)]}">${eq}</td>`;
    }).join("");
    rows.push(`<tr><td style="white-space:nowrap">${sub}</td><td>${v}</td>${cells}</tr>`);
  });
  if(!rows.length){ box.innerHTML = '<div class="cv-empty">填入級分後，這裡會即時顯示換算成 115／114／113 各學年度「約略同等」的級分。</div>'; return; }
  const th = y=>{ return `<th class="${y===sel?'sel':''}">${y}年${y===sel?'<span class="cv-th">採用</span>':''}</th>`; };
  box.innerHTML = `<table><thead><tr><th>科目</th><th>級分</th>${th("115")}${th("114")}${th("113")}</tr></thead><tbody>${rows.join("")}</tbody></table>
    <div class="hint" style="margin-top:6px;">表中數字是「你的級分在各學年度約略同等的級分」：以「採用」那一欄為基準，${["115","114","113"].every(y=>hasDist(sel,y)) ? "用大考中心公布的各科級分人數百分比，換成各年度「同樣百分位」的級分" : ["115","114","113"].filter(y=>y!==sel).map(y=>`${y} 年${hasDist(sel,y)?"用大考中心公布的各科級分人數百分比，換成「同樣百分位」的級分":"依頂／前／均／後／底標內插估算（缺這年的級分人數百分比）"}`).join("；")}。這是估算，不是官方對照表。游標停在格子上可看該年度五標與你落在哪一標。校系是否達標，以標示「採用」的那一欄為準。</div>`;
}
CONV_FIELDS.forEach(([,id])=> document.getElementById(id).addEventListener("input", renderConv));
document.getElementById("f-stdYear").addEventListener("change", renderConv);
renderConv();

// ---------- 校系名稱搜尋 ----------
// 正規化：全形→半形、小寫、「臺」→「台」、去掉空白，這樣「台大」「臺大」「ＮＴＵ」寫法不同也比得到
function normQ(s){ return String(s==null?"":s).normalize("NFKC").toLowerCase().replace(/臺/g,"台").replace(/\s+/g,""); }
// 常見簡稱 → 資料裡實際的寫法（任一個符合就算）。學校簡稱以「台灣大學」這種去掉「國立」的全名比對
const QUERY_ALIAS = {
  "台大":["台灣大學"], "師大":["台灣師範大學"], "成大":["成功大學"], "政大":["政治大學"], "清大":["清華大學"],
  "交大":["陽明交通大學"], "陽明":["陽明交通大學"], "北藝":["台北藝術大學"], "北醫":["台北醫學大學"], "高醫":["高雄醫學大學"],
  "中醫":["中國醫藥大學"], "中國醫":["中國醫藥大學"], "中山醫":["中山醫學大學"], "北大":["台北大學"], "海大":["台灣海洋大學"],
  "北教":["台北教育大學"], "中教":["台中教育大學"], "高師":["高雄師範大學"], "彰師":["彰化師範大學"], "北市大":["台北市立大學"],
  "東華":["東華大學"], "體大":["體育大學","體育運動大學"], "文大":["中國文化大學"], "逢甲":["逢甲大學"], "成功":["成功大學"],
  "資工":["資訊工程"], "資管":["資訊管理"], "資科":["資訊科學"], "資傳":["資訊傳播"], "企管":["企業管理"], "財金":["財務金融"],
  "國貿":["國際貿易"], "外文":["外國語文","外語"], "中文":["中國文學","中國語文","中文"], "英文":["英國語文","英語","英文"],
  "日文":["日本語文","日語"], "幼教":["幼兒教育"], "化工":["化學工程"], "生科":["生命科學"], "生技":["生物科技","生物技術"],
  "都計":["都市計畫","都市計劃"], "醫學":["醫學系","醫學院"], "電資":["電機資訊"], "土木":["土木"], "公行":["公共行政"],
  "社工":["社會工作"], "法律":["法律"], "牙醫":["牙醫"], "藥學":["藥學"], "護理":["護理"], "心理":["心理"]
};
const _hayCache = new WeakMap();
// 只比對校名與系名；不含「科系類型」，否則「資工」會連資管等同類型的系也一起帶出來
function hayOf(r){
  let h = _hayCache.get(r);
  if(h===undefined){ h = normQ(r.school + " " + r.major.name + " " + (r.major.instrument||"")); _hayCache.set(r, h); }
  return h;
}
function queryTerms(q){
  return String(q||"").split(/[\s,，、;；]+/).map(normQ).filter(Boolean).map(t=> [t].concat((QUERY_ALIAS[t]||[]).map(normQ)));
}
function matchesQuery(r, terms){
  if(!terms.length) return true;
  const h = hayOf(r);
  return terms.every(alts=> alts.some(a=> h.indexOf(a)>=0));
}
function visibleResults(){
  const terms = queryTerms(majorQuery);
  return terms.length ? currentResults.filter(r=> matchesQuery(r, terms)) : currentResults;
}

function runAnalysis(){
  document.getElementById("staleNote").hidden = true;
  const inputs = readInputs();
  const catFilterOn = selectedCats.size>0;
  const regionFilterOn = selectedRegions.size>0;
  const typeFilterOn = selectedTypes.size>0;
  const schoolFilterOn = selectedSchools.size>0;
  const results = [];
  MAJORS.forEach(item=>{
    if(catFilterOn && !selectedCats.has(item.major.category)) return;
    if(regionFilterOn && !selectedRegions.has(item.region)) return;
    if(typeFilterOn && !selectedTypes.has(item.schoolType)) return;
    if(schoolFilterOn && !selectedSchools.has(item.school)) return;
    const ev = evaluateMajor(item.major, item.kind, item.header, inputs);
    if(ev.status==="gender" || ev.status==="instrument") return;
    const idxInfo = computeIndex(item.major, item.kind, item.header, inputs, item.tier);
    // 三個年度的五標各換算一次，看結果會不會因為年度不同而翻轉（達標 <-> 未達標）
    const byYear = {};
    ["113","114","115"].forEach(y=>{
      byYear[y] = y===inputs.stdYear ? ev.status : evaluateMajor(item.major, item.kind, item.header, Object.assign({}, inputs, {stdYear:y})).status;
    });
    const groups = new Set(Object.values(byYear).map(tierGroup));
    const sensitive = groups.has("pass") && groups.has("fail");
    results.push(Object.assign({}, item, {ev, idx: idxInfo? idxInfo.score : null, idxInfo, byYear, sensitive, stdYear: inputs.stdYear, useTier: inputs.useTier}));
  });
  // sort: 先依四大分頁分組（符合門檻 > 分數未填齊 > 尚無法判斷 > 未達門檻），組內再依「競爭力指數」
  // 由高到低排序（指數為 null 的排最後）——指數本身已內含台灣常見選校習慣的學校聲望分級加權
  // （頂尖大學 > 中字輩 > 一般國立/市立 > 私立，見 computeIndex 的 TIER_BONUS），同分時仍以聲望
  // 分級、再以名額多寡排序作為最後的穩定排序依據
  const groupOrder = {pass:0, partial:1, unknown:2, fail:3};
  results.sort((a,b)=>{
    const ga = groupOrder[tierGroup(a.ev.status)]??2, gb = groupOrder[tierGroup(b.ev.status)]??2;
    if(ga!==gb) return ga-gb;
    const ia = a.idx??-1, ib = b.idx??-1;
    if(ia!==ib) return ib-ia;
    if(inputs.useTier){
      const ta = a.tier??9, tb = b.tier??9;
      if(ta!==tb) return ta-tb;
    }
    const qa = (a.major.years["115"]||[])[3] || 0, qb=(b.major.years["115"]||[])[3]||0;
    return qb-qa;
  });
  currentResults = results;
  currentTier = "pass"; // default view: hide clear fails
  renderTabs();
  renderList();
}

function tierGroup(status){
  if(status==="fail") return "fail";
  if(status==="unknown") return "unknown";
  if(status.indexOf("partial-")===0) return "partial";
  return "pass"; // good/mid/borderline
}

function renderTabs(){
  const counts = {pass:0, partial:0, unknown:0, fail:0};
  const vis = visibleResults();
  vis.forEach(r=> counts[tierGroup(r.ev.status)]++ );
  const tabs = [
    {key:"pass", label:`符合門檻 (${counts.pass})`},
    {key:"partial", label:`分數未填齊 (${counts.partial})`},
    ...(counts.unknown? [{key:"unknown", label:`${unknownTabName(vis)} (${counts.unknown})`}] : []),
    {key:"all", label:`全部 (${vis.length})`},
    {key:"fail", label:`未達門檻 (${counts.fail})`},
  ];
  const el = document.getElementById("tierTabs");
  el.innerHTML = "";
  // 音樂、美術、體育：很多校系第一階段沒有學測檢定、主要看術科，本站無法判斷；明講，並指到「尚無法判斷」分頁
  const sn = document.getElementById("skillNote");
  const skillUnknown = vis.filter(r=> r.ev.status==="unknown" && (r.kind==="MUSIC"||r.kind==="ART"||r.kind==="PE")).length;
  if(sn){
    sn.hidden = !skillUnknown;
    if(skillUnknown) sn.innerHTML = `音樂、美術、體育類主要看<strong>術科</strong>。有 <strong>${skillUnknown}</strong> 個校系第一階段沒有學測檢定（以術科篩選），本站無法判斷你能不能過，已放在「${unknownTabName(vis)}」分頁，不代表不能報考，請對照各校簡章與詳細頁的術科規定。`;
  }
  tabs.forEach(t=>{
    const b = document.createElement("button");
    b.className = "tab" + (currentTier===t.key? " on":"");
    b.type = "button"; b.setAttribute("aria-pressed", currentTier===t.key);
    b.textContent = t.label;
    b.addEventListener("click", ()=>{ currentTier=t.key; searchNote=""; renderTabs(); renderList(); });
    el.appendChild(b);
  });
}

// pill = 競爭力指數（0–100）+ 顏色，取代原本「機會較高/機會中等偏高/剛好達標」等粗略分級
// 第一階段把握（只對「已通過」的校系）：拿每一項已比對的標準（檢定等第、篩選分數）的餘裕來看，
// 以最緊的一項為準；這是「對照 115 年標準」的過關餘裕，不是錄取機率。
// 列表上直接講「最緊的一關」或「卡在哪一關」：只看已比對的篩選分數（科目級分加總，才能說差幾級分）。
// 沒過的取第一個沒過的關（篩選是一關一關進行，前面那關就被篩掉了）；過了的取餘裕最小的那關。
function screenLine(ev){
  const rs = ((ev && ev.checks) || []).filter(c=>c.screenRound);
  if(!rs.length) return "";
  const fail = rs.find(c=>!c.pass);
  const c = fail || rs.reduce((a,b)=> b.diff<a.diff ? b : a);
  const name = `第${c.round}關（${c.subject.replace(/^\((.*)\)$/,"$1")}）`;
  return fail
    ? `<div class="screen-line bad">對照 115 篩選：卡在${name}，差 ${-c.diff} 級分</div>`
    : `<div class="screen-line">對照 115 篩選：最緊的是${name}，${c.diff===0 ? "剛好等於篩選分數" : "高出 " + c.diff + " 級分"}</div>`;
}
function passTag(ev){
  if(!ev || !(ev.status==="good" || ev.status==="mid" || ev.status==="borderline")) return null;
  let minSlack = null;
  (ev.checks||[]).forEach(c=>{
    if(c.pass!==true) return;
    const sl = c.screenRound ? c.diff : ((typeof c.userOrd==="number" && typeof c.reqOrd==="number") ? c.userOrd - c.reqOrd : null);
    if(sl==null) return;
    if(minSlack==null || sl<minSlack) minSlack = sl;
  });
  if(minSlack==null) return null;
  if(minSlack<=0 || ev.status==="borderline") return {cls:"warn", label:"剛好過標準"};
  if(ev.status==="good" && minSlack>=2) return {cls:"good", label:"高於標準"};
  return {cls:"soft", label:"略高於標準"};
}
const isSkillKind = k => k==="MUSIC"||k==="ART"||k==="PE";
// 「無法判斷」的分頁：全部都是以術科篩選的校系時，直接講原因
function unknownTabName(vis){
  const u = vis.filter(r=> r.ev.status==="unknown");
  return u.length && u.every(r=> isSkillKind(r.kind)) ? "看術科（無法判斷）" : "尚無法判斷";
}
function pillLabel(status, idx, ev, kind){
  if(status==="unknown") return {cls:"unknown", label: isSkillKind(kind) ? "以術科篩選" : "尚無法判斷"};
  // 未達門檻／分數未填齊：直接用紅色標示、不顯示競爭力指數的數字（這兩種情況下數字沒有參考意義，還容易誤導）
  if(status==="fail") return {cls:"alert", stripe:"bad", label: (ev && ev.screenOnly) ? "低於篩選分數" : "未達門檻"};
  if(status.indexOf("partial-")===0) return {cls:"alert-soft", stripe:"bad", label:"分數未填齊"};
  // 已過學測篩選、但沒有學測檢定可算競爭力指數：別寫「尚無法判斷」（會跟「符合門檻」分頁和篩選那行矛盾）
  if(idx==null) return {cls:"unknown", label: (kind==="MUSIC"||kind==="ART"||kind==="PE") ? "學測已過・術科另計" : (ev && ev.isNew ? "116 檢定已過" : "學測篩選已過")};
  const cls = idx>=65 ? "good" : idx>=40 ? "warn" : "bad";
  return {cls, label:`${idx}分`, n: idx, tag: passTag(ev)};
}
function pillHtml(pill, extraCls){
  // 有競爭力指數的：數字由 theme.css 從 0 跳到這個值（.count）；真正的文字留在 .pn 裡（讀螢幕軟體、測試讀到的都是最後的值）
  const n = pill.n!=null;
  return `<div class="pillcol"><div class="pill ${pill.cls}${n? " count":""}${extraCls? " "+extraCls:""}"${n? ` style="--to:${pill.n}"`:""}>${n? `<span class="pn">${pill.label}</span>` : pill.label}</div>${pill.tag? `<div class="mini ${pill.tag.cls}" title="對照 115 年各項標準的第一階段把握，不是錄取機率">${pill.tag.label}</div>`:""}</div>`;
}

// 手機上一次畫上千筆會讓頁面長到滑不完：每次先顯示 LIST_PAGE 筆，按「顯示更多」再接著加
const LIST_PAGE = 30;
function renderList(){
  const el = document.getElementById("resultList");
  const vis = visibleResults();
  const rows = vis.filter(r=> currentTier==="all" || tierGroup(r.ev.status)===currentTier );
  document.getElementById("resultsTitle").textContent = `符合結果（共 ${rows.length} 筆）`;
  renderSearchNote(vis.length, rows.length);
  if(rows.length===0){
    const q = majorQuery.trim();
    if(q && currentResults.length && vis.length===0){
      el.innerHTML = `<div class="empty">找不到符合「${escHtml(q)}」的校系。<br>可以換個寫法（例如用全名、少打幾個字），或檢查左側的地區／學校屬性／科系類型／已選學校條件，這些條件也會一併篩掉校系。</div>`;
    } else if(q && vis.length){
      el.innerHTML = `<div class="empty">「${escHtml(q)}」在這個分頁沒有結果，但在其他分頁有 ${vis.length} 筆，請點上方分頁查看，或點「全部」。</div>`;
    } else {
      el.innerHTML = '<div class="empty">此分類目前沒有結果。</div>';
    }
    return;
  }
  el.innerHTML = "";
  const more = document.createElement("button");
  more.type = "button"; more.className = "more-btn";
  let shown = 0;
  const addPage = ()=> rows.slice(shown, shown += LIST_PAGE).forEach((r,idx)=>{
    const row = document.createElement("div");
    row.className = "row row-in";   // 依序滑入（theme.css；關掉動態效果的人不播）
    row.style.setProperty("--i", Math.min(idx, 12));
    const pill = pillLabel(r.ev.status, r.idx, r.ev, r.kind);
    const quota = r.major.new116 ? r.major.q116 : (r.major.years["115"]||[])[3];
    const miss = missingSubjects(r.ev);
    row.innerHTML = `
      <div class="tier-stripe" style="background:var(--${pill.stripe||pill.cls})"></div>
      <div class="main">
        <div class="school">${r.school}</div>
        <div class="major">${r.major.name}${r.major.instrument? '・'+r.major.instrument:''}</div>
        ${screenLine(r.ev)}
        ${miss.length? `<div class="miss-line">尚未填：${miss.join("、")}</div>`:''}
        ${r.ev.status==="unknown" && (r.kind==="MUSIC"||r.kind==="ART"||r.kind==="PE")? `<div class="skill-line">第一階段沒有學測檢定，以術科篩選（本站無法判斷）</div>`:''}
        ${y116Line(r)}
        <div class="tags"><span class="tag">${r.major.category}</span><span class="tag">${kindLabel(r.kind)}</span><span class="tag">${r.region}部・${r.schoolType}・${r.tierLabel}</span>${r.onlyLatestYear? '<span class="info-tag">僅115年資料</span>':''}${r.sensitive? '<span class="info-tag warn-tag">換算年度敏感</span>':''}</div>
      </div>
      <button type="button" class="fav-btn" data-fav="${favId(r)}" aria-pressed="false" aria-label="加入我的志願" title="加入我的志願">☆</button>
      <div class="quota">${r.major.new116 ? 116 : 115}年名額 <br>${quota!=null? quota : '—'}${fbLine(r)}</div>
      ${pillHtml(pill)}
    `;
    row.tabIndex = 0; row.setAttribute("role", "button");
    row.addEventListener("keydown", (e)=>{ if(e.target===row && (e.key==="Enter" || e.key===" ")){ e.preventDefault(); openDetail(r); } });
    row.addEventListener("click", ()=> openDetail(r));
    row.querySelector(".fav-btn").addEventListener("click", ev=>{ ev.stopPropagation(); favToggle(r); });
    el.insertBefore(row, more);
  });
  const page = ()=>{
    addPage();
    more.hidden = shown >= rows.length;
    more.textContent = `顯示更多（還有 ${rows.length - shown} 筆）`;
    if(typeof favRefresh === "function") favRefresh();   // 新加的列也要顯示已收藏的星號
  };
  el.appendChild(more);
  more.addEventListener("click", page);
  page();
}
function y116Line(r){
  const T = window.Y116A; if(!T) return "";
  const nw = r.major.new116 ? `<div class="y116-line">116 年新設或改名：只比對 116 檢定，沒有歷年篩選分數</div>` : screen116Changed(r.major) ? `<div class="y116-line"><em class="y116-chg">116 篩選公式有變</em>：115 年的篩選分數不適用，這裡只比對檢定</div>` : "";
  const chg = c => c ? ' <em class="y116-chg">與 115 不同</em>' : "";
  // APCS 組、資安組：116 的檢定級分與篩選倍率
  let apcs = "";
  const a = T.ap && T.ap[r.major.code];
  if(a === 0) apcs = `<div class="y116-line">116 APCS 名單未列出這個校系（可能停招或改名）</div>`;
  else if(a){
    const part = (nm, chk, mul) => chk==null && mul==null ? "" : `${nm}${chk!=null ? " " + chk + " 級" : " 不檢定"}${mul!=null ? "（篩選 " + mul + " 倍）" : ""}`;
    const ps = [part("識讀", a[0], a[1]), part("實作", a[2], a[3])].filter(Boolean).join("、");
    const me = [["f-apcsConcept", a[0]], ["f-apcsImpl", a[2]]].some(([id, need]) => { const v = (document.getElementById(id)||{}).value; return need!=null && v!=="" && v!=null && Number(v) < need; });
    apcs = `<div class="y116-line">116 APCS：${ps}；名額 ${a[4]}${chg(a[5])}${me ? ' <em class="y116-warn">你的 APCS 未達 116 檢定</em>' : ""}</div>`;
  }
  const n = T.d[r.major.code];
  if(!n) return `<div class="y116-line">116 預告未列出這個校系（可能停招、改名或分組）</div>${apcs}${nw}`;
  const s = n[0].length ? n[0].map(i=>T.subj[i]).join("、") : "不採學測科目";
  // 英聽：116 已公布各校系的檢定等級（名單不含新增與公費生校系，沒把握的不顯示）；你填的等級不夠就提醒
  let lis = "";
  const l = T.l && T.l[r.major.code];
  if(l){
    if(l[0]){
      const mine = (document.getElementById("f-listen")||{}).value || "";
      const ORD = {A:3, B:2, C:1, F:0};
      lis = `・英聽 ${l[0]} 級${chg(l[1])}` + (mine && ORD[mine] < ORD[l[0]] ? ` <em class="y116-warn">你的英聽未達 116 標準</em>` : "");
    } else if(l[1]) lis = `・<em class="y116-chg">116 不檢定英聽</em>`;
  }
  return `<div class="y116-line">116 學測參採：${s}${chg(n[1])}${lis}</div>${apcs}${nw}`;
}
// 115 年繁星＋個申沒招滿、流到分發的名額（stage2_build 的 fenfa_back，灰色小字，站長要求不要太突出）
function fbLine(r){
  const f = window.Y116A && window.Y116A.fb && window.Y116A.fb[r.major.code];
  return f ? `<span class="fb-line" title="繁星推薦與個人申請沒招滿的名額，會流到分發入學${f[1] ? "；分發和個人申請的分組不同，只能算整個學系" : ""}">（${f[1] ? "整個學系" : ""}缺額 ${f[0]}，流到分發）</span>` : "";
}
function escHtml(s){ return String(s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function renderSearchNote(visCount, shownCount){
  const el = document.getElementById("majorSearchNote");
  const clr = document.getElementById("majorSearchClear");
  const q = majorQuery.trim();
  clr.hidden = !majorQuery;
  if(!q){ el.textContent = "可輸入校名或系名關鍵字，多個關鍵字用空格隔開（需同時符合），也可用「台大」「清大」「資工」這類簡稱。"; return; }
  if(!currentResults.length){ el.innerHTML = `已記下搜尋「<b>${escHtml(q)}</b>」，按左側「開始分析」（或在這裡按 Enter）就會只分析符合的校系。`; return; }
  el.innerHTML = `搜尋「<b>${escHtml(q)}</b>」：全部分頁共 <b>${visCount}</b> 筆，目前分頁顯示 <b>${shownCount}</b> 筆。${searchNote? " "+escHtml(searchNote) : ""}`;
}
let _searchTimer = null;
function applyMajorSearch(){
  searchNote = "";
  if(currentResults.length){
    // 目前分頁沒有、但「全部」有時，自動切到「全部」，讓人直接看到想找的校系
    const terms = queryTerms(majorQuery);
    if(terms.length && currentTier!=="all"){
      const vis = visibleResults();
      if(!vis.some(r=> tierGroup(r.ev.status)===currentTier) && vis.length){ currentTier = "all"; searchNote = "（這個分頁沒有，已幫你切到「全部」）"; }
    }
    renderTabs(); renderList();
  } else renderSearchNote(0, 0);
}
(function(){
  const inp = document.getElementById("majorSearch"), clr = document.getElementById("majorSearchClear");
  inp.addEventListener("input", ()=>{ majorQuery = inp.value; clr.hidden = !majorQuery; clearTimeout(_searchTimer); _searchTimer = setTimeout(applyMajorSearch, 150); });
  inp.addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); clearTimeout(_searchTimer); majorQuery = inp.value; if(!currentResults.length) runAnalysis(); else applyMajorSearch(); } });
  clr.addEventListener("click", ()=>{ inp.value = ""; majorQuery = ""; applyMajorSearch(); inp.focus(); });
})();
function kindLabel(k){ return {GENERAL:"一般", APCS:"APCS", MUSIC:"音樂", ART:"美術", PE:"體育"}[k]||k; }

// 限制所有數字輸入框即時夾在 min~max 範圍內（例如學測級分 0–15），避免手動輸入超出範圍的數字
document.querySelectorAll('input[type="number"]').forEach(inp=>{
  inp.addEventListener("input", ()=>{
    if(inp.value==="") return;
    let v = Number(inp.value);
    if(isNaN(v)) return;
    const min = inp.min===""? null : Number(inp.min);
    const max = inp.max===""? null : Number(inp.max);
    if(min!=null && v<min) v = min;
    if(max!=null && v>max) v = max;
    if(/^f-(chinese|english|mathA|mathB|social|science|apcs)/.test(inp.id)) v = Math.round(v);   // 級分、APCS 等級沒有小數
    if(String(v)!==inp.value) inp.value = v;
  });
});

document.getElementById("runBtn").addEventListener("click", runAnalysis);
// 這一頁要按按鈕才重算（其他工具是邊打邊算）：分析後又改了成績或條件，就提醒結果是舊的
["input","change","click"].forEach(t=> document.querySelector(".ticket").addEventListener(t, (e)=>{
  if(!currentResults.length || e.target.id==="schoolSearch") return;
  if(t==="click" && !(e.target.closest && e.target.closest(".chip"))) return;
  document.getElementById("staleNote").hidden = false;
}));
document.getElementById("resetBtn").addEventListener("click", ()=>{
  document.querySelectorAll('.ticket input').forEach(i=>i.value="");
  document.querySelectorAll('.ticket select').forEach(s=>s.value="");
  selectedCats.clear(); selectedRegions.clear(); selectedTypes.clear(); selectedSchools.clear();
  document.querySelectorAll('.chip.on').forEach(c=>c.classList.remove('on'));
  document.querySelectorAll('#schoolGroups .chip').forEach(c=>c.classList.remove('school-hidden'));
  document.querySelectorAll('#schoolGroups .school-group-title, #schoolGroups .chipset').forEach(el=> el.style.display = "");
  updateSchoolSelCount();
  document.getElementById("f-stdYear").value = "115";
  document.getElementById("f-useTier").checked = false;
  renderConv();
  setTicketTab("scores");
  currentResults = [];
  majorQuery = ""; searchNote = ""; document.getElementById("majorSearch").value = ""; document.getElementById("majorSearchClear").hidden = true;
  document.getElementById("majorSearchNote").textContent = "可輸入校名或系名關鍵字，多個關鍵字用空格隔開（需同時符合），也可用「台大」「清大」「資工」這類簡稱。";
  document.getElementById("resultList").innerHTML = '<div class="empty empty-guide"><p class="eg-h">三步驟看落點</p><ol class="eg-steps"><li><b>填級分</b>在「成績輸入」填學測各科級分，沒考的科目留空。</li><li><b>按「開始分析」</b>列出各校系第一階段的對照結果。</li><li><b>點校系看詳細</b>三年篩選分數、名額變化；按 ☆ 加入我的志願。</li></ol><p class="eg-h">結果標籤怎麼看</p><ul class="eg-legend"><li><span class="mini good">高於標準</span>通過檢定與篩選，各項標準都有餘裕（另有「略高於標準」「剛好過標準」）</li><li><span class="pill alert">未達門檻</span>至少一科低於檢定標準，或低於 115 年篩選分數</li><li><span class="pill alert-soft">分數未填齊</span>這個校系要看的科目你還沒填</li><li><span class="pill good">97分</span>競爭力指數試算，只是參考，不是錄取機率</li></ul></div>';
  document.getElementById("resultsTitle").textContent = "符合結果";
  document.getElementById("staleNote").hidden = true;
  document.getElementById("tierTabs").innerHTML = "";
});

// ---------- detail sheet ----------
function openDetail(r){
  const overlay = document.getElementById("overlay");
  const sheet = document.getElementById("sheet");
  const pill = pillLabel(r.ev.status, r.idx, r.ev, r.kind);
  const row115 = r.major.years["115"];
  const quota = {"113":null,"114":null,"115":null};
  YEARS.forEach(y=>{ const row=r.major.years[y]; quota[y]= row? row[3]:null; });
  const maxQ = Math.max(1, ...Object.values(quota).map(v=> v==null?0:Number(v)||0));

  // 打開時長條由下往上長出來、數字從 0 數上去（2026-11-30）；依序延遲 150ms，關掉動態效果的人直接看到結果
  const barsHtml = YEARS.map((y,i)=>{
    const v = quota[y];
    const h = v==null? 2 : Math.max(4, Math.round((Number(v)/maxQ)*96));
    return `<div class="bar-col">
      <div class="bar-val"${v==null? '' : ` data-v="${v}" style="animation-delay:${i*150+250}ms"`}>${v==null? '' : v}</div>
      <div class="bar" style="height:${h}px; background:${YEAR_COLOR[y]}; animation-delay:${i*150}ms"></div>
      <div class="bar-label">${YEAR_LABEL[y]}</div>
      ${v==null? '<div class="bar-missing">無資料</div>':''}
    </div>`;
  }).join("");

  const careerText = D.categoryCareers && D.categoryCareers[r.major.category];

  // ---------- 近三年「第二階段篩選」分數變化（用校系公告的篩選順序欄位，而非第一階段檢定標準） ----------
  // 每個「篩選順序X」欄位的原始文字通常是「科目/公式名稱＋數字」（如「自然13」「數學A14」
  // 「體育百分等級75.22」「(素描+彩繪技法+創意表現)201」），數字可能是篩選倍率、也可能是加總後的
  // 篩選分數，本資料集無法區分兩者的量綱；不同欄位（不同篩選輪次／不同公式）代表的單位不同，
  // 因此每個欄位各自畫一張小圖、各自的縱軸尺度，不合併成同一張圖（避免把不同量綱的數字誤導成可比較）。
  const selCols = [];
  r.header.forEach((colName,i)=>{ if(colName && colName.startsWith("篩選順序")) selCols.push({i, name:colName}); });

  // ---- 依「公式內容」而非「欄位位置」對齊三年的篩選數字 ----
  // 同一條篩選公式（如「英文+數學A+自然」）在不同學年度常被排在不同輪次（例如113年排在「篩選順序二」、
  // 114/115年排在「篩選順序一」）；若單純依欄位位置（篩選順序幾）把三年湊在一起，會把不同公式的數字連成
  // 同一條趨勢線。因此這裡以公式文字（忽略括號與科目順序）為鍵對齊；同一年內若同一公式出現多次
  // （不同輪次各有一個門檻），以「數值最接近」的配對方式與其他年度對齊。公式文字本身不同的篩選
  // （校系更改了篩選公式），不會被連成同一條線，各自獨立呈現。
  let anyImpossible = false;
  const selKey = label => { const l = String(label||"").replace(/[\s()（）]/g,""); return l ? l.split("+").sort().join("+") : ""; };
  const roundName = n => n.replace("篩選順序","第") + "輪";
  const selSeries = [];
  [...YEARS].reverse().forEach(y=>{            // 由最新學年度往回對齊，圖表順序也以最新學年度的輪次為準
    const row = r.major.years[y];
    if(!row) return;
    const entries = [];
    selCols.forEach(c=>{
      const parsed = parseSelValue(row[c.i]);
      if(!parsed) return;
      parsed.impossible = isImpossibleComposite(r.major, c.i, y);
      if(parsed.impossible) anyImpossible = true;
      entries.push({name:c.name, parsed, key: selKey(parsed.label) || ("#"+c.name)});
    });
    const byKey = {};
    entries.forEach(e=>{ (byKey[e.key] = byKey[e.key] || []).push(e); });
    Object.keys(byKey).forEach(k=>{
      const es = byKey[k];
      const cands = selSeries.filter(s=> s.key===k && !s.pts[y]);
      const pairs = [];
      es.forEach((e,ei)=> cands.forEach((s,si)=> pairs.push({ei, si, d: Math.abs(e.parsed.value - s.lastVal)})));
      pairs.sort((a,b)=> a.d-b.d || a.ei-b.ei);
      const usedE = new Set(), usedS = new Set();
      pairs.forEach(pr=>{
        if(usedE.has(pr.ei) || usedS.has(pr.si)) return;
        usedE.add(pr.ei); usedS.add(pr.si);
        const s = cands[pr.si], e = es[pr.ei];
        s.pts[y] = e.parsed; s.cols[y] = e.name; s.lastVal = e.parsed.value;
        if(!s.label && e.parsed.label) s.label = e.parsed.label;
      });
      es.forEach((e,ei)=>{
        if(usedE.has(ei)) return;
        const s = {key:k, label:e.parsed.label||null, pts:{}, cols:{}, lastVal:e.parsed.value};
        s.pts[y] = e.parsed; s.cols[y] = e.name;
        selSeries.push(s);
      });
    });
  });

  function buildSelChart(s){
    const present = YEARS.map(y=>({y, p:s.pts[y]})).filter(o=>o.p);
    const vals = present.map(o=>o.p.value);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const span = hi - lo;
    const pad = span>0 ? span*0.25 : Math.max(Math.abs(hi)*0.15, 1);
    const yMin = lo-pad, yMax = hi+pad;
    const W=210, H=118, L=10, R=10, T=22, B=22;
    const plotW = W-L-R, plotH = H-T-B;
    const xFor = yi => L + plotW*yi/2;
    const yFor = v => (yMax===yMin) ? (T+plotH/2) : (T + plotH*(yMax-v)/(yMax-yMin));
    const xLabels = YEARS.map((y,yi)=> `<text x="${yi===0? 2 : yi===2? W-2 : xFor(yi)}" y="${H-6}" font-size="9.5" fill="var(--muted)" text-anchor="${yi===0? "start" : yi===2? "end" : "middle"}">${YEAR_LABEL[y]}</text>`).join("");
    const pts = YEARS.map((y,yi)=> s.pts[y] ? {x:xFor(yi), y:yFor(s.pts[y].value), val:s.pts[y].value, raw:s.pts[y].raw, yr:y, bad:s.pts[y].impossible} : null);
    // 打開時的動畫（2026-11-30，和 /scores/ 的圖同一套）：線一段段畫出、底下填色、點與數字依序出現、最後一年的數字從前一年滾上去。
    // 最後停在完整的圖；關掉動態效果的人直接看到完整的圖（CSS 只在 prefers-reduced-motion: no-preference 時動）
    let path = "", area = "", k = 0;
    const base = H-B, dl = ms => ` style="animation-delay:${ms}ms"`;
    pts.forEach((p,i)=>{
      if(!p) return;
      const prev = i>0 ? pts[i-1] : null;
      if(prev){
        const len = Math.hypot(p.x-prev.x, p.y-prev.y).toFixed(1);
        area += `<polygon class="ar" points="${prev.x},${prev.y} ${p.x},${p.y} ${p.x},${base} ${prev.x},${base}"${dl(450)}/>`;
        path += `<line class="ln" x1="${prev.x}" y1="${prev.y}" x2="${p.x}" y2="${p.y}" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" style="--len:${len};animation-delay:${k*450}ms"/>`;
        k++;
      }
    });
    const lastI = pts.reduce((a,p,i)=> p? i : a, -1), prevP = lastI>0 ? pts[lastI-1] : null;
    const labels = pts.map((p,i)=> p? `<text class="lab${i===lastI && prevP && !p.bad && !prevP.bad ? ' roll' : ''}" x="${p.x}" y="${p.y-8}" font-size="10.5" fill="${p.bad?'var(--bad)':'var(--ink)'}" text-anchor="middle" font-weight="700"${i===lastI && prevP ? ` data-from="${prevP.val}" data-to="${p.val}"` : ''}${dl(i*450)}>${p.bad?'⚠ ':''}${p.val}</text>` : "").join("");
    const dots = pts.map((p,i)=> p? `<circle class="pt" cx="${p.x}" cy="${p.y}" r="4" fill="${p.bad?'var(--bad)':'var(--accent)'}"${dl(i*450)}><title>${YEAR_LABEL[p.yr]}：${p.raw}${p.bad?'（⚠ 此數字超過科目組合的級分上限，疑似資料轉錄錯誤，待官方原始公告複查，詳見頁尾說明）':''}</title></circle>` : "").join("");
    const colNames = YEARS.filter(y=>s.cols[y]).map(y=>({y, n:s.cols[y]}));
    const sameCol = colNames.every(o=> o.n===colNames[0].n);
    const titleTxt = sameCol ? (colNames[0].n + (s.label? '・'+s.label : '')) : (s.label || colNames[0].n);
    const subTxt = sameCol ? "" : colNames.map(o=> YEAR_LABEL[o.y].replace("學年","") + "年" + roundName(o.n)).join("・");
    return `<div class="sel-chart-card">
        <div class="sel-chart-title">${titleTxt}</div>${subTxt? `<div class="sel-chart-sub">${subTxt}</div>` : ""}
        <svg class="sel-svg anim" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${xLabels}${area}${path}${labels}${dots}</svg>
      </div>`;
  }

  const selChartsHtml = selSeries.length ? `<div class="sel-chart-grid">${selSeries.map(buildSelChart).join("")}</div>` : "";

  // 原始公式文字（含無法轉成單一數字的欄位，如複合條件或同級分超額說明），逐年列出供完整參考；
  // 數學上不可能的門檻數字（見上方 isImpossibleComposite）額外標示 ⚠ 並附提示文字
  const formulaHtml = YEARS.map(y=>{
    const row = r.major.years[y];
    if(!row) return `<div><span class="yr">${YEAR_LABEL[y]}：</span>無資料</div>`;
    const vals = selCols.map(c=> row[c.i] && row[c.i]!=="--" ? {text:row[c.i], bad:isImpossibleComposite(r.major, c.i, y)} : null).filter(Boolean);
    const text = vals.length
      ? vals.map(v=> v.bad? `<span style="color:var(--bad); font-weight:700;" title="此數字超過科目組合的級分上限，疑似資料轉錄錯誤，待官方原始公告複查">⚠ ${v.text}</span>` : v.text).join("、")
      : "（無篩選順序資料 / 檢定通過即可）";
    return `<div><span class="yr">${YEAR_LABEL[y]}：</span>${text}</div>`;
  }).join("");

  const missAll = missingSubjects(r.ev);
  const checksHtml = r.ev.checks.map(c=>{
    if(c.screenRound){
      const col = c.pass? "var(--good)" : "var(--bad)";
      return `<div class="subject-detail"><b>${c.label}</b>　115 年篩選分數：${c.cutoff}　你的：${c.sum}（${c.diff>=0?"+":""}${c.diff}）　－　<span style="color:${col}">${c.pass? "高於或等於篩選分數" : "低於篩選分數，第一階段可能被篩掉"}</span></div>`;
    }
    const statusTxt = c.pass===null? (c.screen? "第二階段篩選會採計這一科，你還沒填，無法判斷" : "你還沒填這一科，無法判斷") : (c.pass? "已達門檻" : "未達門檻");
    const color = c.pass===null? "var(--muted)" : (c.pass? "var(--good)":"var(--bad)");
    const mine = (c.core && c.userOrd!=null) ? `　你的：${c.score} 級分＝${LEVEL_NAME[c.userOrd]}` : "";
    return `<div class="subject-detail"><b>${c.label}</b>　要求：${c.req}${mine}　－　<span style="color:${color}">${statusTxt}</span></div>`;
  }).join("") || '<div class="subject-detail">此管道沒有可自動比對的檢定門檻，或所有欄位皆為「無限制」。</div>';

  const genderNote = r.major.gender && r.major.gender!=="無" ? `　・限${r.major.gender}生` : "";

  sheet.innerHTML = `
    <div class="sheet-top">
      <div>
        <h3>${r.major.name}${r.major.instrument? '・'+r.major.instrument:''}</h3>
        <div class="school-line">${r.school}${r.prevName? '（'+r.prevName+'）':''}　・　${kindLabel(r.kind)}類　・　${r.region}部・${r.schoolType}・${r.tierLabel}${genderNote}${r.onlyLatestYear? '　・　僅115學年度有資料（無113/114歷史可比較，可能為新設或近期調整）':''}${r.major.new116? '　・　116 年新設或改名，沒有歷年資料，只比對 116 檢定':''}</div>
      </div>
      <button class="close-btn" id="closeSheet" aria-label="關閉">✕</button>
    </div>
    <span class="pill ${pill.cls} detail-pill">${pill.label}</span>${pill.tag? ` <span class="mini ${pill.tag.cls}">${pill.tag.label}</span>`:""}
    <button type="button" class="ai-link-btn fav-detail" data-fav="${favId(r)}" aria-pressed="false">☆ 加入我的志願</button>
    <a class="ai-link-btn" href="/placementtw-brand-demo/interview/?target=${encodeURIComponent(r.school + " " + r.major.name)}&code=${encodeURIComponent(r.major.code)}">針對此校系模擬面試</a>
    <button type="button" class="ai-link-btn report-link" data-report="${escHtml(JSON.stringify({tool: "apply", school: r.school, dept: r.major.name + (r.major.instrument ? "・" + r.major.instrument : ""), code: r.major.code}))}">回報資料有誤</button>
    ${pill.tag? `<p class="detail-tagline">「${pill.tag.label}」是對照 116 檢定與 115 篩選分數的第一階段過關餘裕，不是錄取機率；篩選分數每年會隨報名人數變動，第二階段還要看備審資料與面試。</p>`:""}
    ${pill.cls==="alert" || pill.cls==="alert-soft" ? "" : (r.idxInfo? `<div class="block-title">競爭力指數試算（僅供參考，並非真實錄取機率）</div>
    <div class="subject-detail">
      綜合指數：<b>${r.idx} / 100</b><br>
      ・檢定達標程度（第二階段篩選採計科目加權計算）：${r.idxInfo.weightedMargin>=0?'+':''}${r.idxInfo.weightedMargin.toFixed(1)} 個等第
      ${r.idxInfo.minMultiplier!=null? `<br>・篩選寬鬆度（依最嚴格一輪篩選倍率 ${r.idxInfo.minMultiplier} 倍反推）：${r.idxInfo.selTerm>=0?'+':''}${r.idxInfo.selTerm.toFixed(1)} 分` : ''}
      <br>・招生名額規模（115年名額 ${r.idxInfo.quota} 人）：${r.idxInfo.quotaTerm>=0?'+':''}${r.idxInfo.quotaTerm.toFixed(1)} 分
      <br>・學校聲望分級（${r.tierLabel}）：${r.useTier? (r.idxInfo.tierTerm>=0?'+':'')+r.idxInfo.tierTerm.toFixed(1)+' 分' : '未計入（左側可勾選「計入聲望」）'}
    </div>
    <details class="hint-more"><summary>這個指數怎麼算？</summary><div class="hint">此指數把「檢定達標程度」「篩選寬鬆度」「名額規模」「學校聲望分級」四項用公式加權合併成 0–100 分，分數越高代表這四項條件相對越有利。學校聲望分級依台灣常見的通俗選校習慣（頂尖大學 > 中字輩 > 一般國立/市立 > 私立大學）給予加減分，屬主觀通俗分法、非校系品質的客觀排名。本資料集也沒有「歷年報名人數」與「實際上榜考生的分數分布」——這兩項才是換算成真正錄取百分比必須要有的東西，少了它們，這個指數本質上仍是換個算法包裝的估計，<b>不是統計意義上的錄取機率</b>，請勿當作精確的中籤率使用。</div></details>` : "")}

    ${selSeries.length? `<div class="block-title">近三年第二階段篩選分數變化</div>
      ${selChartsHtml}
      <details class="hint-more"><summary>這些圖怎麼看？</summary><div class="hint">每張圖是一條篩選公式；同一條公式在不同學年度可能排在不同輪次，圖表依公式內容對齊三年（標題下方會標出各年所在的輪次），公式改變的篩選則各自獨立呈現、不連線。數字可能是篩選倍率或加總篩選分數（依各校系公告而定），不同公式單位不同，因此各自用自己的縱軸呈現，彼此數字不可直接比較大小；上方「競爭力指數」中的「篩選寬鬆度」即依此欄位的最嚴格一輪倍率換算而來，但指數呈現的是換算後的加減分，與此處的原始倍率／分數不是同一種單位，不可直接比較。</div></details>
    ` : ""}

    <div class="block-title">近三年招生名額</div>
    <div class="bar-chart">${barsHtml}</div>

    <div class="block-title">你的成績比對（檢定依 116 年、篩選分數對照 115 年；你的級分用 ${r.stdYear} 學年度五標換算）</div>
    <div class="subject-detail" style="margin-bottom:8px;">換不同年度的五標：${["113","114","115"].map(y=>{ const g=tierGroup(r.byYear[y]); const t = g==="pass"?"達標":g==="fail"?"未達標":g==="partial"?"分數未填齊":"無法判斷"; const c = g==="pass"?"var(--good)":g==="fail"?"var(--bad)":"var(--muted)"; return `${y}：<b style="color:${c}">${t}</b>`; }).join("　")}${r.sensitive? '<br><span style="color:var(--warn)">這個校系的結果會隨五標年度翻轉，你的級分正好卡在邊緣，不要只看單一年度。</span>':''}</div>
    ${eitherMath(r.major, r.header, row115||[])? '<div class="subject-detail">這個校系同時訂數學A、數學B檢定，依簡章只要通過其中一科。</div>':''}
    ${missAll.length? `<div class="miss-box">尚未填：<b>${missAll.join("、")}</b>。補上這些成績後，分數與判斷會更準確。</div>`:''}
    ${checksHtml}

    <div id="s2Box" class="s2-box" data-code="${r.major.code}"></div>

    <div class="block-title">近三年第二階段篩選原始公式（參考用，未納入機會估算）</div>
    <div class="formula-list">${formulaHtml}</div>

    ${careerText? `<div class="block-title">${r.major.category}・可能的生涯方向</div>
    <div class="subject-detail">${careerText}　（依科系類型的常見出路概略介紹，僅供參考，實際出路依個人生涯規劃、雙主修／輔系等選擇而異。）</div>` : ""}
  `;
  sheet.querySelectorAll(".sel-svg .lab.roll").forEach(rollSelLabel);
  sheet.querySelectorAll(".bar-val[data-v]").forEach((t,i)=> countUp(t, i*150));
  document.getElementById("closeSheet").addEventListener("click", closeDetail);
  _lastFocus = document.activeElement;
  overlay.hidden = false;
  overlay.addEventListener("click", overlayClickClose);
  s2Fill(r);
  const fd = sheet.querySelector(".fav-detail"); if(fd){ fd.addEventListener("click", ()=>favToggle(r)); favRefresh(); }
  document.getElementById("closeSheet").focus();
}
/* 最後一年的數字從前一年滾到最後一年；字一開始就是最終值，關掉動態效果的人直接看到結果 */
function rollSelLabel(t){
  if(!window.matchMedia || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const from = +t.getAttribute("data-from"), to = +t.getAttribute("data-to");
  if(!isFinite(from) || !isFinite(to) || from===to) return;
  const dec = (String(to).split(".")[1]||"").length;
  let t0 = null; const dur = 700, wait = 900;
  const step = now => {
    if(t0==null) t0 = now + wait;
    const p = Math.min(1, Math.max(0, (now-t0)/dur)), e = 1-Math.pow(1-p,3);
    t.textContent = p<1 ? (from+(to-from)*e).toFixed(dec) : String(to);
    if(p<1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
/* 名額數字從 0 數到最終值，配合長條長出來的時間；字一開始就是最終值 */
function countUp(t, delay){
  if(!window.matchMedia || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const to = +t.getAttribute("data-v"); if(!isFinite(to) || to<=0) return;
  let t0 = null; const dur = 650;
  t.textContent = "0";
  const step = now => {
    if(t0==null) t0 = now + delay;
    const p = Math.min(1, Math.max(0, (now-t0)/dur)), e = 1-Math.pow(1-p,3);
    t.textContent = p<1 ? String(Math.round(to*e)) : String(to);
    if(p<1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// ---------- 第二階段指引（依甄選會校系分則；資料在 /assets/s2/<學校代碼>.json，開詳細頁時才下載該校一個小檔） ----------
const S2_V = "?v=202612171417";
const S2_CACHE = {};
const S2_WD = ["日","一","二","三","四","五","六"];
function s2Load(code){
  const sc = String(code).slice(0,3);
  if(!S2_CACHE[sc]){
    S2_CACHE[sc] = fetch("/placementtw-brand-demo/assets/s2/"+sc+".json"+S2_V).then(res=>{ if(!res.ok) throw new Error("HTTP "+res.status); return res.json(); })
      .catch(()=>{ delete S2_CACHE[sc]; return null; });
  }
  return S2_CACHE[sc];
}
// 民國年.月.日 → 「5/16（六）」；區間「至」→「～」
function s2Date(s, y){
  if(!s || s==="--") return "";
  const yy = Number(y) + 1911;
  return s.replace(/\d{3}\.(\d{1,2})\.(\d{1,2})/g, (m,a,b)=>{
    const d = new Date(yy, Number(a)-1, Number(b));
    return `${Number(a)}/${Number(b)}（${S2_WD[d.getDay()]}）`;
  }).replace(/至/g," ～ ");
}
function s2Link(t){
  return escHtml(t).replace(/https?:\/\/[A-Za-z0-9\-._~:\/?#\[\]@!$&'*+,;=%]+/g, u=>{
    let tail = "";
    while(!/(&amp;|&lt;|&gt;|&quot;|&#39;)$/.test(u) && /[.,;:!)\]]$/.test(u)){ tail = u.slice(-1) + tail; u = u.slice(0,-1); }
    return `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>${tail}`;
  });
}
// 備註常把「1.…2.…3.…」擠在同一段，在編號前面斷行
function s2Paras(list){
  const out = [];
  (list||[]).forEach(t=>{
    String(t).replace(/([。；;）)])(\d{1,2}[.．、])(?=[^\d])/g, "$1\n$2").split("\n").forEach(x=>{ x = x.trim(); if(x) out.push(x); });
  });
  return out;
}
function s2Paras2Html(list){ return s2Paras(list).map(x=>`<p>${s2Link(x)}</p>`).join(""); }
function s2Mult(m){ return m && m!=="--" ? "×"+String(m).replace(/^\*/,"") : ""; }
function s2Render(rec, y, r){
  const dt = rec.dt || [];
  const onlyReview = (rec.s2||[]).every(x=>x[0]==="審查資料");
  const dateRows = [
    ["寄發／公告第二階段通知", s2Date(dt[0], y) || "—"],
    ["審查資料繳交截止", s2Date(dt[1], y) || "—"],
    ["指定項目甄試日期", s2Date(dt[2], y) || (onlyReview ? "無到校甄試（僅審查資料）" : "—")],
    ["榜示", s2Date(dt[3], y) || "—"],
    ["總成績複查截止", s2Date(dt[4], y) || "—"],
  ];
  const dateHtml = `<div class="s2-grid">${dateRows.map(x=>`<div class="s2-k">${x[0]}</div><div class="s2-v">${escHtml(x[1])}</div>`).join("")}</div>`;

  // 第一階段：學測（含檢定、篩選倍率、採計倍率）
  const dash = v => (v && v!=="--") ? escHtml(v) : "—";
  const multT = v => (v && v!=="--") ? escHtml("×"+String(v).replace(/^\*/,"")) : "—";
  const s1Html = (rec.s1&&rec.s1.length) ? `<table class="s2-tbl"><thead><tr><th>學測科目</th><th>檢定</th><th>篩選倍率</th><th>採計倍率</th></tr></thead><tbody>${rec.s1.map(x=>`<tr><td>${escHtml(x[0])}</td><td>${dash(x[1])}</td><td>${dash(x[2])}</td><td>${multT(x[3])}</td></tr>`).join("")}</tbody></table>` : "";
  // 116 學年度學測參採科目（甄選會預告：只有科目，還沒有標準與倍率；只顯示，不參與落點計算）
  const S6 = ["國文","英文","數學A","數學B","社會","自然"];
  const n6Html = rec.nw
    ? `<p class="s2-116"><b>116 年新設或改名的校系：</b>113–115 年查無同名資料，沒有歷年篩選分數可以比較；上表是 116 年的規定。</p>`
    : rec.c6
    ? (rec.df && rec.df.length ? `<div class="s2-116"><b>和 115 年不同：</b><ul class="s2-df">${rec.df.map(x=>`<li>${escHtml(x)}</li>`).join("")}</ul><em class="s2-chg">採計或檢定有變時，歷年分數不適合直接比較。</em></div>` : `<p class="s2-116">名額、檢定、篩選倍率、採計倍率和 115 年相同。</p>`)
    : rec.n6
    ? `<p class="s2-116"><b>116 年學測參採科目（檢定、倍率篩選、採計）：</b>${escHtml(rec.n6.s.length ? rec.n6.s.map(i=>S6[i]).join("、") : "不採學測科目")}。${rec.n6.c ? `<em class="s2-chg">和上表 ${escHtml(y)} 年用到的科目不同</em>，準備時以 116 年為準。` : `和上表 ${escHtml(y)} 年相同。`}確切內容以 116 學年度簡章為準。</p>`
    : `<p class="s2-116"><b>116 年：</b>各校的 116 年預告裡沒有名稱相同的校系（可能停招、改名或分組），請以 116 學年度簡章為準。</p>`;
  const apHtml = (rec.ap&&rec.ap.length) ? `<div class="s2-sub s2-sub2">APCS（大學程式設計先修檢測）</div><table class="s2-tbl"><thead><tr><th>項目</th><th>檢定</th><th>篩選</th></tr></thead><tbody>${rec.ap.map(x=>`<tr><td>${escHtml(x[0])}</td><td>${dash(x[1])}</td><td>${dash(x[2])}</td></tr>`).join("")}</tbody></table>` : "";
  const shHtml = rec.sh ? `<div class="s2-sub s2-sub2">術科／專業項目（占 ${escHtml(rec.sh.p)}）</div><table class="s2-tbl"><thead><tr><th>項目</th><th>檢定</th><th>篩選</th><th>採計倍率</th></tr></thead><tbody>${rec.sh.it.map(x=>`<tr><td>${escHtml(x[0])}</td><td>${dash(x[1])}</td><td>${dash(x[2])}</td><td>${multT(x[3])}</td></tr>`).join("")}</tbody></table>` : "";
  // 甄選總成績 = 學測 + 第二階段（+ 術科）
  let scoreRows = "";
  if(rec.se) scoreRows += `<tr><td>學科能力測驗（上表各科依採計倍率加權）</td><td class="s2-pct">${escHtml(rec.se)}</td></tr>`;
  (rec.s2||[]).forEach(x=>{
    const chk = x[1] && x[1]!=="--" ? `<div class="s2-small">檢定：${escHtml(x[1])}</div>` : "";
    scoreRows += `<tr><td>${escHtml(x[0])}${chk}</td><td class="s2-pct">${escHtml(x[2])}</td></tr>`;
  });
  if(rec.sh) scoreRows += `<tr><td>術科／專業項目（詳見上方）</td><td class="s2-pct">${escHtml(rec.sh.p)}</td></tr>`;
  const scoreHtml = `<table class="s2-tbl"><thead><tr><th>甄選總成績項目</th><th class="s2-pct">占比</th></tr></thead><tbody>${scoreRows}</tbody></table>`;

  const rvHtml = rec.rv ? rec.rv.map(g=>`<div class="s2-rv"><b>${escHtml(g[0])}</b>：${g[1].map(escHtml).join("；")}</div>`).join("") : `<div class="s2-rv">${escHtml(rec.rvt||"")}</div>`;
  const quotaBits = [];
  quotaBits.push([rec.c6 ? "116 校系代碼" : "校系代碼", rec.c6 || r.major.code]);
  quotaBits.push(["招生名額", rec.q]);
  quotaBits.push(["預計甄試人數", rec.pl]);
  if(rec.gd) quotaBits.push(["性別要求", rec.gd]);
  if(rec.ext){
    const e = rec.ext, parts = [];
    if(e[0]) parts.push("原住民 "+e[0]); if(e[1]) parts.push("離島 "+e[1]); if(e[2]) parts.push("願景計畫 "+e[2]);
    if(parts.length) quotaBits.push(["外加名額", parts.join("、")]);
  }
  if(rec.fee) quotaBits.push(["指定項目甄試費", "NT$ "+rec.fee]);
  const quotaHtml = `<div class="s2-grid">${quotaBits.map(x=>`<div class="s2-k">${x[0]}</div><div class="s2-v">${escHtml(x[1])}</div>`).join("")}</div>`;
  const tbHtml = rec.tb && rec.tb.length ? `<div class="s2-sub">甄選總成績同分時的參酌順序</div><div class="s2-lines">${rec.tb.map(t=>`<div>${escHtml(t)}</div>`).join("")}</div>` : "";
  const ovHtml = rec.ov ? `<div class="s2-sub">第一階段同級分超額時的篩選方式</div><div class="s2-lines">${escHtml(rec.ov)}</div>` : "";

  return `
    <div class="s2-head"><span>${Number(y)} 學年度個人申請・校系分則（完整內容）</span></div>
    ${rec.y ? `<p class="s2-116"><em class="s2-chg">116 年分則裡沒有名稱相同的校系（可能停招、改名或分組），下面是 115 年的資料，只供參考。</em></p>` : ""}
    <div class="s2-sub">基本資料</div>${quotaHtml}${rec.fb ? `<div class="s2-small s2-fb">115 年這個${rec.fb[1] ? "學系（各組合計）" : "校系"}的繁星推薦與個人申請，共有 ${rec.fb[0]} 個名額沒招滿，流到分發入學（依分發會公布的回流後名額推算${rec.fb[1] ? "；分發和個人申請的分組不同，只能算整個學系" : ""}）。</div>` : ""}
    <div class="s2-sub">重要日期</div>${dateHtml}
    <div class="s2-sub">第一階段：學測篩選與採計</div>${s1Html}${n6Html}${apHtml}${shHtml}
    <div class="s2-sub">甄選總成績怎麼算</div>${scoreHtml}
    ${tbHtml}${ovHtml}
    <div class="s2-sub">第二階段指定項目</div>
    <div class="s2-rvt">審查資料項目（代碼對照簡章「貳、分則」乙）</div>${rvHtml}
    ${rec.rd? `<div class="s2-note"><b>審查資料說明</b>${s2Paras2Html([rec.rd])}</div>` : ""}
    ${rec.ed && rec.ed.length? `<div class="s2-note"><b>甄試說明</b>${s2Paras2Html(rec.ed)}</div>` : ""}
    ${rec.nt && rec.nt.length? `<div class="s2-sub">學校備註</div><div class="s2-note" style="margin-top:0">${s2Paras2Html(rec.nt)}</div>` : ""}
    <div class="hint s2-src">資料依大學甄選入學委員會公告的 ${Number(y)} 學年度個人申請校系分則整理，「—」代表分則該欄為「--」（無）；日期、名額、費用等如與學校或甄選會最新公告不同，一律以官方公告為準。<a href="https://www.cac.edu.tw/" target="_blank" rel="noopener noreferrer">前往甄選會網站</a></div>`;
}
function s2Fill(r){
  const box = document.getElementById("s2Box");
  if(!box) return;
  const code = r.major.code;
  box.innerHTML = '<div class="block-title">第二階段指引</div><div class="s2-load">載入中…<span class="nb-bar" aria-hidden="true"></span></div>';
  s2Load(code).then(file=>{
    if(!box.isConnected || box.dataset.code !== String(code)) return;
    let html;
    if(file === null) html = '<div class="s2-none">第二階段指引暫時無法載入，請稍後重新開啟這個校系。</div>';
    else if(!file.d[code]) html = '<div class="s2-none">這個校系的第二階段指引尚未收錄（可能是新增或名稱調整的校系）。請到大學甄選入學委員會網站查詢「校系分則」。</div>';
    else html = s2Render(file.d[code], file.d[code].y || file.y, r);
    box.innerHTML = '<div class="block-title">第二階段指引</div><div class="s2-body">' + html + '</div>';
  });
}

// ---------- 我的志願（收藏）：列表星號、詳細頁按鈕、標頭數量；清單由 plan-store.js 存在瀏覽器裡 ----------
function favItem(r){ return {c:r.major.code, i:r.major.instrument||"", s:r.school, n:r.major.name, k:r.kind}; }
function favId(r){ return window.PlanStore ? PlanStore.idOf(favItem(r)) : String(r.major.code); }
let favTimer = null;
function favNote(msg){
  let el = document.getElementById("favToast");
  if(!el){ el = document.createElement("div"); el.id = "favToast"; el.className = "fav-toast"; el.setAttribute("role","status"); document.body.appendChild(el); }
  el.textContent = msg; el.classList.add("on"); clearTimeout(favTimer); favTimer = setTimeout(()=>el.classList.remove("on"), 2800);
}
function favRefresh(){
  if(!window.PlanStore) return;
  const n = PlanStore.count();
  document.querySelectorAll("[data-fav]").forEach(b=>{
    const on = PlanStore.has(b.getAttribute("data-fav"));
    b.setAttribute("aria-pressed", on ? "true" : "false");
    if(b.classList.contains("fav-detail")){ b.textContent = on ? "★ 已加入我的志願" : "☆ 加入我的志願"; }
    else { b.textContent = on ? "★" : "☆"; b.setAttribute("aria-label", on ? "從我的志願移除" : "加入我的志願"); b.title = on ? "從我的志願移除" : "加入我的志願"; }
  });
  const c = document.getElementById("planCount");
  if(c){ c.textContent = n; c.hidden = n === 0; }
}
function favToggle(r){
  if(!window.PlanStore) return;
  const res = PlanStore.toggle(favItem(r));
  if(!res.ok){ favNote("志願清單最多收藏 " + PlanStore.MAX + " 個，請先到「我的志願」移除一些。"); return; }
  favRefresh();
  const n = PlanStore.count();
  if(res.now){ favNote("已加入我的志願（共 " + n + " 個）" + (res.saved === false ? "。注意：這個瀏覽器不允許儲存，關掉頁面後清單會消失。" : (n > 6 ? "。提醒：申請校系數以六個為限。" : ""))); }
  else favNote("已從我的志願移除");
}
if(window.PlanStore) PlanStore.onChange(favRefresh);
favRefresh();

function overlayClickClose(e){ if(e.target.id==="overlay") closeDetail(); }
let _lastFocus = null;   // 關掉詳細資料後，焦點回到原本那一列
function closeDetail(){ document.getElementById("overlay").hidden = true; if(_lastFocus && _lastFocus.focus) _lastFocus.focus(); _lastFocus = null; }
// Esc 關閉詳細資料；「回報資料有誤」小視窗開著時讓它自己先關
document.addEventListener("keydown", (e)=>{ if(e.key==="Escape" && !document.getElementById("overlay").hidden && !document.querySelector(".rp")) closeDetail(); });

})();
