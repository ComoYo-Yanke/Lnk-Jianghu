/* 墨江湖 · 进阶水墨特效：墨柱 / 冲击墨花 / 地书字印 / 飞墨斩浪 / 墨龙 */
(function () {
  const PAL = InkFX.PAL, NOISE = InkFX.GLSL_NOISE;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeOut = (k) => 1 - Math.pow(1 - k, 3);
  const lerp = (a, b2, k) => a + (b2 - a) * k;

  // ===================== 墨柱（交叉笔锋面片） =====================
  class Pillars {
    constructor(scene, count) {
      this.slots = [];
      const pos = [], uv = [], idx = [];
      // 两个竖面（XY 面与 YZ 面）
      const quads = [[[-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 0], [-0.5, 1, 0]], [[0, 0, -0.5], [0, 0, 0.5], [0, 1, 0.5], [0, 1, -0.5]]];
      let base = 0;
      for (const q of quads) {
        for (let i = 0; i < 4; i++) { pos.push(...q[i]); }
        uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3); base += 4;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      const vs = `
        uniform float uSeed, uLean;
        varying vec2 vUv;
        void main(){
          vUv = uv; vec3 p = position;
          float t = uv.y;
          float taper = 1.0 - 0.94 * pow(t, 1.25);
          p.x *= taper; p.z *= taper;
          float bend = sin(t * 2.2 + uSeed * 7.0) * 0.18 * t * t * uLean;
          p.x += bend; p.z += cos(t * 1.9 + uSeed * 5.0) * 0.14 * t * t * uLean;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`;
      const fs = NOISE + `
        uniform vec3 uColor; uniform float uErode, uSeed, uAlpha;
        varying vec2 vUv;
        void main(){
          float n = fbm(vec2(vUv.x * 3.2 + uSeed * 5.0, vUv.y * 3.6 + uSeed * 2.0));
          float n2 = vnoise(vec2(vUv.x * 13.0 + uSeed, vUv.y * 2.4 + uSeed * 3.0));
          float cut = vUv.y + (n - 0.5) * 0.26 + (n2 - 0.5) * 0.07;
          float a = 1.0 - smoothstep(uErode, uErode + 0.3, cut);
          a *= smoothstep(0.015, 0.16, vUv.x) * smoothstep(0.985, 0.84, vUv.x);
          a *= smoothstep(1.0, 0.9, vUv.y);
          a *= 0.82 + 0.18 * n2;
          a *= uAlpha;
          if(a < 0.012) discard;
          gl_FragColor = vec4(uColor, clamp(a, 0.0, 1.0));
        }`;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(PAL.ink) }, uErode: { value: 0 }, uSeed: { value: Math.random() * 10 }, uAlpha: { value: 1 }, uLean: { value: 0.6 } },
          vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 6;
        scene.add(mesh);
        this.slots.push({ mesh, mat, active: false, t: 0, delay: 0, dur: 0.55, rise: 0.11, h: 4, w: 0.6 });
      }
    }
    fire(o) {
      let s = null; for (const q of this.slots) if (!q.active) { s = q; break; }
      if (!s) s = this.slots[0];
      s.active = true; s.t = 0; s.delay = o.delay || 0; s.dur = o.dur || 0.6; s.rise = o.rise || 0.1; s.h = o.h || 4.5; s.w = o.w || 0.7;
      s.mesh.position.set(o.x || 0, 0, o.z || 0); s.mesh.rotation.set(0, o.rot !== undefined ? o.rot : Math.random() * 6.28, o.tilt || 0);
      s.mesh.scale.set(s.w, 0.001, s.w); s.mesh.visible = s.delay <= 0;
      const u = s.mat.uniforms; u.uColor.value.set(o.color !== undefined ? o.color : PAL.ink); u.uSeed.value = Math.random() * 10; u.uErode.value = 0; u.uAlpha.value = o.alpha !== undefined ? o.alpha : 0.95; u.uLean.value = o.lean !== undefined ? o.lean : 0.7;
    }
    update(dt) {
      for (const s of this.slots) {
        if (!s.active) continue;
        s.t += dt;
        if (s.t < s.delay) continue;
        s.mesh.visible = true;
        const tt = s.t - s.delay, k = Math.min(1, tt / s.dur);
        const rise = easeOut(Math.min(1, tt / s.rise));
        const shrink = 1 - 0.45 * k;
        s.mesh.scale.set(s.w * shrink, s.h * rise, s.w * shrink);
        const u = s.mat.uniforms;
        u.uErode.value = k < 0.35 ? -0.15 : (k - 0.35) / 0.65 * 1.25;
        u.uAlpha.value = k > 0.82 ? (1 - k) / 0.18 : 1;
        if (k >= 1) { s.active = false; s.mesh.visible = false; }
      }
    }
    clear() { for (const s of this.slots) { s.active = false; s.mesh.visible = false; } }
  }

  // ===================== 冲击墨花（面向镜头的放射墨刺） =====================
  class ImpactPool {
    constructor(scene, camera, count) {
      this.camera = camera; this.slots = [];
      const geo = new THREE.PlaneGeometry(1, 1);
      const vs = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
      const fs = NOISE + `
        uniform vec3 uColor; uniform float uAlpha, uSeed, uRot;
        varying vec2 vUv;
        void main(){
          vec2 p = vUv * 2.0 - 1.0;
          float c = cos(uRot), s = sin(uRot); p = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
          float ang = atan(p.y, p.x), r = length(p);
          float rays = pow(abs(sin(ang * 2.5 + uSeed * 6.0)), 16.0);
          float rays2 = pow(abs(sin(ang * 4.0 + uSeed * 11.0 + 0.7)), 26.0);
          float rays3 = pow(abs(sin(ang * 1.5 + uSeed * 3.3 + 1.1)), 8.0);
          float core = smoothstep(0.44, 0.14, r);
          float outer = rays * smoothstep(1.0, 0.18, r) * 0.95 + rays2 * smoothstep(0.96, 0.25, r) * 0.7 + rays3 * smoothstep(0.9, 0.3, r) * 0.45;
          float a = clamp(core + outer, 0.0, 1.0) * smoothstep(1.0, 0.72, r) * uAlpha;
          if(a < 0.012) discard;
          gl_FragColor = vec4(uColor, a);
        }`;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(PAL.ink) }, uAlpha: { value: 1 }, uSeed: { value: 0 }, uRot: { value: 0 } },
          vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.renderOrder = 7; mesh.frustumCulled = false; scene.add(mesh);
        this.slots.push({ mesh, mat, active: false, t: 0, dur: 0.24, s0: 1, s1: 2.2 });
      }
    }
    fire(o) {
      let s = null; for (const q of this.slots) if (!q.active) { s = q; break; }
      if (!s) s = this.slots[0];
      s.active = true; s.t = 0; s.dur = o.dur || 0.24; s.s0 = o.size || 1.4; s.s1 = s.s0 * (o.grow || 1.8);
      s.mesh.position.set(o.x || 0, o.y !== undefined ? o.y : 1.2, o.z || 0); s.mesh.visible = true;
      s.mesh.quaternion.copy(this.camera.quaternion);
      const u = s.mat.uniforms; u.uColor.value.set(o.color !== undefined ? o.color : PAL.ink); u.uAlpha.value = o.alpha !== undefined ? o.alpha : 0.92; u.uSeed.value = Math.random() * 10; u.uRot.value = Math.random() * 6.28;
    }
    update(dt) {
      for (const s of this.slots) {
        if (!s.active) continue;
        s.t += dt; const k = Math.min(1, s.t / s.dur);
        s.mesh.scale.setScalar(s.s0 + (s.s1 - s.s0) * easeOut(k));
        s.mat.uniforms.uAlpha.value = (1 - k) * (1 - k);
        if (k >= 1) { s.active = false; s.mesh.visible = false; }
      }
    }
    clear() { for (const s of this.slots) { s.active = false; s.mesh.visible = false; } }
  }

  // ===================== 地书字印（Canvas 书法贴图） =====================
  const glyphCache = {};
  function glyphTexture(ch, style) {
    const key = ch + '_' + style; if (glyphCache[key]) return glyphCache[key];
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const x = c.getContext('2d');
    const FONT = '"STKaiti","KaiTi","Kaiti SC","楷体","FangSong","Songti SC","SimSun",serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const ink = '#17171b', red = '#b0392a', paper = '#f1ead9';
    if (style === 'seal') {
      // 朱文方印：红底纸白字
      x.save(); x.translate(128, 128); x.rotate(-0.04);
      x.fillStyle = red; roundRect(x, -108, -108, 216, 216, 16); x.fill();
      x.strokeStyle = 'rgba(243,234,216,.6)'; x.lineWidth = 5; roundRect(x, -96, -96, 192, 192, 10); x.stroke();
      x.fillStyle = paper; x.font = 'bold 168px ' + FONT; x.fillText(ch, 4, 8);
      // 做旧缺口
      x.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 150; i++) { x.globalAlpha = Math.random() * 0.35; x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, Math.random() * 3.5 + 0.5, Math.random() * 2.5 + 0.5, Math.random() * 3, 0, 6.283); x.fill(); }
      x.restore();
    } else if (style === 'sealChar') {
      // 白文印：红框红字
      x.save(); x.translate(128, 128); x.rotate(0.03);
      x.strokeStyle = red; x.lineWidth = 12; x.lineCap = 'round'; x.lineJoin = 'round';
      for (let k = 0; k < 2; k++) { x.globalAlpha = 0.75 + Math.random() * 0.2; roundRect(x, -108 + k * 3, -108 + k * 3, 216 - k * 6, 216 - k * 6, 14); x.stroke(); }
      x.fillStyle = red; x.font = 'bold 172px ' + FONT; x.fillText(ch, 4, 8);
      x.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 180; i++) { x.globalAlpha = Math.random() * 0.4; x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, Math.random() * 3 + 0.5, Math.random() * 2 + 0.5, Math.random() * 3, 0, 6.283); x.fill(); }
      x.restore();
    } else {
      // 浓墨飞白大字
      const colr = style === 'red' ? red : (style === 'paper' ? paper : ink);
      x.save(); x.translate(128 + (Math.random() - 0.5) * 8, 128 + (Math.random() - 0.5) * 8); x.rotate((Math.random() - 0.5) * 0.12);
      x.fillStyle = colr; x.font = 'bold 208px ' + FONT; x.fillText(ch, 0, 10);
      x.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 240; i++) { x.globalAlpha = Math.random() * 0.42; x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, Math.random() * 6 + 0.8, Math.random() * 2.4 + 0.5, (Math.random() - 0.5) * 1.2, 0, 6.283); x.fill(); }
      x.restore();
    }
    const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4; glyphCache[key] = tex; return tex;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  class GlyphPool {
    constructor(scene, count) {
      this.slots = []; const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 });
        const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.renderOrder = 3; mesh.frustumCulled = false; scene.add(mesh);
        this.slots.push({ mesh, mat, active: false, t: 0, dur: 3, size: 4, delay: 0, alpha: 0.9, x: 0, z: 0, rot: 0 });
      }
    }
    fire(o) {
      let s = null; for (const q of this.slots) if (!q.active) { s = q; break; }
      if (!s) s = this.slots[0];
      s.active = true; s.t = 0; s.dur = o.dur || 2.6; s.size = o.size || 4.5; s.delay = o.delay || 0; s.alpha = o.alpha !== undefined ? o.alpha : 0.9;
      s.x = o.x || 0; s.z = o.z || 0; s.rot = o.rot !== undefined ? o.rot : (Math.random() - 0.5) * 0.5;
      s.mesh.material.map = glyphTexture(o.char || '墨', o.style || 'ink'); s.mesh.material.needsUpdate = true;
      s.mesh.position.set(s.x, 0.045 + (o.y || 0), s.z); s.mesh.rotation.set(0, s.rot, 0);
      s.mesh.scale.setScalar(s.size * 0.01); s.mesh.visible = s.delay <= 0; s.mat.opacity = 0;
    }
    update(dt) {
      for (const s of this.slots) {
        if (!s.active) continue;
        s.t += dt; if (s.t < s.delay) continue;
        s.mesh.visible = true;
        const tt = s.t - s.delay, k = Math.min(1, tt / s.dur);
        const grow = easeOut(Math.min(1, tt / 0.22));
        s.mesh.scale.setScalar(s.size * (0.72 + 0.28 * grow));
        const fin = Math.min(1, tt / 0.14);
        const fout = k > 0.62 ? 1 - (k - 0.62) / 0.38 : 1;
        s.mat.opacity = s.alpha * fin * fout;
        if (k >= 1) { s.active = false; s.mesh.visible = false; }
      }
    }
    clear() { for (const s of this.slots) { s.active = false; s.mesh.visible = false; } }
  }

  // ===================== 飞墨斩浪（可移动的月牙墨刃） =====================
  class WavePool {
    constructor(scene, count) {
      this.slots = [];
      const SU = 28, SV = 4; const pos = [], au = [], av = [], idx = [];
      for (let i = 0; i <= SU; i++) for (let j = 0; j <= SV; j++) { au.push(i / SU); av.push(j / SV); pos.push(0, 0, 0); }
      for (let i = 0; i < SU; i++) for (let j = 0; j < SV; j++) { const a = i * (SV + 1) + j, b = a + SV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(au), 1));
      geo.setAttribute('aV', new THREE.BufferAttribute(new Float32Array(av), 1));
      geo.setIndex(idx);
      const vs = `
        attribute float aU; attribute float aV;
        uniform float uArc, uRadius, uInner, uSquash;
        varying float vU; varying float vV;
        void main(){
          float u = aU, v = aV;
          float theta = (u - 0.5) * uArc;
          float sn = sin(clamp(u, 0.0, 1.0) * 3.14159265);
          float rOut = uRadius * (0.74 + 0.26 * sn);
          float thick = 0.22 + 0.78 * sn;
          float rIn = rOut - rOut * (1.0 - uInner) * thick;
          float r = mix(rIn, rOut, v);
          vec3 p = vec3(sin(theta) * r, 0.06 * sin(v * 3.14159) + 0.16 * sin(sn * 3.14159), cos(theta) * r * uSquash);
          vU = u; vV = v;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`;
      const fs = NOISE + `
        uniform vec3 uColor, uColor2; uniform float uFade, uSeed, uOpacity, uTime;
        varying float vU; varying float vV;
        void main(){
          float u = vU, v = vV;
          float n = fbm(vec2(u * 9.0 + uSeed * 7.0 - uTime * 4.0, v * 3.0 + uSeed * 3.0));
          float n2 = vnoise(vec2(u * 44.0 + uSeed * 11.0 - uTime * 9.0, v * 3.0 + uSeed));
          float innerEdge = smoothstep(0.02, 0.2, v + (n - 0.5) * 0.3);
          float outerEdge = 1.0 - smoothstep(0.74, 0.99, v + (n2 - 0.5) * 0.26);
          float body = innerEdge * outerEdge;
          float dry = mix(1.0, smoothstep(0.24, 0.62, n2 * 0.6 + n * 0.55), smoothstep(0.25, 0.95, abs(u - 0.5) * 2.0) * 0.75);
          float a = body * dry * uFade * uOpacity;
          float rim = smoothstep(0.58, 0.82, v + (n - 0.5) * 0.22) * outerEdge * innerEdge;
          a = clamp(a + rim * 0.3 * uFade * uOpacity, 0.0, 1.0);
          if(a < 0.012) discard;
          vec3 c = mix(uColor, uColor2, smoothstep(0.55, 0.92, v) * 0.8 * smoothstep(0.3, 0.8, n));
          gl_FragColor = vec4(c, a);
        }`;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.ShaderMaterial({
          uniforms: {
            uArc: { value: 2.2 }, uRadius: { value: 2.2 }, uInner: { value: 0.32 }, uSquash: { value: 1.2 }, uFade: { value: 1 }, uOpacity: { value: 0.95 },
            uSeed: { value: Math.random() * 10 }, uTime: { value: 0 }, uColor: { value: new THREE.Color(PAL.ink) }, uColor2: { value: new THREE.Color(PAL.ink2 || 0x34343a) },
          },
          vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 6; scene.add(mesh);
        this.slots.push({ mesh, mat, active: false, t: 0, dur: 0.65, x: 0, z: 0, angle: 0, speed: 22, radius: 2.2, dmg: 30, pierce: true, hitSet: null, live: false, knock: 5 });
      }
    }
    fire(o) {
      let s = null; for (const q of this.slots) if (!q.active) { s = q; break; }
      if (!s) s = this.slots[0];
      s.active = true; s.live = true; s.t = 0; s.dur = o.dur || 0.68; s.x = o.x; s.z = o.z; s.angle = o.angle; s.speed = o.speed || 23;
      s.radius = o.radius || 2.3; s.dmg = o.dmg || 34; s.hitSet = new Set(); s.knock = o.knock || 5; s.critRoll = o.critRoll || 0.25;
      s.mesh.position.set(o.x, o.y !== undefined ? o.y : 1.1, o.z); s.mesh.rotation.set(0, s.angle, 0); s.mesh.visible = true;
      const u = s.mat.uniforms;
      u.uRadius.value = s.radius; u.uArc.value = o.arc || 2.25; u.uInner.value = o.inner || 0.34; u.uSquash.value = o.squash || 1.25;
      u.uFade.value = 1; u.uOpacity.value = 0.95; u.uSeed.value = Math.random() * 10; u.uTime.value = 0;
      u.uColor.value.set(o.color !== undefined ? o.color : PAL.ink); u.uColor2.value.set(o.color2 !== undefined ? o.color2 : 0x3a3a42);
      return s;
    }
    update(dt, time) {
      for (const s of this.slots) {
        if (!s.active) continue;
        s.t += dt; s.mat.uniforms.uTime.value = time;
        const k = Math.min(1, s.t / s.dur);
        s.mat.uniforms.uFade.value = k < 0.65 ? 1 : Math.max(0, 1 - (k - 0.65) / 0.35);
        const sc = 0.9 + 0.25 * easeOut(Math.min(1, s.t / 0.18));
        s.mesh.scale.setScalar(sc);
        if (k >= 1) { s.active = false; s.live = false; s.mesh.visible = false; }
      }
    }
    clear() { for (const s of this.slots) { s.active = false; s.live = false; s.mesh.visible = false; } }
  }

  // ===================== 墨龙（大招：绕身墨龙） =====================
  class InkDragon {
    constructor(scene) {
      this.scene = scene; this.active = false; this.t = 0; this.dur = 2.0; this.history = [];
      const MAX = 46; this.max = MAX;
      this.posA = new Float32Array(MAX * 2 * 3); this.uvA = new Float32Array(MAX * 2 * 2);
      const idx = [];
      for (let i = 0; i < MAX - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      for (let i = 0; i < MAX; i++) { const v = i / (MAX - 1); this.uvA[i * 4] = 0; this.uvA[i * 4 + 1] = v; this.uvA[i * 4 + 2] = 1; this.uvA[i * 4 + 3] = v; }
      const geo = new THREE.BufferGeometry();
      this.posAttr = new THREE.BufferAttribute(this.posA, 3).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', this.posAttr);
      geo.setAttribute('uv', new THREE.BufferAttribute(this.uvA, 2));
      geo.setIndex(idx); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uColor: { value: new THREE.Color(0x131317) }, uBelly: { value: new THREE.Color(0x7c2419) }, uFade: { value: 1 }, uTime: { value: 0 }, uSeed: { value: 3.7 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: NOISE + `
          uniform vec3 uColor, uBelly; uniform float uFade, uTime, uSeed; varying vec2 vUv;
          void main(){
            float along = vUv.y, across = vUv.x;
            float n = fbm(vec2(across * 4.0 + uSeed, along * 16.0 - uTime * 3.0));
            float n2 = vnoise(vec2(across * 10.0 + uSeed * 3.0, along * 34.0 - uTime * 7.0));
            float body = smoothstep(0.24, 0.5, 1.0 - abs(across - 0.5) * 2.0 + (n - 0.5) * 0.4);
            float edge = smoothstep(0.0, 0.14, across) * smoothstep(1.0, 0.86, across);
            float dry = smoothstep(0.2, 0.62, n2 * 0.6 + n * 0.55 + 0.16);
            float a = body * edge * mix(0.95, dry, 0.28 + along * 0.4);
            a *= smoothstep(1.0, 0.7, along) * smoothstep(0.0, 0.035, along) * uFade;
            // 鳞片纹
            float scale = 0.86 + 0.14 * sin(along * 160.0 + across * 9.0);
            vec3 c = mix(uBelly, uColor, smoothstep(0.08, 0.42, across + (n - 0.5) * 0.25));
            c = mix(c, vec3(0.46, 0.46, 0.5), smoothstep(0.64, 0.84, across + (n - 0.5) * 0.22) * 0.55);
            c *= scale;
            if(a < 0.012) discard;
            gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
          }`,
      });
      this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; scene.add(this.mesh);
      // 龙头
      const M1 = InkFX.createToon(0x1b1b20, { shadeHex: 0x070709, rim: 0x77767e, rimAmt: 0.55 });
      const M2 = InkFX.createToon(0x33333b, { shadeHex: 0x0e0e12, rim: 0x9a98a0, rimAmt: 0.45 });
      const MR = InkFX.createToon(0xb0392a, { shadeHex: 0x53140d, rim: 0xe9876a, rimAmt: 0.55 });
      const MG = new THREE.MeshBasicMaterial({ color: 0xf0553a });
      const MS = InkFX.createToon(0xdcd8cc, { shadeHex: 0x6f6e76, rim: 0xffffff, rimAmt: 0.7 });
      const G = { sph: new THREE.SphereGeometry(1, 14, 10), cone: new THREE.ConeGeometry(1, 1, 10), box: new THREE.BoxGeometry(1, 1, 1) };
      const head = new THREE.Group(); const part = (geo, mat, x, y, z, sx, sy, sz, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0); head.add(m); return m; };
      part(G.sph, M1, 0, 0, 0, 0.52, 0.44, 0.62);                       // 颅
      part(G.sph, M2, 0, 0.08, 0.42, 0.42, 0.34, 0.5);                  // 吻
      part(G.box, M1, 0, 0.2, 0.76, 0.5, 0.16, 0.34);                   // 鼻梁
      part(G.box, M1, 0, -0.16, 0.56, 0.42, 0.14, 0.58);                // 下颌
      part(G.box, M2, 0, -0.02, 0.7, 0.44, 0.07, 0.36);                 // 口缝
      for (const s of [-1, 1]) {
        part(G.sph, MG, s * 0.27, 0.2, 0.34, 0.085, 0.07, 0.06);        // 赤目
        part(G.box, M1, s * 0.28, 0.31, 0.3, 0.26, 0.09, 0.3, 0.2, 0, s * 0.35); // 眉骨
        part(G.cone, MS, s * 0.24, 0.5, -0.18, 0.09, 0.85, 0.09, -1.05, 0, s * 0.35); // 龙角
        part(G.cone, MS, s * 0.3, 0.72, -0.5, 0.055, 0.5, 0.055, -0.45, 0, s * 0.5);
        part(G.cone, MR, s * 0.3, -0.06, 0.66, 0.035, 1.5, 0.035, Math.PI / 2 - 0.25, s * 0.75, 0); // 朱须
        part(G.cone, MR, s * 0.38, -0.2, 0.5, 0.025, 1.1, 0.025, Math.PI / 2 - 0.1, s * 1.15, 0);
        part(G.cone, M1, s * 0.42, 0.02, -0.32, 0.16, 0.7, 0.1, -1.3, 0, s * 0.75); // 鬃
      }
      part(G.cone, MR, 0, 0.55, -0.42, 0.12, 0.9, 0.12, -1.35, 0, 0);
      head.scale.setScalar(1.25);
      head.traverse(o => { if (o.isMesh) o.renderOrder = 5; });
      this.head = head; head.visible = false; scene.add(head);
    }
    start() { this.active = true; this.t = 0; this.history = []; this.mesh.visible = true; this.head.visible = true; }
    stop() { this.active = false; this.mesh.visible = false; this.head.visible = false; }
    update(dt, px, pz, particles, camera) {
      if (!this.active) return;
      this.t += dt; const t = this.t;
      if (t >= this.dur) { this.stop(); return; }
      const env = Math.min(1, t * 3.2) * Math.min(1, Math.max(0, (this.dur - t) * 2.6));
      const cyaw = camera ? Math.atan2(px - camera.position.x, pz - camera.position.z) : Math.PI;
      const a = cyaw + Math.sin(t * 2.3 + 0.5) * 2.0, R = 4.2 + Math.sin(t * 3.1) * 0.8;
      const hx = px + Math.sin(a) * R, hz = pz + Math.cos(a) * R, hy = 2.55 + Math.sin(t * 5.0) * 0.75;
      this.history.unshift({ x: hx, y: hy, z: hz });
      while (this.history.length > this.max) this.history.pop();
      // 首尾补点
      const H = this.history, n = this.max, pos = this.posA;
      for (let i = 0; i < n; i++) {
        const p0 = H[Math.min(i, H.length - 1)], p1 = H[Math.min(i + 1, H.length - 1)], pm = H[Math.max(0, Math.min(i - 1, H.length - 1))];
        let tx = pm.x - p1.x, ty = pm.y - p1.y, tz = pm.z - p1.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        const sx = -tz, sz = tx; // 水平侧向
        const k = i / (n - 1);
        const width = (0.68 * Math.pow(1 - k, 1.25) + 0.035) * env;
        const wave = Math.sin(k * 15.0 - t * 9.0) * 0.3 * k;
        const wx = p0.x + sx * wave, wz = p0.z + sz * wave;
        pos[i * 6] = wx + sx * width; pos[i * 6 + 1] = p0.y + width * 0.25; pos[i * 6 + 2] = wz + sz * width;
        pos[i * 6 + 3] = wx - sx * width; pos[i * 6 + 4] = p0.y - width * 0.35; pos[i * 6 + 5] = wz - sz * width;
      }
      this.posAttr.needsUpdate = true;
      this.mesh.material.uniforms.uFade.value = env;
      this.mesh.material.uniforms.uTime.value = t;
      // 龙头朝向
      const look = H[Math.min(3, H.length - 1)];
      this.head.position.set(hx, hy, hz);
      this.head.rotation.set(clamp((hy - look.y) * 0.5, -0.6, 0.6), Math.atan2(hx - look.x, hz - look.z), Math.sin(t * 5) * 0.12);
      this.head.scale.setScalar(1.0 * env);
      if (particles) {
        if (Math.random() < 0.85) particles.spawn({ x: hx + (Math.random() - 0.5) * 0.8, y: hy + (Math.random() - 0.5) * 0.6, z: hz + (Math.random() - 0.5) * 0.8, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.5, vz: (Math.random() - 0.5) * 2, life: 0.4 + Math.random() * 0.4, size: 0.4 + Math.random() * 0.8, color: Math.random() < 0.3 ? PAL.red : PAL.ink, alpha: 0.7, gravity: 0.6, drag: 2 });
        const tail = H[Math.min(H.length - 1, 10)];
        if (tail && Math.random() < 0.5) particles.spawn({ x: tail.x, y: tail.y, z: tail.z, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.2, vz: (Math.random() - 0.5) * 2, life: 0.5, size: 0.5 + Math.random() * 0.9, color: PAL.ink, alpha: 0.5, gravity: 0.4, drag: 2 });
      }
    }
  }

