/* 墨江湖 · 主控：第三人称镜头（鼠标锁定） / 侠客选择 / 输入 / 流程 / 波次 / 界面 */
(function () {
  const PAL = InkFX.PAL, D = GameData;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (k) => k * k * (3 - 2 * k);
  const easeOut = (k) => 1 - Math.pow(1 - k, 3);
  const rand = (a, b) => a + Math.random() * (b - a);
  const angDiff = (a, b) => { let d = (a - b + Math.PI) % TAU; if (d < 0) d += TAU; return d - Math.PI; };
  const lerpAngle = (a, b, t) => a + angDiff(b, a) * t;
  const $ = (id) => document.getElementById(id);
  const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  function cn(n) {
    if (n <= 10) return n === 10 ? '十' : CN[n];
    if (n < 20) return '十' + CN[n - 10];
    if (n < 100) { const t = Math.floor(n / 10), o = n % 10; return CN[t] + '十' + (o ? CN[o] : ''); }
    return String(n);
  }
  const SAVE_KEY = 'mojianghu_save_v2';

  class Game {
    constructor() {
      this.canvas = $('game-canvas');
      this.audio = window.InkAudio; this.D = D;
      this.time = 0; this.state = 'title'; this.last = performance.now();
      this.keys = {}; this.mouse = { x: 0, y: 0, leftDown: false, rightDown: false };
      this.locked = false; this.isTouch = false; this.camYawVisual = Math.PI;
      this.cam = { yaw: Math.PI, pitch: 0.3, dist: 7.0 }; this.camDist = 7.0; this.camFov = 55;
      this.focus = { x: 0, y: 1.65, z: 8.5 };
      this.save = this.loadSave();
      this.heroId = 'wuming'; this.hero = D.heroes[0];
      this.enemies = []; this.projectiles = []; this.pickups = []; this.timers = [];
      this.boss = null; this.bossWave = false; this.pendingSpawns = 0; this.clearing = false;
      this.actIndex = 0; this.areaIdx = 0; this.endless = false; this.endlessWave = 0; this.waveIdx = 0; this.waveState = 'intro'; this.waveTimer = 0;
      this.gate = { active: false, x: 0, z: 0, t: 0, nextArea: 0, open: 0 }; this.transition = null; this.inkWipe = 0; this.gateEmitT = 0;
      this.hitstop = 0; this.wdt = 0; this.pdt = 0; this.shake = 0; this.hurtFlash = 0; this.flash = 0; this.warmFx = 0; this.fadePulse = 0; this.ultFx = 0;
      this.camPunch = { amp: 0, sx: 0, sy: -0.65, t: 0, decay: 22 }; this.camFovJ = { amp: 0, t: 0 }; this.camRollJ = { amp: 0, t: 0 }; this.impactFx = 0; this.ultCam = null; this.ultDur = 1.95;
      this.slowmoT = 0; this.slowmoFactor = 0.35; this.webZones = [];
      this.score = 0; this.kills = 0; this.maxCombo = 0; this.pendingBoons = 0; this.storyNext = null; this.storyGuard = 0;
      this.initThree();
      this.initUI();
      this.initEntities();
      this.setHero(this.save.hero || 'wuming', true);
      this.resetRun();
      this.bindUI();
      this.bindInput();
      document.addEventListener('fullscreenchange', () => { this.updateFullscreenUI(); this.onResize(); });
      document.addEventListener('webkitfullscreenchange', () => { this.updateFullscreenUI(); this.onResize(); });
      this.updateFullscreenUI();
      this.applyMenuScene();
      requestAnimationFrame((t) => this.loop(t));
    }

    loadSave() {
      const base = { best: 0, bestCombo: 0, endlessUnlocked: false, hero: 'wuming', bestActs: 0, bestLayers: 0, bestEndless: 0, totalKills: 0, totalBosses: 0, runs: 0, heroesUsed: {}, achievements: {} };
      try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); return Object.assign(base, s, { heroesUsed: s.heroesUsed || {}, achievements: s.achievements || {} }); }
      catch (e) { return base; }
    }
    writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) { /* ignore */ } }

    // ================= 渲染环境 =================
    initThree() {
      const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
      this.basePR = Math.min(window.devicePixelRatio || 1, 1.5); this.renderScale = 1; this.fpsEma = 1 / 60; this.qTimer = 0;
      renderer.setPixelRatio(this.basePR);
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      renderer.setClearColor(0xece6d6, 1);
      this.renderer = renderer;
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 380);
      this.camera.position.set(0, 4.2, 15.5);
      this.world = new InkWorld(this.scene, this.camera);
      this.fx = new InkFX.WorldFX(this.scene, this.camera);
      window.FX = this.fx;
      this.post = new InkPost(renderer);
      this.post.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
      window.addEventListener('resize', () => this.onResize());
      this._v = new THREE.Vector3(); this._q = new THREE.Quaternion();
    }
    onResize() {
      const w = window.innerWidth, h = window.innerHeight;
      this.basePR = Math.min(window.devicePixelRatio || 1, 1.5);
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(this.basePR * this.renderScale);
      this.renderer.setSize(w, h, false);
      this.post.setSize(w, h, this.renderer.getPixelRatio());
    }
    applyRenderScale() {
      const pr = clamp(this.basePR * this.renderScale, 0.55, 2);
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
      this.post.setSize(window.innerWidth, window.innerHeight, pr);
    }

    initUI() {
      const ids = ['hud', 'hp-fill', 'hp-text', 'xp-fill', 'level-text', 'act-label', 'wave-label', 'combo', 'combo-num', 'score',
        'boss-bar', 'boss-name', 'boss-epithet', 'boss-fill', 'subtitle', 'tip-line', 'float-layer', 'banner', 'banner-small', 'banner-big', 'banner-sub',
        'reticle', 'stamp', 'stamp-text', 'screen-flash', 'screen-title', 'screen-story', 'screen-boon', 'screen-pause', 'screen-over',
        'btn-start', 'btn-endless-title', 'title-best', 'btn-story-next', 'story-kicker', 'story-title', 'story-body', 'boon-cards',
        'btn-resume', 'btn-pause-mute', 'btn-pause-restart', 'btn-pause-menu', 'btn-over-retry', 'btn-over-menu', 'btn-mute',
        'over-kicker', 'over-title', 'over-stats', 'cd-dash', 'cd-skill', 'skill-dash', 'skill-ult', 'skill-attack', 'skill-skill', 'ult-fill', 'ult-name',
        'skill-icon-skill', 'skill-skill-name', 'hero-select', 'hero-desc', 'gate-hint', 'layer-label', 'title-stats', 'btn-open-codex', 'screen-codex', 'codex-stats', 'ach-grid', 'reset-confirm', 'btn-open-reset', 'btn-reset-yes', 'btn-reset-no', 'btn-codex-close', 'ach-toast', 'btn-fullscreen', 'title-fs-hint'];
      this.ui = {}; for (const id of ids) this.ui[id] = $(id);
      this.screens = ['screen-title', 'screen-story', 'screen-boon', 'screen-pause', 'screen-over', 'screen-codex'];
      this.gateHint = $('gate-hint');
      // 侠客选择卡
      const sel = this.ui['hero-select'];
      sel.innerHTML = D.heroes.map(h => `<button class="hero-card" data-id="${h.id}" type="button">
        <span class="hero-seal">${h.seal}</span>
        <span class="hero-info"><b>${h.title} · ${h.name}</b><i>${h.skillGlyph} ${h.skillName}</i><em>${h.trait}</em></span>
      </button>`).join('');
      sel.addEventListener('click', (e) => { const c = e.target.closest('.hero-card'); if (c) this.selectHero(c.dataset.id); });
      this.updateHeroCards();
    }
    updateHeroCards() {
      document.querySelectorAll('.hero-card').forEach(el => el.classList.toggle('active', el.dataset.id === this.heroId));
      const h = this.hero, d = this.ui['hero-desc'];
      if (d) d.innerHTML = `<b>${h.name}</b>　${h.skillDesc}`;
    }
    selectHero(id) {
      if (this.state !== 'title') return;
      if (id === this.heroId) { this.audio.click(); return; }
      this.setHero(id, false); this.audio.click();
      const p = this.p; p.x = 0; p.z = 2.6; p.facing = this.cam.yaw;
      this.fx.ring({ x: p.x, z: p.z, r0: 0.4, r1: 3.2, dur: 0.5, color: PAL.ink, thick: 0.15, fill: 0.3 });
      this.fx.paperSplash(p.x, 1.4, p.z, 12);
    }
    setHero(id, silent) {
      const h = D.heroes.find(x => x.id === id) || D.heroes[0]; this.heroId = h.id; this.hero = h;
      if (this.pm) { this.scene.remove(this.pm.group); if (this.pmShadow) this.scene.remove(this.pmShadow); }
      if (this.afterimages) for (const a of this.afterimages) this.scene.remove(a.group);
      this.pm = InkModels.createHero(h.id); this.scene.add(this.pm.group);
      this.pmShadow = InkModels.createShadow(h.id === 'tiebi' ? 1.08 : 0.95); this.scene.add(this.pmShadow);
      this.afterimages = [];
      for (let i = 0; i < 8; i++) {
        const s = InkModels.makeSilhouette(this.pm.visual, 0.5);
        s.group.visible = false; s.group.position.y = 0; s.mat.opacity = 0; this.scene.add(s.group);
        this.afterimages.push({ group: s.group, mat: s.mat, t: 0, dur: 0.3, active: false });
      }
      if (this.ui['skill-icon-skill']) this.ui['skill-icon-skill'].textContent = h.skillGlyph;
      if (this.ui['skill-skill-name']) this.ui['skill-skill-name'].textContent = h.skillName.slice(0, 2);
      this.updateHeroCards();
      if (this.audio && this.audio.setHero) this.audio.setHero(h.id);
      if (!silent) { this.save.hero = h.id; this.writeSave(); }
    }

    initEntities() {
      // 目标墨环
      const ringMat = new THREE.MeshBasicMaterial({ color: PAL.ink, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
      const ringGeo = new THREE.RingGeometry(0.45, 0.56, 28); ringGeo.rotateX(-Math.PI / 2);
      this.aimRing = new THREE.Mesh(ringGeo, ringMat); this.aimRing.position.y = 0.05; this.aimRing.renderOrder = 2; this.aimRing.visible = false; this.scene.add(this.aimRing);
      this.aimDot = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12).rotateX(-Math.PI / 2), ringMat.clone()); this.aimDot.position.y = 0.05; this.aimDot.visible = false; this.scene.add(this.aimDot);
      // 敌方弹丸池
      const pg = new THREE.SphereGeometry(1, 8, 6);
      for (let i = 0; i < 56; i++) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(pg, InkModels.M.ink2); body.scale.set(0.26, 0.26, 0.52); g.add(body);
        const core = new THREE.Mesh(pg, InkModels.M.glow); core.scale.setScalar(0.13); core.position.z = 0.28; g.add(core);
        g.visible = false; this.scene.add(g);
        this.projectiles.push({ active: false, x: 0, y: 1, z: 0, vx: 0, vz: 0, r: 0.42, dmg: 10, life: 0, mesh: g, trailT: 0 });
      }
      // 墨灵 / 血墨掉落池
      const og = new THREE.SphereGeometry(1, 8, 6);
      for (let i = 0; i < 90; i++) {
        const m = new THREE.Mesh(og, new THREE.MeshBasicMaterial({ color: 0x17171b }));
        m.visible = false; this.scene.add(m);
        this.pickups.push({ active: false, type: 'xp', x: 0, y: 0.4, z: 0, vx: 0, vz: 0, vy: 0, age: 0, value: 1, mesh: m });
      }
      // 墨门（通往下一处场景）
      const gg = new THREE.Group(); gg.visible = false; this.scene.add(gg); this.gateGroup = gg;
      const discMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uOpen: { value: 0 }, uInk: { value: new THREE.Color(0x0d0d11) }, uRed: { value: new THREE.Color(PAL.redBright) } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: InkFX.GLSL_NOISE + `
          uniform float uTime, uOpen; uniform vec3 uInk, uRed; varying vec2 vUv;
          void main(){
            vec2 p = (vUv - 0.5) * 2.0; float r = length(p); float ang = atan(p.y, p.x);
            float sw = fbm(vec2(ang * 1.4 + r * 4.2 - uTime * 2.4, r * 3.0 + uTime * 0.5));
            float sw2 = fbm(vec2(ang * 3.0 - r * 2.8 + uTime * 1.8, r * 5.0 + 1.3));
            float body = smoothstep(0.3, 0.68, sw * 0.72 + sw2 * 0.28 + (1.0 - r) * 0.32);
            float core = smoothstep(0.46, 0.0, r);
            float halo = smoothstep(0.98, 0.78, r);
            vec3 col = mix(uInk, uRed, clamp(core * 0.9 * smoothstep(0.25, 0.7, sw2) + halo * 0.22, 0.0, 1.0));
            float a = (body * 0.95 + 0.14) * smoothstep(1.02, 0.94, r) * uOpen;
            if(a < 0.01) discard;
            gl_FragColor = vec4(col, a);
          }`,
      });
      this.gateDisc = new THREE.Mesh(new THREE.CircleGeometry(1.95, 40), discMat); this.gateDisc.position.y = 2.35; this.gateDisc.renderOrder = 5; gg.add(this.gateDisc);
      this.gateRing = new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.17, 8, 44), new THREE.MeshBasicMaterial({ color: 0x141418 })); this.gateRing.position.y = 2.35; gg.add(this.gateRing);
      this.gateRing2 = new THREE.Mesh(new THREE.TorusGeometry(2.34, 0.06, 6, 44), new THREE.MeshBasicMaterial({ color: PAL.redBright })); this.gateRing2.position.y = 2.35; gg.add(this.gateRing2);
      const sideMat = new THREE.MeshBasicMaterial({ color: 0x17171b });
      for (const sx of [-2.7, 2.7]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.42, 3.8, 7), sideMat); c.position.set(sx, 1.9, 0); c.rotation.z = sx > 0 ? 0.16 : -0.16; gg.add(c); }
      const gpool = new THREE.Mesh(new THREE.CircleGeometry(3.4, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x17171b, transparent: true, opacity: 0.22, depthWrite: false })); gpool.position.y = 0.045; gpool.renderOrder = 2; gg.add(gpool);
    }

    // ================= 全屏 =================
    toggleFullscreen() {
      const d = document, el = d.documentElement;
      if (!d.fullscreenElement && !d.webkitFullscreenElement) {
        const rq = el.requestFullscreen || el.webkitRequestFullscreen;
        if (rq) { try { const pr = rq.call(el); if (pr && pr.catch) pr.catch(() => { }); } catch (e) { /* ignore */ } }
      } else {
        const ex = d.exitFullscreen || d.webkitExitFullscreen;
        if (ex) { try { const pr = ex.call(d); if (pr && pr.catch) pr.catch(() => { }); } catch (e) { /* ignore */ } }
      }
    }
    enterFullscreen() { if (!document.fullscreenElement && !document.webkitFullscreenElement) this.toggleFullscreen(); }
    updateFullscreenUI() {
      const on = !!(document.fullscreenElement || document.webkitFullscreenElement);
      const b = this.ui['btn-fullscreen']; if (b) b.textContent = on ? '退出全屏（F11）' : '全屏游玩（F11）';
      const hint = this.ui['title-fs-hint'];
      if (hint) hint.innerHTML = on ? '已开启全屏 · 祝你挥墨痛快' : '建议全屏游玩 · 按 <b>F11</b> 或点击「全屏游玩」 · 进入江湖时将自动开启全屏';
    }

    // ================= 指针锁定 =================
    requestLock() {
      if (this._noLock) return;
      try { if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) { const pr = this.canvas.requestPointerLock(); if (pr && pr.catch) pr.catch(() => { }); } } catch (e) { /* ignore */ }
    }
    unlock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* ignore */ } }

    // ================= 输入 =================
    bindUI() {
      const u = this.ui;
      u['btn-start'].addEventListener('click', () => this.titleStart(false));
      u['btn-endless-title'].addEventListener('click', () => this.titleStart(true));
      $('btn-story-next').addEventListener('click', () => this.advanceStory());
      $('btn-resume').addEventListener('click', () => this.togglePause());
      $('btn-pause-mute').addEventListener('click', () => this.toggleMute());
      $('btn-pause-restart').addEventListener('click', () => { this.audio.click(); this.hideAllScreens(); this.resetRun(true); this.beginAct(0); });
      $('btn-pause-menu').addEventListener('click', () => { this.audio.click(); this.backToTitle(); });
      $('btn-over-retry').addEventListener('click', () => { this.audio.click(); this.hideAllScreens(); this.resetRun(true); this.beginAct(0); });
      $('btn-over-menu').addEventListener('click', () => { this.audio.click(); this.backToTitle(); });
      u['btn-mute'].addEventListener('click', () => this.toggleMute());
      u['btn-open-codex'].addEventListener('click', () => this.openCodex());
      u['btn-codex-close'].addEventListener('click', () => this.closeCodex());
      u['btn-open-reset'].addEventListener('click', () => { this.audio.init(); this.audio.click(); u['reset-confirm'].classList.remove('hidden'); });
      u['btn-reset-no'].addEventListener('click', () => { this.audio.click(); u['reset-confirm'].classList.add('hidden'); });
      u['btn-reset-yes'].addEventListener('click', () => this.performReset());
      u['btn-fullscreen'].addEventListener('click', () => { this.audio.init(); this.audio.click(); this.toggleFullscreen(); });
      u['boon-cards'].addEventListener('click', (e) => {
        const card = e.target.closest('.boon-card'); if (!card) return;
        this.chooseBoon(card.dataset.id);
      });
      this.initTouch();
    }

    bindInput() {
      document.addEventListener('pointerlockchange', () => {
        this.locked = (document.pointerLockElement === this.canvas);
        if (!this.locked && this.state === 'playing' && !this._noLock) this.togglePause();
      });
      document.addEventListener('pointerlockerror', () => { this.locked = false; });
      window.addEventListener('keydown', (e) => {
        const c = e.code;
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault();
        if (e.repeat) return;
        if (c === 'F11' || c === 'KeyF') { e.preventDefault(); this.toggleFullscreen(); return; }
        if (c === 'KeyM') { this.toggleMute(); return; }
        if (this.state === 'playing') {
          this.keys[c] = true;
          if (c === 'KeyJ') this.tryAttack('key');
          else if (c === 'KeyE' || c === 'KeyR') this.trySkill('key');
          else if (c === 'Space' || c === 'ShiftLeft' || c === 'ShiftRight') this.tryDash();
          else if (c === 'KeyQ') this.tryUlt();
          else if (c === 'Escape' || c === 'KeyP') this.togglePause();
        } else if (this.state === 'paused') {
          if (c === 'Escape' || c === 'KeyP') this.togglePause();
        } else if (this.state === 'story') {
          if (c === 'Space' || c === 'Enter' || c === 'KeyJ') this.advanceStory();
        } else if (this.state === 'boon') {
          if (c === 'Digit1' || c === 'Numpad1') this.chooseBoonByIndex(0);
          else if (c === 'Digit2' || c === 'Numpad2') this.chooseBoonByIndex(1);
          else if (c === 'Digit3' || c === 'Numpad3') this.chooseBoonByIndex(2);
        } else if (this.state === 'title') {
          if (c === 'Enter') { if (!this.ui['screen-title'].classList.contains('hidden')) this.titleStart(false); }
        } else if (this.state === 'over') {
          if ((c === 'Enter' || c === 'Space') && this._overAt && this.time - this._overAt > 0.8) { this.audio.click(); this.hideAllScreens(); this.resetRun(); this.beginAct(0); }
        }
        if (this.state === 'playing' && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) this.keys[c] = true;
      });
      window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
      window.addEventListener('blur', () => { this.keys = {}; this.mouse.leftDown = false; if (this.state === 'playing') this.togglePause(); });
      window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.leftDown = false; if (e.button === 2) this.mouse.rightDown = false; });
      document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.togglePause(); });
      window.addEventListener('mousemove', (e) => {
        this.mouse.x = e.clientX; this.mouse.y = e.clientY;
        if (this.state !== 'playing') return;
        const mx = e.movementX || 0, my = e.movementY || 0;
        if (mx === 0 && my === 0) return;
        const sens = 0.0023;
        this.cam.yaw -= mx * sens;
        this.cam.pitch = clamp(this.cam.pitch + my * sens * 0.85, 0.03, 0.92);
      });
      this.canvas.addEventListener('mousedown', (e) => {
        if (this.state !== 'playing') return;
        e.preventDefault();
        if (!this.locked) this.requestLock();
        if (e.button === 0) { this.mouse.leftDown = true; this.tryAttack('mouse'); }
        else if (e.button === 2) { this.trySkill('mouse'); }
      });
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('touchstart', () => { if (this.audio && !this.audio.started) this.audio.init(); }, { passive: true });
    }

    initTouch() {
      this.touch = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
      const isTouch = ('ontouchstart' in window) && window.matchMedia('(pointer: coarse)').matches;
      if (!isTouch) return;
      this.isTouch = true;
      const style = document.createElement('style');
      style.textContent = `
        #touch-ui{position:absolute;inset:0;z-index:12;pointer-events:none;display:none;}
        body.touch-playing #touch-ui{display:block;}
        #stick-base{position:absolute;left:5vw;bottom:14vh;width:120px;height:120px;border-radius:50%;border:2px solid rgba(23,23,27,.45);background:rgba(236,230,214,.3);pointer-events:none;}
        #stick-knob{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px;border-radius:50%;background:rgba(23,23,27,.55);border:2px solid rgba(243,234,216,.5);}
        .tbtn{position:absolute;width:68px;height:68px;border-radius:50%;border:2px solid var(--ink);background:rgba(236,230,214,.78);font-family:var(--font-brush);font-size:28px;color:var(--ink);pointer-events:auto;display:flex;align-items:center;justify-content:center;box-shadow:2px 2px 0 rgba(23,23,27,.25);}
        .tbtn:active{background:var(--red);color:#f3ead8;}
        #t-attack{right:22px;bottom:120px;width:82px;height:82px;font-size:34px;}
        #t-skill{right:116px;bottom:150px;}
        #t-dash{right:112px;bottom:64px;}
        #t-ult{right:26px;bottom:36px;border-color:var(--red);color:var(--red);}
      `;
      document.head.appendChild(style);
      const wrap = document.createElement('div'); wrap.id = 'touch-ui';
      wrap.innerHTML = `<div id="stick-base"><div id="stick-knob"></div></div>
        <button class="tbtn" id="t-attack">斩</button><button class="tbtn" id="t-skill">技</button>
        <button class="tbtn" id="t-dash">闪</button><button class="tbtn" id="t-ult">墨</button>`;
      $('ui').appendChild(wrap);
      const knob = wrap.querySelector('#stick-knob'), base = wrap.querySelector('#stick-base');
      const zone = document.createElement('div');
      zone.style.cssText = 'position:absolute;left:0;top:0;bottom:0;width:50%;z-index:11;pointer-events:auto;display:none;'; zone.id = 'stick-zone'; $('ui').appendChild(zone);
      const start = (e) => { for (const t of e.changedTouches) if (this.touch.id === null) { this.touch.id = t.identifier; this.touch.ox = t.clientX; this.touch.oy = t.clientY; this.touch.active = true; base.style.left = (t.clientX - 60) + 'px'; base.style.top = (t.clientY - 60) + 'px'; base.style.bottom = 'auto'; knob.style.transform = 'translate(0,0)'; } };
      const move = (e) => { for (const t of e.changedTouches) if (t.identifier === this.touch.id) { let dx = t.clientX - this.touch.ox, dy = t.clientY - this.touch.oy; const l = Math.hypot(dx, dy), max = 52; if (l > max) { dx *= max / l; dy *= max / l; } this.touch.dx = dx / max; this.touch.dy = dy / max; knob.style.transform = `translate(${dx}px,${dy}px)`; } };
      const end = (e) => { for (const t of e.changedTouches) if (t.identifier === this.touch.id) { this.touch.id = null; this.touch.active = false; this.touch.dx = 0; this.touch.dy = 0; knob.style.transform = 'translate(0,0)'; } };
      zone.addEventListener('touchstart', start, { passive: true }); zone.addEventListener('touchmove', move, { passive: true }); zone.addEventListener('touchend', end, { passive: true }); zone.addEventListener('touchcancel', end, { passive: true });
      wrap.querySelector('#t-attack').addEventListener('touchstart', (e) => { e.preventDefault(); this.tryAttack('key'); }, { passive: false });
      wrap.querySelector('#t-skill').addEventListener('touchstart', (e) => { e.preventDefault(); this.trySkill('key'); }, { passive: false });
      wrap.querySelector('#t-dash').addEventListener('touchstart', (e) => { e.preventDefault(); this.tryDash(); }, { passive: false });
      wrap.querySelector('#t-ult').addEventListener('touchstart', (e) => { e.preventDefault(); this.tryUlt(); }, { passive: false });
      this.touchZone = zone;
    }

    // ================= 流程 =================
    hideAllScreens() { for (const id of this.screens) this.ui[id].classList.add('hidden'); }
    showScreen(id) { this.hideAllScreens(); this.ui[id].classList.remove('hidden'); }
    setPlayingClass(on) {
      document.body.classList.toggle('playing', on);
      if (this.touchZone) this.touchZone.style.display = on ? 'block' : 'none';
      document.body.classList.toggle('touch-playing', on && this.isTouch);
    }

    toggleMute() {
      const m = this.audio.toggleMute();
      this.ui['btn-mute'].classList.toggle('muted', m);
      $('btn-pause-mute').textContent = m ? '音 律 · 关' : '音 律 · 开';
      this.audio.click();
    }

    titleStart(endless) {
      this.audio.init(); this.audio.click();
      this.enterFullscreen();
      this.fadePulse = 0.85;
      this.resetRun(true); this.audio.setCombat(false);
      if (endless) { this.startEndless(); this.requestLock(); return; }
      this.showStory('intro', () => this.beginAct(0));
    }

    applyMenuScene() {
      if (this.world.act !== 1 || this.world.area !== 0) this.world.setAct(1, false, 0);
      this.areaIdx = 0; this.transition = null; this.inkWipe = 0; this.gate.active = false;
      if (this.gateGroup) this.gateGroup.visible = false; if (this.ui['gate-hint']) this.ui['gate-hint'].classList.add('hidden');
      this.world.theme.position.y = 0; this.world.theme.position.x = 0;
      const p = this.p; p.x = 0; p.z = 2.6; p.facing = 0.4; p.targetFacing = 0.4; p.moving = false;
      this.pm.group.position.set(p.x, 0, p.z); this.pm.group.rotation.y = p.facing;
      this.pmShadow.position.set(p.x, 0.026, p.z); this.pmShadow.scale.setScalar(1);
      this.pm.visual.rotation.set(0, 0, 0); this.pm.visual.position.y = 0; this.pm.visual.scale.set(1, 1, 1);
      this.unlock();
      this.updateTitleBest();
      this.showScreen('screen-title');
      this.ui.hud.classList.remove('show');
      this.setPlayingClass(false);
    }
    updateTitleBest() {
      const s = this.save, D = this.D, el = this.ui['title-best'];
      const got = D.achievements.filter(a => s.achievements[a.id]).length;
      const chips = [
        '<span class="stat-chip">通过层数 <b>' + (s.bestLayers || 0) + ' / 9 层</b></span>',
        '<span class="stat-chip">通过幕数 <b>' + (s.bestActs || 0) + ' / 3 幕</b></span>',
      ];
      if (s.bestEndless > 0) chips.push('<span class="stat-chip">无尽最高 <b>第 ' + s.bestEndless + ' 阵</b></span>');
      chips.push('<span class="stat-chip">成就 <b>' + got + ' / ' + D.achievements.length + '</b></span>');
      this.ui['title-stats'].innerHTML = chips.join('');
      let txt = s.bestCombo > 0 ? '最高连斩 ' + s.bestCombo : '';
      if (s.endlessUnlocked) { txt += (txt ? ' · ' : '') + '无尽墨渊已启'; this.ui['btn-endless-title'].classList.remove('hidden'); }
      else this.ui['btn-endless-title'].classList.add('hidden');
      el.textContent = txt;
    }
    updateLayerLabel() {
      const el = this.ui['layer-label']; if (!el) return;
      if (this.endless) el.textContent = '无尽 · 第 ' + cn(Math.max(1, this.endlessWave || 1)) + ' 阵';
      else el.textContent = '第 ' + (this.actIndex * 3 + (this.areaIdx || 0) + 1) + ' / 9 层';
    }
    // ================= 成就 / 卷宗 / 存档 =================
    unlockAchievement(id) {
      if (!this.save.achievements) this.save.achievements = {};
      if (this.save.achievements[id]) return;
      const a = this.D.achievements.find(x => x.id === id); if (!a) return;
      this.save.achievements[id] = true; this.writeSave();
      if (this.audio && this.audio.achievement) this.audio.achievement();
      this.queueAchievementToast({ glyph: a.glyph, name: a.name, sub: '成就达成' });
    }
    queueAchievementToast(a) {
      if (!this._achQueue) this._achQueue = [];
      this._achQueue.push(a);
      if (!this._achBusy) this._nextAchToast();
    }
    _nextAchToast() {
      const el = this.ui['ach-toast'], q = this._achQueue || []; const a = q.shift();
      if (!a) { this._achBusy = false; return; }
      this._achBusy = true;
      el.querySelector('.ach-glyph').textContent = a.glyph; el.querySelector('b').textContent = a.name; el.querySelector('i').textContent = a.sub || '成就达成';
      el.classList.add('on');
      if (a.sub === undefined && this.audio && this.audio.heal) this.audio.heal();
      setTimeout(() => { el.classList.remove('on'); setTimeout(() => this._nextAchToast(), 420); }, 2200);
    }
    openCodex() {
      this.audio.init(); this.audio.click(); this.renderCodex();
      this.ui['reset-confirm'].classList.add('hidden');
      this.showScreen('screen-codex');
    }
    closeCodex() { this.audio.click(); this.showScreen('screen-title'); this.updateTitleBest(); }
    renderCodex() {
      const s = this.save, D = this.D;
      const got = D.achievements.filter(a => s.achievements[a.id]).length;
      this.ui['codex-stats'].innerHTML =
        '<div class="codex-stat"><span>通 过 层 数</span><b class="red">' + (s.bestLayers || 0) + ' / 9 层</b></div>' +
        '<div class="codex-stat"><span>通 过 幕 数</span><b>' + (s.bestActs || 0) + ' / 3 幕</b></div>' +
        '<div class="codex-stat"><span>无 尽 最 高</span><b>第 ' + (s.bestEndless || 0) + ' 阵</b></div>' +
        '<div class="codex-stat"><span>成 就</span><b>' + got + ' / ' + D.achievements.length + '</b></div>' +
        '<div class="codex-stat"><span>累 计 斩 妖</span><b>' + (s.totalKills || 0) + '</b></div>' +
        '<div class="codex-stat"><span>累 计 破 魁 首</span><b>' + (s.totalBosses || 0) + '</b></div>' +
        '<div class="codex-stat"><span>入 江 湖 次 数</span><b>' + (s.runs || 0) + '</b></div>' +
        '<div class="codex-stat"><span>最 高 墨 痕</span><b class="red">' + (s.best || 0) + '</b></div>';
      this.ui['ach-grid'].innerHTML = D.achievements.map(a => { const okk = !!s.achievements[a.id]; return '<div class="ach-item ' + (okk ? 'got' : '') + '"><div class="ach-seal">' + (okk ? a.glyph : '？') + '</div><div><b>' + a.name + '</b><i>' + a.desc + '</i></div></div>'; }).join('');
    }
    performReset() {
      try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
      this.save = this.loadSave();
      this.setHero('wuming', true);
      this.audio.init(); this.audio.click();
      this.ui['reset-confirm'].classList.add('hidden');
      this.updateTitleBest(); this.renderCodex();
      this.queueAchievementToast({ glyph: '清', name: '前尘尽忘 · 存档已重置', sub: '卷 宗 已 清' });
    }

    backToTitle() {
      this.state = 'title'; this.audio.setCombat(false); if (this.audio && this.audio.setPaused) this.audio.setPaused(false); this.unlock();
      if (this.audio) { this.audio.setAct(1, 0); if (this.audio.lowHp) this.audio.lowHp(0, 1); }
      this.clearBattlefield(); if (this.resetFeel) this.resetFeel(); this.hitstop = 0; this.ultFx = 0; this.hurtFlash = 0; this.camZoom = 0;
      if (this.hideUltCine) this.hideUltCine();
      this.post.mat.uniforms.uHurt.value = 0; this.post.mat.uniforms.uUlt.value = 0;
      this.ui['boss-bar'].classList.add('hidden'); this.ui['subtitle'].classList.remove('on'); this.ui['stamp'].classList.remove('show');
      const enso = $('ult-enso'); if (enso) enso.classList.remove('show');
      this.cam.pitch = 0.3; this.cam.yaw = Math.PI;
      this.applyMenuScene();
    }

    // 剧情卷轴
    showStory(key, onNext) {
      const st = D.story[key];
      this.state = 'story'; this.storyNext = onNext; this.storyGuard = 0.4; this.unlock();
      this.ui['story-kicker'].textContent = st.kicker; this.ui['story-title'].textContent = st.title;
      const body = this.ui['story-body']; body.innerHTML = '';
      st.body.forEach(([cls, text], i) => { const p = document.createElement('p'); if (cls !== 'p') p.className = cls; p.textContent = text; p.style.animationDelay = (0.12 + i * 0.16) + 's'; body.appendChild(p); });
      $('btn-story-next').textContent = st.btn;
      document.querySelector('.scroll-card').classList.toggle('ending', !!st.ending);
      let alt = $('btn-story-alt'); if (alt) alt.remove();
      if (st.alt) { alt = document.createElement('button'); alt.id = 'btn-story-alt'; alt.className = 'btn-ghost'; alt.textContent = st.alt; alt.addEventListener('click', () => { this.audio.click(); this.backToTitle(); }); document.querySelector('.scroll-foot').appendChild(alt); }
      this.ui['subtitle'].classList.remove('on'); this.setPlayingClass(false); this.ui.hud.classList.remove('show');
      this.showScreen('screen-story'); this.audio.banner();
    }
    advanceStory() {
      if (this.state !== 'story' || this.storyGuard > 0 || !this.storyNext) return;
      this.audio.click();
      const f = this.storyNext; this.storyNext = null;
      this.ui['screen-story'].classList.add('hidden');
      f();
    }

    beginAct(i) {
      const act = D.acts[i], arc = act.areas[0];
      this.actIndex = i; this.areaIdx = 0; this.endless = false; this.clearBattlefield(); this.transition = null; this.inkWipe = 0;
      this.world.setAct(i + 1, false, 0); this.audio.setAct(i + 1, 0); this.audio.setCombat(true);
      const p = this.p;
      p.x = 0; p.z = 8.5; p.kx = 0; p.kz = 0; p.facing = Math.PI; p.targetFacing = Math.PI; p.attack = null; p.heavy = null; p.dashT = 0; p.ult = 0; p.dead = false; p.skillCast = null; p.dodgeBuff = 0;
      p.invuln = 1.4; p.combo = 0; p.comboT = 0;
      p.hp = Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * (i === 0 ? 1 : 0.5)));
      this.cam.yaw = Math.PI; this.cam.pitch = 0.3; this.camDist = this.cam.dist;
      this.waveIdx = 0; this.pendingBoons = 0; this.bossWave = false; this.clearing = false; this.hitstop = 0;
      if (this.resetFeel) this.resetFeel();
      if (this.audio && this.audio.setPaused) this.audio.setPaused(false);
      if (this.run) this.run.noHit = true;
      this.unlockAchievement('first_step'); this.updateLayerLabel();
      this.ui['act-label'].textContent = act.label + ' · ' + arc.name; this.ui['wave-label'].textContent = '即 将 开 始';
      this.ui['gate-hint'].classList.add('hidden');
      this.ui.hud.classList.add('show'); this.ui['tip-line'].classList.remove('fade');
      this.setPlayingClass(true); this.hideAllScreens();
      this.state = 'playing'; this.waveState = 'intro'; this.waveTimer = 2.2;
      this.focus.x = p.x; this.focus.z = p.z; this.focus.y = 1.65; this.snapCamera();
      this.fadePulse = 0.75;
      this.enterFullscreen();
      this.requestLock();
      this.showBanner(act.bannerSmall, act.bannerBig, arc.sub, false);
      this.audio.banner();
      this.say(`<b>${arc.name}</b>　${arc.line || act.intro}`, 4600);
      clearTimeout(this._tipT); this._tipT = setTimeout(() => { if (this.state === 'playing') this.ui['tip-line'].classList.add('fade'); }, 15000);
    }

    startEndless() {
      this.enterFullscreen(); this.endless = true; this.actIndex = 2; this.areaIdx = 0; this.clearBattlefield(); this.transition = null; this.inkWipe = 0;
      this.world.setAct(3, false, 0); this.audio.setAct(3, 0); this.audio.setCombat(true);
      const p = this.p;
      p.x = 0; p.z = 8.5; p.kx = 0; p.kz = 0; p.facing = Math.PI; p.targetFacing = Math.PI; p.attack = null; p.heavy = null; p.dashT = 0; p.ult = 0; p.dead = false; p.skillCast = null; p.dodgeBuff = 0;
      p.invuln = 1.4; p.combo = 0; p.hp = Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * 0.5));
      this.cam.yaw = Math.PI; this.cam.pitch = 0.3; this.camDist = this.cam.dist;
      this.endlessWave = 0; this.waveIdx = 0; this.bossWave = false; this.clearing = false; this.hitstop = 0;
      if (this.resetFeel) this.resetFeel();
      if (this.audio && this.audio.setPaused) this.audio.setPaused(false);
      this.ui['act-label'].textContent = '无尽 · 墨渊回响 · ' + D.acts[2].areas[0].name; this.ui['wave-label'].textContent = '即 将 开 始'; this.updateLayerLabel();
      this.ui.hud.classList.add('show'); this.ui['tip-line'].classList.add('fade');
      this.setPlayingClass(true); this.hideAllScreens();
      this.state = 'playing'; this.waveState = 'intro'; this.waveTimer = 2.2;
      this.focus.x = p.x; this.focus.z = p.z; this.focus.y = 1.65; this.snapCamera();
      this.fadePulse = 0.8;
      this.showBanner('无 尽', '无尽墨渊', '墨痕不灭 · 战斗不止', true);
      if (this.audio.endlessStart) this.audio.endlessStart(); else this.audio.bossRoar();
      this.say('<b>无尽墨渊</b>　墨渊不尽，妖魔不绝。你能在这张纸上，留下多深的墨痕？', 4200);
    }

    togglePause() {
      if (this.state === 'playing') {
        this.state = 'paused'; this.setPlayingClass(false); this.keys = {}; this.mouse.leftDown = false; this.unlock();
        this.ui['screen-pause'].classList.remove('hidden');
        if (this.audio && this.audio.pauseIn) this.audio.pauseIn();
        if (this.audio && this.audio.setPaused) this.audio.setPaused(true);
      } else if (this.state === 'paused') {
        this.ui['screen-pause'].classList.add('hidden');
        this.state = 'playing'; this.setPlayingClass(true); this.last = performance.now();
        this.hitstop = 0; if (this.clearPending) this.clearPending();
        if (this.audio && this.audio.setPaused) this.audio.setPaused(false);
        if (this.audio && this.audio.resume) this.audio.resume();
        this.requestLock();
      }
    }

    // ================= 主循环 =================
    loop(now) {
      requestAnimationFrame((t) => this.loop(t));
      let rawDt = (now - this.last) / 1000;
      let dt = rawDt; this.last = now;
      if (dt > 0.05) dt = 0.05; if (dt < 0) dt = 0;
      // 动态分辨率：帧率不足时自动降低渲染精度，流畅后再恢复
      if (rawDt > 0 && rawDt < 0.25 && (this.state === 'playing' || this.state === 'title')) {
        this.fpsEma = this.fpsEma * 0.94 + rawDt * 0.06; this.qTimer += rawDt;
        if (this.qTimer > 1.2) {
          this.qTimer = 0;
          if (this.fpsEma > 1 / 42 && this.renderScale > 0.56) { this.renderScale = Math.max(0.55, this.renderScale - 0.15); this.applyRenderScale(); }
          else if (this.fpsEma < 1 / 57 && this.renderScale < 1) { this.renderScale = Math.min(1, this.renderScale + 0.07); this.applyRenderScale(); }
        }
      }
      this.time += dt;
      if (this.state === 'playing') this.update(dt);
      else if (this.state === 'title') this.updateTitle(dt);
      else if (this.state === 'dying') this.updateDying(dt);
      else if (this.state === 'story') { if (this.storyGuard > 0) this.storyGuard -= dt; this.updatePostDecay(dt); this.updatePostUniforms(); }
      else if (this.state === 'boon' || this.state === 'paused' || this.state === 'over' || this.state === 'frozen') this.updatePostDecay(dt);
      if (this.state === 'boon' && this.boonGuard > 0) { this.boonGuard -= dt; if (this.boonGuard <= 0) { this.boonGuard = 0; this.unlockBoonUI(); } }
      this.updatePostUniforms();
      this.world.update(dt, this.time, this.fx, this.p, this.camYawVisual);
      InkModels.updateRibbons(this.time);
      const fdt = (this.state === 'paused' || this.state === 'frozen') ? 0 : dt * (this.state === 'playing' && this.hitstop > 0 ? 0.5 : 1);
      this.fx.update(fdt, this.p);
      this.updateAfterimages(this.state === 'frozen' ? 0 : dt);
      this.post.render(this.scene, this.camera, this.time);
    }

    updateTitle(dt) {
      const p = this.p, t = this.time;
      const oy = 0.55 + Math.sin(t * 0.13) * 0.5;                  // 镜头绕侠客缓转
      const hx = 0, hz = 2.6;
      p.x = hx; p.z = hz; p.moving = false; p.targetFacing = oy; p.facing = lerpAngle(p.facing, oy, 1 - Math.exp(-4 * dt));
      this.pm.group.position.set(p.x, 0, p.z); this.pm.group.rotation.y = p.facing;
      this.pmShadow.position.set(p.x, 0.026, p.z);
      this.animatePlayer(dt);
      const fx = Math.sin(oy), fz = Math.cos(oy);
      const rx = fz, rz = -fx;                                     // 镜头右方向
      this.camera.position.set(hx + fx * 5.7, 2.5 + Math.sin(t * 0.2) * 0.1, hz + fz * 5.7);
      this.camera.lookAt(hx - rx * 2.05, 1.28, hz - rz * 2.05);
      if (Math.abs(this.camera.fov - 46) > 0.05) { this.camera.fov = 46; this.camera.updateProjectionMatrix(); }
      this.camYawVisual = oy + Math.PI;
      if (this.world.act !== 1) this.world.setAct(1);
      this.updatePostDecay(dt);
    }

    snapCamera() {
      const p = this.p, c = this.cam;
      this.focus.x = p.x; this.focus.y = 1.65; this.focus.z = p.z;
      const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      this.camera.position.set(this.focus.x - fx * c.dist * cp, Math.max(0.8, this.focus.y + c.dist * sp), this.focus.z - fz * c.dist * cp);
      this.camera.lookAt(this.focus.x + fx * 2.4, this.focus.y + 0.25, this.focus.z + fz * 2.4);
      this.camera.fov = 55; this.camera.updateProjectionMatrix();
      this.camYawVisual = c.yaw;
      if (this.camPunch) { this.camPunch.amp = 0; this.camFovJ.amp = 0; this.camRollJ.amp = 0; }
    }

    updateCamera(dt, frozen) {
      const p = this.p, c = this.cam, k = 1 - Math.exp(-((p.ult > 0 && this.ultCam && this.ultCam.focusK) ? this.ultCam.focusK : 12) * dt);
      const tx = p.x, tz = p.z;
      this.focus.x = lerp(this.focus.x, tx, k); this.focus.z = lerp(this.focus.z, tz, k);
      const uc = p.ult > 0 ? this.ultCam : null;
      this.focus.y = lerp(this.focus.y, 1.65 + (uc ? (uc.yOff !== undefined ? uc.yOff : 0.35) : 0), 1 - Math.exp(-(uc ? (uc.focusY || 6) : 6) * dt));
      const kz = 1 - Math.exp(-(uc ? (uc.lag || 6.5) : 5) * dt);
      this.camDist = lerp(this.camDist, uc ? (uc.dist || 6.8) : c.dist, kz);
      this.camFov = lerp(this.camFov, uc ? (uc.fov || 50) : 55, kz);
      // 大招镜头：不再绕人公转；改由大招时间轴驱动机位（推拉 / 仰俯 / 侧移 / 微倾），仅留极轻呼吸摆动
      let yawView = c.yaw, pitchView = c.pitch;
      if (uc) {
        const uk = clamp(p.ultT / (this.ultDur || 2.6), 0, 1);
        yawView = c.yaw + (uc.yawOff || 0) + (uc.sway !== undefined ? uc.sway : 0.018) * Math.sin(uk * Math.PI * 2);
        pitchView = clamp(uc.pitch !== undefined ? uc.pitch : c.pitch, 0.03, 0.92);
        if (uc.snap) { uc.snap = false; this.camDist = uc.dist || 6.8; this.camFov = uc.fov || 50; this.focus.x = p.x; this.focus.z = p.z; this.focus.y = 1.65 + (uc.yOff !== undefined ? uc.yOff : 0.35); }
      }
      const cp = Math.cos(pitchView), sp = Math.sin(pitchView), fx = Math.sin(yawView), fz = Math.cos(yawView);
      let cx = this.focus.x - fx * this.camDist * cp, cy = this.focus.y + this.camDist * sp, cz = this.focus.z - fz * this.camDist * cp;
      if (cy < 0.75) cy = 0.75;
      const sh = this.shake; this.shake *= Math.exp(-6.5 * dt);
      let sx = 0, sy = 0;
      if (sh > 0.002) { sx = Math.sin(this.time * 73.1) * sh * 0.34; sy = Math.sin(this.time * 91.7 + 1.3) * sh * 0.28; }
      // 冲击镜头：方向性顿挫 + 变焦 + 微滚转
      const pk = this.camPunch; let pkx = 0, pky = 0;
      if (pk.amp > 0.0005) { if (pk.t >= 0.28) pk.amp = 0; else { const env = Math.exp(-pk.decay * pk.t), sc = (this.camDist / 7) * (frozen ? 0.5 : 1); pkx = pk.amp * pk.sx * env * sc; pky = pk.amp * pk.sy * env * sc; pk.t += dt; } }
      const pj = this.camFovJ; let fovOff = 0;
      if (pj.amp !== 0) { if (pj.t >= 0.4) pj.amp = 0; else { fovOff = pj.amp * Math.exp(-14 * pj.t); pj.t += dt; } }
      const rj = this.camRollJ; let roll = 0;
      if (rj.amp !== 0) { if (rj.t >= 0.3) rj.amp = 0; else { roll = rj.amp * Math.exp(-18 * rj.t); rj.t += dt; } }
      const rgtX = -fz, rgtZ = fx;
      const sideOff = uc ? (uc.side || 0) : 0;
      const fwdLook = uc && uc.fwd !== undefined ? uc.fwd : 2.2;
      this.camera.position.set(cx + sx + rgtX * (pkx + sideOff), cy + sy + pky, cz + rgtZ * (pkx + sideOff));
      this.camera.lookAt(this.focus.x + fx * fwdLook + sx * 0.4 + rgtX * (pkx * 0.35 + sideOff * 0.42), this.focus.y + 0.3 + sy * 0.4 + pky * 0.35, this.focus.z + fz * fwdLook + rgtZ * (pkx * 0.35 + sideOff * 0.42));
      const cineTilt = uc ? (uc.tilt || 0) : 0;
      if (roll !== 0 || cineTilt !== 0) this.camera.rotateZ(roll + cineTilt);
      const fov = clamp(this.camFov + fovOff, 36, 70);
      if (Math.abs(this.camera.fov - fov) > 0.03) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
      this.camYawVisual = yawView;
    }

    updatePostUniforms() {
      const u = this.post.mat.uniforms;
      u.uHurt.value = this.hurtFlash; u.uUlt.value = this.ultFx; u.uFade.value = this.fadePulse; u.uFlash.value = this.flash; u.uWarm.value = this.warmFx;
      u.uInkWipe.value = this.inkWipe; u.uImpact.value = this.impactFx || 0;
      u.uMood.value = this.world.act === 3 ? 1 : this.world.act === 2 ? 0.45 : 0;
    }
    updatePostDecay(dt) {
      this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.6); this.flash = Math.max(0, this.flash - dt * 4.5);
      this.warmFx = Math.max(0, this.warmFx - dt * 1.6); this.fadePulse = Math.max(0, this.fadePulse - dt * 1.35); this.impactFx = Math.max(0, (this.impactFx || 0) - dt * 8);
      const target = (this.state === 'playing' && this.p.ult > 0) ? 1 : 0;
      this.ultFx = lerp(this.ultFx, target, 1 - Math.exp(-(target ? 9 : 4) * dt));
      if (this.state !== 'playing' && this.ultFx < 0.01) this.ultFx = 0;
    }

    update(dt) {
      const p = this.p;
      if (this.state !== 'playing') return;
      this.updatePostDecay(dt);
      if (this.transition) { this.wdt = dt; this.pdt = dt; this.updateTransition(dt); this.updateTimers(dt); this.updatePickups(dt); this.updateCamera(dt, false); this.updateHUD(dt); return; }
      if (this.slowmoT > 0) this.slowmoT = Math.max(0, this.slowmoT - dt);
      if (this._hsWin > 0) { this._hsWin = Math.max(0, this._hsWin - dt); if (this._hsWin <= 0) this._hsSpent = 0; }
      let frozen = false;
      if (this.hitstop > 0) { this.hitstop = Math.max(0, this.hitstop - dt); frozen = true; }
      this.wdt = frozen ? 0 : dt * (p.ult > 0 ? (p.ultSlow !== undefined ? p.ultSlow : 0.22) : (this.slowmoT > 0 ? (this.slowmoFactor || 0.35) : 1));
      this.pdt = frozen ? 0 : dt;
      this.updatePlayer(dt, this.wdt, this.pdt);
      this.updateWebZones(this.wdt);
      this.updateEnemies(this.wdt);
      this.updateProjectiles(this.wdt);
      this.updateWaves(this.wdt);
      this.updatePickups(this.wdt);
      this.updateTimers(this.wdt);
      this.updateWave(dt);
      this.flushFeel();
      this.updateCamera(dt, false);
      this.updateHUD(dt);
    }

    // ================= 波次 =================
    updateWave(dt) {
      if (this.clearing || this.state !== 'playing') return;
      if (this.waveState === 'gate') { this.updateGate(dt); return; }
      if (this.waveState === 'intro' || this.waveState === 'intermission') { this.waveTimer -= dt; if (this.waveTimer <= 0) this.startWave(); return; }
      if (this.waveState === 'fighting') { if (this.pendingSpawns <= 0 && !this.bossWave && !this.enemies.some(e => !e.dead)) this.onWaveCleared(); }
    }
    areaForWave(act, waveIdx) {
      const s = act.split || [2, 2];
      return waveIdx < s[0] ? 0 : waveIdx < s[0] + s[1] ? 1 : 2;
    }
    // 清完一阵：若下一阵在别处，则开启墨门
    openGate(nextArea) {
      const p = this.p, yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
      let gx = p.x + fx * 8.6, gz = p.z + fz * 8.6; const mr = ARENA_R - 3.0, cr = Math.hypot(gx, gz);
      if (cr > mr) { gx *= mr / cr; gz *= mr / cr; }
      if (Math.hypot(gx - p.x, gz - p.z) < 4.4) { gx = fx * (ARENA_R - 5.5); gz = fz * (ARENA_R - 5.5); }
      if (Math.hypot(gx - p.x, gz - p.z) < 4.4) { gx = -fx * (ARENA_R - 6.0); gz = -fz * (ARENA_R - 6.0); }
      const g = this.gate; g.active = true; g.x = gx; g.z = gz; g.t = 0; g.nextArea = nextArea; g.open = 0;
      this.gateGroup.position.set(gx, 0, gz); this.gateGroup.rotation.y = Math.atan2(p.x - gx, p.z - gz); this.gateGroup.scale.setScalar(0.25); this.gateGroup.visible = true;
      this.gateDisc.material.uniforms.uOpen.value = 0; this.gateDisc.material.uniforms.uTime.value = this.time;
      this.waveState = 'gate'; this.clearing = false; this.ui['wave-label'].textContent = '墨 门 已 开';
      const areaName = (this.endless ? D.acts[2] : D.acts[this.actIndex]).areas[nextArea].name;
      this.gateHint.innerHTML = `墨 门 已 开 &nbsp;·&nbsp; 踏入前往 <b>「${areaName}」</b>`;
      this.gateHint.classList.remove('hidden');
      this.showBanner('墨 门 已 开', '前 路 已 启', '踏入墨门 · 前往「' + areaName + '」', false, 'wave');
      this.audio.banner(); if (this.audio.gateOpen) this.audio.gateOpen();
      this.fx.ring({ x: gx, z: gz, r0: 0.5, r1: 7.5, dur: 0.85, color: PAL.ink, thick: 0.32, fill: 0.45 });
      this.fx.ring({ x: gx, z: gz, r0: 0.3, r1: 4.8, dur: 0.65, color: PAL.red, thick: 0.17, fill: 0.4 });
      this.fx.pillar({ x: gx, z: gz, h: 11, w: 1.7, dur: 1.4, color: PAL.ink, lean: 0.3 });
      this.fx.splat(gx, gz, 3.8, PAL.ink, 42);
      this.fx.glyph({ char: '行', x: gx, z: gz, size: 6.0, style: 'sealChar', dur: 4.0, alpha: 0.85 });
      this.fx.impact({ x: gx, y: 2.2, z: gz, size: 4.5, color: PAL.ink, dur: 0.36 });
      this.fx.particles.burst({ x: gx, y: 1.4, z: gz, count: 40, speed: [3, 11], size: [0.5, 1.8], life: [0.5, 1.1], color: [PAL.ink, PAL.inkMid, PAL.red], up: 5, radius: 1.2, gravity: 7 });
      this.say('<b>墨门已开</b>　前路已启。踏入墨门，前往下一处天地。', 3600);
    }
    updateGate(dt) {
      const g = this.gate, p = this.p, gg = this.gateGroup;
      g.t += dt; g.open = Math.min(1, g.open + dt * 2.4);
      gg.scale.setScalar(0.25 + 0.75 * easeOut(g.open));
      gg.rotation.y = Math.atan2(p.x - g.x, p.z - g.z);           // 墨门朝向玩家
      this.gateDisc.material.uniforms.uOpen.value = g.open; this.gateDisc.material.uniforms.uTime.value = this.time;
      this.gateRing.rotation.z = this.time * 0.7; this.gateRing2.rotation.z = -this.time * 1.0;
      gg.position.y = Math.sin(this.time * 2.2) * 0.08;
      // 墨气盘旋
      if (Math.random() < 0.8) {
        const a = this.time * 2.5 + Math.random() * 1.2, r = 1.2 + Math.random() * 1.6;
        this.fx.particles.spawn({ x: g.x + Math.cos(a) * r, y: 0.4 + Math.random() * 2.4, z: g.z + Math.sin(a) * r, vx: -Math.sin(a) * 2.5, vy: 1.6 + Math.random() * 1.5, vz: Math.cos(a) * 2.5, life: 0.6 + Math.random() * 0.5, size: 0.5 + Math.random() * 0.9, color: Math.random() < 0.25 ? PAL.red : PAL.ink, alpha: 0.75, gravity: -1.2, drag: 0.6 });
      }
      this.gateEmitT -= dt;
      if (this.gateEmitT <= 0) {
        this.gateEmitT = 0.55;
        this.fx.pillar({ x: g.x + rand(-1.2, 1.2), z: g.z + rand(-1.2, 1.2), h: rand(2.6, 5.0), w: rand(0.35, 0.55), dur: 0.55, color: Math.random() < 0.3 ? PAL.redDeep : PAL.ink, alpha: 0.7, lean: 1.1 });
      }
      if (Math.hypot(p.x - g.x, p.z - g.z) < 2.25) this.startAreaTransition(g.nextArea);
    }
    startAreaTransition(nextArea) {
      if (this.transition) return;
      this.gate.active = false; this.gateGroup.visible = false; this.ui['gate-hint'].classList.add('hidden');
      this.transition = { t: 0, dur: 1.3, outDur: 0.52, inStart: 0.64, swapped: false, nextArea };
      if (this.resetFeel) this.resetFeel();
      if (this.fx) { this.fx.cracks.clear(); this.fx.blades.clear(); }
      this.waveState = 'transition';
      const p = this.p; p.invuln = Math.max(p.invuln, 5); p.attack = null; p.heavy = null; p.skillCast = null; p.queued = false; p.dashT = 0; p.combo = 0; p.chainT = 0;
      this.inkEmitT = 0; this.shake = Math.max(this.shake, 0.5);
      if (this.audio.inkWipe) this.audio.inkWipe('in');
      this.fx.ring({ x: p.x, z: p.z, r0: 0.5, r1: 6.5, dur: 0.5, color: PAL.ink, thick: 0.26, fill: 0.5 });
      this.fx.smoke(p.x, 1.0, p.z, 8, 1.8, PAL.inkMid, 0.4);
      this.fx.impact({ x: p.x, y: 1.4, z: p.z, size: 3.4, color: PAL.ink, dur: 0.3 });
      this.say('<b>入墨</b>　旧景化墨，新景自纸上生。', 2600);
    }
    updateTransition(dt) {
      const tr = this.transition, p = this.p, t = tr.t + dt; tr.t = t;
      if (t < tr.outDur + 0.02) {
        // 旧景沉入墨中：整片布景下沉 + 处处墨涌
        const k = smooth(clamp((t - 0.04) / (tr.outDur - 0.04), 0, 1));
        this.world.theme.position.y = -10 * k; this.world.theme.position.x = Math.sin(t * 42) * 0.09 * k;
        this.inkEmitT -= dt;
        if (this.inkEmitT <= 0) {
          this.inkEmitT = 0.032;
          const arr = this.world.theme.children;
          if (arr.length) {
            const c = arr[Math.floor(Math.random() * arr.length)]; const wp = c.getWorldPosition(this._v);
            const x = wp.x + rand(-1, 1), z = wp.z + rand(-1, 1);
            this.fx.splat(x, z, rand(1.0, 2.4), Math.random() < 0.2 ? PAL.red : PAL.ink, 18);
            if (Math.random() < 0.55) this.fx.pillar({ x, z, h: rand(3, 7.5), w: rand(0.5, 1.05), dur: 0.62, delay: Math.random() * 0.14, color: Math.random() < 0.25 ? PAL.redDeep : PAL.ink, lean: 1.0 });
            this.fx.smoke(x, 0.8, z, 2, 1.6, PAL.inkMid, 0.36);
            this.fx.particles.burst({ x, y: 0.8, z, count: 7, speed: [2, 8], size: [0.5, 1.5], life: [0.35, 0.75], color: [PAL.ink, PAL.inkMid], up: 4.5, radius: 0.6, gravity: 9 });
          }
        }
        this.inkWipe = smooth(clamp((t - 0.08) / 0.44, 0, 1));
        this.camDist = lerp(this.camDist, 5.8, 1 - Math.exp(-4 * dt));
      } else {
        if (!tr.swapped) { tr.swapped = true; this._swapArea(tr.nextArea); if (this.audio.inkWipe) this.audio.inkWipe('out'); }
        const up = smooth(clamp((t - tr.outDur - 0.02) / 0.42, 0, 1));
        this.world.theme.position.y = -9 * (1 - up); this.world.theme.position.x = 0;
        const k = clamp((t - tr.inStart) / (tr.dur - tr.inStart), 0, 1);
        this.inkWipe = 1 - smooth(k);
        this.camDist = lerp(this.camDist, this.cam.dist, 1 - Math.exp(-3 * dt));
        if (k >= 1) {
          this.inkWipe = 0; this.transition = null; this.world.theme.position.y = 0;
          this.waveState = 'intro'; this.waveTimer = 1.2;
          if (this.pendingBoons > 0 && this.state === 'playing' && !this.p.dead) { this.openBoon(); }
        }
      }
      p.facing = lerpAngle(p.facing, this.cam.yaw, 1 - Math.exp(-6 * dt));
      p.kx *= Math.exp(-8 * dt); p.kz *= Math.exp(-8 * dt); p.moving = false; p.runPhase = 0;
      this.pm.group.position.set(p.x, 0, p.z); this.pm.group.rotation.y = p.facing;
      this.pmShadow.position.set(p.x, 0.026, p.z);
      this.animatePlayer(dt);
    }
    _swapArea(nextArea) {
      const p = this.p, act = this.endless ? D.acts[2] : D.acts[this.actIndex];
      this.areaIdx = nextArea;
      if (!this.endless && this.run) {
        const cleared = this.actIndex * 3 + this.areaIdx;
        this.run.layersCleared = Math.max(this.run.layersCleared || 0, cleared);
        this.save.bestLayers = Math.max(this.save.bestLayers || 0, cleared);
        this.writeSave();
      }
      this.updateLayerLabel();
      this.world.setAct(this.endless ? 3 : this.actIndex + 1, false, nextArea);
      this.world.theme.position.y = -9;
      const arc = act.areas[nextArea];
      const yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
      p.x = -fx * 8.5; p.z = -fz * 8.5; p.kx = p.kz = 0; p.invuln = Math.max(p.invuln, 4); p.dodgeBuff = 0;
      this.focus.x = p.x; this.focus.z = p.z; this.focus.y = 1.65; this.camDist = 5.8;
      this.ui['act-label'].textContent = (this.endless ? '无尽 · 墨渊回响' : act.label) + ' · ' + arc.name;
      this.ui['gate-hint'].classList.add('hidden');
      // 新景自墨中升起
      this.fx.ring({ x: p.x, z: p.z, r0: 0.4, r1: 7.5, dur: 0.65, color: PAL.ink, thick: 0.28, fill: 0.5 });
      this.fx.ring({ x: p.x, z: p.z, r0: 0.3, r1: 4.4, dur: 0.5, color: PAL.red, thick: 0.15, fill: 0.4 });
      this.fx.pillar({ x: p.x, z: p.z, h: 8.0, w: 1.25, dur: 0.72, color: PAL.ink, lean: 0.4 });
      this.fx.splat(p.x, p.z, 3.2, PAL.ink, 24);
      this.fx.particles.burst({ x: p.x, y: 0.8, z: p.z, count: 36, speed: [3, 11], size: [0.5, 1.8], life: [0.45, 0.95], color: [PAL.ink, PAL.inkMid, PAL.paper, PAL.red], up: 5, radius: 1.0, gravity: 8 });
      this.audio.setAct(this.endless ? 3 : this.actIndex + 1, nextArea); this.audio.banner();
      this.showBanner('其 ' + ['一', '二', '三'][nextArea] + ' · 新 景', arc.name, arc.sub, false);
      this.say(`<b>${arc.name}</b>　${arc.line}`, 4400);
      this.waveState = 'transition';
    }

    startWave() {
      if (this.endless) { this.startEndlessWave(); return; }
      const act = D.acts[this.actIndex];
      if (this.waveIdx >= act.waves.length) { this.startBossWave(act.boss, 1, 1, true); return; }
      if (act.midBoss && this.waveIdx === (act.midAt !== undefined ? act.midAt : 3)) { this.startBossWave(act.midBoss, 1, 1, false, true); return; }
      const comp = act.waves[this.waveIdx], hpMul = act.hpMul * (1 + 0.05 * this.waveIdx), dmgMul = act.dmgMul;
      this.waveState = 'fighting'; this.bossWave = false;
      this.ui['wave-label'].textContent = `第 ${cn(this.waveIdx + 1)} 阵 / 共 ${cn(act.waves.length + 1)} 阵`;
      this.showBanner('', `第 ${cn(this.waveIdx + 1)} 阵`, '', false, 'wave');
      this.audio.banner();
      this.scheduleComp(comp, hpMul, dmgMul);
    }

    scheduleComp(comp, hpMul, dmgMul) {
      const list = [];
      const TYPES = ['wolf', 'puppet', 'crow', 'brute', 'spider', 'archer', 'guard', 'assassin'];
      for (const type of TYPES) { const n = comp[type] || 0; for (let k = 0; k < n; k++) list.push(type); }
      for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      const act = this.endless ? null : D.acts[this.actIndex];
      const eliteChance = this.endless ? Math.min(0.26, 0.1 + this.endlessWave * 0.012) : (act ? (act.eliteChance || 0) : 0.1);
      let elites = 0;
      const spawnOne = (type, delay, elite) => {
        this.pendingSpawns++;
        this.after(delay, () => {
          this.pendingSpawns--;
          if (this.state !== 'playing' || this.clearing) return;
          if (this.enemies.length >= 34) { spawnOne(type, 0.5, elite); return; }
          const pos = this.findSpawnPos(type);
          this.spawnEnemy(type, pos.x, pos.z, { hpMul, dmgMul, elite });
        });
      };
      const maxElites = 1 + (this.endless ? Math.floor(this.endlessWave / 3) : this.actIndex) + Math.floor(list.length / 8);
      list.forEach((type, i) => {
        let elite = false;
        if (i >= 2 && elites < maxElites && Math.random() < eliteChance && !(type === 'crow' && i < 3)) { elite = true; elites++; }
        spawnOne(type, 0.25 + i * 0.15 + (i > 8 ? 0.3 : 0) + (elite ? 0.08 : 0), elite);
      });
    }

    findSpawnPos(type) {
      const p = this.p; let best = null, bestD = -1;
      const ranged = type === 'archer' || type === 'crow';
      const heavy = type === 'brute' || type === 'guard';
      const minDist = ranged ? 11.0 : (heavy ? 8.6 : 7.2);
      for (let k = 0; k < 18; k++) {
        const a = Math.random() * TAU, r = ranged ? rand(11.0, ARENA_R - 2.2) : rand(Math.min(minDist + 1.5, 13.5), ARENA_R - 2.2);
        let x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        const cr = Math.hypot(x, z), mr = ARENA_R - 1.8; if (cr > mr) { x *= mr / cr; z *= mr / cr; }
        const dP = Math.hypot(x - p.x, z - p.z);
        let minE = 99; for (const e of this.enemies) { if (e.dead) continue; minE = Math.min(minE, Math.hypot(x - e.x, z - e.z)); }
        const fx = Math.sin(this.cam.yaw), fz = Math.cos(this.cam.yaw);
        const ahead = ((x - p.x) * fx + (z - p.z) * fz) / Math.max(dP, 0.1);
        const score = Math.min(dP, 15) + Math.min(minE, 6) * 1.3 + ahead * (ranged ? 2.2 : 3.2) + Math.random() * 2;
        if (dP > minDist - 1.2 && score > bestD) { bestD = score; best = { x, z }; }
      }
      return best || { x: 10, z: 0 };
    }

    onWaveCleared() {
      if (this.waveState !== 'fighting') return;
      this.waveIdx++;
      const p = this.p;
      p.energy = Math.min(100, p.energy + 6); p.hp = Math.min(p.maxHp, p.hp + 4); p.skillCd = Math.max(0, p.skillCd - 1.2);
      this.score += 60; this.audio.pickup(0); if (this.audio.waveClear) this.audio.waveClear(this.waveIdx); this.unlockAchievement('first_wave');
      this.floatChar('破', '', window.innerWidth * 0.5, window.innerHeight * 0.3, 100);
      this.fx.ring({ x: p.x, z: p.z, r0: 1, r1: 5, dur: 0.5, color: PAL.ink, thick: 0.12, fill: 0.3 });
      // 无尽模式：每三阵换一处景
      if (this.endless) {
        if (this.endlessWave > 0 && this.endlessWave % 3 === 0) { this.after(0.75, () => { if (this.state === 'playing' && this.waveState === 'intermission') this.openGate((this.areaIdx + 1) % 3); }); this.waveState = 'intermission'; this.waveTimer = 999; this.ui['wave-label'].textContent = '此 处 已 清 · 墨 门 将 启'; return; }
        this.waveState = 'intermission'; this.waveTimer = 1.3; this.ui['wave-label'].textContent = '墨 歇 · 须 臾';
        return;
      }
      const act = D.acts[this.actIndex];
      // 本处已清则开墨门换景；终景则原地迎战魁首
      let nextArea = 2;
      if (this.waveIdx < act.waves.length) nextArea = this.areaForWave(act, this.waveIdx);
      if (nextArea !== this.areaIdx) { this.after(0.75, () => { if (this.state === 'playing' && this.waveState === 'intermission') this.openGate(nextArea); }); this.waveState = 'intermission'; this.waveTimer = 999; this.ui['wave-label'].textContent = '此 处 已 清 · 墨 门 将 启'; return; }
      this.waveState = 'intermission'; this.waveTimer = 1.3;
      this.ui['wave-label'].textContent = '墨 歇 · 须 臾';
    }

    after(delay, fn) { this.timers.push({ t: delay, fn }); }
    updateTimers(dt) {
      if (dt <= 0) return;
      for (let i = this.timers.length - 1; i >= 0; i--) {
        const tm = this.timers[i]; if (!tm) continue;
        tm.t -= dt;
        if (tm.t <= 0) { this.timers.splice(i, 1); try { tm.fn(); } catch (err) { console.error('TIMER ERR: ' + (err && err.stack ? err.stack : err)); } }
      }
    }

    // ================= 界面 / 文字 =================
    showBanner(small, big, sub, isBoss, extra) {
      const b = this.ui['banner'];
      this.ui['banner-small'].textContent = small || ''; this.ui['banner-big'].textContent = big || ''; this.ui['banner-sub'].textContent = sub || '';
      b.className = ''; void b.offsetWidth;
      b.classList.add(isBoss ? 'boss' : (extra || 'std')); b.classList.add('show');
    }
    say(html, dur) {
      const s = this.ui['subtitle']; s.innerHTML = html; s.classList.add('on');
      clearTimeout(this._sayT); this._sayT = setTimeout(() => s.classList.remove('on'), dur || 3000);
    }
    showStamp(text, ink) {
      const st = this.ui['stamp']; this.ui['stamp-text'].textContent = text;
      st.classList.toggle('ink', !!ink); st.classList.remove('show'); void st.offsetWidth; st.classList.add('show');
    }
    floatText(x, y, z, text, cls) {
      if (this.p && this.p.ult > 0 && !cls) return;   // 大招演出期间屏蔽白色小伤害数字，画面更干净
      if (this.ui['float-layer'].childElementCount > 64) return;
      const v = this._v.set(x, y, z).project(this.camera);
      if (v.z > 1 || v.z < -1) return;
      const sx = (v.x * 0.5 + 0.5) * window.innerWidth, sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
      const el = document.createElement('div'); el.className = 'dmg ' + (cls || ''); el.textContent = text;
      el.style.left = sx + 'px'; el.style.top = sy + 'px'; this.ui['float-layer'].appendChild(el);
      setTimeout(() => el.remove(), 760);
    }
    floatChar(text, cls, sx, sy, size) {
      const el = document.createElement('div'); el.className = 'fchar ' + (cls || ''); el.textContent = text;
      el.style.left = (sx !== undefined ? sx : window.innerWidth * (0.5 + (Math.random() - 0.5) * 0.34)) + 'px';
      el.style.top = (sy !== undefined ? sy : window.innerHeight * (0.26 + Math.random() * 0.14)) + 'px';
      if (size) el.style.fontSize = size + 'px';
      this.ui['float-layer'].appendChild(el);
      setTimeout(() => el.remove(), 980);
    }
    pulseSkill(id) { const el = this.ui[id]; if (!el) return; el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }

    updateHUD(dt) {
      const p = this.p, u = this.ui; if (!p) return;
      const hpR = clamp(p.hp / p.maxHp, 0, 1);
      u['hp-fill'].style.width = (hpR * 100).toFixed(1) + '%';
      u['hp-text'].textContent = Math.ceil(p.hp) + ' / ' + p.maxHp;
      u['hp-fill'].parentElement.classList.toggle('low', hpR < 0.3);
      u['xp-fill'].style.width = clamp(p.xp / p.xpNeed, 0, 1) * 100 + '%';
      u['level-text'].textContent = D.levelNames[Math.min(p.level - 1, D.levelNames.length - 1)];
      const c = u['combo'];
      if (p.combo >= 2) {
        c.classList.add('on'); u['combo-num'].textContent = p.combo;
        c.classList.toggle('hot', p.combo >= 12); c.classList.toggle('blaze', p.combo >= 35); c.classList.toggle('mile', (p.comboMileT || 0) > 0);
        if (p.comboBump > 0) { c.classList.add('bump'); p.comboBump = 0; } else c.classList.remove('bump');
      } else c.classList.remove('on', 'hot', 'blaze', 'bump', 'mile');
      u['score'].textContent = '墨痕 ' + this.score;
      const sr = clamp((p.skillCd || 0) / (p.skillCdMax || 1), 0, 1), dr = clamp(p.dashCd / p.dashCdMax, 0, 1);
      u['cd-skill'].style.height = (sr * 100) + '%'; u['cd-dash'].style.height = (dr * 100) + '%';
      u['skill-skill'].classList.toggle('skill-cooling', sr > 0.02); u['skill-dash'].classList.toggle('skill-cooling', dr > 0.02);
      u['skill-attack'].classList.toggle('empowered', p.dodgeBuff > 0.04);
      u['ult-fill'].style.height = clamp(p.energy / 100, 0, 1) * 100 + '%';
      u['skill-ult'].classList.toggle('ready', p.energy >= 100);
      if (this.audio) {
        if (this.audio.lowHp) this.audio.lowHp(dt, p.dead ? 0 : p.hp / p.maxHp);
        if (p.energy >= 100) { if (!this._ultReadyCued) { this._ultReadyCued = true; if (this.audio.ready) this.audio.ready(); } } else this._ultReadyCued = false;
      }
      const b = this.boss;
      if (b && !b.dead && b.t > 2.7) {
        u['boss-bar'].classList.remove('hidden');
        u['boss-name'].textContent = b.name; u['boss-epithet'].textContent = b.epithet || '';
        u['boss-fill'].style.width = clamp(b.hp / b.maxHp, 0, 1) * 100 + '%';
      } else u['boss-bar'].classList.add('hidden');
    }

    // ================= 工具 =================
    project(worldX, worldY, worldZ) {
      const v = this._v.set(worldX, worldY, worldZ).project(this.camera);
      return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight, ok: v.z < 1 };
    }
    clampArena(o, pad) {
      const r = ARENA_R - (pad || 0.5), d = Math.hypot(o.x, o.z);
      if (d > r) { o.x *= r / d; o.z *= r / d; return true; }
      return false;
    }
  }

  window.Game = Game; window.GameUtils = { TAU, clamp, lerp, smooth, easeOut, rand, angDiff, lerpAngle, cn };
})();