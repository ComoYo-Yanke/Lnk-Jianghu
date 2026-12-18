/* 墨江湖 · 水墨神兽：实体水墨龙 / 凤凰 / 奔马 + 笔触墨云（全部程序化生成，无外部资源）
   依赖：InkFX.GLSL_NOISE、InkFX.PAL；在 models.js 之后加载。 */
(function () {
  const PAL = InkFX.PAL, NOISE = InkFX.GLSL_NOISE;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (k) => k * k * (3 - 2 * k);
  const ease = (k) => 1 - Math.pow(1 - k, 3);
  const rand = (a, b) => a + Math.random() * (b - a);
  const C = (h) => new THREE.Color(h);
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _n3 = new THREE.Matrix3();

  // ============ 共享几何模板 ============
  const TG = {
    sph: new THREE.SphereGeometry(1, 10, 7),
    sphHi: new THREE.SphereGeometry(1, 14, 10),
    cone: new THREE.ConeGeometry(1, 1, 8),
    cone5: new THREE.ConeGeometry(1, 1, 5),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
    box: new THREE.BoxGeometry(1, 1, 1),
  };

  // ============ 合并几何（带 aTone 烘焙明暗与可选 aTint） ============
  // parts: [{ g:'sph'|'cone'|'cyl'|..., geo?, p:[x,y,z], s:num|[sx,sy,sz], r:[rx,ry,rz], tone }]
  function mergeParts(parts) {
    let total = 0; const cooked = [];
    for (const part of parts) {
      const src = part.geo || TG[part.g || 'sph'];
      const geo = src.index ? src.toNonIndexed() : src.clone();
      cooked.push({ geo, part }); total += geo.attributes.position.count;
    }
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), tone = new Float32Array(total);
    let o = 0;
    for (const { geo, part } of cooked) {
      const p = part.p || [0, 0, 0], r = part.r || [0, 0, 0];
      const s = typeof part.s === 'number' ? [part.s, part.s, part.s] : (part.s || [1, 1, 1]);
      _e.set(r[0], r[1], r[2]); _q.setFromEuler(_e);
      _m4.compose(_v1.set(p[0], p[1], p[2]), _q, _v2.set(s[0], s[1], s[2]));
      _n3.getNormalMatrix(_m4);
      const pa = geo.attributes.position.array, na = geo.attributes.normal.array, cnt = geo.attributes.position.count;
      const t = part.tone !== undefined ? part.tone : 0;
      for (let i = 0; i < cnt; i++) {
        _v3.fromArray(pa, i * 3).applyMatrix4(_m4); pos[(o + i) * 3] = _v3.x; pos[(o + i) * 3 + 1] = _v3.y; pos[(o + i) * 3 + 2] = _v3.z;
        _v3.fromArray(na, i * 3).applyMatrix3(_n3).normalize(); nor[(o + i) * 3] = _v3.x; nor[(o + i) * 3 + 1] = _v3.y; nor[(o + i) * 3 + 2] = _v3.z;
        tone[o + i] = t;
      }
      o += cnt; geo.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('aTone', new THREE.BufferAttribute(tone, 1));
    out.computeBoundingSphere();
    return out;
  }

  // ============ 水墨晕染材质（实体，不透明；靠噪声 discard 显隐/消散） ============
  function washMat(o) {
    o = o || {};
    const U = {
      uWash: { value: C(o.wash !== undefined ? o.wash : 0x4d4d56) },
      uDeep: { value: C(o.deep !== undefined ? o.deep : 0x0a0a0c) },
      uInk: { value: C(o.ink !== undefined ? o.ink : 0x1c1c22) },
      uPaper: { value: C(PAL.paper) }, uLit: { value: C(o.lit !== undefined ? o.lit : 0xf3ecdb) },
      uGlow: { value: C(o.glow !== undefined ? o.glow : 0xd24a35) },
      uTime: { value: 0 }, uCut: { value: 0.85 }, uRim: { value: o.rimAmt !== undefined ? o.rimAmt : 0.20 },
      uContour: { value: o.contour !== undefined ? o.contour : 0.55 }, uPaperMix: { value: o.paperMix !== undefined ? o.paperMix : 0.38 },
      uDry: { value: o.dry !== undefined ? o.dry : 0.5 }, uToneAmt: { value: o.toneAmt !== undefined ? o.toneAmt : 1 },
      uEmber: { value: o.ember !== undefined ? o.ember : 0.85 }, uGlowAmt: { value: 0 }, uSeed: { value: Math.random() * 10 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: U, transparent: false, depthWrite: true, depthTest: true, side: o.side || THREE.FrontSide,
      vertexShader: `
        attribute float aTone; varying vec3 vObj; varying vec3 vN; varying vec3 vW; varying float vTone;
        void main(){ vObj=position; vTone=aTone; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz;
          vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: NOISE + `
        uniform vec3 uWash,uDeep,uInk,uPaper,uLit,uGlow;
        uniform float uTime,uCut,uRim,uContour,uPaperMix,uDry,uToneAmt,uEmber,uGlowAmt,uSeed;
        varying vec3 vObj; varying vec3 vN; varying vec3 vW; varying float vTone;
        void main(){
          float dw=fbm(vec2(vW.x*0.42+vW.y*0.3+3.1, vW.z*0.42-vW.y*0.18+uSeed*0.37));
          float dv=dw*1.3-0.6;
          if(dv<uCut) discard;
          float burn=1.0-smoothstep(uCut,uCut+0.12,dv);
          vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
          vec3 L=normalize(vec3(-0.42,0.82,0.38)); float ndl=dot(N,L);
          float band=smoothstep(-0.25,0.05,ndl)*0.52+smoothstep(0.35,0.56,ndl)*0.48;
          float under=smoothstep(0.10,-0.7,N.y);
          float n1=vnoise(vObj.xy*1.7+vObj.z*1.3+uSeed*3.0); float n2=vnoise(vObj.xy*5.5+vObj.z*2.1+uSeed*7.0); float n3=fbm(vObj.xy*1.8+vObj.z*0.9+uSeed);
          float d=band+(n1-0.5)*0.34+(n3-0.5)*0.22;
          float tr=clamp(vTone*uToneAmt,0.0,1.2);
          vec3 washC=mix(uWash,uInk,smoothstep(0.30,0.92,tr)*0.88);
          vec3 deepC=mix(uDeep, washC*0.32, 0.22);
          vec3 c=mix(deepC, washC, smoothstep(0.02,0.46,d));
          float lit=smoothstep(0.52,0.95,d);
          c=mix(c, mix(washC,uPaper,uPaperMix*0.85), lit*(1.0-smoothstep(0.0,0.55,tr)*0.75)*0.72);
          c=mix(c, uDeep, under*0.32*(1.0-smoothstep(0.55,1.0,tr)));
          // 湿边积墨：色阶过渡带回拉 + 轻微晕染
          float e0=smoothstep(0.42,0.5,clamp(band*(1.0-band)*1.7,0.0,1.0)+n2*0.14);
          c=mix(c, deepC, e0*0.40*(0.35+0.65*n3));
          vec3 V=normalize(cameraPosition-vW); float ndv=clamp(dot(N,V),0.0,1.0);
          // 飞白：掠射处干笔擦出纸白
          float streak=vnoise(vec2(vObj.y*2.4+vObj.x*1.2+uSeed, vObj.z*10.0+vObj.x*3.0+uSeed*3.0));
          float dryZone=smoothstep(0.52,0.95,1.0-ndv)*smoothstep(0.42,0.72,n3);
          float dry=smoothstep(0.46,0.74, streak*0.6+n2*0.5)*dryZone*uDry;
          c=mix(c, uPaper, dry*0.62);
          // 轮廓聚墨（温和）+ 受光纸边
          float fres=pow(1.0-ndv,3.0);
          c=mix(c, deepC, smoothstep(0.50,0.9,fres+n2*0.2)*uContour*0.42);
          c=mix(c, uPaper, pow(1.0-ndv,2.4)*smoothstep(-0.1,0.45,ndl)*uRim);
          c*=1.0+(n2-0.5)*0.14;
          c=mix(c, uGlow, burn*uEmber);
          c=mix(c, uGlow, pow(1.0-ndv,2.0)*uGlowAmt*smoothstep(-0.1,0.4,ndl));
          float fog=smoothstep(34.0,100.0,length(cameraPosition-vW)); c=mix(c,uPaper,fog);
          gl_FragColor=vec4(clamp(c,0.0,1.0),1.0);
        }`,
    });
    return { mat, U };
  }
  // 把同一套 washMat uniforms 同步到多个材质（头/颌/腿共享显隐、时间、轮廓光）
  function shareU(dst, src, keys) { for (const k of keys) dst[k].value = src[k].value; }

  // ============ 笔触带：世界空间动态条带（须、鬃、尾羽、背鳍、冠羽） ============
  class RibbonBatch {
    constructor(scene, maxStrips, pts, o) {
      o = o || {}; this.max = maxStrips; this.pts = pts; this.n = 0; this.time = 0;
      const V = maxStrips * pts * 2;
      this.pos = new Float32Array(V * 3); this.col = new Float32Array(V * 3); this.tip = new Float32Array(V * 3);
      this.aU = new Float32Array(V); this.aV = new Float32Array(V); this.aSeed = new Float32Array(V); this.aMode = new Float32Array(V); this.aW = new Float32Array(V);
      const idx = [];
      for (let s = 0; s < maxStrips; s++) for (let k = 0; k < pts - 1; k++) { const a = (s * pts + k) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new THREE.BufferGeometry();
      this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
      this.aColA = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
      this.aTipA = new THREE.BufferAttribute(this.tip, 3).setUsage(THREE.DynamicDrawUsage);
      this.aUA = new THREE.BufferAttribute(this.aU, 1).setUsage(THREE.DynamicDrawUsage);
      this.aVA = new THREE.BufferAttribute(this.aV, 1).setUsage(THREE.DynamicDrawUsage);
      this.aSeedA = new THREE.BufferAttribute(this.aSeed, 1).setUsage(THREE.DynamicDrawUsage);
      this.aModeA = new THREE.BufferAttribute(this.aMode, 1).setUsage(THREE.DynamicDrawUsage);
      this.aWA = new THREE.BufferAttribute(this.aW, 1).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', this.aPos); g.setAttribute('aCol', this.aColA); g.setAttribute('aTip', this.aTipA);
      g.setAttribute('aU', this.aUA); g.setAttribute('aV', this.aVA); g.setAttribute('aSeed', this.aSeedA); g.setAttribute('aMode', this.aModeA); g.setAttribute('aW', this.aWA);
      g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); g.setDrawRange(0, 0);
      this.U = {
        uTime: { value: 0 }, uCut: { value: 0.85 }, uAlpha: { value: 1 }, uGlow: { value: C(o.glow !== undefined ? o.glow : 0xd24a35) },
        uGlowAmt: { value: 0 }, uPaper: { value: C(PAL.paper) }, uInk: { value: C(0x0c0c10) }, uEmber: { value: o.ember !== undefined ? o.ember : 0.85 },
      };
      const mat = new THREE.ShaderMaterial({
        uniforms: this.U, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
        vertexShader: `
          attribute vec3 aCol; attribute vec3 aTip; attribute float aU; attribute float aV; attribute float aSeed; attribute float aMode; attribute float aW;
          varying vec3 vCol; varying vec3 vTip; varying float vU; varying float vV; varying float vSeed; varying float vMode; varying float vW; varying vec3 vWPos;
          void main(){ vCol=aCol; vTip=aTip; vU=aU; vV=aV; vSeed=aSeed; vMode=aMode; vW=aW; vec4 wp=modelMatrix*vec4(position,1.0); vWPos=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: NOISE + `
          uniform float uTime,uCut,uAlpha,uGlowAmt,uEmber; uniform vec3 uGlow,uPaper,uInk;
          varying vec3 vCol; varying vec3 vTip; varying float vU; varying float vV; varying float vSeed; varying float vMode; varying float vW; varying vec3 vWPos;
          void main(){
            float dw=fbm(vec2(vWPos.x*0.42+vWPos.y*0.3+3.1, vWPos.z*0.42-vWPos.y*0.18+vSeed*0.37));
            float dv=dw*1.3-0.6; if(dv<uCut) discard;
            float burn=1.0-smoothstep(uCut,uCut+0.12,dv);
            float u=clamp(vU,0.0,1.0), v=clamp(vV,0.0,1.0), seed=vSeed*7.3;
            float n=fbm(vec2(u*5.0+seed, v*2.2+seed*0.7));
            float n2=vnoise(vec2(u*24.0+seed*3.0, v*6.0+u*2.0-uTime*0.9));
            float ac=abs(v*2.0-1.0);
            float edge=1.0-ac;
            // 羽/鬃轮廓：边缘用噪声啃出干笔毛边
            float shape=smoothstep(0.02,0.24,edge*(0.72+0.5*vW*0.35)+(n-0.5)*0.42);
            float dry=smoothstep(0.40,0.72, n2*0.62+n*0.52+(1.0-u)*0.32);
            float tipfade=1.0-smoothstep(0.82,1.0,u+(n-0.5)*0.30);
            float alpha=shape*mix(1.0,dry,smoothstep(0.38,0.95,u)*0.9)*tipfade*uAlpha;
            if(alpha<0.02) discard;
            vec3 c=mix(vCol,vTip,smoothstep(0.15,1.0,u));
            c*=0.82+0.30*n;
            // 羽轴/笔锋中线压深
            float rachis=smoothstep(0.30,0.04,ac*1.0-(1.0-u)*0.0)* (1.0-smoothstep(0.72,0.95,u));
            c=mix(c,uInk,rachis*0.42);
            c=mix(c,uInk,smoothstep(0.62,0.98,ac+(n-0.5)*0.2)*0.35);
            // 飞白高光
            c=mix(c,uPaper,smoothstep(0.58,0.86,n2*0.6+n*0.5)*smoothstep(0.45,0.95,u)*0.52);
            // 翎眼（孔雀/凤尾眼斑）
            if(vMode>0.5){
              vec2 q=vec2((u-0.845)/0.085,(v-0.5)*2.0/0.78); float er=length(q);
              vec3 red=vec3(0.69,0.22,0.16), redB=vec3(0.82,0.29,0.21), och=vec3(0.84,0.63,0.35), pap=vec3(0.96,0.93,0.86), ink=vec3(0.06,0.06,0.08);
              vec3 sp=mix(red,redB,smoothstep(0.9,0.4,er));
              sp=mix(sp,och,smoothstep(0.86,0.76,er)*(1.0-smoothstep(0.68,0.60,er)));
              sp=mix(sp,pap,smoothstep(0.54,0.46,er)*(1.0-smoothstep(0.36,0.30,er)));
              sp=mix(sp,ink,1.0-smoothstep(0.30,0.22,er));
              c=mix(c,sp,smoothstep(1.0,0.82,er)*0.95);
            }
            c=mix(c,uGlow,pow(1.0-abs(v*2.0-1.0),2.0)*uGlowAmt*smoothstep(0.55,0.95,u)*0.8);
            c=mix(c,uGlow,burn*uEmber);
            float fog=smoothstep(34.0,100.0,length(cameraPosition-vWPos)); c=mix(c,uPaper,fog);
            gl_FragColor=vec4(clamp(c,0.0,1.0), clamp(alpha,0.0,1.0));
          }`,
      });
      this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false; scene.add(this.mesh);
      this.geo = g;
    }
    begin(t, cam) { this.n = 0; this.time = t; this._cam = cam || null; this.U.uTime.value = t; this.mesh.visible = true; }
    // root/dir/side: THREE.Vector3；o:{ L,w0,w1,curl:Vector3,waveAmp,waveFreq,waveSpeed,phase,twist,c0:[r,g,b],c1:[r,g,b],mode,seed,glow }
    strip(root, dir, side, o) {
      if (this.n >= this.max) return;
      const s = this.n++, pts = this.pts, t = this.time;
      const L = o.L || 1, w0 = o.w0 !== undefined ? o.w0 : 0.2, w1 = o.w1 !== undefined ? o.w1 : 0.02;
      const waveAmp = o.waveAmp || 0, waveFreq = o.waveFreq || 3, waveSpeed = o.waveSpeed || 5, ph = o.phase || 0, twist = o.twist || 0;
      const curl = o.curl, c0 = o.c0 || [0.1, 0.1, 0.12], c1 = o.c1 || [0.3, 0.3, 0.34], mode = o.mode || 0, seed = o.seed !== undefined ? o.seed : Math.random() * 10;
      // 笔触面尽量朝向镜头（否则细长鬃羽在侧视时只剩一条线）
      let sx = side.x, sy = side.y, sz = side.z;
      if (this._cam) {
        const tx = this._cam.x - root.x, ty = this._cam.y - root.y, tz = this._cam.z - root.z, tl = Math.hypot(tx, ty, tz) || 1;
        const bx = dir.y * (tz / tl) - dir.z * (ty / tl), by = dir.z * (tx / tl) - dir.x * (tz / tl), bz = dir.x * (ty / tl) - dir.y * (tx / tl);
        const bl = Math.hypot(bx, by, bz);
        if (bl > 0.06) { sx = bx / bl; sy = by / bl; sz = bz / bl; }
      }
      // up = dir x side
      let upx = dir.y * sz - dir.z * sy, upy = dir.z * sx - dir.x * sz, upz = dir.x * sy - dir.y * sx;
      const ul = Math.hypot(upx, upy, upz) || 1; upx /= ul; upy /= ul; upz /= ul;
      const base = s * pts * 2;
      for (let k = 0; k < pts; k++) {
        const u = k / (pts - 1);
        const sway = waveAmp * (Math.sin(u * waveFreq * L - t * waveSpeed + ph) + 0.45 * Math.sin(u * waveFreq * 1.9 * L - t * waveSpeed * 1.6 + ph * 2.3)) * Math.pow(u, 1.5);
        const cu = u * u;
        const px = root.x + dir.x * L * u + (curl ? curl.x * cu : 0) + sx * sway, py = root.y + dir.y * L * u + (curl ? curl.y * cu : 0) + sy * sway, pz = root.z + dir.z * L * u + (curl ? curl.z * cu : 0) + sz * sway;
        const hw = 0.5 * lerp(w0, w1, Math.pow(u, 0.72));
        const tw = twist * u, ct = Math.cos(tw), stw = Math.sin(tw);
        const ax = sx * ct + upx * stw, ay = sy * ct + upy * stw, az = sz * ct + upz * stw;
        const i0 = (base + k * 2), i1 = i0 + 1;
        this.pos[i0 * 3] = px - ax * hw; this.pos[i0 * 3 + 1] = py - ay * hw; this.pos[i0 * 3 + 2] = pz - az * hw;
        this.pos[i1 * 3] = px + ax * hw; this.pos[i1 * 3 + 1] = py + ay * hw; this.pos[i1 * 3 + 2] = pz + az * hw;
        for (const ii of [i0, i1]) {
          this.col[ii * 3] = c0[0]; this.col[ii * 3 + 1] = c0[1]; this.col[ii * 3 + 2] = c0[2];
          this.tip[ii * 3] = c1[0]; this.tip[ii * 3 + 1] = c1[1]; this.tip[ii * 3 + 2] = c1[2];
          this.aU[ii] = u; this.aV[ii] = ii === i0 ? 0 : 1; this.aSeed[ii] = seed; this.aMode[ii] = mode; this.aW[ii] = o.wob !== undefined ? o.wob : 1;
        }
      }
    }
    end() {
      const n = this.n; if (n <= 0) { this.mesh.visible = false; return; }
      this.geo.setDrawRange(0, n * (this.pts - 1) * 6);
      this.aPos.needsUpdate = true; this.aColA.needsUpdate = true; this.aTipA.needsUpdate = true; this.aUA.needsUpdate = true; this.aVA.needsUpdate = true; this.aSeedA.needsUpdate = true; this.aModeA.needsUpdate = true; this.aWA.needsUpdate = true;
    }
    clear() { this.n = 0; this.mesh.visible = false; this.geo.setDrawRange(0, 0); }
    set visible(v) { this.mesh.visible = v; }
    get visible() { return this.mesh.visible; }
  }

  // ============ 墨云池（实例化 billboard，程序化墨云；一次绘制） ============
  class MistPool {
    constructor(scene, max) {
      this.max = max || 56; this.cur = 0;
      this.pos = new Float32Array(this.max * 3); this.size = new Float32Array(this.max * 2);
      this.data = new Float32Array(this.max * 4); // rot, seed, alpha, erode
      this.col = new Float32Array(this.max * 3);
      this.life = new Float32Array(this.max); this.maxLife = new Float32Array(this.max);
      this.vel = new Float32Array(this.max * 3); this.alpha0 = new Float32Array(this.max); this.size0 = new Float32Array(this.max); this.grow = new Float32Array(this.max); this.drag = new Float32Array(this.max); this.buoy = new Float32Array(this.max);
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      this.aPos = new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
      this.aSize = new THREE.InstancedBufferAttribute(this.size, 2).setUsage(THREE.DynamicDrawUsage);
      this.aData = new THREE.InstancedBufferAttribute(this.data, 4).setUsage(THREE.DynamicDrawUsage);
      this.aCol = new THREE.InstancedBufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('iPos', this.aPos); g.setAttribute('iSize', this.aSize); g.setAttribute('iData', this.aData); g.setAttribute('iCol', this.aCol);
      g.instanceCount = this.max;
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uPaper: { value: C(PAL.paper) } },
        vertexShader: `
          attribute vec3 iPos; attribute vec2 iSize; attribute vec4 iData; attribute vec3 iCol;
          varying vec2 vUv; varying float vA; varying float vSeed; varying vec3 vCol; varying vec3 vWPos; varying float vEr;
          void main(){
            vUv=uv; vA=iData.z; vSeed=iData.y; vEr=iData.w; vCol=iCol;
            vec3 toCam=cameraPosition-iPos; toCam.y*=0.35; toCam=normalize(toCam+vec3(0.0001));
            vec3 right=normalize(cross(vec3(0.0,1.0,0.0),toCam)); vec3 up=cross(toCam,right);
            float c=cos(iData.x), s=sin(iData.x);
            vec2 q=vec2(position.x*c-position.y*s, position.x*s+position.y*c);
            vec3 wp=iPos + right*q.x*iSize.x + up*q.y*iSize.y;
            vWPos=wp; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.0);
          }`,
        fragmentShader: NOISE + `
          uniform float uTime; uniform vec3 uPaper; varying vec2 vUv; varying float vA; varying float vSeed; varying vec3 vCol; varying vec3 vWPos; varying float vEr;
          void main(){
            if(vA<=0.005) discard;
            vec2 p=vUv*2.0-1.0; float r=length(p); float ang=atan(p.y,p.x);
            float s=vSeed*31.0;
            float n=fbm(vec2(p.x*2.2+p.y*0.9+s+uTime*0.05, p.y*2.4-p.x*0.7-s*0.3));
            float lobes=0.62+0.16*sin(ang*3.0+s)+0.10*sin(ang*5.0+s*2.3)+0.07*sin(ang*8.0+s*0.7);
            float edge=lobes+(n-0.5)*0.55;
            float body=smoothstep(edge+0.10, edge-0.16, r);
            // 枯散/纸洞
            float hole=smoothstep(0.56,0.78, fbm(p*2.6+s*1.7)-vEr*0.25);
            float a=body*(1.0-hole*0.72*vEr);
            float wet=smoothstep(edge+0.02, edge-0.14, r)*body;
            vec3 c=mix(vCol*0.55, vCol, body);
            c=mix(c, vCol*0.45, wet*0.55);
            c=mix(c, uPaper, hole*0.45*vEr);
            a*=vA*smoothstep(0.0,1.0,vWPos.y*0.9);
            if(a<0.012) discard;
            float fog=smoothstep(34.0,100.0,length(cameraPosition-vWPos)); c=mix(c,uPaper,fog);
            gl_FragColor=vec4(c, clamp(a,0.0,1.0));
          }`,
      });
      this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; scene.add(this.mesh);
    }
    spawn(o) {
      const i = this.cur; this.cur = (this.cur + 1) % this.max;
      this.pos[i * 3] = o.x; this.pos[i * 3 + 1] = o.y; this.pos[i * 3 + 2] = o.z;
      this.vel[i * 3] = o.vx || 0; this.vel[i * 3 + 1] = o.vy !== undefined ? o.vy : 0.35; this.vel[i * 3 + 2] = o.vz || 0;
      const s0 = o.size || 1.4; this.size0[i] = s0; this.grow[i] = o.grow !== undefined ? o.grow : 0.55;
      this.size[i * 2] = s0; this.size[i * 2 + 1] = s0 * (o.aspect || 0.85);
      this.maxLife[i] = this.life[i] = o.life || 1.1; this.alpha0[i] = o.alpha !== undefined ? o.alpha : 0.5;
      this.drag[i] = o.drag !== undefined ? o.drag : 1.4; this.buoy[i] = o.buoy !== undefined ? o.buoy : 0.25;
      this.data[i * 4] = Math.random() * TAU; this.data[i * 4 + 1] = Math.random(); this.data[i * 4 + 2] = 0; this.data[i * 4 + 3] = o.erode !== undefined ? o.erode : 0.6;
      _v1.set(o.color !== undefined ? o.color : PAL.inkMid); // Color to linear-ish raw rgb
      const col = new THREE.Color(o.color !== undefined ? o.color : PAL.inkMid);
      this.col[i * 3] = col.r; this.col[i * 3 + 1] = col.g; this.col[i * 3 + 2] = col.b;
    }
    update(dt, time) {
      this.mesh.material.uniforms.uTime.value = time;
      let any = false;
      for (let i = 0; i < this.max; i++) {
        if (this.life[i] <= 0) { continue; }
        any = true;
        this.life[i] -= dt;
        if (this.life[i] <= 0) { this.data[i * 4 + 2] = 0; continue; }
        const k = 1 - this.life[i] / this.maxLife[i];
        const dr = Math.exp(-this.drag[i] * dt);
        this.vel[i * 3] *= dr; this.vel[i * 3 + 2] *= dr; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr + this.buoy[i] * dt;
        this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
        if (this.pos[i * 3 + 1] < 0.15) this.pos[i * 3 + 1] = 0.15;
        const sc = this.size0[i] * (1 + this.grow[i] * k); this.size[i * 2] = sc; this.size[i * 2 + 1] = sc * 0.85;
        this.data[i * 4] += dt * 0.25;
        this.data[i * 4 + 2] = this.alpha0[i] * Math.min(1, k * 8) * (1 - k) * (1 - k * 0.4);
      }
      this.aPos.needsUpdate = true; this.aSize.needsUpdate = true; this.aData.needsUpdate = true; this.aCol.needsUpdate = true;
      if (!any) { /* still upload zeros once */ }
    }
    clear() { for (let i = 0; i < this.max; i++) { this.life[i] = 0; this.data[i * 4 + 2] = 0; } this.aData.needsUpdate = true; }
  }

  // 地面墨影（椭圆软影）
  function makeGroundShadow(scene, sx, sz, opacity) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uAlpha: { value: opacity !== undefined ? opacity : 0.26 }, uColor: { value: C(PAL.ink) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uAlpha; uniform vec3 uColor; varying vec2 vUv; void main(){ vec2 p=(vUv-0.5)*2.0; float r=length(p*vec2(1.0,0.85)); float a=smoothstep(1.0,0.35,r)*uAlpha; if(a<0.01) discard; gl_FragColor=vec4(uColor,a); }`,
    });
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mat); m.scale.set(sx, 1, sz); m.position.y = 0.032; m.renderOrder = 2; m.visible = false; scene.add(m);
    return m;
  }
// ============ 水墨墨龙（陈容《九龙图》泼墨 + 兼工带写） ============
  function segPart(a, b, r0, r1, seg) {
    const A = new THREE.Vector3().fromArray(a), B = new THREE.Vector3().fromArray(b);
    const d = new THREE.Vector3().subVectors(B, A), len = d.length(); d.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    const e = new THREE.Euler().setFromQuaternion(q);
    const mid = new THREE.Vector3().addVectors(A, B).multiplyScalar(0.5);
    return { g: 'cyl', p: [mid.x, mid.y, mid.z], r: [e.x, e.y, e.z], s: [(r0 + r1) * 0.5, len, (r0 + r1) * 0.5], geo: new THREE.CylinderGeometry(r1, r0, 1, seg || 6) };
  }
  function buildDragonGeos() {
    const ink = [
      // 颅骨、额、颊、吻、鼻
      { p: [0, 0.16, -0.34], s: [0.43, 0.38, 0.42] }, { p: [0, 0.04, -0.08], s: [0.50, 0.46, 0.56] }, { p: [0, 0.34, 0.20], s: [0.40, 0.24, 0.36] },
      { p: [0.33, -0.05, 0.08], s: [0.22, 0.30, 0.38], r: [0, 0.22, 0] }, { p: [-0.33, -0.05, 0.08], s: [0.22, 0.30, 0.38], r: [0, -0.22, 0] },
      { p: [0, 0.10, 0.54], s: [0.33, 0.25, 0.50] }, { p: [0, 0.06, 0.88], s: [0.29, 0.19, 0.30], r: [-0.10, 0, 0] }, { p: [0, 0.25, 1.02], s: [0.25, 0.20, 0.22] },
      { p: [0.13, 0.27, 1.09], s: [0.115, 0.10, 0.10] }, { p: [-0.13, 0.27, 1.09], s: [0.115, 0.10, 0.10] },
      { p: [0.125, 0.27, 1.17], s: [0.05, 0.042, 0.04], tone: 1.1 }, { p: [-0.125, 0.27, 1.17], s: [0.05, 0.042, 0.04], tone: 1.1 },
      // 眉骨、眉结、眼窝、眼睑
      { p: [0.26, 0.40, 0.36], s: [0.24, 0.11, 0.36], r: [0, -0.20, 0.28] }, { p: [-0.26, 0.40, 0.36], s: [0.24, 0.11, 0.36], r: [0, 0.20, -0.28] },
      { p: [0.16, 0.46, 0.42], s: [0.105, 0.10, 0.12] }, { p: [-0.16, 0.46, 0.42], s: [0.105, 0.10, 0.12] },
      { p: [0.36, 0.25, 0.38], s: [0.19, 0.17, 0.15], tone: 0.6 }, { p: [-0.36, 0.25, 0.38], s: [0.19, 0.17, 0.15], tone: 0.6 },
      { p: [0.40, 0.34, 0.42], s: [0.16, 0.085, 0.15], r: [0, 0, 0.25] }, { p: [-0.40, 0.34, 0.42], s: [0.16, 0.085, 0.15], r: [0, 0, -0.25] },
      // 耳鳍、口角、口腔、角环
      { p: [0.48, 0.20, -0.18], s: [0.11, 0.46, 0.24], r: [-0.5, 0, 0.95] }, { p: [-0.48, 0.20, -0.18], s: [0.11, 0.46, 0.24], r: [-0.5, 0, -0.95] },
      { p: [0.31, -0.06, 0.32], s: [0.14, 0.16, 0.20] }, { p: [-0.31, -0.06, 0.32], s: [0.14, 0.16, 0.20] },
      { p: [0, -0.02, 0.58], s: [0.23, 0.16, 0.40], tone: 1.0 },
      { p: [0.26, 0.44, -0.10], s: [0.13, 0.11, 0.14] }, { p: [-0.26, 0.44, -0.10], s: [0.13, 0.11, 0.14] },
    ];
    const horn = [];
    for (const sd of [-1, 1]) {
      // 鹿角：主干三段 + 两叉
      horn.push(segPart([sd * 0.26, 0.44, -0.10], [sd * 0.39, 0.80, -0.34], 0.085, 0.068));
      horn.push(segPart([sd * 0.39, 0.80, -0.34], [sd * 0.50, 1.08, -0.62], 0.068, 0.050));
      horn.push(segPart([sd * 0.50, 1.08, -0.62], [sd * 0.57, 1.34, -0.96], 0.050, 0.014));
      horn.push(segPart([sd * 0.42, 0.86, -0.40], [sd * 0.47, 1.16, -0.26], 0.048, 0.014));
      horn.push(segPart([sd * 0.44, 0.92, -0.44], [sd * 0.72, 1.04, -0.62], 0.045, 0.012));
      // 上獠牙
      horn.push({ g: 'cone', p: [sd * 0.205, -0.16, 0.94], s: [0.055, 0.30, 0.05], r: [Math.PI - 0.12, 0, sd * 0.06] });
      horn.push({ g: 'cone', p: [sd * 0.255, -0.14, 0.72], s: [0.045, 0.20, 0.042], r: [Math.PI - 0.08, 0, sd * 0.10] });
      horn.push({ g: 'cone', p: [sd * 0.265, -0.13, 0.58], s: [0.032, 0.11, 0.03], r: [Math.PI, 0, sd * 0.08] });
      horn.push({ g: 'cone', p: [sd * 0.268, -0.13, 0.48], s: [0.03, 0.10, 0.028], r: [Math.PI, 0, sd * 0.08] });
      horn.push({ g: 'cone', p: [sd * 0.268, -0.13, 0.40], s: [0.028, 0.09, 0.026], r: [Math.PI, 0, sd * 0.08] });
    }
    horn.push({ g: 'cone', p: [0.06, -0.05, 1.05], s: [0.032, 0.12, 0.03], r: [Math.PI - 0.2, 0, 0] });
    horn.push({ g: 'cone', p: [-0.06, -0.05, 1.05], s: [0.032, 0.12, 0.03], r: [Math.PI - 0.2, 0, 0] });
    // 下颌（相对颌枢轴 0,-0.17,0.28）
    const jawInk = [
      { p: [0, -0.07, 0.34], s: [0.31, 0.135, 0.52] }, { p: [0, -0.085, 0.80], s: [0.23, 0.12, 0.24] },
      { p: [0.255, -0.005, 0.40], s: [0.095, 0.11, 0.44] }, { p: [-0.255, -0.005, 0.40], s: [0.095, 0.11, 0.44] },
      { p: [0.30, 0.0, 0.04], s: [0.12, 0.12, 0.14] }, { p: [-0.30, 0.0, 0.04], s: [0.12, 0.12, 0.14] },
    ];
    const jawHorn = [
      { g: 'cone', p: [0.185, 0.075, 0.64], s: [0.05, 0.25, 0.045], r: [0.08, 0, 0] }, { g: 'cone', p: [-0.185, 0.075, 0.64], s: [0.05, 0.25, 0.045], r: [0.08, 0, 0] },
      { g: 'cone', p: [0.245, 0.06, 0.42], s: [0.04, 0.16, 0.036], r: [0.06, 0, 0] }, { g: 'cone', p: [-0.245, 0.06, 0.42], s: [0.04, 0.16, 0.036], r: [0.06, 0, 0] },
      { g: 'cone', p: [0.25, 0.05, 0.28], s: [0.032, 0.11, 0.03], r: [0.04, 0, 0] }, { g: 'cone', p: [-0.25, 0.05, 0.28], s: [0.032, 0.11, 0.03], r: [0.04, 0, 0] },
      { g: 'cone', p: [0.06, 0.07, 0.94], s: [0.032, 0.11, 0.028] }, { g: 'cone', p: [-0.06, 0.07, 0.94], s: [0.032, 0.11, 0.028] },
    ];
    // 四肢（局部：-Y 向下，+Z 向前）
    const legInk = [
      { p: [0, -0.35, 0.02], s: [0.27, 0.46, 0.30], tone: 0.25 }, { p: [0.02, -0.84, 0.15], s: [0.19, 0.42, 0.22], tone: 0.4 },
      { p: [0.03, -1.20, 0.34], s: [0.22, 0.17, 0.30], tone: 0.55 },
    ];
    const legClaw = [];
    for (let k = 0; k < 3; k++) legClaw.push({ g: 'cone', p: [0.03 + (k - 1) * 0.12, -1.24, 0.56], s: [0.06, 0.36, 0.06], r: [1.86, (k - 1) * 0.25, 0] });
    legClaw.push({ g: 'cone', p: [0.03, -1.10, 0.30], s: [0.05, 0.22, 0.05], r: [2.5, 0, 0] });
    // 眼环（红）：环面几何朝向法线
    const ringGeos = [];
    for (const sd of [-1, 1]) {
      const n = new THREE.Vector3(sd * 0.70, 0.18, 0.69).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      const e = new THREE.Euler().setFromQuaternion(q);
      ringGeos.push({ p: [sd * 0.42, 0.25, 0.44], r: [e.x, e.y, e.z], s: 1.0, geo: new THREE.TorusGeometry(0.13, 0.026, 5, 14) });
    }
    return {
      headInk: mergeParts(ink), headHorn: mergeParts(horn), ringGeo: mergeParts(ringGeos),
      jawInk: mergeParts(jawInk), jawHorn: mergeParts(jawHorn), tongue: mergeParts([{ p: [0, 0.03, 0.46], s: [0.15, 0.045, 0.42] }]),
      legInk: mergeParts(legInk), legClaw: mergeParts(legClaw),
    };
  }

  class InkDragonBeast {
    constructor(scene) {
      this.scene = scene; this.active = false; this.time = 0; this.modeT = 0; this.mode = 'coil';
      this.N = 44; this.RAD = 8; this.S = []; this.T = []; this.U = []; this.Rr = [];
      for (let i = 0; i < this.N; i++) { this.S.push(new THREE.Vector3()); this.T.push(new THREE.Vector3()); this.U.push(new THREE.Vector3()); this.Rr.push(new THREE.Vector3()); }
      this.arcV = new Float32Array(this.N);
      this.rProfile = [[0, 0.60], [0.06, 0.72], [0.16, 0.80], [0.30, 0.76], [0.44, 0.68], [0.58, 0.58], [0.72, 0.44], [0.84, 0.28], [0.93, 0.14], [1, 0.02]];
      this.cut = 0.85; this.revealT = 0; this.revealDur = 0.4; this.revealing = false; this.dissolving = false;
      this.glowAmt = 0; this.roarT = -1; this.breath = 0; this.mistT = 0; this.mistT2 = 0;
      this.anchor = { x: 0, z: 0, f0x: 0, f0z: 1, r0x: -1, r0z: 0 }; this.target = { x: 0, z: 0 }; this.lookW = 0.25; this.jawBase = 0.1;
      this.wp = null; this.pathYaw = Math.PI; this._pv = new THREE.Vector3();
      this.f = new THREE.Vector3(0, 0, 1); this.r = new THREE.Vector3(-1, 0, 0); this.up = new THREE.Vector3(0, 1, 0);
      this._q = new THREE.Quaternion(); this._m = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3(); this._v3 = new THREE.Vector3();
      this._hv = { p: new THREE.Vector3(), f: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3(), q: new THREE.Quaternion(), mouth: new THREE.Vector3() };
      this._buildTube(); this._buildHead(); this._buildLegs();
      this.ribbons = new RibbonBatch(scene, 64, 6, { ember: 0.85 });
      this.shadow = makeGroundShadow(scene, 7.4, 2.6, 0.15);
      this._groups = [this.tubeMesh, this.headRoot, this.jawRoot, this.legs[0].g, this.legs[1].g, this.legs[2].g, this.legs[3].g];
      this._hideAll();
    }
    _profile(s) {
      const P = this.rProfile; if (s <= 0) return P[0][1];
      for (let i = 1; i < P.length; i++) if (s <= P[i][0]) { const k = smooth((s - P[i - 1][0]) / (P[i][0] - P[i - 1][0])); return lerp(P[i - 1][1], P[i][1], k) * 1.12; }
      return P[P.length - 1][1] * 1.12;
    }
    _buildTube() {
      const N = this.N, RAD = this.RAD, V = N * (RAD + 1);
      this.tPos = new Float32Array(V * 3); this.tNor = new Float32Array(V * 3); this.tUv = new Float32Array(V * 2);
      const idx = [];
      for (let i = 0; i < N - 1; i++) for (let j = 0; j < RAD; j++) { const a = i * (RAD + 1) + j, b = (i + 1) * (RAD + 1) + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      this.tubeGeo = new THREE.BufferGeometry();
      this.tPosA = new THREE.BufferAttribute(this.tPos, 3).setUsage(THREE.DynamicDrawUsage);
      this.tNorA = new THREE.BufferAttribute(this.tNor, 3).setUsage(THREE.DynamicDrawUsage);
      this.tubeGeo.setAttribute('position', this.tPosA); this.tubeGeo.setAttribute('normal', this.tNorA);
      this.tubeGeo.setAttribute('aUv', new THREE.BufferAttribute(this.tUv, 2));
      this.tubeGeo.setIndex(idx); this.tubeGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
      for (let i = 0; i < N; i++) for (let j = 0; j <= RAD; j++) { const o = (i * (RAD + 1) + j) * 2; this.tUv[o] = j / RAD; this.tUv[o + 1] = i / (N - 1); }
      this.tubeU = {
        uTime: { value: 0 }, uCut: { value: 0.85 }, uInk: { value: C(0x1c1c22) }, uInkDeep: { value: C(0x070709) }, uInkMid: { value: C(0x44444e) },
        uPaper: { value: C(PAL.paper) }, uBelly: { value: C(0xa99e88) }, uBellyHi: { value: C(0xd9cfb9) }, uRim: { value: C(0xcfc9bb) },
        uGlow: { value: C(0xd24a35) }, uGlowAmt: { value: 0 }, uSeed: { value: 3.7 }, uEmber: { value: 0.85 },
      };
      const mat = new THREE.ShaderMaterial({
        uniforms: this.tubeU, transparent: false, depthWrite: true, side: THREE.DoubleSide,
        vertexShader: `attribute vec2 aUv; varying vec3 vW; varying vec3 vN; varying vec2 vUv;
          void main(){ vUv=aUv; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: NOISE + `
          uniform float uTime,uCut,uGlowAmt,uSeed,uEmber; uniform vec3 uInk,uInkDeep,uInkMid,uPaper,uBelly,uBellyHi,uRim,uGlow;
          varying vec3 vW; varying vec3 vN; varying vec2 vUv;
          void main(){
            float dw=fbm(vec2(vW.x*0.42+vW.y*0.3+3.1, vW.z*0.42-vW.y*0.18+uSeed*0.37)); float dv=dw*1.3-0.6;
            if(dv<uCut) discard; float burn=1.0-smoothstep(uCut,uCut+0.12,dv);
            vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
            vec3 V=normalize(cameraPosition-vW); float ndv=clamp(dot(N,V),0.0,1.0);
            vec3 L=normalize(vec3(-0.42,0.82,0.38)); float ndl=dot(N,L);
            float band=smoothstep(-0.24,0.04,ndl)*0.52+smoothstep(0.34,0.54,ndl)*0.48;
            float back=gl_FrontFacing?0.0:1.0;
            float u=vUv.x, v=vUv.y; float top=cos(u*6.28318);
            float wash=fbm(vec2(v*5.5+uSeed, u*2.2+uSeed*1.7)); float wash2=vnoise(vec2(v*19.0-uTime*0.6, u*5.0+uSeed));
            // 分节浓淡：每一盘圈明度略异
            float rowTone=(vnoise(vec2(floor(v*13.0), uSeed*3.0))-0.5)*0.5;
            vec3 col=mix(uInkDeep,uInk,band); col=mix(col,uInkMid,clamp((wash-0.5)*0.75+0.12+rowTone*0.25,0.0,0.62));
            col=mix(col,uInkDeep,smoothstep(0.72,1.0,top)*0.5);
            // 鳞片：半圆叠瓦（环向 12 列 × 沿身 42 排）
            float row=v*42.0; float rw=floor(row); float fr=fract(row);
            float cu=fract(u*12.0+0.5*mod(rw,2.0)); float sx=cu-0.5; float arc=0.86-3.6*sx*sx;
            float rim=smoothstep(0.12,0.01,abs(fr-arc)); float shade=smoothstep(0.0,0.2,arc-fr);
            float scaleAmt=smoothstep(-0.35,0.05,top)*mix(1.0,0.55,smoothstep(0.5,1.0,v))*(0.65+0.35*wash2);
            col=mix(col,uInkMid,0.5*rim*scaleAmt); col*=1.0-0.34*shade*scaleAmt;
            // 腹带：纸白腹鳞
            float belly=smoothstep(-0.20,-0.55,top+(wash-0.5)*0.2);
            float plate=smoothstep(0.34,0.48,abs(fract(v*30.0)-0.5));
            vec3 bcol=mix(uBelly,uBellyHi,0.30+0.40*wash2); bcol=mix(bcol,uInkMid,0.55*plate); bcol*=0.90+0.20*wash;
            col=mix(col,bcol,belly*0.92);
            // 飞白：轮廓处干笔擦白 + 破边
            float streak=vnoise(vec2(v*34.0+uSeed*3.0, u*9.0+uTime*0.35)); float streak2=vnoise(vec2(v*82.0, u*17.0+uSeed));
            float dryZone=smoothstep(0.50,0.72,fbm(vec2(v*6.0+2.3,uSeed*2.1)));
            float dryAmt=smoothstep(0.55,0.92,1.0-ndv)*dryZone*smoothstep(0.50,0.74,streak*0.65+streak2*0.45);
            col=mix(col,uPaper,dryAmt*0.55);
            float tear=smoothstep(0.60,0.72,streak*0.6+streak2*0.5);
            float holeA=mix(0.0,step(0.42,tear),dryZone*smoothstep(0.76,0.96,1.0-ndv)*0.85);
            col*=mix(1.0,0.42,back);
            float fres=pow(1.0-ndv,2.6); col=mix(col,uRim,fres*0.22*(1.0-0.6*belly));
            col=mix(col,uInkDeep,smoothstep(0.5,0.9,fres)*0.3);
            col=mix(col,uGlow,(-pow(1.0-ndv,2.0))*0.0+pow(1.0-ndv,2.0)*uGlowAmt*smoothstep(-0.1,0.4,ndl));
            col=mix(col,uGlow,burn*uEmber);
            float fog=smoothstep(34.0,100.0,length(cameraPosition-vW)); col=mix(col,uPaper,fog);
            float a=1.0-holeA; if(a<0.5) discard;
            gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
          }`,
      });
      this.tubeMesh = new THREE.Mesh(this.tubeGeo, mat); this.tubeMesh.frustumCulled = false; this.tubeMesh.matrixAutoUpdate = false; this.tubeMesh.renderOrder = 4; this.scene.add(this.tubeMesh);
    }
    _buildHead() {
      if (!InkDragonBeast._geo) InkDragonBeast._geo = buildDragonGeos();
      const G = InkDragonBeast._geo, mats = this._mats = {};
      mats.ink = washMat({ wash: 0x2a2a32, deep: 0x050507, ink: 0x18181e, paperMix: 0.30, contour: 0.6, dry: 0.45, rimAmt: 0.16 });
      mats.horn = washMat({ wash: 0x969084, deep: 0x2c2a27, ink: 0x4a463f, paperMix: 0.6, contour: 0.35, dry: 0.25, rimAmt: 0.3, toneAmt: 0.4 });
      mats.red = washMat({ wash: 0xb0392a, deep: 0x4a120c, ink: 0x7e2419, paperMix: 0.16, contour: 0.4, dry: 0.2, rimAmt: 0.18 });
      this.headRoot = new THREE.Group();
      const mk = (geo, m) => { const mesh = new THREE.Mesh(geo, m.mat); mesh.frustumCulled = false; mesh.renderOrder = 4; return mesh; };
      this.headRoot.add(mk(G.headInk, mats.ink)); this.headRoot.add(mk(G.headHorn, mats.horn)); this.headRoot.add(mk(G.ringGeo, mats.red));
      // 点睛：金目 + 竖瞳
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffb648 });
      for (const sd of [-1, 1]) {
        const e = new THREE.Mesh(TG.sph, eyeMat); e.position.set(sd * 0.42, 0.25, 0.44); e.scale.set(0.145, 0.14, 0.135); this.headRoot.add(e);
        const n = new THREE.Vector3(sd * 0.70, 0.18, 0.69).normalize();
        const p = new THREE.Mesh(TG.sph, new THREE.MeshBasicMaterial({ color: 0x140b08 }));
        p.position.set(sd * 0.42 + n.x * 0.115, 0.25 + n.y * 0.115, 0.44 + n.z * 0.115); p.scale.set(0.045, 0.085, 0.05); this.headRoot.add(p);
      }
      this.headRoot.visible = false; this.scene.add(this.headRoot);
      // 下颌
      this.jawRoot = new THREE.Group(); this.jawRoot.position.set(0, -0.17, 0.28);
      this.jawRoot.add(mk(G.jawInk, mats.ink)); this.jawRoot.add(mk(G.jawHorn, mats.horn)); this.jawRoot.add(mk(G.tongue, mats.red));
      this.headRoot.add(this.jawRoot);
      this.eyeMat = eyeMat;
    }
    _buildLegs() {
      const G = InkDragonBeast._geo, mats = this._mats; this.legs = [];
      for (let i = 0; i < 4; i++) {
        const g = new THREE.Group(); g.matrixAutoUpdate = false; g.visible = false; this.scene.add(g);
        const piv = new THREE.Group();
        const m1 = new THREE.Mesh(G.legInk, mats.ink.mat); m1.frustumCulled = false; m1.renderOrder = 4;
        const m2 = new THREE.Mesh(G.legClaw, mats.horn.mat); m2.frustumCulled = false; m2.renderOrder = 4;
        piv.add(m1); piv.add(m2); g.add(piv);
        this.legs.push({ g, piv, side: i % 2 ? 1 : -1, front: i < 2, phase: i * 1.7, strikeT: -1, swing: 0, splay: 0.32, tone: 1 });
      }
    }
    _hideAll() {
      this.tubeMesh.visible = false; this.headRoot.visible = false; this.ribbons.clear(); this.shadow.visible = false;
      for (const L of this.legs) { L.g.visible = false; L.piv.rotation.set(0, 0, 0); }
    }
    start(o) {
      o = o || {}; this.active = true; this.time = 0; this.modeT = 0; this.cut = 0.85; this.revealT = 0; this.revealing = true; this.dissolving = false;
      this.glowAmt = 0; this.roarT = -1; this.breath = 0; this.mistT = 0;
      this.wp = null; this.pathYaw = o.yaw !== undefined ? o.yaw : Math.PI;
      this.anchor.x = o.x !== undefined ? o.x : 0; this.anchor.z = o.z !== undefined ? o.z : 0;
      this.anchor.f0x = Math.sin(o.yaw !== undefined ? o.yaw : Math.PI); this.anchor.f0z = Math.cos(o.yaw !== undefined ? o.yaw : Math.PI);
      this.target.x = o.aimX !== undefined ? o.aimX : this.anchor.x; this.target.z = o.aimZ !== undefined ? o.aimZ : this.anchor.z;
      this.setMode(o.mode || 'coil');
      this.tubeMesh.visible = true; this.headRoot.visible = true; this.shadow.visible = true;
      for (const L of this.legs) L.g.visible = true;
      this.headRoot.scale.setScalar(0.01);
    }
    setMode(name) {
      const presets = {
        coil: { lookW: 0.25, jawBase: 0.10, glow: 0.0 }, ready: { lookW: 0.9, jawBase: 0.30, glow: 0.45 },
        rise: { lookW: 0.1, jawBase: 0.25, glow: 0.2 }, swoop: { lookW: 0.15, jawBase: 0.35, glow: 0.25 },
        dive: { lookW: 0.75, jawBase: 0.55, glow: 0.65 },
        streak: { lookW: 0.5, jawBase: 0.35, glow: 0.5 }, breath: { lookW: 0.95, jawBase: 0.8, glow: 0.65 }, plunge: { lookW: 0.8, jawBase: 0.65, glow: 0.7 },
      };
      const pr = presets[name] || presets.coil; this.mode = name; this.modeT = 0; this.lookW = pr.lookW; this.jawBase = pr.jawBase; this._glowTarget = pr.glow;
    }
    setDissolve(k) { this.revealing = false; this.dissolving = true; this.cut = lerp(-0.6, 0.85, clamp(k, 0, 1)); }
    trigger(ev) { if (ev === 'roar') this.roarT = 0; else if (ev === 'breath') this.breath = 1; else if (ev === 'clawL') this.legs[0].strikeT = 0; else if (ev === 'clawR') this.legs[1].strikeT = 0; }
    stop() { this.active = false; this._hideAll(); }
    // 大招专用世界坐标路径：墨池 A0 → 高空 K1 → 中场 M → 右侧 K2 → 穹顶 C（S 形横贯，不再绕人盘旋）
    setUltPath(o) {
      const yaw = o.yaw !== undefined ? o.yaw : this.pathYaw; this.pathYaw = yaw;
      const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
      const ox = o.ox !== undefined ? o.ox : this.anchor.x, oz = o.oz !== undefined ? o.oz : this.anchor.z;
      const cl = (x, z, pad) => { const mr = 20 - (pad || 2.2), cr = Math.hypot(x, z); return cr > mr ? { x: x * mr / cr, z: z * mr / cr } : { x, z }; };
      const mk = (ax, al, y) => { const q = cl(ox + fx * ax + rx * al, oz + fz * ax + rz * al, 2.2); return new THREE.Vector3(q.x, y, q.z); };
      const G = mk(4.8, 0, 0);
      const T0 = o.t0x !== undefined ? new THREE.Vector3(o.t0x, 0, o.t0z) : G.clone();
      const Td = o.tdx !== undefined ? new THREE.Vector3(o.tdx, 0, o.tdz) : mk(6.4, 0, 0);
      this.wp = { F: [fx, fz], R: [rx, rz], G, T0, Td, P: [mk(-5.0, -4.2, 0.12), mk(2.4, -6.2, 6.3), mk(4.8, -1.0, 4.4), mk(5.4, 5.2, 5.1), mk(2.4, 2.6, 6.2)] };
    }
    _pathAt(u) {
      const P = this.wp.P, n = P.length - 1, uu = Math.max(0, Math.min(1, u)) * n;
      const i = Math.min(n - 1, Math.floor(uu)), k = uu - i;
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n, i + 2)];
      const k2 = k * k, k3 = k2 * k, out = this._pv;
      out.x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * k + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * k2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * k3);
      out.y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * k + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * k2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * k3);
      out.z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * k + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * k2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * k3);
      return out;
    }
    _evalScript(t, m) {
      const N = this.N, S = this.S, wp = this.wp;
      if (!wp) { for (let i = 0; i < N; i++) S[i].set(this.anchor.x, 1.2 + i * 0.06, this.anchor.z); return; }
      const rx = wp.R[0], rz = wp.R[1];
      if (m === 'plunge') {
        // 自穹顶沿直线俯冲而下，龙身紧随成一条墨线（不再螺旋收紧）
        const C = wp.P[4], T = wp.Td, e = clamp(this.modeT / 0.36, 0, 1), ee = e * e;
        for (let i = 0; i < N; i++) {
          const s = i / (N - 1), u = clamp(ee - s * 0.62, 0, 1);
          const x = lerp(C.x, T.x, u), z = lerp(C.z, T.z, u), y = lerp(C.y, 0.8, Math.pow(u, 1.45)) + Math.sin(s * Math.PI) * 0.55 * (1 - u * 0.6);
          S[i].set(x, Math.max(0.3, y), z);
        }
        return;
      }
      const streak = (m === 'streak');
      const uHead = streak ? clamp(this.modeT / 0.86, 0, 1) : 1;
      for (let i = 0; i < N; i++) {
        const s = i / (N - 1), u = clamp(uHead - (streak ? 0.74 : 0.72) * s, 0, 1);
        const q = this._pathAt(u);
        const env = Math.sin(Math.PI * u);
        const weave = env * 1.15 * Math.sin(u * Math.PI * 3 - t * 2.6);
        const yW = 0.5 * Math.sin(u * Math.PI * 4 - t * 3.2) * env;
        const hk = !streak && s < 0.24 ? (1 - s / 0.24) : 0;
        const hy = hk * (0.24 * Math.sin(t * 3.1) + (this.roarT >= 0 ? 0.2 : 0));
        S[i].set(q.x + rx * weave, Math.max(0.35, q.y + yW + hy), q.z + rz * weave);
      }
    }
    _evalSpine(t) {
      const N = this.N, S = this.S, up = this.up, f = this.f, r = this.r, a = this.anchor, m = this.mode, mt = this.modeT;
      if (m === 'streak' || m === 'breath' || m === 'plunge') { this._evalScript(t, m); return; }
      const px = a.x, pz = a.z;
      if (m === 'rise') {
        const A_x = px + f.x * 3.0, A_z = pz + f.z * 3.0, f0x = a.f0x, f0z = a.f0z, r0x = f0z, r0z = -f0x;
        for (let i = 0; i < N; i++) {
          const s = i / (N - 1), p = mt * 4.2 - s * 4.6;
          const pc = clamp(p, -0.4, 2.3);
          const ang = 0.2 + 1.5 * pc, rad = 2.25 - 0.55 * Math.max(0, pc);
          const y = -0.7 + 4.1 * Math.pow(clamp(pc, 0, 2.3) / 1.6, 0.85);
          S[i].set(A_x + f0x * Math.cos(ang) * rad + r0x * Math.sin(ang) * rad, y, A_z + f0z * Math.cos(ang) * rad + r0z * Math.sin(ang) * rad);
        }
      } else if (m === 'swoop') {
        for (let i = 0; i < N; i++) {
          const s = i / (N - 1), p = mt * 3.9 - s * 3.2 + 0.4;
          const u = 5.2 * Math.sin(p), w = 3.3 * Math.sin(2 * p), y = 3.4 + 1.35 * Math.cos(p);
          S[i].set(px + f.x * (2.0 + w) + r.x * u, y, pz + f.z * (2.0 + w) + r.z * u);
        }
      } else if (m === 'dive') {
        const tx = this.target.x, tz = this.target.z;
        let dx = tx - px, dz = tz - pz; const dl = Math.hypot(dx, dz) || 1;
        const dist = clamp(dl, 2.8, 8.0); const T_x = px + dx / dl * dist, T_z = pz + dz / dl * dist;
        const fTx = dx / dl, fTz = dz / dl, rTx = fTz, rTz = -fTx;
        for (let i = 0; i < N; i++) {
          const s = i / (N - 1), p = mt * 3.4 - s * 1.9 - 0.25;
          const sig = 1 / (1 + Math.exp(1.3 * (p - 0.35)));
          const R = 0.5 + 1.95 * sig, y = 0.42 + 2.9 * sig, ang = 1.9 * p;
          S[i].set(T_x + fTx * Math.cos(ang) * R + rTx * Math.sin(ang) * R, y, T_z + fTz * Math.cos(ang) * R + rTz * Math.sin(ang) * R);
        }
      } else {
        const ready = m === 'ready' ? 1 : 0;
        const si = ready ? 0.45 : 1.0; // 盘身幅度
        const om = ready ? 1.9 : 2.35, swing = ready ? 1.45 : 2.05, R0 = ready ? 3.75 : 4.35, y0 = ready ? 3.15 : 2.85, yT = ready ? 4.7 : 4.55, lagP = ready ? 2.0 : 2.2, spiral = ready ? 0.9 : 0.8, bulge = ready ? 0.75 : 0.95, rTail = ready ? -1.3 : -1.55;
        for (let i = 0; i < N; i++) {
          const s = i / (N - 1), p = mt * om - s * lagP;
          const th = swing * Math.sin(p) - s * spiral;
          const Rp = R0 + 0.55 * Math.sin(p * 1.7 + 0.3);
          const yp = y0 + 0.75 * Math.sin(p * 2.0 + 0.5);
          const Rs = Rp + bulge * Math.sin(Math.PI * s) + rTail * Math.pow(s, 1.6);
          const ys = yp + (yT - yp) * s + 0.5 * Math.sin(s * 9 - t * 4.8 + 1.1) * Math.sin(Math.PI * s);
          S[i].set(px + f.x * Math.cos(th) * Rs + r.x * Math.sin(th) * Rs, ys, pz + f.z * Math.cos(th) * Rs + r.z * Math.sin(th) * Rs);
        }
      }
      // 尾随点贴地保护 & 近镜保护
      for (let i = 0; i < N; i++) { if (S[i].y < 0.25) S[i].y = 0.25; }
    }
    update(dt, ctx) {
      if (!this.active) return;
      dt = clamp(dt, 0, 0.05);
      this.time += dt; this.modeT += dt;
      const fx = ctx && ctx.fx, cam = ctx && ctx.camera, px = ctx ? ctx.px : 0, pz = ctx ? ctx.pz : 0;
      if (this.revealing) { this.revealT += dt; const k = clamp(this.revealT / this.revealDur, 0, 1); this.cut = lerp(0.85, -0.6, ease(k)); if (k >= 1) { this.revealing = false; this.cut = -0.6; } }
      if (this.roarT >= 0) { this.roarT += dt; if (this.roarT > 0.5) this.roarT = -1; }
      if (this.breath > 0) this.breath = Math.max(0, this.breath - dt * 0.55);
      this.glowAmt = lerp(this.glowAmt, this.dissolving ? 0.35 : (this._glowTarget || 0) + (this.roarT >= 0 ? 0.45 : 0), 1 - Math.exp(-6 * dt));
      // 镜头基向量（水平）
      if (cam) { cam.getWorldDirection(this._v); this._v.y = 0; if (this._v.lengthSq() < 1e-4) this._v.set(0, 0, 1); this._v.normalize(); }
      else this._v.set(0, 0, 1);
      this.f.copy(this._v); this.r.set(-this._v.z, 0, this._v.x);
      this._evalSpine(this.time);
      const N = this.N, S = this.S, T = this.T, U = this.U, Rr = this.Rr, up = this.up;
      // 切线（指向头）与平行输运标架
      for (let i = 0; i < N; i++) {
        const a = S[Math.max(i - 1, 0)], b = S[Math.min(i + 1, N - 1)];
        T[i].subVectors(a, b); if (T[i].lengthSq() < 1e-6) T[i].set(0, 0, 1); T[i].normalize();
      }
      U[0].copy(up).addScaledVector(T[0], -up.dot(T[0])); if (U[0].lengthSq() < 1e-4) U[0].copy(this.r); U[0].normalize();
      Rr[0].crossVectors(U[0], T[0]).normalize(); U[0].crossVectors(T[0], Rr[0]).normalize();
      for (let i = 1; i < N; i++) {
        this._q.setFromUnitVectors(T[i - 1], T[i]); U[i].copy(U[i - 1]).applyQuaternion(this._q);
        Rr[i].crossVectors(U[i], T[i]).normalize(); U[i].crossVectors(T[i], Rr[i]).normalize();
        const w = 0.12 * (1 - T[i].y * T[i].y);
        this._v2.copy(up).addScaledVector(T[i], -up.dot(T[i])); if (this._v2.lengthSq() > 1e-4) { this._v2.normalize(); U[i].lerp(this._v2, w).normalize(); Rr[i].crossVectors(U[i], T[i]).normalize(); U[i].crossVectors(T[i], Rr[i]).normalize(); }
      }
      // 管体写入
      const RAD = this.RAD, pos = this.tPos, nor = this.tNor, t = this.time;
      let arc = 0;
      for (let i = 0; i < N; i++) {
        const s = i / (N - 1); if (i > 0) arc += S[i].distanceTo(S[i - 1]); this.arcV[i] = arc;
        const sr = Math.sin(s * Math.PI);
        const r = this._profile(s) * (1 + 0.025 * Math.sin(t * 3 - s * 10)) * 1.0;
        const roll = 0.28 * Math.sin(s * 8 - t * 4.6) * smooth(clamp(s / 0.15, 0, 1));
        for (let j = 0; j <= RAD; j++) {
          const phi = (j / RAD) * TAU + roll, c = Math.cos(phi), sn = Math.sin(phi);
          const rx = r, ry = r * (c > 0 ? 1.05 : 0.9) + (c > 0.86 ? 0.08 * r : 0);
          const ox = U[i].x * c * ry + Rr[i].x * sn * rx, oy = U[i].y * c * ry + Rr[i].y * sn * rx, oz = U[i].z * c * ry + Rr[i].z * sn * rx;
          const o = (i * (RAD + 1) + j) * 3;
          pos[o] = S[i].x + ox; pos[o + 1] = S[i].y + oy; pos[o + 2] = S[i].z + oz;
          this._v2.set(U[i].x * c + Rr[i].x * sn, U[i].y * c + Rr[i].y * sn, U[i].z * c + Rr[i].z * sn).normalize();
          nor[o] = this._v2.x; nor[o + 1] = this._v2.y; nor[o + 2] = this._v2.z;
        }
      }
      this.tPosA.needsUpdate = true; this.tNorA.needsUpdate = true;
      const TU = this.tubeU; TU.uTime.value = t; TU.uCut.value = this.cut; TU.uGlowAmt.value = this.glowAmt;
      // 头部姿态
      const hv = this._hv, HS = 1.26;
      const roarEnv = this.roarT >= 0 ? (() => { const k = this.roarT / 0.34; return smooth(clamp(k / 0.10, 0, 1)) * (1 - smooth(clamp((k - 0.20) / 0.14, 0, 1))); })() : 0;
      const roarBack = this.roarT >= 0 ? (() => { const k = this.roarT / 0.34; return smooth(clamp(k / 0.08, 0, 1)) * (1 - smooth(clamp((k - 0.10) / 0.12, 0, 1))); })() : 0;
      hv.p.copy(S[0]).addScaledVector(T[0], 0.38).addScaledVector(U[0], 0.05);
      hv.f.copy(S[0]).sub(S[2]); if (hv.f.lengthSq() < 1e-6) hv.f.copy(T[0]); hv.f.normalize();
      // 视线目标
      let lx = px, ly = 1.4, lz = pz;
      if (this.mode === 'dive') { lx = this.target.x; ly = 0.8; lz = this.target.z; }
      else if (this.mode === 'ready') { lx = px + this.f.x * 6; lz = pz + this.f.z * 6; ly = 1.3; }
      else if (this.mode === 'streak') { lx = this.target.x; ly = 1.4; lz = this.target.z; }
      else if (this.mode === 'breath' || this.mode === 'plunge') { lx = this.target.x; ly = 0.9; lz = this.target.z; }
      this._v2.set(lx - hv.p.x, ly - hv.p.y, lz - hv.p.z); if (this._v2.lengthSq() > 1e-4) { this._v2.normalize(); hv.f.lerp(this._v2, this.lookW).normalize(); }
      hv.f.y += 0.06 * Math.sin(t * 4.2) + 0.14 * roarEnv - 0.20 * roarBack; hv.f.normalize();
      // 偏航轻摆
      this._q.setFromAxisAngle(up, (0.09 * Math.sin(t * 2.6 + 0.4) + 0.05 * roarEnv * Math.sin(t * 55)) * (1 - this.modeT * 0.0)); hv.f.applyQuaternion(this._q).normalize();
      hv.r.crossVectors(U[0], hv.f); if (hv.r.lengthSq() < 1e-4) hv.r.copy(Rr[0]); hv.r.normalize();
      hv.u.crossVectors(hv.f, hv.r).normalize();
      const roll = 0.10 * Math.sin(t * 2.6 + 1.1); if (Math.abs(roll) > 1e-3) { this._q.setFromAxisAngle(hv.f, roll); hv.r.applyQuaternion(this._q); hv.u.applyQuaternion(this._q); }
      this._m.makeBasis(hv.r, hv.u, hv.f); hv.q.setFromRotationMatrix(this._m);
      this.headRoot.position.copy(hv.p).addScaledVector(hv.u, 0.06 * Math.sin(t * 5) + 0.15 * roarEnv);
      this.headRoot.quaternion.copy(hv.q);
      const hsNow = HS * lerp(0.55, 1, clamp((this.revealT || 0) / 0.3, 0, 1));
      const disScale = 1; this.headRoot.scale.setScalar(hsNow);
      // 下颌开合
      const jawOpen = clamp(this.jawBase + 0.06 * Math.sin(t * 2.2) + 0.85 * roarEnv + 0.35 * this.breath, 0, 1);
      this.jawRoot.rotation.x = jawOpen * 0.62;
      hv.mouth.copy(hv.p).addScaledVector(hv.f, 1.06 * HS).addScaledVector(hv.u, (-0.07 - 0.26 * jawOpen) * HS);
      this.mouth = hv.mouth;
      // 头/颌材质同步
      const inkU = this._mats.ink.U, hornU = this._mats.horn.U, redU = this._mats.red.U;
      for (const [mm, src] of [[inkU, TU], [hornU, TU], [redU, TU]]) { mm.uTime.value = t; mm.uCut.value = this.cut; mm.uGlowAmt.value = this.glowAmt * 0.5; }
      for (const kk of ['uGlow']) { inkU[kk].value.copy(TU.uGlow.value); hornU[kk].value.copy(TU.uGlow.value); redU[kk].value.copy(TU.uGlow.value); }
      // 四肢
      for (let li = 0; li < 4; li++) {
        const L = this.legs[li], ii = L.front ? 9 : 28, sI = ii / (N - 1), rr = this._profile(sI);
        const px2 = S[ii].x + Rr[ii].x * L.side * rr * 0.78 - U[ii].x * rr * 0.22, py2 = S[ii].y + Rr[ii].y * L.side * rr * 0.78 - U[ii].y * rr * 0.22, pz2 = S[ii].z + Rr[ii].z * L.side * rr * 0.78 - U[ii].z * rr * 0.22;
        _v1.set(Rr[ii].x * L.side, Rr[ii].y * L.side, Rr[ii].z * L.side).normalize(); // x
        _v2.copy(up).addScaledVector(T[ii], -up.dot(T[ii])); if (_v2.lengthSq() < 1e-4) _v2.copy(U[ii]); _v2.normalize(); // y (world up projected)
        _v3.crossVectors(_v1, _v2).normalize(); _v2.crossVectors(_v3, _v1).normalize();
        this._m.makeBasis(_v1, _v2, _v3); this._m.setPosition(px2, py2, pz2);
        L.g.matrix.copy(this._m); L.g.matrixWorldNeedsUpdate = true;
        // 步态/扑击
        const ph = L.phase + (L.front ? 0 : 2.2); let sw, sp;
        if (this.mode === 'dive') { sw = L.front ? -0.85 : 0.9; sp = 0.5; }
        else if (this.mode === 'ready') { sw = 0.92 + 0.05 * Math.sin(t * 30 + ph); sp = 0.5; }
        else if (this.mode === 'swoop') { sw = L.front ? 1.0 + 0.12 * Math.sin(t * 3 + ph) : 0.35 + 0.2 * Math.sin(t * 3 + ph); sp = 0.45; }
        else if (this.mode === 'streak') { sw = L.front ? (-0.72 + 0.28 * Math.sin(t * 4.2 + ph)) : (0.86 + 0.22 * Math.sin(t * 3.6 + ph)); sp = 0.5; }
        else if (this.mode === 'breath') { sw = L.front ? -0.95 + 0.06 * Math.sin(t * 6 + ph) : 0.92; sp = 0.52; }
        else if (this.mode === 'plunge') { sw = L.front ? -1.05 : 0.95; sp = 0.5; }
        else { sw = 0.35 + 0.34 * Math.sin(t * 2.8 + ph); sp = 0.34; }
        if (L.strikeT >= 0) { L.strikeT += dt; const k = L.strikeT / 0.42; if (k >= 1) L.strikeT = -1; else if (k < 0.38) { sw = lerp(sw, -0.85, k / 0.38); sp = 0.45; } else if (k < 0.62) { const u2 = (k - 0.38) / 0.24; sw = lerp(-0.85, 0.55, u2); sp = 0.5; } else { const u2 = (k - 0.62) / 0.38; sw = lerp(0.55, 1.05, u2); sp = 0.45; } }
        L.piv.rotation.x = sw; L.piv.rotation.z = -L.side * sp;
        // 材质同步
      }
      const legU = inkU; // legs share head materials
      // 须、鬃、背鳍、尾鬃
      const rb = this.ribbons; rb.begin(t, cam ? cam.position : null); rb.U.uCut.value = this.cut; rb.U.uGlowAmt.value = this.glowAmt * 0.5;
      const cInkD = [0.06, 0.06, 0.08], cInkM = [0.27, 0.27, 0.31], cPaper = [0.92, 0.88, 0.79], cRed = [0.69, 0.22, 0.16], cRedD = [0.38, 0.11, 0.08];
      const hp = hv.p, hq = hv.q;
      const tf = (lx2, ly2, lz2) => _v1.set(lx2, ly2, lz2).multiplyScalar(HS).applyQuaternion(hq);
      const tdir = (x, y, z) => _v2.set(x, y, z).applyQuaternion(hq).normalize();
      // 长须 ×2
      for (const sd of [-1, 1]) {
        const root = new THREE.Vector3(sd * 0.27 * HS, 0.14 * HS, 1.00 * HS).applyQuaternion(hq).add(hp);
        const dir = tdir(sd * 0.60, 0.30, 0.74).clone(); const side = new THREE.Vector3().crossVectors(dir, hv.u).normalize();
        rb.strip(root, dir, side, { L: 2.7 * HS, w0: 0.085 * HS, w1: 0.012 * HS, curl: hv.f.clone().multiplyScalar(-2.1 * HS), waveAmp: 0.5, waveFreq: 0.55, waveSpeed: 3.8, phase: sd > 0 ? 0 : Math.PI, twist: 2.2, c0: cRed, c1: cRedD, seed: sd > 0 ? 1.3 : 2.1, wob: 0.6 });
      }
      // 颔须 ×3
      for (let k = 0; k < 3; k++) {
        const rx = k === 0 ? 0 : (k === 1 ? 0.16 : -0.16);
        const root = new THREE.Vector3(rx * HS, -0.34 * HS, (k === 0 ? 0.50 : 0.44) * HS).applyQuaternion(hq).add(hp);
        const dir = tdir(rx * 1.5, -0.55, -0.80).clone(); const side = new THREE.Vector3().crossVectors(dir, hv.u).normalize();
        rb.strip(root, dir, side, { L: (k === 0 ? 1.05 : 0.9) * HS, w0: 0.15 * HS, w1: 0.02 * HS, curl: hv.f.clone().multiplyScalar(-0.6 * HS), waveAmp: 0.3, waveFreq: 1.0, waveSpeed: 5.5, phase: k * 1.7, twist: 1.8, c0: cInkD, c1: cInkM, seed: 3.1 + k, wob: 0.8 });
      }
      // 颊鬃/眉鬃 ×12
      const maneDefs = [
        [0.28, 0.46, 0.30, 0.40, 0.60, -0.70, 0.80], [-0.28, 0.46, 0.30, -0.40, 0.60, -0.70, 0.80],
        [0.36, 0.42, 0.18, 0.55, 0.45, -0.70, 0.95], [-0.36, 0.42, 0.18, -0.55, 0.45, -0.70, 0.95],
        [0.46, 0.16, 0.02, 0.75, 0.30, -0.60, 1.5], [-0.46, 0.16, 0.02, -0.75, 0.30, -0.60, 1.5],
        [0.44, -0.06, 0.00, 0.65, -0.10, -0.75, 1.35], [-0.44, -0.06, 0.00, -0.65, -0.10, -0.75, 1.35],
        [0.40, 0.32, -0.10, 0.45, 0.55, -0.70, 1.25], [-0.40, 0.32, -0.10, -0.45, 0.55, -0.70, 1.25],
        [0.34, -0.18, 0.10, 0.50, -0.45, -0.72, 1.1], [-0.34, -0.18, 0.10, -0.50, -0.45, -0.72, 1.1],
      ];
      for (let k = 0; k < maneDefs.length; k++) {
        const d = maneDefs[k]; const root = new THREE.Vector3(d[0] * HS, d[1] * HS, d[2] * HS).applyQuaternion(hq).add(hp);
        const dir = tdir(d[3], d[4], d[5]).clone(); const side = new THREE.Vector3().crossVectors(dir, hv.u).normalize();
        rb.strip(root, dir, side, { L: d[6] * HS * (0.85 + 0.25 * roarEnv), w0: 0.2 * HS, w1: 0.025 * HS, curl: hv.f.clone().multiplyScalar(-0.55 * HS * d[6]), waveAmp: 0.36, waveFreq: 1.1, waveSpeed: 6.2, phase: k * 0.9, twist: 2.0, c0: cInkD, c1: k % 3 === 0 ? cPaper : cInkM, seed: 4.2 + k, wob: 1 });
      }
      // 颈鬃 ×7（沿背脊）
      for (let k = 0; k < 7; k++) {
        const s = 0.02 + k * 0.022, fi = s * (N - 1), i0 = Math.floor(fi), fr = fi - i0, i1 = Math.min(N - 1, i0 + 1);
        const rx = lerp(S[i0].x, S[i1].x, fr) + U[i0].x * 0.72 + Rr[i0].x * (k % 2 ? 0.18 : -0.18), ry2 = lerp(S[i0].y, S[i1].y, fr) + U[i0].y * 0.72, rz2 = lerp(S[i0].z, S[i1].z, fr) + U[i0].z * 0.72 + Rr[i0].z * (k % 2 ? 0.18 : -0.18);
        const dir = new THREE.Vector3().copy(U[i0]).multiplyScalar(0.85).addScaledVector(T[i0], -0.55).addScaledVector(Rr[i0], k % 2 ? 0.18 : -0.18).normalize();
        const side = new THREE.Vector3().crossVectors(dir, T[i0]).normalize();
        rb.strip(new THREE.Vector3(rx, ry2, rz2), dir, side, { L: 1.45 * (1 - 0.06 * k), w0: 0.22, w1: 0.025, curl: new THREE.Vector3().copy(T[i0]).multiplyScalar(-0.55), waveAmp: 0.26, waveFreq: 1.6, waveSpeed: 5.5, phase: 1.1 + k, twist: 1.3, c0: cInkD, c1: cInkM, seed: 6.5 + k, wob: 1 });
      }
      // 背鳍 ×20（尖刺状，短而硬）
      for (let k = 0; k < 20; k++) {
        const s = 0.06 + k * 0.040, fi = s * (N - 1), i0 = Math.round(fi), rr = this._profile(s);
        const root = new THREE.Vector3().copy(S[i0]).addScaledVector(U[i0], rr * 1.02);
        const env = 0.35 + 0.65 * Math.pow(Math.sin(Math.PI * clamp((s - 0.03) / 0.84, 0, 1)), 0.7);
        const h = 0.62 * env * (0.85 + 0.15 * Math.sin(t * 6 - s * 24)) * (1 - smooth(clamp((s - 0.78) / 0.12, 0, 1)));
        const dir = new THREE.Vector3().copy(U[i0]).multiplyScalar(0.86).addScaledVector(T[i0], -0.50).normalize();
        const side = new THREE.Vector3().crossVectors(dir, Rr[i0]).normalize();
        rb.strip(root, dir, side, { L: 0.50 + 0.5 * h, w0: 0.20, w1: 0.018, curl: new THREE.Vector3().copy(T[i0]).multiplyScalar(-0.5 * h), waveAmp: 0.05, waveFreq: 3.0, waveSpeed: 5, phase: k * 0.7, twist: 0.5, c0: cInkD, c1: cInkM, seed: 8.1 + k, wob: 0.5 });
      }
      // 尾鬃 ×4
      for (let k = 0; k < 4; k++) {
        const i0 = N - 2, rr = this._profile(0.95);
        const root = new THREE.Vector3().copy(S[N - 1]).addScaledVector(U[i0], rr * 0.5 * (k - 1.5) * 0.6);
        const dir = new THREE.Vector3().copy(T[i0]).multiplyScalar(-0.85).addScaledVector(U[i0], 0.35 + (k - 1.5) * 0.12).addScaledVector(Rr[i0], (k - 1.5) * 0.35).normalize();
        const side = new THREE.Vector3().crossVectors(dir, U[i0]).normalize();
        rb.strip(root, dir, side, { L: 2.0 - Math.abs(k - 1.5) * 0.35, w0: 0.26, w1: 0.02, curl: new THREE.Vector3().copy(U[i0]).multiplyScalar(0.5), waveAmp: 0.45, waveFreq: 1.1, waveSpeed: 5, phase: k * 1.3, twist: 1.6, c0: cInkD, c1: cInkM, seed: 9.4 + k, wob: 1 });
      }
      rb.end();
      // 地面墨影：跟在龙身中段下方
      const mid = S[Math.floor(N * 0.45)];
      this.shadow.position.set(mid.x, 0.032, mid.z); this.shadow.material.uniforms.uAlpha.value = 0.15 * clamp(1.2 - mid.y * 0.12, 0.3, 1) * (this.cut < 0.4 ? 1 : 0);
      // 墨云与飞墨
      if (fx) {
        this.mistT -= dt; if (this.mistT <= 0) {
          this.mistT = 0.085; const i0 = Math.floor(rand(6, N - 8));
          if (ctx.mist) ctx.mist.spawn({ x: S[i0].x + rand(-0.8, 0.8), y: S[i0].y + rand(-0.6, 0.5), z: S[i0].z + rand(-0.8, 0.8), vx: rand(-0.5, 0.5), vy: rand(0.1, 0.5), vz: rand(-0.5, 0.5), size: rand(1.5, 2.5), life: rand(0.8, 1.5), alpha: rand(0.28, 0.42), grow: 0.55, color: Math.random() < 0.22 ? 0x38383f : 0x6c6b70, erode: 0.7 });
        }
        this.mistT2 -= dt; if (this.mistT2 <= 0) {
          this.mistT2 = 0.05; const i0 = Math.floor(rand(0, N - 1));
          this._v2.copy(T[i0]).multiplyScalar(-1);
          fx.particles.spawn({ x: S[i0].x + rand(-0.5, 0.5), y: S[i0].y + rand(-0.5, 0.5), z: S[i0].z + rand(-0.5, 0.5), vx: this._v2.x * rand(1, 3) + rand(-0.8, 0.8), vy: rand(0, 1.2), vz: this._v2.z * rand(1, 3) + rand(-0.8, 0.8), life: rand(0.35, 0.75), size: rand(0.4, 1.0), color: Math.random() < 0.12 ? PAL.red : (Math.random() < 0.3 ? 0x6c6b70 : PAL.ink), alpha: 0.62, gravity: 1.5, drag: 1.8 });
        }
        if (this.breath > 0.05 && Math.random() < 0.8) {
          const m = hv.mouth; this._v2.copy(hv.f).multiplyScalar(rand(6, 13));
          fx.particles.spawn({ x: m.x + rand(-0.3, 0.3), y: m.y + rand(-0.3, 0.3), z: m.z + rand(-0.3, 0.3), vx: this._v2.x + rand(-1.2, 1.2), vy: this._v2.y + rand(-0.4, 1.2), vz: this._v2.z + rand(-1.2, 1.2), life: rand(0.35, 0.75), size: rand(0.5, 1.4), color: Math.random() < 0.3 ? PAL.red : PAL.ink, alpha: 0.75, gravity: 1.0, drag: 1.6 });
        }
      }
    }
  }