// ===================== 斩痕 / 冲击波（面向镜头，毫秒级命中闪光） =====================
  class CutPool {
    constructor(scene, camera, count) {
      this.camera = camera; this.slots = [];
      const geo = new THREE.PlaneGeometry(1, 1);
      const vs = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
      const fs = NOISE + `
        uniform vec3 uColor,uColor2; uniform float uAlpha,uSeed,uRot,uCross,uMode,uThick,uSquash;
        varying vec2 vUv;
        vec2 rot2(vec2 p,float a){ float c=cos(a),s=sin(a); return vec2(p.x*c-p.y*s,p.x*s+p.y*c); }
        void main(){
          vec2 p=vUv*2.0-1.0;
          if(uMode<0.5){
            p=rot2(p,uRot);
            float d1=abs(p.y+0.06*sin(p.x*3.0+uSeed*5.0)); float w1=0.11*(1.0-pow(abs(p.x),1.6))+0.012;
            float s1=smoothstep(w1,w1*0.2,d1)*(1.0-smoothstep(0.82,1.0,abs(p.x)));
            vec2 p2=rot2(p,uCross)*0.80; float d2=abs(p2.y+0.05*sin(p2.x*3.5+uSeed*7.0)); float w2=0.085*(1.0-pow(abs(p2.x),1.6))+0.010;
            float s2=smoothstep(w2,w2*0.2,d2)*(1.0-smoothstep(0.8,1.0,abs(p2.x)));
            float core=smoothstep(0.34,0.0,length(p));
            float blade=max(s1,s2);
            float a=clamp(blade+core*1.1,0.0,1.0)*uAlpha;
            if(a<0.01) discard;
            vec3 col=mix(uColor,uColor2,smoothstep(0.10,0.55,core+s2*0.42));
            col=mix(col,vec3(0.99,0.96,0.90),smoothstep(0.52,0.04,length(p))*0.88);
            gl_FragColor=vec4(col,a);
          } else {
            p=rot2(p,uRot); p.y/=max(0.3,uSquash);
            float r=length(p), ang=atan(p.y,p.x);
            float ring=smoothstep(uThick,0.0,abs(r-0.62))*(0.72+0.28*pow(abs(sin(ang*10.0+uSeed*7.0)),2.0));
            float a=ring*uAlpha; if(a<0.01) discard;
            vec3 col=mix(uColor,vec3(0.99,0.96,0.90),smoothstep(uThick*0.55,0.0,abs(r-0.62)));
            gl_FragColor=vec4(col,clamp(a,0.0,1.0));
          }
        }`;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(PAL.ink) }, uColor2: { value: new THREE.Color(PAL.paperLight) }, uAlpha: { value: 1 }, uSeed: { value: 0 }, uRot: { value: 0 }, uCross: { value: 1.2 }, uMode: { value: 0 }, uThick: { value: 0.1 }, uSquash: { value: 1 } },
          vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 7; scene.add(mesh);
        this.slots.push({ mesh, mat, active: false, t: 0, dur: 0.16, s0: 1, s1: 1.3, alpha: 1, mode: 0 });
      }
    }
    fire(o) {
      let s = null; for (const q of this.slots) if (!q.active) { s = q; break; } if (!s) s = this.slots[0];
      o = o || {}; const mode = o.mode === 'shock' ? 1 : 0;
      s.active = true; s.t = 0; s.dur = o.dur || (mode ? 0.2 : 0.16); s.mode = mode;
      s.s0 = mode ? (o.size || 1.0) * 0.55 : (o.size || 1.5); s.s1 = mode ? (o.size || 1.0) * (o.grow || 2.2) : (o.size || 1.5) * 1.28;
      s.alpha = o.alpha !== undefined ? o.alpha : (mode ? 0.9 : 1);
      s.mesh.position.set(o.x || 0, o.y !== undefined ? o.y : 1.2, o.z || 0);
      s.mesh.quaternion.copy(this.camera.quaternion); s.mesh.visible = true;
      const u = s.mat.uniforms;
      u.uColor.value.set(o.color !== undefined ? o.color : (mode ? PAL.paperLight : PAL.ink));
      u.uColor2.value.set(o.color2 !== undefined ? o.color2 : PAL.paperLight);
      u.uAlpha.value = s.alpha; u.uSeed.value = Math.random() * 10; u.uMode.value = mode;
      u.uRot.value = mode ? (o.roll || 0) : (o.angle || 0) + (o.roll || 0);
      u.uCross.value = o.cross !== undefined ? o.cross : 1.2; u.uThick.value = o.thick !== undefined ? o.thick : 0.12; u.uSquash.value = o.squash !== undefined ? o.squash : 1;
    }
    update(dt) {
      for (const s of this.slots) {
        if (!s.active) continue;
        s.t += dt; const k = Math.min(1, s.t / s.dur);
        const pop = easeOut(Math.min(1, s.t / 0.05));
        const sc = lerp(s.s0, s.s1, pop) * (1 + 0.06 * k);
        s.mesh.scale.setScalar(sc);
        s.mat.uniforms.uAlpha.value = s.alpha * (s.mode ? Math.pow(1 - k, 1.6) : (k < 0.3 ? 1 : Math.pow(1 - (k - 0.3) / 0.7, 1.5)));
        if (k >= 1) { s.active = false; s.mesh.visible = false; }
      }
    }
    clear() { for (const s of this.slots) { s.active = false; s.mesh.visible = false; } }
  }

  // ===================== 地面裂纹（震地 / 重击） =====================
  class CrackPool {
    constructor(scene, count) {
      this.slots = [];
      const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
      const vs = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
      const fs = NOISE + `
        uniform vec3 uColor,uColor2; uniform float uAlpha,uSeed,uArms,uProg,uFade;
        varying vec2 vUv;
        void main(){
          vec2 p=vUv*2.0-1.0; float r=length(p); float ang=atan(p.y,p.x);
          float n=fbm(vec2(ang*2.6+uSeed*7.0,1.37)); float n2=vnoise(vec2(ang*9.0+uSeed*13.0,2.1));
          float pole=pow(abs(sin(ang*uArms*0.5+uSeed*6.0+(n2-0.5)*2.2)),10.0);
          float crack=pole*smoothstep(uProg,uProg*0.25,r)*(1.0-smoothstep(0.86,1.0,r+(n2-0.5)*0.2));
          float core=smoothstep(0.22,0.0,r)*0.9;
          float a=clamp(crack+core,0.0,1.0)*uAlpha*uFade; if(a<0.012) discard;
          vec3 col=mix(uColor,uColor2,clamp(crack*0.5+core*0.35,0.0,1.0));
          gl_FragColor=vec4(col,a);
        }`;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(PAL.ink) }, uColor2: { value: new THREE.Color(PAL.paperLight) }, uAlpha: { value: 0.9 }, uSeed: { value: 0 }, uArms: { value: 7 }, uProg: { value: 0 }, uFade: { value: 1 } },
          vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.renderOrder = 2; mesh.frustumCulled = false; scene.add(mesh);
        this.slots.push({ mesh, mat, active: false, t: 0, dur: 1, alpha: 0.9 });
      }
    }
    fire(o) {
      let s = null; for (const q of this.slots) if (!q.active) { s = q; break; } if (!s) s = this.slots[0];
      o = o || {}; s.active = true; s.t = 0; s.dur = o.dur || 1.2; s.alpha = o.alpha !== undefined ? o.alpha : 0.9;
      s.mesh.position.set(o.x || 0, o.y !== undefined ? o.y : 0.036, o.z || 0); s.mesh.rotation.y = o.rot !== undefined ? o.rot : Math.random() * 6.28;
      s.mesh.scale.setScalar(o.r || 2.2); s.mesh.visible = true;
      const u = s.mat.uniforms; u.uColor.value.set(o.color !== undefined ? o.color : PAL.ink); u.uColor2.value.set(o.color2 !== undefined ? o.color2 : PAL.paperLight);
      u.uAlpha.value = s.alpha; u.uSeed.value = Math.random() * 10; u.uArms.value = o.arms || 7; u.uProg.value = 0; u.uFade.value = 1;
    }
    update(dt) {
      for (const s of this.slots) {
        if (!s.active) continue;
        s.t += dt; const k = Math.min(1, s.t / s.dur);
        s.mat.uniforms.uProg.value = easeOut(Math.min(1, s.t / 0.055));
        s.mat.uniforms.uFade.value = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
        if (k >= 1) { s.active = false; s.mesh.visible = false; }
      }
    }
    clear() { for (const s of this.slots) { s.active = false; s.mesh.visible = false; } }
  }

  // ===================== 万剑天降（无名大招：墨剑自天而落） =====================
  function buildBladeGeo() {
    const parts = [];
    const add = (w, h, d, x, y, z, col, rx, rz) => parts.push({ g: 'box', p: [x, y, z], s: [w, h, d], r: [rx || 0, 0, rz || 0], col });
    add(0.10, 1.55, 0.035, 0, 0.05, 0, [0.73, 0.70, 0.63]);      // 剑身（钢灰偏纸）
    add(0.032, 1.42, 0.048, 0, 0.05, 0, [0.09, 0.09, 0.11]);     // 墨脊
    add(0.30, 0.07, 0.08, 0, 0.86, 0, [0.07, 0.07, 0.09]);       // 剑格
    add(0.06, 0.34, 0.06, 0, 1.06, 0, [0.69, 0.22, 0.16]);       // 剑柄
    add(0.16, 0.06, 0.06, 0, 1.26, 0, [0.69, 0.22, 0.16]);       // 柄首
    parts.push({ g: 'cone', p: [0, -0.88, 0], s: [0.075, 0.34, 0.032], r: [Math.PI, 0, 0], col: [0.85, 0.82, 0.74] });
    // 合并并写入颜色
    let total = 0; const cooked = [];
    const _box = new THREE.BoxGeometry(1, 1, 1), _cone = new THREE.ConeGeometry(1, 1, 6);
    for (const pt of parts) { const src = pt.g === 'cone' ? _cone : _box; const geo = src.index ? src.toNonIndexed() : src.clone(); cooked.push({ geo, pt }); total += geo.attributes.position.count; }
    const pos = new Float32Array(total * 3), col = new Float32Array(total * 3); let o = 0;
    for (const { geo, pt } of cooked) {
      const p = pt.p, s = pt.s, r = pt.r || [0, 0, 0]; const m = new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])), new THREE.Vector3(s[0], s[1], s[2]));
      const pa = geo.attributes.position.array, cnt = geo.attributes.position.count, v = new THREE.Vector3();
      for (let i = 0; i < cnt; i++) { v.fromArray(pa, i * 3).applyMatrix4(m); pos[(o + i) * 3] = v.x; pos[(o + i) * 3 + 1] = v.y; pos[(o + i) * 3 + 2] = v.z; col[(o + i) * 3] = pt.col[0]; col[(o + i) * 3 + 1] = pt.col[1]; col[(o + i) * 3 + 2] = pt.col[2]; }
      o += cnt; geo.dispose();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
  class BladeRainPool {
    constructor(scene, count) {
      this.slots = []; this.cache = null;
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(this._geo(), mat); mesh.visible = false; mesh.renderOrder = 6; scene.add(mesh);
        this.slots.push({ mesh, active: false, t: 0, delay: 0, dur: 0.24, x: 0, z: 0, y0: 10.5, rotY: 0, tilt: 0.12, scale: 1, onLand: null, landed: false });
      }
    }
    _geo() { if (!BladeRainPool._g) BladeRainPool._g = buildBladeGeo(); return BladeRainPool._g; }
    fire(o) {
      let s = null; for (const q of this.slots) if (!q.active) { s = q; break; } if (!s) s = this.slots[0];
      o = o || {}; s.active = true; s.t = 0; s.delay = o.delay || 0; s.dur = o.dur || 0.24; s.x = o.x || 0; s.z = o.z || 0; s.y0 = o.y0 || 10.5;
      s.rotY = o.rotY !== undefined ? o.rotY : Math.random() * 6.28; s.tilt = o.tilt !== undefined ? o.tilt : 0.14; s.scale = o.scale || 1; s.onLand = o.onLand || null; s.landed = false;
      s.mesh.visible = false; s.mesh.scale.setScalar(s.scale);
    }
    update(dt) {
      for (const s of this.slots) {
        if (!s.active) continue; s.t += dt;
        if (s.t < s.delay) continue;
        const k = Math.min(1, (s.t - s.delay) / s.dur), e = k * k;
        s.mesh.visible = true;
        const y = lerp(s.y0, 0.35, e);
        s.mesh.position.set(s.x + s.tilt * (1 - k) * 1.6, y, s.z);
        s.mesh.rotation.set(s.tilt * 0.6, s.rotY, s.tilt);
        if (k >= 1) {
          s.active = false; s.mesh.visible = false;
          if (!s.landed) { s.landed = true; const cb = s.onLand; s.onLand = null; if (cb) { try { cb(s.x, s.z, s); } catch (err) { console.error('blade land err', err); } } }
        }
      }
    }
    clear() { for (const s of this.slots) { s.active = false; s.mesh.visible = false; s.onLand = null; } }
  }

  // ===================== 墨莲绽放（程序化花瓣：由蕾至盛开） =====================
  function buildLotusGeo() {
    const pos = [], aAng = [], aLay = [], aU = [], aV = [], idx = [];
    const layers = [{ n: 8, off: 0, L: 1.0, W: 0.30 }, { n: 8, off: Math.PI / 8, L: 0.80, W: 0.25 }, { n: 5, off: 0.3, L: 0.56, W: 0.20 }];
    const rows = 7, cols = 5; let vi = 0;
    for (let lay = 0; lay < layers.length; lay++) {
      const LY = layers[lay];
      for (let p = 0; p < LY.n; p++) {
        const ang = LY.off + p / LY.n * Math.PI * 2;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          pos.push(0, 0, 0); aAng.push(ang); aLay.push(lay); aU.push(r / (rows - 1)); aV.push(c / (cols - 1) * 2 - 1);
          if (r < rows - 1 && c < cols - 1) { const a = vi; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
          vi++;
        }
      }
    }
    // 存花瓣尺寸到常量（着色器按层取）
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aAng', new THREE.Float32BufferAttribute(aAng, 1)); g.setAttribute('aLay', new THREE.Float32BufferAttribute(aLay, 1));
    g.setAttribute('aU', new THREE.Float32BufferAttribute(aU, 1)); g.setAttribute('aV', new THREE.Float32BufferAttribute(aV, 1));
    g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3);
    return g;
  }
  class LotusPool {
    constructor(scene, count) {
      this.slots = [];
      const geo = buildLotusGeo();
      for (let i = 0; i < count; i++) {
        const mat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
          uniforms: {
            uOpen: { value: 0 }, uFade: { value: 1 }, uTime: { value: 0 }, uSeed: { value: Math.random() * 10 }, uGlowAmt: { value: 0 },
            uCDeep: { value: new THREE.Color(0x4d120c) }, uCRed: { value: new THREE.Color(PAL.red) }, uCBright: { value: new THREE.Color(PAL.redBright) },
            uCPaper: { value: new THREE.Color(PAL.paperLight) }, uCInk: { value: new THREE.Color(0x17171b) }, uGlow: { value: new THREE.Color(0xffa24a) },
          },
          vertexShader: `
            attribute float aAng; attribute float aLay; attribute float aU; attribute float aV;
            uniform float uOpen,uTime,uSeed;
            varying float vU; varying float vV; varying float vLay; varying float vSeed;
            void main(){
              float open=clamp(uOpen,0.0,1.2); float u=aU; float lay=aLay; float v=aV;
              float L=lay<0.5?1.0:(lay<1.5?0.80:0.56); float W=lay<0.5?0.30:(lay<1.5?0.25:0.20);
              float closedE=1.28; float openE=lay<0.5?0.20:(lay<1.5?0.50:0.80);
              float phi=mix(closedE,openE,open)+u*u*(lay<0.5?0.28*(1.0-open)+0.25:0.18)+0.05*sin(uTime*2.0+vSeed*7.0+lay*2.0)*u;
              float w=W*sin(3.14159*pow(clamp(u,0.0,1.0),0.68))*(1.0-0.18*u);
              float r0=0.10+lay*0.045; float rr=r0+u*L*cos(phi); float yy=0.03+u*L*sin(phi);
              vec3 dir=vec3(cos(aAng),0.0,sin(aAng)); vec3 side=vec3(-sin(aAng),0.0,cos(aAng));
              float cup=abs(v); vec3 p=dir*rr+side*(v*w); p.y=yy+(1.0-open)*0.05*u+(cup*cup)*0.16*w*(1.0-u*0.4);
              p.y+=0.25*u*u*(1.0-open)*lay*-0.0;
              vU=u; vV=v; vLay=lay; vSeed=uSeed;
              gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
            }`,
          fragmentShader: NOISE + `
            uniform vec3 uCDeep,uCRed,uCBright,uCPaper,uCInk,uGlow; uniform float uOpen,uFade,uTime,uSeed,uGlowAmt;
            varying float vU; varying float vV; varying float vLay; varying float vSeed;
            void main(){
              float u=clamp(vU,0.0,1.0), v=vV, lay=vLay, seed=vSeed;
              float ac=abs(v);
              float n=fbm(vec2(u*4.0+seed, v*1.6+seed*0.7)); float n2=vnoise(vec2(u*18.0+seed*3.0, v*7.0-uTime*0.6));
              // 瓣缘干笔：边缘由噪声啃出，瓣尖略有缺口
              float edge=smoothstep(0.0,0.26,(1.0-ac)*(0.55+0.65*sin(3.14159*pow(u,0.62)))+(n-0.5)*0.36);
              float tip=1.0-smoothstep(0.86,1.0,u+(n2-0.5)*0.22);
              float a=edge*tip*uFade*0.90; if(a<0.03) discard;
              vec3 c=mix(uCDeep,uCRed,smoothstep(0.0,0.34,u));
              c=mix(c,uCBright,smoothstep(0.30,0.78,u)*(lay<1.5?0.95:0.7));
              c=mix(c,uCPaper,smoothstep(0.78,0.96,u+(n-0.5)*0.15)*0.82);
              c*=0.84+0.30*n;
              // 花瓣脉络
              float vein=pow(abs(sin(v*10.0+seed*3.0+u*2.0)),8.0); c*=1.0-0.18*vein*(1.0-lay*0.2);
              // 瓣缘墨线
              c=mix(c,uCInk,smoothstep(0.72,1.0,ac+(n-0.5)*0.22)*0.5);
              c=mix(c,uGlow,pow(ac,3.0)*uGlowAmt*0.5+smoothstep(0.7,1.0,u)*uGlowAmt*0.22);
              gl_FragColor=vec4(clamp(c,0.0,1.0), clamp(a,0.0,1.0));
            }`,
        });
        const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 6; scene.add(mesh);
        this.slots.push({ mesh, mat, active: false, t: 0, delay: 0, delay2: 0, dur: 2.0, openDur: 0.3, size: 3.0, rotBase: 0, spin: 0.25, alpha: 1 });
      }
    }
    fire(o) {
      let s = null; for (const q of this.slots) if (!q.active) { s = q; break; } if (!s) s = this.slots[0];
      o = o || {}; s.active = true; s.t = 0; s.delay = o.delay || 0; s.dur = o.dur || 2.0; s.openDur = o.openDur || 0.3; s.size = o.size || 3.0;
      s.rotBase = o.rot !== undefined ? o.rot : Math.random() * 6.28; s.spin = o.spin !== undefined ? o.spin : 0.25; s.alpha = o.alpha !== undefined ? o.alpha : 1;
      s.mesh.visible = false; s.mesh.position.set(o.x || 0, o.y !== undefined ? o.y : 0.05, o.z || 0); s.mesh.rotation.set(0, s.rotBase, 0); s.mesh.scale.setScalar(s.size);
      const u = s.mat.uniforms; u.uOpen.value = 0; u.uFade.value = 1; u.uSeed.value = Math.random() * 10; u.uGlowAmt.value = o.glow || 0;
      if (o.color !== undefined) { u.uCRed.value.set(o.color); }
    }
    update(dt, time) {
      for (const s of this.slots) {
        if (!s.active) continue; s.t += dt; if (s.t < s.delay) continue;
        const tt = s.t - s.delay, k = Math.min(1, tt / s.openDur);
        s.mesh.visible = true;
        const u = s.mat.uniforms; u.uTime.value = time;
        u.uOpen.value = (1 - Math.pow(1 - k, 3)) * (1 + 0.08 * Math.sin(Math.PI * k));
        const fadeIn = Math.min(1, tt / 0.10);
        const fadeOut = s.t > s.dur - 0.55 ? Math.max(0, (s.dur - s.t) / 0.55) : 1;
        u.uFade.value = fadeIn * fadeOut * s.alpha;
        s.mesh.rotation.y = s.rotBase + tt * s.spin;
        if (s.t >= s.dur) { s.active = false; s.mesh.visible = false; }
      }
    }
    clear() { for (const s of this.slots) { s.active = false; s.mesh.visible = false; } }
  }

  window.InkFX3 = { Pillars, ImpactPool, GlyphPool, WavePool, InkDragon, CutPool, CrackPool, BladeRainPool, LotusPool, glyphTexture };
})();