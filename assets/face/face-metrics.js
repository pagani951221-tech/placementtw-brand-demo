// face-metrics.js — 臉部表現偵測模組（獨立、無框架）
//
// 兩層設計：
//   1) FaceAnalyzer：純 JS，只吃「每一幀的數字特徵」，不碰鏡頭、不碰 DOM，可在 node 直接單元測試。
//   2) FaceCoach：把 MediaPipe Face Landmarker 接到 <video>，每幀抽出特徵丟給 FaceAnalyzer。
//
// 隱私：影像只在瀏覽器裡處理；程式只保留「數字摘要」，不儲存、不上傳任何畫面。
// 它量的是「可觀察的行為」（視線是否在螢幕上、笑容、皺眉、點頭、低頭次數…），
// 不是「情緒判斷」。數值是粗略估計，請把它當作練習時的提示，而不是評分。

// ───────────────────────── 可調參數 ─────────────────────────
export const DEFAULTS = {
  // 「視線在螢幕上」的容許範圍（相對於校準時看螢幕中央的姿勢）
  yawDeg: 18,            // 左右轉頭
  pitchDownDeg: 14,      // 低頭
  pitchUpDeg: 14,        // 抬頭
  gazeX: 0.40,           // 眼珠左右偏移（0–1 的 blendshape 分數）
  gazeY: 0.40,           // 眼珠上下偏移
  minAwaySec: 1.2,       // 連續離開螢幕 ≥ 這麼久才算一次「移開視線」
  minAbsentSec: 1.0,     // 連續偵測不到臉 ≥ 這麼久才算一次「離開畫面」
  smileOn: 0.25, smileOff: 0.12,        // 笑容（相對校準值）
  browOn: 0.30,  browOff: 0.15,         // 皺眉（browDown，相對校準值）
  blinkOn: 0.55, blinkOff: 0.30,        // 眨眼（eyeBlink 平均）
  talkRange: 0.12,       // 1 秒內 jawOpen 起伏超過這個值＝正在說話
  nodAmpDeg: 4,          // 點頭的最小擺幅
  nodMaxGapSec: 1.5,     // 一次「下再上」必須在這段時間內
  maxDt: 0.5,            // 兩幀間隔超過這個值（例如分頁切走）不計入時間
  smooth: 0.5,           // 姿態的指數平滑係數（0＝不平滑）
};

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const median = arr => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r2 = x => Math.round(x * 100) / 100;
const r3 = x => Math.round(x * 1000) / 1000;

const ZERO_BASE = { yaw: 0, pitch: 0, roll: 0, gazeX: 0, gazeY: 0, smile: 0, brow: 0 };

// ───────────────────────── 追蹤器：一個時間範圍的統計 ─────────────────────────
class Tracker {
  constructor(opts, baseline) {
    this.o = opts; this.b = baseline || ZERO_BASE;
    this.lastT = null;
    this.total = 0; this.present = 0; this.onScreen = 0; this.awayTime = 0;
    this.smileTime = 0; this.smileSum = 0; this.smileEpisodes = 0; this._smiling = false;
    this.browTime = 0; this._brow = false;
    this.talkTime = 0; this._jaw = [];                 // [{t, v}] 最近 1 秒
    this.blinks = 0; this._blink = false;
    this.absentTime = 0; this._absentRun = 0; this.absentEvents = 0;
    this._awayRun = 0; this._awayScore = { down: 0, up: 0, side: 0 };
    this.awayList = [];                                // [{dur, dir}]
    this.speedSq = 0; this.speedT = 0; this._prevPose = null;
    this.nods = 0; this._nodState = null;              // {dir, ext, t}
    this._lastDownSwingT = null;
  }