// ============ 水墨凤凰（工笔重彩 + 没骨：朱砂/赭金/纸白，四层羽翼 + 眼斑长尾） ============
  function phxArm(t) {
    if (t < 0.37) { const k = t / 0.37; return [0.82 * k, 0.06 * k, 0.30 * k]; }
    if (t < 0.64) { const k = (t - 0.37) / 0.27; return [0.82 + 0.58 * k, 0.06, 0.30 + 0.02 * k]; }
    const k = (t - 0.64) / 0.36; return [1.40 + 0.80 * k, 0.06 - 0.04 * k, 0.32 - 0.26 * k + 0.07 * Math.sin(Math.PI * k)];
  }
  function buildWingGeo() {
    const rows = [0, 0.14, 0.30, 0.48, 0.66, 0.82, 0.93, 1.0];
    const tiers = [
      { n: 8, rt: (i) => 0.64 + 0.36 * i / 7, beta: (i) => (8 + 58 * Math.pow(i / 7, 1.15)) * Math.PI / 180, L: (i) => [1.06, 1.18, 1.28, 1.34, 1.30, 1.20, 1.06, 0.9][i], W: 0.22, curl: 0.22 },
      { n: 7, rt: (i) => 0.14 + 0.49 * i / 6, beta: (i) => (-16 + 20 * i / 6) * Math.PI / 180, L: (i) => [0.78, 0.88, 0.96, 1.02, 1.08, 1.12, 1.16][i], W: 0.25, curl: 0.10 },
      { n: 10, rt: (i) => 0.06 + 0.88 * i / 9, beta: (i) => (-12 + 42 * i / 9) * Math.PI / 180, L: (i) => 0.50 + 0.22 * (i / 9), W: 0.21, curl: 0.05 },
      { n: 12, rt: (i) => 0.985 * i / 11, beta: (i) => (-22 + 58 * i / 11) * Math.PI / 180, L: (i) => (0.26 + 0.12 * (i / 11)) * (i < 3 ? 1.25 : 1), W: 0.18, curl: 0.02 },
    ];
    const pos = [], nor = [], aRoot = [], aU = [], aV = [], aTier = [], aIdx = [], aSide = [], aSeed = [], idx = [];
    let vi = 0;
    for (const side of [1, -1]) for (let ti = 0; ti < 4; ti++) {
      const T = tiers[ti];
      for (let i = 0; i < T.n; i++) {
        const idf = T.n > 1 ? i / (T.n - 1) : 0.5, root = phxArm(T.rt(i)), beta = T.beta(i), L = T.L(i);
        const dx = Math.sin(beta), dz = -Math.cos(beta), px = Math.cos(beta), pz = Math.sin(beta);
        const seed = ((ti * 17 + i * 7 + (side > 0 ? 3 : 11)) % 31) / 31;
        for (let r = 0; r < rows.length; r++) {
          const u = rows[r];
          let w;
          if (ti === 0) w = T.W * (0.26 + 0.74 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.58)), 0.8)) * (1 - 0.85 * smooth(clamp((u - 0.86) / 0.14, 0, 1)));
          else if (ti === 1) w = T.W * (0.42 + 0.58 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.70)), 0.65));
          else w = T.W * (0.50 + 0.50 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.70));
          const ang = T.curl * u, ca = Math.cos(ang), sa = Math.sin(ang);
          const cx0 = dx * L * u, cz0 = dz * L * u;
          const cx = cx0 * ca + cz0 * sa, cz = -cx0 * sa + cz0 * ca; // rotateY
          const camber = 0.05 * Math.sin(Math.PI * u) - 0.04 * u * u;
          for (const v of [-1, 1]) {
            const off = px * w * v, offz = pz * w * v;
            pos.push(cx + off, camber + 0.02 * v, cz + offz);
            nor.push(0, 1, 0);
            aRoot.push(root[0], root[1], root[2]); aU.push(u); aV.push(v); aTier.push(ti); aIdx.push(idf); aSide.push(side); aSeed.push(seed);
            if (r < rows.length - 1) { const a = vi; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
            vi++;
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aRoot', new THREE.Float32BufferAttribute(aRoot, 3));
    g.setAttribute('aU', new THREE.Float32BufferAttribute(aU, 1)); g.setAttribute('aV', new THREE.Float32BufferAttribute(aV, 1));
    g.setAttribute('aTier', new THREE.Float32BufferAttribute(aTier, 1)); g.setAttribute('aIdx', new THREE.Float32BufferAttribute(aIdx, 1));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(aSide, 1)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(aSeed, 1));
    g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    return g;
  }
  function buildPhoenixGeos() {
    const red = [
      { g: 'sph', p: [0, 0.10, 0.38], s: [0.44, 0.46, 0.48], tone: 0.2 }, { g: 'sph', p: [0, 0.14, 0.62], s: [0.32, 0.36, 0.26], tone: 0.1 },
      { g: 'sph', p: [0, 0.03, -0.14], s: [0.41, 0.38, 0.55], tone: 0.45 }, { g: 'sph', p: [0, -0.16, 0.08], s: [0.32, 0.26, 0.44], tone: 0.35 },
      { g: 'sph', p: [0, 0.04, -0.60], s: [0.30, 0.26, 0.34], tone: 0.5 }, { g: 'sph', p: [0.33, 0.25, 0.12], s: [0.17, 0.14, 0.23], tone: 0.3 }, { g: 'sph', p: [-0.33, 0.25, 0.12], s: [0.17, 0.14, 0.23], tone: 0.3 },
    ];
    // S 颈（贝塞尔）
    const bez = (t) => { const m = 1 - t; return [0, 0.02 * 3 * m * m * t + 0.56 * 3 * m * t * t + 0.66 * t * t * t, 0.62 * 3 * m * m * t + 0.14 * 3 * m * t * t + 0.50 * t * t * t]; };
    for (let k = 0; k < 8; k++) { const t = k / 7, B = bez(t), r = 0.25 - 0.125 * t; red.push({ g: 'sph', p: [B[0], B[1], B[2]], s: [r, r * 0.95, r * 1.1], tone: 0.15 + 0.25 * t }); }
    const gold = [
      { g: 'sph', p: [0, 0.27, 0.52], s: [0.20, 0.22, 0.22], tone: 0.25 }, { g: 'sph', p: [0, 0.36, -0.30], s: [0.22, 0.14, 0.42], tone: 0.35 },
      { g: 'cone', p: [0.10, 0.06, -0.58], s: [0.13, 0.55, 0.13], r: [-1.95, 0, 0], tone: 0.5 }, { g: 'cone', p: [-0.10, 0.06, -0.58], s: [0.13, 0.55, 0.13], r: [-1.95, 0, 0], tone: 0.5 },
    ];
    const ink = [{ g: 'sph', p: [0, 0.28, -0.05], s: [0.40, 0.30, 0.56], tone: 1.1 }, { g: 'cone', p: [0, 0.12, -0.60], s: [0.14, 0.6, 0.14], r: [-1.95, 0, 0], tone: 1.1 }];
    for (let k = 0; k < 5; k++) { const t = 0.14 + k * 0.18, B = bez(t), r = (0.25 - 0.125 * t) * 0.72; ink.push({ g: 'sph', p: [B[0], B[1] + 0.05, B[2] - 0.09], s: [r, r * 0.95, r * 1.1], tone: 1.1 }); }
    // 头
    const hRed = [
      { g: 'sph', p: [0, 0.02, 0.03], s: [0.20, 0.18, 0.215], tone: 0.15 }, { g: 'sph', p: [0, 0.06, 0.13], s: [0.125, 0.11, 0.12], tone: 0.05 },
      { g: 'sph', p: [0.095, -0.03, 0.10], s: [0.095, 0.08, 0.115], tone: 0.3 }, { g: 'sph', p: [-0.095, -0.03, 0.10], s: [0.095, 0.08, 0.115], tone: 0.3 },
      { g: 'cone', p: [0.16, -0.05, 0.0], s: [0.055, 0.30, 0.04], r: [-1.9, 0, -0.35], tone: 0.35 }, { g: 'cone', p: [-0.16, -0.05, 0.0], s: [0.055, 0.30, 0.04], r: [-1.9, 0, 0.35], tone: 0.35 },
    ];
    const hInk = [
      { g: 'sph', p: [0, 0.085, -0.055], s: [0.205, 0.16, 0.185], tone: 1.1 }, { g: 'sph', p: [0.155, 0.065, 0.13], s: [0.07, 0.062, 0.045], tone: 1.15 }, { g: 'sph', p: [-0.155, 0.065, 0.13], s: [0.07, 0.062, 0.045], tone: 1.15 },
      { g: 'cone', p: [0.15, 0.14, 0.055], s: [0.065, 0.25, 0.05], r: [-1.15, 0, -0.42], tone: 1.15 }, { g: 'cone', p: [-0.15, 0.14, 0.055], s: [0.065, 0.25, 0.05], r: [-1.15, 0, 0.42], tone: 1.15 },
      { g: 'cone', p: [0, -0.11, 0.585], s: [0.028, 0.11, 0.028], r: [2.35, 0, 0], tone: 1.2 },
    ];
    const hGold = [
      { g: 'sph', p: [0, 0.02, 0.03], s: [0.0, 0, 0] },
      { g: 'sph', p: [0, -0.10, 0.13], s: [0.10, 0.07, 0.12], tone: 0.4 },
      { g: 'sph', p: [0.163, 0.065, 0.15], s: [0.052, 0.048, 0.034], tone: 0.05 }, { g: 'sph', p: [-0.163, 0.065, 0.15], s: [0.052, 0.048, 0.034], tone: 0.05 },
      { g: 'cone', p: [0, 0.02, 0.30], s: [0.085, 0.28, 0.075], r: [1.62, 0, 0], tone: 0.35 }, { g: 'cone', p: [0, -0.045, 0.50], s: [0.055, 0.20, 0.05], r: [2.05, 0, 0], tone: 0.5 },
      { g: 'sph', p: [0, 0.185, -0.02], s: [0.075, 0.055, 0.085], tone: 0.4 },
    ];
    // 喙尖向前的弯钩
    const hBeakTip = [{ g: 'cone', p: [0, -0.10, 0.60], s: [0.034, 0.13, 0.03], r: [2.55, 0, 0], tone: 1.1 }];
    const lowerBeak = [
      { g: 'cone', p: [0, 0, 0.10], s: [0.062, 0.20, 0.055], r: [1.80, 0, 0], tone: 0.45 }, { g: 'cone', p: [0, 0.005, 0.185], s: [0.04, 0.14, 0.036], r: [1.95, 0, 0], tone: 0.3 },
      { g: 'cone', p: [0, -0.01, 0.26], s: [0.02, 0.07, 0.02], r: [2.1, 0, 0], tone: 1.1 },
    ];
    // 收拢的爪（金）
    const talons = [];
    for (const sd of [-1, 1]) {
      talons.push({ g: 'cone', p: [sd * 0.20, -0.29, -0.43], s: [0.11, 0.36, 0.11], r: [-1.95, 0, 0], tone: 0.4 }, { g: 'cone', p: [sd * 0.20, -0.40, -0.59], s: [0.05, 0.30, 0.05], r: [-1.05, 0, 0], tone: 0.45 }, { g: 'sph', p: [sd * 0.20, -0.49, -0.70], s: [0.06, 0.06, 0.06], tone: 0.4 });
      for (let k = -1; k <= 1; k++) talons.push({ g: 'cone', p: [sd * 0.20 + k * 0.06, -0.54, -0.80], s: [0.032, 0.18, 0.032], r: [-1.75, k * 0.45, 0], tone: 0.3 });
    }
    return {
      wing: buildWingGeo(),
      torsoRed: mergeParts(red), torsoInk: mergeParts(ink), torsoGold: mergeParts(gold.concat(talons)),
      headRed: mergeParts(hRed), headInk: mergeParts(hInk.concat(hBeakTip)), headGold: mergeParts(hGold), lowerBeak: mergeParts(lowerBeak),
    };
  }

  class InkPhoenix {
    constructor(scene) {
      this.scene = scene; this.active = false; this.time = 0; this.cut = 0.85; this.revealT = 0; this.revealing = false; this.dissolving = false;
      this.orbit = { R: 5.3, y: 4.6, w: 2.05, th0: 0 }; this.cx = 0; this.cz = 0; this.flap = 0; this.flapSpeed = 9.5; this.flapAmp = 0.55; this.openT = 0;
      this.glowAmt = 0; this.target = { x: 0, z: 0 }; this.mode = 'orbit'; this.mistT = 0; this.sparkT = 0; this.cryT = -1; this._diveK = 0; this._diving = false;
      if (!InkPhoenix._geo) InkPhoenix._geo = buildPhoenixGeos();
      const G = InkPhoenix._geo;
      this.mRed = washMat({ wash: 0xb0392a, deep: 0x3f0d09, ink: 0x7e2419, paperMix: 0.52, lit: 0xf3d9a6, contour: 0.5, dry: 0.42, rimAmt: 0.2, toneAmt: 1.2, glow: 0xf0b25c, ember: 0.9 });
      this.mInk = washMat({ wash: 0x2c2a30, deep: 0x08080a, ink: 0x1a181d, paperMix: 0.25, contour: 0.6, dry: 0.4, rimAmt: 0.16, glow: 0xf0b25c, ember: 0.9 });
      this.mGold = washMat({ wash: 0xd9a55a, deep: 0x5a3414, ink: 0x9a6a2c, paperMix: 0.55, lit: 0xfff0c8, contour: 0.4, dry: 0.3, rimAmt: 0.24, glow: 0xffd27a, ember: 0.9 });
      this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.root.visible = false; scene.add(this.root);
      const add = (geo, m) => { const mm = new THREE.Mesh(geo, m.mat); mm.frustumCulled = false; mm.renderOrder = 4; this.root.add(mm); return mm; };
      add(G.torsoRed, this.mRed); add(G.torsoInk, this.mInk); add(G.torsoGold, this.mGold);
      // 头（枢轴：颈端）
      this.headRoot = new THREE.Group(); this.headRoot.position.set(0, 0.92, 1.02); this.root.add(this.headRoot);
      const h1 = new THREE.Mesh(G.headRed, this.mRed.mat); h1.frustumCulled = false; h1.renderOrder = 4; this.headRoot.add(h1);
      const h2 = new THREE.Mesh(G.headInk, this.mInk.mat); h2.frustumCulled = false; h2.renderOrder = 4; this.headRoot.add(h2);
      const h3 = new THREE.Mesh(G.headGold, this.mGold.mat); h3.frustumCulled = false; h3.renderOrder = 4; this.headRoot.add(h3);
      this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
      for (const sd of [-1, 1]) { const e = new THREE.Mesh(TG.sph, this.eyeMat); e.position.set(sd * 0.178, 0.065, 0.165); e.scale.set(0.03, 0.032, 0.026); this.headRoot.add(e); }
      this.beakRoot = new THREE.Group(); this.beakRoot.position.set(0, -0.055, 0.19); this.headRoot.add(this.beakRoot);
      const lb = new THREE.Mesh(G.lowerBeak, this.mGold.mat); lb.frustumCulled = false; lb.renderOrder = 4; this.beakRoot.add(lb);
      // 四层羽翼
      this.wingU = {
        uTime: { value: 0 }, uOpen: { value: 0.2 }, uFlap: { value: 0 }, uFlapAmp: { value: 0.55 }, uBendAmp: { value: 0.4 }, uDihedral: { value: 0.14 },
        uCut: { value: 0.85 }, uSeed: { value: 2.3 }, uGlow: { value: C(0xffb04a) }, uGlowAmt: { value: 0 }, uEmber: { value: 0.9 }, uPaper: { value: C(PAL.paper) },
        uCRedDeep: { value: C(0x5a160f) }, uCRed: { value: C(0xb0392a) }, uCBright: { value: C(0xd24a35) }, uCPaper: { value: C(0xf6efdf) }, uCOchre: { value: C(0xd9a55a) }, uCInk: { value: C(0x1e1e23) },
      };
      const wmat = new THREE.ShaderMaterial({
        uniforms: this.wingU, transparent: false, depthWrite: true, side: THREE.DoubleSide,
        vertexShader: `
          attribute vec3 aRoot; attribute float aU; attribute float aV; attribute float aTier; attribute float aIdx; attribute float aSide; attribute float aSeed;
          uniform float uTime,uOpen,uFlap,uFlapAmp,uBendAmp,uDihedral,uCut;
          varying vec3 vW; varying float vU; varying float vV; varying float vTier; varying float vIdx; varying float vSeed; varying float vShade;
          void main(){
            vec3 o=position; float open=clamp(uOpen,0.0,1.08); float fold=1.0-smoothstep(0.0,1.0,open);
            float foldKf = aTier<0.5?1.18:(aTier<1.5?0.95:(aTier<2.5?0.65:0.45));
            float yawFold=fold*foldKf*(0.55+0.55*aIdx); float cy=cos(yawFold), sy=sin(yawFold);
            o=vec3(o.x*cy+o.z*sy, o.y, -o.x*sy+o.z*cy);
            o.y-=fold*(0.30*max(o.x,0.0)+0.10*aU);
            float flut=sin(uTime*(8.0+5.0*aSeed)+aSeed*31.0-aU*3.2+aSide*0.7);
            float fa=(aTier<0.5?0.045:(aTier<1.5?0.030:0.010))*(0.4+0.8*aIdx);
            o.y+=flut*fa*aU*aU; o.z+=flut*fa*0.6*aU*aU;
            float spanK=mix(0.30,1.0,smoothstep(0.0,0.85,open));
            vec3 q=vec3(aRoot.x*spanK,aRoot.y,aRoot.z)+o;
            float span=clamp(q.x/3.0,0.0,1.0); float arm=uFlapAmp*sin(uFlap);
            float lagK=aTier<0.5?1.0:(aTier<1.5?0.86:(aTier<2.5?0.50:0.30));
            float theta=arm+uDihedral+0.20*span*span+uBendAmp*lagK*pow(span,1.35)*sin(uFlap-0.62-0.22*aTier+0.18*aIdx)-fold*0.30;
            float ct=cos(theta), st=sin(theta);
            vec3 p=vec3(q.x*ct-q.y*st, q.x*st+q.y*ct, q.z);
            p.x*=aSide;
            p += vec3(0.0,0.26,0.08);
            vShade=0.72+0.34*smoothstep(-0.25,0.85,sin(theta+0.45));
            vec4 wp=modelMatrix*vec4(p,1.0); vW=wp.xyz; vU=aU; vV=aV; vTier=aTier; vIdx=aIdx; vSeed=aSeed;
            gl_Position=projectionMatrix*viewMatrix*wp;
          }`,
        fragmentShader: NOISE + `
          uniform float uTime,uCut,uSeed,uGlowAmt,uEmber; uniform vec3 uGlow,uPaper,uCRedDeep,uCRed,uCBright,uCPaper,uCOchre,uCInk;
          varying vec3 vW; varying float vU; varying float vV; varying float vTier; varying float vIdx; varying float vSeed; varying float vShade;
          void main(){
            float dw=fbm(vec2(vW.x*0.42+vW.y*0.3+3.1, vW.z*0.42-vW.y*0.18+uSeed*0.37)); float dv=dw*1.3-0.6;
            if(dv<uCut) discard; float burn=1.0-smoothstep(uCut,uCut+0.12,dv);
            float u=vU, ac=abs(vV), seed=vSeed*13.7+vIdx*5.1+vTier*2.3;
            float n=fbm(vec2(vV*2.4+seed*0.13, u*4.2+seed*0.37)); float n2=vnoise(vec2(u*26.0+seed*2.0, vV*7.0+vTier*3.0));
            float shape=1.0-smoothstep(0.86,1.0, ac+(n-0.5)*0.26);
            if(vTier<0.5) shape*=1.0-0.92*smoothstep(0.90,1.0,u)*(1.0-smoothstep(0.04,0.20,abs(vV+0.06*sin(u*12.0))));
            shape*=mix(1.0, step(0.22, smoothstep(0.38,0.72,n2*0.6+n*0.55)+0.26*(1.0-u)), smoothstep(0.62,0.98,u)*0.85+(1.0-ac)*0.35);
            if(shape<0.5) discard;
            vec3 c;
            if(vTier<0.5){ c=mix(uCRedDeep,uCRed,smoothstep(0.0,0.35,u)); c=mix(c,uCBright,smoothstep(0.30,0.78,u)); c=mix(c,uCPaper,smoothstep(0.76,0.90,u)*(1.0-smoothstep(0.93,1.0,u))*0.88); c=mix(c,uCInk,smoothstep(0.90,0.995,u)*0.86); }
            else if(vTier<1.5){ c=mix(uCRedDeep,uCRed,smoothstep(0.0,0.42,u)); c=mix(c,uCBright,smoothstep(0.35,0.72,u)*0.85); c=mix(c,uCPaper,smoothstep(0.74,0.88,u)*0.68); c=mix(c,uCInk,smoothstep(0.88,0.99,u)*0.72); }
            else if(vTier<2.5){ c=mix(uCInk,uCRedDeep,smoothstep(0.0,0.45,u)); c=mix(c,uCRed,smoothstep(0.45,0.82,u)*0.92); c=mix(c,uCOchre,smoothstep(0.82,0.97,u)*0.68); }
            else { c=mix(uCInk,uCRedDeep,smoothstep(0.05,0.70,u)); c=mix(c,uCBright,smoothstep(0.70,0.96,u)*0.6); }
            c*=0.84+0.30*n;
            float rachis=smoothstep(0.18,0.03,abs(vV+0.05*sin(u*4.0+seed))); c=mix(c,uCInk,rachis*0.6*(vTier<1.5?1.0:0.55)*(1.0-smoothstep(0.86,0.96,u)));
            float barb=0.5+0.5*sin(u*34.0-ac*7.0+seed); c*=0.93+0.10*barb;
            c*=vShade;
            c=mix(c,uCInk,smoothstep(0.62,0.94,ac+(n-0.5)*0.2)*0.5*(vTier<1.5?1.0:0.7));
            c=mix(c,uGlow,pow(1.0-ac,3.0)*uGlowAmt*0.5);
            c=mix(c,uGlow,burn*uEmber);
            float fog=smoothstep(34.0,100.0,length(cameraPosition-vW)); c=mix(c,uPaper,fog);
            gl_FragColor=vec4(clamp(c,0.0,1.0),1.0);
          }`,
      });
      this.wingMesh = new THREE.Mesh(G.wing, wmat); this.wingMesh.frustumCulled = false; this.wingMesh.renderOrder = 4; this.root.add(this.wingMesh);
      this.ribbons = new RibbonBatch(scene, 24, 7, { ember: 0.9, glow: 0xffb04a });
      this.shadow = makeGroundShadow(scene, 4.6, 2.4, 0.13);
      this._q = new THREE.Quaternion(); this._v = new THREE.Vector3();
    }
    start(o) {
      o = o || {}; this.active = true; this.time = 0; this.cut = 0.85; this.revealT = 0; this.revealing = true; this.dissolving = false; this.glowAmt = 0.15;
      this.cx = o.x !== undefined ? o.x : 0; this.cz = o.z !== undefined ? o.z : 0;
      this.orbit.R = o.R !== undefined ? o.R : 5.3; this.orbit.y = o.y !== undefined ? o.y : 4.6; this.orbit.w = o.w !== undefined ? o.w : 2.05;
      this.orbit.th0 = o.th0 !== undefined ? o.th0 : Math.PI * 0.25; this.flap = 0; this.flapSpeed = 9.5; this.openT = 0; this.flapAmp = 0.55;
      this.target.x = o.tx !== undefined ? o.tx : this.cx; this.target.z = o.tz !== undefined ? o.tz : this.cz;
      this.root.visible = true; this.shadow.visible = true; this.root.scale.setScalar(o.scale || 1.0);
      this.headRoot.rotation.set(0, 0, 0); this.beakRoot.rotation.x = 0;
    }
    setOrbit(R, y, w) { this.orbit.R = R; this.orbit.y = y; if (w !== undefined) this.orbit.w = w; }
    setDissolve(k) { this.revealing = false; this.dissolving = true; this.cut = lerp(-0.6, 0.85, clamp(k, 0, 1)); }
    cry() { this.cryT = 0; }
    stop() { this.active = false; this.root.visible = false; this.ribbons.clear(); this.shadow.visible = false; }
    update(dt, ctx) {
      if (!this.active) return;
      dt = clamp(dt, 0, 0.05); this.time += dt; const t = this.time;
      const px = ctx ? ctx.px : 0, pz = ctx ? ctx.pz : 0, fx = ctx && ctx.fx, cam = ctx && ctx.camera;
      if (this.revealing) { this.revealT += dt; const k = clamp(this.revealT / 0.45, 0, 1); this.cut = lerp(0.85, -0.6, ease(k)); this.openT = Math.min(1, this.openT + dt / 0.36); if (k >= 1) { this.revealing = false; this.cut = -0.6; } }
      else if (this.openT < 1) this.openT = Math.min(1, this.openT + dt / 0.24);
      if (this.cryT >= 0) { this.cryT += dt; if (this.cryT > 0.6) this.cryT = -1; }
      this.glowAmt = lerp(this.glowAmt, this.dissolving ? 0.3 : (0.2 + 0.45 * Math.max(0, Math.sin(t * 2.3))), 1 - Math.exp(-5 * dt));
      // 盘飞：绕玩家大弧；圆心平滑跟随
      const kf = 1 - Math.exp(-3.2 * dt); this.cx += (px - this.cx) * kf; this.cz += (pz - this.cz) * kf;
      const th = this.orbit.th0 + t * this.orbit.w, R = this.orbit.R + 0.35 * Math.sin(t * 2.1);
      const x = this.cx + Math.sin(th) * R, z = this.cz + Math.cos(th) * R, y = this.orbit.y + 0.4 * Math.sin(t * 2.7) + 0.25 * Math.sin(th * 2);
      const vx = Math.cos(th) * this.orbit.w * R, vz = -Math.sin(th) * this.orbit.w * R;
      const yaw = Math.atan2(vx, vz), bank = clamp(-this.orbit.w * 0.26, -0.55, 0.55);
      // 朝向圆心一侧倾身（让翼面更多朝向镜头）
      this.root.position.set(x, y, z); this.root.rotation.set(-0.08 + 0.06 * Math.sin(t * 2.3), yaw, bank);
      this.flap += dt * this.flapSpeed;
      const W = this.wingU; W.uTime.value = t; W.uFlap.value = this.flap; W.uFlapAmp.value = this.flapAmp; W.uBendAmp.value = this.flapAmp * 0.75;
      W.uOpen.value = 0.2 + 0.86 * ease(this.openT); W.uCut.value = this.cut; W.uGlowAmt.value = this.glowAmt;
      for (const M of [this.mRed, this.mInk, this.mGold]) { M.U.uTime.value = t; M.U.uCut.value = this.cut; M.U.uGlowAmt.value = this.glowAmt * 0.45; }
      this.root.updateMatrixWorld(true);
      // 头颈轻摆 + 喙开合
      this.headRoot.rotation.x = -0.06 + 0.06 * Math.sin(t * 2.2) + (this.cryT >= 0 ? -0.18 * Math.sin(clamp(this.cryT / 0.3, 0, 1) * Math.PI) : 0);
      this.headRoot.rotation.y = 0.10 * Math.sin(t * 1.3);
      this.beakRoot.rotation.x = this.cryT >= 0 ? -(0.26 + 0.05 * Math.sin(t * 26)) * Math.sin(clamp(this.cryT / 0.5, 0, 1) * Math.PI) : 0;
      const eyeOp = 0.45 + 0.55 * this.glowAmt; this.eyeMat.color.setRGB(1.0 * eyeOp, 0.82 * eyeOp, 0.48 * eyeOp);
      // 尾羽（5 条带眼斑）+ 冠羽（5）+ 颊羽（4）
      const rb = this.ribbons; rb.begin(t, ctx && ctx.camera ? ctx.camera.position : null); rb.U.uCut.value = this.cut; rb.U.uGlowAmt.value = this.glowAmt * 0.8;
      const q = this.root.quaternion, base = this.root.position;
      const local = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyQuaternion(q).add(base);
      const ldir = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyQuaternion(q).normalize();
      const cRDeep = [0.30, 0.08, 0.06], cRed = [0.69, 0.22, 0.16], cGold = [0.88, 0.72, 0.42], cPaper = [0.95, 0.91, 0.82], cInkD = [0.08, 0.06, 0.07];
      const hoverW = 0.35 * Math.sin(t * 2.3 + 0.6);
      const tailDefs = [[-0.20, 3.3, -1.25, 0.60], [-0.10, 3.9, -0.68, 0.88], [0, 4.5, 0, 1.0], [0.10, 3.9, 0.68, 0.88], [0.20, 3.3, 1.25, 0.60]];
      for (let k = 0; k < 5; k++) {
        const d = tailDefs[k];
        const root = local(d[0], 0.08 + (k % 2) * 0.05, -0.66);
        // 尾羽向后上方高扬 35~55°，扇形展开
        const dir = ldir(d[2] * 0.34 + 0.05 * Math.sin(t * 2 + k), 0.62 + 0.08 * Math.sin(t * 1.7 + k * 0.8) + hoverW * 0.2, -0.86 - Math.abs(d[2]) * 0.08).clone();
        const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0).applyQuaternion(q)).normalize();
        rb.strip(root, dir, side, { L: d[1] * 1.02, w0: 0.42, w1: 0.20 + 0.12 * d[3], curl: new THREE.Vector3(0, -0.55, 0).applyQuaternion(q).multiplyScalar(0.55), waveAmp: 0.62, waveFreq: 0.72, waveSpeed: 3.4, phase: k * 1.3, twist: 0.25 * (k - 2), c0: cRDeep, c1: k === 2 ? cPaper : cGold, mode: 1, seed: 11 + k * 2.1, wob: 1.0 });
      }
      for (let k = 0; k < 5; k++) {
        const root = this.headRoot.localToWorld(new THREE.Vector3((k - 2) * 0.045, 0.16, -0.05));
        const hp = new THREE.Vector3(); this.headRoot.getWorldQuaternion(this._q);
        const dir = new THREE.Vector3((k - 2) * 0.22, 0.62 + 0.1 * Math.sin(t * 3 + k), -0.78).applyQuaternion(this._q).normalize();
        const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
        rb.strip(root, dir, side, { L: [0.95, 1.2, 1.4, 1.2, 0.95][k], w0: 0.15, w1: 0.025, curl: new THREE.Vector3(0, 0.25, -0.25).applyQuaternion(this._q), waveAmp: 0.24, waveFreq: 1.2, waveSpeed: 6.5, phase: k * 0.8, twist: 0.5, c0: cRed, c1: k % 2 ? cPaper : cGold, seed: 20 + k, wob: 0.9 });
      }
      this.headRoot.getWorldQuaternion(this._q);
      for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) {
        const root = this.headRoot.localToWorld(new THREE.Vector3(sd * 0.16, -0.04 - k * 0.03, -0.02));
        const dir = new THREE.Vector3(sd * (0.75 + k * 0.15), -0.05 + k * 0.1, -0.6).applyQuaternion(this._q).normalize();
        const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
        rb.strip(root, dir, side, { L: 0.5 + k * 0.12, w0: 0.11, w1: 0.02, curl: new THREE.Vector3(0, 0.05, -0.15).applyQuaternion(this._q), waveAmp: 0.2, waveFreq: 1.5, waveSpeed: 7, phase: 4 + k, twist: 0.6, c0: cRed, c1: cPaper, seed: 30 + k, wob: 0.8 });
      }
      rb.end();
      this.shadow.position.set(x, 0.032, z); this.shadow.material.uniforms.uAlpha.value = 0.13 * clamp(1.3 - y * 0.12, 0.3, 1) * (this.cut < 0.4 ? 1 : 0);
      if (ctx && ctx.mist) {
        this.mistT -= dt; if (this.mistT <= 0) {
          this.mistT = 0.11;
          ctx.mist.spawn({ x: x + rand(-0.8, 0.8), y: y + rand(-0.5, 0.4), z: z + rand(-0.8, 0.8), vx: rand(-0.4, 0.4), vy: rand(0.1, 0.5), vz: rand(-0.4, 0.4), size: rand(1.4, 2.3), life: rand(0.8, 1.5), alpha: rand(0.24, 0.38), grow: 0.5, color: Math.random() < 0.5 ? 0x8f3a2c : 0xd9cbb4, erode: 0.75 });
        }
      }
      if (fx) {
        this.sparkT -= dt; if (this.sparkT <= 0) {
          this.sparkT = 0.035;
          const wx = x + rand(-2.4, 2.4), wy = y + rand(-0.6, 1.2), wz = z + rand(-1.8, 1.8);
          fx.particles.spawn({ x: wx, y: wy, z: wz, vx: rand(-0.8, 0.8) - vx * 0.12, vy: rand(-0.4, 0.9), vz: rand(-0.8, 0.8) - vz * 0.12, life: rand(0.4, 0.9), size: rand(0.3, 0.85), color: Math.random() < 0.45 ? PAL.redBright : (Math.random() < 0.5 ? 0xe0b25c : PAL.paperLight), alpha: 0.8, gravity: 1.2, drag: 1.6 });
        }
      }
    }
  }
