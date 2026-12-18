/* 墨江湖 · 水墨渲染核心：墨色材质 / 墨点粒子 / 地面墨渍 */
(function () {
  THREE.ColorManagement.enabled = false;

  const PAL = {
    paper: 0xece6d6, paperLight: 0xf6f1e4, paperDark: 0xcfc7b2,
    ink: 0x17171b, inkDeep: 0x09090b, inkMid: 0x38383f, inkLight: 0x8d8b87,
    red: 0xb0392a, redBright: 0xd24a35, redDeep: 0x7e2419,
  };
  const col = (h) => new THREE.Color(h);
  const _c = new THREE.Color();

  const GLSL_NOISE = `
    float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
    float vnoise(vec2 p){
      vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
      float a=hash21(i), b=hash21(i+vec2(1.0,0.0)), c=hash21(i+vec2(0.0,1.0)), d=hash21(i+vec2(1.0,1.0));
      return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
    }
    float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*vnoise(p); p=p*2.03+vec2(17.3,9.1); a*=0.5; } return v; }
  `;

  // ---------------- 墨色立体材质 ----------------
  function createToon(color, opts) {
    opts = opts || {};
    const base = new THREE.Color(color);
    let shade = opts.shade !== undefined ? new THREE.Color(opts.shade) : base.clone().multiplyScalar(0.28);
    if (opts.shadeHex !== undefined) shade = new THREE.Color(opts.shadeHex);
    const rim = new THREE.Color(opts.rim !== undefined ? opts.rim : 0xcfc9bb);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: base }, uShade: { value: shade }, uRim: { value: rim },
        uLight: { value: new THREE.Vector3(-0.42, 0.82, 0.38).normalize() },
        uRimAmt: { value: opts.rimAmt !== undefined ? opts.rimAmt : 0.35 },
        uFogColor: { value: col(opts.fogColor !== undefined ? opts.fogColor : PAL.paper) },
        uFogNear: { value: opts.fogNear !== undefined ? opts.fogNear : 34 },
        uFogFar: { value: opts.fogFar !== undefined ? opts.fogFar : 100 },
        uFlat: { value: opts.flat ? 1 : 0 },
      },
      vertexShader: `
        varying vec3 vN; varying vec3 vW;
        void main(){
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vW = wp.xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform vec3 uColor,uShade,uRim,uLight,uFogColor;
        uniform float uRimAmt,uFogNear,uFogFar,uFlat;
        varying vec3 vN; varying vec3 vW;
        void main(){
          vec3 N = normalize(vN);
          if(!gl_FrontFacing) N = -N;
          float ndl = dot(N, uLight);
          float band = smoothstep(-0.22, 0.04, ndl)*0.52 + smoothstep(0.34, 0.52, ndl)*0.48;
          vec3 V = normalize(cameraPosition - vW);
          float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.6);
          vec3 c = mix(uShade, uColor, mix(1.0, band, 1.0 - uFlat));
          c = mix(c, uRim, rim * uRimAmt * (1.0 - uFlat*0.6));
          float gr = fract(sin(dot(floor(vW*16.0), vec3(12.9898,78.233,37.719)))*43758.5453);
          c *= 0.94 + 0.11*gr;
          float d = length(cameraPosition - vW);
          float fog = smoothstep(uFogNear, uFogFar, d);
          c = mix(c, uFogColor, fog);
          gl_FragColor = vec4(c, 1.0);
        }`,
      side: opts.side !== undefined ? opts.side : THREE.FrontSide,
    });
    return mat;
  }

  // ---------------- 墨点粒子（Points 池） ----------------
  class Particles {
    constructor(scene, max) {
      this.max = max || 1800; this.n = 0;
      const M = this.max;
      this.pos = new Float32Array(M * 3); this.colA = new Float32Array(M * 3);
      this.sizeA = new Float32Array(M); this.alphaA = new Float32Array(M); this.seedA = new Float32Array(M);
      this.d = new Array(M);
      for (let i = 0; i < M; i++) this.d[i] = {};
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aColor', new THREE.BufferAttribute(this.colA, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aSize', new THREE.BufferAttribute(this.sizeA, 1).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphaA, 1).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aSeed', new THREE.BufferAttribute(this.seedA, 1).setUsage(THREE.DynamicDrawUsage));
      g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: true,
        vertexShader: `
          attribute vec3 aColor; attribute float aSize; attribute float aAlpha; attribute float aSeed;
          varying vec3 vC; varying float vA; varying float vS;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * (460.0 / max(1.0, -mv.z));
            gl_Position = projectionMatrix * mv;
            vC = aColor; vA = aAlpha; vS = aSeed;
          }`,
        fragmentShader: `
          varying vec3 vC; varying float vA; varying float vS;
          void main(){
            vec2 p = gl_PointCoord - 0.5; float r = length(p) * 2.0;
            if(r > 1.0) discard;
            float ang = atan(p.y, p.x);
            float wob = 0.5 + 0.5*sin(ang*3.0 + vS*17.0)*sin(ang*5.0 + vS*9.0 + 1.3);
            float edge = 0.70 + 0.24*wob;
            float a = smoothstep(edge, edge - 0.22, r);
            a *= 0.84 + 0.16*sin(r*15.0 + vS*30.0);
            gl_FragColor = vec4(vC, a * vA);
          }`,
      });
      this.points = new THREE.Points(g, mat);
      this.points.frustumCulled = false; this.points.renderOrder = 5;
      scene.add(this.points); this.geo = g;
    }
    // 单个粒子
    spawn(o) {
      let i = this.n;
      if (i >= this.max) i = Math.floor(Math.random() * this.max); else this.n++;
      const d = this.d[i];
      d.x = o.x; d.y = o.y; d.z = o.z;
      d.vx = o.vx || 0; d.vy = o.vy || 0; d.vz = o.vz || 0;
      d.life = d.maxLife = o.life || 0.6;
      d.s0 = o.size || 0.8; d.s1 = o.sizeEnd !== undefined ? o.sizeEnd : d.s0 * 1.4;
      d.grav = o.gravity !== undefined ? o.gravity : 9;
      d.drag = o.drag !== undefined ? o.drag : 1.5;
      d.a0 = o.alpha !== undefined ? o.alpha : 0.9;
      d.grow = o.grow || 0;
      _c.set(o.color !== undefined ? o.color : PAL.ink);
      this.colA[i * 3] = _c.r; this.colA[i * 3 + 1] = _c.g; this.colA[i * 3 + 2] = _c.b;
      this.seedA[i] = Math.random();
      this.pos[i * 3] = d.x; this.pos[i * 3 + 1] = d.y; this.pos[i * 3 + 2] = d.z;
      this.sizeA[i] = d.s0; this.alphaA[i] = 0;
    }
    // 批量爆发
    burst(o) {
      const n = o.count || 10, sp = o.speed || [2, 6], sz = o.size || [0.5, 1.2], lf = o.life || [0.35, 0.8];
      const ang = o.angle !== undefined ? o.angle : null, cone = o.cone !== undefined ? o.cone : Math.PI * 2;
      for (let k = 0; k < n; k++) {
        const a = ang !== null ? ang + (Math.random() - 0.5) * cone : Math.random() * Math.PI * 2;
        const s = sp[0] + Math.random() * (sp[1] - sp[0]);
        const rad = (o.radius || 0) * Math.sqrt(Math.random());
        const ox = Math.cos(a) * rad, oz = Math.sin(a) * rad;
        const s0 = sz[0] + Math.random() * (sz[1] - sz[0]);
        this.spawn({
          x: (o.x || 0) + ox, y: (o.y !== undefined ? o.y : 1.0) + (Math.random() - 0.5) * (o.ySpread || 0.5), z: (o.z || 0) + oz,
          vx: Math.cos(a) * s + (o.vx || 0), vy: (o.up !== undefined ? o.up : 2.5) * (0.4 + Math.random() * 0.8) + (o.vy || 0), vz: Math.sin(a) * s + (o.vz || 0),
          life: lf[0] + Math.random() * (lf[1] - lf[0]), size: s0,
          sizeEnd: (o.sizeEnd !== undefined ? o.sizeEnd : s0 * (0.7 + Math.random() * 0.9)),
          color: Array.isArray(o.color) ? o.color[Math.floor(Math.random() * o.color.length)] : (o.color !== undefined ? o.color : PAL.ink),
          alpha: o.alpha !== undefined ? o.alpha : 0.92,
          gravity: o.gravity, drag: o.drag,
        });
      }
    }
    update(dt) {
      const M = this.max;
      let n = this.n;
      for (let i = 0; i < n; i++) {
        const d = this.d[i];
        d.life -= dt;
        if (d.life <= 0) {
          n--;
          if (i !== n) {
            this.d[i] = this.d[n]; this.d[n] = d;
            this.pos[i * 3] = this.pos[n * 3]; this.pos[i * 3 + 1] = this.pos[n * 3 + 1]; this.pos[i * 3 + 2] = this.pos[n * 3 + 2];
            this.colA[i * 3] = this.colA[n * 3]; this.colA[i * 3 + 1] = this.colA[n * 3 + 1]; this.colA[i * 3 + 2] = this.colA[n * 3 + 2];
            this.seedA[i] = this.seedA[n]; this.sizeA[i] = this.sizeA[n]; this.alphaA[i] = this.alphaA[n];
          }
          i--; continue;
        }
        const dr = Math.max(0, 1 - d.drag * dt);
        d.vx *= dr; d.vz *= dr; d.vy -= d.grav * dt; d.vy *= Math.max(0, 1 - 0.6 * dt);
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.y < 0.04) { d.y = 0.04; d.vy *= -0.25; d.vx *= 0.55; d.vz *= 0.55; }
        d.s0 += d.grow * dt;
        const k = 1 - d.life / d.maxLife;
        // 出现快、消失慢
        const fadeIn = Math.min(1, k * 10);
        const fadeOut = Math.min(1, (1 - k) * 3.2);
        this.pos[i * 3] = d.x; this.pos[i * 3 + 1] = d.y; this.pos[i * 3 + 2] = d.z;
        this.sizeA[i] = d.s0 + (d.s1 - d.s0) * k;
        this.alphaA[i] = d.a0 * fadeIn * fadeOut;
      }
      this.n = n;
      this.geo.setDrawRange(0, n);
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.aColor.needsUpdate = true;
      this.geo.attributes.aSize.needsUpdate = true;
      this.geo.attributes.aAlpha.needsUpdate = true;
      this.geo.attributes.aSeed.needsUpdate = true;
    }
  }

  // ---------------- 地面墨渍（实例化） ----------------
  class Splats {
    constructor(scene, max) {
      this.max = max || 300; this.cursor = 0;
      const M = this.max;
      this.posA = new Float32Array(M * 2); this.dataA = new Float32Array(M * 4); this.colA = new Float32Array(M * 3);
      this.life = new Float32Array(M); this.maxLife = new Float32Array(M); this.alpha0 = new Float32Array(M); this.baseA = new Float32Array(M * 4); // scale,rot,seed,unused
      const base = new THREE.InstancedBufferGeometry();
      base.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5]), 3));
      base.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
      base.setIndex([0, 2, 1, 0, 3, 2]);
      this.aPos = new THREE.InstancedBufferAttribute(this.posA, 2).setUsage(THREE.DynamicDrawUsage);
      this.aData = new THREE.InstancedBufferAttribute(this.dataA, 4).setUsage(THREE.DynamicDrawUsage);
      this.aCol = new THREE.InstancedBufferAttribute(this.colA, 3).setUsage(THREE.DynamicDrawUsage);
      base.setAttribute('iPos', this.aPos); base.setAttribute('iData', this.aData); base.setAttribute('iCol', this.aCol);
      base.instanceCount = M;
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `
          attribute vec2 iPos; attribute vec4 iData; attribute vec3 iCol;
          varying vec2 vUv; varying float vAlpha; varying float vSeed; varying vec3 vCol;
          void main(){
            vUv = uv; vAlpha = iData.z; vSeed = iData.w; vCol = iCol;
            vec2 p = position.xz * iData.x;
            float c = cos(iData.y), s = sin(iData.y);
            p = vec2(p.x*c - p.y*s, p.x*s + p.y*c);
            vec3 wp = vec3(iPos.x + p.x, 0.03, iPos.y + p.y);
            gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          }`,
        fragmentShader: GLSL_NOISE + `
          varying vec2 vUv; varying float vAlpha; varying float vSeed; varying vec3 vCol;
          void main(){
            if(vAlpha <= 0.001) discard;
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p); float ang = atan(p.y, p.x);
            float s = vSeed * 31.0;
            float lobes = 0.50 + 0.17*sin(ang*3.0 + s) + 0.11*sin(ang*5.0 + s*2.3) + 0.07*sin(ang*9.0 + s*0.7);
            // 飞溅的细长墨点
            float spikes = pow(max(0.0, sin(ang*7.0 + s*1.7)), 6.0) * 0.28;
            float edge = lobes + spikes + (fbm(p*3.5 + s) - 0.5)*0.18;
            float body = smoothstep(edge + 0.045, edge - 0.05, r);
            // 内部干笔留白
            float n = fbm(p*4.0 + s*1.3);
            float dry = smoothstep(0.42, 0.64, n);
            body *= mix(0.72, 1.0, dry);
            // 纸面晕开
            float halo = smoothstep(1.0, 0.45, r) * 0.20;
            float a = max(body * 0.92, halo * smoothstep(0.30, 0.55, fbm(p*2.2 + s))) ;
            // 外围散点
            vec2 g = p * 4.0; vec2 cell = floor(g); vec2 f = fract(g) - 0.5;
            float h = hash21(cell + s);
            float drop = smoothstep(0.16, 0.05, length(f + (vec2(hash21(cell+3.1+s), hash21(cell+7.7+s))-0.5)*0.5)) * step(0.72, h) * step(0.62, r);
            a = max(a, drop * 0.75);
            gl_FragColor = vec4(vCol, clamp(a, 0.0, 1.0) * vAlpha);
          }`,
      });
      this.mesh = new THREE.Mesh(base, mat);
      this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.position.y = 0;
      scene.add(this.mesh);
    }
    add(x, z, scale, color, life) {
      const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
      this.posA[i * 2] = x; this.posA[i * 2 + 1] = z;
      const rot = Math.random() * Math.PI * 2, seed = Math.random();
      this.dataA[i * 4] = scale; this.dataA[i * 4 + 1] = rot; this.dataA[i * 4 + 2] = 0.88; this.dataA[i * 4 + 3] = seed;
      this.baseA[i * 4] = scale; this.baseA[i * 4 + 1] = rot; this.baseA[i * 4 + 2] = seed;
      _c.set(color !== undefined ? color : PAL.ink);
      this.colA[i * 3] = _c.r; this.colA[i * 3 + 1] = _c.g; this.colA[i * 3 + 2] = _c.b;
      this.maxLife[i] = life || (14 + Math.random() * 14); this.life[i] = this.maxLife[i]; this.alpha0[i] = 0.9;
    }
    update(dt) {
      let any = false;
      for (let i = 0; i < this.max; i++) {
        if (this.life[i] > 0) {
          this.life[i] -= dt;
          const k = Math.max(0, this.life[i] / this.maxLife[i]);
          const a = k > 0.65 ? 1 : k / 0.65; // 最后 35% 时间淡出
          this.dataA[i * 4 + 2] = 0.9 * a;
          any = true;
        }
      }
      if (any) { this.aData.needsUpdate = true; }
      this.aPos.needsUpdate = true; this.aCol.needsUpdate = true;
    }
  }

  window.InkFX = { PAL, col, createToon, Particles, Splats, GLSL_NOISE };
})();