  push(t, f) {
    const o = this.o, b = this.b;
    let dt = 0;
    if (this.lastT != null && t > this.lastT) dt = Math.min(t - this.lastT, o.maxDt);
    this.lastT = t;
    this.total += dt;

    if (!f || !f.present) {
      this.absentTime += dt; this._absentRun += dt;
      this._closeAway(); this._prevPose = null; this._jaw.length = 0;
      this._smiling = false; this._brow = false; this._blink = false;
      return;
    }
    if (this._absentRun >= o.minAbsentSec) this.absentEvents++;
    this._absentRun = 0;
    this.present += dt;

    const dyaw = f.yaw - b.yaw, dpitch = f.pitch - b.pitch;
    const dgx = f.gazeX - b.gazeX, dgy = f.gazeY - b.gazeY;
    const on = Math.abs(dyaw) <= o.yawDeg && dpitch <= o.pitchDownDeg && dpitch >= -o.pitchUpDeg &&
               Math.abs(dgx) <= o.gazeX && Math.abs(dgy) <= o.gazeY;

    if (on) { this.onScreen += dt; this._closeAway(); }
    else {
      this.awayTime += dt; this._awayRun += dt;
      const s = this._awayScore;
      s.down += dt * Math.max(0, dpitch / o.pitchDownDeg, dgy / o.gazeY);
      s.up += dt * Math.max(0, -dpitch / o.pitchUpDeg, -dgy / o.gazeY);
      s.side += dt * Math.max(Math.abs(dyaw) / o.yawDeg, Math.abs(dgx) / o.gazeX);
    }

    // 笑容
    const sm = f.smile - b.smile;
    if (!this._smiling && sm >= o.smileOn) { this._smiling = true; this.smileEpisodes++; }
    else if (this._smiling && sm <= o.smileOff) this._smiling = false;
    if (this._smiling) this.smileTime += dt;
    this.smileSum += Math.max(0, sm) * dt;

    // 皺眉
    const br = f.brow - b.brow;
    if (!this._brow && br >= o.browOn) this._brow = true;
    else if (this._brow && br <= o.browOff) this._brow = false;
    if (this._brow) this.browTime += dt;

    // 眨眼（低頭看下方時眼皮本來就會半闔，不計）
    if (Math.abs(dgy) < 0.5) {
      if (!this._blink && f.blink >= o.blinkOn) { this._blink = true; this.blinks++; }
      else if (this._blink && f.blink <= o.blinkOff) this._blink = false;
    }

    // 說話（jawOpen 在 1 秒內有起伏）
    this._jaw.push({ t, v: f.jaw });
    while (this._jaw.length && t - this._jaw[0].t > 1) this._jaw.shift();
    if (this._jaw.length >= 4) {
      let lo = 1, hi = 0;
      for (const j of this._jaw) { if (j.v < lo) lo = j.v; if (j.v > hi) hi = j.v; }
      if (hi - lo >= o.talkRange) this.talkTime += dt;
    }

    // 頭部動作量
    if (this._prevPose && dt > 0.02) {
      const p = this._prevPose;
      const v = Math.hypot(f.yaw - p.yaw, f.pitch - p.pitch, f.roll - p.roll) / dt;
      this.speedSq += v * v * dt; this.speedT += dt;
    }
    this._prevPose = { yaw: f.yaw, pitch: f.pitch, roll: f.roll };

    // 點頭：用 pitch 的「峰谷」偵測（先下再上，各 ≥ nodAmpDeg）
    this._nod(t, f.pitch);
  }

  _nod(t, pitch) {
    const amp = this.o.nodAmpDeg, st = this._nodState;
    if (!st) { this._nodState = { dir: 0, ext: pitch, t }; return; }
    if (st.dir >= 0 && pitch > st.ext) { st.ext = pitch; st.t = t; st.dir = st.dir || 1; }       // 往下（pitch 變大）
    else if (st.dir <= 0 && pitch < st.ext) { st.ext = pitch; st.t = t; st.dir = st.dir || -1; } // 往上
    if (st.dir === 1 && st.ext - pitch >= amp) {            // 下到底，開始回升
      this._lastDownSwingT = st.t; this._nodState = { dir: -1, ext: pitch, t };
    } else if (st.dir === -1 && pitch - st.ext >= amp) {    // 上到頂，開始下降
      if (this._lastDownSwingT != null && st.t - this._lastDownSwingT <= this.o.nodMaxGapSec) { this.nods++; this._lastDownSwingT = null; }
      this._nodState = { dir: 1, ext: pitch, t };
    }
  }

