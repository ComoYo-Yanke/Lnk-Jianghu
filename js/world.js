/* 墨江湖 · 场景核心：宣纸大地 / 环抱远山 / 随镜赤日 / 流动雾霭 / 天气粒子 */
(function () {
  const PAL = InkFX.PAL, NOISE = InkFX.GLSL_NOISE;
  const ARENA_R = 19;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const col = (h) => new THREE.Color(h);
  const _c = new THREE.Color();

  // 各幕·各处的天时与天气
  const AREA_FX = {
    1: [
      { mood: 0.0, sunScale: 4.9, sunColor: PAL.red, sunAlpha: 0.86, sunOff: { az: 0.42, elev: 0.175 }, amb: 'rain', mist: [0.45, 0.8, 0.88, 0.78] },
      { mood: 0.14, sunScale: 5.8, sunColor: 0xc2462f, sunAlpha: 0.9, sunOff: { az: -0.32, elev: 0.2 }, amb: 'leaves', mist: [0.38, 0.7, 0.82, 0.72] },
      { mood: 0.34, zen: 0.85, sunScale: 6.6, sunColor: 0x9c2c21, sunAlpha: 0.95, sunOff: { az: 0.12, elev: 0.13 }, amb: 'dusk', mist: [0.36, 0.66, 0.78, 0.7] },
    ],
    2: [
      { mood: 0.38, sunScale: 4.4, sunColor: 0xb54a38, sunAlpha: 0.74, sunOff: { az: -0.44, elev: 0.2 }, amb: 'snow', mist: [0.4, 0.72, 0.82, 0.74] },
      { mood: 0.58, sunScale: 5.2, sunColor: 0x9a4034, sunAlpha: 0.8, sunOff: { az: 0.3, elev: 0.17 }, amb: 'blizzard', mist: [0.5, 0.85, 0.9, 0.8] },
      { mood: 0.42, sunScale: 5.4, sunColor: 0xc9563c, sunAlpha: 0.86, sunOff: { az: -0.26, elev: 0.14 }, amb: 'petals', mist: [0.4, 0.7, 0.8, 0.74] },
    ],
    3: [
      { mood: 0.9, sunScale: 6.8, sunColor: 0xa83224, sunAlpha: 0.94, sunOff: { az: 0.38, elev: 0.165 }, amb: 'abyss', mist: [0.3, 0.42, 0.5, 0.46] },
      { mood: 1.08, sunScale: 7.2, sunColor: 0x8f2a20, sunAlpha: 0.92, sunOff: { az: -0.3, elev: 0.15 }, amb: 'inkrain', mist: [0.34, 0.48, 0.55, 0.5] },
      { mood: 1.18, zen: 0.9, sunScale: 8.2, sunColor: 0x9c2a1f, sunAlpha: 0.98, sunOff: { az: 0.06, elev: 0.155 }, amb: 'finale', mist: [0.4, 0.54, 0.6, 0.55] },
    ],
  };

  // ---------------- 环抱群山的剪影（360° 可旋转视角） ----------------
  function buildMountainRing(radius, base, amp, color, seed, biasDir) {
    const SEG = 260; const pos = [], ang = [], top = [], idx = [];
    for (let i = 0; i <= SEG; i++) {
      const a = i / SEG * Math.PI * 2; const u = a * 9.0;
      let n = 0.55 + 0.28 * Math.sin(u * 1.0 + seed) + 0.16 * Math.sin(u * 2.3 + seed * 2.1) + 0.1 * Math.sin(u * 5.1 + seed * 3.7) + 0.07 * Math.abs(Math.sin(u * 8.7 + seed));
      const bias = 0.5 + 0.5 * Math.cos(a - biasDir);
      const peak = Math.exp(-Math.pow(Math.sin((a - biasDir - 0.22) / 2) * 4.2, 2)) * 0.62;
      const peak2 = Math.exp(-Math.pow(Math.sin((a - biasDir + 0.85) / 2) * 5.5, 2)) * 0.34;
      const h = base + amp * (n * (0.68 + 0.5 * bias * bias) + peak * (0.45 + bias) + peak2 * (0.32 + bias * 0.5));
      const x = Math.sin(a) * radius, z = Math.cos(a) * radius;
      pos.push(x, h, z, x, -4, z); ang.push(a, a); top.push(1, 0);
      if (i < SEG) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('aAng', new THREE.BufferAttribute(new Float32Array(ang), 1));
    geo.setAttribute('aTop', new THREE.BufferAttribute(new Float32Array(top), 1));
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTop: { value: col(color) }, uBase: { value: col(PAL.paper) }, uSeed: { value: seed } },
      vertexShader: `attribute float aAng; attribute float aTop; varying float vA; varying float vT;
        void main(){ vA = aAng; vT = aTop; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: NOISE + `
        uniform vec3 uTop, uBase; uniform float uSeed; varying float vA; varying float vT;
        void main(){
          float t = vT; vec2 q = vec2(cos(vA), sin(vA));
          float n = fbm(q * 2.4 + uSeed);
          float n2 = fbm(q * 6.5 + uSeed * 2.3);
          float streak = vnoise(vec2(vA * 5.5 + uSeed, t * 2.2));
          float ridge = 0.42 + (n - 0.5) * 0.42 + (streak - 0.5) * 0.1;
          float k = smoothstep(ridge - 0.08, ridge + 0.42, t);
          vec3 c = mix(uBase, uTop, k);
          c = mix(c, uTop * 0.78, smoothstep(0.55, 0.9, t) * 0.5 * streak);
          c = mix(c, uTop * 0.9, smoothstep(0.45, 0.7, n2) * 0.22 * smoothstep(0.2, 0.8, t));
          c = mix(c, uBase, (1.0 - smoothstep(0.0, 0.34, t)) * 0.75);
          gl_FragColor = vec4(c, 1.0);
        }`,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; return mesh;
  }

  // ---------------- 朱日 / 赤月 ----------------
  function buildSun(radius, color, seed) {
    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uColor: { value: col(color) }, uSeed: { value: seed }, uAlpha: { value: 0.86 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: NOISE + `
        uniform vec3 uColor; uniform float uSeed, uAlpha; varying vec2 vUv;
        void main(){
          vec2 p = (vUv - 0.5) * 2.0; float r = length(p); float ang = atan(p.y, p.x);
          float n = fbm(vec2(ang * 1.6 + uSeed, r * 2.5 + uSeed));
          float edge = 0.86 + (n - 0.5) * 0.16;
          float a = smoothstep(edge + 0.02, edge - 0.03, r);
          float gr = 0.84 + 0.16 * smoothstep(0.3, 0.7, fbm(p * 4.0 + uSeed * 2.0));
          float halo = smoothstep(1.22, 0.96, r) * 0.2 * smoothstep(1.0, 0.94, r);
          a *= 1.0 - smoothstep(0.6, 1.05, -p.y + (n - 0.5) * 0.4) * 0.35;
          if(a < 0.01 && halo < 0.01) discard;
          gl_FragColor = vec4(uColor * gr, clamp(a * uAlpha + halo * uAlpha, 0.0, 1.0));
        }`,
    });
    const m = new THREE.Mesh(geo, mat); m.scale.setScalar(radius); m.renderOrder = -3; m.frustumCulled = false;
    return m;
  }

  // ---------------- 天空墨漩 ----------------
  function buildSwirl(size, color, alpha, seed) {
    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uColor: { value: col(color) }, uAlpha: { value: alpha }, uSeed: { value: seed }, uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: NOISE + `
        uniform vec3 uColor; uniform float uAlpha, uSeed, uTime; varying vec2 vUv;
        void main(){
          vec2 p = (vUv - 0.5) * 2.0; float r = length(p); float ang = atan(p.y, p.x);
          float swirl = fbm(vec2(ang * 1.4 + r * 3.2 - uTime * 0.05 + uSeed, r * 2.6 - uTime * 0.03 + uSeed * 0.7));
          float swirl2 = fbm(vec2(ang * 3.0 - r * 2.0 + uTime * 0.04 + uSeed * 2.0, r * 4.0 + uSeed));
          float m = swirl * 0.72 + swirl2 * 0.28;
          float a = smoothstep(0.42, 0.78, m) * smoothstep(1.0, 0.42, r) * smoothstep(0.12, 0.4, r);
          if(a < 0.01) discard;
          gl_FragColor = vec4(uColor, a * uAlpha);
        }`,
    });
    const m = new THREE.Mesh(geo, mat); m.scale.setScalar(size); m.renderOrder = -2; m.frustumCulled = false;
    return m;
  }

  // ---------------- 雾气 ----------------
  function buildMist(w, h, color, alpha, speed, seed) {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uColor: { value: col(color) }, uAlpha: { value: alpha }, uSpeed: { value: speed }, uSeed: { value: seed } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: NOISE + `
        uniform float uTime, uAlpha, uSpeed, uSeed; uniform vec3 uColor; varying vec2 vUv;
        void main(){
          vec2 uv = vUv; float t = uTime * uSpeed;
          float n = fbm(vec2(uv.x * 3.2 + t + uSeed, uv.y * 1.8 - t * 0.25 + uSeed * 0.7));
          float n2 = fbm(vec2(uv.x * 7.0 - t * 0.6 + uSeed * 2.0, uv.y * 3.0 + uSeed));
          float edge = smoothstep(0.0, 0.22, uv.x) * smoothstep(1.0, 0.78, uv.x) * smoothstep(0.0, 0.25, uv.y) * smoothstep(1.0, 0.5, uv.y);
          float a = smoothstep(0.34, 0.8, n * 0.75 + n2 * 0.25 + (1.0 - uv.y) * 0.28 - 0.12) * edge * uAlpha;
          gl_FragColor = vec4(uColor, a);
        }`,
    });
    const m = new THREE.Mesh(geo, mat); m.renderOrder = -1; m.frustumCulled = false;
    return m;
  }

  // ================= World =================
  class World {
    constructor(scene, camera) {
      this.scene = scene; this.camera = camera; this.act = 1; this.time = 0;
      this.theme = new THREE.Group(); scene.add(this.theme);
      this.floaters = []; this.emitters = []; this.themeMats = []; this.swirls = []; this.glyphs = []; this.themeGlyphs = []; this.flagMats = [];
      this.leafGeo = InkWorldProps.leafGeometry();
      this.rippleT = 0.2; this.skyT = 3.0;
      const fogCol = col(PAL.paper);
      scene.background = fogCol.clone(); scene.fog = new THREE.Fog(fogCol.clone(), 34, 125);

      this._buildGround();
      this._buildGlyphs();
      this._buildMist();
      this._buildAmbient();
      this._buildBackdropBase();
      this.setAct(1, true);
    }

    _buildGround() {
      const geo = new THREE.PlaneGeometry(320, 320, 1, 1); geo.rotateX(-Math.PI / 2);
      this.groundMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uMood: { value: 0 }, uZen: { value: 0 }, uRadius: { value: ARENA_R }, uFog: { value: col(PAL.paper) }, uPaper: { value: col(PAL.paper) } },
        vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
        fragmentShader: NOISE + `
          uniform float uTime, uMood, uZen, uRadius; uniform vec3 uFog, uPaper; varying vec3 vW;
          void main(){
            vec2 p = vW.xz; float r = length(p); float ang = atan(p.y, p.x);
            vec3 paper = uPaper;
            float wash = fbm(p * 0.075 + 3.1), wash2 = fbm(p * 0.17 + 11.7), wash3 = fbm(p * 0.055 + 21.3);
            vec3 c = mix(paper, paper * vec3(0.93, 0.92, 0.89), smoothstep(0.42, 0.78, wash) * (0.5 + uMood * 0.3));
            c = mix(c, paper * vec3(0.86, 0.85, 0.82), smoothstep(0.55, 0.85, wash2) * (0.22 + uMood * 0.3));
            c = mix(c, paper * vec3(0.82, 0.835, 0.86), smoothstep(0.48, 0.84, wash3) * uMood * 0.42);
            float fiber = vnoise(vec2(p.x * 1.4 + p.y * 0.3, p.y * 11.0)) * 0.5 + vnoise(vec2(p.x * 13.0, p.y * 1.7 - p.x * 0.4)) * 0.5;
            c *= 0.965 + 0.055 * fiber;
            vec3 ink = vec3(0.075, 0.075, 0.09);
            float pool = smoothstep(0.57, 0.82, fbm(p * 0.19 + 7.3 + vec2(sin(uTime * 0.05) * 0.1, 0.0)));
            float poolMask = smoothstep(3.5, 12.0, r);
            c = mix(c, ink * 1.25, pool * poolMask * (0.07 + uMood * 0.34));
            float faint = smoothstep(0.12, 0.0, abs(r - 10.2 + (vnoise(vec2(ang * 3.0, 1.0)) - 0.5) * 0.6)) * smoothstep(0.22, 0.6, vnoise(vec2(ang * 18.0, 2.0)));
            c = mix(c, ink, faint * 0.1);
            // 枯山水砂纹
            if(uZen > 0.01){
              float zr = length(p - vec2(0.0, 1.0));
              float rakeL = smoothstep(0.72, 0.97, abs(sin(zr * 8.2)));
              float zmask = smoothstep(2.0, 3.2, zr) * smoothstep(15.5, 10.5, zr) * (0.55 + 0.45 * smoothstep(0.3, 0.7, fbm(p * 0.5 + 4.0)));
              c = mix(c, ink, rakeL * zmask * 0.14 * uZen);
            }
            float ringR = uRadius + 0.2 * sin(ang * 3.0 + 1.0) + 0.13 * sin(ang * 7.0 + 2.2) + (vnoise(vec2(ang * 5.0, 3.7)) - 0.5) * 0.42;
            float dist = abs(r - ringR);
            float band = smoothstep(0.27, 0.03, dist);
            float dry = smoothstep(0.2, 0.55, vnoise(vec2(ang * 26.0, r * 0.8)));
            c = mix(c, ink, band * (0.5 + 0.42 * dry) * 0.92);
            float band2 = smoothstep(0.08, 0.018, abs(r - ringR - 0.5)) * smoothstep(0.35, 0.65, vnoise(vec2(ang * 9.0, 5.1)));
            c = mix(c, ink, band2 * 0.5);
            vec2 g = vec2(ang * 30.0, r * 1.25); vec2 cell = floor(g); vec2 f = fract(g) - 0.5;
            float h = hash21(cell); float off = step(0.6, h);
            float dots = smoothstep(0.24, 0.05, length(f - (vec2(hash21(cell + 1.7), hash21(cell + 3.1)) - 0.5) * 0.62)) * off;
            dots *= smoothstep(1.4, 2.3, dist) * (1.0 - smoothstep(4.6, 10.5, dist));
            c = mix(c, ink, dots * 0.68);
            vec2 g2 = vec2(ang * 13.0, r * 0.6); vec2 cell2 = floor(g2); vec2 f2 = fract(g2) - 0.5;
            float h2 = hash21(cell2 + 9.0);
            float dots2 = smoothstep(0.28, 0.08, length(f2 * vec2(1.0, 0.55) - (vec2(hash21(cell2 + 2.7), hash21(cell2 + 6.1)) - 0.5) * 0.5)) * step(0.78, h2);
            dots2 *= smoothstep(2.2, 3.4, dist) * (1.0 - smoothstep(6.0, 13.5, dist));
            c = mix(c, ink, dots2 * 0.35);
            float halo = smoothstep(2.6, 0.1, dist) * (1.0 - band) * smoothstep(0.3, 0.7, fbm(p * 0.8 + 1.0)) * 0.13;
            c = mix(c, ink, halo);
            float d = length(cameraPosition - vW);
            c = mix(c, uFog, smoothstep(40.0, 120.0, d));
            gl_FragColor = vec4(c, 1.0);
          }`,
      });
      const ground = new THREE.Mesh(geo, this.groundMat);
      ground.position.y = 0; ground.frustumCulled = false; ground.renderOrder = 0; this.scene.add(ground);
    }

    _buildGlyphs() {
      const mk = (ch, size, x, z, op, rot) => {
        const mat = new THREE.MeshBasicMaterial({ map: InkFX3.glyphTexture(ch, 'ink'), transparent: true, opacity: op, depthWrite: false });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
        m.position.set(x, 0.034, z); m.scale.setScalar(size); m.rotation.y = rot || 0; m.renderOrder = 0; this.scene.add(m);
        this.glyphs.push({ m, baseOp: op });
      };
      mk('墨', 16, 0, 0.5, 0.05, 0.08);
      [['风', -13.8, -13.2], ['林', 13.8, -13.2], ['火', 13.8, 13.2], ['山', -13.8, 13.2]].forEach(([ch, x, z], i) => mk(ch, 5.0, x, z, 0.065, (i % 2 ? -1 : 1) * 0.16));
    }

    _buildMist() {
      // 跟随镜头的雾带
      this.mists = [
        buildMist(100, 5.5, PAL.paperLight, 0.5, 0.02, 8.8),
        buildMist(150, 11, PAL.paperLight, 0.85, 0.012, 1.3),
        buildMist(200, 16, PAL.paper, 0.9, 0.008, 4.2),
        buildMist(290, 24, PAL.paper, 0.78, 0.006, 12.1),
      ];
      this.mistDefs = [{ dist: 23, y: 0.7 }, { dist: 33, y: 2.0 }, { dist: 47, y: 3.6 }, { dist: 68, y: 6.2 }];
      for (const m of this.mists) this.scene.add(m);
    }

    _buildBackdropBase() {
      // 全角度环抱群山：主峰朝 -Z（初始面向）
      this.mtnNear = buildMountainRing(64, 1.4, 6.5, 0x6c6a66, 8.3, Math.PI);
      this.mtnMid = buildMountainRing(84, 3.6, 10.5, 0x928e85, 4.2, Math.PI);
      this.mtnFar = buildMountainRing(108, 7.0, 15.5, 0xb4afa2, 1.7, Math.PI + 0.15);
      this.scene.add(this.mtnFar, this.mtnMid, this.mtnNear);
      this.sun = buildSun(4.9, PAL.red, 2.1); this.scene.add(this.sun);
      this.swirls = [buildSwirl(15, 0x2c2c33, 0.62, 2.0), buildSwirl(27, 0x4a4a52, 0.32, 5.3)];
      this.swirls.forEach(s => { s.visible = false; this.scene.add(s); });
    }

    _buildAmbient() {
      const N = 440; this.ambCount = N;
      const pos = new Float32Array(N * 3), seed = new Float32Array(N * 3), colA = new Float32Array(N * 3), sizeA = new Float32Array(N), kindA = new Float32Array(N);
      for (let i = 0; i < N; i++) { pos[i * 3] = rnd(-28, 28); pos[i * 3 + 1] = rnd(0, 16); pos[i * 3 + 2] = rnd(-28, 28); seed[i * 3] = Math.random(); seed[i * 3 + 1] = Math.random(); seed[i * 3 + 2] = Math.random(); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
      geo.setAttribute('aColor', new THREE.BufferAttribute(colA, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sizeA, 1));
      geo.setAttribute('aKind', new THREE.BufferAttribute(kindA, 1));
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
      this.ambGeo = geo;
      this.ambMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uTime: { value: 0 }, uSpeed: { value: 26 }, uSlant: { value: -0.3 }, uSway: { value: 0.4 }, uPx: { value: Math.min(2, window.devicePixelRatio || 1) } },
        vertexShader: `
          attribute vec3 aSeed; attribute vec3 aColor; attribute float aSize; attribute float aKind;
          uniform float uTime, uSpeed, uSlant, uSway, uPx;
          varying vec3 vC; varying float vAlpha; varying float vKind; varying float vSeed;
          void main(){
            float leaf = step(2.5, aKind);
            float spd = uSpeed * mix(1.0, 0.12, leaf) * (0.55 + aSeed.y * 0.9);
            float y = mod(position.y - uTime * spd, 16.0);
            float sl = uSlant * mix(1.0, 0.55, leaf);
            float sway = uSway * mix(1.0, 3.4, leaf);
            float R = 58.0;
            float bx = position.x + sl * (16.0 - y) + sin(uTime * 0.7 + aSeed.x * 30.0 + y * 0.35) * sway;
            float bz = position.z + cos(uTime * 0.5 + aSeed.x * 21.0) * sway * 0.5;
            float wx = cameraPosition.x + mod(bx - cameraPosition.x + R * 0.5, R) - R * 0.5;
            float wz = cameraPosition.z + mod(bz - cameraPosition.z + R * 0.5, R) - R * 0.5;
            vec4 mv = viewMatrix * vec4(wx, y, wz, 1.0);
            gl_Position = projectionMatrix * mv;
            float mult = aKind < 0.5 ? 26.0 : (leaf > 0.5 ? 6.0 : 4.0);
            gl_PointSize = min(aSize * uPx * (26.0 / max(4.0, -mv.z)) * mult, 74.0);
            vC = aColor; vKind = aKind; vSeed = aSeed.x;
            vAlpha = (aKind < 0.5 ? (0.2 + 0.24 * aSeed.z) : (0.6 + 0.4 * aSeed.z)) * smoothstep(2.0, 6.0, -mv.z);
          }`,
        fragmentShader: `
          varying vec3 vC; varying float vAlpha; varying float vKind; varying float vSeed;
          void main(){
            vec2 p = gl_PointCoord - 0.5; float a;
            if(vKind < 0.5){
              float x = abs(p.x + p.y * 0.3);
              a = smoothstep(0.028, 0.0, x) * smoothstep(0.5, 0.2, abs(p.y));
              a *= 0.8 + 0.2 * sin(vSeed * 40.0);
            } else if(vKind < 1.5){
              vec2 q = p * 2.0; float r = length(q); if(r > 1.0) discard;
              float wob = 0.72 + 0.24 * sin(atan(q.y, q.x) * 4.0 + vSeed * 20.0);
              a = smoothstep(wob, wob - 0.3, r) * 0.92;
            } else if(vKind < 2.5){
              vec2 q = p * 2.0; float r = length(q); if(r > 1.0) discard;
              float wob = 0.68 + 0.25 * sin(atan(q.y, q.x) * 3.0 + vSeed * 17.0) * sin(atan(q.y, q.x) * 5.0 + vSeed * 9.0);
              a = smoothstep(wob, wob - 0.28, r) * 0.9;
            } else {
              vec2 q = p * 2.0;
              float w = 0.5 * (1.0 - pow(abs(q.y), 1.6)) + 0.04;
              a = smoothstep(w, w - 0.14, abs(q.x) + q.y * 0.12 * sign(vSeed - 0.5)) * smoothstep(1.0, 0.82, abs(q.y));
              a *= 0.78 + 0.22 * sin(q.x * 18.0 + vSeed * 20.0);
            }
            if(a < 0.02) discard;
            gl_FragColor = vec4(vC, a * vAlpha);
          }`,
      });
      this.ambient = new THREE.Points(geo, this.ambMat);
      this.ambient.frustumCulled = false; this.ambient.renderOrder = 7; this.scene.add(this.ambient);
    }

    _configureAmbient(act, profile) {
      profile = profile || (act === 1 ? 'rain' : act === 2 ? 'snow' : 'abyss');
      const N = this.ambCount;
      const colA = this.ambGeo.attributes.aColor.array, sizeA = this.ambGeo.attributes.aSize.array, kindA = this.ambGeo.attributes.aKind.array;
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      for (let i = 0; i < N; i++) {
        let c, s, k; const r = Math.random(); k = 1; c = 0x66646a; s = 2.4;
        if (profile === 'rain') {
          if (r < 0.46) { c = Math.random() < 0.35 ? 0x8b898e : 0x6a696f; s = rnd(1.6, 2.8); k = 0; }
          else if (r < 0.92) { c = pick([0x2c3a33, 0x3a4440, 0x3f3f46, 0xa8362a]); s = rnd(2.4, 4.0); k = 3; }
          else { c = 0x5c5b60; s = rnd(1.6, 2.6); k = 0; }
        } else if (profile === 'leaves') {
          if (r < 0.08) { c = 0x7f7d82; s = rnd(1.6, 2.6); k = 0; }
          else if (r < 0.95) { c = pick([0x9c3226, 0xb0392a, 0x2c3a33, 0x3f4a40, 0x24322c, 0xd0573c]); s = rnd(2.6, 4.4); k = 3; }
          else { c = 0x4a494e; s = rnd(2, 3); k = 3; }
        } else if (profile === 'dusk') {
          if (r < 0.6) { c = pick([0x9c3226, 0xb0392a, 0x7a2418, 0x2c2a26, 0x3c3a30]); s = rnd(2.4, 4.2); k = 3; }
          else if (r < 0.9) { c = pick([0xd0573c, 0xe06a48, 0xb0392a]); s = rnd(1.2, 2.6); k = 2; }
          else { c = 0x1a1a1f; s = rnd(2.2, 3.6); k = 0; }
        } else if (profile === 'snow') {
          if (r < 0.64) { c = pick([0x87857f, 0xa9a59b, 0xf3efe6, 0xc9c5bb]); s = rnd(1.6, 3.8); }
          else if (r < 0.9) { c = pick([0xb0392a, 0xcf4a34]); s = rnd(2.2, 3.6); }
          else { c = 0x66646a; s = rnd(1.4, 2.4); }
        } else if (profile === 'blizzard') {
          if (r < 0.72) { c = pick([0x87857f, 0xa9a59b, 0xf3efe6, 0xd6d2c8]); s = rnd(1.8, 4.0); }
          else if (r < 0.9) { c = pick([0xb0392a, 0xcf4a34]); s = rnd(2.2, 3.4); }
          else { c = 0x5f5d63; s = rnd(1.4, 2.4); }
        } else if (profile === 'petals') {
          if (r < 0.46) { c = pick([0xb0392a, 0xcf4a34, 0x8e2d20, 0xe06a48]); s = rnd(2.2, 3.8); }
          else if (r < 0.7) { c = pick([0x87857f, 0xa9a59b, 0xf3efe6]); s = rnd(1.6, 3.2); }
          else if (r < 0.88) { c = pick([0xe7dcc3, 0xf1ead9]); s = rnd(2.0, 3.2); }
          else { c = 0x66646a; s = rnd(1.4, 2.4); }
        } else if (profile === 'inkrain' || profile === 'finale') {
          if (r < (profile === 'finale' ? 0.42 : 0.52)) { c = pick([0x34343c, 0x101015, 0x1c1c22]); s = rnd(1.8, 4.0); k = 2; }
          else if (r < 0.8) { c = pick([0xcf4a34, 0xe06a48, 0x9a3030]); s = rnd(1.4, 3.2); k = 2; }
          else if (r < 0.93) { c = 0xd9d2c0; s = rnd(1.2, 2.4); k = 2; }
          else { c = 0x9a3030; s = rnd(2.2, 3.4); k = 3; }
        } else { // abyss
          if (r < 0.5) { c = Math.random() < 0.3 ? 0x34343c : 0x101015; s = rnd(1.6, 3.8); k = 2; }
          else if (r < 0.78) { c = pick([0xcf4a34, 0xe06a48]); s = rnd(1.4, 3.0); k = 2; }
          else if (r < 0.92) { c = 0xd9d2c0; s = rnd(1.2, 2.4); k = 2; }
          else { c = 0x9a3030; s = rnd(2.2, 3.4); k = 3; }
        }
        _c.set(c); colA[i * 3] = _c.r; colA[i * 3 + 1] = _c.g; colA[i * 3 + 2] = _c.b; sizeA[i] = s; kindA[i] = k;
      }
      this.ambGeo.attributes.aColor.needsUpdate = true; this.ambGeo.attributes.aSize.needsUpdate = true; this.ambGeo.attributes.aKind.needsUpdate = true;
      const u = this.ambMat.uniforms;
      const presets = {
        rain: [27, -0.3, 0.12], leaves: [21, 0.42, 0.35], dusk: [3.2, 0.18, 1.9], snow: [2.4, 0.12, 1.6], blizzard: [6.8, 0.75, 2.6], petals: [2.7, 0.22, 2.3],
        abyss: [-1.5, 0.1, 1.1], inkrain: [-1.8, 0.08, 1.3], finale: [-2.2, 0.05, 1.5],
      };
      const pr = presets[profile] || presets.rain; u.uSpeed.value = pr[0]; u.uSlant.value = pr[1]; u.uSway.value = pr[2];
    }

    // 把同材质的静态布景合并成少量网格，大幅减少 draw call
    _mergeTheme() {
      const g = this.theme; g.position.set(0, 0, 0); g.updateMatrixWorld(true);
      const batches = new Map(), remove = [];
      g.traverse(o => {
        if (!o.isMesh) return;
        const m = o.material;
        if (!m || !m.isMeshBasicMaterial || m.map || m.transparent || m.alphaTest > 0) return;
        let anc = o, skip = false; while (anc && anc !== g) { if (anc.userData && anc.userData.noMerge) { skip = true; break; } anc = anc.parent; } if (skip) return;
        const geo = o.geometry; if (!geo || !geo.attributes || !geo.attributes.position) return;
        let arr = batches.get(m); if (!arr) { arr = []; batches.set(m, arr); }
        arr.push({ geo, mat4: o.matrixWorld.clone() }); remove.push(o);
      });
      if (remove.length < 40) return;
      const v = new THREE.Vector3();
      for (const [mat, list] of batches) {
        const parts = []; let total = 0;
        for (const it of list) {
          const src = it.geo.index ? it.geo.toNonIndexed() : it.geo;
          const pos = src.attributes.position, a = new Float32Array(pos.count * 3);
          for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(it.mat4); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }
          parts.push(a); total += a.length;
          if (src !== it.geo) src.dispose();
        }
        const merged = new Float32Array(total); let off = 0;
        for (const p of parts) { merged.set(p, off); off += p.length; }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(merged, 3));
        const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.userData.merged = true;
        g.add(mesh);
      }
      for (const o of remove) { if (o.parent) o.parent.remove(o); }
    }

    _clearTheme() {
      const g = this.theme;
      for (let i = g.children.length - 1; i >= 0; i--) {
        const c = g.children[i]; g.remove(c);
        c.traverse(o => { if (o.geometry && o.geometry !== this.leafGeo) o.geometry.dispose(); });
      }
      for (const m of this.themeMats) m.dispose();
      if (this.flagMats) for (const m of this.flagMats) m.dispose();
      this.themeMats = []; this.floaters = []; this.themeGlyphs = []; this.flagMats = [];
    }
    _basic(color) { const m = new THREE.MeshBasicMaterial({ color, fog: true }); this.themeMats.push(m); return m; }
    _basicDS(color) { const m = new THREE.MeshBasicMaterial({ color, fog: true, side: THREE.DoubleSide }); this.themeMats.push(m); return m; }

    setAct(act, instant, area) {
      area = area || 0;
      this.act = act; this.area = area;
      const cfg = (AREA_FX[act] && AREA_FX[act][area]) || AREA_FX[1][0];
      this._clearTheme();
      this.theme.position.y = 0;
      this._configureAmbient(act, cfg.amb);
      this.groundMat.uniforms.uMood.value = cfg.mood; this.groundMat.uniforms.uZen.value = cfg.zen || 0; this.emitters = [];
      for (const g of this.glyphs) g.m.material.opacity = g.baseOp * (1 + cfg.mood * 0.8);
      this.mtnNear.scale.y = act === 3 ? 0.62 : 1; this.mtnMid.scale.y = act === 3 ? 0.84 : 1;
      this.swirls.forEach(s => { s.visible = act === 3; });
      this.sun.scale.setScalar(cfg.sunScale); this.sun.material.uniforms.uColor.value.set(cfg.sunColor); this.sun.material.uniforms.uAlpha.value = cfg.sunAlpha;
      this.sunOff = cfg.sunOff;
      this.swirls[0].material.uniforms.uAlpha.value = 0.62; this.swirls[1].material.uniforms.uAlpha.value = 0.3;
      if (act === 1) this._buildAct1(area);
      else if (act === 2) this._buildAct2(area);
      else this._buildAct3(area);
      this._mergeTheme();
      this.theme.position.y = 0; this.theme.position.x = 0;
      const mistCols = act === 1 ? [PAL.paperLight, PAL.paperLight, PAL.paper, PAL.paper] : act === 2 ? [0xf3f0e8, 0xf3f0e8, PAL.paper, PAL.paper] : [0xbdb7aa, 0xbab4a8, 0xb0aa9e, 0xa9a397];
      for (let i = 0; i < this.mists.length; i++) { this.mists[i].material.uniforms.uColor.value.set(mistCols[i]); this.mists[i].material.uniforms.uAlpha.value = cfg.mist[i]; }
      this.rippleT = 0.2; this.skyT = 2.5;
    }

    update(dt, t, fx, player, camYaw) {
      this.time += dt; this.groundMat.uniforms.uTime.value = t; this.ambMat.uniforms.uTime.value = t;
      const yaw = camYaw !== undefined ? camYaw : Math.PI;
      const fwx = Math.sin(yaw), fwz = Math.cos(yaw), cam = this.camera.position;
      // 雾带随镜头
      for (let i = 0; i < this.mists.length; i++) {
        const m = this.mists[i], d = this.mistDefs[i];
        m.position.set(cam.x + fwx * d.dist, d.y + (this.act === 3 ? 0.3 : 0), cam.z + fwz * d.dist);
        m.rotation.y = yaw + Math.PI;
        m.material.uniforms.uTime.value = t;
      }
      for (const f of this.floaters) {
        if (f.type === 'crane') { const a = t * f.sp + f.ph; f.mesh.position.set(f.cx + Math.cos(a) * f.r, f.baseY + Math.sin(t * 1.1 + f.ph) * 0.7, f.cz + Math.sin(a) * f.r * 0.72); f.mesh.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a) * 0.72); const fl = Math.sin(t * 5.2 + f.ph); f.wingL.rotation.z = 0.22 + fl * 0.55; f.wingR.rotation.z = -0.22 - fl * 0.55; continue; }
        if (f.type === 'koin') { f.mesh.rotation.z = Math.sin(t * 2.6 + f.ph) * 0.16 - 0.06; f.mesh.rotation.y = Math.sin(t * 1.7 + f.ph) * 0.28; continue; }
        f.mesh.position.y = f.baseY + Math.sin(t * f.sp + f.ph) * f.amp; f.mesh.rotation.y += f.rs * dt;
      }
      if (fx && this.emitters) for (const em of this.emitters) { em.t -= dt; if (em.t <= 0) { em.t = 0.26; fx.particles.spawn({ x: em.x + rnd(-0.15, 0.15), y: em.y, z: em.z + rnd(-0.15, 0.15), vx: rnd(-0.25, 0.25), vy: rnd(0.8, 1.4), vz: rnd(-0.2, 0.2), life: rnd(1.2, 2.0), size: rnd(0.35, 0.7), sizeEnd: rnd(1.3, 2.3), color: 0x62626a, alpha: 0.34, gravity: -0.3, drag: 0.4 }); } }
      for (const g of this.themeGlyphs) { if (g.pulse) g.mesh.material.opacity = g.baseOp * (0.78 + 0.22 * Math.sin(t * 2.2 + g.ph)); }
      for (const m of this.flagMats) m.uniforms.uTime.value = t;
      // 赤日/墨月悬于镜前天际
      const so = this.sunOff || { az: 0.42, elev: 0.175 }, R = 54;
      const az = yaw + so.az, sx = cam.x + Math.sin(az) * R, sz = cam.z + Math.cos(az) * R, sy = cam.y + so.elev * R;
      this.sun.position.set(sx, sy, sz); this.sun.rotation.y = yaw + Math.PI;
      if (this.act === 3) {
        this.swirls[0].position.set(cam.x + Math.sin(az) * (R + 1.5), sy - 0.3, cam.z + Math.cos(az) * (R + 1.5)); this.swirls[0].rotation.y = yaw + Math.PI;
        this.swirls[1].position.set(cam.x + Math.sin(az) * (R + 2.2), sy - 0.3, cam.z + Math.cos(az) * (R + 2.2)); this.swirls[1].rotation.y = yaw + Math.PI;
        this.swirls[0].material.uniforms.uTime.value = t; this.swirls[1].material.uniforms.uTime.value = t;
      }
      if (!fx || !player || !player.noAmbientFx) return;
      if (this.act === 1) {
        this.rippleT -= dt;
        if (this.rippleT <= 0) {
          this.rippleT = rnd(0.07, 0.16);
          const a = Math.random() * 6.283, r = rnd(2.5, 21);
          let x = player.x + Math.cos(a) * r, z = player.z + Math.sin(a) * r;
          const cr = Math.hypot(x, z); if (cr > 24) { x *= 24 / cr; z *= 24 / cr; }
          fx.ring({ x, z, r0: 0.04, r1: rnd(0.5, 0.95), dur: rnd(0.7, 1.0), color: 0x55545a, thick: 0.03, fill: 0, alpha: 0.34 });
        }
      }
      if (this.act === 3) {
        this.skyT -= dt;
        if (this.skyT <= 0) {
          this.skyT = rnd(2.8, 6.0);
          const ang = yaw + rnd(-0.75, 0.75), d = 36;
          fx.slash({ x: player.x + Math.sin(ang) * d + rnd(-8, 8), y: rnd(11, 15.5), z: player.z + Math.cos(ang) * d, angle: yaw + rnd(-1.0, 1.0), radius: rnd(4, 8), arc: rnd(0.5, 0.95), inner: 0.55, dur: 0.55, revealTime: 0.1, color: Math.random() < 0.7 ? PAL.redBright : PAL.ink, opacity: 0.65, tiltX: rnd(-0.5, 0.5), tiltZ: rnd(-0.6, 0.6) });
        }
      }
    }
  }

  window.InkWorld = World; window.ARENA_R = ARENA_R;
  window.InkWorldUtil = { rnd, col };
})();