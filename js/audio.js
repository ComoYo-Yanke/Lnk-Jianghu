/* 墨江湖 · 程序化音效与配乐（WebAudio）：
   总线：干声 / 宽声（混响） / 冲击饱和（串联） / 音乐（大招闪避） / 环境
   音色：刀剑破空·剑气清鸣 / 入肉暴墨 / 连斩五声梯 / 三侠客专属大招与终式 / 万剑·墨莲·崩山 */
(function () {
  const A = {
    ctx: null, master: null, sfxBus: null, musicBus: null, ambBus: null, buses: null,
    muted: false, started: false, disabled: false, offline: false, act: 1, combat: false, paused: false,
    musicTimer: null, step: 0, melodyIdx: 3, heroId: 'wuming',
    lastPickup: 0, lastHit: -9, active: 0,
    _kill: { n: 0, last: -9, nextAt: 0 }, _boomNextAt: 0, _pick: { nextAt: 0, seq: 0, last: -9 },
    _pillarNextAt: 0, _ultHero: '', _lastUltAt: -9, _ultIdx: 0, _duckTO: null, _restoreTO: null,
    _thr: {}, _hitBatch: { t0: -9, count: 0, crit: 0, heavy: false }, _musicGen: 0,
    buffers: {},
  };
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; // D 宫五声
  const BASE = 293.66;
  const mtof = (semi) => BASE * Math.pow(2, semi / 12);
  // 离线渲染时给压缩器留出稳定时间（OfflineAudioContext 在 t=0 启动时压缩器会短暂误压）
  const OFF_LEAD = 0.45;
  const now = () => (A.ctx ? A.ctx.currentTime + (A.offline ? OFF_LEAD : 0) : 0);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ============ 侠客 / 招式 音色参数 ============
  const HERO = {
    wuming: { pitch: 1.00, body: 1.00, air: 1.00, bright: 1.00, dur: 1.00, gain: 1.00, pan: 0.16, ringBase: 2450 },
    qingfeng: { pitch: 1.18, body: 0.72, air: 1.22, bright: 1.30, dur: 0.86, gain: 0.90, pan: 0.22, ringBase: 3350 },
    tiebi: { pitch: 0.74, body: 1.42, air: 0.78, bright: 0.78, dur: 1.28, gain: 1.08, pan: 0.10, ringBase: 1500 },
    foe: { pitch: 0.82, body: 1.10, air: 0.80, bright: 0.80, dur: 1.08, gain: 0.62, pan: 0.12, ringBase: 1900 },
  };
  const STEPS = [
    { p: 1.00, airG: 1.00, bodyG: 0.90, dur: 1.00, ringDur: 0.170, air0: 520, air1: 3200 },
    { p: 1.10, airG: 0.94, bodyG: 0.86, dur: 0.93, ringDur: 0.145, air0: 900, air1: 4200 },
    { p: 1.24, airG: 1.05, bodyG: 0.78, dur: 1.12, ringDur: 0.200, air0: 420, air1: 4600 },
    { p: 0.90, airG: 1.15, bodyG: 1.25, dur: 1.35, ringDur: 0.260, air0: 300, air1: 2800 },
  ];

  // ============ 基础工具 ============
  function makeDriveCurve(amount) {
    const n = 1024, curve = new Float32Array(n), k = amount;
    for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; curve[i] = Math.tanh(x * k) / Math.tanh(k); }
    return curve;
  }
  function makeNoise(ctx) {
    const len = Math.floor(ctx.sampleRate * 2.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  function makePink(ctx) {
    const len = Math.floor(ctx.sampleRate * 2.4);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
        d[i] = clamp((b0 + b1 + b2 + w * 0.1848) * 0.32, -1, 1);
      }
    }
    return buf;
  }
  function makeIR(ctx) {
    const sr = ctx.sampleRate, dur = 1.8, len = Math.floor(sr * dur);
    const buf = ctx.createBuffer(2, len, sr);
    const pre = Math.floor(sr * 0.018);
    const spikes = [[0.021, 0.45], [0.034, 0.30], [0.052, 0.22]];
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = pre; i < len; i++) {
        const t = i / sr, w = Math.random() * 2 - 1;
        lp += 0.32 * (w - lp);
        const env = Math.exp(-3.8 * t);
        d[i] = (0.75 * lp + 0.25 * w * Math.exp(-8 * t)) * env * 0.55;
      }
      for (const [tt, amp] of spikes) { const idx = Math.floor(tt * sr); if (idx < len) d[idx] += amp * (ch ? 0.85 : 1); }
    }
    return buf;
  }

  function ready() { return !!(A.ctx && !A.disabled && !A.muted && (A.offline || A.ctx.state === 'running')); }
  function throttle(key, ms) {
    const t = now();
    if (t - (A._thr[key] !== undefined ? A._thr[key] : -9) < ms / 1000) return false;
    A._thr[key] = t; return true;
  }
  function busIn(tag) {
    const b = A.buses;
    if (tag === 'W') return b.wide;
    if (tag === 'I') return b.impactIn;
    if (tag === 'P') return b.punchIn;
    if (tag === 'M') return b.music;
    if (tag === 'A') return b.amb;
    return b.dry;
  }

  // ============ 真实录音采样层（base64 内嵌于 js/sfx_data.js，decodeAudioData 解码） ============
  function b64ToU8(b64) { const bin = atob(b64), n = bin.length, u8 = new Uint8Array(n); for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i); return u8; }
  function initSamples(ctx) {
    A.samples = {}; A.samplesLoading = 0; A._smpLast = {};
    const data = window.SFX_DATA || {}; const jobs = [];
    for (const key in data) {
      const arr = data[key]; if (!arr || !arr.length) continue;
      for (let i = 0; i < arr.length; i++) {
        A.samplesLoading++;
        jobs.push(new Promise((res) => {
          let settled = false; const fin = (buf) => { if (settled) return; settled = true; if (buf) { let pk = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i += 2) { const a = Math.abs(d[i]); if (a > pk) pk = a; } } buf.__norm = (pk > 0.01 && pk < 0.7) ? clamp(0.86 / pk, 0.12, 16) : 1; (A.samples[key] = A.samples[key] || []).push(buf); } A.samplesLoading--; res(); };
          try { const u8 = b64ToU8(arr[i]); const p = ctx.decodeAudioData(u8.buffer, fin, () => fin(null)); if (p && p.then) p.then(fin, () => fin(null)); } catch (e) { fin(null); }
        }));
      }
    }
    A.samplesReady = Promise.all(jobs);
    return A.samplesReady;
  }
  // 采样播放：o = { gain, pitch, pr(±音高抖动), dly, t(绝对时间), dur(最长时长，按缓冲秒), off, a(起音), fade, bus, pan, pr(声像抖动用 panR), lp|hp|bp, q }
  function smp(key, o) {
    if (!A.ctx || !ready()) return false;
    const arr = A.samples && A.samples[key]; if (!arr || !arr.length) return false;
    o = o || {};
    try {
      const ctx = A.ctx, t = (o.t !== undefined ? o.t : now()) + (o.dly || 0);
      let idx;
      if (o.idx !== undefined) idx = (((o.idx | 0) % arr.length) + arr.length) % arr.length;
      else { idx = (Math.random() * arr.length) | 0; if (arr.length > 1 && idx === A._smpLast[key]) idx = (idx + 1 + ((Math.random() * (arr.length - 1)) | 0)) % arr.length; A._smpLast[key] = idx; }
      const buf = arr[idx], src = ctx.createBufferSource(); src.buffer = buf;
      const rate = clamp((o.pitch || 1) * (1 + rand(-1, 1) * (o.pr !== undefined ? o.pr : 0.035)), 0.25, 4);
      src.playbackRate.value = rate;
      const off = Math.max(0, o.off || 0), bufDur = Math.max(0.02, Math.min(o.dur || buf.duration - off, buf.duration - off)), realDur = bufDur / rate;
      const gn = Math.max(0.0002, (o.gain !== undefined ? o.gain : 0.5) * (buf.__norm || 1) * rand(0.94, 1.06));
      const g = ctx.createGain(), a = Math.max(0.0006, Math.min(realDur * 0.5, o.a !== undefined ? o.a : 0.0015)), fo = Math.min(realDur * 0.7, o.fade !== undefined ? o.fade : 0.035);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gn, t + a);
      g.gain.setValueAtTime(gn, t + Math.max(a, realDur - fo));
      g.gain.exponentialRampToValueAtTime(0.0001, t + realDur);
      let tail = g;
      if (o.lp || o.hp || o.bp) { const f = ctx.createBiquadFilter(); f.type = o.lp ? "lowpass" : o.hp ? "highpass" : "bandpass"; f.frequency.value = clamp(o.lp || o.hp || o.bp, 30, 12000); f.Q.value = o.q || 0.8; g.connect(f); tail = f; }
      if (o.pan !== undefined || o.panR) { if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp((o.pan || 0) + rand(-1, 1) * (o.panR || 0), -1, 1); tail.connect(p); tail = p; } }
      tail.connect(busIn(o.bus || "D"));
      src.connect(g);
      src.start(t, off, bufDur + 0.02);
      A.active++; src.onended = () => { A.active = Math.max(0, A.active - 1); };
      return true;
    } catch (e) { return false; }
  }

  // ============ 初始化与总线 ============
  A.init = function () {
    if (A.ctx) {
      if (A.ctx.state === 'suspended' && !A.offline) { try { const p = A.ctx.resume(); if (p && p.catch) p.catch(() => { }); } catch (e) { } }
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) { A.disabled = true; return; }
      const ctx = new Ctx();
      A.ctx = ctx;
      A.offline = (typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext);
      A.buffers.white = makeNoise(ctx); A.buffers.pink = makePink(ctx);
      // 主链：混音 -> 胶合压缩 -> 主音量 -> 限幅 -> 输出
      const mix = ctx.createGain(); mix.gain.value = 1;
      const glue = ctx.createDynamicsCompressor();
      glue.threshold.value = -11; glue.knee.value = 8; glue.ratio.value = 2.0; glue.attack.value = 0.014; glue.release.value = 0.12;
      const masterGain = ctx.createGain(); masterGain.gain.value = A.muted ? 0.0001 : 0.78;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -2.0; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.0004; limiter.release.value = 0.06;
      const softCl = (() => { const n = 2048, c = new Float32Array(n), th = Math.tanh(1.3); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * 1.25) / Math.tanh(1.25) * 0.975; } const sc = ctx.createWaveShaper(); sc.curve = c; sc.oversample = "none"; return sc; })();
      mix.connect(glue); glue.connect(masterGain); masterGain.connect(limiter); limiter.connect(softCl); softCl.connect(ctx.destination);
      // 低频冲拳总线（clean punch：高通 26 → 低通 210 → 主音量），绕过胶合压缩与饱和，保住 55~70Hz 下潜和瞬态，不再被饱和削平
      const punchIn = ctx.createGain(); punchIn.gain.value = 1;
      const pHp = ctx.createBiquadFilter(); pHp.type = 'highpass'; pHp.frequency.value = 26; pHp.Q.value = 0.7;
      const pLp = ctx.createBiquadFilter(); pLp.type = 'lowpass'; pLp.frequency.value = 210; pLp.Q.value = 0.7;
      const pTrim = ctx.createGain(); pTrim.gain.value = 0.64;
      punchIn.connect(pHp); pHp.connect(pLp); pLp.connect(pTrim); pTrim.connect(masterGain);
      // 混响（生成脉冲响应；失败则用反馈延迟兜底）；revDuck 在命中瞬间压低混响尾，避免糊住冲击
      let convolver = null, revIn = null;
      try { convolver = ctx.createConvolver(); convolver.normalize = true; convolver.buffer = makeIR(ctx); revIn = convolver; } catch (e) { convolver = null; revIn = null; }
      const revDuck = ctx.createGain(); revDuck.gain.value = 1;
      const revReturn = ctx.createGain(); revReturn.gain.value = 0.50;
      if (convolver) { convolver.connect(revDuck); revDuck.connect(revReturn); revReturn.connect(mix); }
      else {
        const dl = ctx.createDelay(1); dl.delayTime.value = 0.085;
        const fb = ctx.createGain(); fb.gain.value = 0.32;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600;
        const wet = ctx.createGain(); wet.gain.value = 0.16;
        dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(mix); revIn = dl;
      }
      const sendRev = (g, amt) => { const s = ctx.createGain(); s.gain.value = amt; g.connect(s); s.connect(revIn); };
      // 干声 / 宽声
      const dry = ctx.createGain(); dry.gain.value = 0.94; dry.connect(mix); sendRev(dry, 0.05);
      const wide = ctx.createGain(); wide.gain.value = 0.92; wide.connect(mix); sendRev(wide, 0.26);
      // 冲击总线：串联高通 -> 饱和 -> 低通 -> 衰减 -> 混音（不再与干声并联，避免梳状涂抹）
      const impactIn = ctx.createGain(); impactIn.gain.value = 1;
      const iHp = ctx.createBiquadFilter(); iHp.type = 'highpass'; iHp.frequency.value = 34; iHp.Q.value = 0.7;
      const shaper = ctx.createWaveShaper(); shaper.curve = makeDriveCurve(2.0); shaper.oversample = '4x';
      const iLp = ctx.createBiquadFilter(); iLp.type = 'lowpass'; iLp.frequency.value = 8200; iLp.Q.value = 0.6;
      const trim = ctx.createGain(); trim.gain.value = 0.64;
      impactIn.connect(iHp); iHp.connect(shaper); shaper.connect(iLp); iLp.connect(trim); trim.connect(mix); sendRev(trim, 0.03);
      // 音乐
      const musicHp = ctx.createBiquadFilter(); musicHp.type = 'highpass'; musicHp.frequency.value = 50;
      const musicGain = ctx.createGain(); musicGain.gain.value = 0.38;
      const musicDuck = ctx.createGain(); musicDuck.gain.value = 1;
      musicHp.connect(musicGain); musicGain.connect(musicDuck); musicDuck.connect(mix); sendRev(musicDuck, 0.10);
      // 环境
      const ambHp = ctx.createBiquadFilter(); ambHp.type = 'highpass'; ambHp.frequency.value = 40;
      const ambGain = ctx.createGain(); ambGain.gain.value = 0.055;
      const ambDuck = ctx.createGain(); ambDuck.gain.value = 1;
      ambHp.connect(ambGain); ambGain.connect(ambDuck); ambDuck.connect(mix);
      A.buses = { mix, dry, wide, impactIn, punchIn, music: musicGain, musicHp, musicGain, musicDuck, amb: ambHp, ambGain, ambDuck, masterGain, convolver, revReturn, revDuck };
      A.master = masterGain; A.sfxBus = dry; A.musicBus = musicGain; A.ambBus = ambHp;
      A.started = true;
      try { initSamples(ctx); if (A.samplesReady && A.samplesReady.then) A.samplesReady.then(() => { try { ensureAmbLoops(); } catch (e) { } }); } catch (e) { }
      if (!A.offline) { startAmbience(); scheduleMusic(); }
    } catch (e) { console.warn('audio init failed', e); A.disabled = true; }
  };

  A.toggleMute = function () {
    A.muted = !A.muted;
    const g = A.buses && A.buses.masterGain;
    if (g) g.gain.setTargetAtTime(A.muted ? 0.0001 : 0.78, now(), 0.025);
    return A.muted;
  };
  A.setAct = function (n, area) {
    A.act = n; A.ambAct = n; if (area !== undefined) A.ambArea = area;
    if (A.ctx && !A.offline) { try { A.setAmbience(n, area); } catch (e) { } }
  };
  A.setHero = function (id) { if (HERO[id] && HERO[id] && id !== 'foe') A.heroId = id; };
  A.setCombat = function (on) { A.combat = !!on; if (!on) { A._boss = false; A._bossPhase = 0; releaseDuck(); } };

  // 命中瞬间压低混响回送（0.4x，120ms 后回升），让干声/冲拳不被混响尾糊住
  function duckRev(at) {
    if (!A.buses || !A.buses.revDuck) return;
    try { const g = A.buses.revDuck.gain, t = at !== undefined ? at : now(); g.setTargetAtTime(0.42, t, 0.008); g.setTargetAtTime(1, t + 0.11, 0.085); } catch (e) { }
  }
  // 音乐闪避：大招期间压低配乐与环境
  function duckTo(musicV, ambV, tau, at) {
    if (!A.buses) return;
    const t = at !== undefined ? at : now();
    try { A.buses.musicDuck.gain.setTargetAtTime(musicV, t, tau || 0.035); A.buses.ambDuck.gain.setTargetAtTime(ambV, t, tau || 0.035); } catch (e) { }
  }
  function armDuck() {
    duckTo(0.22, 0.45, 0.035);
    clearTimeout(A._duckTO); clearTimeout(A._restoreTO);
    if (typeof setTimeout === 'function') A._duckTO = setTimeout(() => { A._duckTO = null; releaseDuck(); }, 3200);
  }
  function releaseDuck() {
    clearTimeout(A._duckTO); A._duckTO = null;
    duckTo(A._lowOn ? 0.66 : 1, A._lowOn ? 0.74 : 1, 0.18);
  }
  A.setPaused = function (on) {
    A.paused = !!on;
    if (!A.ctx || A.offline) return;
    if (on) { clearTimeout(A.musicTimer); A.musicTimer = null; A._musicGen = (A._musicGen || 0) + 1; A._lowAcc = 0; duckTo(0.0001, 0.0001, 0.03); }
    else { duckTo(1, 1, 0.05); scheduleMusic(); }
  };

  // ============ 分层合成引擎 ============
  // L = { s:'sine|tri|saw|sq|nW|nP', f0, f1, sw, ft, fc, fq, q, a, h, d, g, dly, pan, pr, bus:'D|W|I|M|A', prio, det, vib:{hz,cents} }
  function playLayer(L, t0base, pitch, gm) {
    const ctx = A.ctx, t = t0base + (L.dly || 0);
    const a = Math.max(0.0006, L.a || 0.002), h = Math.max(0, L.h || 0), d = Math.max(0.012, L.d || 0.06);
    const peak = Math.max(0.0002, (L.g || 0.1) * (gm || 1) * rand(0.944, 1.059));
    const end = t + a + h + d;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    if (h > 0) g.gain.setValueAtTime(peak, t + a + h);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    let tail = g;
    if ((L.pan !== undefined && L.pan !== 0) || L.pr) {
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner(); p.pan.value = clamp((L.pan || 0) + rand(-1, 1) * (L.pr || 0), -1, 1);
        g.connect(p); tail = p;
      }
    }
    tail.connect(busIn(L.bus));
    const P = (L.s === 'nW' || L.s === 'nP') ? 1 : (pitch || 1);
    const isNoise = (L.s === 'nW' || L.s === 'nP');
    if (isNoise) {
      const src = ctx.createBufferSource();
      src.buffer = L.s === 'nP' ? A.buffers.pink : A.buffers.white; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = L.ft || 'bandpass';
      const f0 = clamp((L.f0 || 1000) * (L.fp ? P : 1), 24, 13000);
      f.frequency.setValueAtTime(f0, t);
      if (L.f1) f.frequency.exponentialRampToValueAtTime(clamp(L.f1 * (L.fp ? P : 1), 24, 13000), t + Math.max(0.004, L.sw || (a + h + d)));
      f.Q.value = L.q !== undefined ? L.q : 0.9;
      src.connect(f); f.connect(g);
      const bl = (src.buffer && src.buffer.duration) || 2.2;
      src.start(t, Math.random() * Math.max(0.01, bl - 0.1)); src.stop(end + 0.05);
      A.active++; src.onended = () => { A.active = Math.max(0, A.active - 1); };
    } else {
      const osc = ctx.createOscillator();
      osc.type = L.s === 'tri' ? 'triangle' : L.s === 'saw' ? 'sawtooth' : L.s === 'sq' ? 'square' : 'sine';
      osc.frequency.setValueAtTime(clamp((L.f0 || 440) * P, 18, 14000), t);
      if (L.f1) osc.frequency.exponentialRampToValueAtTime(clamp(L.f1 * P, 18, 14000), t + Math.max(0.004, L.sw || (a + h + d)));
      osc.detune.value = (L.det || 0) + rand(-6, 6);
      let node = osc;
      if (L.ft) { const f = ctx.createBiquadFilter(); f.type = L.ft; f.frequency.value = clamp(L.fc || 800, 40, 13000); f.Q.value = L.fq || 1; osc.connect(f); node = f; }
      node.connect(g);
      osc.start(t); osc.stop(end + 0.05);
      A.active++; osc.onended = () => { A.active = Math.max(0, A.active - 1); };
      if (L.vib) {
        const lfo = ctx.createOscillator(); lfo.frequency.value = L.vib.hz || 6;
        const lg = ctx.createGain(); lg.gain.value = L.vib.cents || 10;
        lfo.connect(lg); lg.connect(osc.detune); lfo.start(t); lfo.stop(end + 0.06);
      }
    }
  }
  function playLayers(layers, o) {
    if (!A.ctx || !layers) return;
    o = o || {};
    const t0 = now() + (o.delay || 0), pitch = o.pitch || 1, gm = (o.gain || 1) * (A._pm || 1); A._pm = 1;
    for (let i = 0; i < layers.length; i++) {
      const L = layers[i]; if (!L) continue;
      if (A.active > 120 && L.prio === 2) continue;
      if (A.active > 150 && L.prio >= 1) continue;
      if (A.active > 180) break;
      try { playLayer(L, t0, pitch, gm); } catch (e) { /* 单个音层失败不影响其余 */ }
    }
  }

  // 命中采样层：真实拳肉闷响 / 湿墨骨裂 / 金属清鸣 —— 与合成层叠加，专攻"冲击力"
  function smpHit(crit, heavy, dly, gm, pan) {
    dly = dly || 0; gm = gm === undefined ? 1 : gm; pan = pan || 0;
    if (dly < 0.02) duckRev(now() + dly);
    smp("hit_punch_h", { gain: (heavy ? 0.92 : 0.80) * gm, pitch: heavy ? 0.93 : (crit ? 1.07 : 1.0), pr: 0.05, dly, pan, panR: 0.12, bus: "P" });
    smp("hit_soft_h", { gain: (heavy ? 0.76 : 0.54) * gm, pitch: heavy ? 0.88 : 1.0, pr: 0.05, dly, pan, panR: 0.1, bus: "P", dur: 0.36, fade: 0.10 });
    if (crit) smp("hit_metal_l", { gain: 0.36 * gm, pitch: 1.18, pr: 0.06, dly: dly + 0.012, pan: pan + 0.16, bus: "D" });
    else if (!heavy) smp("hit_punch_m", { gain: 0.36 * gm, pitch: 1.1, pr: 0.06, dly: dly + 0.008, pan: pan - 0.1, bus: "D" });
    if (heavy) {
      smp("hit_plate_h", { gain: 0.56 * gm, pitch: 0.9, pr: 0.04, dly: dly + 0.004, pan, bus: "I", dur: 0.42, fade: 0.12 });
      smp('crack_wood', { gain: 0.5 * gm, pitch: 0.95, pr: 0.05, dly: dly + 0.004, pan: pan - 0.08, bus: 'I', dur: 0.4, fade: 0.14 });
      smp('crunch_bone', { gain: 0.3 * gm, pitch: 0.88, pr: 0.06, dly: dly + 0.008, pan: pan + 0.1, bus: 'D', dur: 0.36, fade: 0.12 });
    } else if (crit) smp('crunch_bone', { gain: 0.34 * gm, pitch: 1.1, pr: 0.06, dly: dly + 0.006, pan: pan + 0.1, bus: 'D', dur: 0.3, fade: 0.1 });
  }

  function pluck(semi, gain, when, dur) {
    if (!A.ctx || !A.buses) return;
    const t0 = when || now(), f = mtof(semi);
    // 真实古筝（Dan Tranh 越南筝）采样：取最近音高移调演奏；未解码完成时自动退回合成拨弦
    if (A.zither && A.zither.length) {
      let best = A.zither[0], bd = 1e9;
      for (const z of A.zither) { const d = Math.abs(Math.log(f / z.hz)); if (d < bd) { bd = d; best = z; } }
      const dd = dur || 1.4;
      if (smp(best.key, { idx: best.idx, t: t0, gain: gain * 1.75, pitch: f / best.hz, pr: 0.006, bus: 'M', dur: Math.min(dd, 1.32), fade: Math.min(0.72, dd * 0.55), a: 0.002 })) return;
    }
    for (let k = 0; k < 2; k++) {
      const osc = A.ctx.createOscillator(); osc.type = k === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * (k ? 2.003 : 0.994), t0); osc.frequency.exponentialRampToValueAtTime(f * (k ? 2 : 1), t0 + 0.045);
      const g = A.ctx.createGain(); const peak = gain * (k ? 0.22 : 1);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 1.4));
      const lp = A.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3200, t0); lp.frequency.exponentialRampToValueAtTime(520, t0 + (dur || 1.4));
      osc.connect(lp); lp.connect(g); g.connect(A.musicBus); osc.start(t0); osc.stop(t0 + (dur || 1.4) + 0.05);
    }
  }

  // ============ 环境与配乐 ============
  let ambGroups = null;
  // 三幕环境声景：每幕一组分层循环（细雨竹叶 / 朔风雪粒 / 墨渊暗涌），组增益交叉淡化
  function startAmbience() {
    if (!A.ctx || !A.ambBus) return;
    try {
      const ctx = A.ctx, out = A.ambBus;
      const mk = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(out); return g; };
      const noise = (grp, buf, type, f, q, gain, lfoHz, lfoAmt) => {
        const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = ctx.createGain(); g.gain.value = gain;
        if (lfoHz) { const lfo = ctx.createOscillator(); lfo.frequency.value = lfoHz; const lg = ctx.createGain(); lg.gain.value = lfoAmt || gain * 0.4; lfo.connect(lg); lg.connect(g.gain); lfo.start(); }
        src.connect(fl); fl.connect(g); g.connect(grp); src.start();
        return { src, fl, g };
      };
      const pad = (grp, semi, gain, tremHz, lpHz, wave) => {
        const osc = ctx.createOscillator(); osc.type = wave || 'sine'; osc.frequency.value = mtof(semi - 24);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lpHz || 380;
        const g = ctx.createGain(); g.gain.value = gain;
        const trem = ctx.createOscillator(); trem.frequency.value = tremHz || 0.08; const tg = ctx.createGain(); tg.gain.value = gain * 0.35;
        trem.connect(tg); tg.connect(g.gain); osc.connect(lp); lp.connect(g); g.connect(grp); osc.start(); trem.start();
      };
      const A1 = mk(), A2 = mk(), A3 = mk();
      // 第一幕 · 听雨竹林：细雨 + 竹叶沙沙 + 远谷低鸣
      noise(A1, A.buffers.pink, 'bandpass', 2500, 0.45, 0.62, 0.13, 0.2);
      noise(A1, A.buffers.pink, 'bandpass', 780, 0.7, 0.5, 0.07, 0.28);
      noise(A1, A.buffers.white, 'highpass', 5200, 0.5, 0.05, 0.21, 0.025);
      pad(A1, 0, 0.85, 0.07, 380, 'triangle'); pad(A1, -12, 1.05, 0.09, 300); pad(A1, 7, 0.36, 0.11, 420);
      // 第二幕 · 雪原断桥：朔风阵阵 + 雪粒嘶声 + 空寂羽调长音
      const wind = noise(A2, A.buffers.pink, 'lowpass', 470, 0.9, 0.95, 0.06, 0.5);
      { const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09; const lg = ctx.createGain(); lg.gain.value = 190; lfo.connect(lg); lg.connect(wind.fl.frequency); lfo.start(); }
      noise(A2, A.buffers.white, 'highpass', 4600, 0.5, 0.055, 0.17, 0.03);
      pad(A2, -2, 0.85, 0.06, 330, 'triangle'); pad(A2, -9, 0.95, 0.08, 280); pad(A2, 3, 0.3, 0.1, 400);
      // 第三幕 · 墨渊归墟：深渊低频 + 倒悬墨雨 + 暗涌
      pad(A3, -12, 1.7, 0.05, 150); pad(A3, -5, 0.8, 0.07, 200, 'sawtooth'); pad(A3, 0, 0.42, 0.045, 170);
      noise(A3, A.buffers.white, 'bandpass', 1500, 2.2, 0.2, 0.19, 0.09);
      noise(A3, A.buffers.pink, 'lowpass', 120, 0.8, 0.55, 0.04, 0.24);
      ambGroups = [A1, A2, A3];
      A.ambAct = A.ambAct || 1;
      const idx = clamp(A.ambAct, 1, 3) - 1;
      for (let i = 0; i < 3; i++) ambGroups[i].gain.value = i === idx ? 1 : 0;
    } catch (e) { ambGroups = null; }
  }
  let ambLoopsBuilt = false;
  // 为三幕环境组接入真实录音循环（雨 / 风），解码完成后调用；缺失则保持纯合成环境
  function ensureAmbLoops() {
    if (!A.ctx || A.offline || !ambGroups || ambLoopsBuilt || !A.samples) return;
    const map = [['amb_rain', 0.3], ['amb_wind', 0.34], ['amb_abyss', 0.3]]; let any = false;
    for (let i = 0; i < 3; i++) {
      const k = map[i][0]; if (!hasS(k)) continue; any = true;
      try { const src = A.ctx.createBufferSource(), b = A.samples[k][0]; src.buffer = b; src.loop = true; const g = A.ctx.createGain(); g.gain.value = map[i][1] * (b.__norm || 1); src.connect(g); g.connect(ambGroups[i]); src.start(); } catch (e) { }
    }
    if (any) ambLoopsBuilt = true;
  }
  A.setAmbience = function (act, area, instant) {
    A.ambAct = clamp(act | 0 || 1, 1, 3); if (area !== undefined) A.ambArea = area | 0;
    if (!A.ctx || A.offline) return;
    if (ambGroups) { for (let i = 0; i < 3; i++) { try { ambGroups[i].gain.setTargetAtTime(i === A.ambAct - 1 ? 1 : 0, now(), instant ? 0.06 : 0.55); } catch (e) { } } }
    ensureAmbLoops();
  };
  function scheduleMusic() {
    if (A.musicTimer) clearTimeout(A.musicTimer);
    A.musicTimer = null;
    if (!A.ctx || A.offline || A.paused) return;
    const gen = A._musicGen = (A._musicGen || 0) + 1;
    const tick = () => {
      if (!A.ctx || A.paused || gen !== A._musicGen) return;
      const boss = !!A._boss, ph2 = boss && A._bossPhase >= 2;
      const stepMs = boss ? (ph2 ? 340 : 400) : (A.act === 3 ? 500 : A.act === 2 ? 450 : 400);
      const dir = Math.random() < 0.5 ? -1 : 1;
      A.melodyIdx = Math.max(0, Math.min(PENTA.length - 1, A.melodyIdx + dir * (Math.random() < 0.65 ? 1 : 2)));
      const semi = PENTA[A.melodyIdx] + (A.act === 3 ? -12 : 0);
      if (Math.random() < (boss ? 0.7 : 0.82)) {
        pluck(semi, 0.24 + Math.random() * 0.1, now() + 0.02, 1.5 + Math.random() * 0.6);
        if (Math.random() < 0.28) pluck(semi + 12, 0.09, now() + 0.12, 1.0);
        if (Math.random() < 0.3) pluck(semi - 5, 0.14, now() + stepMs / 1000 * 0.5, 1.2);
        if (ph2 && Math.random() < 0.35) pluck(semi + 6, 0.1, now() + stepMs / 1000 * 0.25, 0.9);   // 二阶段三全音压迫
      }
      if (A.step % 8 === 0) pluck(-12, 0.3, now(), 3.2);
      A.step++;
      if (A.step % 4 === 2 && !boss && Math.random() < 0.42) { try { A.ambientEvent(); } catch (e) { } }
      let wait;
      if (A.combat) {
        const pulse = boss ? (ph2 ? 0.62 : 0.72) : (A.act === 3 ? 0.5 : 0.62);
        try {
          if (A.step % 2 === 1) playLayers([{ s: 'sine', f0: 98, f1: 42, sw: 0.16, a: 0.004, h: 0, d: 0.22, g: boss ? 0.34 : 0.26, bus: 'M', prio: 0 }], {});
          if (A.step % 4 === 2) playLayers([{ s: 'nP', ft: 'lowpass', f0: 900, f1: 180, sw: 0.12, q: 0.8, a: 0.004, h: 0, d: 0.12, g: 0.10, bus: 'M', prio: 0 }], {});
          if (A.step % 8 === 5) playLayers([{ s: 'sine', f0: 172, f1: 70, sw: 0.10, a: 0.004, h: 0, d: 0.14, g: 0.13, bus: 'M', prio: 0 }], {});
          if (boss) {
            // Boss 战鼓：太鼓/战鼓采样或合成大鼓，二阶段加密加花
            if (A.step % 2 === 1) A.drum(0.85, 1.0, 0);
            if (A.step % 8 === 3) A.drum(0.6, 1.12, 1);
            if (ph2) { if (A.step % 4 === 2) A.drum(0.62, 1.3, 2); if (A.step % 8 === 7) A.drum(0.55, 0.84, -2); if (A.step % 16 === 11) A.drum(0.5, 1.4, 3); }
          }
        } catch (e) { }
        wait = stepMs * pulse;
      } else wait = stepMs * (1.5 + Math.random());
      if (!A.paused && gen === A._musicGen) A.musicTimer = setTimeout(tick, wait);
    };
    tick();
  }

  // ============ 刀剑与招式 ============
  A.slash = function (step, hero) {
    if (hero && HERO[hero]) A.heroId = hero;
    if (!ready()) return;
    const isFoe = !hero || !HERO[hero];
    if (isFoe && !throttle('foeSlash', 45)) return;
    step = step | 0; if (step < 0 || step > 3) step = 0;
    A._pm = [2.4, 2.6, 1.9, 1.95][step] * (isFoe ? 1.05 : (A.heroId === 'qingfeng' ? 1.15 : A.heroId === 'tiebi' ? 1.0 : 1.0));
    const prof = isFoe ? HERO.foe : HERO[A.heroId];
    const st = STEPS[step];
    const jit = 1 + (Math.random() * 2 - 1) * 0.025;
    const P = prof.pitch * st.p * jit, Pbr = P * prof.bright;
    const ts = prof.dur * st.dur, RD = st.ringDur * prof.dur;
    const hg = prof.gain, air = st.airG * prof.air, body = st.bodyG * prof.body;
    const ringF = prof.ringBase * st.p, r2 = Math.min(2.76 * ringF, 9000), r1 = Math.min(6800 * Pbr, 9500);
    const L = [
      { s: 'nP', ft: 'bandpass', f0: st.air0 * P, f1: st.air1 * P, sw: ts * 0.6, q: 0.9, a: 0.010 * ts, h: 0.035 * ts, d: 0.160 * ts, g: 0.27 * air * hg, pr: prof.pan, bus: 'W', prio: 1 },
      { s: 'nW', ft: 'bandpass', f0: 2200 * Pbr, f1: r1, sw: 0.07 * ts, q: 4.5, a: 0.004 * ts, h: 0.012 * ts, d: 0.085 * ts, g: 0.13 * air * prof.bright * hg, dly: 0.008, pan: rand(-1, 1) * 0.28, bus: 'D', prio: 2 },
      { s: 'tri', f0: ringF, f1: ringF * 0.94, sw: RD, a: 0.002, h: 0, d: RD, g: 0.055 * air * hg, pan: -0.18, bus: 'W', prio: 2 },
      { s: 'sine', f0: r2, f1: r2 * 0.98, sw: RD * 0.55, a: 0.001, h: 0, d: RD * 0.55, g: 0.022 * air * hg, pan: 0.22, bus: 'W', prio: 2 },
      { s: 'nP', ft: 'lowpass', f0: 420 * P, f1: 150 * P, sw: ts * 0.55, q: 0.7, a: 0.018 * ts, h: 0.020 * ts, d: 0.140 * ts, g: 0.16 * body * hg, bus: 'I', prio: 1 },
      { s: 'nW', ft: 'highpass', f0: 3600 * Math.min(P, 1.4), sw: 0.01, q: 0.7, a: 0.001, h: 0.002, d: 0.018, g: 0.08 * air * hg, pan: rand(-1, 1) * 0.20, bus: 'D', prio: 2 },
    ];
    const ed = prof.dur, eg = prof.gain;
    if (step === 0) L.push({ s: 'sine', f0: 260 * P, f1: 180 * P, sw: 0.14, a: 0.015, h: 0, d: 0.15 * ed, g: 0.07 * body * eg, bus: 'D', prio: 2 });
    else if (step === 1) {
      L.push({ s: 'nW', ft: 'bandpass', f0: 4800 * P, f1: 2200 * P, sw: 0.042, q: 7.0, a: 0.001, h: 0.004, d: 0.042 * ed, g: 0.10 * air * eg, dly: 0.006, pan: 0.10, bus: 'D', prio: 2 });
      L.push({ s: 'sine', f0: 110 * P, f1: 70 * P, sw: 0.035, a: 0.001, h: 0, d: 0.035 * ed, g: 0.10 * body * eg, dly: 0.006, bus: 'I', prio: 1 });
    } else if (step === 2) {
      L.push({ s: 'tri', f0: 480 * P, f1: 1100 * P, sw: 0.14 * ed, a: 0.022 * ed, h: 0.020 * ed, d: 0.130 * ed, g: 0.085 * air * eg, bus: 'W', prio: 2 });
      L.push({ s: 'sine', f0: 88 * P, f1: 48 * P, sw: 0.13 * ed, a: 0.002, h: 0.010 * ed, d: 0.140 * ed, g: 0.24 * body * eg, dly: 0.025, bus: 'I', prio: 1 });
    } else {
      L.push({ s: 'sine', f0: 115 * P, f1: 44 * P, sw: 0.18 * ed, a: 0.002, h: 0.010 * ed, d: 0.240 * ed, g: 0.28 * body * eg, bus: 'I', prio: 0 });
      L.push({ s: 'nP', ft: 'lowpass', f0: 1400, f1: 180, sw: 0.28 * ed, q: 0.7, a: 0.025 * ed, h: 0.030 * ed, d: 0.260 * ed, g: 0.20 * air * eg, pan: -0.10, bus: 'I', prio: 1 });
      L.push({ s: 'nP', ft: 'bandpass', f0: 2800, f1: 1100, sw: 0.25 * ed, q: 1.2, a: 0.020 * ed, h: 0.015 * ed, d: 0.250 * ed, g: 0.08 * air * eg, dly: 0.09, pan: 0.15, bus: 'W', prio: 2 });
      L.push({ s: 'nP', ft: 'bandpass', f0: 1500, f1: 4200, sw: 0.19 * ed, q: 1.0, a: 0.010 * ed, h: 0.030 * ed, d: 0.190 * ed, g: 0.14 * air * eg, dly: 0.11, pan: 0.20, bus: 'W', prio: 2 });
    }
    // 真实刀风采样：刀切破空（按侠客/段数变调）+ 衣袂 + 重段抽刃
    smp('swing_slice', { gain: 0.50 * prof.gain, pitch: P * (step === 3 ? 0.80 : step === 2 ? 1.12 : 1.04), pr: 0.05, pan: isFoe ? 0 : prof.pan, bus: 'W', dur: step === 3 ? 0.42 : 0.30, fade: 0.10 });
    if (step === 3) smp('swing_slice', { gain: 0.44, pitch: P * 0.70, dly: 0.055, pan: -0.16, bus: 'W', dur: 0.5, fade: 0.14 });
    if (step >= 1 && !isFoe) smp('cloth', { gain: 0.34, pitch: 1.05 + 0.08 * step, pr: 0.06, dly: 0.01, pan: -prof.pan, bus: 'W', dur: 0.22, fade: 0.08 });
    // 真实挥砍破风（OGA swishes / melee）：轻段轻 swish、重段重挥 + 剑鸣
    {
      const swKey = step === 3 ? 'melee_heavy' : (step === 2 ? 'swish_heavy' : 'swish_light');
      smp(swKey, { gain: (step === 3 ? 0.8 : 0.62) * prof.gain, pitch: P * (step === 3 ? 0.78 : step === 2 ? 1.06 : 1.0), pr: 0.05, pan: isFoe ? 0 : prof.pan, bus: 'W', dur: step === 3 ? 0.55 : 0.24, fade: 0.08 });
      if (step === 2 || step === 3) smp('swing_shing', { gain: (step === 3 ? 0.44 : 0.32) * prof.gain, pitch: P * (step === 3 ? 0.86 : 1.02), pr: 0.05, dly: 0.02, pan: 0.14, bus: 'D', dur: 0.45, fade: 0.2 });
    }
    playLayers(L);
  };

  A.counter = function () {
    if (!ready()) return; A._pm = 1.15;
    const j = 1 + (Math.random() * 2 - 1) * 0.02;
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 600 * j, f1: 3800 * j, sw: 0.10, q: 1.1, a: 0.006, h: 0.010, d: 0.095, g: 0.28, pan: -0.10, bus: 'W' },
      { s: 'nP', ft: 'bandpass', f0: 900 * j, f1: 7200 * j, sw: 0.14, q: 2.2, a: 0.005, h: 0.018, d: 0.140, g: 0.34, dly: 0.038, pan: 0.12, bus: 'D' },
      { s: 'nW', ft: 'bandpass', f0: 2200 * j, f1: 8200 * j, sw: 0.10, q: 5.5, a: 0.002, h: 0.008, d: 0.100, g: 0.20, dly: 0.055, pan: -0.25, bus: 'D', prio: 2 },
      { s: 'tri', f0: 3920 * j, f1: 3550 * j, sw: 0.22, a: 0.002, h: 0, d: 0.230, g: 0.075, dly: 0.070, pan: -0.15, bus: 'W' },
      { s: 'sine', f0: 5400 * j, f1: 5050 * j, sw: 0.15, a: 0.002, h: 0, d: 0.160, g: 0.045, dly: 0.115, pan: 0.20, bus: 'W' },
      { s: 'nW', ft: 'bandpass', f0: 5200, f1: 2600, sw: 0.07, q: 8.0, a: 0.001, h: 0.004, d: 0.070, g: 0.11, dly: 0.095, pan: 0.18, bus: 'D' },
      { s: 'sine', f0: 135 * j, f1: 48 * j, sw: 0.18, a: 0.003, h: 0.020, d: 0.220, g: 0.46, dly: 0.055, bus: 'I', prio: 0 },
      { s: 'nP', ft: 'lowpass', f0: 260, f1: 950, sw: 0.20, q: 0.8, a: 0.035, h: 0, d: 0.200, g: 0.16, dly: 0.040, bus: 'D' },
    ]);
    smp('swing_slice', { gain: 0.72, pitch: 1.24, pr: 0.04, dly: 0.02, pan: -0.1, bus: 'W', dur: 0.34, fade: 0.1 });
    smp('draw_knife', { gain: 1.05, pitch: 1.22, pr: 0.05, dly: 0.03, pan: 0.16, bus: 'W', dur: 0.24, fade: 0.08 });
    smp('hit_metal_l', { gain: 0.58, pitch: 1.16, pr: 0.05, dly: 0.052, pan: -0.12, bus: 'D' });
    smp('hit_punch_m', { gain: 0.55, dly: 0.052, bus: 'I' });
    smp('unsheathe', { gain: 0.85, pitch: 1.05, pr: 0.04, dly: 0.012, pan: 0.12, bus: 'W', dur: 0.3, fade: 0.1 });
    smp('clash', { gain: 0.55, pitch: 1.14, pr: 0.04, dly: 0.05, pan: -0.14, bus: 'D', dur: 0.45, fade: 0.18 });
  };

  A.slashBig = function () {
    if (!ready()) return; A._pm = 1.25;
    const j = 1 + (Math.random() * 2 - 1) * 0.015;
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 180 * j, f1: 2600 * j, sw: 0.44, q: 0.75, a: 0.055, h: 0.050, d: 0.380, g: 0.38, bus: 'W', prio: 0 },
      { s: 'nW', ft: 'bandpass', f0: 1800 * j, f1: 6200 * j, sw: 0.30, q: 3.8, a: 0.028, h: 0.030, d: 0.260, g: 0.16, dly: 0.025, pan: 0.15, bus: 'D', prio: 2 },
      { s: 'nP', ft: 'bandpass', f0: 5200, f1: 1500, sw: 0.44, q: 3.0, a: 0.040, h: 0.020, d: 0.420, g: 0.12, dly: 0.150, pan: -0.20, bus: 'W', prio: 2 },
      { s: 'sine', f0: 92 * j, f1: 38 * j, sw: 0.30, a: 0.008, h: 0.030, d: 0.420, g: 0.48, dly: 0.020, bus: 'I', prio: 0 },
      { s: 'saw', f0: 82 * j, f1: 45 * j, sw: 0.34, ft: 'lowpass', fc: 420, fq: 1.4, a: 0.040, h: 0.020, d: 0.350, g: 0.12, dly: 0.025, bus: 'I', prio: 2 },
      { s: 'tri', f0: 1850 * j, f1: 1450 * j, sw: 0.38, a: 0.006, h: 0, d: 0.380, g: 0.045, pan: -0.12, bus: 'W', prio: 2 },
      { s: 'sine', f0: 5070 * j, f1: 4940 * j, sw: 0.20, a: 0.002, h: 0, d: 0.200, g: 0.02, dly: 0.030, pan: 0.18, bus: 'W', prio: 2 },
      { s: 'nP', ft: 'lowpass', f0: 240 * j, f1: 110 * j, sw: 0.22, q: 0.7, a: 0.050, h: 0, d: 0.220, g: 0.18, dly: 0.030, pan: -0.10, bus: 'D', prio: 2 },
    ]);
    smp('swing_slice', { gain: 0.92, pitch: 0.68 * j, pr: 0.04, bus: 'W', dur: 0.52, fade: 0.16 });
    smp('melee_heavy', { gain: 0.8, pitch: 0.84, pr: 0.04, bus: 'W', dur: 0.55, fade: 0.14 });
    smp('boom_sub', { gain: 0.5, bus: 'P', dly: 0.02, dur: 0.5, fade: 0.2 });
    smp('cloth', { gain: 0.55, pitch: 0.82, pr: 0.05, pan: -0.12, bus: 'W', dur: 0.34, fade: 0.12 });
    smp('hit_soft_m', { gain: 0.5, pitch: 0.9, dly: 0.02, bus: 'I' });
  };

  A.heavySwing = function () {
    if (!ready()) return; A._pm = 1.2;
    const j = 1 + (Math.random() * 2 - 1) * 0.02;
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 240 * j, f1: 1500 * j, sw: 0.32, q: 0.9, a: 0.045, h: 0.030, d: 0.260, g: 0.30, bus: 'W' },
      { s: 'nW', ft: 'bandpass', f0: 1200 * j, f1: 4200 * j, sw: 0.20, q: 2.5, a: 0.020, h: 0.020, d: 0.180, g: 0.10, dly: 0.090, pan: 0.20, bus: 'D', prio: 2 },
      { s: 'sine', f0: 92 * j, f1: 48 * j, sw: 0.24, a: 0.010, h: 0.020, d: 0.240, g: 0.24, bus: 'I' },
      { s: 'saw', f0: 62 * j, f1: 38 * j, sw: 0.24, ft: 'lowpass', fc: 380, fq: 1.2, a: 0.025, h: 0.025, d: 0.220, g: 0.08, bus: 'D', prio: 2 },
      { s: 'nP', ft: 'lowpass', f0: 160, f1: 520, sw: 0.18, q: 0.7, a: 0.040, h: 0, d: 0.180, g: 0.16, bus: 'D', prio: 2 },
    ]);
    smp('swing_slice', { gain: 0.62, pitch: 0.72 * j, pr: 0.05, bus: 'W', dur: 0.46, fade: 0.14 });
    smp('cloth', { gain: 0.55, pitch: 0.86, pr: 0.05, bus: 'W', dur: 0.3, fade: 0.1 });
  };

  A.dash = function () {
    if (!ready()) return; A._pm = 2.2;
    const j = 1 + (Math.random() * 2 - 1) * 0.03;
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 480 * j, f1: 2700 * j, sw: 0.12, q: 1.2, a: 0.010, h: 0.015, d: 0.110, g: 0.26, pan: -0.22, bus: 'W' },
      { s: 'nP', ft: 'bandpass', f0: 3600 * j, f1: 680 * j, sw: 0.24, q: 1.5, a: 0.025, h: 0.010, d: 0.240, g: 0.22, dly: 0.020, pan: 0.25, bus: 'W' },
      { s: 'nW', ft: 'highpass', f0: 5200, sw: 0.01, q: 0.7, a: 0.001, h: 0, d: 0.040, g: 0.12, pan: 0.10, bus: 'D' },
      { s: 'nP', ft: 'lowpass', f0: 170, f1: 460, sw: 0.14, q: 0.7, a: 0.030, h: 0, d: 0.140, g: 0.14, bus: 'D' },
      { s: 'sine', f0: 2400 * j, f1: 1200 * j, sw: 0.10, a: 0.004, h: 0, d: 0.100, g: 0.025, pan: 0.15, bus: 'W', prio: 2 },
    ]);
    smp('cloth', { gain: 0.52, pitch: 1.1 * j, pr: 0.07, pan: -0.18, bus: 'W', dur: 0.26, fade: 0.09 });
    smp('swing_slice', { gain: 0.36, pitch: 1.34 * j, pr: 0.06, pan: 0.12, bus: 'W', dur: 0.24, fade: 0.09 });
  };// ============ 命中 / 暴墨 / 连斩 ============
  function hitCore(crit, heavy) {
    const P = crit ? 1 + rand(-0.02, 0.02) : 1 + rand(-0.04, 0.04);
    const L = [
      { s: 'sine', f0: (crit ? 185 : 155) * P, f1: (crit ? 72 : 58) * P, sw: 0.055, a: 0.0015, h: 0.008, d: crit ? 0.120 : 0.105, g: crit ? 0.40 : 0.36, bus: 'I', prio: 0 },
      { s: 'tri', f0: 82 * P, f1: 46 * P, sw: 0.070, a: 0.002, h: 0.005, d: 0.090, g: crit ? 0.16 : 0.18, bus: 'I', prio: 1 },
      { s: 'nP', ft: 'bandpass', f0: 520 * P, f1: 170 * P, sw: 0.070, q: 1.4, a: 0.001, h: 0.006, d: 0.070, g: 0.28, pr: 0.08, bus: 'I', prio: 0 },
      { s: 'nW', ft: 'highpass', f0: 3000 * P, sw: 0.018, q: 0.7, a: 0.0003, h: 0.0008, d: 0.017, g: crit ? 0.34 : 0.27, pr: 0.18, bus: 'D', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 1700 * P, f1: 380 * P, sw: 0.080, q: 1.0, a: 0.002, h: 0.006, d: 0.078, g: 0.22, dly: 0.004, pr: 0.16, bus: 'D', prio: 1 },
      { s: 'nP', ft: 'bandpass', f0: 680 * P, f1: 190 * P, sw: 0.100, q: 2.8, a: 0.003, h: 0.008, d: 0.095, g: 0.15, dly: 0.016, pr: 0.16, bus: 'D', prio: 1 },
      { s: 'nW', ft: 'bandpass', f0: 4200 * P, f1: 1200 * P, sw: 0.100, q: 0.8, a: 0.004, h: 0, d: 0.110, g: 0.06, dly: 0.028, pr: 0.12, bus: 'W', prio: 2 },
    ];
    if (crit) {
      L.push({ s: 'tri', f0: 1760, f1: 2350, sw: 0.05, a: 0.002, h: 0, d: 0.130, g: 0.09, dly: 0.002, pan: 0.10, bus: 'W', prio: 1 });
      L.push({ s: 'sine', f0: 3520, f1: 4700, sw: 0.04, a: 0.001, h: 0, d: 0.080, g: 0.035, dly: 0.008, pan: -0.10, bus: 'W', prio: 2 });
      L.push({ s: 'nW', ft: 'bandpass', f0: 5200, f1: 8200, sw: 0.055, q: 3.0, a: 0.0005, h: 0.003, d: 0.055, g: 0.10, pr: 0.22, bus: 'D', prio: 1 });
    }
    if (heavy) {
      L[0].g *= 1.12; L[0].d += 0.040; L[3].g *= 1.12;
      L.push({ s: 'sine', f0: 100, f1: 34, sw: 0.16, a: 0.001, h: 0.012, d: 0.170, g: 0.28, bus: 'I', prio: 0 });
      L.push({ s: 'nP', ft: 'lowpass', f0: 2000, f1: 110, sw: 0.18, q: 0.6, a: 0.002, h: 0.010, d: 0.180, g: 0.18, bus: 'D', prio: 1 });
      L.push({ s: 'nP', ft: 'bandpass', f0: 900, f1: 160, sw: 0.15, q: 1.6, a: 0.005, h: 0.010, d: 0.150, g: 0.14, dly: 0.022, pan: 0.10, bus: 'D', prio: 1 });
    }
    // 低频冲拳（clean sub：0.045s 内落到 58~66Hz 并保持，干净下潜不被饱和削平）
    L.push({ s: 'sine', f0: crit ? 152 : 140, f1: 64, sw: 0.042, a: 0.0008, h: 0.028, d: 0.155, g: heavy ? 0.105 : (crit ? 0.082 : 0.072), bus: 'P', prio: 0 });
    L.push({ s: 'sine', f0: 66, f1: 55, sw: 0.085, a: 0.002, h: 0.035, d: 0.14, g: heavy ? 0.062 : 0.046, dly: 0.006, bus: 'P', prio: 0 });
    return L;
  }
  function playHitEcho(absT, k, crit) {
    const P = Math.pow(1.06, k - 1), gm = [0, 0.72, 0.56, 0.44][k] || 0.44, pan = (k % 2 ? 1 : -1) * (0.18 + 0.04 * k), dly = Math.max(0, absT - now());
    const L = [
      { s: 'nW', ft: 'highpass', f0: 2800 * P, sw: 0.02, q: 0.7, a: 0.0007, h: 0.002, d: 0.028, g: 0.20 * gm, pan, dly, bus: 'D', prio: 1 },
      { s: 'nP', ft: 'bandpass', f0: 1700 * P, f1: 380 * P, sw: 0.080, q: 1.0, a: 0.002, h: 0.006, d: 0.078, g: 0.22 * gm, dly: dly + 0.004, pan, bus: 'D', prio: 1 },
      { s: 'nP', ft: 'bandpass', f0: 680 * P, f1: 190 * P, sw: 0.100, q: 2.8, a: 0.003, h: 0.008, d: 0.095, g: 0.15 * gm, dly: dly + 0.016, pan: -pan, bus: 'D', prio: 2 },
      { s: 'nW', ft: 'bandpass', f0: 4200 * P, f1: 1200 * P, sw: 0.100, q: 0.8, a: 0.004, h: 0, d: 0.110, g: 0.06 * gm, dly: dly + 0.028, pan, bus: 'W', prio: 2 },
    ];
    if (crit) L.push({ s: 'tri', f0: 1760 * P, f1: 2350 * P, sw: 0.05, a: 0.002, h: 0, d: 0.120, g: 0.06, dly: dly + 0.010, pan, bus: 'W', prio: 2 });
    playLayers(L, { gain: 3.8 });
  }
  function playCrowdRip(absT, count) {
    const dly = Math.max(0, absT - now()), g = Math.min(0.25, 0.10 + 0.015 * Math.min(count, 10));
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 3600, f1: 900, sw: 0.11, q: 1.0, a: 0.004, h: 0.008, d: 0.110, g, dly, bus: 'W', prio: 1 },
      { s: 'nW', ft: 'highpass', f0: 4200, a: 0.001, h: 0, d: 0.070, g: 0.05, dly, bus: 'D', prio: 2 },
    ], { gain: 3.6 });
  }
  // 命中：多目标 34ms 批处理 → 主击 + 3 个回声 + 群体撕裂（不再丢弃同帧命中）
  A.hit = function (crit, opts) {
    if (!ready()) return; opts = opts || {};
    const t = now(), b = A._hitBatch;
    const heavy = !!(opts.heavy || opts.source === 'counter' || opts.source === 'ult' || opts.source === 'slam');
    if (t - b.t0 > 0.034 || b.count === 0) {
      b.t0 = t; b.count = 1; b.crit = crit ? 1 : 0; b.heavy = heavy;
      playLayers(hitCore(!!crit, heavy), { gain: 3.8 });
      smpHit(!!crit, heavy, 0, 1, 0);
    } else {
      b.count++; if (crit) b.crit++;
      // 轻击开启的批次里若混入重击（震地/反击/大招），补一记独立的重音头，避免被轻击吞掉
      if (heavy && !b.heavy) { b.heavy = true; smpHit(true, true, Math.max(0, b.t0 - now()) + 0.004, 0.82, 0.05); }
      const eDly = Math.max(0, b.t0 - now()) + (b.count - 1) * 0.010;
      if (b.count <= 4) { playHitEcho(b.t0 + (b.count - 1) * 0.010, b.count, !!crit); smpHit(!!crit, false, eDly, [0, 0.72, 0.56, 0.44][b.count] || 0.44, (b.count % 2 ? 1 : -1) * 0.2); }
      else if (b.count === 6 || b.count === 10) {
        playCrowdRip(b.t0 + 0.036, b.count);
        const cDly = Math.max(0, b.t0 - now()) + 0.036;
        smp('hit_glass_m', { gain: 0.44, pitch: 1.08, pr: 0.06, dly: cDly, pan: 0.22, bus: 'D' });
        smp('hit_soft_m', { gain: 0.5, pitch: 0.94, pr: 0.05, dly: cDly - 0.004, pan: -0.2, bus: 'I' });
      }
    }
    A._lastHitAt = t;
  };
  A.hitHeavy = function (crit, opts) { A.hit(crit, Object.assign({}, opts || {}, { heavy: true })); };

  // 击杀：五声梯连斩 + 42ms 队列；与命中同帧时省略湿层，避免暴墨叠加发糊
  A.kill = function (combo) {
    if (!ready()) return; A._pm = 2.4;
    const t = now(), K = A._kill;
    let idx;
    if (combo !== undefined && combo > 0) idx = combo - 1;
    else { if (t - K.last > 1.8) K.n = 0; idx = K.n; K.n++; }
    K.last = t;
    let qt = Math.max(t, K.nextAt); if (qt - t > 0.45) qt = t + 0.45;
    K.nextAt = qt + 0.042;
    const q = Math.round((qt - t) / 0.042), qf = Math.max(0.72, 1 - 0.04 * q), bd = Math.max(0, qt - t);
    const semis = [12, 14, 16, 19, 21, 24, 26, 28], fch = 293.66 * Math.pow(2, semis[idx % 8] / 12);
    const P = 1 + rand(-0.03, 0.03), skipWet = (t - A._lastHitAt) < 0.045;
    const full = q < 3, L = [];
    if (full) {
      L.push({ s: 'sine', f0: 130 * P, f1: 32 * P, sw: 0.17, a: 0.002, h: 0.015, d: 0.260, g: 0.44 * qf, dly: bd, bus: 'I', prio: 0 });
      if (q < 2) L.push({ s: 'tri', f0: 62 * P, f1: 30 * P, sw: 0.15, a: 0.005, h: 0.025, d: 0.300, g: 0.20 * qf, dly: bd, bus: 'I', prio: 1 });
      L.push({ s: 'nP', ft: 'bandpass', f0: 560 * P, f1: 120 * P, sw: 0.24, q: 1.8, a: 0.001, h: 0.010, d: 0.240, g: 0.32 * qf, dly: bd, pr: 0.06, bus: 'I', prio: 0 });
      if (!skipWet) {
        L.push({ s: 'nW', ft: 'lowpass', f0: 2600 * P, f1: 140, sw: 0.26, q: 0.7, a: 0.001, h: 0.010, d: 0.260, g: 0.22 * qf, dly: bd, bus: 'D', prio: 1 });
        L.push({ s: 'nP', ft: 'bandpass', f0: 1100 * P, f1: 260 * P, sw: 0.16, q: 1.5, a: 0.004, h: 0.008, d: 0.160, g: 0.18 * qf, dly: bd + 0.018, pr: 0.18, bus: 'D', prio: 1 });
        L.push({ s: 'nW', ft: 'bandpass', f0: 3000 * P, f1: 900 * P, sw: 0.13, q: 2.2, a: 0.002, h: 0.008, d: 0.130, g: 0.09 * qf, dly: bd + 0.050, pr: 0.22, bus: 'D', prio: 2 });
      }
      L.push({ s: 'nW', ft: 'highpass', f0: 4200, a: 0.001, h: 0, d: 0.080, g: 0.07 * qf, dly: bd + 0.025, pr: 0.2, bus: 'D', prio: 2 });
    } else {
      L.push({ s: 'sine', f0: 130 * P, f1: 32 * P, sw: 0.17, a: 0.002, h: 0.015, d: 0.260, g: 0.44 * qf * 0.45, dly: bd, bus: 'I', prio: 0 });
    }
    // 玉磬清音（连斩五声梯）
    L.push({ s: 'tri', f0: fch, f1: fch * 0.992, sw: 0.04, a: 0.004, h: 0, d: 0.700, g: 0.145 + 0.006 * Math.min(idx, 8), dly: bd + 0.020, pan: rand(-0.15, 0.15), bus: 'W', prio: 0 });
    L.push({ s: 'sine', f0: 2 * fch, f1: 1.98 * fch, sw: 0.035, a: 0.002, h: 0, d: 0.320, g: 0.05 * qf, dly: bd + 0.024, pan: rand(-0.15, 0.15), bus: 'W', prio: 1 });
    L.push({ s: 'nW', ft: 'bandpass', f0: 6800, f1: 9000, sw: 0.16, q: 6.0, a: 0.002, h: 0, d: 0.160, g: 0.05 * qf, dly: bd + 0.020, pr: 0.25, bus: 'W', prio: 2 });
    if (idx % 3 === 2) L.push({ s: 'tri', f0: fch * 1.498, a: 0.004, h: 0, d: 0.520, g: 0.07 * qf, dly: bd + 0.036, pan: rand(-0.1, 0.1), bus: 'W', prio: 2 });
    if (q < 2 && idx > 0 && idx % 5 === 4) L.push({ s: 'sine', f0: 70, f1: 36, sw: 0.22, a: 0.002, h: 0.010, d: 0.280, g: 0.24 * qf, dly: bd, bus: 'I', prio: 1 });
    playLayers(L);
    // 击杀采样层：重闷响 + 湿墨碎裂（与命中同帧时减弱，避免糊）
    if (bd < 0.02) duckRev(qt);
    smp('hit_soft_h', { gain: 0.86 * qf, pitch: 0.94, pr: 0.05, dly: bd, pan: 0.04, bus: 'P', dur: 0.4, fade: 0.12 });
    smp('hit_punch_h', { gain: 0.60 * qf, pitch: 0.9, pr: 0.04, dly: bd, bus: 'P' });
    if (full) smp('hit_punch_m', { gain: 0.42 * qf, pitch: 0.94, pr: 0.05, dly: bd + 0.004, pan: 0.08, bus: 'I' });
    if (!skipWet) {
      smp('hit_glass_m', { gain: 0.46 * qf, pitch: 1.04, pr: 0.06, dly: bd + 0.006, pan: -0.14, bus: 'D', dur: 0.4, fade: 0.15 });
      smp('splat_wet', { gain: 0.6 * qf, pitch: 1.0, pr: 0.06, dly: bd + 0.004, pan: 0.12, bus: 'D', dur: 0.5, fade: 0.18 });
      smp('crunch_bone', { gain: 0.36 * qf, pitch: 0.92, pr: 0.06, dly: bd + 0.002, pan: -0.1, bus: 'D', dur: 0.32, fade: 0.1 });
      smp('hit_plate_m', { gain: 0.42 * qf, pitch: 1.0, pr: 0.05, dly: bd + 0.012, pan: 0.14, bus: 'D', dur: 0.34, fade: 0.1 });
    }
    pluck(12 + semis[idx % 8], 0.08, qt + 0.02, 0.9);
  };// ============ 重击 / 爆破 / 招架 / 受击 ============
  A.slam = function (power) {
    if (!ready()) return; A._pm = 1.25;
    const p = clamp(power === undefined ? 1 : power, 0.2, 2), g = clamp(0.4 + 0.6 * p, 0.55, 1.35), len = 0.82 + 0.22 * Math.min(p, 1.6);
    const j = 1 + rand(-0.015, 0.015);
    const fq0 = 124 * (0.92 + 0.08 * Math.min(p, 1.6)) * j;
    const L = [
      { s: 'sine', f0: fq0, f1: 27, sw: 0.38 * len, a: 0.002, h: 0.020, d: 0.52 * len, g: 0.52 * g, bus: 'I', prio: 0 },
      { s: 'tri', f0: 58 * j, f1: 25, sw: 0.50 * len, a: 0.005, h: 0.030, d: 0.72 * len, g: 0.30 * g, bus: 'I', prio: 0 },
      { s: 'nW', ft: 'lowpass', f0: 2600, f1: 90, sw: 0.48 * len, q: 0.6, a: 0.001, h: 0.025, d: 0.48 * len, g: 0.42 * g, pan: -0.12, bus: 'D', prio: 1 },
      { s: 'nP', ft: 'bandpass', f0: 520, f1: 130, sw: 0.56 * len, q: 1.3, a: 0.008, h: 0.020, d: 0.56 * len, g: 0.26 * g, dly: 0.055, pan: 0.15, bus: 'D', prio: 1 },
      { s: 'nP', ft: 'bandpass', f0: 1400, f1: 420, sw: 0.22, q: 0.9, a: 0.002, h: 0.025, d: 0.22, g: 0.20 * g, dly: 0.015, bus: 'I', prio: 1 },
    ];
    if (p >= 0.7) {
      L.push({ s: 'saw', f0: 68 * j, f1: 34, sw: 0.46 * len, ft: 'lowpass', fc: 320, fq: 1.2, a: 0.010, h: 0.040, d: 0.42 * len, g: 0.12 * g, bus: 'D', prio: 2 });
      L.push({ s: 'nW', ft: 'bandpass', f0: 2400, f1: 700, sw: 0.44, q: 1.1, a: 0.020, h: 0.020, d: 0.42, g: 0.10 * g, dly: 0.11, bus: 'W', prio: 2 });
      for (let k = 0; k < 2; k++) L.push({ s: 'nW', ft: 'highpass', f0: 2000, a: 0.002, h: 0, d: 0.05, g: 0.05 * g, dly: rand(0.14, 0.38), pan: rand(-0.45, 0.45), bus: 'D', prio: 2 });
    }
    if (p >= 1.0) L.push({ s: 'nP', ft: 'lowpass', f0: 120, f1: 55, sw: 0.6 * len, q: 0.8, a: 0.040, h: 0.060, d: 0.50 * len, g: 0.16 * g, dly: 0.040, bus: 'D', prio: 2 });
    const sg = clamp(0.5 + 0.5 * p, 0.62, 1.15);
    duckRev();
    playLayers([
      { s: 'sine', f0: 124, f1: 56, sw: 0.065, a: 0.001, h: 0.045, d: 0.46, g: 0.28 * sg, bus: 'P', prio: 0 },
      { s: 'sine', f0: 64, f1: 47, sw: 0.22, a: 0.003, h: 0.06, d: 0.40, g: 0.14 * sg, dly: 0.012, bus: 'P', prio: 0 },
      { s: 'nW', ft: 'highpass', f0: 2600, sw: 0.02, a: 0.0003, h: 0.001, d: 0.022, g: 0.30 * sg, bus: 'D', prio: 0 },
    ]);
    smp('hit_soft_h', { gain: 0.95 * sg, pitch: 0.82, pr: 0.04, bus: 'P', dur: 0.6, fade: 0.18 });
    smp('hit_punch_h', { gain: 0.72 * sg, pitch: 0.78, pr: 0.04, bus: 'P' });
    smp('hit_plate_h', { gain: 0.62 * sg, pitch: 0.85, pr: 0.05, bus: 'I', dur: 0.48, fade: 0.16 });
    if (p >= 0.9) smp('hit_mining', { gain: 0.44 * sg, pitch: 0.8, pr: 0.05, dly: 0.02, pan: -0.12, bus: 'D', dur: 0.62, fade: 0.2 });
    smp('boom_sub', { gain: 0.82 * sg, pitch: 0.95, pr: 0.03, bus: 'P', dur: 0.68, fade: 0.24, dly: 0.01 });
    smp('break_stone', { gain: (0.42 + 0.25 * clamp(p - 0.5, 0, 1)) * sg, pitch: 0.95, pr: 0.05, dly: 0.025, pan: 0.1, bus: 'D', dur: 0.85, fade: 0.28 });
    playLayers(L);
  };
  A.boom = function () {
    if (!ready()) return;
    const t = now(); let qt = Math.max(t, A._boomNextAt); if (qt - t > 0.2) return; A._boomNextAt = qt + 0.032; A._pm = 1.9;
    const q = Math.round((qt - t) / 0.032), g = Math.pow(0.9, q), dly = Math.max(0, qt - t), j = 1 + rand(-0.03, 0.03);
    playLayers([
      { s: 'sine', f0: 150 * j, f1: 48, sw: 0.15, a: 0.001, h: 0.008, d: 0.22, g: 0.42 * g, dly, bus: 'I', prio: 0 },
      { s: 'nW', ft: 'lowpass', f0: 2200, f1: 160, sw: 0.26, q: 0.7, a: 0.001, h: 0.008, d: 0.26, g: 0.36 * g, dly, bus: 'D', prio: 1 },
      { s: 'nP', ft: 'bandpass', f0: 760, f1: 180, sw: 0.25, q: 1.6, a: 0.003, h: 0.008, d: 0.25, g: 0.22 * g, dly: dly + 0.018, bus: 'D', prio: 1 },
      { s: 'nW', ft: 'highpass', f0: 3800, a: 0.001, h: 0, d: 0.045, g: 0.10 * g, dly, bus: 'D', prio: 2 },
      { s: 'nP', ft: 'bandpass', f0: 2600, f1: 1000, sw: 0.28, q: 2, a: 0.030, h: 0, d: 0.28, g: 0.08 * g, dly, bus: 'W', prio: 2 },
    ]);
    if (dly < 0.02) duckRev(qt);
    smp('hit_punch_h', { gain: 0.78 * g, pitch: 0.86, pr: 0.05, dly, bus: 'P' });
    smp('hit_soft_h', { gain: 0.64 * g, pitch: 0.86, pr: 0.04, dly, bus: 'P', dur: 0.42, fade: 0.14 });
    smp('hit_glass_m', { gain: 0.42 * g, pitch: 0.95, pr: 0.06, dly: dly + 0.012, pan: 0.15, bus: 'D', dur: 0.36, fade: 0.14 });
  };
  A.block = function (broken) {
    if (!ready()) return;
    if (!throttle('block', 35)) return; A._pm = broken ? 1.4 : 2.6;
    if (broken) {
      playLayers([
        { s: 'tri', f0: 560, f1: 150, sw: 0.22, a: 0.001, h: 0, d: 0.300, g: 0.30, bus: 'D', prio: 0 },
        { s: 'nW', ft: 'bandpass', f0: 3600, f1: 650, sw: 0.26, q: 2.5, a: 0.001, h: 0.010, d: 0.260, g: 0.34, bus: 'D', prio: 0 },
        { s: 'nP', ft: 'lowpass', f0: 1100, f1: 130, sw: 0.32, q: 0.6, a: 0.002, h: 0.010, d: 0.320, g: 0.28, bus: 'D', prio: 1 },
        { s: 'sine', f0: 140, f1: 42, sw: 0.24, a: 0.002, h: 0.010, d: 0.320, g: 0.40, bus: 'I', prio: 0 },
        { s: 'sine', f0: 2800, f1: 2400, sw: 0.18, a: 0.001, h: 0, d: 0.180, g: 0.06, dly: 0.020, pan: -0.30, bus: 'W', prio: 2 },
        { s: 'sine', f0: 3600, f1: 3100, sw: 0.15, a: 0.001, h: 0, d: 0.150, g: 0.055, dly: 0.055, pan: 0.25, bus: 'W', prio: 2 },
        { s: 'sine', f0: 4400, f1: 3800, sw: 0.12, a: 0.001, h: 0, d: 0.120, g: 0.05, dly: 0.095, pan: 0.40, bus: 'W', prio: 2 },
        { s: 'nW', ft: 'highpass', f0: 4500, a: 0.001, h: 0, d: 0.090, g: 0.20, bus: 'D', prio: 2 },
      ]);
      smp('hit_metal_h', { gain: 0.88, pitch: 0.95, pr: 0.04, bus: 'D' });
      smp('clash', { gain: 0.9, pitch: 0.84, pr: 0.04, bus: 'D', dur: 0.6, fade: 0.22 });
      smp('crack_wood', { gain: 0.5, pitch: 1.05, pr: 0.05, dly: 0.012, pan: 0.12, bus: 'D', dur: 0.4, fade: 0.14 });
      smp('hit_glass_m', { gain: 0.58, pitch: 0.9, pr: 0.05, dly: 0.02, pan: 0.15, bus: 'D', dur: 0.42, fade: 0.16 });
      smp('hit_plate_h', { gain: 0.62, pitch: 1.05, pr: 0.04, dly: 0.004, bus: 'I', dur: 0.42, fade: 0.12 });
      smp('hit_punch_m', { gain: 0.5, pitch: 0.95, dly: 0.004, bus: 'I' });
    } else {
      playLayers([
        { s: 'tri', f0: 1500, f1: 900, sw: 0.11, a: 0.001, h: 0, d: 0.120, g: 0.14, bus: 'W', prio: 0 },
        { s: 'sine', f0: 2520, f1: 2050, sw: 0.15, a: 0.001, h: 0, d: 0.160, g: 0.10, bus: 'W', prio: 0 },
        { s: 'sine', f0: 3370, f1: 2980, sw: 0.12, a: 0.001, h: 0, d: 0.130, g: 0.06, bus: 'W', prio: 1 },
        { s: 'nW', ft: 'bandpass', f0: 5800, f1: 2200, sw: 0.12, q: 7, a: 0.001, h: 0.004, d: 0.130, g: 0.24, bus: 'D', prio: 0 },
        { s: 'nW', ft: 'bandpass', f0: 3400, f1: 1400, sw: 0.18, q: 8, a: 0.008, h: 0.006, d: 0.180, g: 0.12, dly: 0.018, bus: 'D', prio: 1 },
        { s: 'sine', f0: 160, f1: 70, sw: 0.09, a: 0.001, h: 0, d: 0.090, g: 0.20, bus: 'I', prio: 0 },
        { s: 'nP', ft: 'lowpass', f0: 800, f1: 200, sw: 0.10, q: 0.7, a: 0.002, h: 0, d: 0.100, g: 0.12, bus: 'D', prio: 1 },
      ]);
      smp('hit_metal_l', { gain: 0.82, pitch: 1.0, pr: 0.07, bus: 'D' });
      smp('clash', { gain: 0.78, pitch: 1.06, pr: 0.05, bus: 'D', dur: 0.45, fade: 0.18 });
      smp('hit_metal_m', { gain: 0.5, pitch: 1.16, pr: 0.05, dly: 0.004, pan: -0.12, bus: 'W' });
      smp('hit_punch_m', { gain: 0.34, pitch: 1.02, bus: 'I' });
    }
  };
  A.hurt = function () {
    if (!ready() || !throttle('hurt', 80)) return; A._pm = 2.0;
    playLayers([
      { s: 'sine', f0: 130, f1: 40, sw: 0.15, a: 0.002, h: 0.008, d: 0.180, g: 0.36, bus: 'I', prio: 0 },
      { s: 'saw', f0: 175, f1: 60, sw: 0.14, ft: 'lowpass', fc: 720, fq: 1.5, a: 0.004, h: 0.010, d: 0.200, g: 0.16, bus: 'D', prio: 1 },
      { s: 'nW', ft: 'lowpass', f0: 1600, f1: 220, sw: 0.16, q: 0.7, a: 0.002, h: 0.010, d: 0.160, g: 0.28, bus: 'D', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 700, f1: 180, sw: 0.15, q: 2.6, a: 0.005, h: 0.008, d: 0.150, g: 0.20, dly: 0.015, bus: 'D', prio: 1 },
      { s: 'nW', ft: 'highpass', f0: 3800, a: 0.001, h: 0, d: 0.040, g: 0.10, bus: 'D', prio: 2 },
      { s: 'tri', f0: 196, f1: 90, sw: 0.18, a: 0.006, h: 0, d: 0.220, g: 0.07, bus: 'W', prio: 2 },
    ]);
    duckRev();
    smp('hit_soft_h', { gain: 0.8, pitch: 0.9, pr: 0.04, bus: 'P', dur: 0.38, fade: 0.12 });
    smp('hit_punch_m', { gain: 0.6, pitch: 0.88, pr: 0.05, bus: 'I' });
    smp('cloth', { gain: 0.42, pitch: 0.9, pr: 0.06, pan: -0.15, bus: 'W', dur: 0.24, fade: 0.09 });
  };
  A.shadowBurst = function () {
    if (!ready()) return; A._pm = 1.7;
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 300, f1: 1900, sw: 0.20, q: 1.3, a: 0.040, h: 0.020, d: 0.200, g: 0.24, pan: -0.10, bus: 'W', prio: 1 },
      { s: 'sine', f0: 116, f1: 38, sw: 0.22, a: 0.002, h: 0.015, d: 0.300, g: 0.48, bus: 'I', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 560, f1: 140, sw: 0.26, q: 3.0, a: 0.002, h: 0.012, d: 0.260, g: 0.32, dly: 0.015, pan: 0.08, bus: 'I', prio: 0 },
      { s: 'nW', ft: 'lowpass', f0: 1900, f1: 150, sw: 0.28, q: 0.7, a: 0.002, h: 0.010, d: 0.280, g: 0.24, bus: 'D', prio: 1 },
      { s: 'nW', ft: 'highpass', f0: 3600, a: 0.001, h: 0, d: 0.070, g: 0.10, dly: 0.020, pan: 0.20, bus: 'D', prio: 2 },
      { s: 'nW', ft: 'bandpass', f0: 2800, f1: 6200, sw: 0.16, q: 3.2, a: 0.002, h: 0, d: 0.160, g: 0.10, dly: 0.020, pan: -0.20, bus: 'W', prio: 2 },
    ]);
    smp('hit_soft_h', { gain: 0.74, pitch: 0.95, pr: 0.05, bus: 'P', dur: 0.38, fade: 0.12 });
    smp('hit_glass_l', { gain: 0.42, pitch: 0.86, pr: 0.06, dly: 0.01, pan: 0.15, bus: 'D', dur: 0.36, fade: 0.14 });
    smp('cloth', { gain: 0.4, pitch: 0.92, pr: 0.06, bus: 'W', dur: 0.26, fade: 0.1 });
  };

  // ============ 敌方 / 世界 / 界面 ============
  A.shoot = function () {
    if (!ready() || !throttle('shoot', 24)) return; A._pm = 2.5;
    const j = 1 + rand(-0.04, 0.04);
    playLayers([
      { s: 'nW', ft: 'bandpass', f0: 2600 * j, f1: 750 * j, sw: 0.09, q: 2.5, a: 0.0015, h: 0.005, d: 0.090, g: 0.13, pr: 0.35, bus: 'D', prio: 0 },
      { s: 'nW', ft: 'bandpass', f0: 5200 * j, f1: 3200 * j, sw: 0.07, q: 6.0, a: 0.001, h: 0.002, d: 0.070, g: 0.05, dly: 0.010, pr: 0.35, bus: 'D', prio: 1 },
      { s: 'tri', f0: 760 * j, f1: 260 * j, sw: 0.08, a: 0.002, h: 0, d: 0.080, g: 0.055, pr: 0.3, bus: 'D', prio: 2 },
      { s: 'sine', f0: 180 * j, f1: 70 * j, sw: 0.07, a: 0.001, h: 0, d: 0.070, g: 0.06, pr: 0.2, bus: 'D', prio: 2 },
    ]);
  };
  A.telegraph = function () {
    if (!ready() || !throttle('telegraph', 55)) return; A._pm = 1.7;
    const t = now(), gm = (t - (A._thr._teleGain || -9) < 0.15) ? 0.7 : 1; A._thr._teleGain = t;
    playLayers([
      { s: 'tri', f0: 340, f1: 560, sw: 0.30, a: 0.140, h: 0.020, d: 0.160, g: 0.045 * gm, bus: 'W', prio: 0 },
      { s: 'sine', f0: 180, f1: 230, sw: 0.30, a: 0.140, h: 0.020, d: 0.180, g: 0.035 * gm, bus: 'D', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 1200, f1: 2400, sw: 0.30, q: 2.5, a: 0.150, h: 0.010, d: 0.120, g: 0.03 * gm, bus: 'W', prio: 1 },
      { s: 'nW', ft: 'highpass', f0: 3000, a: 0.001, h: 0, d: 0.018, g: 0.04 * gm, bus: 'D', prio: 2 },
    ]);
  };
  A.web = function () {
    if (!ready() || !throttle('web', 80)) return; A._pm = 1.3;
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 650, f1: 160, sw: 0.22, q: 2.0, a: 0.005, h: 0.008, d: 0.220, g: 0.22, bus: 'D', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 210, f1: 95, sw: 0.30, q: 1.2, a: 0.008, h: 0.010, d: 0.300, g: 0.22, dly: 0.050, bus: 'D', prio: 0 },
      { s: 'saw', f0: 220, f1: 95, sw: 0.20, ft: 'lowpass', fc: 700, fq: 1.8, a: 0.008, h: 0.010, d: 0.220, g: 0.12, bus: 'D', prio: 1 },
      { s: 'sine', f0: 330, f1: 180, sw: 0.20, a: 0.006, h: 0.010, d: 0.280, g: 0.08, bus: 'W', prio: 1 },
      { s: 'nW', ft: 'bandpass', f0: 3800, f1: 1800, sw: 0.12, q: 4.0, a: 0.010, h: 0.005, d: 0.120, g: 0.05, dly: 0.080, bus: 'W', prio: 2 },
    ]);
  };
  A.bossRoar = function () {
    if (!ready() || !throttle('bossRoar', 250)) return; A._pm = 1.15;
    playLayers([
      { s: 'saw', f0: 68, f1: 32, sw: 1.1, ft: 'lowpass', fc: 300, fq: 1.3, a: 0.080, h: 0.100, d: 1.100, g: 0.22, bus: 'I', prio: 0 },
      { s: 'saw', f0: 56, f1: 27, sw: 1.15, ft: 'lowpass', fc: 280, fq: 1.3, a: 0.080, h: 0.100, d: 1.150, g: 0.18, dly: 0.025, bus: 'I', prio: 1 },
      { s: 'saw', f0: 44, f1: 22, sw: 1.20, ft: 'lowpass', fc: 240, fq: 1.3, a: 0.090, h: 0.100, d: 1.200, g: 0.14, dly: 0.055, bus: 'I', prio: 2 },
      { s: 'nP', ft: 'lowpass', f0: 650, f1: 90, sw: 1.20, q: 0.7, a: 0.030, h: 0.080, d: 1.200, g: 0.34, bus: 'D', prio: 0 },
      { s: 'sine', f0: 48, f1: 24, sw: 0.80, a: 0.040, h: 0.120, d: 1.300, g: 0.42, bus: 'I', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 420, f1: 180, sw: 0.90, q: 1.4, a: 0.090, h: 0.080, d: 0.900, g: 0.20, dly: 0.070, bus: 'W', prio: 1 },
      { s: 'nW', ft: 'bandpass', f0: 1800, f1: 600, sw: 0.50, q: 3.0, a: 0.060, h: 0.040, d: 0.500, g: 0.07, dly: 0.120, bus: 'D', prio: 2 },
    ]);
    smp('hit_soft_h', { gain: 0.95, pitch: 0.64, pr: 0.03, bus: 'P', dur: 0.6, fade: 0.25 });
    smp('creak', { gain: 0.85, pitch: 0.52, pr: 0.04, dly: 0.02, pan: -0.15, bus: 'W', dur: 1.0, fade: 0.35 });
    if (A._bossType === 'tiger') { smp('tiger_roar', { gain: 0.86, pitch: 1.0, pr: 0.02, bus: 'W', dur: 1.8, fade: 0.55 }); smp('beast_growl', { gain: 0.5, pitch: 0.8, dly: 0.03, bus: 'W', dur: 1.4, fade: 0.5 }); }
    else { smp('monster_roar', { gain: 0.6, pitch: 0.8, pr: 0.04, bus: 'W', dur: 0.92, fade: 0.3 }); smp('beast_growl', { gain: 0.5, pitch: 0.85, dly: 0.03, pr: 0.03, bus: 'W', dur: 1.4, fade: 0.5 }); }
  };
  A.dragonRoar = function () {
    if (!ready() || !throttle('dragonRoar', 150)) return; A._pm = 1.3;
    playLayers([
      { s: 'saw', f0: 104, f1: 48, sw: 0.80, ft: 'lowpass', fc: 420, fq: 1.5, a: 0.040, h: 0.020, d: 0.800, g: 0.20, bus: 'I', prio: 0 },
      { s: 'saw', f0: 84, f1: 41, sw: 0.85, ft: 'lowpass', fc: 380, fq: 1.5, a: 0.040, h: 0.020, d: 0.850, g: 0.16, dly: 0.018, bus: 'I', prio: 1 },
      { s: 'saw', f0: 132, f1: 58, sw: 0.78, ft: 'lowpass', fc: 480, fq: 1.5, a: 0.040, h: 0.020, d: 0.780, g: 0.10, dly: 0.008, bus: 'I', prio: 2 },
      { s: 'nP', ft: 'lowpass', f0: 850, f1: 120, sw: 1.0, q: 0.7, a: 0.020, h: 0.012, d: 1.000, g: 0.30, bus: 'D', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 700, f1: 250, sw: 0.75, q: 1.2, a: 0.030, h: 0.020, d: 0.750, g: 0.20, bus: 'W', prio: 1 },
      { s: 'sine', f0: 50, f1: 28, sw: 0.60, a: 0.030, h: 0.120, d: 1.100, g: 0.38, bus: 'I', prio: 0 },
      { s: 'nW', ft: 'bandpass', f0: 2400, f1: 800, sw: 0.40, q: 3.0, a: 0.060, h: 0.020, d: 0.400, g: 0.08, dly: 0.060, bus: 'D', prio: 2 },
    ]);
    smp('hit_soft_h', { gain: 0.8, pitch: 0.7, pr: 0.04, bus: 'P', dur: 0.5, fade: 0.2 });
    smp('creak', { gain: 0.8, pitch: 0.6, pr: 0.05, dly: 0.03, pan: 0.15, bus: 'W', dur: 0.95, fade: 0.3 });
    smp('dragon_call', { gain: 0.78, pitch: 0.9, pr: 0.03, bus: 'W', dur: 1.55, fade: 0.5 });
    smp('beast_growl', { gain: 0.42, pitch: 0.72, pr: 0.03, dly: 0.04, bus: 'W', dur: 1.4, fade: 0.5 });
  };
  A.gateOpen = function () {
    if (!ready()) return; A._pm = 1.3;
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 150, f1: 2200, sw: 0.80, q: 1.0, a: 0.320, h: 0.060, d: 0.700, g: 0.30, bus: 'W', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 3200, f1: 900, sw: 0.65, q: 3.2, a: 0.160, h: 0.020, d: 0.650, g: 0.14, dly: 0.160, bus: 'W', prio: 1 },
      { s: 'sine', f0: 184, f1: 118, sw: 0.50, a: 0.200, h: 0.020, d: 0.700, g: 0.10, dly: 0.200, bus: 'D', prio: 1 },
      { s: 'sine', f0: 70, f1: 36, sw: 0.50, a: 0.100, h: 0.040, d: 1.000, g: 0.32, bus: 'I', prio: 0 },
      { s: 'nW', ft: 'highpass', f0: 4200, a: 0.250, h: 0, d: 0.400, g: 0.05, dly: 0.100, bus: 'W', prio: 2 },
    ]);
    smp('creak', { gain: 0.9, pitch: 0.7, pr: 0.04, dly: 0.12, pan: -0.2, bus: 'W', dur: 0.9, fade: 0.3 });
    smp('hit_bell', { gain: 0.5, pitch: 1.25, pr: 0.03, dly: 0.25, pan: 0.15, bus: 'W', dur: 1.4, fade: 0.5 });
    pluck(12, 0.20, now() + 0.16, 2.2); pluck(19, 0.17, now() + 0.32, 2.2); pluck(24, 0.15, now() + 0.48, 2.2);
  };
  A.lotus = function () {
    if (!ready()) return; A._pm = 1.2;
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 380, f1: 3600, sw: 0.40, q: 1.2, a: 0.100, h: 0.030, d: 0.400, g: 0.24, pan: -0.12, bus: 'W', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 5200, f1: 2600, sw: 0.30, q: 5.0, a: 0.050, h: 0.020, d: 0.300, g: 0.10, dly: 0.080, pan: 0.20, bus: 'W', prio: 1 },
      { s: 'sine', f0: 92, f1: 44, sw: 0.26, a: 0.050, h: 0.020, d: 0.400, g: 0.30, bus: 'I', prio: 0 },
      { s: 'nP', ft: 'lowpass', f0: 200, f1: 600, sw: 0.30, q: 0.7, a: 0.060, h: 0, d: 0.300, g: 0.10, bus: 'D', prio: 2 },
      { s: 'tri', f0: mtof(24), a: 0.003, h: 0, d: 0.500, g: 0.08, pan: -0.30, bus: 'W', prio: 1 },
      { s: 'tri', f0: mtof(28), a: 0.003, h: 0, d: 0.500, g: 0.075, dly: 0.080, pan: 0.30, bus: 'W', prio: 1 },
      { s: 'tri', f0: mtof(31), a: 0.003, h: 0, d: 0.500, g: 0.07, dly: 0.160, pan: -0.20, bus: 'W', prio: 1 },
    ]);
    smp('paper_rustle', { gain: 0.55, pitch: 1.15, pr: 0.06, dly: 0.02, pan: 0.12, bus: 'W', dur: 0.34, fade: 0.12 });
    smp('hit_glass_l', { gain: 0.34, pitch: 1.2, pr: 0.05, dly: 0.05, pan: -0.2, bus: 'W', dur: 0.4, fade: 0.16 });
  };
  A.lotusHit = function (k) {
    if (!ready()) return;
    k = k | 0; if (k >= 4) { A.lotusBloom(4); return; } if (k < 1) k = 1; A._pm = 2.2;
    const st = [1, 1.12, 1.26][k - 1];
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 900 * st, f1: 4200 * st, sw: 0.15, q: 2.2, a: 0.002, h: 0.008, d: 0.150, g: 0.22 * st, bus: 'D', prio: 0 },
      { s: 'nW', ft: 'bandpass', f0: 4400, f1: 5600, sw: 0.18, q: 4.5, a: 0.020, h: 0.010, d: 0.200, g: 0.10, dly: 0.030, bus: 'W', prio: 1 },
      { s: 'sine', f0: 152, f1: 58, sw: 0.12, a: 0.002, h: 0.006, d: 0.150, g: 0.30, bus: 'I', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 700, f1: 200, sw: 0.15, q: 2.6, a: 0.004, h: 0.008, d: 0.150, g: 0.18, dly: 0.020, bus: 'D', prio: 1 },
      { s: 'tri', f0: mtof(24 + [0, 2, 4][(k - 1) % 3]), a: 0.003, h: 0, d: 0.550, g: 0.07, pan: (k % 2 ? 0.15 : -0.15), bus: 'W', prio: 1 },
    ]);
    smp('swing_slice', { gain: 0.42, pitch: 1.3 * st, pr: 0.05, pan: (k % 2 ? 0.18 : -0.18), bus: 'W', dur: 0.22, fade: 0.08 });
    smp('hit_glass_l', { gain: 0.3, pitch: 1.18 + 0.08 * k, pr: 0.05, dly: 0.012, pan: (k % 2 ? -0.15 : 0.15), bus: 'D', dur: 0.3, fade: 0.12 });
  };
  A.lotusBloom = function (k, opts) {
    if (!ready()) return;
    k = k | 0; if (k < 1) k = 1; if (k > 4) k = 4;
    const gl = (opts && opts.gain) || 1; A._pm = k < 4 ? 1.2 : 1.7;
    if (k < 4) {
      const p = [1, 1.12, 1.26][k - 1], pan = k % 2 ? 0.18 : -0.18;
      playLayers([
        { s: 'nP', ft: 'bandpass', f0: 420 * p, f1: 3800 * p, sw: 0.26, q: 1.3, a: 0.050, h: 0.030, d: 0.260, g: 0.19 * gl, pan, bus: 'W', prio: 0 },
        { s: 'nW', ft: 'bandpass', f0: 3000 * p, f1: 6800 * p, sw: 0.20, q: 4.5, a: 0.015, h: 0.015, d: 0.200, g: 0.10 * gl, dly: 0.035, pan: -pan, bus: 'D', prio: 1 },
        { s: 'sine', f0: 96 * p, f1: 48 * p, sw: 0.18, a: 0.010, h: 0.015, d: 0.240, g: 0.20 * gl, bus: 'I', prio: 0 },
        { s: 'tri', f0: mtof(12 + [0, 4, 7][k - 1]), a: 0.003, h: 0, d: 0.450, g: 0.06 * gl, bus: 'W', prio: 1 },
        { s: 'nP', ft: 'bandpass', f0: 5200, f1: 2800, sw: 0.30, q: 4.0, a: 0.060, h: 0, d: 0.300, g: 0.05 * gl, dly: 0.070, bus: 'W', prio: 2 },
      ]);
      smp('paper_rustle', { gain: 0.5 * gl, pitch: 1.1 + 0.06 * k, pr: 0.06, pan, bus: 'W', dur: 0.3, fade: 0.12 });
      smp('hit_glass_l', { gain: 0.34 * gl, pitch: 1.1 + 0.07 * k, pr: 0.05, dly: 0.02, pan: -pan, bus: 'W', dur: 0.32, fade: 0.14 });
    } else {
      const L = [
        { s: 'nP', ft: 'bandpass', f0: 500, f1: 6200, sw: 0.52, q: 1.4, a: 0.040, h: 0.050, d: 0.520, g: 0.26 * gl, bus: 'W', prio: 0 },
        { s: 'nP', ft: 'bandpass', f0: 6000, f1: 2800, sw: 0.50, q: 4.5, a: 0.060, h: 0.020, d: 0.500, g: 0.12 * gl, dly: 0.070, pan: 0.20, bus: 'W', prio: 1 },
        { s: 'nP', ft: 'bandpass', f0: 4800, f1: 6400, sw: 0.38, q: 3.5, a: 0.040, h: 0.020, d: 0.380, g: 0.10 * gl, dly: 0.130, pan: -0.20, bus: 'D', prio: 2 },
        { s: 'sine', f0: 92, f1: 42, sw: 0.30, a: 0.005, h: 0.020, d: 0.520, g: 0.36 * gl, bus: 'I', prio: 0 },
        { s: 'nP', ft: 'lowpass', f0: 300, f1: 90, sw: 0.45, q: 0.8, a: 0.010, h: 0, d: 0.450, g: 0.20 * gl, bus: 'I', prio: 1 },
        { s: 'tri', f0: mtof(24), a: 0.003, h: 0, d: 0.800, g: 0.09 * gl, pan: -0.30, bus: 'W', prio: 0 },
        { s: 'tri', f0: mtof(31), a: 0.003, h: 0, d: 0.800, g: 0.08 * gl, dly: 0.070, pan: 0, bus: 'W', prio: 0 },
        { s: 'tri', f0: mtof(36), a: 0.003, h: 0, d: 0.800, g: 0.07 * gl, dly: 0.140, pan: 0.30, bus: 'W', prio: 0 },
      ];
      const pt = [1, 1.12, 1.26, 1.34, 1.42, 1.5];
      for (let i = 0; i < 6; i++) L.push({ s: 'nW', ft: 'highpass', f0: Math.min(9000, 5200 * pt[i]), f1: Math.min(9500, 7600 * pt[i]), sw: 0.06, q: 3, a: 0.001, h: 0, d: 0.060, g: 0.04 * gl, dly: 0.030 + 0.025 * i, pan: (i % 2 ? 0.5 : -0.5), bus: 'D', prio: 2 });
      playLayers(L);
      smp('hit_glass_h', { gain: 0.6 * gl, pitch: 1.05, pr: 0.04, dly: 0.01, pan: -0.15, bus: 'D', dur: 0.6, fade: 0.25 });
      smp('hit_soft_h', { gain: 0.62 * gl, pitch: 0.9, pr: 0.04, bus: 'I', dur: 0.44, fade: 0.16 });
      smp('hit_bell', { gain: 0.42 * gl, pitch: 1.5, pr: 0.03, dly: 0.035, pan: 0.2, bus: 'W', dur: 1.4, fade: 0.5 });
    }
  };
  A.pickup = function (idx) {
    if (!ready()) return;
    const t = now(), P = A._pick;
    if (t - P.last > 0.5) P.seq = 0;
    let qt = Math.max(t, P.nextAt); if (qt - t > 0.12) return; P.nextAt = qt + 0.026; P.last = t; A._pm = 2.2;
    const degree = (((idx | 0) + P.seq++) & 7);
    const ladder = [12, 14, 16, 19, 21, 24, 26, 28], f = mtof(ladder[degree]) * (1 + rand(-0.02, 0.02)), dly = Math.max(0, qt - t), pan = (P.seq % 2 ? 0.25 : -0.25);
    playLayers([
      { s: 'tri', f0: f, f1: f * 0.995, sw: 0.030, a: 0.003, h: 0, d: 0.180, g: 0.065, dly, pan, bus: 'W', prio: 0 },
      { s: 'sine', f0: 2 * f, a: 0.002, h: 0, d: 0.100, g: 0.03, dly, pan, bus: 'W', prio: 1 },
      { s: 'nW', ft: 'highpass', f0: 5000, a: 0.0005, h: 0, d: 0.018, g: 0.025, dly, pan, bus: 'D', prio: 2 },
    ]);
    if (degree === 0 || degree === 4) smp('coins', { gain: 0.28, pitch: 1.2, pr: 0.05, dly, pan, bus: 'W', dur: 0.3, fade: 0.12 });
  };
  A.heal = function () {
    if (!ready() || !throttle('heal', 90)) return; A._pm = 2.0;
    playLayers([
      { s: 'tri', f0: 880, f1: 880, a: 0.003, h: 0, d: 0.500, g: 0.08, pan: -0.15, bus: 'W', prio: 0 },
      { s: 'tri', f0: 1174.66, a: 0.004, h: 0, d: 0.500, g: 0.08, dly: 0.090, pan: 0.15, bus: 'W', prio: 0 },
      { s: 'sine', f0: 1760, a: 0.002, h: 0, d: 0.300, g: 0.022, pan: -0.15, bus: 'W', prio: 2 },
      { s: 'sine', f0: 2349.3, a: 0.002, h: 0, d: 0.300, g: 0.022, dly: 0.090, pan: 0.15, bus: 'W', prio: 2 },
      { s: 'nW', ft: 'highpass', f0: 4500, a: 0.001, h: 0, d: 0.040, g: 0.03, bus: 'D', prio: 2 },
    ]);
    smp('ui_bong', { gain: 0.34, pitch: 1.5, pr: 0.02, dly: 0.01, pan: 0.1, bus: 'W', dur: 0.45, fade: 0.18 });
  };
  A.click = function () {
    if (!ready() || !throttle('click', 20)) return; A._pm = 2.0;
    playLayers([
      { s: 'nW', ft: 'highpass', f0: 2800, sw: 0.015, q: 0.7, a: 0.0005, h: 0, d: 0.015, g: 0.08, bus: 'D', prio: 0 },
      { s: 'tri', f0: 720, f1: 420, sw: 0.040, a: 0.001, h: 0, d: 0.045, g: 0.07, bus: 'D', prio: 0 },
    ]);
    smp('ui_drop', { gain: 0.42, pitch: 1.3, pr: 0.04, bus: 'D', dur: 0.075, fade: 0.035, a: 0.001 });
  };
  A.levelup = function () {
    if (!ready()) return; A._pm = 1.25;
    playLayers([
      { s: 'sine', f0: 72, f1: 38, sw: 0.30, a: 0.004, h: 0.030, d: 0.500, g: 0.30, bus: 'I', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 300, f1: 3200, sw: 0.30, q: 1.0, a: 0.120, h: 0.020, d: 0.400, g: 0.14, bus: 'W', prio: 1 },
      { s: 'tri', f0: mtof(12), a: 0.003, h: 0, d: 0.900, g: 0.07, bus: 'W', prio: 1 },
      { s: 'tri', f0: mtof(19), a: 0.003, h: 0, d: 0.900, g: 0.07, dly: 0.110, bus: 'W', prio: 1 },
      { s: 'tri', f0: mtof(24), a: 0.003, h: 0, d: 0.900, g: 0.07, dly: 0.220, bus: 'W', prio: 1 },
      { s: 'nW', ft: 'highpass', f0: 6000, a: 0.040, h: 0, d: 0.400, g: 0.04, bus: 'W', prio: 2 },
    ]);
    const t = now();
    [[0, 0.22, 0], [4, 0.20, 0.085], [7, 0.20, 0.170], [12, 0.22, 0.255], [16, 0.18, 0.340]].forEach(([s, g, d]) => pluck(s, g, t + d, 1.6));
    smp('hit_bell', { gain: 0.5, pitch: 1.6, pr: 0.02, dly: 0.01, pan: -0.1, bus: 'W', dur: 1.5, fade: 0.55 });
    smp('paper_rustle', { gain: 0.5, pitch: 1.12, pr: 0.05, dly: 0.02, pan: 0.15, bus: 'W', dur: 0.36, fade: 0.14 });
  };
  A.banner = function () {
    if (!ready()) return; A._pm = 1.25;
    playLayers([
      { s: 'sine', f0: 84, f1: 38, sw: 0.50, a: 0.003, h: 0.030, d: 0.800, g: 0.34, bus: 'I', prio: 0 },
      { s: 'nP', ft: 'lowpass', f0: 700, f1: 100, sw: 0.50, q: 0.7, a: 0.005, h: 0.020, d: 0.500, g: 0.18, bus: 'D', prio: 1 },
      { s: 'tri', f0: 92, a: 0.002, h: 0, d: 1.400, g: 0.06, bus: 'W', prio: 1 },
      { s: 'sine', f0: 138, a: 0.002, h: 0, d: 1.100, g: 0.05, bus: 'W', prio: 1 },
      { s: 'sine', f0: 185, a: 0.002, h: 0, d: 0.900, g: 0.03, bus: 'W', prio: 2 },
    ]);
    smp('hit_bell', { gain: 0.62, pitch: 1.0, pr: 0.02, dly: 0.01, bus: 'W', dur: 2.2, fade: 0.8 });
    smp('hit_soft_h', { gain: 0.66, pitch: 0.8, pr: 0.03, bus: 'I', dur: 0.42, fade: 0.16 });
    smp('paper_rustle', { gain: 0.55, pitch: 0.95, pr: 0.05, dly: 0.02, pan: -0.15, bus: 'W', dur: 0.4, fade: 0.16 });
    pluck(0, 0.26, now() + 0.05, 2.4); pluck(7, 0.18, now() + 0.30, 2.2);
  };
  A.death = function () {
    if (!ready()) return; A._pm = 1.1;
    releaseDuck();
    playLayers([
      { s: 'saw', f0: 170, f1: 38, sw: 1.3, ft: 'lowpass', fc: 480, fq: 1.4, a: 0.015, h: 0.020, d: 1.400, g: 0.22, bus: 'D', prio: 0 },
      { s: 'sine', f0: 58, f1: 26, sw: 1.2, a: 0.010, h: 0.040, d: 1.600, g: 0.38, bus: 'I', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 900, f1: 150, sw: 1.2, q: 1.0, a: 0.050, h: 0.020, d: 1.200, g: 0.18, bus: 'W', prio: 1 },
      { s: 'nW', ft: 'highpass', f0: 3500, sw: 0.9, q: 0.7, a: 0.080, h: 0.020, d: 0.900, g: 0.05, bus: 'W', prio: 2 },
    ]);
    const t = now(), semis = [12, 7, 4, 0, -5], gains = [0.22, 0.20, 0.18, 0.16, 0.14];
    semis.forEach((s, i) => { pluck(s, gains[i], t + 0.25 + i * 0.22, 2.4); playLayers([{ s: 'tri', f0: mtof(s), a: 0.003, h: 0, d: 2.2, g: 0.06, dly: 0.25 + i * 0.22 + 0.025, bus: 'W', prio: 1 }]); });
    smp('hit_soft_h', { gain: 0.85, pitch: 0.66, pr: 0.04, bus: 'P', dur: 0.6, fade: 0.24 });
    smp('hit_bell', { gain: 0.5, pitch: 0.74, pr: 0.02, dly: 0.22, pan: 0.1, bus: 'W', dur: 2.6, fade: 1.0 });
    smp('creak', { gain: 0.7, pitch: 0.6, pr: 0.04, dly: 0.1, pan: -0.15, bus: 'W', dur: 1.0, fade: 0.4 });
  };
  A.victory = function () {
    if (!ready()) return; A._pm = 1.6;
    releaseDuck();
    const t = now(), semis = [0, 4, 7, 12, 16, 19, 24], gains = [0.28, 0.26, 0.24, 0.22, 0.20, 0.18, 0.16];
    semis.forEach((s, i) => pluck(s, gains[i], t + i * 0.13, 2.6));
    smp('hit_bell', { gain: 0.66, pitch: 1.0, pr: 0.02, dly: 0.02, bus: 'W', dur: 2.6, fade: 0.9 });
    smp('hit_bell', { gain: 0.42, pitch: 1.5, pr: 0.02, dly: 0.4, pan: -0.2, bus: 'W', dur: 2.2, fade: 0.8 });
    smp('paper_rustle', { gain: 0.5, pitch: 1.05, pr: 0.05, dly: 0.05, pan: 0.15, bus: 'W', dur: 0.4, fade: 0.16 });
    smp('hit_soft_h', { gain: 0.7, pitch: 0.8, pr: 0.03, bus: 'I', dur: 0.5, fade: 0.2 });
    playLayers([
      { s: 'tri', f0: 92, a: 0.004, h: 0, d: 2.800, g: 0.05, bus: 'W', prio: 1 },
      { s: 'tri', f0: 138, a: 0.004, h: 0, d: 2.800, g: 0.05, bus: 'W', prio: 1 },
      { s: 'tri', f0: 185, a: 0.004, h: 0, d: 2.800, g: 0.05, bus: 'W', prio: 1 },
      { s: 'sine', f0: 74, f1: 36, sw: 0.9, a: 0.002, h: 0, d: 0.900, g: 0.30, bus: 'I', prio: 0 },
      { s: 'tri', f0: mtof(12), a: 0.003, h: 0, d: 0.900, g: 0.07, dly: 0.40, bus: 'W', prio: 1 },
      { s: 'tri', f0: mtof(19), a: 0.003, h: 0, d: 0.900, g: 0.07, dly: 0.52, bus: 'W', prio: 1 },
      { s: 'tri', f0: mtof(24), a: 0.003, h: 0, d: 0.900, g: 0.07, dly: 0.64, bus: 'W', prio: 1 },
    ]);
  };// ============ 大招与终式（三侠客各自的音色） ============
  A.ult = function (hero) {
    if (!ready()) return;
    const hid = (hero && HERO[hero] && hero !== 'foe') ? hero : (A._ultHero || A.heroId || 'wuming');
    A._ultHero = hid; A._ultIdx = 0; A._lastUltAt = now(); armDuck(); A._pm = hid === 'qingfeng' ? 2.1 : hid === 'tiebi' ? 1.5 : 1.8;
    const t = now();

    if (hid === 'tiebi') { smp('war_drum', { gain: 0.74, pitch: 0.86, bus: 'W', dur: 1.4, fade: 0.5 }); smp('boom_sub', { gain: 0.64, bus: 'P', dur: 0.6, fade: 0.2 }); }
    else if (hid === 'qingfeng') { smp('bell', { gain: 0.34, pitch: 1.9, pr: 0.02, dly: 0.03, pan: 0.15, bus: 'W', dur: 1.3, fade: 0.5 }); }
    else { smp('unsheathe', { gain: 0.85, pitch: 0.95, pr: 0.03, dly: 0.02, bus: 'W', dur: 0.42, fade: 0.14 }); }    if (hid === 'qingfeng') {
      playLayers([
        { s: 'nP', ft: 'bandpass', f0: 500, f1: 3600, sw: 0.55, q: 1.2, a: 0.180, h: 0.080, d: 0.700, g: 0.26, pan: -0.12, bus: 'W', prio: 0 },
        { s: 'nP', ft: 'bandpass', f0: 700, f1: 4400, sw: 0.48, q: 1.3, a: 0.180, h: 0.060, d: 0.600, g: 0.18, dly: 0.070, pan: 0.22, bus: 'W', prio: 1 },
        { s: 'tri', f0: mtof(12), a: 0.002, h: 0, d: 0.650, g: 0.10, pan: -0.35, bus: 'W', prio: 1 },
        { s: 'tri', f0: mtof(16), a: 0.002, h: 0, d: 0.650, g: 0.09, dly: 0.080, pan: 0.35, bus: 'W', prio: 1 },
        { s: 'tri', f0: mtof(19), a: 0.002, h: 0, d: 0.650, g: 0.08, dly: 0.160, pan: -0.20, bus: 'W', prio: 1 },
        { s: 'tri', f0: mtof(24), a: 0.002, h: 0, d: 0.650, g: 0.07, dly: 0.240, pan: 0.20, bus: 'W', prio: 1 },
        { s: 'sine', f0: 587, f1: 880, sw: 0.35, a: 0.140, h: 0.060, d: 0.500, g: 0.09, bus: 'W', prio: 1 },
        { s: 'sine', f0: 880, f1: 1175, sw: 0.30, a: 0.120, h: 0.040, d: 0.420, g: 0.06, dly: 0.140, bus: 'W', prio: 1 },
        { s: 'sine', f0: 84, f1: 46, sw: 0.22, a: 0.008, h: 0.030, d: 0.500, g: 0.28, bus: 'I', prio: 0 },
        { s: 'nW', ft: 'bandpass', f0: 5000, f1: 8500, sw: 0.4, q: 1.2, a: 0.300, h: 0.020, d: 0.400, g: 0.055, bus: 'W', prio: 2 },
      ]);
      smp('cloth', { gain: 0.62, pitch: 1.16, pr: 0.05, pan: -0.12, bus: 'W', dur: 0.4, fade: 0.14 });
      smp('hit_bell', { gain: 0.44, pitch: 1.78, pr: 0.02, dly: 0.03, pan: 0.15, bus: 'W', dur: 1.3, fade: 0.5 });
      smp('paper_rustle', { gain: 0.6, pitch: 1.2, pr: 0.05, dly: 0.06, pan: 0.1, bus: 'W', dur: 0.36, fade: 0.14 });
    } else if (hid === 'tiebi') {
      playLayers([
        { s: 'sine', f0: 74, f1: 38, sw: 0.18, a: 0.001, h: 0.040, d: 0.700, g: 0.52, bus: 'I', prio: 0 },
        { s: 'nP', ft: 'lowpass', f0: 900, f1: 90, sw: 0.35, q: 0.7, a: 0.001, h: 0.030, d: 0.350, g: 0.28, bus: 'I', prio: 0 },
        { s: 'sine', f0: 74, f1: 38, sw: 0.18, a: 0.001, h: 0.040, d: 0.700, g: 0.39, dly: 0.190, bus: 'I', prio: 1 },
        { s: 'nP', ft: 'lowpass', f0: 900, f1: 90, sw: 0.35, q: 0.7, a: 0.001, h: 0.030, d: 0.350, g: 0.21, dly: 0.190, bus: 'I', prio: 1 },
        { s: 'nP', ft: 'lowpass', f0: 65, sw: 1.1, q: 0.8, a: 0.250, h: 0.400, d: 1.100, g: 0.38, bus: 'D', prio: 0 },
        { s: 'saw', f0: 46, f1: 30, sw: 0.6, ft: 'lowpass', fc: 140, fq: 1.2, a: 0.200, h: 0.200, d: 1.000, g: 0.18, bus: 'I', prio: 1 },
        { s: 'nP', ft: 'bandpass', f0: 180, f1: 900, sw: 0.38, q: 1.2, a: 0.300, h: 0.020, d: 0.500, g: 0.18, bus: 'W', prio: 1 },
        { s: 'saw', f0: 58, f1: 32, sw: 0.45, ft: 'lowpass', fc: 240, fq: 2.0, a: 0.120, h: 0.100, d: 0.800, g: 0.12, bus: 'D', prio: 2 },
        { s: 'nW', ft: 'highpass', f0: 3500, sw: 0.3, q: 0.7, a: 0.350, h: 0.020, d: 0.300, g: 0.04, bus: 'W', prio: 2 },
      ]);
      smp('hit_soft_h', { gain: 0.98, pitch: 0.7, pr: 0.03, bus: 'P', dur: 0.68, fade: 0.22 });
      smp('hit_plate_h', { gain: 0.62, pitch: 0.76, pr: 0.04, dly: 0.01, bus: 'I', dur: 0.55, fade: 0.2 });
      smp('cloth', { gain: 0.62, pitch: 0.76, pr: 0.05, dly: 0.12, pan: 0.12, bus: 'W', dur: 0.42, fade: 0.15 });
      smp('creak', { gain: 0.72, pitch: 0.5, pr: 0.03, dly: 0.16, pan: -0.15, bus: 'W', dur: 0.8, fade: 0.3 });
    } else {
      playLayers([
        { s: 'nP', ft: 'bandpass', f0: 300, f1: 4500, sw: 0.70, q: 1.4, a: 0.260, h: 0.080, d: 0.350, g: 0.32, bus: 'W', prio: 0 },
        { s: 'sine', f0: 98, f1: 52, sw: 0.70, a: 0.002, h: 0.030, d: 1.400, g: 0.32, bus: 'I', prio: 0 },
        { s: 'tri', f0: 92, a: 0.005, h: 0, d: 1.400, g: 0.06, pan: -0.15, bus: 'W', prio: 1 },
        { s: 'sine', f0: 147, a: 0.005, h: 0, d: 1.100, g: 0.05, pan: 0.15, bus: 'W', prio: 1 },
        { s: 'tri', f0: mtof(24), a: 0.002, h: 0, d: 0.450, g: 0.09, dly: 0.100, pan: -0.25, bus: 'W', prio: 1 },
        { s: 'tri', f0: mtof(31), a: 0.002, h: 0, d: 0.450, g: 0.08, dly: 0.220, pan: 0.25, bus: 'W', prio: 1 },
        { s: 'tri', f0: mtof(36), a: 0.002, h: 0, d: 0.450, g: 0.07, dly: 0.360, pan: 0, bus: 'W', prio: 1 },
        { s: 'sine', f0: 84, f1: 38, sw: 0.60, a: 0.004, h: 0.020, d: 0.700, g: 0.40, dly: 0.0, bus: 'I', prio: 0 },
        { s: 'nW', ft: 'bandpass', f0: 5200, f1: 8200, sw: 0.8, q: 2.5, a: 0.200, h: 0.020, d: 0.800, g: 0.05, bus: 'W', prio: 2 },
      ]);
      smp('swing_slice', { gain: 0.72, pitch: 1.0, pr: 0.04, dly: 0.02, bus: 'W', dur: 0.55, fade: 0.18 });
      smp('draw_knife', { gain: 1.15, pitch: 1.0, pr: 0.04, dly: 0.05, pan: 0.15, bus: 'W', dur: 0.3, fade: 0.1 });
      smp('hit_soft_h', { gain: 0.8, pitch: 0.74, pr: 0.03, dly: 0.03, bus: 'I', dur: 0.55, fade: 0.2 });
      smp('hit_bell', { gain: 0.42, pitch: 0.9, pr: 0.02, dly: 0.06, bus: 'W', dur: 1.9, fade: 0.7 });
    }
  };
  A.ultHit = function (hero, idx) {
    if (!ready()) return;
    const hid = (hero && HERO[hero] && hero !== 'foe') ? hero : (A._ultHero || A.heroId || 'wuming');
    if (idx === undefined) idx = A._ultIdx++;
    const t = now(); let qt = Math.max(t, A._ultHitNextAt || 0); if (qt - t > 0.1) qt = t;
    A._ultHitNextAt = qt + 0.04;
    const dly = Math.max(0, qt - t), L = []; A._pm = hid === 'qingfeng' ? 3.4 : hid === 'tiebi' ? 1.8 : 2.2;
    const accent = (idx % 3 === 0) ? { s: 'nP', ft: 'bandpass', f0: 1800, f1: 5200, sw: 0.22, q: 1.3, a: 0.020, h: 0.030, d: 0.220, g: hid === 'qingfeng' ? 0.12 : 0.14, dly, bus: 'W', prio: 2 } : null;
    if (hid === 'qingfeng') {
      const p = [1, 1.06, 1.12, 1.19][idx % 4], pan = (idx % 2 ? 0.35 : -0.35);
      L.push(
        { s: 'nW', ft: 'bandpass', f0: 1300 * p, f1: Math.min(9000, 4600 * p), sw: 0.09, q: 2.5, a: 0.003, h: 0.009, d: 0.090, g: 0.16, dly, pan, bus: 'W', prio: 0 },
        { s: 'nW', ft: 'highpass', f0: 4200 * p, f1: Math.min(9500, 7600 * p), sw: 0.06, q: 3, a: 0.002, h: 0.004, d: 0.060, g: 0.14, dly, pan: -pan * 0.85, bus: 'D', prio: 1 },
        { s: 'tri', f0: 3100 * p, f1: 3900 * p, sw: 0.09, a: 0.002, h: 0, d: 0.110, g: 0.05, dly, pan, bus: 'W', prio: 1 },
        { s: 'sine', f0: 160 * p, f1: 70 * p, sw: 0.09, a: 0.002, h: 0.004, d: 0.090, g: 0.14, dly, bus: 'I', prio: 0 },
        { s: 'tri', f0: mtof(24 + [0, 2, 4][idx % 3]), a: 0.003, h: 0, d: 0.420, g: 0.05, dly, pan: -pan, bus: 'W', prio: 1 },
      );
    } else if (hid === 'tiebi') {
      const p = [0.94, 1, 1.06, 1][idx % 4], pan = (idx % 2 ? 0.15 : -0.15);
      L.push(
        { s: 'nP', ft: 'lowpass', f0: 1400, f1: 140, sw: 0.20, q: 0.7, a: 0.002, h: 0.010, d: 0.200, g: 0.26, dly, pan: -pan, bus: 'D', prio: 0 },
        { s: 'sine', f0: 120 * p, f1: 44 * p, sw: 0.16, a: 0.002, h: 0.010, d: 0.230, g: 0.34, dly, bus: 'I', prio: 0 },
        { s: 'nW', ft: 'bandpass', f0: 2600, f1: 900, sw: 0.07, q: 1.6, a: 0.001, h: 0.004, d: 0.070, g: 0.14, dly, pan, bus: 'D', prio: 1 },
        { s: 'saw', f0: 54 * p, f1: 30 * p, sw: 0.26, ft: 'lowpass', fc: 180, fq: 1.2, a: 0.008, h: 0.020, d: 0.260, g: 0.10, dly, bus: 'D', prio: 2 },
        { s: 'nP', ft: 'bandpass', f0: 260, f1: 2600, sw: 0.22, q: 1.2, a: 0.025, h: 0.020, d: 0.220, g: 0.16, dly, pan: 0.30, bus: 'W', prio: 1 },
      );
    } else {
      const semi = [0, 2, 4, 7][idx % 4], p = Math.pow(2, semi / 12), pan = (idx % 2 ? 0.22 : -0.22);
      L.push(
        { s: 'nP', ft: 'bandpass', f0: 1600 * p, f1: Math.min(9500, 6500 * p), sw: 0.095, q: 2.2, a: 0.004, h: 0.012, d: 0.095, g: 0.22, dly, pan, bus: 'W', prio: 0 },
        { s: 'nP', ft: 'bandpass', f0: 600 * p, f1: 2800 * p, sw: 0.12, q: 1.2, a: 0.008, h: 0.010, d: 0.120, g: 0.16, dly, pan: -pan * 0.8, bus: 'D', prio: 1 },
        { s: 'tri', f0: 2800 * p, f1: 2100 * p, sw: 0.12, a: 0.002, h: 0, d: 0.140, g: 0.06, dly, pan: pan * 0.55, bus: 'W', prio: 1 },
        { s: 'sine', f0: 130 * p, f1: 58 * p, sw: 0.11, a: 0.002, h: 0.008, d: 0.125, g: 0.22, dly, bus: 'I', prio: 0 },
        { s: 'nP', ft: 'bandpass', f0: 900, f1: 260, sw: 0.12, q: 2.2, a: 0.002, h: 0.006, d: 0.120, g: 0.14, dly: dly + 0.014, bus: 'D', prio: 2 },
      );
    }
    if (accent) L.push(accent);
    playLayers(L);
    if (hid === 'qingfeng') {
      smp('swing_slice', { gain: 0.56, pitch: 1.3 * (1 + 0.04 * (idx % 4)), pr: 0.05, dly, pan: (idx % 2 ? 0.3 : -0.3), bus: 'W', dur: 0.26, fade: 0.1 });
      smp('hit_glass_l', { gain: 0.34, pitch: 1.14 + 0.06 * (idx % 4), pr: 0.05, dly: dly + 0.01, pan: (idx % 2 ? -0.25 : 0.25), bus: 'D', dur: 0.3, fade: 0.12 });
    } else if (hid === 'tiebi') {
      smpHit(false, idx === 3, dly, 0.8, (idx % 2 ? 0.15 : -0.15));
      smp('hit_mining', { gain: 0.4, pitch: 0.9, pr: 0.05, dly: dly + 0.01, pan: (idx % 2 ? -0.2 : 0.2), bus: 'D', dur: 0.36, fade: 0.14 });
    } else {
      smpHit(idx % 3 === 2, false, dly, 0.85, (idx % 2 ? 0.2 : -0.2));
      smp('hit_metal_l', { gain: 0.3, pitch: 1.1 + 0.05 * (idx % 4), pr: 0.05, dly: dly + 0.012, pan: (idx % 2 ? -0.2 : 0.2), bus: 'D', dur: 0.34, fade: 0.14 });
    }
  };
  A.ultStrike = function (hero, idx) { A.ultHit(hero, idx); };

  A.ultFinale = function (hero) {
    if (!ready()) return;
    const hid = (hero && HERO[hero] && hero !== 'foe') ? hero : (A._ultHero || A.heroId || 'wuming');
    const t = now();
    // 配乐在 0.45~0.55s 后自动回升
    try { A.buses.musicDuck.gain.setTargetAtTime(1, t + 0.55, 0.35); A.buses.ambDuck.gain.setTargetAtTime(1, t + 0.45, 0.35); } catch (e) { }
    clearTimeout(A._duckTO); A._duckTO = null;
    if (typeof setTimeout === 'function') { clearTimeout(A._restoreTO); A._restoreTO = setTimeout(() => { A._restoreTO = null; }, 1600); }
    const L = []; A._pm = hid === 'qingfeng' ? 2.0 : hid === 'tiebi' ? 1.25 : 1.75;
    if (hid === 'qingfeng') {
      L.push(
        { s: 'nP', ft: 'bandpass', f0: 600, f1: 6200, sw: 0.45, q: 1.4, a: 0.040, h: 0.040, d: 0.450, g: 0.22, pan: -0.40, bus: 'W', prio: 0 },
        { s: 'nP', ft: 'bandpass', f0: 600, f1: 6200, sw: 0.45, q: 1.4, a: 0.040, h: 0.040, d: 0.450, g: 0.22, dly: 0.070, bus: 'W', prio: 0 },
        { s: 'nP', ft: 'bandpass', f0: 600, f1: 6200, sw: 0.45, q: 1.4, a: 0.040, h: 0.040, d: 0.450, g: 0.22, dly: 0.140, pan: 0.40, bus: 'W', prio: 0 },
        { s: 'tri', f0: mtof(24), a: 0.003, h: 0, d: 1.600, g: 0.11, bus: 'W', prio: 0 },
        { s: 'tri', f0: mtof(31), a: 0.003, h: 0, d: 1.600, g: 0.10, bus: 'W', prio: 0 },
        { s: 'tri', f0: mtof(36), a: 0.003, h: 0, d: 1.600, g: 0.09, bus: 'W', prio: 0 },
        { s: 'sine', f0: 1174.66, a: 0.003, h: 0, d: 1.200, g: 0.035, bus: 'W', prio: 2 },
        { s: 'sine', f0: 1760, a: 0.003, h: 0, d: 1.200, g: 0.035, bus: 'W', prio: 2 },
        { s: 'sine', f0: 2349.3, a: 0.003, h: 0, d: 1.200, g: 0.035, bus: 'W', prio: 2 },
        { s: 'sine', f0: 92, f1: 40, sw: 0.40, a: 0.005, h: 0.020, d: 0.650, g: 0.38, bus: 'I', prio: 0 },
        { s: 'nP', ft: 'lowpass', f0: 320, f1: 90, sw: 0.50, q: 0.8, a: 0.010, h: 0, d: 0.500, g: 0.18, bus: 'I', prio: 1 },
        { s: 'nW', ft: 'highpass', f0: 6500, sw: 0.9, q: 1.0, a: 0.120, h: 0.030, d: 0.900, g: 0.06, bus: 'W', prio: 2 },
      );
      smp('hit_glass_h', { gain: 0.56, pitch: 1.12, pr: 0.04, dly: 0.01, pan: 0.18, bus: 'D', dur: 0.55, fade: 0.22 });
      smp('hit_soft_h', { gain: 0.82, pitch: 0.84, pr: 0.03, bus: 'P', dur: 0.5, fade: 0.18 });
      smp('hit_bell', { gain: 0.5, pitch: 2.0, pr: 0.02, dly: 0.04, pan: -0.2, bus: 'W', dur: 1.4, fade: 0.55 });
      smp('paper_rustle', { gain: 0.55, pitch: 1.2, pr: 0.05, dly: 0.02, pan: -0.1, bus: 'W', dur: 0.36, fade: 0.14 });
      smp('bell', { gain: 0.44, pitch: 2.0, pr: 0.02, dly: 0.05, pan: -0.15, bus: 'W', dur: 1.2, fade: 0.5 });
      smp('boom_sub', { gain: 0.62, bus: 'P', dur: 0.6, fade: 0.22, dly: 0.01 });
      smp('crack_wood', { gain: 0.42, pitch: 1.1, pr: 0.05, bus: 'D', dur: 0.4, fade: 0.14 });
      const pt = [1, 1.06, 1.12, 1.19, 1.26, 1.34, 1.41, 1.5, 1.59, 1.68];
      for (let i = 0; i < 10; i++) L.push({ s: 'nW', ft: 'highpass', f0: 4200, f1: Math.min(9000, 7600 * pt[i]), sw: 0.07, q: 3, a: 0.001, h: 0.004, d: 0.070, g: 0.045, dly: 0.015 + 0.022 * i, pan: (i % 2 ? 0.5 : -0.5), bus: 'D', prio: 2 });
    } else if (hid === 'tiebi') {
      L.push(
        { s: 'sine', f0: 70, f1: 24, sw: 1.1, a: 0.010, h: 0.200, d: 1.100, g: 0.68, bus: 'I', prio: 0 },
        { s: 'tri', f0: 44, f1: 24, sw: 1.2, a: 0.030, h: 0.150, d: 1.200, g: 0.30, bus: 'I', prio: 0 },
        { s: 'sine', f0: 88, f1: 36, sw: 0.25, a: 0.001, h: 0.060, d: 0.750, g: 0.44, bus: 'I', prio: 0 },
        { s: 'nP', ft: 'lowpass', f0: 1000, f1: 80, sw: 0.45, q: 0.7, a: 0.001, h: 0.040, d: 0.450, g: 0.28, bus: 'D', prio: 0 },
        { s: 'sine', f0: 88, f1: 36, sw: 0.25, a: 0.001, h: 0.060, d: 0.750, g: 0.28, dly: 0.420, bus: 'I', prio: 1 },
        { s: 'nP', ft: 'lowpass', f0: 1000, f1: 80, sw: 0.45, q: 0.7, a: 0.001, h: 0.040, d: 0.450, g: 0.18, dly: 0.420, bus: 'D', prio: 1 },
        { s: 'nW', ft: 'lowpass', f0: 3200, f1: 70, sw: 0.70, q: 0.7, a: 0.001, h: 0.040, d: 0.700, g: 0.46, bus: 'D', prio: 0 },
        { s: 'nP', ft: 'bandpass', f0: 600, f1: 140, sw: 0.80, q: 1.4, a: 0.010, h: 0.030, d: 0.800, g: 0.24, dly: 0.030, bus: 'D', prio: 1 },
        { s: 'nP', ft: 'bandpass', f0: 900, f1: 300, sw: 1.2, q: 0.8, a: 0.060, h: 0.060, d: 1.200, g: 0.20, dly: 0.120, bus: 'W', prio: 2 },
        { s: 'saw', f0: 55, f1: 28, sw: 1.0, ft: 'lowpass', fc: 220, fq: 1.5, a: 0.100, h: 0.100, d: 1.000, g: 0.16, bus: 'D', prio: 2 },
        { s: 'sine', f0: 66, f1: 28, sw: 0.30, a: 0.002, h: 0.030, d: 0.800, g: 0.26, dly: 0.420, bus: 'I', prio: 1 },
        { s: 'nP', ft: 'lowpass', f0: 600, f1: 80, sw: 0.70, q: 0.7, a: 0.002, h: 0, d: 0.700, g: 0.16, dly: 0.420, bus: 'D', prio: 2 },
      );
      playLayers(L);
      duckRev();
      smp('hit_soft_h', { gain: 1.0, pitch: 0.68, pr: 0.03, bus: 'P', dur: 0.75, fade: 0.26 });
      smp('hit_punch_h', { gain: 0.78, pitch: 0.72, pr: 0.04, bus: 'P' });
      smp('hit_plate_h', { gain: 0.66, pitch: 0.7, pr: 0.04, dly: 0.01, bus: 'I', dur: 0.65, fade: 0.22 });
      smp('hit_mining', { gain: 0.5, pitch: 0.72, pr: 0.04, dly: 0.32, pan: 0.15, bus: 'D', dur: 0.6, fade: 0.22 });
      smp('war_drum', { gain: 0.9, pitch: 0.9, bus: 'W', dur: 1.4, fade: 0.55 });
      smp('boom_sub', { gain: 0.95, bus: 'P', dur: 0.7, fade: 0.26 });
      smp('quake_shake', { gain: 0.72, pr: 0.03, dly: 0.02, bus: 'D', dur: 1.7, fade: 0.6 });
      smp('hit_soft_h', { gain: 0.74, pitch: 0.72, pr: 0.03, dly: 0.42, bus: 'P', dur: 0.55, fade: 0.2 });
      for (let i = 0; i < 8; i++) A.pillarSpawn(i, { gain: 0.75 });
      return;
    } else {
      L.push(
        { s: 'sine', f0: 86, f1: 30, sw: 0.50, a: 0.002, h: 0.040, d: 0.900, g: 0.50, bus: 'I', prio: 0 },
        { s: 'nP', ft: 'lowpass', f0: 2200, f1: 100, sw: 0.70, q: 0.7, a: 0.002, h: 0.040, d: 0.700, g: 0.36, bus: 'D', prio: 0 },
        { s: 'nP', ft: 'bandpass', f0: 2400, f1: 9000, sw: 0.30, q: 2.0, a: 0.030, h: 0.080, d: 0.300, g: 0.26, bus: 'W', prio: 0 },
        { s: 'nP', ft: 'bandpass', f0: 700, f1: 5000, sw: 0.45, q: 1.2, a: 0.050, h: 0.060, d: 0.450, g: 0.20, dly: 0.020, bus: 'W', prio: 1 },
        { s: 'saw', f0: 96, f1: 46, sw: 0.90, ft: 'lowpass', fc: 420, fq: 1.5, a: 0.060, h: 0.050, d: 0.900, g: 0.18, dly: 0.080, bus: 'I', prio: 1 },
        { s: 'nP', ft: 'bandpass', f0: 600, f1: 1900, sw: 0.60, q: 1.4, a: 0.150, h: 0.080, d: 0.600, g: 0.16, dly: 0.080, bus: 'W', prio: 1 },
        { s: 'nW', ft: 'highpass', f0: 5000, sw: 0.9, q: 0.7, a: 0.080, h: 0, d: 0.900, g: 0.04, bus: 'W', prio: 2 },
      );
      const gong = [1, 2.01, 2.76, 3.93, 5.4], durs = [1.8, 2.0, 2.2, 2.4, 2.6], gains = [0.09, 0.06, 0.045, 0.035, 0.025];
      for (let i = 0; i < gong.length; i++) L.push({ s: 'sine', f0: 130 * gong[i], a: 0.010, h: 0, d: durs[i], g: gains[i], pr: 0.15, bus: 'W', prio: 2 });
      const pings = [36, 45, 42];
      for (let i = 0; i < 8; i++) L.push({ s: 'tri', f0: Math.min(1900, mtof(pings[i % 3])), a: 0.001, h: 0, d: 0.140, g: 0.045, dly: 0.015 + 0.018 * i, pan: (i % 2 ? 0.45 : -0.45), bus: 'W', prio: 2 });
      playLayers(L);
      duckRev();
      smp('hit_soft_h', { gain: 0.96, pitch: 0.72, pr: 0.03, bus: 'P', dur: 0.66, fade: 0.22 });
      smp('hit_punch_h', { gain: 0.80, pitch: 0.78, pr: 0.04, bus: 'P' });
      smp('hit_plate_h', { gain: 0.58, pitch: 0.84, pr: 0.04, dly: 0.006, pan: -0.1, bus: 'I', dur: 0.55, fade: 0.2 });
      smp('hit_glass_m', { gain: 0.5, pitch: 0.86, pr: 0.05, dly: 0.03, pan: 0.15, bus: 'D', dur: 0.5, fade: 0.2 });
      smp('hit_bell', { gain: 0.42, pitch: 0.8, pr: 0.02, dly: 0.05, bus: 'W', dur: 2.0, fade: 0.75 });
      smp('clash', { gain: 0.72, pitch: 0.9, pr: 0.03, dly: 0.02, bus: 'W', dur: 0.85, fade: 0.3 });
      smp('unsheathe', { gain: 0.9, pitch: 1.0, pr: 0.03, dly: 0.01, bus: 'W', dur: 0.4, fade: 0.14 });
      smp('boom_sub', { gain: 0.74, bus: 'P', dur: 0.62, fade: 0.22 });
      A.swordRain(8, { spread: 0.28, landing: 0.34, gain: 0.85, delay: 0.010 });
      return;
    }
    playLayers(L);
  };

  // 墨龙起势（无名专属；与 ult('wuming') 同期时自动压低避免叠爆）
  A.dragon = function () {
    if (!ready()) return;
    const t = now();
    if (t - A._lastUltAt < 0.8 && A._ultHero && A._ultHero !== 'wuming') return;
    if (t - (A._lastDragonAt || -9) < 1.2) return;
    A._lastDragonAt = t;
    const sc = (t - A._lastUltAt < 0.3 && A._ultHero === 'wuming') ? 0.72 : 1; A._pm = 1.35;
    const L = [
      { s: 'saw', f0: 78, f1: 44, sw: 0.9, ft: 'lowpass', fc: 360, fq: 1.8, a: 0.180, h: 0.200, d: 0.900, g: 0.22 * sc, bus: 'I', prio: 0 },
      { s: 'saw', f0: 64, f1: 38, sw: 0.95, ft: 'lowpass', fc: 320, fq: 1.8, a: 0.200, h: 0.180, d: 0.950, g: 0.18 * sc, dly: 0.030, bus: 'I', prio: 1 },
      { s: 'nP', ft: 'bandpass', f0: 480, f1: 1900, sw: 0.8, q: 1.4, a: 0.250, h: 0.150, d: 0.700, g: 0.24 * sc, bus: 'W', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 1500, f1: 420, sw: 0.7, q: 2.2, a: 0.150, h: 0.080, d: 0.700, g: 0.14 * sc, dly: 0.140, bus: 'W', prio: 1 },
      { s: 'nP', ft: 'lowpass', f0: 140, f1: 900, sw: 0.8, q: 0.8, a: 0.220, h: 0.100, d: 0.800, g: 0.22 * sc, bus: 'D', prio: 1 },
      { s: 'sine', f0: 52, f1: 28, sw: 0.8, a: 0.060, h: 0.180, d: 0.900, g: 0.36 * sc, bus: 'I', prio: 0 },
      { s: 'nW', ft: 'highpass', f0: 3200, sw: 0.5, q: 0.7, a: 0.250, h: 0.040, d: 0.500, g: 0.06 * sc, dly: 0.080, bus: 'W', prio: 2 },
      { s: 'sine', f0: 392, f1: 320, sw: 0.5, a: 0.100, h: 0.080, d: 0.500, g: 0.055 * sc, dly: 0.100, vib: { hz: 6, cents: 12 }, bus: 'W', prio: 2 },
    ];
    playLayers(L);
    smp('cloth', { gain: 0.6 * sc, pitch: 0.7, pr: 0.05, dly: 0.1, pan: -0.15, bus: 'W', dur: 0.6, fade: 0.25 });
    smp('creak', { gain: 0.85 * sc, pitch: 0.5, pr: 0.04, dly: 0.12, pan: 0.15, bus: 'W', dur: 1.0, fade: 0.35 });
  };

  // (dragon samples appended below)  // 万剑天降：n 柄墨剑破空而落
  A.swordRain = function (n, opts) {
    if (!ready()) return; opts = opts || {};
    n = clamp((n | 0) || 1, 1, 16); A._pm = 1.25;
    const g = opts.gain !== undefined ? opts.gain : 1, spread = opts.spread !== undefined ? opts.spread : 0.16, landing = opts.landing !== undefined ? opts.landing : spread + 0.10;
    const baseDly = opts.delay || 0, nPlay = Math.min(n, 8), pc = [1, 1.06, 1.12, 1.19], L = [];
    for (let i = 0; i < nPlay; i++) {
      const d0 = baseDly + (nPlay > 1 ? i * spread / Math.max(1, nPlay - 1) : 0);
      const p = pc[i % 4] * (1 + rand(-0.03, 0.03)), pan = (i % 2 ? 1 : -1) * (0.25 + 0.25 * (nPlay > 1 ? i / (nPlay - 1) : 0));
      L.push({ s: 'nW', ft: 'bandpass', f0: Math.min(9500, 6200 * p), f1: 1500 * p, sw: 0.15, q: 5.5, a: 0.003, h: 0.015, d: 0.150, g: 0.13 * g, dly: d0, pan, bus: 'W', prio: 1 });
      L.push({ s: 'sine', f0: 3200 * p, f1: 1100 * p, sw: 0.16, a: 0.004, h: 0, d: 0.150, g: 0.032 * g, dly: d0, pan, bus: 'W', prio: 2 });
      L.push({ s: 'nW', ft: 'highpass', f0: Math.min(9800, 5000 * p), sw: 0.012, q: 0.7, a: 0.0005, h: 0, d: 0.012, g: 0.055 * g, dly: d0, pan, bus: 'D', prio: 2 });
    }
    if (n > 8) {
      L.push({ s: 'nP', ft: 'bandpass', f0: 3000, f1: 7000, sw: 0.41, q: 1.3, a: 0.080, h: 0.030, d: 0.380, g: 0.11 * g, bus: 'W', prio: 1 });
      L.push({ s: 'nW', ft: 'highpass', f0: 6000, sw: 0.30, q: 0.7, a: 0.040, h: 0, d: 0.300, g: 0.04 * g, bus: 'W', prio: 2 });
    }
    const ld = baseDly + landing, jade = n >= 8 ? 36 : n >= 3 ? 24 : 12;
    L.push({ s: 'nP', ft: 'bandpass', f0: 1200, f1: 4800, sw: 0.13, q: 2.2, a: 0.002, h: 0.010, d: 0.130, g: 0.20 * g, dly: ld, bus: 'D', prio: 0 });
    L.push({ s: 'sine', f0: 140, f1: 50, sw: 0.13, a: 0.002, h: 0.010, d: 0.150, g: 0.26 * g, dly: ld, bus: 'I', prio: 0 });
    L.push({ s: 'nW', ft: 'highpass', f0: 3600, sw: 0.035, q: 0.7, a: 0.001, h: 0.002, d: 0.035, g: 0.11 * g, dly: ld, bus: 'D', prio: 1 });
    L.push({ s: 'tri', f0: mtof(jade), a: 0.003, h: 0, d: 0.700, g: 0.07 * g, dly: ld, bus: 'W', prio: 1 });
    if (n >= 8) L.push({ s: 'tri', f0: mtof(31), a: 0.003, h: 0, d: 0.500, g: 0.05 * g, dly: ld + 0.040, bus: 'W', prio: 2 });
    playLayers(L);
    // 剑雨采样层：每柄落剑一道真实金属破空/落地脆响 + 落点闷响
    for (let i = 0; i < nPlay; i++) {
      const d0 = baseDly + (nPlay > 1 ? i * spread / Math.max(1, nPlay - 1) : 0), pan = (i % 2 ? 1 : -1) * (0.25 + 0.25 * (nPlay > 1 ? i / (nPlay - 1) : 0));
      smp('swing_slice', { gain: 0.34 * g, pitch: 1.45 * pc[i % 4], pr: 0.06, dly: d0, pan, bus: 'W', dur: 0.18, fade: 0.06 });
    }
    smp('hit_metal_l', { gain: 0.5 * g, pitch: 1.2, pr: 0.06, dly: ld, pan: 0.12, bus: 'D', dur: 0.3, fade: 0.12 });
    smp('hit_metal_l', { gain: 0.38 * g, pitch: 1.42, pr: 0.06, dly: ld + 0.035, pan: -0.18, bus: 'D', dur: 0.26, fade: 0.1 });
    smp('hit_plate_m', { gain: 0.56 * g, pitch: 1.1, pr: 0.05, dly: ld, bus: 'I', dur: 0.3, fade: 0.1 });
    smp('hit_punch_m', { gain: 0.5 * g, pitch: 1.05, pr: 0.05, dly: ld, bus: 'I' });
  };

  // 震地余波（铁笔 / 魁首）
  A.earthquake = function (power, opts) {
    if (!ready() || !throttle('quake', 80)) return; A._pm = 1.25;
    opts = opts || {};
    const p = clamp(power === undefined ? 1 : power, 0.2, 2), g = clamp(0.4 + 0.6 * p, 0.55, 1.35), len = clamp(opts.len !== undefined ? opts.len : (0.85 + 0.2 * p), 0.6, 1.6);
    const j = 1 + rand(-0.01, 0.01);
    playLayers([
      { s: 'sine', f0: 64 * j, f1: 22, sw: 0.9 * len, a: 0.015, h: 0.120, d: 0.9 * len, g: 0.56 * g, bus: 'I', prio: 0 },
      { s: 'tri', f0: 42 * j, f1: 24, sw: 1.0 * len, a: 0.030, h: 0.100, d: 1.1 * len, g: 0.30 * g, bus: 'I', prio: 0 },
      { s: 'nP', ft: 'lowpass', f0: 90, f1: 55, sw: 0.8, q: 0.8, a: 0.080, h: 0.160, d: 1.0 * len, g: 0.36 * g, bus: 'D', prio: 1 },
      { s: 'nW', ft: 'lowpass', f0: 1800, f1: 120, sw: 0.42, q: 0.7, a: 0.002, h: 0.030, d: 0.420, g: 0.30 * g, bus: 'D', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 880, f1: 260, sw: 0.9 * len, q: 0.8, a: 0.120, h: 0.100, d: 0.9 * len, g: 0.16 * g, dly: 0.060, bus: 'W', prio: 1 },
      { s: 'saw', f0: 48, f1: 26, sw: 0.9 * len, ft: 'lowpass', fc: 160, fq: 1.2, a: 0.060, h: 0.080, d: 0.9 * len, g: 0.14 * g, bus: 'D', prio: 2 },
    ]);
    duckRev();
    smp('hit_soft_h', { gain: 0.92 * g, pitch: 0.66, pr: 0.03, bus: 'P', dur: 0.7, fade: 0.26 });
    smp('hit_mining', { gain: 0.55 * g, pitch: 0.7, pr: 0.05, dly: 0.02, pan: -0.15, bus: 'D', dur: 0.8, fade: 0.3 });
    smp('quake_shake', { gain: 0.62 * g, pitch: 0.95, pr: 0.03, dly: 0.01, bus: 'D', dur: 1.5, fade: 0.6 });
    smp('boom_sub', { gain: 0.64 * g, bus: 'P', dur: 0.65, fade: 0.24 });
    smp('hit_mining', { gain: 0.42 * g, pitch: 0.62, pr: 0.05, dly: 0.22, pan: 0.18, bus: 'D', dur: 0.7, fade: 0.28 });
  };
  // 墨柱破土（队列 34ms，最多 10 根）
  A.pillarSpawn = function (idx, opts) {
    if (!ready()) return; opts = opts || {};
    const t = now(); let qt = Math.max(t, A._pillarNextAt || 0); if (qt - t > 0.36) return; A._pillarNextAt = qt + 0.034; A._pm = 1.8;
    idx = idx | 0; const q = Math.round((qt - t) / 0.034), dly = Math.max(0, qt - t), gm = (opts.gain !== undefined ? opts.gain : 1) * (q >= 3 ? 0.8 : 1);
    const p = Math.pow(2, [0, -2, 2, -5][idx % 4] / 12), pan = (idx % 2 ? 0.22 : -0.22) + 0.08 * (idx % 3 - 1), j = 1 + rand(-0.02, 0.02);
    const L = [];
    if (q < 3) {
      L.push({ s: 'nW', ft: 'lowpass', f0: 1400 * p * j, f1: 140 * p * j, sw: 0.20, q: 0.7, a: 0.002, h: 0.010, d: 0.200, g: 0.26 * gm, dly, bus: 'D', prio: 0 });
      L.push({ s: 'sine', f0: 120 * p * j, f1: 44 * p * j, sw: 0.16, a: 0.002, h: 0.010, d: 0.230, g: 0.32 * gm, dly, bus: 'I', prio: 0 });
      L.push({ s: 'nW', ft: 'bandpass', f0: 2600 * p, f1: 900 * p, sw: 0.07, q: 1.6, a: 0.001, h: 0.004, d: 0.070, g: 0.13 * gm, dly, pan, bus: 'D', prio: 1 });
    }
    L.push({ s: 'nP', ft: 'bandpass', f0: 260 * p, f1: 2600 * p, sw: 0.24, q: 1.2, a: 0.025, h: 0.020, d: 0.240, g: 0.20 * gm, dly, pan, bus: 'W', prio: 1 });
    if (q < 6) {
      L.push({ s: 'saw', f0: 54 * p, f1: 30 * p, sw: 0.26, ft: 'lowpass', fc: 180, fq: 1.2, a: 0.008, h: 0.020, d: 0.260, g: 0.09 * gm, dly, bus: 'D', prio: 2 });
      L.push({ s: 'nW', ft: 'highpass', f0: 3000, sw: 0.04, q: 0.7, a: 0.002, h: 0, d: 0.040, g: 0.06 * gm, dly: dly + 0.090, pan: -pan, bus: 'D', prio: 2 });
    }
    playLayers(L);
    if (q < 4) {
      smp('hit_mining', { gain: 0.62 * gm, pitch: 0.95 * p, pr: 0.05, dly, pan, bus: 'D', dur: 0.4, fade: 0.14 });
      smp('break_stone', { gain: 0.46 * gm, pitch: 1.02 + (idx % 3) * 0.07, pr: 0.05, dly: dly + 0.008, pan, bus: 'D', dur: 0.55, fade: 0.2 });
      smp('hit_punch_m', { gain: 0.52 * gm, pitch: 0.9 * p, pr: 0.05, dly, bus: 'I' });
      if (q < 2) smp('hit_soft_h', { gain: 0.5 * gm, pitch: 0.85 * p, pr: 0.04, dly, bus: 'I', dur: 0.36, fade: 0.12 });
    }
  };

  // ============ 手感钩子：见切 / 连杀 / 连斩里程碑 ============
  A.perfect = function () {
    if (!ready()) return; A._pm = 1.6;
    playLayers([
      { s: 'sine', f0: 3200, f1: 2400, sw: 0.18, a: 0.001, h: 0, d: 0.240, g: 0.10, pan: -0.15, bus: 'W', prio: 0 },
      { s: 'nW', ft: 'highpass', f0: 6000, sw: 0.15, q: 0.7, a: 0.001, h: 0, d: 0.150, g: 0.12, pan: 0.15, bus: 'D', prio: 0 },
      { s: 'tri', f0: 1760, f1: 3520, sw: 0.12, a: 0.002, h: 0, d: 0.200, g: 0.08, bus: 'W', prio: 1 },
      { s: 'sine', f0: 110, f1: 60, sw: 0.30, a: 0.004, h: 0.020, d: 0.300, g: 0.30, bus: 'I', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 500, f1: 2200, sw: 0.25, q: 1.0, a: 0.010, h: 0.020, d: 0.250, g: 0.14, pan: 0.10, bus: 'W', prio: 1 },
    ]);
    smp('draw_knife', { gain: 1.0, pitch: 1.35, pr: 0.04, dly: 0.01, pan: -0.1, bus: 'W', dur: 0.22, fade: 0.08 });
    smp('hit_glass_l', { gain: 0.42, pitch: 1.32, pr: 0.04, dly: 0.04, pan: 0.15, bus: 'W', dur: 0.4, fade: 0.18 });
    pluck(24, 0.2, now() + 0.02, 1.4);
  };
  A.multiKill = function (n) {
    if (!ready()) return;
    n = clamp(n | 0 || 3, 3, 8);
    playLayers([
      { s: 'sine', f0: 92, f1: 36, sw: 0.25, a: 0.003, h: 0.030, d: 0.500, g: 0.58, bus: 'I', prio: 0 },
      { s: 'nP', ft: 'bandpass', f0: 800, f1: 3600, sw: 0.30, q: 1.3, a: 0.020, h: 0.030, d: 0.300, g: 0.27, bus: 'W', prio: 1 },
    ]);
    duckRev();
    smp('hit_soft_h', { gain: 0.94, pitch: 0.82, pr: 0.03, bus: 'P', dur: 0.56, fade: 0.2 });
    smp('hit_punch_h', { gain: 0.72, pitch: 0.9, pr: 0.04, bus: 'P' });
    smp('hit_bell', { gain: 0.42, pitch: 1.3, pr: 0.02, dly: 0.04, pan: 0.15, bus: 'W', dur: 1.3, fade: 0.5 });
    const t = now(), lad = [24, 26, 28, 31, 33, 36];
    for (let i = 0; i < Math.min(5, n); i++) playLayers([{ s: 'tri', f0: mtof(lad[i]), a: 0.003, h: 0, d: 0.60, g: 0.145, dly: i * 0.055, pan: (i % 2 ? 0.2 : -0.2), bus: 'W', prio: 1 }]);
  };
  A.comboHit = function (n) {
    if (!ready()) return; A._pm = 1.3;
    const idx = n >= 100 ? 3 : n >= 50 ? 2 : n >= 25 ? 1 : 0, semi = [24, 31, 36, 43][idx], pan = idx % 2 ? 0.2 : -0.2;
    playLayers([
      { s: 'tri', f0: mtof(semi), a: 0.002, h: 0, d: 0.750, g: 0.11, pan, bus: 'W', prio: 0 },
      { s: 'sine', f0: mtof(semi + 12), a: 0.002, h: 0, d: 0.400, g: 0.035, pan, bus: 'W', prio: 1 },
      { s: 'sine', f0: 180, f1: 80, sw: 0.10, a: 0.001, h: 0, d: 0.120, g: 0.18, bus: 'I', prio: 1 },
      { s: 'nW', ft: 'highpass', f0: 5000, sw: 0.03, q: 0.7, a: 0.001, h: 0, d: 0.030, g: 0.06, bus: 'D', prio: 2 },
    ]);
    smp('hit_bell', { gain: 0.3 + 0.1 * idx, pitch: [1.6, 1.8, 2.0, 2.2][idx], pr: 0.02, dly: 0.015, pan, bus: 'W', dur: 1.0, fade: 0.4 });
  };


  // =====================================================================
  // 扩展层：环境点缀 / Boss 配乐 / 新事件（脚步、墨意满、低血心跳、墨染转场、魁首登场…）
  // =====================================================================
  function hasS(k) { return !!(A.samples && A.samples[k] && A.samples[k].length); }
  function pickS() { for (let i = 0; i < arguments.length; i++) { if (hasS(arguments[i])) return arguments[i]; } return null; }
  A.zither = [{ key: 'zither', idx: 0, hz: 155.56 }, { key: 'zither', idx: 1, hz: 207.65 }, { key: 'zither', idx: 2, hz: 277.18 }, { key: 'zither', idx: 3, hz: 369.99 }, { key: 'zither', idx: 4, hz: 493.88 }]; // Dan Tranh：D#3 G#3 C#4 F#4 B4

  // 环境稀疏点缀（每 6~12 秒一次，按当前幕选择）
  A.ambientEvent = function () {
    if (!ready() || A.paused) return;
    const act = A.ambAct || A.act || 1, pan = rand(-0.55, 0.55);
    if (act === 1) {
      const r = Math.random();
      if (r < 0.42) { const k = pickS('creak'); if (k) smp(k, { gain: 0.34, pitch: 1.5 + rand(-0.15, 0.2), pr: 0.05, pan, bus: 'W', dur: 0.5, fade: 0.2 }); else playLayers([{ s: 'tri', f0: 420, f1: 260, sw: 0.2, a: 0.06, h: 0.03, d: 0.22, g: 0.05, pan, bus: 'W', prio: 2 }]); }
      else if (r < 0.76) playLayers([{ s: 'nP', ft: 'lowpass', f0: 170, f1: 70, sw: 1.4, q: 0.8, a: 0.28, h: 0.25, d: 1.5, g: 0.24, pan, bus: 'W', prio: 2 }, { s: 'nP', ft: 'lowpass', f0: 95, sw: 1.6, q: 0.8, a: 0.35, h: 0.3, d: 1.7, g: 0.3, dly: 0.14, pan: -pan, bus: 'W', prio: 2 }]); // 远雷
      else playLayers([{ s: 'sine', f0: 1100, f1: 520, sw: 0.09, a: 0.004, h: 0, d: 0.12, g: 0.055, pan, bus: 'W', prio: 2 }, { s: 'sine', f0: 1420, f1: 700, sw: 0.07, a: 0.004, h: 0, d: 0.1, g: 0.035, dly: 0.16, pan: -pan, bus: 'W', prio: 2 }]); // 滴雨
    } else if (act === 2) {
      const r = Math.random();
      if (r < 0.55) playLayers([{ s: 'nP', ft: 'bandpass', f0: 280, f1: 720, sw: 1.5, q: 1.1, a: 0.7, h: 0.25, d: 1.2, g: 0.22, pan, bus: 'W', prio: 2 }]); // 风啸
      else { const k = pickS('bell'); if (k) smp(k, { gain: 0.24, pitch: 0.72, pr: 0.02, pan, bus: 'W', dur: 2.4, fade: 1.0 }); else playLayers([{ s: 'tri', f0: 196, a: 0.004, h: 0, d: 2.4, g: 0.055, pan, bus: 'W', prio: 2 }, { s: 'tri', f0: 392.5, a: 0.004, h: 0, d: 1.8, g: 0.022, bus: 'W', prio: 2 }]); }
    } else {
      const r = Math.random();
      if (r < 0.52) playLayers([{ s: 'sine', f0: 180, f1: 60, sw: 0.06, a: 0.002, h: 0.004, d: 0.1, g: 0.12, pan, bus: 'W', prio: 2 }, { s: 'sine', f0: 240, f1: 90, sw: 0.05, a: 0.002, d: 0.09, g: 0.07, dly: 0.14, pan: -pan, bus: 'W', prio: 2 }]); // 墨滴
      else { const k = pickS('gong', 'bell'); if (k) smp(k, { gain: 0.2, pitch: k === 'gong' ? 0.85 : 0.6, pr: 0.02, pan, bus: 'W', dur: 3.0, fade: 1.4 }); else playLayers([{ s: 'sine', f0: 98, a: 0.01, h: 0, d: 3.0, g: 0.075, pan, bus: 'W', prio: 2 }, { s: 'sine', f0: 147.2, a: 0.01, h: 0, d: 2.4, g: 0.04, bus: 'W', prio: 2 }, { s: 'sine', f0: 203, a: 0.01, h: 0, d: 1.8, g: 0.024, bus: 'W', prio: 2 }]); }
    }
  };

  // Boss 战配乐状态 / 战鼓 / 二阶段转折
  A.setBoss = function (on, phase, type) { A._boss = !!on; A._bossPhase = on ? (phase || 0) : 0; if (!on) A._bossType = ''; else if (type) A._bossType = type; };
  A.drum = function (vel, pitch, k) {
    if (!ready()) return; vel = vel === undefined ? 1 : vel; const p = pitch || 1;
    const kd = pickS((k !== undefined && Math.abs(k) >= 2) ? 'war_drum' : 'taiko', 'taiko', 'war_drum');
    if (kd) { smp(kd, { gain: (kd === 'war_drum' ? 0.78 : 0.68) * vel, pitch: p * (1 + (k || 0) * 0.015), pr: 0.04, pan: (k ? (k % 2 ? 0.12 : -0.12) : 0), bus: 'M', dur: kd === 'war_drum' ? 1.3 : 0.75, fade: 0.3 }); return; }
    playLayers([{ s: 'sine', f0: 104 * p, f1: 46 * p, sw: 0.075, a: 0.001, h: 0.02, d: 0.24, g: 0.5 * vel, bus: 'M', prio: 0 }, { s: 'nP', ft: 'lowpass', f0: 700 * p, f1: 130 * p, sw: 0.06, q: 0.8, a: 0.001, h: 0.012, d: 0.1, g: 0.3 * vel, bus: 'M', prio: 1 }]);
  };
  A.bossPhase = function (type) {
    if (!ready()) return;
    const L = [
      { s: 'nP', ft: 'bandpass', f0: 180, f1: 3200, sw: 0.85, q: 1.4, a: 0.75, h: 0.03, d: 0.25, g: 0.34, bus: 'W', prio: 0 },   // 反向吸气
      { s: 'sine', f0: 120, f1: 42, sw: 0.10, a: 0.002, h: 0.05, d: 0.9, g: 0.56, dly: 0.86, bus: 'P', prio: 0 },
      { s: 'nP', ft: 'lowpass', f0: 2400, f1: 120, sw: 0.4, q: 0.8, a: 0.002, h: 0.04, d: 0.7, g: 0.4, dly: 0.86, bus: 'I', prio: 0 },
      { s: 'saw', f0: 58, f1: 30, sw: 0.9, ft: 'lowpass', fc: 300, fq: 1.6, a: 0.03, h: 0.08, d: 1.3, g: 0.2, dly: 0.86, bus: 'I', prio: 1 },
    ];
    const gong = [1, 1.48, 2.05, 2.76, 3.4];
    for (let i = 0; i < gong.length; i++) L.push({ s: 'sine', f0: 128 * gong[i], a: 0.006, h: 0, d: 2.6 - i * 0.25, g: 0.12 / (1 + i * 0.5), dly: 0.86, pan: (i % 2 ? 0.25 : -0.25), bus: 'W', prio: 2 });
    playLayers(L);
    const kg = pickS('gong');
    if (kg) smp(kg, { gain: 0.8, pitch: 0.9, pr: 0.02, dly: 0.86, bus: 'W' });
    else { const kb = pickS('bell'); if (kb) smp(kb, { gain: 0.55, pitch: 0.7, pr: 0.02, dly: 0.86, bus: 'W', dur: 2.4, fade: 1.0 }); }
  };
  A.bossUltCue = function (type) {
    if (!ready()) return;
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 160, f1: 2600, sw: 0.75, q: 1.3, a: 0.65, h: 0.02, d: 0.2, g: 0.32, bus: 'W', prio: 0 },
      { s: 'sine', f0: 108, f1: 40, sw: 0.12, a: 0.002, h: 0.05, d: 0.9, g: 0.52, dly: 0.78, bus: 'P', prio: 0 },
      { s: 'nP', ft: 'lowpass', f0: 2000, f1: 110, sw: 0.4, q: 0.8, a: 0.002, h: 0.04, d: 0.6, g: 0.34, dly: 0.78, bus: 'I', prio: 0 },
    ]);
    const kg = pickS('gong'); if (kg) smp(kg, { gain: 0.62, pitch: 1.02, dly: 0.78, bus: 'W', dur: 2.2, fade: 1.0 });
  };
  A.bossSpawn = function (type, isMid) {
    if (!ready()) return; const t = now(); A._bossType = type || '';
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 200, f1: 2800, sw: 0.5, q: 1.3, a: 0.4, h: 0.02, d: 0.2, g: 0.18, bus: 'W', prio: 1 },
      { s: 'sine', f0: 96, f1: 40, sw: 0.25, a: 0.002, h: 0.04, d: 0.8, g: 0.56, dly: 0.42, bus: 'P', prio: 0 },
      { s: 'nP', ft: 'lowpass', f0: 2200, f1: 100, sw: 0.4, q: 0.7, a: 0.002, h: 0.04, d: 0.5, g: 0.34, dly: 0.42, bus: 'I', prio: 0 },
    ]);
    const kg = pickS('gong');
    if (kg) smp(kg, { gain: isMid ? 0.55 : 0.86, pitch: type === 'wuxiang' ? 0.8 : 0.95, dly: 0.42, bus: 'W', dur: 3.0, fade: 1.2 });
    else { const kb = pickS('bell'); if (kb) smp(kb, { gain: 0.5, pitch: 0.8, dly: 0.42, bus: 'W', dur: 2.4, fade: 1.0 }); }
    // 类型主题动机
    if (type === 'general') { A.drum(0.95, 0.9, 0); A.drum(0.7, 0.9, 1); playLayers([{ s: 'saw', f0: 98, f1: 130, sw: 0.6, ft: 'lowpass', fc: 600, fq: 2, a: 0.25, h: 0.2, d: 0.5, g: 0.12, dly: 0.5, bus: 'I', prio: 2 }]); }
    else if (type === 'painter') playLayers([{ s: 'saw', f0: 330, f1: 262, sw: 0.6, ft: 'lowpass', fc: 900, fq: 3, a: 0.15, h: 0.1, d: 0.7, g: 0.07, dly: 0.46, bus: 'W', prio: 2, vib: { hz: 5.5, cents: 22 } }]);
    else if (type === 'wuxiang') playLayers([{ s: 'sine', f0: 196, f1: 147, sw: 1.0, a: 0.3, h: 0.2, d: 1.2, g: 0.09, dly: 0.4, bus: 'W', prio: 2, vib: { hz: 3.2, cents: 16 } }, { s: 'sine', f0: 104, f1: 78, sw: 1.0, a: 0.3, h: 0.2, d: 1.2, g: 0.12, dly: 0.45, bus: 'P', prio: 2 }]);
    else if (type === 'tiger') playLayers([{ s: 'saw', f0: 74, f1: 46, sw: 0.6, ft: 'lowpass', fc: 420, fq: 2.4, a: 0.08, h: 0.1, d: 0.7, g: 0.22, dly: 0.4, bus: 'I', prio: 1, vib: { hz: 24, cents: 60 } }, { s: 'nP', ft: 'bandpass', f0: 620, f1: 240, sw: 0.6, q: 1.4, a: 0.08, h: 0.08, d: 0.6, g: 0.18, dly: 0.4, bus: 'W', prio: 1 }]);
    else if (type === 'bride') { const kp = pickS('paper_rustle'); if (kp) smp(kp, { gain: 0.6, pitch: 1.3, dly: 0.44, pan: 0.2, bus: 'W', dur: 0.4 }); playLayers([{ s: 'tri', f0: mtof(24), a: 0.003, h: 0, d: 1.2, g: 0.08, dly: 0.46, bus: 'W', prio: 2 }, { s: 'tri', f0: mtof(28), a: 0.003, h: 0, d: 1.2, g: 0.07, dly: 0.54, bus: 'W', prio: 2 }]); }
    else if (type === 'judge') { playLayers([{ s: 'nP', ft: 'bandpass', f0: 900, f1: 320, sw: 0.07, q: 3, a: 0.001, h: 0.006, d: 0.12, g: 0.3, dly: 0.42, bus: 'D', prio: 1 }, { s: 'sine', f0: 72, f1: 38, sw: 0.2, a: 0.002, h: 0.03, d: 0.5, g: 0.4, dly: 0.42, bus: 'P', prio: 1 }]); }
  };

  // 墨意已满（挥毫就绪）
  A.ready = function () {
    if (!ready() || !throttle('ultReady', 1200)) return;
    const t = now();
    playLayers([
      { s: 'tri', f0: mtof(24), a: 0.003, h: 0, d: 0.75, g: 0.15, pan: -0.12, bus: 'W', prio: 0 },
      { s: 'tri', f0: mtof(31), a: 0.003, h: 0, d: 0.85, g: 0.14, dly: 0.11, pan: 0.12, bus: 'W', prio: 0 },
      { s: 'sine', f0: mtof(36), a: 0.003, h: 0, d: 0.9, g: 0.09, dly: 0.22, bus: 'W', prio: 0 },
      { s: 'sine', f0: 84, f1: 60, sw: 0.3, a: 0.03, h: 0.03, d: 0.4, g: 0.26, bus: 'P', prio: 1 },
      { s: 'nW', ft: 'highpass', f0: 6000, a: 0.06, h: 0, d: 0.5, g: 0.04, dly: 0.08, bus: 'W', prio: 2 },
    ]);
    smp('bell', { gain: 0.32, pitch: 1.62, pr: 0.02, dly: 0.03, pan: 0.12, bus: 'W', dur: 1.1, fade: 0.5 });
    smp('woodblock', { gain: 0.3, pitch: 1.12, dly: 0.01, pan: -0.1, bus: 'W', dur: 0.22, fade: 0.08 });
  };

  // 低血量心跳（在游戏 updateHUD 中逐帧喂 dt 与 hp 比例）
  A.lowHp = function (dt, ratio) {
    const on = ratio > 0 && ratio < 0.3;
    if (A._lowOn === undefined) A._lowOn = false;
    if (on !== A._lowOn) {
      A._lowOn = on; A._lowAcc = 0;
      if (A.buses && !A.offline) { if (!A._duckTO) duckTo(on ? 0.66 : 1, on ? 0.74 : 1, on ? 0.25 : 0.4); }
    }
    if (!on || !A.ctx || A.paused) { A._lowAcc = 0; return; }
    A._lowAcc += dt || 0;
    const iv = 0.86 - (0.3 - ratio) * 1.6;
    if (A._lowAcc >= iv) {
      A._lowAcc = 0; if (!ready()) return;
      const g = clamp(0.5 + (0.3 - ratio) * 1.4, 0.5, 0.95);
      playLayers([
        { s: 'sine', f0: 66, f1: 40, sw: 0.045, a: 0.004, h: 0.018, d: 0.105, g: 0.66 * g, bus: 'P', prio: 0 },
        { s: 'sine', f0: 58, f1: 36, sw: 0.045, a: 0.004, h: 0.02, d: 0.15, g: 0.46 * g, dly: 0.165, bus: 'P', prio: 0 },
        { s: 'nP', ft: 'lowpass', f0: 150, f1: 80, sw: 0.1, q: 0.8, a: 0.006, h: 0.02, d: 0.12, g: 0.16 * g, bus: 'D', prio: 2 },
      ]);
    }
  };

  // 玩家脚步（按幕/地形换材质：竹径草地 / 雪地 / 墨渊石地 / 木栈道）
  A.footstep = function (phase, act, area) {
    if (!ready() || !throttle('step', 130)) return;
    act = act || 1; area = area || 0;
    const surf = act === 2 ? 'snow' : act === 3 ? 'stone' : (area === 0 ? 'grass' : (area === 1 ? 'wood' : 'stone'));
    const key = surf === 'snow' ? 'foot_snow' : surf === 'grass' ? 'foot_grass' : surf === 'wood' ? 'foot_wood' : 'foot_stone';
    const pan = Math.sin((phase || 0) * 0.5) * 0.16;
    if (hasS(key)) smp(key, { gain: surf === 'snow' ? 0.32 : 0.25, pitch: surf === 'wood' ? 0.86 : 0.94, pr: 0.07, pan, bus: 'D', dur: 0.24, fade: 0.08 });
    else playLayers([{ s: 'nP', ft: 'bandpass', f0: 420, f1: 190, sw: 0.05, q: 1.2, a: 0.003, h: 0.004, d: 0.05, g: 0.12, pan, bus: 'D', prio: 2 }]);
  };

  // 妖魔出场小音（按类型）
  A.spawn = function (type, elite) {
    if (!ready() || !throttle('spawn', 55)) return;
    const j = 1 + rand(-0.05, 0.05), pan = rand(-0.35, 0.35);
    if (type === 'wolf') playLayers([{ s: 'saw', f0: 96 * j, f1: 70 * j, sw: 0.18, ft: 'lowpass', fc: 520, fq: 1.4, a: 0.02, h: 0.03, d: 0.16, g: 0.1, pan, bus: 'D', prio: 2 }, { s: 'nP', ft: 'bandpass', f0: 380, f1: 220, sw: 0.2, q: 1.2, a: 0.03, h: 0.02, d: 0.18, g: 0.1, pan, bus: 'W', prio: 2 }]);
    else if (type === 'puppet') { if (hasS('paper_rustle')) smp('paper_rustle', { gain: 0.32, pitch: 1.15 * j, pan, bus: 'D', dur: 0.22, fade: 0.08 }); else playLayers([{ s: 'nP', ft: 'bandpass', f0: 1900, f1: 900, sw: 0.12, q: 1.3, a: 0.02, h: 0.02, d: 0.12, g: 0.12, pan, bus: 'D', prio: 2 }]); }
    else if (type === 'crow') playLayers([{ s: 'nW', ft: 'bandpass', f0: 1500 * j, f1: 2600, sw: 0.07, q: 3.5, a: 0.008, h: 0.01, d: 0.08, g: 0.1, dly: 0.07, pan, bus: 'D', prio: 2 }, { s: 'saw', f0: 520 * j, f1: 330, sw: 0.08, ft: 'bandpass', fc: 1300, fq: 4, a: 0.01, h: 0.01, d: 0.08, g: 0.06, dly: 0.03, pan, bus: 'D', prio: 2 }]);
    else if (type === 'brute' || type === 'guard') { if (hasS('hit_soft_m')) smp('hit_soft_m', { gain: 0.45, pitch: 0.82, pan, bus: 'P', dur: 0.2 }); playLayers([{ s: 'sine', f0: 86 * j, f1: 46, sw: 0.12, a: 0.004, h: 0.012, d: 0.16, g: 0.26, pan, bus: 'P', prio: 2 }]); }
    else if (type === 'spider') playLayers([{ s: 'nW', ft: 'bandpass', f0: 3200, f1: 2100, sw: 0.07, q: 4.5, a: 0.002, h: 0.006, d: 0.06, g: 0.07, pan, bus: 'D', prio: 2 }, { s: 'nW', ft: 'bandpass', f0: 3600, f1: 2200, sw: 0.06, q: 4.5, a: 0.002, h: 0.006, d: 0.05, g: 0.05, dly: 0.06, pan: -pan, bus: 'D', prio: 2 }]);
    else if (type === 'archer') playLayers([{ s: 'tri', f0: 280 * j, f1: 360, sw: 0.12, a: 0.02, h: 0.01, d: 0.1, g: 0.08, pan, bus: 'D', prio: 2 }, { s: 'nW', ft: 'bandpass', f0: 2400, f1: 900, sw: 0.08, q: 2.5, a: 0.006, h: 0.006, d: 0.07, g: 0.06, pan, bus: 'D', prio: 2 }]);
    else if (type === 'assassin') playLayers([{ s: 'nP', ft: 'bandpass', f0: 1800, f1: 420, sw: 0.16, q: 1.6, a: 0.03, h: 0.01, d: 0.16, g: 0.14, pan, bus: 'D', prio: 2 }]);
    else playLayers([{ s: 'nP', ft: 'bandpass', f0: 700, f1: 300, sw: 0.12, q: 1.4, a: 0.02, h: 0.02, d: 0.12, g: 0.1, pan, bus: 'D', prio: 2 }]);
    if (elite) playLayers([{ s: 'sine', f0: 70, f1: 44, sw: 0.18, a: 0.004, h: 0.02, d: 0.26, g: 0.32, pan, bus: 'P', prio: 2 }, { s: 'tri', f0: mtof(12), a: 0.003, h: 0, d: 0.5, g: 0.045, pan, bus: 'W', prio: 2 }]);
  };

  // 墨染转场（区域切换）：'in' 旧景化墨下沉 / 'out' 新景自纸上生
  A.inkWipe = function (dir) {
    if (!ready()) return;
    const up = dir === 'out';
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: up ? 190 : 3600, f1: up ? 4200 : 180, sw: up ? 0.48 : 0.42, q: 1.1, a: up ? 0.12 : 0.03, h: 0.06, d: up ? 0.42 : 0.4, g: 0.32, bus: 'W', prio: 0 },
      { s: 'sine', f0: up ? 48 : 110, f1: up ? 92 : 40, sw: 0.45, a: 0.05, h: 0.05, d: 0.5, g: 0.34, bus: 'P', prio: 0 },
      { s: 'nW', ft: 'highpass', f0: up ? 2600 : 4200, sw: 0.3, q: 0.7, a: up ? 0.28 : 0.02, h: 0.02, d: 0.28, g: 0.09, bus: 'D', prio: 1 },
    ]);
    if (hasS('paper_rustle')) smp('paper_rustle', { gain: 0.55, pitch: up ? 1.25 : 0.85, pr: 0.05, dly: 0.04, bus: 'W', dur: 0.45, fade: 0.18 });
    smp('swish_heavy', { gain: 0.55, pitch: up ? 1.22 : 0.8, pr: 0.04, dly: 0.02, bus: 'W', dur: 0.3, fade: 0.1 });
    if (up) { pluck(12, 0.14, now() + 0.1, 1.8); pluck(19, 0.12, now() + 0.22, 1.8); }
  };

  // 清波完成
  A.waveClear = function (n, opts) {
    if (!ready()) return; opts = opts || {};
    const p = Math.pow(2, Math.min(5, (n || 0) % 5) / 12), t = now();
    playLayers([
      { s: 'sine', f0: 190 * p, a: 0.004, h: 0, d: 1.1, g: 0.12, pan: -0.2, bus: 'W', prio: 1 },
      { s: 'sine', f0: 284 * p, a: 0.004, h: 0, d: 0.9, g: 0.06, pan: 0.2, bus: 'W', prio: 1 },
      { s: 'sine', f0: 84, f1: 48, sw: 0.2, a: 0.002, h: 0.03, d: 0.5, g: 0.34, bus: 'P', prio: 0 },
    ]);
    [0, 4, 7].forEach((sm, i) => pluck(12 + sm, 0.2 - i * 0.02, t + 0.08 + i * 0.09, 1.4));
    const kg = pickS('gong'); if (kg) smp(kg, { gain: 0.42, pitch: 1.15 * p, pr: 0.02, dly: 0.02, bus: 'W', dur: 1.8, fade: 0.9 });
    if (hasS('paper_rustle')) smp('paper_rustle', { gain: 0.42, pitch: 1.15, dly: 0.03, pan: 0.15, bus: 'W', dur: 0.3, fade: 0.12 });
  };

  // 成就达成
  A.achievement = function () {
    if (!ready() || !throttle('ach', 400)) return;
    const t = now();
    playLayers([
      { s: 'nP', ft: 'lowpass', f0: 1300, f1: 260, sw: 0.08, q: 0.8, a: 0.002, h: 0.01, d: 0.16, g: 0.3, bus: 'P', prio: 0 },
      { s: 'sine', f0: 88, f1: 50, sw: 0.1, a: 0.002, h: 0.015, d: 0.24, g: 0.34, bus: 'P', prio: 0 },
    ]);
    [12, 16, 19].forEach((sm, i) => { pluck(sm, 0.2, t + 0.05 + i * 0.075, 1.3); playLayers([{ s: 'tri', f0: mtof(sm), a: 0.003, h: 0, d: 0.8, g: 0.06, dly: 0.05 + i * 0.075, pan: (i % 2 ? 0.2 : -0.2), bus: 'W', prio: 1 }]); });
    if (hasS('paper_rustle')) smp('paper_rustle', { gain: 0.38, pitch: 1.2, dly: 0.02, bus: 'W', dur: 0.24, fade: 0.1 });
    smp('stamp', { gain: 0.55, bus: 'P', dur: 0.5, fade: 0.16 });
    smp('woodblock', { gain: 0.32, pitch: 1.18, dly: 0.015, pan: 0.12, bus: 'W', dur: 0.26, fade: 0.1 });
  };

  // 墨影留身（闪避取消普攻瞬间）
  A.shadowPlant = function () {
    if (!ready()) return;
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 560, f1: 170, sw: 0.1, q: 2.8, a: 0.002, h: 0.01, d: 0.12, g: 0.3, bus: 'D', prio: 0 },
      { s: 'sine', f0: 140, f1: 54, sw: 0.1, a: 0.002, h: 0.008, d: 0.16, g: 0.34, bus: 'P', prio: 0 },
      { s: 'tri', f0: 520, f1: 300, sw: 0.12, a: 0.004, h: 0, d: 0.13, g: 0.05, bus: 'W', prio: 2 },
    ]);
    if (hasS('hit_glass_l')) smp('hit_glass_l', { gain: 0.26, pitch: 0.8, pan: 0.1, bus: 'D', dur: 0.24, fade: 0.1 });
    smp('splat_wet', { gain: 0.36, pitch: 1.3, pr: 0.05, pan: 0.1, bus: 'D', dur: 0.3, fade: 0.12 });
  };

  // 腾空 / 重跃起跳
  A.leap = function (power) {
    if (!ready() || !throttle('leap', 90)) return;
    const p = clamp(power || 1, 0.5, 2), j = 1 + rand(-0.03, 0.03);
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 300 * j, f1: 1500 * j, sw: 0.2, q: 1.1, a: 0.03, h: 0.03, d: 0.2, g: 0.26, bus: 'W', prio: 0 },
      { s: 'sine', f0: 96 * p, f1: 52, sw: 0.08, a: 0.002, h: 0.012, d: 0.16, g: 0.42, bus: 'P', prio: 0 },
      { s: 'nW', ft: 'lowpass', f0: 1200, f1: 200, sw: 0.08, q: 0.7, a: 0.002, h: 0.01, d: 0.1, g: 0.2, bus: 'D', prio: 1 },
    ]);
    if (hasS('cloth')) smp('cloth', { gain: 0.5, pitch: 0.9, pan: -0.1, bus: 'W', dur: 0.3, fade: 0.1 });
    if (hasS('swing_slice')) smp('swing_slice', { gain: 0.42, pitch: 0.85, dly: 0.03, bus: 'W', dur: 0.28, fade: 0.1 });
    smp('swish_heavy', { gain: 0.6, pitch: 0.86, pr: 0.05, dly: 0.01, bus: 'W', dur: 0.26, fade: 0.08 });
  };

  // 暂停 / 恢复
  A.pauseIn = function () {
    if (!ready()) return;
    playLayers([{ s: 'nP', ft: 'bandpass', f0: 700, f1: 380, sw: 0.16, q: 1.2, a: 0.03, h: 0.02, d: 0.16, g: 0.2, bus: 'D', prio: 0 }, { s: 'sine', f0: 196, f1: 174, sw: 0.2, a: 0.004, h: 0, d: 0.34, g: 0.1, dly: 0.03, bus: 'W', prio: 1 }]);
    if (hasS('paper_rustle')) smp('paper_rustle', { gain: 0.34, pitch: 0.85, dur: 0.24, fade: 0.1, bus: 'D' });
  };
  A.resume = function () {
    if (!ready()) return;
    playLayers([{ s: 'nP', ft: 'bandpass', f0: 420, f1: 900, sw: 0.12, q: 1.2, a: 0.02, h: 0.01, d: 0.12, g: 0.16, bus: 'D', prio: 0 }, { s: 'tri', f0: mtof(24), a: 0.003, h: 0, d: 0.4, g: 0.08, dly: 0.04, bus: 'W', prio: 1 }]);
  };

  // 心法抉择（顿悟选卡）
  A.boonReveal = function () {
    if (!ready()) return;
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 900, f1: 2600, sw: 0.3, q: 1.1, a: 0.15, h: 0.05, d: 0.3, g: 0.2, bus: 'W', prio: 0 },
      { s: 'sine', f0: 147, a: 0.2, h: 0.1, d: 0.7, g: 0.09, bus: 'W', prio: 1 },
      { s: 'sine', f0: 220, a: 0.2, h: 0.1, d: 0.7, g: 0.06, dly: 0.05, bus: 'W', prio: 1 },
    ]);
    if (hasS('scroll')) smp('scroll', { gain: 0.5, pitch: 1.05, dly: 0.02, bus: 'W', dur: 0.7, fade: 0.25 });
  };
  A.boonPick = function () {
    if (!ready()) return;
    playLayers([
      { s: 'nP', ft: 'lowpass', f0: 1500, f1: 280, sw: 0.07, q: 0.8, a: 0.001, h: 0.008, d: 0.12, g: 0.32, bus: 'P', prio: 0 },
      { s: 'sine', f0: 92, f1: 54, sw: 0.08, a: 0.002, h: 0.012, d: 0.2, g: 0.36, bus: 'P', prio: 0 },
      { s: 'tri', f0: mtof(24), a: 0.003, h: 0, d: 0.7, g: 0.1, dly: 0.04, pan: -0.15, bus: 'W', prio: 1 },
      { s: 'tri', f0: mtof(31), a: 0.003, h: 0, d: 0.7, g: 0.09, dly: 0.12, pan: 0.15, bus: 'W', prio: 1 },
    ]);
    smp('stamp', { gain: 0.6, bus: 'P', dur: 0.5, fade: 0.16 });
    smp('woodblock', { gain: 0.42, pitch: 1.04, pr: 0.04, dly: 0.02, pan: -0.1, bus: 'W', dur: 0.3, fade: 0.12 });
  };

  // 斩落飞行墨弹（projectile cut）
  A.projectileCut = function (n) {
    if (!ready() || !throttle('cutOrb', 30)) return;
    const p = Math.min(1.4, 1 + 0.06 * ((n || 1) - 1)), pan = rand(-0.3, 0.3);
    playLayers([
      { s: 'tri', f0: 2600 * p, f1: 1900 * p, sw: 0.06, a: 0.001, h: 0, d: 0.12, g: 0.08, pan, bus: 'D', prio: 1 },
      { s: 'nW', ft: 'bandpass', f0: 4200 * p, f1: 2200 * p, sw: 0.07, q: 4, a: 0.001, h: 0.003, d: 0.07, g: 0.12, pan, bus: 'D', prio: 1 },
      { s: 'nP', ft: 'bandpass', f0: 700, f1: 240, sw: 0.08, q: 2.4, a: 0.002, h: 0.004, d: 0.08, g: 0.12, pan: -pan, bus: 'D', prio: 2 },
    ]);
    if (hasS('hit_glass_l')) smp('hit_glass_l', { gain: 0.24, pitch: 1.25 * p, pan: -pan, bus: 'D', dur: 0.2, fade: 0.08 });
  };

  // 无尽墨渊开场 / 结局长音
  A.endlessStart = function () {
    if (!ready()) return; const t = now();
    playLayers([
      { s: 'nP', ft: 'bandpass', f0: 120, f1: 1600, sw: 2.2, q: 1.1, a: 1.6, h: 0.2, d: 0.8, g: 0.3, bus: 'W', prio: 0 },
      { s: 'sine', f0: 48, f1: 36, sw: 2.4, a: 0.8, h: 0.4, d: 1.4, g: 0.5, bus: 'P', prio: 0 },
      { s: 'nP', ft: 'lowpass', f0: 400, f1: 70, sw: 1.8, q: 0.8, a: 1.0, h: 0.3, d: 1.2, g: 0.26, bus: 'I', prio: 1 },
    ]);
    A.drum(1.0, 0.82, 0); A.drum(0.8, 0.82, 1);
    const kg = pickS('gong'); if (kg) smp(kg, { gain: 0.7, pitch: 0.78, dly: 0.05, bus: 'W', dur: 3.4, fade: 1.4 });
  };
  A.ending = function () {
    if (!ready()) return; const t = now();
    playLayers([
      { s: 'sine', f0: 82, a: 0.01, h: 0.1, d: 3.4, g: 0.26, bus: 'P', prio: 0 },
      { s: 'sine', f0: 123, a: 0.01, h: 0.1, d: 3.0, g: 0.14, pan: -0.2, bus: 'W', prio: 1 },
      { s: 'sine', f0: 164, a: 0.01, h: 0.1, d: 2.6, g: 0.1, pan: 0.2, bus: 'W', prio: 1 },
    ]);
    [0, 4, 7, 12, 16].forEach((sm, i) => { pluck(sm, 0.24 - i * 0.02, t + 0.15 + i * 0.22, 2.8); playLayers([{ s: 'tri', f0: mtof(sm), a: 0.004, h: 0, d: 2.4, g: 0.05, dly: 0.18 + i * 0.22, bus: 'W', prio: 2 }]); });
    const kb = pickS('bell'); if (kb) smp(kb, { gain: 0.45, pitch: 0.9, dly: 0.05, bus: 'W', dur: 3.2, fade: 1.4 });
  };

  // 墨马踏阵（铁笔大招）：真实马蹄声 + 嘶鸣
  A.gallop = function () {
    if (!ready() || !throttle('gallop', 380)) return;
    if (hasS('gallop')) smp('gallop', { gain: 0.62, pitch: 1.0, pr: 0.04, bus: 'W', dur: 1.35, fade: 0.35 });
    if (hasS('neigh')) smp('neigh', { gain: 0.46, pitch: 1.06, pr: 0.05, dly: 0.14, pan: rand(-0.3, 0.3), bus: 'W', dur: 0.95, fade: 0.3 });
  };

  window.InkAudio = A;
})();