  _closeAway() {
    if (this._awayRun > 0) {
      if (this._awayRun >= this.o.minAwaySec) {
        const s = this._awayScore;
        const dir = s.down >= s.up && s.down >= s.side ? 'down' : (s.up >= s.side ? 'up' : 'side');
        this.awayList.push({ dur: this._awayRun, dir });
      }
      this._awayRun = 0; this._awayScore = { down: 0, up: 0, side: 0 };
    }
  }

  finish() { this._closeAway(); if (this._absentRun >= this.o.minAbsentSec) { this.absentEvents++; this._absentRun = 0; } }

  result() {
    const pres = this.present || 0;
    const per = x => pres > 0 ? x / pres : null;
    const dirs = { down: 0, up: 0, side: 0 };
    let longest = 0;
    for (const a of this.awayList) { dirs[a.dir]++; if (a.dur > longest) longest = a.dur; }
    return {
      durationSec: r2(this.total),
      presentSec: r2(pres),
      presentRatio: this.total > 0 ? r2(pres / this.total) : null,
      onScreenRatio: per(this.onScreen) == null ? null : r2(per(this.onScreen)),
      smileRatio: per(this.smileTime) == null ? null : r2(per(this.smileTime)),
      smileEpisodes: this.smileEpisodes,
      browFurrowRatio: per(this.browTime) == null ? null : r2(per(this.browTime)),
      talkingRatio: per(this.talkTime) == null ? null : r2(per(this.talkTime)),
      blinksPerMin: pres >= 10 ? Math.round(this.blinks / pres * 60) : null,
      nods: this.nods,
      headSpeedDegPerSec: this.speedT > 0 ? Math.round(Math.sqrt(this.speedSq / this.speedT)) : null,
      away: { count: this.awayList.length, totalSec: r2(this.awayTime), longestSec: r2(longest), down: dirs.down, up: dirs.up, side: dirs.side },
      absentEvents: this.absentEvents,
    };
  }
}

// ───────────────────────── 分析器 ─────────────────────────
export class FaceAnalyzer {
  constructor(opts = {}) {
    this.o = Object.assign({}, DEFAULTS, opts);
    this.baseline = null;
    this.reset();
  }

  reset() {
    this.overall = new Tracker(this.o, this.baseline);
    this.cur = null; this.curMeta = null; this.segments = [];
    this._prev = null; this._calib = null;
  }

  // 平滑姿態（減少抖動）；其餘分數直接用原始值
  _smooth(f) {
    if (!f.present) { this._prev = null; return f; }
    const a = this.o.smooth, p = this._prev, g = Object.assign({}, f);
    if (p && a > 0) for (const k of ['yaw', 'pitch', 'roll', 'gazeX', 'gazeY']) g[k] = a * p[k] + (1 - a) * f[k];
    this._prev = g;
    return g;
  }

  // ── 校準：請使用者放鬆看著螢幕中央幾秒，記下他「正常看螢幕」的姿勢與表情 ──
  startCalibration() { this._calib = { frames: [] }; }
  get calibrating() { return !!this._calib; }
  get calibrationFrames() { return this._calib ? this._calib.frames.length : 0; }
  cancelCalibration() { this._calib = null; }
  finishCalibration(minFrames = 15) {
    if (!this._calib) return { ok: false, reason: 'not_started' };
    const fr = this._calib.frames; this._calib = null;
    if (fr.length < minFrames) return { ok: false, reason: 'too_few_frames', frames: fr.length };
    const m = k => median(fr.map(f => f[k]));
    this.baseline = { yaw: m('yaw'), pitch: m('pitch'), roll: m('roll'), gazeX: m('gazeX'), gazeY: m('gazeY'), smile: m('smile'), brow: m('brow') };
    // 校準之後的統計重新開始，避免把校準期算進去
    this.overall = new Tracker(this.o, this.baseline);
    if (this.cur) this.cur = new Tracker(this.o, this.baseline);
    return { ok: true, frames: fr.length, baseline: this.baseline };
  }
  setBaseline(b) { this.baseline = Object.assign({}, ZERO_BASE, b); this.overall = new Tracker(this.o, this.baseline); if (this.cur) this.cur = new Tracker(this.o, this.baseline); }

