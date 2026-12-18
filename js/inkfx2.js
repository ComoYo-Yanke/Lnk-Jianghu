/* 墨江湖 · 水墨特效池：刀光弧 / 墨环 / 预警圈线 / 统一调度 */
(function () {
  const N = () => InkFX.GLSL_NOISE;
  const PAL = InkFX.PAL;
  const INK = InkFX.col(PAL.ink);

  // ===================== 刀光（弧形墨迹） =====================
  class SlashPool {
    constructor(scene, count) {
      this.slots = [];
      const SU = 40, SV = 5;
      const pos = [], au = [], av = [], idx = [];
      for (let i = 0; i <= SU; i++) for (let j = 0; j <= SV; j++) { au.push(i / SU); av.push(j / SV); pos.push(0, 0, 0); }
      for (let i = 0; i < SU; i++) for (let j = 0; j < SV; j++) {
        const a = i * (SV + 1) + j, b = a + SV + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(au), 1));
      geo.setAttribute('aV', new THREE.BufferAttribute(new Float32Array(av), 1));
      geo.setIndex(idx);
      const vs = `
        attribute float aU; attribute float aV;
        uniform float uArc, uRadius, uInner, uLift;
        varying float vU; varying float vV;
        void main(){
          float full = step(6.0, uArc);
          float u = aU, v = aV;
          float theta = (u - 0.5) * uArc;
          float sn = sin(clamp(u, 0.0, 1.0) * 3.14159265);
          float taper = mix(sn, 1.0, full);
          float rOut = uRadius * mix(0.80 + 0.20 * sn, 1.0, full);
          float thick = mix(0.25 + 0.75 * taper, 1.0, full);
          float rIn = rOut - rOut * (1.0 - uInner) * thick;
          float r = mix(rIn, rOut, v);
          vec3 p = vec3(sin(theta) * r, uLift + 0.08 * sin(v * 3.14159), cos(theta) * r);
          vU = u; vV = v;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`;
      const fs = N() + `
        uniform vec3 uColor; uniform float uReveal, uFade, uSeed, uOpacity;
        varying float vU; varying float vV;
        void main(){
          float u = vU, v = vV;
          float head = uReveal - u;
          float vis = smoothstep(0.0, 0.05, head);
          if(vis <= 0.001) discard;
          float n = fbm(vec2(u * 10.0 + uSeed * 7.0, v * 3.2 + uSeed * 3.0));
          float n2 = vnoise(vec2(u * 42.0 + uSeed * 11.0, v * 2.6 + uSeed));
          float innerEdge = smoothstep(0.02, 0.19, v + (n - 0.5) * 0.26);
          float outerEdge = 1.0 - smoothstep(0.76, 0.99, v + (n2 - 0.5) * 0.24);
          float body = innerEdge * outerEdge;
          float dryAmt = smoothstep(0.12, 0.72, head);
          float dry = mix(1.0, smoothstep(0.26, 0.62, n2 * 0.62 + n * 0.5), dryAmt * 0.82);
          float a = body * dry * vis * uFade * uOpacity;
          float rim = smoothstep(0.58, 0.80, v + (n - 0.5) * 0.2) * outerEdge * innerEdge;
          a = clamp(a + rim * 0.26 * vis * uFade * uOpacity, 0.0, 1.0);
          if(a < 0.012) discard;
          gl_FragColor = vec4(uColor, a);
        }`;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.ShaderMaterial({
          uniforms: {
            uArc: { value: 2.2 }, uRadius: { value: 3 }, uInner: { value: 0.35 }, uLift: { value: 1.0 },
            uReveal: { value: 0 }, uFade: { value: 1 }, uSeed: { value: Math.random() * 10 }, uOpacity: { value: 0.92 },
            uColor: { value: new THREE.Color(PAL.ink) },
          },
          vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 6;
        scene.add(mesh);
        this.slots.push({ mesh, mat, active: false, t: 0, dur: 0.3, revealTime: 0.08 });
      }
    }
    fire(o) {
      let s = null;
      for (const q of this.slots) if (!q.active) { s = q; break; }
      if (!s) s = this.slots[0];
      s.active = true; s.t = 0;
      s.dur = o.dur || 0.3; s.revealTime = o.revealTime || 0.085;
      const m = s.mesh, u = s.mat.uniforms;
      m.position.set(o.x || 0, o.y !== undefined ? o.y : 1.0, o.z || 0);
      m.rotation.set(o.tiltX || 0, o.angle || 0, o.tiltZ || 0);
      m.scale.set(o.flip ? -1 : 1, 1, 1);
      m.visible = true;
      u.uArc.value = o.arc || 2.2; u.uRadius.value = o.radius || 3; u.uInner.value = o.inner !== undefined ? o.inner : 0.36;
      u.uLift.value = o.lift !== undefined ? o.lift : 0.1;
      u.uSeed.value = Math.random() * 10; u.uOpacity.value = o.opacity !== undefined ? o.opacity : 0.92;
      u.uColor.value.set(o.color !== undefined ? o.color : PAL.ink);
      u.uReveal.value = 0; u.uFade.value = 1;
    }
    update(dt) {
      for (const s of this.slots) {
        if (!s.active) continue;
        s.t += dt;
        const k = Math.min(1, s.t / s.dur);
        const rk = Math.min(1, s.t / s.revealTime);
        const rev = 1 - Math.pow(1 - rk, 3);
        const fade = k < 0.45 ? 1 : 1 - Math.pow((k - 0.45) / 0.55, 1.4);
        s.mat.uniforms.uReveal.value = rev * 1.02;
        s.mat.uniforms.uFade.value = Math.max(0, fade);
        if (s.t >= s.dur) { s.active = false; s.mesh.visible = false; }
      }
    }
  }

  // ===================== 地面扩散墨环 =====================
  class RingPool {
    constructor(scene, count) {
      this.slots = [];
      const geo = new THREE.PlaneGeometry(2, 2, 1, 1); geo.rotateX(-Math.PI / 2);
      const vs = `
        varying vec2 vUv;
        void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
      const fs = N() + `
        uniform vec3 uColor; uniform float uR, uAlpha, uThick, uSeed, uFill;
        varying vec2 vUv;
        void main(){
          vec2 p = (vUv - 0.5) * 2.0; float r = length(p); float ang = atan(p.y, p.x);
          float wob = (fbm(vec2(ang * 2.2 + uSeed, r * 3.0 + uSeed * 2.0)) - 0.5) * 0.22 * uR;
          float rr = uR + wob;
          float d = abs(r - rr);
          float band = smoothstep(uThick, 0.0, d);
          float dry = 0.5 + 0.5 * smoothstep(0.25, 0.7, vnoise(vec2(ang * 5.0 + uSeed * 3.0, r * 9.0)));
          float a = band * mix(1.0, dry, 0.55);
          float inner = smoothstep(uR, 0.0, r) * uFill * smoothstep(uR * 0.2, uR, r);
          a = max(a, inner * 0.28 * dry) + inner * 0.10;
          a *= uAlpha * (1.0 - smoothstep(0.93, 1.0, r));
          if(a < 0.008) discard;
          gl_FragColor = vec4(uColor, a);
        }`;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(PAL.ink) }, uR: { value: 0.5 }, uAlpha: { value: 1 }, uThick: { value: 0.06 }, uSeed: { value: Math.random() * 10 }, uFill: { value: 0.5 } },
          vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.visible = false; mesh.renderOrder = 2; mesh.frustumCulled = false;
        scene.add(mesh);
        this.slots.push({ mesh, mat, active: false, t: 0, dur: 0.5, r0: 0, r1: 1, thick: 0.08, alpha: 0.9, fill: 0.5 });
      }
    }
    fire(o) {
      let s = null;
      for (const q of this.slots) if (!q.active) { s = q; break; }
      if (!s) s = this.slots[0];
      s.active = true; s.t = 0; s.dur = o.dur || 0.5;
      s.r0 = o.r0 !== undefined ? o.r0 : 0.4; s.r1 = o.r1 || 4.5;
      s.thick = o.thick !== undefined ? o.thick : 0.12; s.alpha = o.alpha !== undefined ? o.alpha : 0.9; s.fill = o.fill !== undefined ? o.fill : 0.45;
      s.mesh.position.set(o.x || 0, o.y !== undefined ? o.y : 0.045, o.z || 0);
      s.mesh.scale.set(s.r1, 1, s.r1);
      s.mesh.visible = true;
      const u = s.mat.uniforms;
      u.uColor.value.set(o.color !== undefined ? o.color : PAL.ink);
      u.uSeed.value = Math.random() * 10; u.uAlpha.value = s.alpha; u.uFill.value = s.fill;
      u.uR.value = s.r0 / s.r1; u.uThick.value = Math.max(0.03, s.thick / s.r1);
    }
    update(dt) {
      for (const s of this.slots) {
        if (!s.active) continue;
        s.t += dt; const k = Math.min(1, s.t / s.dur);
        const e = 1 - Math.pow(1 - k, 3);
        const u = s.mat.uniforms;
        u.uR.value = (s.r0 + (s.r1 - s.r0) * e) / s.r1;
        u.uThick.value = Math.max(0.025, s.thick * (1 - k * 0.55) / s.r1);
        u.uAlpha.value = s.alpha * (1 - Math.pow(k, 1.6));
        if (k >= 1) { s.active = false; s.mesh.visible = false; }
      }
    }
  }

  // ===================== 预警圈 =====================
  class TeleCircles {
    constructor(scene, count) {
      this.slots = [];
      const geo = new THREE.PlaneGeometry(2, 2, 1, 1); geo.rotateX(-Math.PI / 2);
      const vs = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
      const fs = N() + `
        uniform vec3 uColor; uniform float uProg, uAlpha, uTime, uSeed, uFill;
        varying vec2 vUv;
        void main(){
          vec2 p = (vUv - 0.5) * 2.0; float r = length(p); float ang = atan(p.y, p.x);
          float edge = smoothstep(0.945, 0.968, r) * (1.0 - smoothstep(0.984, 1.0, r));
          float prog = uProg;
          float wob = (fbm(vec2(ang * 3.0 + uSeed, 1.7)) - 0.5) * 0.04;
          float inside = 1.0 - smoothstep(prog - 0.025 + wob, prog + 0.025 + wob, r);
          float front = smoothstep(prog - 0.045, prog - 0.005, r) * (1.0 - smoothstep(prog, prog + 0.03, r));
          float rays = 0.62 + 0.38 * pow(abs(sin(ang * 12.0)), 0.6);
          float gr = smoothstep(0.25, 0.75, fbm(p * 4.0 + uSeed));
          float pulse = 0.82 + 0.18 * sin(uTime * 16.0);
          float a = edge * 0.9 + inside * uFill * (0.14 + 0.16 * gr) + front * 0.62 * rays;
          a *= uAlpha * pulse;
          a *= 1.0 - smoothstep(0.985, 1.0, r) * 0.0;
          if(a < 0.01) discard;
          gl_FragColor = vec4(uColor, clamp(a, 0.0, 1.0));
        }`;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(PAL.red) }, uProg: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 }, uSeed: { value: 0 }, uFill: { value: 1 } },
          vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.renderOrder = 3; mesh.frustumCulled = false;
        scene.add(mesh);
        this.slots.push({ mesh, mat, active: false, t: 0, dur: 1 });
      }
    }
    fire(x, z, radius, dur, color, fill) {
      let s = null;
      for (const q of this.slots) if (!q.active) { s = q; break; }
      if (!s) s = this.slots[0];
      s.active = true; s.t = 0; s.dur = dur;
      s.mesh.position.set(x, 0.06, z); s.mesh.scale.set(radius, 1, radius); s.mesh.visible = true;
      const u = s.mat.uniforms;
      u.uProg.value = 0; u.uAlpha.value = 1; u.uSeed.value = Math.random() * 10; u.uFill.value = fill !== undefined ? fill : 1;
      u.uColor.value.set(color !== undefined ? color : PAL.red);
      return s;
    }
    clear() { for (const s of this.slots) { s.active = false; s.mesh.visible = false; } }
    update(dt, time) {
      for (const s of this.slots) {
        if (!s.active) continue;
        s.t += dt; const k = Math.min(1, s.t / s.dur);
        const u = s.mat.uniforms;
        u.uProg.value = 1 - Math.pow(1 - k, 1.6);
        u.uTime.value = time;
        u.uAlpha.value = k > 0.92 ? (1 - k) / 0.08 * 0.7 + 0.3 : 1;
        if (k >= 1) { s.active = false; s.mesh.visible = false; }
      }
    }
  }

  // ===================== 预警直线（冲撞） =====================
  class TeleLines {
    constructor(scene, count) {
      this.slots = [];
      const geo = new THREE.PlaneGeometry(1, 1, 1, 1); geo.rotateX(-Math.PI / 2); geo.translate(0.5, 0, 0);
      const vs = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
      const fs = N() + `
        uniform vec3 uColor; uniform float uProg, uAlpha, uTime, uSeed;
        varying vec2 vUv;
        void main(){
          float x = vUv.x; float across = abs(vUv.y * 2.0 - 1.0);
          float border = smoothstep(0.80, 0.88, across) * (1.0 - smoothstep(0.95, 1.0, across));
          float inside = step(x, uProg);
          float front = smoothstep(uProg - 0.035, uProg - 0.005, x) * (1.0 - smoothstep(uProg, uProg + 0.012, x));
          float chev = pow(max(0.0, sin((x * 14.0 - uTime * 5.0))), 8.0) * inside * (1.0 - across) * 0.55;
          float gr = smoothstep(0.3, 0.8, vnoise(vec2(x * 20.0 + uSeed, vUv.y * 4.0)));
          float pulse = 0.82 + 0.18 * sin(uTime * 16.0);
          float a = (border * 0.85 + inside * (0.16 + 0.1 * gr) + front * 0.7 + chev) * uAlpha * pulse;
          if(a < 0.01) discard;
          gl_FragColor = vec4(uColor, clamp(a, 0.0, 1.0));
        }`;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(PAL.red) }, uProg: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 }, uSeed: { value: 0 } },
          vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.renderOrder = 3; mesh.frustumCulled = false;
        scene.add(mesh);
        this.slots.push({ mesh, mat, active: false, t: 0, dur: 1 });
      }
    }
    fire(x, z, angle, length, width, dur, color) {
      let s = null;
      for (const q of this.slots) if (!q.active) { s = q; break; }
      if (!s) s = this.slots[0];
      s.active = true; s.t = 0; s.dur = dur;
      s.mesh.position.set(x, 0.065, z); s.mesh.rotation.set(0, angle, 0); s.mesh.scale.set(length, 1, width); s.mesh.visible = true;
      const u = s.mat.uniforms; u.uProg.value = 0; u.uAlpha.value = 1; u.uSeed.value = Math.random() * 10;
      u.uColor.value.set(color !== undefined ? color : PAL.red);
      return s;
    }
    clear() { for (const s of this.slots) { s.active = false; s.mesh.visible = false; } }
    update(dt, time) {
      for (const s of this.slots) {
        if (!s.active) continue;
        s.t += dt; const k = Math.min(1, s.t / s.dur);
        const u = s.mat.uniforms; u.uProg.value = k; u.uTime.value = time;
        u.uAlpha.value = k > 0.95 ? 0.3 : 1;
        if (k >= 1) { s.active = false; s.mesh.visible = false; }
      }
    }
  }

  // ===================== 统一管理器 =====================
  class WorldFX {
    constructor(scene, camera) {
      this.scene = scene; this.camera = camera; this.time = 0;
      this.particles = new InkFX.Particles(scene, 2200);
      this.splats = new InkFX.Splats(scene, 340);
      this.slashes = new SlashPool(scene, 18);
      this.rings = new RingPool(scene, 30);
      this.teleCircles = new TeleCircles(scene, 16);
      this.teleLines = new TeleLines(scene, 6);
      // 进阶特效
      const X = window.InkFX3;
      this.pillars = new X.Pillars(scene, 18);
      this.impacts = new X.ImpactPool(scene, camera, 18);
      this.glyphs = new X.GlyphPool(scene, 12);
      this.waves = new X.WavePool(scene, 10);
      this.dragon = new X.InkDragon(scene);
      this.cuts = new X.CutPool(scene, camera, 24);
      this.cracks = new X.CrackPool(scene, 10);
      this.blades = new X.BladeRainPool(scene, 14);
      this.lotuses = new X.LotusPool(scene, 10);
      this.beasts = window.InkBeasts ? new InkBeasts.BeastPool(scene, camera, this) : null;
      this.playerPos = { x: 0, z: 0 };
    }
    update(dt, playerPos) {
      this.time += dt;
      if (playerPos) { this.playerPos.x = playerPos.x; this.playerPos.z = playerPos.z; }
      this.particles.update(dt); this.splats.update(dt);
      this.slashes.update(dt); this.rings.update(dt);
      this.teleCircles.update(dt, this.time); this.teleLines.update(dt, this.time);
      this.pillars.update(dt); this.impacts.update(dt); this.glyphs.update(dt);
      this.waves.update(dt, this.time);
      this.dragon.update(dt, this.playerPos.x, this.playerPos.z, this.particles, this.camera);
      if (this.cuts) { this.cuts.update(dt); this.cracks.update(dt); this.blades.update(dt); this.lotuses.update(dt, this.time); }
      if (this.beasts) this.beasts.update(dt, { px: this.playerPos.x, pz: this.playerPos.z, time: this.time, aimX: this.aimX, aimZ: this.aimZ });
    }
    clearTransient() {
      this.teleCircles.clear(); this.teleLines.clear(); this.particles.n = 0;
      if (this.pillars) { this.pillars.clear(); this.impacts.clear(); this.glyphs.clear(); this.waves.clear(); this.dragon.stop(); }
      if (this.cuts) { this.cuts.clear(); this.cracks.clear(); this.blades.clear(); this.lotuses.clear(); }
      if (this.beasts) this.beasts.clear(); this.aimX = undefined; this.aimZ = undefined;
    }

    slash(o) { this.slashes.fire(o); }
    ring(o) { this.rings.fire(o); }
    pillar(o) { this.pillars.fire(o); }
    impact(o) { this.impacts.fire(o); }
    glyph(o) { this.glyphs.fire(o); }
    wave(o) { return this.waves.fire(o); }
    telegCircle(x, z, radius, dur, color, fill) { return this.teleCircles.fire(x, z, radius, dur, color, fill); }
    telegLine(x, z, angle, length, width, dur, color) { return this.teleLines.fire(x, z, angle, length, width, dur, color); }
    splat(x, z, scale, color, life) { this.splats.add(x, z, scale, color, life); }
    cut(o) { o = o || {}; o.mode = 'cut'; this.cuts.fire(o); }
    shock(o) { o = o || {}; o.mode = 'shock'; this.cuts.fire(o); }
    crack(o) { this.cracks.fire(o); }
    blade(o) { this.blades.fire(o); }
    lotus(o) { this.lotuses.fire(o); }

    // 墨点飞溅
    spray(x, y, z, o) {
      o = o || {};
      this.particles.burst(Object.assign({ x, y, z, count: 10, speed: [2, 7], size: [0.35, 1.0], life: [0.3, 0.7], color: PAL.ink, radius: 0.2 }, o));
    }
    // 命中墨花
    hit(x, y, z, angle, power, color) {
      power = power || 1;
      this.particles.burst({ x, y, z, count: Math.round(12 * power), angle, cone: 1.7, speed: [3, 11 * power], size: [0.35, 1.15 * power], life: [0.28, 0.65], color: color !== undefined ? color : [PAL.ink, PAL.ink, PAL.inkMid], up: 3.2, radius: 0.25, gravity: 13, drag: 2.2 });
      this.particles.burst({ x, y, z, count: 4, speed: [0.5, 2.5], size: [0.5, 1.1], life: [0.35, 0.7], color: color !== undefined ? color : PAL.ink, up: 1.2, radius: 0.3, alpha: 0.55, gravity: 1 });
    }
    // 击杀爆墨
    kill(x, z, size, color, isBoss) {
      size = size || 1; color = color !== undefined ? color : PAL.ink;
      this.particles.burst({ x, y: 1.1, z, count: Math.round(26 * size), speed: [2.5, 9.5 * size], size: [0.55, 1.7 * size], life: [0.45, 1.0], color: [color, color, PAL.inkMid, PAL.ink], up: 4.2, radius: 0.45, gravity: 12, drag: 1.8 });
      this.particles.burst({ x, y: 1.0, z, count: Math.round(12 * size), speed: [0.6, 3.2], size: [1.6 * size, 3.4 * size], life: [0.6, 1.2], color: PAL.inkMid, up: 1.4, radius: 0.5, alpha: 0.42, gravity: -0.4, drag: 2.4, grow: 0.6, sizeEnd: 0.2 });
      this.splat(x, z, (2.4 + Math.random() * 1.8) * size, color, 22);
      for (let i = 0; i < Math.round(3 * size) + 1; i++) {
        const a = Math.random() * 6.283, d = (0.8 + Math.random() * 2.6) * size;
        this.splat(x + Math.cos(a) * d, z + Math.sin(a) * d, (0.55 + Math.random() * 0.9) * size, color, 18);
      }
      if (isBoss) {
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * 6.283, d = 1.5 + Math.random() * 7;
          this.splat(x + Math.cos(a) * d, z + Math.sin(a) * d, 1.4 + Math.random() * 2.4, i % 3 === 0 ? PAL.red : color, 32);
        }
        this.spray(x, 2.2, z, { count: 80, speed: [5, 18], size: [0.7, 2.6], life: [0.7, 1.5], up: 7, radius: 0.8, gravity: 11 });
        this.spray(x, 1.5, z, { count: 30, speed: [1, 6], size: [2.5, 5.5], life: [1.0, 1.9], color: PAL.inkMid, alpha: 0.4, up: 2, gravity: -0.3, grow: 0.8, sizeEnd: 0.3 });
      }
    }
    // 烟墨
    smoke(x, y, z, count, size, color, alpha) {
      this.particles.burst({ x, y, z, count: count || 6, speed: [0.3, 1.8], size: [(size || 1) * 1.4, (size || 1) * 2.8], life: [0.7, 1.4], color: color !== undefined ? color : PAL.inkMid, alpha: alpha !== undefined ? alpha : 0.35, up: 1.2, radius: size || 1, gravity: -0.5, drag: 2.0, grow: 0.5, sizeEnd: 0.3 });
    }
    // 纸白留白飞沫
    paperSplash(x, y, z, count) {
      this.particles.burst({ x, y, z, count: count || 12, speed: [3, 9], size: [0.4, 1.2], life: [0.35, 0.8], color: [PAL.paperLight, PAL.paper, PAL.paperDark], up: 3, radius: 0.3, gravity: 10 });
    }
  }

  window.InkFX.SlashPool = SlashPool; window.InkFX.RingPool = RingPool;
  window.InkFX.WorldFX = WorldFX;
})();