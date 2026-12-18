// AI 面試 ↔ 後端 的連接層（網站版）
//  - sample.task()：向 /api/ai 要求出題／總評／表情觀察，讀 SSE 串流
//  - db：未啟用登入時把「過去紀錄」存在這個瀏覽器的 localStorage；啟用登入後改存伺服器（/api/records，依登入帳號分開）
//  - 工作階段：第一次呼叫時向 /api/session 取得短期 token（若站長啟用人機驗證，會先通過 Turnstile）
(function(){
  "use strict";
  var CFG = window.SITE_CONFIG || {};
  var session = null, sessionP = null;

  function err(code, message, text){ var e = {code: code, message: message || code}; if(text != null) e.text = text; return e; }

  // ---------- Turnstile（選用） ----------
  var tsReady = null;
  function loadTurnstile(){
    if(tsReady) return tsReady;
    tsReady = new Promise(function(res, rej){
      if(window.turnstile) return res(window.turnstile);
      var s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true; s.onload = function(){ window.turnstile ? res(window.turnstile) : rej(err("bot_check")); };
      s.onerror = function(){ rej(err("bot_check", "人機驗證元件載入失敗")); };
      document.head.appendChild(s);
    });
    return tsReady;
  }
  function turnstileToken(){
    if(!CFG.turnstileSiteKey) return Promise.resolve("");
    return loadTurnstile().then(function(ts){
      return new Promise(function(res, rej){
        var box = document.getElementById("tsBox");
        if(!box){ box = document.createElement("div"); box.id = "tsBox"; box.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:90"; document.body.appendChild(box); }
        box.innerHTML = "";
        var done = false, timer = setTimeout(function(){ if(!done){ done = true; rej(err("bot_check", "人機驗證逾時")); } }, 45000);
        ts.render(box, {sitekey: CFG.turnstileSiteKey, appearance: "interaction-only",
          callback: function(t){ if(!done){ done = true; clearTimeout(timer); box.innerHTML = ""; res(t); } },
          "error-callback": function(){ if(!done){ done = true; clearTimeout(timer); rej(err("bot_check", "人機驗證失敗")); } }});
      });
    });
  }

  // ---------- 工作階段 ----------
  function newSession(){
    return turnstileToken().then(function(t){
      return fetch("/api/session", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({turnstile: t})});
    }).then(function(r){
      return r.json().catch(function(){ return {}; }).then(function(j){
        if(!r.ok) throw err(j.error && j.error.code || "upstream_error", j.error && j.error.message);
        session = j; return j;
      });
    });
  }
  function ensureSession(force){
    if(!force && session && session.exp - 60 > Date.now() / 1000) return Promise.resolve(session);
    if(!sessionP) sessionP = newSession().then(function(s){ sessionP = null; return s; }, function(e){ sessionP = null; throw e; });
    return sessionP;
  }

  // ---------- 呼叫 /api/ai ----------
  function parseJsonText(t){
    var s = String(t || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    var a = s.indexOf("{"), b = s.lastIndexOf("}");
    if(a < 0 || b <= a) throw err("invalid_json", "no json", t);
    try{ return JSON.parse(s.slice(a, b + 1)); }catch(e){ throw err("invalid_json", "parse", t); }
  }
  async function call(task, payload, opts, retried){
    opts = opts || {};
    var s = await ensureSession(retried);
    var resp;
    try{
      resp = await fetch("/api/ai", {method: "POST", signal: opts.signal,
        headers: {"content-type": "application/json", "authorization": "Bearer " + s.token},
        body: JSON.stringify(Object.assign({task: task}, payload))});
    }catch(e){
      if(e && e.name === "AbortError") throw err("cancelled");
      throw err("upstream_error", "network");
    }
    if(!resp.ok){
      var j = await resp.json().catch(function(){ return {}; });
      var code = j.error && j.error.code || "upstream_error";
      if(code === "session_expired" && !retried){ session = null; return call(task, payload, opts, true); }
      throw err(code, j.error && j.error.message);
    }
    var text = "", truncated = false, refused = false, reader = resp.body.getReader(), dec = new TextDecoder(), buf = "";
    try{
      for(;;){
        var r = await reader.read();
        if(r.done) break;
        buf += dec.decode(r.value, {stream: true});
        var i;
        while((i = buf.indexOf("\n\n")) >= 0){
          var raw = buf.slice(0, i); buf = buf.slice(i + 2);
          if(raw.indexOf("data:") !== 0) continue;
          var ev; try{ ev = JSON.parse(raw.slice(5)); }catch(e){ continue; }
          if(ev.t === "delta"){ text += ev.d; if(opts.onText) opts.onText({text: text, delta: ev.d}); }
          else if(ev.t === "done"){ truncated = !!ev.truncated; refused = !!ev.refused; }
          else if(ev.t === "error") throw err(ev.code || "upstream_error", ev.message, text);
        }
      }
    }catch(e){
      if(e && e.code) throw e;
      if(e && e.name === "AbortError") throw err("cancelled", "", text);
      throw err("upstream_error", "stream", text);
    }
    if(refused) throw err("refused", "refused", text);
    if(!text.trim()) throw err("empty_completion", "empty");
    if(opts.json) return parseJsonText(text);
    return {text: text, truncated: truncated};
  }
  var sample = function(){ throw err("capability_removed", "use sample.task"); };
  sample.task = call;
  sample.json = function(){ throw err("capability_removed", "use sample.task"); };


  // ---------- 擬真語音（/api/tts；後端沒設定金鑰時 available 為 false，介面會退回瀏覽器語音） ----------
  var ttsInfoP = null;
  function ttsAvailable(){
    if(!ttsInfoP) ttsInfoP = fetch("/api/health", {cache: "no-store"}).then(function(r){ return r.json(); }).then(function(j){ return !!(j && j.tts); }).catch(function(){ return false; });
    return ttsInfoP;
  }
  async function tts(text, voice, rate, signal, retried){
    var s = await ensureSession(retried);
    var resp;
    try{
      resp = await fetch("/api/tts", {method: "POST", signal: signal,
        headers: {"content-type": "application/json", "authorization": "Bearer " + s.token},
        body: JSON.stringify({text: text, voice: voice, rate: rate})});
    }catch(e){
      if(e && e.name === "AbortError") throw err("cancelled");
      throw err("tts_error", "network");
    }
    if(!resp.ok){
      var j = await resp.json().catch(function(){ return {}; });
      var code = j.error && j.error.code || "tts_error";
      if(code === "session_expired" && !retried){ session = null; return tts(text, voice, rate, signal, true); }
      throw err(code, j.error && j.error.message);
    }
    return resp.blob();
  }

  // ---------- 過去紀錄：存在這個瀏覽器 ----------
  var PFX = "gp_db_v1:";
  function readCol(path){ try{ return JSON.parse(localStorage.getItem(PFX + path) || "{}") || {}; }catch(e){ return {}; } }
  function writeCol(path, o){ localStorage.setItem(PFX + path, JSON.stringify(o)); }
  var db = {
    collection: function(path){
      return {
        doc: function(id){
          return {
            set: function(d){ return new Promise(function(res){ var c = readCol(path); c[id] = JSON.parse(JSON.stringify(d)); writeCol(path, c); res(); }); },
            get: function(){ return new Promise(function(res){ var c = readCol(path); res({id: id, exists: !!c[id], data: function(){ return c[id]; }}); }); },
            "delete": function(){ return new Promise(function(res){ var c = readCol(path); delete c[id]; writeCol(path, c); res(); }); }
          };
        },
        get: function(){ return new Promise(function(res){ var c = readCol(path), docs = Object.keys(c).map(function(k){ return {id: k, data: function(){ return c[k]; }}; }); res({docs: docs, size: docs.length, empty: !docs.length}); }); }
      };
    }
  };
  function uid(){
    try{
      var u = localStorage.getItem("gp_uid");
      if(!u){ u = "local_" + Math.random().toString(36).slice(2, 10); localStorage.setItem("gp_uid", u); }
      return u;
    }catch(e){ return null; }
  }
  function storageOk(){ try{ var k = "gp_probe"; localStorage.setItem(k, "1"); localStorage.removeItem(k); return true; }catch(e){ return false; } }

  // ---------- 過去紀錄（網站已啟用登入時）：存在伺服器，同一個 Google 帳號在任何裝置都看得到 ----------
  function cloudPost(body){
    return fetch("/api/records", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify(body)}).then(function(r){
      return r.json().catch(function(){ return {}; }).then(function(j){
        if(!r.ok) throw err(j.error && j.error.code || "records_error", j.error && j.error.message);
        return j;
      });
    });
  }
  function stripId(d){ var o = {}; Object.keys(d).forEach(function(k){ if(k !== "id") o[k] = d[k]; }); return o; }
  var cloudDb = {
    collection: function(){
      return {
        doc: function(id){
          return {
            set: function(d){ return cloudPost({op: "put", id: id, doc: d}).then(function(){}); },
            get: function(){ return cloudPost({op: "list"}).then(function(j){ var x = (j.docs || []).filter(function(d){ return d.id === id; })[0]; return {id: id, exists: !!x, data: function(){ return x && stripId(x); }}; }); },
            "delete": function(){ return cloudPost({op: "delete", id: id}).then(function(){}); }
          };
        },
        get: function(){ return cloudPost({op: "list"}).then(function(j){ var docs = (j.docs || []).map(function(d){ return {id: d.id, data: function(){ return stripId(d); }}; }); return {docs: docs, size: docs.length, empty: !docs.length}; }); }
      };
    }
  };

  // ---------- 網站設定：是否啟用登入、Google Client ID（來自 Worker 變數，不寫死在頁面） ----------
  var cfgP = null;
  function config(){
    if(!cfgP) cfgP = fetch("/api/config", {cache: "no-store"}).then(function(r){
      if(!r.ok) throw err("server_config");
      return r.json();
    }).then(function(j){ return {auth: !!(j && j.auth && j.clientId), clientId: j && j.clientId || ""}; });
    return cfgP;
  }

  window.AiSite = {
    tts: tts, ttsAvailable: ttsAvailable, config: config,
    init: function(){
      return config().then(function(c){
        if(c.auth) return {sample: sample, db: cloudDb, uid: "acct"};     // 登入後才會呼叫；紀錄由伺服器依登入帳號分開存放
        var ok = storageOk();
        return {sample: sample, db: ok ? db : null, uid: ok ? uid() : null};
      });
    },
    _parseJsonText: parseJsonText
  };
})();