  // ── 題目分段（例如每一題一段）──
  beginSegment(id, label) {
    this.endSegment();
    this.cur = new Tracker(this.o, this.baseline);
    this.curMeta = { id, label: label || String(id) };
  }
  endSegment() {
    if (!this.cur) return null;
    this.cur.finish();
    const seg = Object.assign({ id: this.curMeta.id, label: this.curMeta.label }, this.cur.result());
    this.segments.push(seg);
    this.cur = null; this.curMeta = null;
    return seg;
  }

  // ── 餵一幀 ──
  // f = { present, yaw, pitch, roll, gazeX, gazeY, smile, brow, blink, jaw }（角度為度；其餘為 0–1）
  push(t, f) {
    f = this._smooth(f);
    if (this._calib) { if (f.present) this._calib.frames.push(f); return; }
    this.overall.push(t, f);
    if (this.cur) this.cur.push(t, f);
  }

  summary() {
    this.overall.finish();
    const segs = this.segments.slice();      // 只含已結束的段落；進行中的段落請先 endSegment()
    return { calibrated: !!this.baseline, overall: this.overall.result(), segments: segs };
  }
}

// ───────────────────────── 文字輸出 ─────────────────────────
const pct = x => x == null ? '—' : Math.round(x * 100) + '%';

// 規則式的白話提示（觀察，不是判斷）。thresholds 是經驗值，真人測試後可再調。
export function coachingHints(r) {
  const h = [];
  if (!r || r.durationSec < 8) return ['錄到的時間太短（不到 8 秒），先不做判讀。'];
  if (r.presentRatio != null && r.presentRatio < 0.85) h.push('有一段時間臉不在鏡頭裡，請調整鏡頭位置或坐姿，讓臉保持在畫面中央。');
  if (r.onScreenRatio != null) {
    if (r.onScreenRatio >= 0.8) h.push('大部分時間視線都在螢幕上，像是在看著面試官，這點不錯。');
    else if (r.onScreenRatio >= 0.6) h.push('視線偶爾會離開螢幕，可以練習回答時多回到螢幕中央。');
    else h.push('視線常常離開螢幕，實際面試時可能讓人覺得不夠專注，建議多練習注視前方。');
  }
  if (r.away && r.away.down >= 3) h.push(`有 ${r.away.down} 次明顯往下看（可能在思考、看稿或緊張），可以試著先抬頭、停一拍再開口。`);
  if (r.away && r.away.side >= 3) h.push(`有 ${r.away.side} 次明顯往旁邊看，留意是否被周圍干擾。`);
  if (r.smileRatio != null) {
    if (r.smileRatio < 0.05) h.push('幾乎沒有笑容；開場問候或談到你真正有熱情的事時，可以自然地微笑一下。');
    else if (r.smileRatio > 0.6) h.push('笑的時間很長，談到嚴肅或困難的問題時，可以適度收斂。');
  }
  if (r.browFurrowRatio != null && r.browFurrowRatio >= 0.25) h.push('皺眉的時間偏多，可能讓人覺得緊張或沒把握，回答前可以先放鬆眉頭、深呼吸。');
  if (r.headSpeedDegPerSec != null && r.headSpeedDegPerSec > 45) h.push('頭部動作偏多，試著讓頭穩定一點，只在需要強調時點頭。');
  if (r.blinksPerMin != null && r.blinksPerMin > 35) h.push('眨眼頻率偏高（一般約每分鐘 15–20 次），常見於緊張時，僅供參考。');
  return h;
}