// ============ 水墨奔马（徐悲鸿没骨：淡墨体块 + 焦墨点睛 + 飞白鬃尾） ============
  function buildHorseGeos() {
    const torso = [
      { p: [0, 1.46, 0.02], s: [0.40, 0.46, 0.82], tone: 0.22 }, { p: [0, 1.50, 0.80], s: [0.37, 0.46, 0.42], tone: 0.26 },
      { p: [0, 1.28, 0.96], s: [0.32, 0.32, 0.30], tone: 0.46 }, { p: [0, 1.80, 0.72], s: [0.26, 0.27, 0.46], r: [-0.30, 0, 0], tone: 0.34 },
      { p: [0, 1.56, -0.94], s: [0.41, 0.44, 0.55], r: [0.14, 0, 0], tone: 0.24 }, { p: [0, 1.22, -0.20], s: [0.30, 0.25, 0.58], tone: 0.46 },
      { p: [0.25, 1.50, -1.02], s: [0.22, 0.33, 0.40], r: [0.15, 0, 0], tone: 0.50 }, { p: [-0.25, 1.50, -1.02], s: [0.22, 0.33, 0.40], r: [0.15, 0, 0], tone: 0.50 },
      { p: [0.30, 1.56, 0.62], s: [0.20, 0.34, 0.30], r: [-0.35, 0, 0], tone: 0.44 }, { p: [-0.30, 1.56, 0.62], s: [0.20, 0.34, 0.30], r: [-0.35, 0, 0], tone: 0.44 },
      { p: [0, 1.94, 0.92], s: [0.13, 0.16, 0.34], tone: 1.0 }, // 颈脊深墨
    ];
    const saddle = [{ p: [0, 1.985, 0.02], s: [0.36, 0.05, 0.42], tone: 0.15 }, { p: [0, 1.95, 0.02], s: [0.40, 0.10, 0.46], tone: 0.35 }];
    const neck = [
      { p: [0, 0.20, -0.02], s: [0.28, 0.38, 0.34], r: [-0.12, 0, 0], tone: 0.32 }, { p: [0, 0.58, 0.02], s: [0.225, 0.38, 0.27], r: [-0.10, 0, 0], tone: 0.30 },
      { p: [0, 0.88, 0.05], s: [0.165, 0.28, 0.20], r: [-0.05, 0, 0], tone: 0.30 }, { p: [0, 0.64, -0.18], s: [0.125, 0.48, 0.13], r: [-0.10, 0, 0], tone: 1.0 },
      { p: [0, 0.34, 0.20], s: [0.16, 0.30, 0.13], r: [0.10, 0, 0], tone: 0.14 },
    ];
    const head = [
      { p: [0, -0.01, 0.16], s: [0.185, 0.205, 0.25], tone: 0.26 }, { p: [0.105, -0.13, 0.19], s: [0.115, 0.165, 0.185], tone: 0.52 }, { p: [-0.105, -0.13, 0.19], s: [0.115, 0.165, 0.185], tone: 0.52 },
      { p: [0, -0.03, 0.46], s: [0.115, 0.12, 0.32], r: [0.08, 0, 0], tone: 0.3 }, { p: [0, -0.085, 0.77], s: [0.115, 0.105, 0.155], tone: 0.42 },
      { p: [0, -0.12, 0.885], s: [0.095, 0.07, 0.07], tone: 1.05 }, { p: [0, -0.20, 0.56], s: [0.095, 0.075, 0.25], r: [-0.12, 0, 0], tone: 0.46 },
      { p: [0, -0.245, 0.78], s: [0.075, 0.06, 0.085], tone: 0.85 },
      { p: [0.072, -0.075, 0.905], s: [0.036, 0.05, 0.030], tone: 1.15 }, { p: [-0.072, -0.075, 0.905], s: [0.036, 0.05, 0.030], tone: 1.15 },
      { p: [0.152, 0.015, 0.315], s: [0.042, 0.05, 0.045], tone: 1.15 }, { p: [-0.152, 0.015, 0.315], s: [0.042, 0.05, 0.045], tone: 1.15 },
      { p: [0.183, 0.035, 0.334], s: [0.013, 0.015, 0.012], tone: 0.0 }, { p: [-0.183, 0.035, 0.334], s: [0.013, 0.015, 0.012], tone: 0.0 },
      { p: [0.15, 0.088, 0.32], s: [0.075, 0.034, 0.115], r: [0.35, 0, -0.20], tone: 0.95 }, { p: [-0.15, 0.088, 0.32], s: [0.075, 0.034, 0.115], r: [0.35, 0, 0.20], tone: 0.95 },
      { g: 'cone', p: [0.135, 0.31, 0.06], s: [0.062, 0.30, 0.052], r: [0.32, 0, -0.26], tone: 1.05 }, { g: 'cone', p: [-0.135, 0.31, 0.06], s: [0.062, 0.30, 0.052], r: [0.32, 0, 0.26], tone: 1.05 },
      { g: 'cone', p: [0.128, 0.29, 0.075], s: [0.035, 0.20, 0.03], r: [0.32, 0, -0.26], tone: 0.35 }, { g: 'cone', p: [-0.128, 0.29, 0.075], s: [0.035, 0.20, 0.03], r: [0.32, 0, 0.26], tone: 0.35 },
    ];
    const foreUp = [{ p: [0, -0.10, 0.02], s: [0.17, 0.24, 0.19], tone: 0.38 }, { p: [0, -0.44, 0], s: [0.125, 0.36, 0.15], tone: 0.36 }, { p: [0, -0.74, -0.02], s: [0.105, 0.10, 0.12], tone: 0.90 }];
    const foreLo = [{ p: [0, -0.02, 0.015], s: [0.09, 0.10, 0.11], tone: 1.05 }, { p: [0, -0.28, 0.005], s: [0.06, 0.28, 0.068], tone: 0.58 }, { p: [0, -0.53, 0.03], s: [0.075, 0.075, 0.085], tone: 0.96 }, { g: 'cyl', p: [0, -0.66, 0.035], s: [0.098, 0.15, 0.115], tone: 1.2 }];
    const hindUp = [{ p: [0, 0, 0], s: [0.20, 0.22, 0.24], tone: 0.42 }, { p: [0, -0.22, 0.02], s: [0.17, 0.34, 0.27], tone: 0.34 }, { p: [0, -0.60, -0.03], s: [0.10, 0.24, 0.13], tone: 0.42 }, { p: [0, -0.80, -0.06], s: [0.085, 0.10, 0.12], tone: 1.0 }];
    const hindLo = [{ p: [0, 0, -0.04], s: [0.085, 0.10, 0.11], tone: 0.98 }, { p: [0, -0.26, 0.0], s: [0.06, 0.26, 0.068], tone: 0.58 }, { p: [0, -0.50, 0.03], s: [0.075, 0.075, 0.085], tone: 0.96 }, { g: 'cyl', p: [0, -0.64, 0.035], s: [0.098, 0.15, 0.115], tone: 1.2 }];
    return {
      torso: mergeParts(torso), saddle: mergeParts(saddle), neck: mergeParts(neck), head: mergeParts(head),
      foreUp: mergeParts(foreUp), foreLo: mergeParts(foreLo), hindUp: mergeParts(hindUp), hindLo: mergeParts(hindLo),
    };
  }

  class InkHorse {
    constructor(scene) {
      this.scene = scene; this.active = false; this.t = 0; this.dur = 1.4; this.speed = 19; this.turn = 0; this.scale = 1.06;
      this.cut = 0.85; this.phase = 0; this.mistT = 0; this.dustT = 0; this.gallopHz = 2.7;
      if (!InkHorse._geo) InkHorse._geo = buildHorseGeos();
      const G = InkHorse._geo;
      this.mBody = washMat({ wash: 0x9a958c, deep: 0x08080a, ink: 0x1c1c22, paperMix: 0.55, lit: 0xf5efe2, contour: 0.46, dry: 0.9, rimAmt: 0.30, toneAmt: 1.18, glow: 0xb0392a, ember: 0.85 });
      this.mRed = washMat({ wash: 0xb0392a, deep: 0x4a120c, ink: 0x7e2419, paperMix: 0.22, lit: 0xf3d9a6, contour: 0.45, dry: 0.3, rimAmt: 0.2, glow: 0xd24a35, ember: 0.85 });
      this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.root.visible = false; scene.add(this.root);
      this.body = new THREE.Group(); this.root.add(this.body);
      const addMesh = (parent, geo, m) => { const mm = new THREE.Mesh(geo, m.mat); mm.frustumCulled = false; mm.renderOrder = 4; parent.add(mm); return mm; };
      addMesh(this.body, G.torso, this.mBody); addMesh(this.body, G.saddle, this.mRed);
      // 颈与头
      this.neck = new THREE.Group(); this.neck.position.set(0, 1.70, 0.88); this.body.add(this.neck); addMesh(this.neck, G.neck, this.mBody);
      this.head = new THREE.Group(); this.head.position.set(0, 1.10, 0.06); this.head.scale.set(1, 1, 1.16); this.neck.add(this.head); addMesh(this.head, G.head, this.mBody);
      // 四肢（两组：上段 + 下段）
      this.legs = [];
      const mk = (x, y, z, upGeo, loGeo, L1, front) => {
        const up = new THREE.Group(); up.position.set(x, y, z); this.body.add(up); addMesh(up, upGeo, this.mBody);
        const lo = new THREE.Group(); lo.position.set(0, -L1, 0); up.add(lo); addMesh(lo, loGeo, this.mBody);
        this.legs.push({ up, lo, front, base: 0 });
      };
      mk(0.28, 1.49, 0.74, G.foreUp, G.foreLo, 0.78, true); mk(-0.28, 1.49, 0.74, G.foreUp, G.foreLo, 0.78, true);
      mk(0.30, 1.585, -0.98, G.hindUp, G.hindLo, 0.84, false); mk(-0.30, 1.585, -0.98, G.hindUp, G.hindLo, 0.84, false);
      this.ribbons = new RibbonBatch(scene, 26, 7, { ember: 0.85, glow: 0xd24a35 });
      this.shadow = makeGroundShadow(scene, 2.9, 2.4, 0.24);
      this._v = new THREE.Vector3(); this._q = new THREE.Quaternion();
    }
    start(o) {
      o = o || {}; this.active = true; this.t = 0; this.dur = o.dur || 1.4; this.speed = o.speed || 19; this.turn = o.turn || 0;
      this.x = o.x || 0; this.z = o.z || 0; this.yaw = o.yaw || 0; this.scale = o.scale || 1.06; this.cut = 0.85; this.phase = Math.random();
      this.root.visible = true; this.shadow.visible = true; this.root.scale.setScalar(this.scale); this.revealT = 0;
    }
    stop() { this.active = false; this.root.visible = false; this.ribbons.clear(); this.shadow.visible = false; }
    update(dt, ctx) {
      if (!this.active) return; dt = clamp(dt, 0, 0.05); this.t += dt; const t = this.t;
      const fx = ctx && ctx.fx;
      // 出墨 / 消散
      this.revealT += dt;
      if (this.revealT < 0.28) this.cut = lerp(0.85, -0.6, ease(this.revealT / 0.28));
      else if (t > this.dur - 0.34) this.cut = lerp(-0.6, 0.85, clamp((t - (this.dur - 0.34)) / 0.34, 0, 1));
      else this.cut = -0.6;
      if (t >= this.dur) { this.stop(); return; }
      // 奔行路径
      this.yaw += this.turn * dt; this.x += Math.sin(this.yaw) * this.speed * dt; this.z += Math.cos(this.yaw) * this.speed * dt;
      this.phase += dt * this.gallopHz; const ph = this.phase, TAU2 = TAU;
      const bob = Math.abs(Math.sin(TAU * ph)) * 0.16 + 0.03;
      this.root.position.set(this.x, bob, this.z); this.root.rotation.set(-0.06, this.yaw, clamp(-this.turn * 0.28, -0.4, 0.4));
      // 身体与颈头
      this.body.position.y = 0.04 * Math.sin(TAU * ph + 1.1); this.body.rotation.x = 0.06 * Math.sin(TAU * ph + 0.4);
      this.neck.rotation.x = 0.54 + 0.10 * Math.sin(TAU * ph + 1.5); this.neck.rotation.z = 0.04 * Math.sin(TAU * ph);
      this.head.rotation.x = -0.30 - 0.10 * Math.sin(TAU * ph + 1.9); this.head.rotation.z = 0.04 * Math.sin(TAU * ph + 0.7);
      // 四蹄腾空（旋转跑法：前左 0、前右 0.12、后左 0.52、后右 0.64）
      const offs = [0, 0.12, 0.52, 0.64];
      for (let i = 0; i < 4; i++) {
        const L = this.legs[i], a = TAU * (ph + offs[i]);
        const A = L.front ? 0.95 : 0.9;
        L.up.rotation.x = -0.10 + A * Math.cos(a);
        const bend = 0.16 + (L.front ? 1.0 : 0.86) * smooth(clamp(0.5 + 0.5 * Math.sin(a + 1.0), 0, 1));
        L.lo.rotation.x = bend;
      }
      // 材质同步
      for (const M of [this.mBody, this.mRed]) { M.U.uTime.value = t; M.U.uCut.value = this.cut; M.U.uGlowAmt.value = 0.1 + 0.2 * Math.max(0, Math.sin(TAU * ph)); }
      this.root.updateMatrixWorld(true);
      // 鬃、额发、尾（世界空间笔触带）
      const rb = this.ribbons; rb.begin(t, ctx && ctx.camera ? ctx.camera.position : null); rb.U.uCut.value = this.cut; rb.U.uGlowAmt.value = 0.1;
      const cInkD = [0.05, 0.05, 0.07], cInkM = [0.23, 0.23, 0.27], cPaper = [0.93, 0.90, 0.82];
      const stream = new THREE.Vector3(0, 0.18, -1).applyQuaternion(this.root.quaternion).normalize();
      const upV = new THREE.Vector3(0, 1, 0);
      for (let k = 0; k < 9; k++) {
        const root = this.neck.localToWorld(new THREE.Vector3((k % 2 ? 0.05 : -0.05), 0.26 + k * 0.085, -0.22 - k * 0.012));
        const dir = new THREE.Vector3((k % 2 ? 0.14 : -0.14), 0.26 - k * 0.03, -0.9).applyQuaternion(this.root.quaternion).normalize();
        const side = new THREE.Vector3().crossVectors(dir, upV).normalize();
        rb.strip(root, dir, side, { L: 0.62 + 0.05 * k + 0.12 * (1 - Math.abs(k - 4) / 4), w0: 0.15, w1: 0.02, curl: new THREE.Vector3().copy(stream).multiplyScalar(0.25), waveAmp: 0.22, waveFreq: 1.6, waveSpeed: 7.5, phase: 1 + k * 0.6, twist: 0.7, c0: cInkD, c1: k % 3 === 0 ? cInkM : cPaper, seed: 2 + k, wob: 1 });
      }
      for (let k = 0; k < 3; k++) {
        const root = this.head.localToWorld(new THREE.Vector3((k - 1) * 0.045, 0.19, -0.02));
        const dir = new THREE.Vector3((k - 1) * 0.2, 0.18, 0.5).applyQuaternion(this.head.getWorldQuaternion(this._q)).normalize();
        const side = new THREE.Vector3().crossVectors(dir, upV).normalize();
        rb.strip(root, dir, side, { L: 0.38 + k * 0.04, w0: 0.09, w1: 0.015, curl: new THREE.Vector3(0, -0.1, 0.12).applyQuaternion(this.root.quaternion), waveAmp: 0.16, waveFreq: 1.8, waveSpeed: 8, phase: k, twist: 0.4, c0: cInkD, c1: cInkM, seed: 30 + k, wob: 0.9 });
      }
      for (let k = 0; k < 6; k++) {
        const root = this.body.localToWorld(new THREE.Vector3((k - 2.5) * 0.05, 0.32, -1.44));
        const dir = new THREE.Vector3((k - 2.5) * 0.10, 0.30 + 0.05 * Math.sin(t * 4 + k), -0.92).applyQuaternion(this.root.quaternion).normalize();
        const side = new THREE.Vector3().crossVectors(dir, upV).normalize();
        rb.strip(root, dir, side, { L: 1.55 - Math.abs(k - 2.5) * 0.12, w0: 0.2, w1: 0.025, curl: new THREE.Vector3().copy(stream).multiplyScalar(0.32), waveAmp: 0.42, waveFreq: 1.0, waveSpeed: 6.2, phase: k * 1.1, twist: 1.1, c0: cInkD, c1: k % 2 ? cInkM : cPaper, seed: 10 + k * 1.3, wob: 1 });
      }
      rb.end();
      this.shadow.position.set(this.x + Math.sin(this.yaw) * 0.1, 0.032, this.z + Math.cos(this.yaw) * 0.1);
      this.shadow.material.uniforms.uAlpha.value = 0.24 * (this.cut < 0.5 ? 1 : 0);
      if (fx) {
        this.dustT -= dt; if (this.dustT <= 0 && this.cut < 0.4) {
          this.dustT = 0.055;
          const bx = this.x - Math.sin(this.yaw) * 1.2 + rand(-0.5, 0.5), bz = this.z - Math.cos(this.yaw) * 1.2 + rand(-0.5, 0.5);
          fx.particles.spawn({ x: bx, y: rand(0.2, 0.7), z: bz, vx: -Math.sin(this.yaw) * rand(1, 3) + rand(-1, 1), vy: rand(0.6, 2.2), vz: -Math.cos(this.yaw) * rand(1, 3) + rand(-1, 1), life: rand(0.35, 0.7), size: rand(0.5, 1.3), color: Math.random() < 0.25 ? PAL.red : (Math.random() < 0.4 ? PAL.inkMid : PAL.ink), alpha: 0.62, gravity: 2.5, drag: 1.8 });
          if (Math.random() < 0.5) fx.splat(this.x - Math.sin(this.yaw) * 1.0 + rand(-0.4, 0.4), this.z - Math.cos(this.yaw) * 1.0 + rand(-0.4, 0.4), rand(0.6, 1.1), PAL.ink, 8);
        }
        if (ctx.mist) { this.mistT -= dt; if (this.mistT <= 0 && this.cut < 0.4) { this.mistT = 0.11; ctx.mist.spawn({ x: this.x - Math.sin(this.yaw) * 1.3, y: rand(0.25, 0.6), z: this.z - Math.cos(this.yaw) * 1.3, vx: rand(-0.4, 0.4), vy: rand(0.1, 0.4), vz: rand(-0.4, 0.4), size: rand(1.3, 2.1), life: rand(0.6, 1.1), alpha: rand(0.2, 0.32), grow: 0.6, color: Math.random() < 0.5 ? 0x8d8b87 : 0xb9b2a2, erode: 0.7 }); } }
      }
    }
  }
  class InkHorsePool {
    constructor(scene, n) { this.slots = []; for (let i = 0; i < (n || 3); i++) this.slots.push(new InkHorse(scene)); }
    spawn(o) { let s = this.slots.find(h => !h.active) || this.slots[0]; for (const h of this.slots) if (h.active && h.t > s.t) s = h; s.start(o); return s; }
    update(dt, ctx) { for (const h of this.slots) if (h.active) h.update(dt, ctx); }
    stop() { for (const h of this.slots) h.stop(); }
  }

  // ============ 神兽总池（WorldFX 持有）：龙 / 凤 / 马群 / 墨云 ============
  class BeastPool {
    constructor(scene, camera, fx) {
      this.scene = scene; this.camera = camera; this.fx = fx;
      this.dragon = new InkDragonBeast(scene);
      this.phoenix = new InkPhoenix(scene);
      this.horses = new InkHorsePool(scene, 3);
      this.mist = new MistPool(scene, 60);
    }
    update(dt, ctx) {
      const c = ctx || {};
      c.camera = this.camera; c.fx = this.fx; c.mist = this.mist;
      this.dragon.update(dt, c); this.phoenix.update(dt, c); this.horses.update(dt, c);
      this.mist.update(dt, c.time || 0);
    }
    cast(heroId, p, camYaw) {
      const yaw = camYaw !== undefined ? camYaw : 0;
      if (heroId === 'qingfeng') { this.phoenix.start({ x: p.x, z: p.z, th0: yaw + 0.6 }); }
      else if (heroId === 'tiebi') { /* 马群由大招时间轴逐匹 spawn */ }
      else { this.dragon.start({ x: p.x, z: p.z, yaw, mode: 'rise' }); }
    }
    stop() { this.dragon.stop(); this.phoenix.stop(); this.horses.stop(); }
    clear() { this.stop(); this.mist.clear(); }
  }


  // ============ 刀锋拖尾（剑尖世界坐标采样的动态墨带） ============
  class BladeTrail {
    constructor(scene, maxPts) {
      this.max = maxPts || 16; this.n = 0; this.life = 0.16;
      const V = this.max * 2;
      this.pos = new Float32Array(V * 3); this.col = new Float32Array(V * 3); this.core = new Float32Array(V * 3);
      this.aU = new Float32Array(V); this.aA = new Float32Array(V); this.aW = new Float32Array(V);
      const idx = []; for (let i = 0; i < this.max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new THREE.BufferGeometry();
      this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
      this.aColA = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
      this.aCoreA = new THREE.BufferAttribute(this.core, 3).setUsage(THREE.DynamicDrawUsage);
      this.aUA = new THREE.BufferAttribute(this.aU, 1).setUsage(THREE.DynamicDrawUsage);
      this.aAA = new THREE.BufferAttribute(this.aA, 1).setUsage(THREE.DynamicDrawUsage);
      this.aWA = new THREE.BufferAttribute(this.aW, 1).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', this.aPos); g.setAttribute('aCol', this.aColA); g.setAttribute('aCore', this.aCoreA);
      g.setAttribute('aU', this.aUA); g.setAttribute('aA', this.aAA); g.setAttribute('aW', this.aWA);
      g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); g.setDrawRange(0, 0);
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
        vertexShader: "attribute vec3 aCol; attribute vec3 aCore; attribute float aU; attribute float aA; attribute float aW; varying vec3 vCol; varying vec3 vCore; varying float vU; varying float vA; varying float vW;\n          void main(){ vCol=aCol; vCore=aCore; vU=aU; vA=aA; vW=aW; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader: "varying vec3 vCol; varying vec3 vCore; varying float vU; varying float vA; varying float vW;\n          void main(){ if(vA<0.01) discard; float edge=smoothstep(0.0,0.30,vU)*(1.0-smoothstep(0.5,1.0,vU)); float core=smoothstep(0.34,0.5,vU)*(1.0-smoothstep(0.5,0.66,vU)); vec3 c=mix(vCol,vCore,core*0.9); gl_FragColor=vec4(c, clamp(edge*vA*0.9,0.0,1.0)); }",
      });
      this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; scene.add(this.mesh);
      this.geo = g; this._pts = []; for (let i = 0; i < this.max; i++) this._pts.push({ x: 0, y: 0, z: 0, age: 0, col: [0.1, 0.1, 0.13], core: [1, 1, 1], w: 1 });
    }
    reset() { this.n = 0; this.geo.setDrawRange(0, 0); this.mesh.visible = false; }
    push(x, y, z, col, core, wMul) {
      const pts = this._pts, max = this.max;
      if (this.n > 0) { const p0 = pts[this.n - 1]; if (Math.hypot(x - p0.x, y - p0.y, z - p0.z) < 0.04 && p0.age < 0.03) { p0.x = x; p0.y = y; p0.z = z; return; } }
      if (this.n < max) this.n++;
      else { for (let i = 0; i < max - 1; i++) { const a = pts[i], b = pts[i + 1]; a.x = b.x; a.y = b.y; a.z = b.z; a.age = b.age; a.col = b.col; a.core = b.core; a.w = b.w; } }
      const p = pts[this.n - 1]; p.x = x; p.y = y; p.z = z; p.age = 0; p.col = col; p.core = core; p.w = wMul || 1;
    }
    update(dt, camera) {
      if (this.n < 2) { this.geo.setDrawRange(0, 0); this.mesh.visible = false; return; }
      const pts = this._pts; for (let i = 0; i < this.n; i++) pts[i].age += dt;
      while (this.n > 1 && pts[0].age > this.life) { for (let i = 0; i < this.n - 1; i++) { const a = pts[i], b = pts[i + 1]; a.x = b.x; a.y = b.y; a.z = b.z; a.age = b.age; a.col = b.col; a.core = b.core; a.w = b.w; } this.n--; }
      const e = camera.matrixWorld.elements, rx = e[0], ry = e[1], rz = e[2];
      const pos = this.pos, col = this.col, core = this.core, aU = this.aU, aA = this.aA, aW = this.aW;
      for (let i = 0; i < this.n; i++) {
        const p = pts[this.n - 1 - i], u = i / (this.n - 1), k = Math.max(0, 1 - p.age / this.life);
        const w = (0.05 + 0.22 * (1 - Math.abs(u - 0.32) * 1.15)) * (p.w || 1) * (0.35 + 0.65 * k);
        const i0 = i * 2, i1 = i0 + 1;
        pos[i0 * 3] = p.x - rx * w; pos[i0 * 3 + 1] = p.y - ry * w; pos[i0 * 3 + 2] = p.z - rz * w;
        pos[i1 * 3] = p.x + rx * w; pos[i1 * 3 + 1] = p.y + ry * w; pos[i1 * 3 + 2] = p.z + rz * w;
        for (const ii of [i0, i1]) { col[ii * 3] = p.col[0]; col[ii * 3 + 1] = p.col[1]; col[ii * 3 + 2] = p.col[2]; core[ii * 3] = p.core[0]; core[ii * 3 + 1] = p.core[1]; core[ii * 3 + 2] = p.core[2]; aU[ii] = u; aA[ii] = k * k; aW[ii] = p.w || 1; }
      }
      this.geo.setDrawRange(0, (this.n - 1) * 6);
      this.aPos.needsUpdate = true; this.aColA.needsUpdate = true; this.aCoreA.needsUpdate = true; this.aUA.needsUpdate = true; this.aAA.needsUpdate = true; this.aWA.needsUpdate = true;
      this.mesh.visible = true;
    }
  }

  window.InkBeasts = {
    InkDragonBeast, InkPhoenix, InkHorse, InkHorsePool, BeastPool, MistPool, RibbonBatch, BladeTrail,
    washMat, mergeParts, makeGroundShadow, TG,
  };
})();