(function(){
"use strict";

// =====================================================================
// AI 模擬面試（網站版）：依備審資料追問 → 結束後總評 → 過去紀錄存在這個瀏覽器
// 依賴 window.claude 的 sample / db / user；任何一項缺席都要能優雅降級：
//   - sample 不可用 → 整個功能（入口按鈕）隱藏
//   - db 或 user.id() 不可用 → 面試與總評照常，只是不保存、不顯示「過去紀錄」
// 備審資料全文只存在這個分頁的記憶體裡，不寫入資料庫；資料庫只存題目、你的回答與總評。
// =====================================================================
const AI_MAX_PORTFOLIO = 10000, AI_MAX_ANSWER = 1500, AI_MIN_PORTFOLIO = 80;
const AI_TOTAL_MIN = 1, AI_TOTAL_MAX = 30;
const AI_TOTAL_PRESETS = [3,5,8,10,12,15,20];            // 其餘題數用「自訂」輸入 1–30
function aiTotalLabel(n){
  // 以每題約 1.5–2 分鐘（聽題＋作答）粗估整場時間，讓使用者對照真實面試（約 10–20 分鐘）選擇
  const lo = Math.round(n*1.5), hi = Math.round(n*2);
  return n + " 題（約 " + (lo===hi? lo : lo + "–" + hi) + " 分鐘" + (n===5 ? "，建議新手" : (n===10 ? "，接近真實面試" : "")) + "）";
}
function aiClampTotal(v){ v = Math.round(Number(v)); return isFinite(v) ? Math.min(AI_TOTAL_MAX, Math.max(AI_TOTAL_MIN, v)) : 5; }
const AI_MODES = [["portfolio","依備審資料追問（最常見）"],["mixed","加入情境題與思考題"],["english","英文面試（外文、國際學程等）"]];
const AI_MODE_TAG = {mixed:"情境＋思考題", english:"英文面試"};
const AI_DIMS = [["depth","內容深度"],["logic","邏輯結構"],["fit","校系連結"],["expression","表達清晰"]];
let aiSample = null, aiDb = null, aiUid = null, aiReady = false;
const ai = {
  view:"setup",            // setup | chat | reporting | report | history | histDetail
  target:"", portfolio:"", total:5, draft:"", ctx:"", ctxTarget:"", ctxWarn:"", track:"gsat",
  mode:"portfolio",        // 面試類型：portfolio | mixed | english
  maxTotal:0,              // 大於 0 時題數固定（免費試用）
  qa:[],                   // [{q, a|null}]
  busy:false, ctrl:null, streaming:"", prog:0,
  err:null, truncated:false,
  report:null, docId:null, saveState:"",   // saveState: "" | off | saving | saved | failed
  leaveAsk:false, history:null, histErr:false, histItem:null, delAsk:null,
  opener:null,
  voice:true, voiceErr:false, voiceName:"", rate:0.95,
  totalCustom:false, fileMsgs:[],
  faceSum:null, faceNotes:null, faceNotesState:"",
  vmode:true, vauto:true, vsilence:4000, vphase:"", vgot:false, vmsg:"", vnotice:"", vrestarts:0, vtimer:null, vwd:null, vstart:false
};
const $ai = id => document.getElementById(id);
function aiEsc(s){ return String(s==null?"":s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function aiHasHistory(){ return !!(aiDb && aiUid); }
function aiAnswered(){ return ai.qa.filter(p=>p.a!=null); }
function aiPending(){ const l = ai.qa[ai.qa.length-1]; return (l && l.a==null) ? l : null; }

// ---------- 語音：朗讀面試委員的問題（瀏覽器內建語音合成；頁面框架不開放麥克風，所以回答仍是文字／鍵盤聽寫） ----------
function aiVoiceSupported(){ return typeof window.speechSynthesis !== "undefined" && typeof window.SpeechSynthesisUtterance === "function"; }
try{ if(window.localStorage){ if(localStorage.getItem("aiVoice") === "0") ai.voice = false; if(localStorage.getItem("aiVMode") === "0") ai.vmode = false; if(localStorage.getItem("aiVAuto") === "0") ai.vauto = false; const vn = localStorage.getItem("aiVoiceName"); if(vn) ai.voiceName = vn; const vr = Number(localStorage.getItem("aiRate")); if(vr >= 0.6 && vr <= 1.4) ai.rate = vr; } }catch(e){}
function aiSaveVoicePref(){ try{ localStorage.setItem("aiVoice", ai.voice ? "1" : "0"); localStorage.setItem("aiVMode", ai.vmode ? "1" : "0"); localStorage.setItem("aiVAuto", ai.vauto ? "1" : "0"); localStorage.setItem("aiVoiceName", ai.voiceName || ""); localStorage.setItem("aiRate", String(ai.rate)); }catch(e){} }
function aiStopSpeak(){ try{ aiCloudStop(); }catch(e){} try{ if(aiVoiceSupported()) window.speechSynthesis.cancel(); }catch(e){} }
// 可用的中文聲音，依「像不像真人」排序：台灣國語優先；名稱含 Natural／Neural／Online／Premium／Enhanced／Siri／Google 的通常是神經網路語音，
// 比內建的壓縮語音自然很多（Edge 的 Microsoft「Natural」聲音、蘋果裝置的優質語音、Chrome 的 Google 國語）。
function aiVoiceScore(v){
  const l = String(v.lang || "").replace("_", "-").toLowerCase(), n = String(v.name || "");
  let sc = 0;
  if(/^(zh|cmn)-tw$/.test(l)) sc += 100; else if(/^(zh|cmn)-hk$/.test(l)) sc += 20; else if(/^(zh|cmn)-(cn|hans)/.test(l)) sc += 10;
  if(/natural|neural|online|premium|enhanced|高級|優質|增強/i.test(n)) sc += 60;
  if(/siri/i.test(n)) sc += 30;
  if(/google/i.test(n)) sc += 25;
  if(/compact|espeak/i.test(n)) sc -= 40;
  return sc;
}
function aiVoiceIsNatural(v){ return /natural|neural|online|premium|enhanced|siri|google|高級|優質|增強/i.test(String(v.name || "")); }
function aiVoiceList(){
  try{
    const vs = (window.speechSynthesis.getVoices && window.speechSynthesis.getVoices()) || [];
    return vs.filter(v=>/^(zh|cmn)/i.test(String(v.lang || ""))).sort((a, b)=> aiVoiceScore(b) - aiVoiceScore(a));
  }catch(e){ return []; }
}
function aiPickVoice(){
  const vs = aiVoiceList();
  return (ai.voiceName && vs.find(v=>v.name === ai.voiceName)) || vs[0] || null;
}
function aiVoiceOptionsHtml(){
  const vs = aiVoiceList(), best = vs[0];
  const cloud = aiCloud.ok ? `<optgroup label="擬真語音（雲端合成，聽起來最像真人）">${AI_CLOUD_VOICES.map(([id,n])=>`<option value="cloud:${id}"${ai.voiceName === "cloud:"+id ? " selected" : ""}>${n}</option>`).join("")}</optgroup>` : "";
  const autoName = aiCloud.ok ? AI_CLOUD_VOICES[0][1] : (best ? best.name : "");
  const auto = `<option value=""${ai.voiceName ? "" : " selected"}>自動挑選${autoName ? `（目前：${aiEsc(autoName)}）` : ""}</option>`;
  if(!vs.length) return aiCloud.ok ? auto + cloud : `<option value="">（這個瀏覽器沒有提供中文語音，會用預設聲音）</option>`;
  const local = vs.map(v=>`<option value="${aiEsc(v.name)}"${v.name === ai.voiceName ? " selected" : ""}>${aiEsc(v.name)}（${aiEsc(v.lang)}${aiVoiceIsNatural(v) ? "・較自然" : ""}）</option>`).join("");
  return auto + cloud + (aiCloud.ok ? `<optgroup label="這個瀏覽器內建的語音">${local}</optgroup>` : local);
}
function aiVoiceTipHtml(){
  if(aiCloud.ok && aiCloudVoiceId()) return "使用擬真語音：只會把面試委員要念的那句話送到語音服務合成，不包含你的備審資料與回答。語音服務暫時用不了時，會自動改用瀏覽器內建語音。";
  const vs = aiVoiceList();
  if(!vs.length) return "這個瀏覽器沒有提供中文語音。可以改用電腦版 Edge 或 Chrome，聲音通常比較自然。";
  if(aiVoiceIsNatural(vs[0])) return "已找到比較自然的聲音。";
  return "目前只找到基本的中文語音，聽起來會比較機械。想要更自然：電腦版 Edge 通常有 Microsoft「Natural」聲音；iPhone／Mac 可到系統設定下載「優質」中文語音；Chrome 可用 Google 國語。";
}
function aiFillVoiceSel(){
  const sel = $ai("aiVoiceSel"); if(!sel) return;
  sel.innerHTML = aiVoiceOptionsHtml();
  const tip = $ai("aiVoiceTip"); if(tip) tip.textContent = aiVoiceTipHtml();
}
try{ if(aiVoiceSupported() && window.speechSynthesis.addEventListener) window.speechSynthesis.addEventListener("voiceschanged", aiFillVoiceSel); }catch(e){}

// ---------- 擬真語音（只有網站版有：/api/tts → Azure 神經網路語音）。沒有這個通道（例如 Artifact 版）或失敗時，自動使用瀏覽器內建語音。 ----------
const AI_CLOUD_VOICES = [["zh-TW-HsiaoChenNeural","曉臻（女聲・擬真）"],["zh-TW-HsiaoYuNeural","曉雨（女聲・擬真）"],["zh-TW-YunJheNeural","雲哲（男聲・擬真）"]];
const aiCloud = { ok:false, failUntil:0, audio:null, id:0, ctrls:[], unlocked:false };
function aiCloudOn(){ return aiCloud.ok && Date.now() >= aiCloud.failUntil && !!aiCloudVoiceId(); }
function aiCloudVoiceId(){
  if(ai.voiceName && ai.voiceName.indexOf("cloud:") === 0) return ai.voiceName.slice(6);
  if(!ai.voiceName) return AI_CLOUD_VOICES[0][0];     // 自動：有擬真語音就用
  return "";                                          // 使用者明確選了瀏覽器語音
}
function aiCloudStop(){
  aiCloud.id++;
  aiCloud.ctrls.forEach(c=>{ try{ c.abort(); }catch(e){} }); aiCloud.ctrls = [];
  const a = aiCloud.audio;
  if(a){ a.onended = a.onerror = null; try{ a.pause(); }catch(e){} }
}
// 手機瀏覽器要求「第一次播放」發生在點擊裡：使用者第一次點擊／按鍵時先用一小段靜音把播放權限解開，之後就能自動播放
function aiCloudUnlock(){
  if(aiCloud.unlocked) return; aiCloud.unlocked = true;
  try{
    const n = 800, b = new Uint8Array(44 + n), dv = new DataView(b.buffer), w = (o,t)=>{ for(let i=0;i<t.length;i++) b[o+i] = t.charCodeAt(i); };
    w(0,"RIFF"); dv.setUint32(4,36+n,true); w(8,"WAVE"); w(12,"fmt "); dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,1,true);
    dv.setUint32(24,8000,true); dv.setUint32(28,8000,true); dv.setUint16(32,1,true); dv.setUint16(34,8,true); w(36,"data"); dv.setUint32(40,n,true);
    for(let i=0;i<n;i++) b[44+i] = 128;
    const a = aiCloud.audio || (aiCloud.audio = new Audio()), url = URL.createObjectURL(new Blob([b], {type:"audio/wav"}));
    a.src = url; const p = a.play(); if(p && p.then) p.then(()=>{ a.pause(); URL.revokeObjectURL(url); }).catch(()=>{ URL.revokeObjectURL(url); });
  }catch(e){}
}
["click","keydown","touchend"].forEach(ev=> document.addEventListener(ev, aiCloudUnlock, {once:true, passive:true}));
(async()=>{ try{ if(window.AiSite && window.AiSite.ttsAvailable && window.AiSite.tts){ aiCloud.ok = await window.AiSite.ttsAvailable(); if(aiCloud.ok) aiFillVoiceSel(); } }catch(e){} })();
// 依句子切成每段約 100 字內：第一段很快就能開始播，後面幾段邊播邊在背景取回
function aiCloudChunks(text){
  const sents = (String(text).match(/[^。！？!?；;\n]+[。！？!?；;]?/g) || [String(text)]).map(x=>x.trim()).filter(Boolean), out = [];
  sents.forEach(x=>{ const l = out[out.length-1]; if(l && l.length + x.length <= 100) out[out.length-1] = l + x; else out.push(x.slice(0, 280)); });
  return out;
}
function aiCloudPlay(url){
  return new Promise((res, rej)=>{
    const a = aiCloud.audio || (aiCloud.audio = new Audio());
    a.onended = ()=>res(); a.onerror = ()=>rej({code:"play"});
    a.src = url;
    const p = a.play(); if(p && p.catch) p.catch(e=>rej({code:"play"}));
  });
}
async function aiSpeakCloud(text, done){
  aiCloudStop(); const my = aiCloud.id;
  let fired = false, tm = null;
  const fin = ()=>{ if(fired) return; fired = true; clearTimeout(tm); if(done) done(); };
  const chunks = aiCloudChunks(text), voice = aiEnglishChat() ? (aiCloudVoiceId() === "zh-TW-YunJheNeural" ? "en-US-GuyNeural" : "en-US-JennyNeural") : aiCloudVoiceId(), got = [];
  const fetchAt = i=>{ if(!got[i]){ const c = new AbortController(); aiCloud.ctrls.push(c); got[i] = window.AiSite.tts(chunks[i], voice, ai.rate, c.signal).then(b=>URL.createObjectURL(b)); got[i].catch(()=>{}); } return got[i]; };
  try{ aiStopDict(true); }catch(e){}
  try{ if(aiVoiceSupported()) window.speechSynthesis.cancel(); }catch(e){}
  // 保險：播放卡住（沒有 ended 事件）時，用估計時間收尾，避免語音面試停住
  if(done) tm = setTimeout(()=>{ if(my === aiCloud.id){ aiCloudStop(); fin(); } }, Math.round(String(text).length*380/ai.rate) + 12000);
  let i = 0;
  try{
    fetchAt(0); if(chunks.length > 1) fetchAt(1);
    for(; i < chunks.length; i++){
      const url = await fetchAt(i);
      if(my !== aiCloud.id){ URL.revokeObjectURL(url); return; }
      if(i + 2 < chunks.length) fetchAt(i + 2);
      await aiCloudPlay(url);
      URL.revokeObjectURL(url);
      if(my !== aiCloud.id) return;
    }
    fin();
  }catch(e){
    if(my !== aiCloud.id) return;                    // 被新的朗讀或「跳過」取代
    if(e && e.code === "cancelled") return;
    const fatal = e && (e.code === "tts_off" || e.code === "tts_limit");
    aiCloud.failUntil = Date.now() + (fatal ? 6*3600e3 : 3*60e3);   // 一陣子內不再試擬真語音
    clearTimeout(tm); tm = null;
    aiSpeakBrowser(chunks.slice(i).join(""), fin);                  // 從沒念完的地方改用瀏覽器語音接著念
    if(ai.view === "setup") aiFillVoiceSel();
  }
}

// 英文面試進行中：念題改用英文聲音（男聲對男聲、女聲對女聲）；設定頁試聽仍用中文
function aiEnglishChat(){ return ai.mode === "english" && ai.view === "chat"; }
function aiEnVoice(){
  try{ const vs = window.speechSynthesis.getVoices() || []; return vs.find(v=>/^en[-_]US/i.test(v.lang)) || vs.find(v=>/^en/i.test(v.lang)) || null; }catch(e){ return null; }
}
const AI_VOICE_SAMPLE = "您好，我是今天的面試委員。請先簡單介紹一下你自己，以及為什麼想申請這個科系。";
function aiSpeak(text, done){
  if(text && aiCloudOn()){ aiSpeakCloud(text, done); return; }
  aiSpeakBrowser(text, done);
}
function aiSpeakBrowser(text, done){
  let fired = false, tm = null;
  const fin = ()=>{ if(fired) return; fired = true; clearTimeout(tm); if(done) done(); };
  if(!aiVoiceSupported() || !text){ fin(); return; }
  try{
    const ss = window.speechSynthesis;
    aiStopDict(true);
    ss.cancel();
    const en = aiEnglishChat(), v = en ? aiEnVoice() : aiPickVoice();
    // 依句子分段朗讀：每句各有停頓與語調，比整段一口氣念自然，也避開部分瀏覽器長文字念到一半就停的問題
    const parts = (String(text).match(/[^。！？!?；;\n]+[。！？!?；;]?/g) || [String(text)]).map(x=>x.trim()).filter(Boolean);
    let ended = false;
    const onerr = e=>{
      const code = e && e.error;
      if(code && code !== "canceled" && code !== "interrupted"){
        ai.voice = false; ai.voiceErr = true;
        if(ai.vphase === "speaking") fin();          // 語音面試中：朗讀失敗就直接進入你的回答
        else if(ai.view === "chat") aiRender();
      }
    };
    parts.forEach((part, i)=>{
      const u = new window.SpeechSynthesisUtterance(part);
      u.lang = (v && v.lang) || (en ? "en-US" : "zh-TW"); u.rate = ai.rate;
      if(v) u.voice = v;
      u.onerror = onerr;
      if(i === parts.length - 1) u.onend = fin;
      ss.speak(u);
    });
    // 少數瀏覽器朗讀結束時不會發出 end 事件：用估計時間當保險，避免語音面試卡住
    if(done) tm = setTimeout(()=>{ try{ ss.cancel(); }catch(e){} fin(); }, Math.round(text.length*330/ai.rate) + 4000);
  }catch(err){ ai.voice = false; ai.voiceErr = true; fin(); }
}

// ---------- 語音輸入：瀏覽器內建語音辨識（Web Speech API）。
// 發布頁面的執行框架通常不開放麥克風，所以這裡是「能用就用」：被擋、沒有麥克風或辨識服務連不上時，
// 清楚說明原因並隱藏按鈕，使用者仍可用鍵盤聽寫。 ----------
const AiSR = window.SpeechRecognition || window.webkitSpeechRecognition;
let aiRec = null, aiDictBlocked = false;
function aiDictSupported(){ return typeof AiSR === "function" && !aiDictBlocked; }
function aiDictBtnHtml(target){
  return aiDictSupported() ? `<button type="button" class="btn" id="aiDictBtn" data-act="dict" data-target="${target}">語音輸入</button>` : "";
}
function aiDictNote(msg){ const el = $ai("aiDictNote"); if(el) el.textContent = msg || ""; }
function aiDictUi(on){
  const b = $ai("aiDictBtn");
  if(b){ b.textContent = on ? "停止收音" : "語音輸入"; b.classList.toggle("rec", !!on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
}
function aiStopDict(abort){
  const r = aiRec; aiRec = null;
  if(r){ try{ abort ? r.abort() : r.stop(); }catch(e){} }
  aiDictUi(false);
}
function aiDictToggle(targetId){
  if(aiRec){ aiStopDict(false); aiDictNote(""); return; }
  aiDictStart(targetId, {});
}
const AI_MIC_BLOCKED_MSG = "這個頁面不允許使用麥克風，所以無法直接語音輸入。請改用鍵盤的聽寫：手機點作答框後按鍵盤上的麥克風；Windows 按 Win+H；Mac 用系統聽寫。";
function aiDictStart(targetId, opts){
  opts = opts || {};
  const ta = $ai(targetId);
  if(!ta || !aiDictSupported()) return;
  aiStopSpeak();                       // 避免把朗讀的聲音錄進去
  const max = targetId === "aiAns" ? AI_MAX_ANSWER : AI_MAX_PORTFOLIO;
  const base = ta.value;
  const sep = /[A-Za-z0-9]$/.test(base) ? " " : "";   // 中文不加空格
  let rec;
  try{
    rec = new AiSR();
    rec.lang = ai.mode === "english" ? "en-US" : "zh-TW"; rec.continuous = true; rec.interimResults = true;
  }catch(e){ aiDictBlocked = true; aiDictUi(false); aiDictNote("這個環境無法使用語音辨識，請改用鍵盤的聽寫功能。"); if(opts.onBlocked) opts.onBlocked("這個環境無法使用語音辨識，請改用鍵盤的聽寫功能。"); return; }
  rec.onresult = ev=>{
    if(rec !== aiRec) return;
    let fin = "", interim = "";
    for(let i = 0; i < ev.results.length; i++){
      const r = ev.results[i];
      if(r.isFinal) fin += r[0].transcript; else interim += r[0].transcript;
    }
    ta.value = (base + sep + fin + interim).slice(0, max);
    ta.dispatchEvent(new Event("input", {bubbles:true}));
    if(opts.onResult) opts.onResult(ta.value);
  };
  rec.onerror = ev=>{
    if(rec !== aiRec) return;
    const code = ev && ev.error;
    if(code === "aborted") return;
    if(opts.onError && opts.onError(code)) return;
    if(code === "no-speech"){ aiDictNote("沒有聽到聲音，請靠近麥克風再試一次。"); }
    else if(code === "not-allowed" || code === "service-not-allowed"){
      aiDictBlocked = true;
      aiDictNote(AI_MIC_BLOCKED_MSG);
      const b = $ai("aiDictBtn"); if(b) b.hidden = true;
      if(opts.onBlocked) opts.onBlocked(AI_MIC_BLOCKED_MSG);
    }
    else if(code === "audio-capture"){ aiDictNote("找不到可用的麥克風。"); }
    else if(code === "network"){ aiDictNote("語音辨識服務連不上，請稍後再試，或改用鍵盤聽寫。"); }
    else { aiDictNote("語音輸入失敗，請改用打字或鍵盤聽寫。"); }
  };
  rec.onend = ()=>{
    const own = (rec === aiRec);
    if(own) aiRec = null;
    aiDictUi(false);
    if(own && opts.onEnd) opts.onEnd();
  };
  aiRec = rec;
  try{
    rec.start();
    aiDictUi(true);
    aiDictNote(opts.quiet ? "" : "收音中…說完後再按一次「停止收音」。");
  }catch(e){
    aiRec = null; aiDictUi(false); aiDictNote("無法開始收音，請改用鍵盤聽寫。");
    if(opts.onError) opts.onError("start-failed");
  }
}

// ---------- 語音面試模式：面試委員開口提問 → 自動開始收音 → 停頓後自動送出 → 下一題 ----------
// 前提是瀏覽器與這個頁面允許麥克風；被拒絕時會清楚說明並退回打字作答。
function aiVoiceModeOn(){ return ai.vmode && aiDictSupported(); }
function aiVoiceClear(){ clearTimeout(ai.vtimer); clearTimeout(ai.vwd); ai.vtimer = null; ai.vwd = null; }
function aiVoiceTexts(phase){
  switch(phase){
    case "thinking": return ["面試委員思考中…", "請稍候，下一題準備好就會念給你聽。"];
    case "speaking": return ["面試委員正在提問", "請先聽完問題。想直接作答可以按「跳過朗讀」。"];
    case "listening": return ai.vgot
      ? ["聆聽中…", ai.vauto ? "停頓約 " + Math.round(ai.vsilence/1000) + " 秒會自動送出；也可以按「說完了」。" : "說完請按「說完了」送出。"]
      : ["輪到你了，請開始回答", ai.vmsg || "直接用說的就可以，文字會即時出現在下方。"];
    default: return ["請點一下麥克風開始回答", ai.vmsg || "瀏覽器需要你點一下，才會開始收音。"];
  }
}
function aiVoiceButtons(phase){
  if(phase === "thinking") return `<button type="button" class="btn" data-act="stop">停止</button>`;
  if(phase === "speaking") return `<button type="button" class="btn" data-act="vskip">跳過朗讀，直接回答</button><button type="button" class="btn ghost" data-act="vexit">改用打字</button>`;
  if(phase === "listening") return `<button type="button" class="btn primary" id="aiVDone" data-act="vdone"${ai.vgot?"":" disabled"}>說完了</button><button type="button" class="btn" data-act="vredo">重說</button><button type="button" class="btn" data-act="vrepeat">重聽問題</button><button type="button" class="btn ghost" data-act="vexit">改用打字</button>`;
  return `<button type="button" class="btn primary" data-act="vmic">開始回答</button><button type="button" class="btn" data-act="vrepeat">重聽問題</button><button type="button" class="btn ghost" data-act="vexit">改用打字</button>`;
}
function aiVoiceDisplayPhase(){ return ai.busy ? "thinking" : (ai.vphase || "tap"); }
function aiVPanelHtml(){
  const ph = aiVoiceDisplayPhase(), t = aiVoiceTexts(ph);
  return `<div class="vpanel" id="aiVPanel" data-phase="${ph}">
    <div class="vhead"><span class="vorb" aria-hidden="true"></span><div class="vtext"><b id="aiVStatus">${aiEsc(t[0])}</b><span class="hint" id="aiVSub" role="status">${aiEsc(t[1])}</span></div></div>
    <div class="ai-actions" id="aiVBtns">${aiVoiceButtons(ph)}</div>
    <label class="ai-check vauto"><input type="checkbox" id="aiVAuto"${ai.vauto?" checked":""}><span>停頓後自動送出回答</span></label>
  </div>`;
}
function aiVoiceStatus(){
  const panel = $ai("aiVPanel");
  if(!panel) return;
  const ph = aiVoiceDisplayPhase(), t = aiVoiceTexts(ph);
  const st = $ai("aiVStatus"), sub = $ai("aiVSub");
  if(st) st.textContent = t[0];
  if(sub) sub.textContent = t[1];
  if(panel.getAttribute("data-phase") !== ph){
    panel.setAttribute("data-phase", ph);
    const b = $ai("aiVBtns"); if(b) b.innerHTML = aiVoiceButtons(ph);
  } else {
    const d = $ai("aiVDone"); if(d) d.disabled = !ai.vgot;
  }
}
function aiVoiceTurn(){
  const q = aiPending();
  if(!q || ai.view !== "chat") return;
  aiVoiceClear(); aiStopDict(true);
  ai.vphase = "speaking"; ai.vmsg = ""; ai.vgot = false; aiVoiceStatus();
  aiSpeak(q.q, ()=>{ if(ai.vphase === "speaking" && ai.view === "chat" && aiPending() === q) aiVoiceListen(true); });
}
function aiVoiceExit(notice){
  aiVoiceClear(); aiStopDict(true); aiStopSpeak();
  ai.vmode = false; ai.vphase = ""; ai.vnotice = notice || ""; aiSaveVoicePref();
  if(aiPending() && !ai.busy) faceQBegin(aiPending());
  if(ai.view === "chat") aiRender(true);
}
function aiVoiceListen(auto){
  const ta = $ai("aiAns");
  if(!ta || ai.view !== "chat" || !aiPending()) return;
  faceQBegin(aiPending());
  aiVoiceClear(); aiStopDict(true);
  ai.vphase = "listening"; ai.vgot = ta.value.trim().length > 0; ai.vmsg = ""; ai.vrestarts = 0;
  aiVoiceStatus();
  ai.vwd = setTimeout(()=>{
    if(ai.vphase === "listening" && !ai.vgot){ ai.vmsg = "還沒聽到聲音，請確認麥克風；也可以按「重聽問題」或「改用打字」。"; aiVoiceStatus(); }
  }, 15000);
  aiVoiceRec(auto);
}
function aiVoiceRec(auto){
  aiDictStart("aiAns", {
    quiet:true,
    onResult: text=>{
      if(!text.trim()) return;
      ai.vgot = true; ai.vmsg = ""; clearTimeout(ai.vwd);
      if(ai.vauto){ clearTimeout(ai.vtimer); ai.vtimer = setTimeout(aiVoiceDone, ai.vsilence); }
      aiVoiceStatus();
    },
    onError: code=>{
      if(code === "no-speech") return true;                 // 結束後會自動重新收音
      if(code === "not-allowed" || code === "service-not-allowed"){
        if(auto){ aiVoiceClear(); ai.vphase = "tap"; ai.vmsg = "瀏覽器需要你點一下「開始回答」，才會開始收音（第一次也可能跳出麥克風權限詢問）。"; aiVoiceStatus(); return true; }
        return false;                                       // 使用者親自點了還是被拒 → 視為這個環境不能收音
      }
      aiVoiceClear(); ai.vphase = "tap";
      ai.vmsg = code === "audio-capture" ? "找不到可用的麥克風，請檢查後再按「開始回答」，或改用打字。"
              : code === "network" ? "語音辨識服務連不上，請稍後再按「開始回答」，或改用打字。"
              : "收音中斷了，請再按「開始回答」，或改用打字。";
      aiVoiceStatus(); return true;
    },
    onEnd: ()=>{
      if(ai.vphase === "listening" && ai.vrestarts < 30){
        ai.vrestarts++;
        setTimeout(()=>{ if(ai.vphase === "listening" && !aiRec) aiVoiceRec(auto); }, 250);
      }
    },
    onBlocked: msg=>aiVoiceExit(msg)
  });
}
function aiVoiceDone(){
  if(ai.vphase !== "listening") return;
  const ta = $ai("aiAns");
  if(!ta || !ta.value.trim()) return;
  aiVoiceClear();
  aiSubmit();
}

// ---------- 能力偵測（頁面一載入先照常運作，之後才亮起功能） ----------
// ---------- 登入（Google）／邀請碼／帳號列 ----------
// aiAuthOn = true 代表網站已啟用登入：面試紀錄存在伺服器（登入後跨裝置可看）；false 則維持「存在這個瀏覽器」的舊行為。
let aiAuthOn = false, aiAcct = null, aiCfg = null;
function $g(id){ return document.getElementById(id); }
async function aiPost(path, body){
  try{
    const r = await fetch(path, {method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify(body || {})});
    const j = await r.json().catch(()=>({}));
    return {ok:r.ok, status:r.status, j:j};
  }catch(e){ return {ok:false, status:0, j:{error:{code:"network", message:"連線失敗，請檢查網路後再試。"}}}; }
}
function aiMsgOf(res, dflt){ return (res && res.j && res.j.error && res.j.error.message) || dflt; }

function aiLoadGsi(){
  if(window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve();
  return new Promise((res, rej)=>{
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.defer = true;
    s.onload = ()=>res(); s.onerror = ()=>rej(new Error("gsi"));
    document.head.appendChild(s);
  });
}
function aiShowGate(html){
  const g = $g("aiGate"); if(!g) return;
  g.innerHTML = html; g.hidden = false;
  const ov = $ai("aiOverlay"); if(ov) ov.hidden = true;
}
function aiHideGate(){ const g = $g("aiGate"); if(g){ g.hidden = true; g.innerHTML = ""; } }

function aiRenderAcct(){
  const bar = $g("aiAcct"); if(!bar) return;
  if(!aiAcct || !aiAcct.loggedIn){ bar.hidden = true; bar.innerHTML = ""; return; }
  const a = aiAcct.access || {};
  const quota = !a.ok ? "" : a.trial ? `免費試用：可以完整練習 <b>${a.remaining}</b> 場（${a.trial} 題・每個帳號一次）` : `今天還可以練習 <b>${a.remaining}</b> 場（每天 ${a.daily} 場${a.group ? "・" + aiEsc(a.group) : ""}）`;
  bar.hidden = false;
  bar.innerHTML = `<span class="ai-acct-who">已登入：<b>${aiEsc(aiAcct.email)}</b></span>${quota ? `<span class="ai-acct-q" id="aiAcctQ">${quota}</span>` : ""}
    <span class="ai-acct-act"><button type="button" class="btn" id="aiLogout">登出</button> <button type="button" class="btn" id="aiDelAsk">刪除我的資料</button></span>
    <span class="ai-acct-del" id="aiDelBox" hidden>確定要刪除嗎？你在本站的面試紀錄與帳號資料會永久刪除，無法復原。
      <button type="button" class="btn danger" id="aiDelYes">確定刪除</button> <button type="button" class="btn" id="aiDelNo">取消</button></span>`;
  $g("aiLogout").onclick = async ()=>{ await aiPost("/api/logout"); location.reload(); };
  $g("aiDelAsk").onclick = ()=>{ $g("aiDelBox").hidden = false; };
  $g("aiDelNo").onclick = ()=>{ $g("aiDelBox").hidden = true; };
  $g("aiDelYes").onclick = async ()=>{
    const r = await aiPost("/api/account/delete");
    if(r.ok){ location.reload(); } else { $g("aiDelBox").textContent = aiMsgOf(r, "刪除失敗，請稍後再試。"); }
  };
}
async function aiRefreshAcct(){
  if(!aiAuthOn) return;
  const r = await aiPost("/api/me");
  if(r.ok){ aiAcct = r.j; aiRenderAcct(); }
}

function aiGateLogin(note){
  aiShowGate(`<h1>登入後使用 AI 模擬面試</h1>
    <p>貼上或上傳你的備審資料，AI 面試官會照內容逐題追問；你用打字或語音回答，結束後拿到一份總評，指出可以改進的地方。</p>
    <p><strong>費用：</strong>採方案制，開放期間可以免費試用。<a href="/placementtw-brand-demo/pricing/">看方案與價格</a></p>
    <p>為了控制費用，並讓你的面試紀錄可以跨裝置查看，需要先用 Google 帳號登入。落點分析、第二階段指引、我的志願等其他功能不用登入。</p>
    ${note ? `<p class="ai-gate-err" role="alert">${aiEsc(note)}</p>` : ""}
    <div id="aiGsiBtn" class="ai-gsi"></div>
    <div class="hint" id="aiGsiStat" role="status">正在載入 Google 登入…</div>
    <p class="hint">登入只會讓本站取得你的 Google 帳號編號與電子郵件（用來識別帳號與核對授權），不會取得密碼、聯絡人或其他資料。詳見<a href="/placementtw-brand-demo/privacy/">隱私與使用須知</a>。</p>
    <p><a href="/placementtw-brand-demo/tool/">回到落點分析</a></p>`);
  aiLoadGsi().then(()=>{
    const gid = window.google.accounts.id;
    gid.initialize({client_id: aiCfg.clientId, callback: aiOnCredential, auto_select: false, cancel_on_tap_outside: true});
    gid.renderButton($g("aiGsiBtn"), {theme:"outline", size:"large", text:"signin_with", shape:"pill", locale:"zh-TW", width:280});
    const s = $g("aiGsiStat"); if(s) s.textContent = "";
  }).catch(()=>{ const s = $g("aiGsiStat"); if(s) s.textContent = "無法載入 Google 登入（可能被瀏覽器擴充功能或網路擋住）。請關閉阻擋後重新整理頁面。"; });
}
async function aiOnCredential(resp){
  const s = $g("aiGsiStat"); if(s) s.textContent = "登入中…";
  const r = await aiPost("/api/auth/google", {credential: resp && resp.credential});
  if(!r.ok){ aiGateLogin(aiMsgOf(r, "登入失敗，請再試一次。")); return; }
  aiAcct = r.j; aiAfterMe();
}
function aiGateCode(note){
  aiShowGate(`<h1>需要授權才能使用</h1>
    <p>你已用 <b>${aiEsc(aiAcct.email)}</b> 登入，但這個帳號目前還沒有使用 AI 模擬面試的資格。如果老師或補習班有給你邀請碼，請在下面輸入；沒有邀請碼的話，可以<a href="/placementtw-brand-demo/pricing/">購買方案</a>，付款後會收到一組邀請碼。</p>
    ${note ? `<p class="ai-gate-err" role="alert">${aiEsc(note)}</p>` : ""}
    <form id="aiCodeForm" class="ai-code-form" autocomplete="off">
      <label for="aiCode">邀請碼</label>
      <input id="aiCode" type="text" inputmode="latin" maxlength="24" autocapitalize="characters" spellcheck="false" placeholder="例如 AB12CD34">
      <button class="btn primary" type="submit">兌換</button>
    </form>
    <p><button type="button" class="btn" id="aiGateLogout">換一個帳號／登出</button> <a href="/placementtw-brand-demo/tool/" style="margin-left:12px">回到落點分析</a></p>`);
  $g("aiGateLogout").onclick = async ()=>{ await aiPost("/api/logout"); location.reload(); };
  $g("aiCodeForm").onsubmit = async (ev)=>{
    ev.preventDefault();
    const v = $g("aiCode").value;
    if(!v.trim()) return;
    const r = await aiPost("/api/redeem", {code: v});
    if(!r.ok){ aiGateCode(aiMsgOf(r, "兌換失敗，請稍後再試。")); return; }
    aiAcct = r.j; aiAfterMe();
  };
  const inp = $g("aiCode"); if(inp) inp.focus();
}
function aiGateBlocked(){
  aiShowGate(`<h1>這個帳號目前無法使用</h1>
    <p>你的帳號（${aiEsc(aiAcct.email)}）已被停用。如有疑問，請用頁尾的聯絡方式與站長聯繫。</p>
    <p><button type="button" class="btn" id="aiGateLogout">登出</button> <a href="/placementtw-brand-demo/tool/" style="margin-left:12px">回到落點分析</a></p>`);
  $g("aiGateLogout").onclick = async ()=>{ await aiPost("/api/logout"); location.reload(); };
}
function aiGateQuota(){
  aiHideGate(); aiRenderAcct();
  const a = aiAcct.access || {};
  aiShowGate(`<h1>今天的練習次數已用完</h1>
    <p>你今天已經完成 ${a.used} 場（每天上限 ${a.daily} 場）。明天（台灣時間 00:00 起）會重新計算。</p>
    <p>你仍然可以查看過去的面試紀錄與總評。想每天多練幾場，可以看看<a href="/placementtw-brand-demo/pricing/">方案與價格</a>。</p>
    <p><button type="button" class="btn primary" id="aiGateHist">查看過去紀錄</button> <a href="/placementtw-brand-demo/tool/" style="margin-left:12px">回到落點分析</a></p>`);
  $g("aiGateHist").onclick = ()=>{ aiHideGate(); aiBoot(); aiLoadHistory(); };
}
// 依登入狀態決定要顯示哪個畫面；回傳 true 代表可以開始面試
function aiAfterMe(){
  if(!aiAcct || !aiAcct.loggedIn){ aiGateLogin(); return false; }
  const a = aiAcct.access || {};
  if(!a.ok){ aiRenderAcct(); if(a.reason === "blocked") aiGateBlocked(); else aiGateCode(a.reason === "trial_used" ? "你已經用過免費試用了。想繼續練習，可以輸入邀請碼或購買方案。" : a.reason === "code_expired" ? "你原本的邀請碼已經到期。想繼續練習，請輸入新的邀請碼或購買方案。" : a.reason === "code_disabled" ? "你原本的邀請碼已停用。想繼續練習，請輸入新的邀請碼或購買方案。" : ""); return false; }
  ai.maxTotal = a.trial || 0; if(ai.maxTotal){ ai.total = ai.maxTotal; ai.totalCustom = false; }
  if(a.remaining <= 0){ aiRenderAcct(); aiGateQuota(); return false; }
  aiHideGate(); aiRenderAcct(); aiBoot(); return true;
}

// 校系分則 → 給面試官的簡短背景（學校公開的甄試方式、審查資料項目與說明）
function aiCtxText(rec){
  const L = [], s2 = rec.s2 || [];
  L.push("甄選方式：學測占 " + (rec.se || "—") + "；第二階段：" + (s2.map(x=>x[0] + " " + x[2]).join("、") || "—") + (rec.sh ? "；術科占 " + rec.sh.p : "") + "。");
  const onsite = s2.map(x=>x[0]).filter(x=>x !== "審查資料");
  L.push(onsite.length ? "到校甄試形式：" + onsite.join("、") + "。" : "本系第二階段只看審查資料，沒有到校甄試。");
  if(rec.rv) L.push("審查資料項目：" + rec.rv.map(g=>g[0] + "（" + g[1].map(x=>x.replace(/^[A-T]\s+/, "")).join("、") + "）").join("；") + "。");
  if(rec.rd) L.push("審查資料說明：" + rec.rd);
  if(rec.ed && rec.ed.length) L.push("甄試說明：" + rec.ed.join(" "));
  if(rec.nt && rec.nt.length) L.push("學校備註：" + rec.nt.join(" "));
  return L.join("\n").slice(0, 1500);
}
const AI_TRACKS = [["gsat","學測・大學個人申請（高中生）"],["tve","統測・四技二專甄選入學（高職生）"]];
// 統測甄選入學（簡章 Excel → data/tve_s2.json）→ 給面試官的簡短背景
function aiTveCtxText(rec, y){
  const L = [], it = rec.it || [];
  L.push(y + " 學年度四技二專甄選入學：統測成績占 " + (rec.p == null ? "—" : rec.p + "%") + "；第二階段指定項目甄試：" + (it.map(x=>x[0] + " " + x[1] + "%" + (x[2] != null ? "（最低 " + x[2] + " 分）" : "")).join("、") || "—") + "。");
  const iv = it.filter(x=>/面試|口試/.test(x[0])).map(x=>x[0]);
  L.push(iv.length ? "到校面試：" + iv.join("、") + "。" : "本系第二階段指定項目沒有面試。");
  L.push("學習歷程備審資料：B-1 專題實作、實習科目學習成果 " + (rec.b1 || "0") + " 件、B-2 其他課程學習成果 " + (rec.b2 || "0") + " 件" + (rec.c && rec.c.length ? "；多元表現採計：" + rec.c.join("、") : "") + "。");
  if(rec.up) L.push("上傳說明：" + rec.up);
  if(rec.ex) L.push("甄試說明：" + rec.ex);
  if(rec.nt) L.push("學校備註：" + rec.nt);
  return L.join("\n").slice(0, 1500);
}
function aiCtxNoteText(){
  if(!ai.ctx) return "";
  return (ai.track === "tve" ? "已帶入這個系 116 學年度甄選入學的指定項目甄試與學習歷程備審資料規定，面試官會參考它出題。" : "已帶入這個系公開的招生資訊（甄試方式與審查資料項目），面試官會參考它出題。") + (ai.ctxWarn ? " " + ai.ctxWarn : "");
}
async function aiLoadCtx(code, target){
  const tr = ai.track;
  try{
    const r = await fetch((tr === "tve" ? "/placementtw-brand-demo/assets/tve-s2/" : "/placementtw-brand-demo/assets/s2/") + code.slice(0, 3) + ".json");
    if(!r.ok) return;
    const j = await r.json(), rec = (j.d || {})[code];
    if(!rec || tr !== ai.track) return;   // 下載途中換了管道就不用
    if(tr === "tve"){
      ai.ctx = aiTveCtxText(rec, j.y || 116);
      const it = rec.it || [];
      ai.ctxWarn = it.some(x=>/面試|口試/.test(x[0])) ? "" : "注意：這個系第二階段的指定項目是「" + it.map(x=>x[0]).join("、") + "」，沒有面試；這場練習只能當一般準備。";
    } else { ai.ctx = aiCtxText(rec); ai.ctxWarn = ""; }
    ai.ctxTarget = (target || ai.target || "").trim();
    const n = $ai("aiCtxNote"); if(n) n.textContent = aiCtxNoteText();
  }catch(e){}
}
// 面試頁直接輸入校系：從清單選到的話，也帶入該系的招生資訊（第一次點校系欄才下載清單）
// 兩個管道各一份清單（學測：「學校 系名」；統測：「學校 系名（群類別）」，同一系可能在不同群類別各招一次）
const aiDeptsBy = {};
let aiDepts = null;
function aiDeptList(){
  aiDepts = aiDeptsBy[ai.track] || null;
  let dl = document.getElementById("aiDeptList");
  if(!dl){ dl = document.createElement("datalist"); dl.id = "aiDeptList"; document.body.appendChild(dl); }
  dl.textContent = "";
  if(aiDepts) for(const v of aiDepts.keys()){ const o = document.createElement("option"); o.value = v; dl.appendChild(o); }
}
async function aiDeptLoad(){
  const tr = ai.track;
  if(aiDeptsBy[tr]) return aiDeptList();
  const m = new Map();
  try{
    const r = await fetch(tr === "tve" ? "/placementtw-brand-demo/assets/tve-s2/index.json" : "/placementtw-brand-demo/assets/s2/index.json");
    if(!r.ok) throw 0;
    for(const row of (await r.json()).d){
      const v = tr === "tve" ? row[1] + " " + row[2] + "（" + row[3] + "）" : row[1] + " " + row[2];
      if(!m.has(v)) m.set(v, row[0]);
    }
    aiDeptsBy[tr] = m;
    if(tr === ai.track){ aiDeptList(); aiDeptPick(ai.target); }
  }catch(e){}   // 下次點校系欄再試
}
function aiDeptPick(v){
  const t = String(v || "").trim(), c = aiDepts && aiDepts.get(t);
  if(c && !(ai.ctx && ai.ctxTarget === t)) aiLoadCtx(c, t);
}
document.addEventListener("focusin", e=>{ if(e.target && e.target.id === "aiTarget") aiDeptLoad(); });
async function aiInit(){
  try{
    if(!window.AiSite) throw 0;
    // 站長暫停 AI 時，直接顯示說明，不讓使用者填完備審資料才被擋
    try{
      const h = await (await fetch("/api/health", {cache:"no-store"})).json();
      if(h && h.ai_on === false){ aiDisable("paused"); return; }
    }catch(e){}
    aiCfg = await window.AiSite.config();
    const r = await window.AiSite.init();
    aiSample = r.sample; aiDb = r.db; aiUid = r.uid;
    aiAuthOn = !!aiCfg.auth;
    if(aiAuthOn){
      const m = await aiPost("/api/me");
      if(!m.ok) throw 0;
      aiAcct = m.j; aiAfterMe(); return;      // 未登入／沒有資格／今天用完：顯示對應畫面；可以用才進入面試
    }
    aiBoot();
  }catch(e){ aiDisable(); }
}
function aiBoot(){
  aiReady = true;
  const sp = new URLSearchParams(location.search), q = sp.get("target"), code = sp.get("code");
  if(sp.get("track") === "tve" || location.pathname.indexOf("/placementtw-brand-demo/tve/") === 0) ai.track = "tve";
  aiOpen({target: q ? q.slice(0, 60) : undefined});
  if(code && /^\d{6}$/.test(code)) aiLoadCtx(code, q ? q.slice(0, 60) : "");
}
function aiDisable(why){
  aiReady = false;
  const ov = $ai("aiOverlay"); if(ov) ov.hidden = true;
  const n = $ai("aiUnavail"); if(n){
    n.hidden = false;
    // 原始 HTML 的標題是功能名稱（給搜尋引擎看）；真的無法啟動時才換成說明
    const h = n.querySelector("h1"), p = n.querySelector("p"), paused = why === "paused";
    if(h) h.textContent = paused ? "AI 模擬面試目前暫停開放" : "AI 模擬面試暫時無法使用";
    if(p) p.textContent = paused ? "這個功能暫時關閉，請稍後再來。落點分析、我的志願等其他功能不受影響。" : "這個瀏覽器或網站設定目前無法啟動 AI 面試。請稍後再試，或換用較新版本的 Chrome、Edge、Safari、Firefox。";
  }
}

// ---------- 提示詞 ----------
function aiQPayload(){
  return {target: ai.target, ctx: ai.ctx || "", mode: ai.mode, track: ai.track, portfolio: ai.portfolio, total: ai.total, qa: aiAnswered().map(p=>({q:p.q, a:p.a}))};
}
function aiReportPayload(){
  return {target: ai.target, ctx: ai.ctx || "", mode: ai.mode, track: ai.track, portfolio: ai.portfolio, total: ai.total, qa: aiAnswered().map(p=>({q:p.q, a:p.a}))};
}

// ---------- 錯誤對應 ----------
function aiErr(e){
  const code = (e && e.code) || "upstream_error";
  switch(code){
    case "cancelled": return null;
    case "ip_limit": return {retry:false, msg:"你今天使用的次數已達上限，請明天再來。已完成的總評不受影響。"};
    case "daily_budget": return {retry:false, msg:"今天全站的額度已被用完了，請明天再來，謝謝你的體諒。"};
    case "session_limit": return {retry:false, msg:"這次練習的使用量已達上限，請按「離開」後重新開始一場。"};
    case "bot_check": return {retry:true, msg:"人機驗證沒有通過。請重新整理頁面，或稍後再按「重試」。"};
    case "server_config": return {retry:false, msg:"網站的 AI 功能暫時無法使用，請稍後再試。"};
    case "ai_off": return {retry:false, msg:"AI 模擬面試目前暫停開放，請稍後再來。已完成的總評不受影響。"};
    case "login_required": return {retry:false, msg:"登入已過期，請重新整理頁面後再登入。重新整理會清掉目前填的內容，需要的話請先複製備份。"};
    case "no_access": return {retry:false, msg:"這個帳號目前沒有使用資格，請重新整理頁面，輸入邀請碼或洽站長。"};
    case "blocked": return {retry:false, msg:"這個帳號已被停用，無法使用 AI 模擬面試。"};
    case "user_limit": aiRefreshAcct(); return {retry:false, msg:"你今天的練習次數已用完，明天（台灣時間 00:00 起）再來。已完成的總評與過去紀錄不受影響。"};
    case "upstream_busy": case "rate_limited":
      return {retry:true, msg:"目前使用的人比較多，請等幾十秒再按「重試」。"};
    case "session_expired":
      return {retry:true, msg:"連線已過期，請再按一次「重試」。"};
    case "refused":
      return {retry:false, msg:"AI 面試官無法回應這段內容。若是備審資料或你的回答含有不適合的內容，請調整後再試。"};
    case "bad_request": case "prompt_too_large":
      return {retry:false, msg:"備審資料加上對話內容太長或格式有問題，請縮短備審資料，或改成「結束並產生總評」。"};
    case "empty_completion":
      return {retry:true, msg:"AI 沒有產生內容，請再試一次。"};
    case "invalid_json":
      return {retry:true, msg:"總評的格式沒有產生成功，請再試一次。"};
    default:
      return {retry:true, msg:"連線暫時有問題，請稍後再按「重試」。"};
  }
}
function aiCleanQuestion(t){
  let q = String(t||"").trim();
  q = q.replace(/^\s*(第\s*[0-9一二三四五六七八九十]+\s*題\s*[：:.、]?)\s*/,"").replace(/^(面試委員|面試官|教授)\s*[：:]\s*/,"").trim();
  return q;
}

// ---------- 流程 ----------
async function aiStart(){
  ai.portfolio = ai.portfolio.trim().slice(0, AI_MAX_PORTFOLIO);
  if(ai.portfolio.length < AI_MIN_PORTFOLIO) return;
  ai.qa = []; ai.report = null; ai.docId = null; ai.saveState = ""; ai.err = null; ai.draft = ""; ai.leaveAsk = false; ai.vnotice = "";
  faceOnStart();
  await aiAskNext();
}
async function aiAskNext(){
  const k = ai.qa.length + 1;
  const ctl = new AbortController();
  ai.ctrl = ctl; ai.err = null; ai.busy = true; ai.streaming = ""; ai.truncated = false; ai.view = "chat"; ai.leaveAsk = false;
  aiRender();
  try{
    const r = await aiSample.task("question", aiQPayload(), {
      signal:ctl.signal,
      onText:({text})=>{ if(ctl===ai.ctrl){ ai.streaming = text; aiUpdateStream(); } }
    });
    if(ctl !== ai.ctrl) return;
    ai.qa.push({q: aiCleanQuestion(r.text), a:null});
    ai.truncated = !!r.truncated;
    if(aiVoiceModeOn()) ai.vstart = true;
    else { faceQBegin(ai.qa[ai.qa.length-1]); if(ai.voice) aiSpeak(ai.qa[ai.qa.length-1].q); }
  }catch(e){
    if(ctl !== ai.ctrl) return;
    ai.err = aiErr(e);
    if(ai.err && ai.err.fatal) aiDisable();
  }finally{
    if(ctl === ai.ctrl){
      ai.busy = false; ai.streaming = ""; ai.ctrl = null; aiRender(true);
      if(ai.vstart){ ai.vstart = false; aiVoiceTurn(); }
    }
  }
}
function aiSubmit(){
  const ta = $ai("aiAns");
  const cur = aiPending();
  if(!ta || !cur || ai.busy) return;
  const v = ta.value.trim();
  if(!v) return;
  aiVoiceClear(); aiStopSpeak(); aiStopDict(true);
  faceQEnd(cur);
  cur.a = v.slice(0, AI_MAX_ANSWER); ai.draft = "";
  if(ai.qa.length >= ai.total) aiGenReport(); else aiAskNext();
}
function aiNormalizeReport(raw, n){
  if(!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const num = v => { v = Math.round(Number(v)); return isFinite(v) ? Math.min(5, Math.max(1, v)) : null; };
  const arr = v => Array.isArray(v) ? v.map(x=>String(x==null?"":x).trim()).filter(Boolean).slice(0,6) : [];
  const sc = raw.scores && typeof raw.scores === "object" ? raw.scores : {};
  const rep = {
    overall: String(raw.overall||"").trim(),
    scores: {depth:num(sc.depth), logic:num(sc.logic), fit:num(sc.fit), expression:num(sc.expression)},
    strengths: arr(raw.strengths), improvements: arr(raw.improvements), nextSteps: arr(raw.nextSteps),
    perQuestion: (Array.isArray(raw.perQuestion) ? raw.perQuestion : []).slice(0, n).map(x=>({comment:String(x&&x.comment||"").trim(), tip:String(x&&x.tip||"").trim()}))
  };
  const anyScore = Object.values(rep.scores).some(v=>v!=null);
  if(!rep.overall && !anyScore) return null;
  return rep;
}
async function aiGenReport(){
  const got = aiAnswered();
  if(!got.length) return;
  // 還沒回答的最後一題不納入
  if(aiPending()) ai.qa.pop();
  faceFinish();
  const ctl = new AbortController();
  ai.ctrl = ctl; ai.err = null; ai.busy = true; ai.prog = 0; ai.view = "reporting"; ai.leaveAsk = false;
  aiRender();
  try{
    const raw = await aiSample.task("report", aiReportPayload(), {
      json:true, signal:ctl.signal,
      onText:({text})=>{ if(ctl===ai.ctrl){ ai.prog = text.length; const el=$ai("aiProg"); if(el) el.textContent = String(text.length); } }
    });
    if(ctl !== ai.ctrl) return;
    const rep = aiNormalizeReport(raw, got.length);
    if(!rep) throw {code:"invalid_json", message:"report shape"};
    ai.report = rep; ai.docId = "iv_" + Date.now(); ai.view = "report";
    ai.busy = false; ai.ctrl = null; aiRender();
    aiSave();
    if(ai.faceSum) faceAiNotes();
    return;
  }catch(e){
    if(ctl !== ai.ctrl) return;
    ai.err = aiErr(e);
    if(ai.err && ai.err.fatal) aiDisable();
    ai.view = "chat";
  }finally{
    if(ctl === ai.ctrl){ ai.busy = false; ai.ctrl = null; aiRender(true); }
  }
}
async function aiSave(){
  if(!aiHasHistory()){ ai.saveState = "off"; aiUpdateSaveLine(); return; }
  ai.saveState = "saving"; aiUpdateSaveLine();
  const got = aiAnswered().map(p=>({q:p.q, a:p.a}));
  const doc = {createdAt: Date.now(), target: ai.target || "", mode: ai.mode, questionCount: ai.total, answered: got.length, qa: got, report: ai.report,
    face: ai.faceSum ? JSON.parse(JSON.stringify(ai.faceSum)) : null, faceNotes: ai.faceNotes || null};   // 只存數字摘要與文字觀察，不存任何影像
  try{
    await aiDb.collection("data/users/" + aiUid).doc(ai.docId).set(doc);
    ai.saveState = "saved"; ai.history = null; aiRefreshAcct();
  }catch(e){ ai.saveState = "failed"; }
  aiUpdateSaveLine();
}
async function aiLoadHistory(){
  ai.view = "history"; ai.histErr = false; ai.history = null; ai.delAsk = null; ai.leaveAsk = false;
  aiRender();
  try{
    const snap = await aiDb.collection("data/users/" + aiUid).get();
    ai.history = snap.docs.map(d=>Object.assign({id:d.id}, d.data())).filter(x=>x && x.report)
      .sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  }catch(e){ ai.histErr = true; }
  if(ai.view === "history") aiRender();
}
async function aiDelete(id){
  try{
    await aiDb.collection("data/users/" + aiUid).doc(id).delete();
    if(ai.history) ai.history = ai.history.filter(x=>x.id !== id);
    ai.delAsk = null; ai.histItem = null; ai.view = "history"; ai.histErr = false;
  }catch(e){ ai.err = {retry:false, msg:"刪除失敗，請稍後再試。"}; ai.delAsk = null; }
  aiRender();
}

// ---------- 開關 ----------
function aiOpen(opts){
  if(!aiReady) return;
  opts = opts || {};
  ai.opener = document.activeElement;
  if(typeof opts.target === "string") ai.target = opts.target;
  ai.view = "setup"; ai.err = null; ai.leaveAsk = false; ai.qa = []; ai.report = null; ai.saveState = ""; ai.draft = "";
  $ai("aiOverlay").hidden = false;
  aiRender(true);
}
function aiReset(){
  aiVoiceClear(); aiStopSpeak(); aiStopDict(true); ai.voiceErr = false; ai.vphase = ""; ai.vnotice = ""; ai.vstart = false;
  faceResetAll();
  if(ai.ctrl){ try{ ai.ctrl.abort(); }catch(e){} }
  ai.ctrl = null; ai.busy = false; ai.streaming = "";
  ai.qa = []; ai.report = null; ai.err = null; ai.leaveAsk = false; ai.view = "setup"; ai.draft = ""; ai.histItem = null; ai.delAsk = null;
}
function aiClose(){
  aiReset();
  location.href = "/placementtw-brand-demo/tool/"; return;
  $ai("aiOverlay").hidden = true;
  if(ai.opener && ai.opener.focus && document.contains(ai.opener)){ try{ ai.opener.focus(); }catch(e){} }
  ai.opener = null;
}
function aiRequestClose(){
  const needs = (ai.view==="chat" && aiAnswered().length>0) || ai.view==="reporting" || (ai.view==="report" && ai.saveState==="failed");
  if(needs && !ai.leaveAsk){ ai.leaveAsk = true; aiRender(); return; }
  aiClose();
}

// ---------- 總評分享：複製文字、存成 PDF／列印（都只在瀏覽器裡處理，不經過伺服器） ----------
function aiAvg(rep){
  const vals = AI_DIMS.map(([k])=>rep && rep.scores ? rep.scores[k] : null).filter(v=>typeof v === "number");
  return vals.length ? vals.reduce((a,b)=>a+b,0)/vals.length : null;
}
function aiShareBar(){
  return `<div class="ai-actions ai-share"><button type="button" class="btn" data-act="copyrep">複製總評</button><button type="button" class="btn" data-act="printrep">存成 PDF／列印</button><span class="hint grow" id="aiShareMsg" role="status" style="margin:0"></span></div>`;
}
function aiShareSrc(){
  if(ai.view === "histDetail" && ai.histItem){
    const h = ai.histItem, qa = Array.isArray(h.qa) ? h.qa : [];
    return {rep: aiNormalizeReport(h.report, qa.length), qa, target: h.target || "", when: new Date(h.createdAt || 0), face: h.face || null, notes: h.faceNotes || null};
  }
  return {rep: ai.report, qa: aiAnswered(), target: ai.target || "", when: new Date(), face: ai.faceSum || null, notes: ai.faceNotes || null};
}
function aiReportText(src){
  const r = src.rep, L = [], avg = aiAvg(r);
  L.push("AI 模擬面試總評" + (src.target ? "：" + src.target : ""), src.when.toLocaleString("zh-TW"), "");
  L.push("總評" + (avg != null ? "（四項平均 " + avg.toFixed(1) + " / 5）" : ""), r.overall, "");
  L.push("四個面向：" + AI_DIMS.map(([k,label])=>label + " " + (r.scores[k] != null ? r.scores[k] : "–")).join("、"), "");
  const list = (title, a) => { if(a.length){ L.push(title); a.forEach(x=>L.push("・" + x)); L.push(""); } };
  list("做得好的地方", r.strengths); list("可以加強的地方", r.improvements);
  L.push("逐題回饋");
  src.qa.forEach((p,i)=>{
    const pq = r.perQuestion[i] || {};
    L.push("第 " + (i+1) + " 題：" + p.q, "我的回答：" + p.a);
    if(pq.comment) L.push("回饋：" + pq.comment);
    if(pq.tip) L.push("更好的答法：" + pq.tip);
    L.push("");
  });
  list("下次可以這樣練習", r.nextSteps);
  L.push("這是 AI 依提供的資料所做的練習回饋，不代表任何學校的真實評分，也無法預測錄取結果。", location.origin + "/placementtw-brand-demo/interview/");
  return L.join("\n");
}
async function aiCopyReport(){
  const src = aiShareSrc(), msg = $ai("aiShareMsg");
  if(!src.rep) return;
  const text = aiReportText(src);
  let ok = false;
  try{ await navigator.clipboard.writeText(text); ok = true; }catch(e){
    try{ const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); ok = document.execCommand("copy"); ta.remove(); }catch(e2){}
  }
  if(msg) msg.textContent = ok ? "已複製，可以貼到 LINE 或 email 給老師、家長。" : "這個瀏覽器不允許複製，請改用「存成 PDF／列印」。";
}
function aiPrintReport(){
  const src = aiShareSrc();
  if(!src.rep) return;
  let box = document.getElementById("aiPrint");
  if(!box){ box = document.createElement("div"); box.id = "aiPrint"; document.body.appendChild(box); }
  box.innerHTML = `<h1>AI 模擬面試總評</h1><p class="ap-meta">${aiEsc(src.target || "（未指定校系）")}・${aiEsc(src.when.toLocaleString("zh-TW"))}</p>`
    + aiReportHtml(src.rep, src.qa, {face:src.face, notes:src.notes, notesState:"", upload:false})
    + `<p class="ap-meta">${aiEsc(location.host)}/interview/</p>`;
  window.print();
}
// 5. 進步紀錄：過去紀錄超過一筆時，畫出每次的四項平均（舊→新，最多最近 20 次）
function aiProgressHtml(list){
  const pts = list.map(h=>({t:h.createdAt || 0, v:aiAvg(h.report)})).filter(x=>x.v != null).sort((a,b)=>a.t-b.t).slice(-20);
  if(pts.length < 2) return "";
  const W = 320, H = 130, L = 26, R = 10, T = 10, B = 22;
  const x = i => L + (pts.length === 1 ? 0 : i * (W - L - R) / (pts.length - 1));
  const y = v => T + (5 - v) * (H - T - B) / 4;
  const grid = [1,2,3,4,5].map(v=>`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`).join("");
  const line = pts.map((p,i)=>`${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const dots = pts.map((p,i)=>`<circle cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="3.5"><title>${new Date(p.t).toLocaleDateString("zh-TW")}：${p.v.toFixed(1)}</title></circle>`).join("");
  const first = pts[0], last = pts[pts.length-1], diff = last.v - first.v;
  const trend = Math.abs(diff) < 0.05 ? "和第一次差不多" : (diff > 0 ? "比第一次高 " : "比第一次低 ") + (Math.abs(diff) < 0.05 ? "" : Math.abs(diff).toFixed(1) + " 分");
  const sum = `共 ${pts.length} 次練習；最近一次四項平均 ${last.v.toFixed(1)}，${trend}。`;
  return `<div class="ai-progress"><div class="block-title" style="margin-top:0">進步紀錄</div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="每次練習的四項平均分數變化。${sum}">${grid}<polyline points="${line}"/>${dots}
      <text x="${L}" y="${H-6}">${new Date(first.t).toLocaleDateString("zh-TW")}</text><text x="${W-R}" y="${H-6}" text-anchor="end">${new Date(last.t).toLocaleDateString("zh-TW")}</text></svg>
    <p class="hint" style="margin:4px 0 0">${sum}AI 每次評分會有些起伏，看整體趨勢就好。</p></div>`;
}

// ---------- 畫面 ----------
function aiReportHtml(rep, qa, ex){
  const scores = AI_DIMS.map(([k,label])=>{
    const v = rep.scores[k];
    const pips = [1,2,3,4,5].map(i=>`<i class="${v!=null && i<=v ? "on":""}"></i>`).join("");
    return `<div class="ai-score-row"><span>${label}</span><span class="pips" aria-hidden="true">${pips}</span><span class="num">${v!=null? v : "–"}</span></div>`;
  }).join("");
  const vals = AI_DIMS.map(([k])=>rep.scores[k]).filter(v=>v!=null);
  const avg = vals.length ? (vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(1) : null;
  const list = a => a.length ? `<ul class="ai-list">${a.map(x=>`<li>${aiEsc(x)}</li>`).join("")}</ul>` : `<div class="hint">（無）</div>`;
  const perQ = qa.map((p,i)=>{
    const pq = rep.perQuestion[i] || {};
    return `<div class="ai-qcard"><div class="qt">第 ${i+1} 題　${aiEsc(p.q)}</div><div class="at">${aiEsc(p.a)}</div>${pq.comment? `<div>${aiEsc(pq.comment)}</div>`:""}${pq.tip? `<div class="tip">更好的答法：${aiEsc(pq.tip)}</div>`:""}</div>`;
  }).join("");
  return `
    <p class="rp-disclaimer">這是 AI 依你提供的資料所做的練習回饋，不代表任何學校的真實評分，也無法預測錄取結果。</p>
    <div class="block-title" style="margin-top:8px">總評${avg? `　<span class="info-tag">四項平均 ${avg} / 5</span>`:""}</div>
    <p class="rp-overall">${aiEsc(rep.overall)}</p>
    <div class="block-title">四個面向</div>
    ${scores}
    <div class="block-title">做得好的地方</div>${list(rep.strengths)}
    <div class="block-title">可以加強的地方</div>${list(rep.improvements)}
    <div class="block-title">逐題回饋</div>${perQ}
    ${aiFaceBlock(ex)}
    <div class="block-title">下次可以這樣練習</div>${list(rep.nextSteps)}`;
}
function aiSaveLineText(){
  switch(ai.saveState){
    case "saving": return {cls:"info", t:"正在存到你的紀錄…"};
    case "saved": return {cls:"info", t:(aiAuthOn ? "已存到你的帳號，之後在任何裝置登入都可以從「過去紀錄」回看（備審資料全文不會被保存）。" : "已存在這台裝置的瀏覽器裡，之後可從「過去紀錄」回看（備審資料全文不會被保存；清除瀏覽器資料或換裝置就看不到）。")};
    case "failed": return {cls:"warn", t:"這次的總評還沒存成功。", retry:true};
    case "off": return {cls:"info", t:"這個瀏覽器不允許儲存資料（可能是無痕模式），這次的總評不會被保存，請自行複製需要的內容。"};
    default: return null;
  }
}
function aiUpdateSaveLine(){
  const el = $ai("aiSaveLine");
  if(!el) return;
  const s = aiSaveLineText();
  el.innerHTML = s ? `<div class="ai-note ${s.cls}">${s.t}${s.retry? `<div class="ai-actions"><button type="button" class="btn" data-act="resave">重新儲存</button></div>`:""}</div>` : "";
}
function aiErrNote(){
  if(!ai.err) return "";
  return `<div class="ai-note err" role="alert">${aiEsc(ai.err.msg)}</div>`;
}
function aiUpdateStream(){
  const el = $ai("aiStream");
  if(!el) return;
  el.querySelector(".txt").textContent = ai.streaming || "面試委員思考中…";
  el.classList.toggle("wait", !ai.streaming);
  const b = $ai("aiBody"); if(b) b.scrollTop = b.scrollHeight;
}
function aiRender(focusAfter){
  const head = $ai("aiHead"), body = $ai("aiBody"), foot = $ai("aiFoot");
  if(!head) return;
  const v = ai.view;
  aiVoiceClear(); ai.vphase = "";
  aiStopDict(true);
  if(v !== "chat") aiStopSpeak();
  const titles = {setup:"AI 模擬面試", chat:"模擬面試進行中", reporting:"產生總評中", report:"面試總評", history:"過去紀錄", histDetail:"過去紀錄"};
  head.innerHTML = `<div><h3 id="aiTitle">${titles[v]}</h3>${ai.target && v!=="history" && v!=="histDetail" ? `<div class="ai-sub">${aiEsc(ai.target)}</div>`:""}</div>
    <button type="button" class="close-btn" data-act="close" aria-label="關閉">✕</button>`;
  let bodyHtml = "", footHtml = "";

  const leaveBar = () => {
    const can = v==="chat" && aiAnswered().length>0 && !ai.busy;
    return `<div class="ai-note warn" role="alert">離開會放棄目前的面試進度${v==="report"? "（這份總評還沒存成功）":""}。要離開嗎？
      <div class="ai-actions">
        <button type="button" class="btn" data-act="stay">繼續</button>
        ${can? `<button type="button" class="btn" data-act="finish">結束並產生總評</button>`:""}
        <button type="button" class="btn danger" data-act="leave">離開</button>
      </div></div>`;
  };

  if(v === "setup"){
    const len = ai.portfolio.length;
    bodyHtml = `
      <p class="ai-lead">貼上或上傳你的備審資料（${ai.track === "tve" ? "專題實作、實習科目學習成果、證照、競賽、自傳、讀書計畫都可以" : "自我介紹、自傳、學習歷程、讀書計畫都可以"}）。第一題固定請你用一分鐘介紹自己、說明為什麼想讀這個系，接著 AI 面試官會照著內容逐題追問，你用打字或語音作答，全部答完後會拿到一份總評。</p>
      <div class="ai-field"><label for="aiTrack">你要準備哪一種面試？</label>
        <select id="aiTrack">${AI_TRACKS.map(([v,n])=>`<option value="${v}"${ai.track===v?" selected":""}>${n}</option>`).join("")}</select>
        <div class="hint" style="margin:0">${ai.track === "tve" ? "高職生：面試官會多問專題實作、實習科目、證照與技藝競賽這類實作經驗。" : "高中生：面試官依你的學習歷程與備審資料追問。"}</div></div>
      <div class="ai-field"><label for="aiTarget">想模擬的校系（選填）</label>
        <input type="text" id="aiTarget" maxlength="60" list="aiDeptList" autocomplete="off" placeholder="${ai.track === "tve" ? "例如：國立臺北科技大學 電機工程系" : "例如：國立臺灣大學 資訊工程學系"}" value="${aiEsc(ai.target)}"><div class="hint" style="margin:4px 0 0">${ai.track === "tve" ? "輸入校名或系名，從清單選一個，面試官就會參考該系四技二專甄選入學的指定項目甄試與學習歷程備審資料規定出題。" : "輸入校名或系名，從清單選一個，面試官就會參考該系公開的招生資訊（大學個人申請）出題。"}</div><div class="hint" id="aiCtxNote" style="margin:6px 0 0" role="status">${aiCtxNoteText()}</div></div>
      <div class="ai-field"><label for="aiPortfolio">備審資料（可貼上文字，或上傳檔案；至少 ${AI_MIN_PORTFOLIO} 字，最多 ${AI_MAX_PORTFOLIO} 字）</label>
        <div class="ai-actions ai-upl"><button type="button" class="btn" id="aiUpBtn" data-act="fileup">上傳檔案（txt／md／docx／pptx／pdf）</button><span class="ai-file-note grow" id="aiFileNote" role="status">${aiFileNoteHtml()}</span></div>
        <textarea class="ai-ta" id="aiPortfolio" rows="10" maxlength="${AI_MAX_PORTFOLIO}" placeholder="${ai.track === "tve" ? "例如：專題實作做了……，我負責……；考到……丙級證照；實習時……" : "例如：高二參加校內科展，主題是……，我負責……；加入資訊社後，……"}">${aiEsc(ai.portfolio)}</textarea>
        <div class="ai-actions">${aiDictBtnHtml("aiPortfolio")}<span class="hint grow" id="aiDictNote" style="margin:0" role="status"></span><span class="ai-count"><span id="aiCount">${len}</span> / ${AI_MAX_PORTFOLIO}</span></div></div>
      ${ai.maxTotal ? `<div class="ai-field"><span class="ai-lbl">題數</span><div class="ai-note info" style="margin:0">免費試用固定 <b>${ai.maxTotal} 題</b>，完整體驗 AI 追問與總評。想練更多題，可以看看<a href="/placementtw-brand-demo/pricing/">方案與價格</a>。</div></div>` : `<div class="ai-field"><label for="aiTotal">題數</label>
        <select id="aiTotal">${AI_TOTAL_PRESETS.map(n=>`<option value="${n}"${(!ai.totalCustom && n===ai.total)?" selected":""}>${aiTotalLabel(n)}</option>`).join("")}<option value="custom"${ai.totalCustom?" selected":""}>自訂題數（${AI_TOTAL_MIN}–${AI_TOTAL_MAX} 題）</option></select>
        <input type="number" id="aiTotalCustom" min="${AI_TOTAL_MIN}" max="${AI_TOTAL_MAX}" inputmode="numeric" value="${ai.total}" aria-label="自訂題數"${ai.totalCustom?"":" hidden"} style="max-width:9em">
        <div class="hint" style="margin:0">題數越多，總評需要的時間也越長，也會用掉較多網站的每日額度；隨時可以按「結束並產生總評」提前結束。</div></div>`}
      <div class="ai-field"><label for="aiMode">面試類型</label>
        <select id="aiMode">${AI_MODES.map(([v,n])=>`<option value="${v}"${ai.mode===v?" selected":""}>${n}</option>`).join("")}</select>
        <div class="hint" style="margin:0">${ai.mode==="english" ? "第 1 題改成英文自我介紹，之後全部用英文問；總評用中文，會特別看英文表達。語音輸入會改聽英文。" : ai.mode==="mixed" ? "除了依備審資料追問，也會出情境題（例如小組有人不做事怎麼辦）和與科系相關的思考題。" : "面試官照你的備審資料逐題追問，大部分科系的面試都是這樣。"}</div></div>
      ${aiDictSupported()? `<div class="hint" style="margin:0 0 10px">「語音輸入」使用瀏覽器內建的語音辨識；部分瀏覽器（例如 Chrome）會把你的聲音送到瀏覽器供應商的伺服器處理，這不是 Claude 的功能。</div>`:""}
      ${aiDictSupported()? `<label class="ai-check"><input type="checkbox" id="aiVMode"${ai.vmode?" checked":""}><span>語音面試模式（像真的面試）<span class="hint" style="display:block;margin:2px 0 0">面試委員開口提問，你直接用說的回答，停頓後自動送出、進入下一題。需要允許麥克風；若瀏覽器或這個頁面不允許，會自動改回打字作答。</span></span></label>` : ""}
      ${aiVoiceSupported()? `<label class="ai-check"><input type="checkbox" id="aiVoice"${ai.voice?" checked":""}><span>用語音朗讀面試委員的問題<span class="hint" style="display:block;margin:2px 0 0">朗讀用瀏覽器內建語音。沒開語音面試模式時，回答用打字，或按「語音輸入」／用手機、電腦鍵盤的聽寫。</span></span></label>` : ""}
      ${aiVoiceSupported()? `<div class="ai-voicebox">
        <div class="ai-field"><label for="aiVoiceSel">朗讀聲音</label><select id="aiVoiceSel">${aiVoiceOptionsHtml()}</select></div>
        <div class="ai-field"><label for="aiRate">語速</label><select id="aiRate">${[[0.8,"慢"],[0.95,"正常"],[1.1,"稍快"]].map(([r,n])=>`<option value="${r}"${Math.abs(ai.rate-r)<0.01?" selected":""}>${n}</option>`).join("")}</select></div>
        <div class="ai-actions" style="margin:0"><button type="button" class="btn" data-act="vtest">試聽</button></div>
        <div class="hint" id="aiVoiceTip" style="margin:6px 0 0">${aiEsc(aiVoiceTipHtml())}</div>
        <div class="hint" style="margin:2px 0 0">聲音由你的瀏覽器提供，品質因裝置而異；名稱含「Online」的聲音，有些瀏覽器會把要朗讀的文字送到雲端處理。</div>
      </div>` : ""}
      <label class="ai-check"><input type="checkbox" id="aiFace"${face.want?" checked":""}><span>面試時用鏡頭記錄表情與視線（選用，實驗功能）<span class="hint" style="display:block;margin:2px 0 0">結束後會多一份「視線、笑容、皺眉、點頭」的練習提示。影像只在你的瀏覽器裡處理，不上傳、不儲存，只留下數字。瀏覽器會先詢問是否允許使用鏡頭；若你不允許或裝置沒有鏡頭，面試照常進行，結束後也可以改上傳你另外錄的影片來分析。打字作答時會低頭看鍵盤，建議搭配語音面試模式。</span></span></label>
      <div class="ai-note info">每次出題與產生總評，都會把你的備審資料與回答經由本站的伺服器送給 Anthropic 的 Claude 處理，本站不保存備審資料全文。${aiAuthOn ? "「過去紀錄」只存題目、你的回答與總評，存在你登入的帳號下（換裝置登入也看得到），可隨時用上方的「刪除我的資料」清除。" : aiHasHistory()? "「過去紀錄」只存題目、你的回答與總評，而且只存在這台裝置的瀏覽器裡。" : "這個瀏覽器不允許儲存資料，這次的紀錄不會被保存。"} 詳見<a href="/placementtw-brand-demo/privacy/">隱私與使用須知</a>。</div>`;
    footHtml = `<div class="ai-actions">
        ${aiHasHistory()? `<button type="button" class="btn" data-act="history">過去紀錄</button>`:""}
        <span class="grow"></span>
        <button type="button" class="btn primary" id="aiStart" data-act="start"${len<AI_MIN_PORTFOLIO?" disabled":""}>開始面試</button>
      </div>`;
  }
  else if(v === "chat"){
    const pend = aiPending();
    const answered = aiAnswered().length;
    const shown = Math.min(ai.total, ai.qa.length + (ai.busy ? 1 : 0)) || 1;
    const msgs = ai.qa.map((p,i)=>`<div class="msg q"><span class="who">面試委員${aiVoiceSupported()? `<button type="button" class="speak-btn" data-act="speak" data-i="${i}" aria-label="朗讀第 ${i+1} 題">朗讀</button>`:""}</span>${aiEsc(p.q)}</div>${p.a!=null? `<div class="msg a"><span class="who">你</span>${aiEsc(p.a)}</div>`:""}`).join("");
    const stream = ai.busy ? `<div class="msg q${ai.streaming? "":" wait"}" id="aiStream"><span class="who">面試委員</span><span class="txt">${aiEsc(ai.streaming || "面試委員思考中…")}</span></div>` : "";
    bodyHtml = `<div class="ai-prog"><b>第 ${shown} / ${ai.total} 題</b><span class="ai-bar"><i style="width:${Math.round(100*answered/ai.total)}%"></i></span><span>已回答 ${answered}</span></div>
      <div class="ai-msgs" aria-live="polite">${msgs}${stream}</div>`;
    let f = "";
    if(ai.leaveAsk) f += leaveBar();
    f += aiErrNote();
    if(ai.voiceErr) f += `<div class="ai-note info">這個環境無法朗讀問題，已改成只顯示文字。</div>`;
    if(ai.vnotice) f += `<div class="ai-note warn" role="status">已改回打字作答。${aiEsc(ai.vnotice)}</div>`;
    if(face.msg && face.state !== "idle") f += `<div class="ai-note info" role="status">${aiEsc(face.msg)}</div>`;
    const vm = aiVoiceModeOn() && (ai.busy || pend);
    if(ai.truncated && pend) f += `<div class="ai-note info">這一題被截短了，你可以直接依看得到的部分回答。</div>`;
    if(vm && ai.busy){
      f += aiVPanelHtml();
    } else if(pend && !ai.busy){
      if(vm) f += aiVPanelHtml();
      f += `<div class="ai-composer"><label class="hint" for="aiAns" style="margin:0">你的回答${vm? "（說話的內容會即時出現在這裡，也可以直接修改）" : "（Ctrl / ⌘ + Enter 送出）" + (aiVoiceSupported()? "　想用說的：按「語音輸入」，或點一下作答框後用鍵盤的麥克風／系統聽寫":"")}</label>
        <textarea class="ai-ta" id="aiAns" maxlength="${AI_MAX_ANSWER}" placeholder="用幾句話具體說明，最好有實際的例子或做法">${aiEsc(ai.draft)}</textarea>
        <div class="hint" id="aiDictNote" style="margin:0" role="status"></div>
        <div class="ai-timer" id="aiTimer"></div>
        <div class="ai-actions">${vm? "" : aiDictBtnHtml("aiAns")}<span class="hint grow" style="margin:0"><span id="aiAnsCount">${ai.draft.length}</span> / ${AI_MAX_ANSWER}</span>
          ${answered>0? `<button type="button" class="btn" data-act="finish">結束並產生總評</button>`:""}
          <button type="button" class="btn primary" id="aiSend" data-act="send"${ai.draft.trim()?"":" disabled"}>${ai.qa.length>=ai.total? "送出並產生總評":"送出"}</button></div></div>`;
    } else if(ai.busy){
      f += `<div class="ai-actions"><span class="hint grow" style="margin:0">面試委員正在準備下一題…</span><button type="button" class="btn" data-act="stop">停止</button></div>`;
    } else {
      const done = ai.qa.length >= ai.total && !pend;
      f += `<div class="ai-actions"><span class="grow"></span>
        ${answered>0 && !done? `<button type="button" class="btn" data-act="finish">結束並產生總評</button>`:""}
        ${ai.err && !ai.err.retry && !done? `<button type="button" class="btn" data-act="back">修改備審資料</button>`:""}
        ${done? `<button type="button" class="btn primary" data-act="finish">${ai.err? "重試產生總評":"產生總評"}</button>`
              : (ai.err && !ai.err.retry ? "" : `<button type="button" class="btn primary" data-act="retryq">${ai.err? "重試":"重新出題"}</button>`)}</div>`;
    }
    footHtml = f;
  }
  else if(v === "reporting"){
    bodyHtml = `<div class="ai-wait" role="status"><span class="spinner"></span><span>面試委員正在整理你的總評，通常需要 20–60 秒…<br><span class="hint">已接收 <span id="aiProg">${ai.prog}</span> 字</span></span></div>`;
    footHtml = (ai.leaveAsk? leaveBar() : "") + `<div class="ai-actions"><span class="grow"></span><button type="button" class="btn" data-act="stop">取消</button></div>`;
  }
  else if(v === "report"){
    bodyHtml = `<div id="aiSaveLine"></div>` + aiShareBar() + aiReportHtml(ai.report, aiAnswered(), {face:ai.faceSum, notes:ai.faceNotes, notesState:ai.faceNotesState, upload:true});
    footHtml = (ai.leaveAsk? leaveBar() : "") + `<div class="ai-actions">
        ${aiHasHistory()? `<button type="button" class="btn" data-act="history">過去紀錄</button>`:""}
        <span class="grow"></span>
        <button type="button" class="btn" data-act="again">再練一次</button>
        <button type="button" class="btn primary" data-act="close">完成</button></div>`;
  }
  else if(v === "history"){
    if(ai.histErr) bodyHtml = `<div class="ai-note err" role="alert">讀不到你的過去紀錄，請稍後再試。<div class="ai-actions"><button type="button" class="btn" data-act="history">重試</button></div></div>`;
    else if(ai.history == null) bodyHtml = `<div class="ai-wait" role="status"><span class="spinner"></span><span>讀取中…</span></div>`;
    else if(!ai.history.length) bodyHtml = `<div class="empty">還沒有紀錄。完成一次模擬面試後，總評會自動存在這裡。</div>`;
    else bodyHtml = aiProgressHtml(ai.history) + ai.history.map(h=>{
      const vals = AI_DIMS.map(([k])=>h.report && h.report.scores ? h.report.scores[k] : null).filter(x=>typeof x==="number");
      const avg = vals.length ? (vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(1) : "–";
      const d = new Date(h.createdAt||0);
      return `<button type="button" class="hist-item" data-act="open" data-id="${aiEsc(h.id)}"><span class="hm"><div class="ht">${aiEsc(h.target || "（未指定校系）")}</div><div class="hd">${d.toLocaleDateString("zh-TW")} ${d.toLocaleTimeString("zh-TW",{hour:"2-digit",minute:"2-digit"})}・${h.answered||0} 題${AI_MODE_TAG[h.mode] ? "・" + AI_MODE_TAG[h.mode] : ""}</div></span><span class="hist-score">${avg} / 5</span></button>`;
    }).join("");
    footHtml = `<div class="ai-actions"><button type="button" class="btn" data-act="back">← 回到面試設定</button></div>`;
  }
  else if(v === "histDetail"){
    const h = ai.histItem;
    const d = new Date(h.createdAt||0);
    const qa = Array.isArray(h.qa) ? h.qa : [];
    const rep = aiNormalizeReport(h.report, qa.length) || {overall:"", scores:{}, strengths:[], improvements:[], nextSteps:[], perQuestion:[]};
    bodyHtml = `<div class="hint" style="margin-top:0">${aiEsc(h.target || "（未指定校系）")}・${d.toLocaleString("zh-TW")}</div>` + aiErrNote() + aiShareBar() + aiReportHtml(rep, qa, {face:h.face || null, notes:h.faceNotes || null, notesState:"", upload:false});
    footHtml = ai.delAsk === h.id
      ? `<div class="ai-note warn" role="alert">要永久刪除這筆紀錄嗎？刪除後無法復原。<div class="ai-actions"><button type="button" class="btn" data-act="delno">先不要</button><button type="button" class="btn danger" data-act="delyes" data-id="${aiEsc(h.id)}">確定刪除</button></div></div>`
      : `<div class="ai-actions"><button type="button" class="btn" data-act="history">← 回到清單</button><span class="grow"></span><button type="button" class="btn danger" data-act="delask" data-id="${aiEsc(h.id)}">刪除這筆</button></div>`;
  }

  body.innerHTML = bodyHtml;
  foot.innerHTML = footHtml;
  if(v === "report") aiUpdateSaveLine();
  if(v === "chat") aiTick();
  faceBarSync();
  if(v === "chat"){ body.scrollTop = body.scrollHeight; }
  else if(v !== "setup" || focusAfter === undefined){ body.scrollTop = 0; }
  if(focusAfter){
    const t = (v==="setup") ? $ai("aiPortfolio") : (v==="chat" ? $ai("aiAns") : null);
    if(t){ try{ t.focus({preventScroll:true}); }catch(e){} }
  }
}

// 作答計時：開始打字（或語音辨識出第一個字）才起算，不算面試委員唸題目的時間；超過 90 秒提醒精簡
function aiTick(){
  const el = $ai("aiTimer"), cur = aiPending(), ta = $ai("aiAns");
  if(!el) return;
  if(!cur || !ta){ el.textContent = ""; return; }
  if(cur.t0 == null){
    if(!ta.value.trim()){ el.textContent = ""; el.classList.remove("warn"); return; }
    cur.t0 = Date.now();
  }
  const s = Math.floor((Date.now() - cur.t0) / 1000), long = s >= 90;
  el.textContent = "作答時間 " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") + (long ? "・真實面試一題多半 1 分鐘左右，可以試著更精簡" : "");
  el.classList.toggle("warn", long);
}
setInterval(aiTick, 1000);

// ---------- 事件 ----------
(function aiBind(){
  const ov = $ai("aiOverlay");
  ov.addEventListener("click", e=>{
    if(e.target === ov){ aiRequestClose(); return; }
    const t = e.target.closest("[data-act]");
    if(!t) return;
    const act = t.getAttribute("data-act");
    switch(act){
      case "close": aiRequestClose(); break;
      case "copyrep": aiCopyReport(); break;
      case "printrep": aiPrintReport(); break;
      case "stay": ai.leaveAsk = false; aiRender(); break;
      case "leave": aiClose(); break;
      case "start": aiStart(); break;
      case "send": aiSubmit(); break;
      case "finish": aiGenReport(); break;
      case "retryq": aiAskNext(); break;
      case "dict": aiDictToggle(t.getAttribute("data-target")); break;
      case "speak": {
        const q = ai.qa[Number(t.getAttribute("data-i"))];
        if(!q) break;
        if(aiVoiceModeOn() && q === aiPending() && !ai.busy) aiVoiceTurn(); else aiSpeak(q.q);
        break;
      }
      case "vtest": aiSpeak(AI_VOICE_SAMPLE); break;
      case "vskip": aiStopSpeak(); aiVoiceListen(false); break;
      case "vmic": aiVoiceListen(false); break;
      case "vdone": aiVoiceDone(); break;
      case "vredo": { const p0 = aiPending(); if(p0) p0.t0 = null; const ta = $ai("aiAns"); if(ta){ ta.value = ""; ai.draft = ""; const b = $ai("aiSend"); if(b) b.disabled = true; const c = $ai("aiAnsCount"); if(c) c.textContent = "0"; } aiVoiceListen(false); break; }
      case "vrepeat": aiVoiceTurn(); break;
      case "vexit": aiVoiceExit(""); break;
      case "stop":
        if(ai.ctrl){ try{ ai.ctrl.abort(); }catch(e){} }
        // 取消後回到對話畫面（不顯示錯誤），讓使用者自己決定下一步
        ai.ctrl = null; ai.busy = false; ai.streaming = ""; ai.err = null; ai.leaveAsk = false; ai.view = "chat"; aiRender();
        break;
      case "again": faceResetAll(); ai.view = "setup"; ai.qa = []; ai.report = null; ai.saveState = ""; ai.err = null; ai.leaveAsk = false; aiRender(true); break;
      case "resave": aiSave(); break;
      case "fileup": { const fi = $ai("aiPortfolioFile"); if(fi) fi.click(); break; }
      case "faceup": { const fi = $ai("aiFaceFile"); if(fi) fi.click(); break; }
      case "facestop": if(face.cancel) face.cancel("cancel"); break;
      case "facealign": { const fo = $ai("aiFaceOffset"); faceReapply(fo ? fo.value : 0); break; }
      case "history": aiLoadHistory(); break;
      case "back": ai.view = "setup"; ai.err = null; aiRender(true); break;
      case "open": {
        const id = t.getAttribute("data-id");
        const h = (ai.history||[]).find(x=>x.id===id);
        if(h){ ai.histItem = h; ai.view = "histDetail"; ai.err = null; ai.delAsk = null; aiRender(); if(h.face && !face.mod) faceLoadMod().then(()=>{ if(ai.view === "histDetail" && ai.histItem === h) aiRender(); }); }
        break;
      }
      case "delask": ai.delAsk = t.getAttribute("data-id"); aiRender(); break;
      case "delno": ai.delAsk = null; aiRender(); break;
      case "delyes": aiDelete(t.getAttribute("data-id")); break;
    }
  });
  ov.addEventListener("input", e=>{
    const t = e.target;
    if(t.id === "aiPortfolio"){
      ai.portfolio = t.value;
      const c = $ai("aiCount"); if(c) c.textContent = String(t.value.length);
      const b = $ai("aiStart"); if(b) b.disabled = t.value.trim().length < AI_MIN_PORTFOLIO;
    } else if(t.id === "aiTotalCustom"){
      if(t.value !== "") ai.total = aiClampTotal(t.value);
    } else if(t.id === "aiTarget"){ ai.target = t.value;
      if(ai.ctx && ai.target.trim() !== ai.ctxTarget){ ai.ctx = ""; const n = $ai("aiCtxNote"); if(n) n.textContent = ""; }
      aiDeptPick(ai.target);
    } else if(t.id === "aiAns"){
      ai.draft = t.value;
      { const cp = aiPending(); if(cp && cp.t0 == null && t.value.trim()) cp.t0 = Date.now(); }   // 打字立刻起算（語音辨識填字由 aiTick 補上）
      const c = $ai("aiAnsCount"); if(c) c.textContent = String(t.value.length);
      const b = $ai("aiSend"); if(b) b.disabled = !t.value.trim();
      if(t.value && !ai.busy) faceQBegin(aiPending());   // 語音模式還在唸題目就開始打字：從這時起算作答時間（不然只記到送出前 1 秒）
    }
  });
  ov.addEventListener("change", e=>{
    if(e.target.id === "aiTotal"){
      if(e.target.value === "custom"){
        ai.totalCustom = true; const c = $ai("aiTotalCustom");
        if(c){ c.hidden = false; c.value = String(ai.total); try{ c.focus(); c.select(); }catch(err){} }
      } else { ai.totalCustom = false; ai.total = aiClampTotal(e.target.value); const c = $ai("aiTotalCustom"); if(c) c.hidden = true; }
    }
    if(e.target.id === "aiTotalCustom"){ ai.total = aiClampTotal(e.target.value); e.target.value = String(ai.total); }
    if(e.target.id === "aiTrack"){ const v = AI_TRACKS.some(([x])=>x === e.target.value) ? e.target.value : "gsat"; if(v !== ai.track){ ai.track = v; ai.ctx = ""; ai.ctxWarn = ""; aiDeptList(); aiDeptPick(ai.target); } aiRender(); }
    if(e.target.id === "aiMode"){ ai.mode = AI_MODES.some(([v])=>v === e.target.value) ? e.target.value : "portfolio"; aiRender(); }
    if(e.target.id === "aiPortfolioFile"){ const fl = Array.from(e.target.files || []); e.target.value = ""; if(fl.length) aiUploadFiles(fl); }
    if(e.target.id === "aiFace"){ face.want = !!e.target.checked; faceSavePref(); }
    if(e.target.id === "aiFaceFile"){ const ff = e.target.files && e.target.files[0]; e.target.value = ""; if(ff) faceAnalyzeFile(ff); }
    if(e.target.id === "aiVMode"){ ai.vmode = !!e.target.checked; ai.vnotice = ""; aiSaveVoicePref(); }
    if(e.target.id === "aiVAuto"){ ai.vauto = !!e.target.checked; aiSaveVoicePref(); if(!ai.vauto) clearTimeout(ai.vtimer); else if(ai.vphase === "listening" && ai.vgot){ clearTimeout(ai.vtimer); ai.vtimer = setTimeout(aiVoiceDone, ai.vsilence); } aiVoiceStatus(); }
    if(e.target.id === "aiVoiceSel"){ ai.voiceName = e.target.value || ""; aiSaveVoicePref(); aiSpeak(AI_VOICE_SAMPLE); }
    if(e.target.id === "aiRate"){ ai.rate = Number(e.target.value) || 0.95; aiSaveVoicePref(); aiSpeak(AI_VOICE_SAMPLE); }
    if(e.target.id === "aiVoice"){ ai.voice = !!e.target.checked; ai.voiceErr = false; aiSaveVoicePref(); if(!ai.voice) aiStopSpeak(); }
  });
  // 拖曳檔案到備審資料文字框
  const dropOk = e => e.target && e.target.id === "aiPortfolio" && e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
  ov.addEventListener("dragover", e=>{ if(dropOk(e)){ e.preventDefault(); e.target.classList.add("ai-drop"); } });
  ov.addEventListener("dragleave", e=>{ if(e.target && e.target.id === "aiPortfolio") e.target.classList.remove("ai-drop"); });
  ov.addEventListener("drop", e=>{ if(dropOk(e)){ e.preventDefault(); e.target.classList.remove("ai-drop"); aiUploadFiles(e.dataTransfer.files); } });
  ov.addEventListener("keydown", e=>{
    if(e.target.id === "aiAns" && e.key === "Enter" && (e.ctrlKey || e.metaKey)){ e.preventDefault(); aiSubmit(); }
  });
  document.addEventListener("keydown", e=>{
    if(e.key === "Escape" && !ov.hidden){ aiRequestClose(); }
  });
})();


// =====================================================================
// 表情與視線回饋（選用，實驗功能）
// 兩種來源：
//   1) 面試時用鏡頭即時記錄（發布頁面的框架通常不開放鏡頭，被擋時會清楚說明並照常面試）
//   2) 面試後上傳一支錄影，在你的瀏覽器裡分析（檔案上傳是被允許的）
// 影像只在瀏覽器裡處理，不上傳、不儲存；只留下「數字摘要」。量的是可觀察的行為（視線、笑容、皺眉、
// 點頭、頭部動作），不是情緒判斷。偵測用的 MediaPipe 模型（約 26 MB）只在使用者真的開啟時才下載。
// =====================================================================
const FACE_BASE = "/placementtw-brand-demo/assets/face/";
const face = {
  want:false,                 // 設定頁的勾選
  state:"idle",               // idle | loading | calibrating | live | stopped | blocked | failed
  msg:"",                     // 給使用者看的說明（被擋、載入失敗…），顯示在面試畫面
  mod:null, coach:null, stream:null,
  t0:0,                       // 面試開始的時間點（performance.now），用來替每題標記「錄影時間軸」
  calibTimer:null, lastUi:0,
  job:null,                   // 上傳分析：{state:"loading"|"running"|"err", pct, msg}
  frames:null, offset:0, cancel:null
};
try{ if(window.localStorage && localStorage.getItem("aiFace") === "1") face.want = true; }catch(e){}
function faceSavePref(){ try{ localStorage.setItem("aiFace", face.want ? "1" : "0"); }catch(e){} }

async function faceLoadMod(){
  if(face.mod) return face.mod;
  try{ face.mod = await import(FACE_BASE + "face-metrics.js"); }catch(e){ face.mod = null; }
  return face.mod;
}
async function faceGetCoach(maxFps){
  const m = await faceLoadMod();
  if(!m) throw {kind:"mod"};
  if(!face.coach){
    try{
      // 網站可以直接提供 .task 模型檔，不必像 Artifact 版那樣包成 base64
      face.coach = await m.FaceCoach.create({
        bundleUrl: FACE_BASE + "vendor/vision_bundle.js", wasmDir: FACE_BASE + "vendor/wasm", modelUrl: FACE_BASE + "vendor/face_landmarker.task",
        delegate:"CPU", maxFps: maxFps || 15      // CPU（XNNPACK）約 25 ms/幀且穩定；GPU 在部分環境（軟體繪圖）反而慢很多
      });
    }catch(e){ throw {kind:"model", detail: e}; }
  }
  face.coach.cfg.maxFps = maxFps || 15;
  return face.coach;
}
function faceSec(){ return face.t0 ? (performance.now() - face.t0) / 1000 : 0; }
function faceVideo(){ return $ai("aiFaceVideo"); }

// ---------- 每題的時間標記（不論鏡頭有沒有開，都記，之後上傳錄影要靠它對齊各題） ----------
function faceQBegin(q){
  if(!q || q.ts0 != null) return;
  q.ts0 = faceSec();
  const an = face.coach && face.coach.analyzer;
  if(an && (face.state === "live" || face.state === "calibrating")) an.beginSegment(ai.qa.indexOf(q) + 1, "第" + (ai.qa.indexOf(q) + 1) + "題");
}
function faceOpenPending(){
  const an = face.coach && face.coach.analyzer, q = aiPending();
  if(an && q && q.ts0 != null && q.ts1 == null && !an.cur){ const n = ai.qa.indexOf(q) + 1; an.beginSegment(n, "第" + n + "題"); }
}
function faceQEnd(q){
  if(!q) return;
  if(q.ts0 == null) q.ts0 = Math.max(0, faceSec() - 1);
  q.ts1 = faceSec();
  const an = face.coach && face.coach.analyzer;
  if(an && an.cur) an.endSegment();
}

// ---------- 開始／結束 ----------
function faceOnStart(){
  faceStopLive();
  face.t0 = performance.now(); face.msg = ""; face.job = null; face.frames = null; face.offset = 0; face.cancel = null;
  ai.faceSum = null; ai.faceNotes = null; ai.faceNotesState = "";
  if(face.coach){ face.coach.analyzer.reset(); face.coach.analyzer.baseline = null; }
  if(face.state === "blocked" || face.state === "failed") face.state = "idle";   // 每次面試重新試一次
  if(face.want) faceLiveStart();
}
function faceResetAll(){
  faceStopLive();
  if(face.cancel){ try{ face.cancel("cancel"); }catch(e){} }
  face.job = null; face.frames = null; face.msg = ""; ai.faceSum = null; ai.faceNotes = null; ai.faceNotesState = "";
  faceBarSync();
}

async function faceLiveStart(){
  if(!face.want) return;
  if(face.state === "live" || face.state === "calibrating" || face.state === "loading") return;
  face.state = "loading"; face.msg = ""; faceBarSync();
  try{
    if(!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") throw {name:"NoMediaDevices"};
    // 先要鏡頭、再載入模型：鏡頭被擋時可以馬上放棄，不用白白下載 26 MB
    const stream = await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640}, height:{ideal:480}, facingMode:"user"}, audio:false});
    if(ai.view === "setup" || !face.want){ stream.getTracks().forEach(t=>t.stop()); face.state = "idle"; faceBarSync(); return; }
    face.stream = stream;
    const v = faceVideo();
    v.srcObject = stream; v.muted = true; v.classList.add("mirror");
    try{ await v.play(); }catch(e){}
    let coach;
    try{ coach = await faceGetCoach(15); }
    catch(e){ faceStopStream(); face.state = "failed"; face.msg = e && e.kind === "mod" ? "表情偵測模組載入失敗，這次面試不記錄表情。" : "表情偵測模型載入失敗（可能是網路或這個環境不支援），這次面試不記錄表情。"; faceBarSync(); if(ai.view === "chat") aiRender(); return; }
    coach.filter = null; coach.attach(v); coach.onFrame = faceOnFrame;
    coach.analyzer.startCalibration();
    face.state = "calibrating"; faceBarSync();
    coach.start();
    clearTimeout(face.calibTimer);
    face.calibTimer = setTimeout(()=>{
      const r = coach.analyzer.finishCalibration(10);
      face.state = "live";
      faceOpenPending();                  // 第一題在鏡頭準備好之前就開始了：從現在起補記
      if(!r.ok) face.msg = "校準沒有成功（偵測到的臉太少），視線判斷會以鏡頭正前方為準，可能偏嚴。請讓臉保持在畫面中央、光線充足。";
      faceBarSync(); if(!r.ok && ai.view === "chat") aiRender();
    }, 3200);
  }catch(e){
    faceStopStream();
    const n = e && e.name;
    face.state = "blocked";
    face.msg = (n === "NotFoundError" || n === "OverconstrainedError") ? "找不到可用的鏡頭，這次面試不記錄表情。"
      : "這個頁面沒有取得鏡頭的使用權（可能是你拒絕了授權，或瀏覽器不允許使用鏡頭）。面試照常進行；結束後可以改上傳錄影，補上表情與視線回饋。";
    faceBarSync(); if(ai.view === "chat") aiRender();
  }
}
function faceStopStream(){
  if(face.stream){ try{ face.stream.getTracks().forEach(t=>t.stop()); }catch(e){} face.stream = null; }
  const v = faceVideo(); if(v){ try{ v.pause(); }catch(e){} v.srcObject = null; }
}
function faceStopLive(){
  clearTimeout(face.calibTimer); face.calibTimer = null;
  if(face.coach){ try{ face.coach.stop(); face.coach.onFrame = null; face.coach.analyzer.cancelCalibration(); }catch(e){} }
  faceStopStream();
  if(face.state === "live" || face.state === "calibrating" || face.state === "loading") face.state = "stopped";
}
// 最後一題答完（或提前結束）：收尾、關鏡頭、算出摘要
function faceFinish(){
  const an = face.coach && face.coach.analyzer;
  const had = face.state === "live" || face.state === "calibrating" || face.state === "stopped";
  if(an && an.cur) an.endSegment();
  faceStopLive();
  if(had && an){
    const s = an.summary();
    if(s.segments.length && s.overall.presentSec >= 5){ ai.faceSum = Object.assign({source:"live"}, s); }
    else if(s.overall.durationSec > 0){ face.msg = "鏡頭記錄到的有效時間太短（或畫面裡幾乎沒有臉），沒有產生表情與視線回饋。"; }
  }
  faceBarSync();
}

// ---------- 即時畫面（面試時右上的小預覽）----------
function faceOnFrame(f, an){
  const now = performance.now();
  if(now - face.lastUi < 220) return;
  face.lastUi = now;
  const wrap = $ai("aiFaceVidWrap"), st = $ai("aiFaceStat"); if(!wrap || !st) return;
  if(face.state !== "live"){ return; }
  let cls = "none", txt = "看不到你的臉";
  if(f.present){
    const b = an.baseline || {yaw:0,pitch:0,gazeX:0,gazeY:0}, o = an.o;
    const on = Math.abs(f.yaw-b.yaw) <= o.yawDeg && (f.pitch-b.pitch) <= o.pitchDownDeg && (f.pitch-b.pitch) >= -o.pitchUpDeg && Math.abs(f.gazeX-b.gazeX) <= o.gazeX && Math.abs(f.gazeY-b.gazeY) <= o.gazeY;
    cls = on ? "on" : "off"; txt = on ? "視線在螢幕上" : "視線移開了";
  }
  wrap.className = "fb-vid " + cls + (face.stream ? " mirror" : "");
  st.textContent = "鏡頭記錄中・" + txt;
}
function faceBarSync(){
  const bar = $ai("aiFaceBar"); if(!bar) return;
  const live = ai.view === "chat" && (face.state === "loading" || face.state === "calibrating" || face.state === "live");
  const job = !!(face.job && (face.job.state === "loading" || face.job.state === "running"));
  bar.hidden = !(live || job);
  if(bar.hidden) return;
  const st = $ai("aiFaceStat"), sub = $ai("aiFaceSub"), pb = $ai("aiFaceProgBar"), pf = $ai("aiFaceProgFill"), stop = $ai("aiFaceStop"), wrap = $ai("aiFaceVidWrap");
  pb.hidden = !job; stop.hidden = !job;
  if(job){
    wrap.className = "fb-vid";
    st.textContent = face.job.state === "loading" ? "正在載入偵測模型…" : "正在分析錄影…";
    sub.textContent = face.job.state === "loading" ? "第一次需要下載約 26 MB，請稍候。" : "影像只在你的瀏覽器裡處理，不會上傳。完成前請不要關閉。";
    pf.style.width = Math.round((face.job.pct || 0) * 100) + "%";
  } else {
    if(face.state === "loading"){ st.textContent = "正在開啟鏡頭…"; sub.textContent = "請在瀏覽器的視窗允許使用鏡頭。"; wrap.className = "fb-vid mirror none"; }
    else if(face.state === "calibrating"){ st.textContent = "校準中：請看著螢幕中央，放鬆表情"; sub.textContent = "約 3 秒。之後的「視線在螢幕上」都以這個姿勢為準。"; wrap.className = "fb-vid mirror none"; }
    else { sub.textContent = "影像只在你的瀏覽器裡處理，不上傳、不儲存。"; if(!st.textContent || !/鏡頭記錄中/.test(st.textContent)) st.textContent = "鏡頭記錄中"; }
  }
}

// ---------- 上傳錄影分析 ----------
function faceWindows(offset){
  const w = [];
  aiAnswered().forEach((q, i)=>{ if(q.ts0 != null && q.ts1 != null && q.ts1 > q.ts0) w.push({i:i+1, label:"第" + (i+1) + "題", a:q.ts0 + offset, b:q.ts1 + offset}); });
  return w.length ? w : null;
}
function facePct(arr, p){ if(!arr.length) return 0; const s = arr.slice().sort((a,b)=>a-b); return s[Math.min(s.length-1, Math.max(0, Math.floor(p*(s.length-1))))]; }
// 以「回答期間的畫面」估計他平常看螢幕的姿勢（中位數）與放鬆時的笑容／眉頭（較低的百分位）；整支影片只播一次，之後調整對齊秒數不需重播
function faceApplyFrames(offset){
  const m = face.mod, frames = face.frames || [];
  const win = faceWindows(offset);
  const inWin = t => !win || win.some(w=>t >= w.a && t < w.b);
  const pres = frames.filter(x=>x.f.present && inWin(x.t)).map(x=>x.f);
  if(pres.length < 30) return null;
  const med = k => facePct(pres.map(f=>f[k]), 0.5);
  const base = {yaw:med("yaw"), pitch:med("pitch"), roll:med("roll"), gazeX:med("gazeX"), gazeY:med("gazeY"),
    smile:facePct(pres.map(f=>f.smile), 0.1), brow:facePct(pres.map(f=>f.brow), 0.1)};
  const an = new m.FaceAnalyzer(); an.setBaseline(base);
  if(win){
    win.forEach(w=>{ an.beginSegment(w.i, w.label); frames.forEach(x=>{ if(x.t >= w.a && x.t < w.b) an.push(x.t, x.f); }); an.endSegment(); });
  } else frames.forEach(x=>an.push(x.t, x.f));
  const s = an.summary();
  return Object.assign({source:"upload", aligned:!!win, offset}, s);
}
async function faceAnalyzeFile(file){
  if(!file || (face.job && face.job.state === "running")) return;
  if(!(file.type || "").startsWith("video/")){ face.job = {state:"err", msg:"請選一支影片檔（例如 mp4 或 webm）。"}; aiFaceCardRefresh(); return; }
  face.job = {state:"loading", pct:0}; face.frames = null; faceStopLive(); faceBarSync(); aiFaceCardRefresh();
  const v = faceVideo(); let url = null;
  try{
    const coach = await faceGetCoach(30);
    url = URL.createObjectURL(file);
    v.classList.remove("mirror"); v.srcObject = null; v.src = url; v.muted = true;
    await new Promise((res, rej)=>{ v.onloadedmetadata = res; v.onerror = ()=>rej({kind:"video"}); });
    const dur = v.duration;
    if(!isFinite(dur) || dur < 5) throw {kind:"short"};
    v.playbackRate = 2;                                    // 兩倍速播放：分析時間約為影片長度的一半
    const frames = [];
    coach.filter = (t, f)=>{ frames.push({t, f}); return false; };
    coach.onFrame = ()=>{ const now = performance.now(); if(now - face.lastUi < 250) return; face.lastUi = now; face.job.pct = Math.min(1, v.currentTime / dur); const pf = $ai("aiFaceProgFill"); if(pf) pf.style.width = Math.round(face.job.pct * 100) + "%"; const el = $ai("aiFaceProg"); if(el) el.textContent = Math.round(face.job.pct * 100) + "%"; };
    coach.attach(v);
    face.job = {state:"running", pct:0}; faceBarSync(); aiFaceCardRefresh();
    const ended = new Promise(res=>{ v.onended = ()=>res("done"); face.cancel = res; });
    await v.play();
    coach.start();
    const how = await ended;
    coach.stop(); coach.filter = null; coach.onFrame = null; v.pause(); face.cancel = null;
    if(how === "cancel"){ face.job = null; faceBarSync(); aiFaceCardRefresh(); return; }
    face.frames = frames;
    const sum = faceApplyFrames(face.offset);
    face.job = null;
    if(!sum){ face.job = {state:"err", msg:"影片裡幾乎偵測不到臉，沒有辦法分析。請確認錄影裡看得到你的正臉、光線足夠。"}; face.frames = null; faceBarSync(); aiFaceCardRefresh(); return; }
    faceBarSync();
    faceShowResult(sum);
  }catch(e){
    face.cancel = null;
    try{ if(face.coach){ face.coach.stop(); face.coach.filter = null; face.coach.onFrame = null; } }catch(x){}
    const k = e && e.kind;
    face.job = {state:"err", msg: k === "video" ? "這支影片無法播放（格式可能不支援）。請改用 mp4（H.264）或 webm。"
      : k === "short" ? "影片太短（不到 5 秒）或讀不到長度。"
      : k === "mod" ? "表情偵測模組載入失敗。"
      : k === "model" ? "表情偵測模型載入失敗（可能是網路，或這個環境不支援）。"
      : "分析失敗，請再試一次。"};
    faceBarSync(); aiFaceCardRefresh();
  }finally{
    if(url) URL.revokeObjectURL(url);
    try{ v.removeAttribute("src"); v.load(); }catch(e){}
  }
}
function faceShowResult(sum){
  const body = $ai("aiBody"), top = body ? body.scrollTop : 0;
  ai.faceSum = sum; ai.faceNotes = null; ai.faceNotesState = "";
  if(ai.view === "report"){ aiRender(); const b = $ai("aiBody"); if(b) b.scrollTop = top; }
  faceAiNotes();
  if(ai.docId && ai.saveState !== "off") aiSave();
}
function faceReapply(sec){
  if(!face.frames) return;
  face.offset = Math.max(-300, Math.min(600, Number(sec) || 0));
  const sum = faceApplyFrames(face.offset);
  if(!sum){ face.job = {state:"err", msg:"這個對齊秒數下，回答期間幾乎偵測不到臉。請換一個數字。"}; aiFaceCardRefresh(); return; }
  faceShowResult(sum);
}

// ---------- AI 觀察（選用；失敗就只顯示規則式提示）----------
async function faceAiNotes(){
  const m = face.mod, s = ai.faceSum;
  if(!m || !s || !aiSample || typeof aiSample.task !== "function") return;
  const ctl = new AbortController(); face.notesCtl = ctl;
  ai.faceNotesState = "loading"; aiFaceNotesRefresh();
  try{
    const raw = await aiSample.task("facenotes", {dataText: m.toPromptText(s), questions: aiAnswered().map(p=>p.q)}, {json:true, signal:ctl.signal});
    if(ctl !== face.notesCtl || ai.faceSum !== s) return;
    const notes = (raw && Array.isArray(raw.notes) ? raw.notes : []).map(x=>String(x==null?"":x).trim()).filter(Boolean).slice(0, 4);
    ai.faceNotes = notes.length ? notes : null; ai.faceNotesState = notes.length ? "done" : "none";
  }catch(e){
    if(ctl !== face.notesCtl) return;
    ai.faceNotes = null; ai.faceNotesState = "none";
  }
  aiFaceNotesRefresh();
  if(ai.faceNotes && ai.docId && ai.saveState !== "off") aiSave();
}

// ---------- 畫面 ----------
const FP = x => x == null ? "—" : Math.round(x * 100) + "%";
function aiFaceTableHtml(s){
  const rows = [Object.assign({label:"整場"}, s.overall)].concat(s.segments || []);
  return `<div class="fc-scroll"><table class="fc-tbl"><thead><tr><th></th><th>時長</th><th>看螢幕</th><th>移開（往下）</th><th>笑容</th><th>皺眉</th><th>點頭</th></tr></thead><tbody>` +
    rows.map(r=>{ const a = r.away || {}; return `<tr><td>${aiEsc(r.label)}</td><td>${Math.round(r.durationSec||0)} 秒</td><td>${FP(r.onScreenRatio)}</td><td>${a.count ?? 0}（${a.down ?? 0}）</td><td>${FP(r.smileRatio)}</td><td>${FP(r.browFurrowRatio)}</td><td>${r.nods ?? 0}</td></tr>`; }).join("") +
    `</tbody></table></div>`;
}
function aiFaceNotesHtml(notes, state){
  if(state === "loading") return `<div class="hint" id="aiFaceNotes">AI 正在整理觀察…</div>`;
  if(notes && notes.length) return `<div id="aiFaceNotes"><div class="fc-sub">AI 的觀察</div><ul class="ai-list">${notes.map(x=>`<li>${aiEsc(x)}</li>`).join("")}</ul></div>`;
  return `<div id="aiFaceNotes"></div>`;
}
function aiFaceNotesRefresh(){ const el = $ai("aiFaceNotes"); if(el) el.outerHTML = aiFaceNotesHtml(ai.faceNotes, ai.faceNotesState); }
function aiFaceResultHtml(s, notes, state, canAlign){
  const hints = face.mod ? face.mod.coachingHints(s.overall) : [];
  const o = s.overall;
  return `<div class="block-title">表情與視線回饋<span class="info-tag" style="margin-left:6px">實驗功能</span></div>
    <p class="rp-disclaimer">這是由鏡頭畫面推算的粗略數字，只描述可觀察的行為（視線、笑容、皺眉、點頭），不是情緒判斷，也可能受光線、角度、眼鏡影響；請當作練習提示，不要拿來打分數。${s.source === "upload" ? "" : ""}${s.calibrated ? "" : "（這次沒有成功校準，視線判斷可能偏嚴。）"}</p>
    <div class="fc-grid">
      <div class="fc-stat"><b>${FP(o.onScreenRatio)}</b><span>視線在螢幕上</span></div>
      <div class="fc-stat"><b>${o.away ? o.away.count : 0}</b><span>次移開視線${o.away && o.away.count ? "（往下 " + o.away.down + "）" : ""}</span></div>
      <div class="fc-stat"><b>${FP(o.smileRatio)}</b><span>有笑容的時間</span></div>
      <div class="fc-stat"><b>${o.nods ?? 0}</b><span>次點頭</span></div>
    </div>
    ${aiFaceTableHtml(s)}
    ${hints.length ? `<div class="fc-sub">提示</div><ul class="ai-list">${hints.map(h=>`<li>${aiEsc(h)}</li>`).join("")}</ul>` : ""}
    ${aiFaceNotesHtml(notes, state)}
    ${canAlign ? `<div class="fc-align">${s.aligned ? `各題是依你按下「開始面試」後的時間對齊錄影的。如果分題看起來對不準，請填：錄影開始後約幾秒，你才按下「開始面試」？<span class="ai-actions" style="margin-top:6px"><input type="number" id="aiFaceOffset" value="${Math.round((face.offset||0)*10)/10}" step="1" style="max-width:6em" aria-label="對齊秒數"><button type="button" class="btn" data-act="facealign">重新對齊</button></span>` : `沒有各題的時間標記，所以只算整段錄影。`}</div>` : ""}`;
}
function aiFaceCardHtml(){
  const j = face.job;
  if(j && (j.state === "loading" || j.state === "running")){
    return `<div class="block-title">表情與視線回饋<span class="info-tag" style="margin-left:6px">實驗功能</span></div>
      <div class="ai-wait" role="status" id="aiFaceCard"><span class="spinner"></span><span>${j.state === "loading" ? "正在載入偵測模型…" : "正在分析錄影…"}<br><span class="hint">進度 <span id="aiFaceProg">${Math.round((j.pct||0)*100)}%</span>　影像不會離開你的瀏覽器</span></span></div>`;
  }
  return `<div class="block-title">表情與視線回饋<span class="info-tag" style="margin-left:6px">實驗功能</span></div>
    <div class="ai-note info" id="aiFaceCard">${face.msg ? aiEsc(face.msg) + "<br>" : ""}想看視線、笑容、皺眉等練習提示嗎？用手機或電腦另外錄下這次面試（<b>在你按下「開始面試」的前後開始錄</b>，畫面要拍到正臉），結束後把影片傳上來，我會在你的瀏覽器裡分析。影像不會上傳、也不會儲存，只留下數字摘要。
      ${j && j.state === "err" ? `<div class="ai-note err" role="alert" style="margin:8px 0 0">${aiEsc(j.msg)}</div>` : ""}
      <div class="ai-actions"><button type="button" class="btn" data-act="faceup">選擇錄影檔…</button><span class="hint grow" style="margin:0">建議 mp4 或 webm，10 分鐘的影片大約需要 5 分鐘分析。</span></div></div>`;
}
function aiFaceCardRefresh(){
  const el = $ai("aiFaceCard"); if(!el || ai.view !== "report") return;
  const wrap = document.createElement("div"); wrap.innerHTML = aiFaceBlock({face:null, upload:true});
  // 只換掉「上傳卡片」那一段（標題 + 卡片），其他報告內容不動
  const prev = el.previousElementSibling && el.previousElementSibling.classList.contains("block-title") ? el.previousElementSibling : null;
  if(prev) prev.remove();
  el.outerHTML = wrap.innerHTML;
}
// 報告裡的臉部區塊：有摘要就顯示結果；沒有摘要且可上傳就顯示上傳卡片
function aiFaceBlock(ex){
  if(!ex) return "";
  if(ex.face) return aiFaceResultHtml(ex.face, ex.notes, ex.notesState, !!ex.upload);
  if(ex.upload) return aiFaceCardHtml();
  return "";
}


// =====================================================================
// 備審資料：檔案上傳（txt / md / docx / pptx / pdf）
// 檔案只在你的瀏覽器裡讀成文字、放進上面的文字框，你可以先看過、修改再開始面試；
// 檔案本身不會被上傳或儲存。掃描成圖片的 PDF 沒有文字可讀，需要先轉成文字再貼上。
// =====================================================================
const AI_FILE_MAX_BYTES = 10 * 1024 * 1024, AI_PDF_MAX_PAGES = 40;
const AI_FILE_HINT = "支援 txt、md、docx、pptx、pdf，可一次選多個。檔案只在你的瀏覽器裡讀成文字，不會被上傳或儲存。";
let aiFileBusy = false;

function aiFileExt(name){ const m = /\.([A-Za-z0-9]+)$/.exec(name || ""); return m ? m[1].toLowerCase() : ""; }
function aiTidyText(t){
  return String(t || "").replace(/\u0000/g, "").replace(/\r\n?/g, "\n").replace(/[ \t 　]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ----- txt / md：優先 UTF-8，失敗再試 Big5（舊版繁體中文文字檔常見）-----
async function aiReadPlain(file){
  const buf = await file.arrayBuffer();
  let s;
  try{ s = new TextDecoder("utf-8", {fatal:true}).decode(buf); }
  catch(e){
    try{ s = new TextDecoder("big5").decode(buf); }catch(e2){ s = new TextDecoder("utf-8").decode(buf); }
  }
  return aiTidyText(s.replace(/^﻿/, ""));
}

// ----- docx：本質是 zip。用瀏覽器內建的解壓縮讀出 word/document.xml，再抽出文字 -----
function aiZipList(buf){
  const dv = new DataView(buf), n = buf.byteLength, dec = new TextDecoder("utf-8");
  let e = -1;
  for(let i = n - 22; i >= Math.max(0, n - 65557); i--){ if(dv.getUint32(i, true) === 0x06054b50){ e = i; break; } }
  if(e < 0) throw {kind:"zip"};
  const count = dv.getUint16(e + 10, true), map = {};
  let p = dv.getUint32(e + 16, true);
  for(let k = 0; k < count; k++){
    if(p + 46 > n || dv.getUint32(p, true) !== 0x02014b50) break;
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    map[dec.decode(new Uint8Array(buf, p + 46, nl))] = {method: dv.getUint16(p + 10, true), csize: dv.getUint32(p + 20, true), lho: dv.getUint32(p + 42, true)};
    p += 46 + nl + el + cl;
  }
  return map;
}
async function aiZipRead(buf, ent){
  if(!ent) return null;
  const dv = new DataView(buf), ln = dv.getUint16(ent.lho + 26, true), le = dv.getUint16(ent.lho + 28, true);
  const data = new Uint8Array(buf, ent.lho + 30 + ln + le, ent.csize);
  if(ent.method === 0) return data;
  if(ent.method === 8){
    if(typeof DecompressionStream !== "function") throw {kind:"nodecomp"};
    const out = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(out).arrayBuffer());
  }
  throw {kind:"zip"};
}
async function aiZipEntry(buf, wanted){ return aiZipRead(buf, aiZipList(buf)[wanted]); }
async function aiZipXml(buf, map, name){
  const d = await aiZipRead(buf, map[name]);
  if(!d) return null;
  const doc = new DOMParser().parseFromString(new TextDecoder("utf-8").decode(d), "application/xml");
  if(doc.getElementsByTagName("parsererror").length) throw {kind:"pptx"};
  return doc;
}
async function aiReadDocx(file){
  const buf = await file.arrayBuffer();
  const xml = await aiZipEntry(buf, "word/document.xml");
  if(!xml) throw {kind:"docx"};
  const doc = new DOMParser().parseFromString(new TextDecoder("utf-8").decode(xml), "application/xml");
  if(doc.getElementsByTagName("parsererror").length) throw {kind:"docx"};
  const paras = [];
  const ps = doc.getElementsByTagName("*");
  // 依文件順序走過所有節點：w:p 結束時換行，w:t 取字，w:tab / w:br 轉成空白／換行
  let cur = "";
  for(let i = 0; i < ps.length; i++){
    const el = ps[i], ln = el.localName;
    if(ln === "t") cur += el.textContent;
    else if(ln === "tab") cur += "\t";
    else if(ln === "br" || ln === "cr") cur += "\n";
    else if(ln === "p"){ if(cur) paras.push(cur); cur = ""; }
  }
  if(cur) paras.push(cur);
  return aiTidyText(paras.join("\n"));
}

// ----- pptx：同樣是 zip。依投影片順序讀出每張的文字與講者備忘稿 -----
function aiDirOf(path){ return path.replace(/[^\/]*$/, ""); }
function aiResolve(base, target){
  const parts = (target.startsWith("/") ? target.slice(1) : aiDirOf(base) + target).split("/"), out = [];
  for(const x of parts){ if(x === "..") out.pop(); else if(x && x !== ".") out.push(x); }
  return out.join("/");
}
function aiRelsOf(path){ return aiDirOf(path) + "_rels/" + path.slice(aiDirOf(path).length) + ".rels"; }
function aiSlideText(doc){
  const els = doc.getElementsByTagName("*"), paras = []; let cur = "";
  for(let i = 0; i < els.length; i++){
    const el = els[i], ln = el.localName;
    if(ln === "t"){ if(!(el.parentNode && el.parentNode.localName === "fld")) cur += el.textContent; }   // 略過頁碼、日期等自動欄位
    else if(ln === "br") cur += "\n";
    else if(ln === "p"){ if(cur.trim()) paras.push(cur.trim()); cur = ""; }
  }
  if(cur.trim()) paras.push(cur.trim());
  return paras.join("\n");
}
async function aiReadPptx(file){
  const buf = await file.arrayBuffer(), map = aiZipList(buf);
  let slides = [];
  try{   // 正確順序：presentation.xml 的 sldIdLst → rels 對應的檔案
    const pres = await aiZipXml(buf, map, "ppt/presentation.xml"), rels = await aiZipXml(buf, map, "ppt/_rels/presentation.xml.rels");
    if(pres && rels){
      const tgt = {}; for(const r of Array.from(rels.getElementsByTagName("Relationship"))) tgt[r.getAttribute("Id")] = r.getAttribute("Target");
      for(const sid of Array.from(pres.getElementsByTagName("*")).filter(e => e.localName === "sldId")){
        const rid = sid.getAttribute("r:id") || Array.from(sid.attributes).find(a => a.localName === "id" && a.name !== "id")?.value;
        if(rid && tgt[rid]) slides.push(aiResolve("ppt/presentation.xml", tgt[rid]));
      }
    }
  }catch(e){ if(e && e.kind === "nodecomp") throw e; slides = []; }
  slides = slides.filter(n => map[n]);
  if(!slides.length) slides = Object.keys(map).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/(\d+)\.xml$/)[1]) - parseInt(b.match(/(\d+)\.xml$/)[1]));
  if(!slides.length) throw {kind:"pptx"};
  const total = slides.length, use = slides.slice(0, AI_PDF_MAX_PAGES), out = [];
  for(let i = 0; i < use.length; i++){
    const doc = await aiZipXml(buf, map, use[i]);
    let txt = doc ? aiSlideText(doc) : "", notes = "";
    try{
      const rels = await aiZipXml(buf, map, aiRelsOf(use[i]));
      const nr = rels && Array.from(rels.getElementsByTagName("Relationship")).find(r => /notesSlide$/.test(r.getAttribute("Type") || ""));
      if(nr){ const nd = await aiZipXml(buf, map, aiResolve(use[i], nr.getAttribute("Target"))); if(nd) notes = aiSlideText(nd); }
    }catch(e){ if(e && e.kind === "nodecomp") throw e; }
    if(!txt && !notes) continue;
    out.push("【第 " + (i + 1) + " 頁】" + (txt ? "\n" + txt : "") + (notes ? "\n（講者備忘稿）" + notes : ""));
  }
  return {text: aiTidyText(out.join("\n\n")), pages: use.length, more: total - use.length};
}

// ----- pdf：用 pdf.js（隨頁面一起發布的檔案，第一次選 PDF 時才載入；4 版起只有 ES 模組，用 import() 載入）-----
async function aiPdfLib(){
  if(window.pdfjsLib) return window.pdfjsLib;
  let lib;
  try{ lib = await import("/placementtw-brand-demo/assets/pdf/pdf.min.mjs"); }catch(e){ throw {kind:"pdflib"}; }
  if(!lib || !lib.getDocument) throw {kind:"pdflib"};
  lib.GlobalWorkerOptions.workerSrc = "/placementtw-brand-demo/assets/pdf/pdf.worker.min.mjs";
  window.pdfjsLib = lib;
  return lib;
}
async function aiReadPdf(file){
  const lib = await aiPdfLib();
  const buf = await file.arrayBuffer();
  let doc;
  try{ doc = await lib.getDocument({data: new Uint8Array(buf), isEvalSupported:false}).promise; }
  catch(e){ throw {kind: e && e.name === "PasswordException" ? "pdfpw" : "pdf"}; }
  const pages = Math.min(doc.numPages, AI_PDF_MAX_PAGES), out = [];
  for(let i = 1; i <= pages; i++){
    const page = await doc.getPage(i), tc = await page.getTextContent();
    let line = "", lastY = null, txt = "";
    for(const it of tc.items){
      if(typeof it.str !== "string") continue;
      const y = it.transform ? it.transform[5] : null;
      if(lastY != null && y != null && Math.abs(y - lastY) > 2 && line){ txt += line + "\n"; line = ""; }
      line += it.str; if(y != null) lastY = y;
      if(it.hasEOL){ txt += line + "\n"; line = ""; lastY = null; }
    }
    if(line) txt += line;
    out.push(txt);
  }
  const more = doc.numPages > pages ? doc.numPages - pages : 0;
  try{ doc.destroy(); }catch(e){}
  return {text: aiTidyText(out.join("\n\n")), pages, more};
}

// ----- 單一檔案 → {text, note?} 或丟出錯誤 -----
async function aiExtractFile(file){
  const ext = aiFileExt(file.name);
  if(file.size > AI_FILE_MAX_BYTES) throw {kind:"big"};
  if(ext === "txt" || ext === "md" || ext === "markdown" || (!ext && /^text\//.test(file.type))) return {text: await aiReadPlain(file)};
  if(ext === "docx") return {text: await aiReadDocx(file)};
  if(ext === "pdf"){
    const r = await aiReadPdf(file);
    return {text: r.text, note: r.more ? "只讀了前 " + r.pages + " 頁，後面 " + r.more + " 頁沒有納入" : ""};
  }
  if(ext === "pptx"){
    const r = await aiReadPptx(file);
    return {text: r.text, note: r.more ? "只讀了前 " + r.pages + " 張投影片，後面 " + r.more + " 張沒有納入" : ""};
  }
  if(ext === "doc") throw {kind:"doc"};
  if(ext === "ppt") throw {kind:"ppt"};
  throw {kind:"type"};
}
function aiFileErrMsg(name, e){
  const k = e && e.kind;
  const m = k === "big" ? "檔案超過 10 MB，請改傳較小的檔案，或把重點貼成文字。"
    : k === "doc" ? "舊版 .doc 格式讀不了，請在 Word 另存成 .docx 或 PDF 再上傳。"
    : k === "ppt" ? "舊版 .ppt 格式讀不了，請在 PowerPoint 另存成 .pptx 或匯出成 PDF 再上傳。"
    : k === "pptx" ? "這個 pptx 檔案無法讀取，可能已損毀。"
    : k === "type" ? "目前只支援 txt、md、docx、pptx、pdf。圖片或掃描檔請先轉成文字再貼上。"
    : k === "pdfpw" ? "這份 PDF 有密碼保護，讀不了。請先解除保護再上傳。"
    : k === "pdflib" ? "PDF 讀取模組載入失敗（可能是網路，或這個環境不支援），請改傳 docx／txt，或直接貼上文字。"
    : k === "pdf" ? "這份 PDF 無法讀取，可能已損毀。"
    : k === "nodecomp" ? "你的瀏覽器太舊，讀不了 docx。請改傳 PDF／txt，或更新瀏覽器。"
    : k === "docx" || k === "zip" ? "這個 docx 檔案無法讀取，可能已損毀。"
    : "讀取失敗，請再試一次。";
  return "「" + name + "」：" + m;
}

// ----- 把一批檔案讀進文字框 -----
async function aiUploadFiles(fileList){
  const files = Array.from(fileList || []).filter(Boolean);
  if(!files.length || aiFileBusy || ai.view !== "setup") return;
  aiFileBusy = true; ai.fileMsgs = []; aiFileNoteUpdate("讀取中…");
  const parts = [], notes = [];
  for(const f of files){
    try{
      const r = await aiExtractFile(f);
      if(!r.text || r.text.length < 20){
        notes.push({err:true, t: aiFileExt(f.name) === "pptx" ? "「" + f.name + "」：讀不到文字。這份簡報的內容可能都是圖片，請改貼上文字，或匯出成可選取文字的 PDF。" : ext_isPdf(f) ? "「" + f.name + "」：讀不到文字。這份 PDF 可能是掃描的圖片，請先用 OCR 工具轉成文字，或直接貼上文字。" : "「" + f.name + "」：裡面幾乎沒有文字。"});
        continue;
      }
      parts.push({name: f.name, text: r.text});
      notes.push({t: "已讀入「" + f.name + "」（" + r.text.length + " 字）" + (r.note ? "，" + r.note : "")});
    }catch(e){ notes.push({err:true, t: aiFileErrMsg(f.name, e)}); }
  }
  if(parts.length){
    const had = ai.portfolio.trim();
    const label = parts.length > 1 || had;               // 多份或接在原有內容後面時，用【檔名】標出每一份的來源
    const add = parts.map(p => (label ? "【" + p.name + "】\n" : "") + p.text).join("\n\n");
    let next = (had ? had + "\n\n" : "") + add;
    if(next.length > AI_MAX_PORTFOLIO){
      next = next.slice(0, AI_MAX_PORTFOLIO);
      notes.push({t: "內容超過 " + AI_MAX_PORTFOLIO + " 字上限，只留前 " + AI_MAX_PORTFOLIO + " 字。你可以在文字框裡刪掉不重要的部分，再開始面試。"});
    }
    ai.portfolio = next;
    const ta = $ai("aiPortfolio");
    if(ta){ ta.value = next; ta.dispatchEvent(new Event("input", {bubbles:true})); }
  }
  ai.fileMsgs = notes; aiFileBusy = false;
  aiFileNoteUpdate();
}
function ext_isPdf(f){ return aiFileExt(f.name) === "pdf"; }
function aiFileNoteHtml(busyText){
  if(busyText) return `<span class="hint">${aiEsc(busyText)}</span>`;
  const m = ai.fileMsgs || [];
  if(!m.length) return `<span class="hint">${AI_FILE_HINT}</span>`;
  return m.map(x => `<span class="${x.err ? "ai-file-err" : "ai-file-ok"}">${aiEsc(x.t)}</span>`).join("");
}
function aiFileNoteUpdate(busyText){ const el = $ai("aiFileNote"); if(el) el.innerHTML = aiFileNoteHtml(busyText); }

aiInit();
})();