// 給 AI 總評用的文字（只放數字與限制說明，不含任何影像）
export function toPromptText(summary, opts = {}) {
  const o = summary.overall, L = [];
  L.push('以下是鏡頭追蹤得到的粗略行為數據（只描述可觀察的行為，不是情緒判斷；估計可能有誤差，請保守解讀，不要據此推論學生的內心感受）：');
  const line = (name, r) => {
    const a = r.away || {};
    return `${name}：時長 ${Math.round(r.durationSec)} 秒；臉在畫面內 ${pct(r.presentRatio)}；視線在螢幕上 ${pct(r.onScreenRatio)}；` +
      `移開視線 ${a.count ?? 0} 次（往下 ${a.down ?? 0}／往旁 ${a.side ?? 0}／往上 ${a.up ?? 0}，最長 ${a.longestSec ?? 0} 秒）；` +
      `笑容時間 ${pct(r.smileRatio)}；皺眉時間 ${pct(r.browFurrowRatio)}；點頭 ${r.nods} 次；` +
      `頭部動作量 ${r.headSpeedDegPerSec ?? '—'} 度/秒；眨眼 ${r.blinksPerMin ?? '—'} 次/分`;
  };
  L.push(line('整場', o));
  (summary.segments || []).forEach(s => L.push(line(s.label, s)));
  if (!summary.calibrated) L.push('（注意：這次沒有做校準，視線判斷以鏡頭正前方為準，可能偏嚴。）');
  return L.join('\n');
}

// ───────────────────────── MediaPipe 特徵抽取 ─────────────────────────
// 從 FaceLandmarker 的結果算出 FaceAnalyzer 要的特徵。符號：pitch 正＝低頭；roll 正＝頭順時針傾；yaw 正負代表左右轉（只用絕對值判斷）。
export function featuresFromResult(res, W, H) {
  const lm = res && res.faceLandmarks && res.faceLandmarks[0];
  if (!lm) return { present: false };
  const bs = {};
  const cats = res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories;
  if (cats) for (const c of cats) bs[c.categoryName] = c.score;
  const g = k => bs[k] || 0;
  const deg = 180 / Math.PI;

  // 地標算出的姿態（備援）：yaw＝左右臉頰的深度差、pitch＝額頭→下巴的深度差
  const dx = (lm[454].x - lm[234].x) * W, dz = (lm[454].z - lm[234].z) * W;
  let yaw = Math.atan2(dz, dx) * deg;
  const py = (lm[152].y - lm[10].y) * H, pz = (lm[152].z - lm[10].z) * W;
  let pitch = Math.atan2(pz, py) * deg;
  // 優先用模型輸出的「臉部變換矩陣」：它相對於標準臉，正臉時接近 0，比地標推算的偏差小。
  // （實測：兩種算法在 yaw／pitch 的正負號一致；矩陣的 roll 符號慣例不同，所以 roll 一律用地標算。）
  const mx = res.facialTransformationMatrixes && res.facialTransformationMatrixes[0];
  if (mx && mx.data && mx.data.length >= 11) {
    const d = mx.data, Rm = (row, col) => d[col * 4 + row];       // 欄優先的 4x4
    pitch = Math.asin(clamp(-Rm(1, 2), -1, 1)) * deg;
    yaw = Math.atan2(Rm(0, 2), Rm(2, 2)) * deg;
  }
  const roll = Math.atan2((lm[263].y - lm[33].y) * H, (lm[263].x - lm[33].x) * W) * deg;   // 順時針為正

  // 眼珠方向（相對於頭）：向畫面右側看為正、向下看為正。
  // 畫面右側＝被拍者的左側：被拍者左眼往「外」＝畫面右；被拍者右眼往「內」＝畫面右。
  const gazeX = (g('eyeLookOutLeft') + g('eyeLookInRight') - g('eyeLookInLeft') - g('eyeLookOutRight')) / 2;
  const gazeY = (g('eyeLookDownLeft') + g('eyeLookDownRight') - g('eyeLookUpLeft') - g('eyeLookUpRight')) / 2;

  return {
    present: true, yaw, pitch, roll, gazeX, gazeY,
    // 張大嘴（驚訝、大聲說話）時嘴角被拉開，模型也會給出很高的 smile 分數；嘴張得越大，笑容分數越打折。
    smile: ((g('mouthSmileLeft') + g('mouthSmileRight')) / 2) * (1 - clamp((g('jawOpen') - 0.35) / 0.3, 0, 1)),
    brow: (g('browDownLeft') + g('browDownRight')) / 2,
    blink: (g('eyeBlinkLeft') + g('eyeBlinkRight')) / 2,
    jaw: g('jawOpen'),
  };
}

// ───────────────────────── 即時偵測（接 <video>）─────────────────────────
export class FaceCoach {
  static async create(cfg = {}) {
    const base = new URL('.', import.meta.url).href;
    const c = Object.assign({
      bundleUrl: base + 'vendor/vision_bundle.mjs',
      wasmDir: base + 'vendor/wasm',
      modelUrl: base + 'vendor/face_landmarker.task',
      modelBuffer: null,              // 也可以直接給模型的位元組（Uint8Array），不走網址（發布頁面不提供 .task 檔時用）
      delegate: 'CPU',                // 預設 CPU（約 25 ms/幀，穩定）。'GPU' 在部分環境（軟體繪圖）反而慢很多；'auto'＝先試 GPU、失敗退回 CPU
      maxFps: 15,
      minConfidence: 0.3,             // 預設 0.5 對側臉／張嘴／光線不佳的臉偏嚴，調低一點比較不會漏抓
    }, cfg);
    const vision = await import(c.bundleUrl);
    const fileset = await vision.FilesetResolver.forVisionTasks(c.wasmDir);
    const make = delegate => vision.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: c.modelBuffer ? { modelAssetBuffer: c.modelBuffer, delegate } : { modelAssetPath: c.modelUrl, delegate },
      runningMode: 'VIDEO', numFaces: 1,
      minFaceDetectionConfidence: c.minConfidence, minFacePresenceConfidence: c.minConfidence, minTrackingConfidence: c.minConfidence,
      outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
    });
    let lm, used;
    if (c.delegate === 'auto') { try { lm = await make('GPU'); used = 'GPU'; } catch (e) { lm = await make('CPU'); used = 'CPU'; } }
    else { lm = await make(c.delegate); used = c.delegate; }
    return new FaceCoach(lm, c, used, new FaceAnalyzer(cfg.analyzer));
  }

  constructor(landmarker, cfg, delegate, analyzer) {
    this.lm = landmarker; this.cfg = cfg; this.delegate = delegate; this.analyzer = analyzer;
    this.video = null; this.running = false; this.onFrame = null; this.filter = null; this.frames = 0; this.errors = 0;
    this._lastRun = 0; this._lastTs = 0; this._handle = null;
  }

  attach(video) { this.video = video; }

  start() {
    if (!this.video) throw new Error('請先 attach(video)');
    if (this.running) return;
    this.running = true;
    const v = this.video;
    const tick = () => {
      if (!this.running) return;
      const now = performance.now();
      if (v.readyState >= 2 && !v.paused && !v.ended && v.videoWidth > 0 && now - this._lastRun >= 1000 / this.cfg.maxFps) {
        this._lastRun = now;
        let ts = now; if (ts <= this._lastTs) ts = this._lastTs + 1; this._lastTs = ts;
        try {
          const res = this.lm.detectForVideo(v, ts);
          const f = featuresFromResult(res, v.videoWidth, v.videoHeight);
          // filter(t, f) 回傳 false 就不餵給分析器（呼叫端自己收集每幀特徵時使用）
          if (!this.filter || this.filter(v.currentTime, f)) this.analyzer.push(v.currentTime, f);
          this.frames++;
          if (this.onFrame) this.onFrame(f, this.analyzer);
        } catch (e) { this.errors++; this.lastError = e; }
      }
      this._schedule(tick);
    };
    this._schedule = fn => { this._handle = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => fn()) : requestAnimationFrame(fn); };
    this._schedule(tick);
  }

  stop() { this.running = false; }
  close() { this.stop(); try { this.lm.close(); } catch (e) {} }
}
