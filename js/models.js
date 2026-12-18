/* 墨江湖 · 笔墨模型：主角与群妖（全部由基础几何体搭成的水墨剪影） */
(function () {
  const PAL = InkFX.PAL;
  const toon = InkFX.createToon;

  const G = {
    sph: new THREE.SphereGeometry(1, 14, 10),
    box: new THREE.BoxGeometry(1, 1, 1),
    cone: new THREE.ConeGeometry(1, 1, 12),
    cone4: new THREE.ConeGeometry(1, 1, 4),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
    cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
    torus: new THREE.TorusGeometry(1, 0.12, 6, 22),
    plane: new THREE.PlaneGeometry(1, 1),
    circle: new THREE.CircleGeometry(1, 28),
    ring: new THREE.RingGeometry(0.86, 1.0, 32),
  };
  const cylGeo = (rt, rb, h, seg) => new THREE.CylinderGeometry(rt, rb, h, seg || 12);
  const capGeo = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12);
  const torusFlat = (r, t, seg) => { const g = new THREE.TorusGeometry(r, t, 6, seg || 26); g.rotateX(Math.PI / 2); return g; };

  // ---------------- 材质 ----------------
  const M = {};
  M.ink = toon(0x1e1e23, { shadeHex: 0x070709, rim: 0x77767e, rimAmt: 0.5 });
  M.ink2 = toon(0x32323a, { shadeHex: 0x0e0e12, rim: 0x93919a, rimAmt: 0.42 });
  M.inkSoft = toon(0x4d4d56, { shadeHex: 0x1c1c21, rim: 0xa5a3a2, rimAmt: 0.38 });
  M.inkWash = toon(0x6c6b70, { shadeHex: 0x2c2c31, rim: 0xbdb9b2, rimAmt: 0.3 });
  M.paper = toon(0xe9e2d0, { shadeHex: 0xa39c8b, rim: 0xfffbf0, rimAmt: 0.5 });
  M.paperDim = toon(0xcbc4b2, { shadeHex: 0x8b8578, rim: 0xf2ebda, rimAmt: 0.4 });
  M.steel = toon(0xdcd8cc, { shadeHex: 0x6f6e76, rim: 0xffffff, rimAmt: 0.75 });
  M.red = toon(0xb0392a, { shadeHex: 0x56150e, rim: 0xe9876a, rimAmt: 0.5 });
  M.redDeep = toon(0x7a2418, { shadeHex: 0x330c08, rim: 0xc95a42, rimAmt: 0.4 });
  M.glow = new THREE.MeshBasicMaterial({ color: 0xe2523c });
  M.glowSoft = new THREE.MeshBasicMaterial({ color: 0xc74532, transparent: true, opacity: 0.55, depthWrite: false });
  M.shadow = new THREE.MeshBasicMaterial({ color: 0x17171b, transparent: true, opacity: 0.2, depthWrite: false });
  M.ribbonWhite = null;

  function part(parent, geo, mat, px, py, pz, sx, sy, sz, rx, ry, rz) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px || 0, py || 0, pz || 0);
    m.scale.set(sx !== undefined ? sx : 1, sy !== undefined ? sy : (sx !== undefined ? sx : 1), sz !== undefined ? sz : (sx !== undefined ? sx : 1));
    if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
    parent.add(m);
    return m;
  }

  // ---------------- 飘带（顶点波动的水墨布条） ----------------
  const ribbons = [];
  function makeRibbon(o) {
    const len = o.length || 1.8, wid = o.width || 0.26, seg = 14;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, w = (wid / 2) * (1 - 0.3 * t);
      pos.push(-w, 0, -t * len, w, 0, -t * len); uv.push(0, t, 1, t);
      if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uColor: { value: new THREE.Color(o.color !== undefined ? o.color : PAL.red) },
        uTip: { value: new THREE.Color(o.tip !== undefined ? o.tip : PAL.redDeep) },
        uAmp: { value: o.amp !== undefined ? o.amp : 0.22 }, uSpeed: { value: o.speed || 5.0 },
        uPhase: { value: Math.random() * 10 }, uDroop: { value: o.droop !== undefined ? o.droop : 0.25 },
        uLen: { value: len },
      },
      vertexShader: `
        uniform float uTime,uAmp,uSpeed,uPhase,uDroop; varying vec2 vUv;
        void main(){
          vUv = uv; float t = uv.y;
          vec3 p = position;
          p.y += sin(t * 6.0 - uTime * uSpeed + uPhase) * uAmp * t;
          p.x += sin(t * 4.2 - uTime * uSpeed * 0.63 + uPhase * 1.7) * uAmp * 0.65 * t;
          p.y -= t * t * uDroop;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: InkFX.GLSL_NOISE + `
        uniform vec3 uColor,uTip; uniform float uPhase; varying vec2 vUv;
        void main(){
          float n = fbm(vec2(vUv.x * 4.0 + uPhase, vUv.y * 8.0 - uPhase));
          if(vUv.y + (n - 0.5) * 0.22 > 0.94) discard;
          vec3 c = mix(uColor, uTip, smoothstep(0.25, 1.0, vUv.y));
          c *= 0.82 + 0.2 * sin(vUv.x * 3.14159);
          c *= 0.92 + 0.16 * n;
          gl_FragColor = vec4(c, 1.0);
        }`,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    if (o.pos) mesh.position.set(o.pos[0], o.pos[1], o.pos[2]);
    if (o.rot) mesh.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
    ribbons.push(mat);
    return mesh;
  }
  function updateRibbons(t) { for (let i = 0; i < ribbons.length; i++) ribbons[i].uniforms.uTime.value = t; }

  // ---------------- 假影（圆形墨影） ----------------
  function createShadow(r) {
    const m = new THREE.Mesh(G.circle, M.shadow);
    m.rotation.x = -Math.PI / 2; m.scale.setScalar(r || 1); m.position.y = 0.026; m.renderOrder = 1;
    return m;
  }

  // ---------------- 墨瞳 ----------------
  function eyes(parent, x, y, z, r, gap) {
    part(parent, G.sph, M.glow, -(gap || 0.1), y, z, r, r * 1.15, r * 0.6);
    part(parent, G.sph, M.glow, (gap || 0.1), y, z, r, r * 1.15, r * 0.6);
  }

  // ================= 主角：无名剑客 =================
  function createPlayer() {
    const group = new THREE.Group();
    const visual = new THREE.Group(); group.add(visual);

    // 袍身
    part(visual, cylGeo(0.30, 0.60, 1.22, 12), M.ink, 0, 0.86, 0);
    part(visual, G.sph, M.ink, 0, 0.36, 0, 0.56, 0.34, 0.56);           // 下摆墨晕
    part(visual, cylGeo(0.29, 0.34, 0.5, 10), M.ink2, 0, 1.44, 0);       // 上身
    // 纸白交领
    part(visual, G.box, M.paper, 0.095, 1.50, 0.265, 0.085, 0.36, 0.035, 0, 0, -0.42);
    part(visual, G.box, M.paper, -0.095, 1.50, 0.265, 0.085, 0.36, 0.035, 0, 0, 0.42);
    part(visual, G.box, M.ink2, 0, 1.28, 0.30, 0.05, 0.24, 0.03, 0, 0, 0.0);
    // 朱红腰带
    part(visual, cylGeo(0.375, 0.41, 0.15, 12), M.red, 0, 1.14, 0);
    part(visual, G.sph, M.red, 0.29, 1.11, 0.27, 0.12, 0.11, 0.1);
    // 头
    part(visual, G.sph, M.paper, 0, 1.85, 0.015, 0.225, 0.25, 0.225);
    part(visual, G.sph, M.ink, 0, 1.90, -0.055, 0.24, 0.245, 0.22);
    part(visual, G.sph, M.ink, -0.085, 1.865, 0.205, 0.03, 0.035, 0.025);
    part(visual, G.sph, M.ink, 0.085, 1.865, 0.205, 0.03, 0.035, 0.025);
    // 斗笠
    part(visual, G.cone, M.ink, 0, 2.20, 0, 0.82, 0.38, 0.82);
    part(visual, torusFlat(0.80, 0.03, 30), M.ink2, 0, 2.015, 0);
    part(visual, torusFlat(0.48, 0.022, 24), M.ink2, 0, 2.085, 0);
    part(visual, G.sph, M.ink2, 0, 2.40, 0, 0.07, 0.08, 0.07);
    // 红缨（笠顶一点朱砂）
    part(visual, G.cone, M.red, 0, 2.47, -0.02, 0.035, 0.16, 0.035, -0.35, 0, 0);

    // 手臂
    const armR = new THREE.Group(); armR.position.set(0.38, 1.60, 0); visual.add(armR);
    part(armR, G.sph, M.ink2, 0.02, 0, 0, 0.17, 0.17, 0.17);
    part(armR, cylGeo(0.115, 0.175, 0.64, 8), M.ink, 0, -0.32, 0);
    part(armR, G.sph, M.ink, 0, -0.64, 0, 0.15, 0.14, 0.15);
    // 砚心剑
    const sword = new THREE.Group(); sword.position.set(0, -0.64, 0); armR.add(sword);
    part(sword, G.box, M.ink2, 0, -0.05, 0, 0.30, 0.065, 0.10);
    part(sword, G.cyl8, M.redDeep, 0, 0.11, 0, 0.045, 0.30, 0.045);
    part(sword, G.sph, M.red, 0, 0.28, 0, 0.06, 0.06, 0.06);
    part(sword, G.box, M.steel, 0, -0.78, 0, 0.088, 1.36, 0.034);
    part(sword, G.box, M.ink2, 0, -0.78, 0.022, 0.022, 1.30, 0.02);
    part(sword, G.cone4, M.steel, 0, -1.55, 0, 0.062, 0.2, 0.03, Math.PI, 0, 0);
    armR.rotation.set(-0.18, 0, 0.20);

    const armL = new THREE.Group(); armL.position.set(-0.38, 1.60, 0); visual.add(armL);
    part(armL, G.sph, M.ink2, -0.02, 0, 0, 0.17, 0.17, 0.17);
    part(armL, cylGeo(0.115, 0.175, 0.64, 8), M.ink, 0, -0.32, 0);
    part(armL, G.sph, M.ink, 0, -0.64, 0, 0.15, 0.14, 0.15);
    armL.rotation.set(0.06, 0, -0.20);

    // 飘带
    const scarf1 = makeRibbon({ length: 2.0, width: 0.28, color: PAL.red, tip: PAL.redDeep, droop: 0.1, amp: 0.3, speed: 5.4, pos: [0.04, 1.60, -0.2], rot: [0.12, 0.62, 0] });
    visual.add(scarf1);
    const scarf2 = makeRibbon({ length: 1.45, width: 0.16, color: PAL.red, tip: 0x8e2d20, droop: 0.04, amp: 0.24, speed: 6.2, pos: [0.24, 1.13, -0.2], rot: [0.05, -0.45, 0] });
    visual.add(scarf2);
    part(visual, G.sph, M.paper, 0, 1.62, -0.22, 0.13, 0.05, 0.10); // 领后白结

    return { group, visual, armR, armL, sword, scarf1, scarf2, radius: 0.58, height: 2.3 };
  }

  // ================= 墨狼 =================
  function createWolf() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    const bodyGeo = capGeo(0.3, 0.72); bodyGeo.rotateX(Math.PI / 2);
    part(visual, bodyGeo, M.ink, 0, 0.86, 0);
    part(visual, G.sph, M.ink, 0, 0.9, 0.3, 0.36, 0.38, 0.36);
    part(visual, G.sph, M.ink, 0, 0.86, -0.38, 0.33, 0.37, 0.4);
    // 颈毛（纸白一抹）
    part(visual, G.sph, M.ink2, 0, 1.08, 0.42, 0.28, 0.22, 0.22);
    // 头
    const head = new THREE.Group(); head.position.set(0, 1.02, 0.62); visual.add(head);
    part(head, G.sph, M.ink, 0, 0, 0, 0.27, 0.25, 0.29);
    part(head, G.cone, M.ink2, 0, -0.05, 0.3, 0.15, 0.4, 0.14, Math.PI / 2, 0, 0);
    part(head, G.sph, M.ink2, 0, 0.02, 0.44, 0.055, 0.05, 0.055); // 鼻
    part(head, G.cone4, M.ink, -0.16, 0.24, -0.04, 0.085, 0.26, 0.06, -0.12, 0, 0.28);
    part(head, G.cone4, M.ink, 0.16, 0.24, -0.04, 0.085, 0.26, 0.06, -0.12, 0, -0.28);
    part(head, G.sph, M.glow, -0.125, 0.065, 0.225, 0.045, 0.05, 0.03);
    part(head, G.sph, M.glow, 0.125, 0.065, 0.225, 0.045, 0.05, 0.03);
    // 獠牙
    part(head, G.cone4, M.paper, -0.055, -0.12, 0.315, 0.02, 0.09, 0.02, Math.PI, 0, 0);
    part(head, G.cone4, M.paper, 0.055, -0.12, 0.315, 0.02, 0.09, 0.02, Math.PI, 0, 0);
    // 朱红颈带
    part(visual, torusFlat(0.27, 0.028, 16), M.red, 0, 1.02, 0.4, 1, 1, 1, 0.5, 0, 0);
    // 四肢
    const legs = [];
    const legPos = [[-0.2, 0.38], [0.2, 0.38], [-0.2, -0.36], [0.2, -0.36]];
    for (const [lx, lz] of legPos) {
      const pv = new THREE.Group(); pv.position.set(lx, 0.66, lz); visual.add(pv);
      part(pv, G.box, M.ink2, 0, -0.3, 0, 0.13, 0.62, 0.15);
      part(pv, G.box, M.ink, 0, -0.62, 0.05, 0.16, 0.1, 0.24);
      legs.push(pv);
    }
    // 尾
    const tail = new THREE.Group(); tail.position.set(0, 1.0, -0.68); visual.add(tail);
    part(tail, G.cone, M.ink, 0, 0.25, -0.25, 0.13, 0.8, 0.13, -2.25, 0, 0);
    return { group, visual, head, legs, tail, radius: 0.7, height: 1.3, type: 'wolf' };
  }

  // ================= 墨傀（持剑纸面傀儡） =================
  function createPuppet() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    part(visual, cylGeo(0.22, 0.52, 1.38, 10), M.ink, 0, 0.72, 0);
    part(visual, G.sph, M.ink, 0, 0.16, 0, 0.5, 0.2, 0.5);
    part(visual, G.sph, M.ink2, 0, 1.48, 0, 0.34, 0.2, 0.28);
    part(visual, G.sph, M.red, 0, 1.08, 0, 0.3, 0.085, 0.27); // 腰带
    const ribbonT = makeRibbon({ length: 1.3, width: 0.2, color: 0x2c2c33, tip: 0x101014, droop: 0.1, amp: 0.16, speed: 4.2, pos: [0, 1.08, -0.26] });
    visual.add(ribbonT);
    // 头 + 纸面
    const head = new THREE.Group(); head.position.set(0, 1.86, 0); visual.add(head);
    part(head, G.sph, M.paper, 0, 0, 0.03, 0.255, 0.31, 0.2);
    part(head, G.sph, M.ink, 0, 0.08, -0.08, 0.27, 0.28, 0.22);
    part(head, G.sph, M.ink, 0, 0.38, -0.05, 0.09, 0.11, 0.09);
    eyes(head, 0, 0.03, 0.21, 0.038, 0.095);
    part(head, G.box, M.redDeep, 0, -0.12, 0.222, 0.035, 0.16, 0.02); // 朱砂裂痕
    part(head, G.box, M.ink, 0, -0.245, 0.17, 0.14, 0.025, 0.02);
    // 胸前符纸
    part(visual, G.box, M.paper, 0, 1.34, 0.29, 0.2, 0.42, 0.025, 0.08, 0, 0.04);
    part(visual, G.box, M.red, 0, 1.38, 0.31, 0.1, 0.1, 0.02, 0.08, 0, 0.04);
    // 右臂执剑
    const armR = new THREE.Group(); armR.position.set(0.34, 1.55, 0); visual.add(armR);
    part(armR, G.sph, M.ink2, 0, 0, 0, 0.16, 0.16, 0.16);
    part(armR, cylGeo(0.1, 0.17, 0.62, 8), M.ink, 0, -0.31, 0);
    part(armR, G.sph, M.ink, 0, -0.62, 0, 0.13, 0.13, 0.13);
    const sword = new THREE.Group(); sword.position.set(0, -0.62, 0); armR.add(sword);
    part(sword, G.box, M.ink2, 0, -0.04, 0, 0.26, 0.06, 0.09);
    part(sword, G.cyl8, M.ink2, 0, 0.1, 0, 0.04, 0.3, 0.04);
    part(sword, G.box, M.steel, 0, -0.86, 0, 0.075, 1.55, 0.03);
    part(sword, G.box, M.redDeep, 0, -0.86, 0.02, 0.022, 1.45, 0.018);
    armR.rotation.set(-0.15, 0, 0.18);
    // 左臂
    const armL = new THREE.Group(); armL.position.set(-0.34, 1.55, 0); visual.add(armL);
    part(armL, G.sph, M.ink2, 0, 0, 0, 0.16, 0.16, 0.16);
    part(armL, cylGeo(0.1, 0.17, 0.62, 8), M.ink, 0, -0.31, 0);
    part(armL, G.sph, M.ink, 0, -0.62, 0, 0.13, 0.13, 0.13);
    armL.rotation.set(0.1, 0, -0.2);
    return { group, visual, head, armR, armL, sword, radius: 0.78, height: 2.25, type: 'puppet' };
  }

  // ================= 墨鸦 =================
  function createCrow() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    part(visual, G.sph, M.ink, 0, 0, 0, 0.4, 0.36, 0.62);
    part(visual, G.sph, M.ink2, 0, 0.1, 0.34, 0.32, 0.3, 0.32);
    const head = new THREE.Group(); head.position.set(0, 0.2, 0.52); visual.add(head);
    part(head, G.sph, M.ink, 0, 0, 0, 0.22, 0.22, 0.24);
    part(head, G.cone, M.ink2, 0, -0.03, 0.32, 0.09, 0.36, 0.09, Math.PI / 2, 0, 0);
    part(head, G.sph, M.glow, -0.1, 0.05, 0.17, 0.04, 0.045, 0.03);
    part(head, G.sph, M.glow, 0.1, 0.05, 0.17, 0.04, 0.045, 0.03);
    part(head, G.cone4, M.ink, -0.1, 0.2, -0.02, 0.06, 0.2, 0.05, -0.3, 0, 0.3);
    // 双翼
    const wingL = new THREE.Group(); wingL.position.set(-0.3, 0.1, 0.05); visual.add(wingL);
    part(wingL, G.box, M.ink, -0.48, 0, -0.02, 0.98, 0.055, 0.52, 0, -0.12, 0);
    part(wingL, G.box, M.ink2, -0.98, 0, -0.14, 0.5, 0.04, 0.36, 0, -0.3, 0);
    part(wingL, G.cone4, M.ink, -1.22, 0, -0.3, 0.12, 0.5, 0.04, Math.PI / 2, 0.3, 0);
    const wingR = new THREE.Group(); wingR.position.set(0.3, 0.1, 0.05); visual.add(wingR);
    part(wingR, G.box, M.ink, 0.48, 0, -0.02, 0.98, 0.055, 0.52, 0, 0.12, 0);
    part(wingR, G.box, M.ink2, 0.98, 0, -0.14, 0.5, 0.04, 0.36, 0, 0.3, 0);
    part(wingR, G.cone4, M.ink, 1.22, 0, -0.3, 0.12, 0.5, 0.04, Math.PI / 2, -0.3, 0);
    // 尾羽
    const tail = new THREE.Group(); tail.position.set(0, 0.0, -0.5); visual.add(tail);
    part(tail, G.cone, M.ink2, 0, 0, -0.3, 0.2, 0.7, 0.06, -2.2, 0, 0);
    part(tail, G.cone, M.ink, -0.16, 0, -0.25, 0.12, 0.55, 0.05, -2.3, 0, 0.35);
    part(tail, G.cone, M.ink, 0.16, 0, -0.25, 0.12, 0.55, 0.05, -2.3, 0, -0.35);
    // 朱红足带
    const ribbonC = makeRibbon({ length: 1.0, width: 0.13, color: PAL.red, tip: PAL.redDeep, droop: 0.55, amp: 0.18, speed: 6.0, pos: [0, -0.12, -0.3] });
    visual.add(ribbonC);
    return { group, visual, head, wingL, wingR, tail, radius: 0.66, height: 1.2, type: 'crow' };
  }

  // ================= 墨傀力士 =================
  function createBrute() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    part(visual, cylGeo(0.62, 0.8, 1.55, 10), M.ink2, 0, 1.42, 0);
    part(visual, G.sph, M.ink, 0, 0.85, 0, 0.78, 0.5, 0.66);
    part(visual, G.sph, M.ink2, 0, 2.08, 0, 0.86, 0.32, 0.62); // 肩甲
    part(visual, G.sph, M.ink, -0.82, 2.02, 0, 0.5, 0.42, 0.5);
    part(visual, G.sph, M.ink, 0.82, 2.02, 0, 0.5, 0.42, 0.5);
    part(visual, torusFlat(0.66, 0.07, 20), M.red, 0, 1.24, 0, 0.9, 0.9, 0.9);
    // 腿
    part(visual, cylGeo(0.25, 0.3, 0.7, 8), M.ink, -0.38, 0.36, 0);
    part(visual, cylGeo(0.25, 0.3, 0.7, 8), M.ink, 0.38, 0.36, 0);
    part(visual, G.box, M.ink2, -0.38, 0.06, 0.1, 0.36, 0.14, 0.52);
    part(visual, G.box, M.ink2, 0.38, 0.06, 0.1, 0.36, 0.14, 0.52);
    // 头
    const head = new THREE.Group(); head.position.set(0, 2.56, 0.05); visual.add(head);
    part(head, G.sph, M.paper, 0, 0, 0.02, 0.3, 0.32, 0.25);
    part(head, G.sph, M.ink, 0, 0.1, -0.08, 0.32, 0.28, 0.25);
    part(head, G.cone, M.redDeep, -0.24, 0.32, 0, 0.08, 0.42, 0.08, 0, 0, 0.55);
    part(head, G.cone, M.redDeep, 0.24, 0.32, 0, 0.08, 0.42, 0.08, 0, 0, -0.55);
    eyes(head, 0, 0.02, 0.23, 0.05, 0.11);
    part(head, G.box, M.ink, 0, -0.16, 0.2, 0.16, 0.03, 0.03);
    // 双臂
    const armL = new THREE.Group(); armL.position.set(-0.88, 2.0, 0); visual.add(armL);
    part(armL, cylGeo(0.24, 0.3, 1.25, 8), M.ink, 0, -0.62, 0);
    part(armL, G.sph, M.ink2, 0, -1.32, 0, 0.4, 0.38, 0.4);
    part(armL, torusFlat(0.3, 0.05, 14), M.red, 0, -1.06, 0);
    const armR = new THREE.Group(); armR.position.set(0.88, 2.0, 0); visual.add(armR);
    part(armR, cylGeo(0.24, 0.3, 1.25, 8), M.ink, 0, -0.62, 0);
    part(armR, G.sph, M.ink2, 0, -1.32, 0, 0.4, 0.38, 0.4);
    part(armR, torusFlat(0.3, 0.05, 14), M.red, 0, -1.06, 0);
    armL.rotation.set(-0.25, 0, -0.12); armR.rotation.set(-0.25, 0, 0.12);
    return { group, visual, head, armL, armR, radius: 1.15, height: 3.0, type: 'brute' };
  }

  // ---------------- 墨色剪影（残影用） ----------------
  function makeSilhouette(visual, opacity) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x17171b, transparent: true, opacity: opacity !== undefined ? opacity : 0.5, depthWrite: false, side: THREE.DoubleSide });
    const g = visual.clone(true);
    g.traverse(o => { if (o.isMesh) { o.material = mat; o.renderOrder = 4; } });
    return { group: g, mat };
  }

  // ================= 青锋 · 剑姬 =================
  function createQingfeng() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    // 纸白衬裙 + 墨袍
    part(visual, cylGeo(0.48, 0.6, 0.62, 12), M.paper, 0, 0.4, 0);
    part(visual, cylGeo(0.23, 0.5, 1.16, 12), M.ink, 0, 0.92, 0);
    part(visual, G.sph, M.ink, 0, 0.34, 0, 0.56, 0.26, 0.56);
    part(visual, cylGeo(0.24, 0.29, 0.52, 10), M.ink2, 0, 1.46, 0);
    // 交领与前襟留白
    part(visual, G.box, M.paper, 0.08, 1.5, 0.265, 0.075, 0.36, 0.03, 0, 0, -0.42);
    part(visual, G.box, M.paper, -0.08, 1.5, 0.265, 0.075, 0.36, 0.03, 0, 0, 0.42);
    part(visual, G.box, M.paper, 0, 0.86, 0.43, 0.09, 0.62, 0.03, 0.1, 0, 0);
    // 朱红束腰 + 细带
    part(visual, cylGeo(0.31, 0.35, 0.14, 12), M.red, 0, 1.14, 0);
    part(visual, G.sph, M.red, 0.25, 1.11, 0.23, 0.1, 0.1, 0.09);
    // 头
    part(visual, G.sph, M.paper, 0, 1.84, 0.015, 0.205, 0.23, 0.205);
    part(visual, G.sph, M.ink, 0, 1.89, -0.05, 0.225, 0.235, 0.215);
    part(visual, G.sph, M.ink, -0.16, 1.76, -0.01, 0.065, 0.2, 0.11);
    part(visual, G.sph, M.ink, 0.16, 1.76, -0.01, 0.065, 0.2, 0.11);
    part(visual, G.sph, M.ink, -0.078, 1.855, 0.19, 0.027, 0.034, 0.022);
    part(visual, G.sph, M.ink, 0.078, 1.855, 0.19, 0.027, 0.034, 0.022);
    part(visual, G.box, M.red, 0, 1.93, 0.19, 0.035, 0.07, 0.02);            // 朱砂花钿
    // 高马尾 + 发饰
    part(visual, G.sph, M.ink, 0, 2.1, -0.15, 0.125, 0.13, 0.125);
    part(visual, G.cone, M.ink, -0.09, 2.07, -0.2, 0.06, 0.24, 0.06, -0.8, 0, 0.5);
    part(visual, G.cone, M.red, 0.13, 2.1, -0.12, 0.03, 0.26, 0.03, -0.4, 0, -1.0); // 朱簪
    part(visual, G.cone, M.red, -0.1, 2.13, -0.12, 0.028, 0.24, 0.028, -0.4, 0, 1.05);
    visual.add(makeRibbon({ length: 2.25, width: 0.16, color: PAL.red, tip: PAL.redDeep, droop: 0.08, amp: 0.34, speed: 6.2, pos: [0, 2.08, -0.2], rot: [0.14, 0.2, 0] }));
    visual.add(makeRibbon({ length: 1.75, width: 0.2, color: PAL.red, tip: 0x8e2d20, droop: 0.06, amp: 0.3, speed: 5.6, pos: [-0.27, 1.56, -0.15], rot: [0.1, 0.62, 0] }));
    visual.add(makeRibbon({ length: 1.6, width: 0.18, color: PAL.paperLight, tip: PAL.paperDark, droop: 0.08, amp: 0.28, speed: 5.8, pos: [0.22, 1.12, -0.2], rot: [0.08, -0.55, 0] }));
    // 手臂
    const armR = new THREE.Group(); armR.position.set(0.32, 1.58, 0); visual.add(armR);
    part(armR, G.sph, M.ink2, 0.015, 0, 0, 0.145, 0.145, 0.145);
    part(armR, cylGeo(0.085, 0.145, 0.62, 8), M.ink, 0, -0.31, 0);
    part(armR, G.sph, M.paper, 0, -0.63, 0, 0.115, 0.11, 0.115);
    const sword = new THREE.Group(); sword.position.set(0, -0.63, 0); armR.add(sword);
    part(sword, G.box, M.red, 0, -0.045, 0, 0.26, 0.05, 0.085);
    part(sword, G.cyl8, M.ink2, 0, 0.1, 0, 0.038, 0.28, 0.038);
    part(sword, G.sph, M.red, 0, 0.26, 0, 0.055, 0.055, 0.055);
    part(sword, G.box, M.steel, 0, -0.8, 0, 0.064, 1.42, 0.028);
    part(sword, G.box, M.red, 0, -0.8, 0.018, 0.02, 1.32, 0.018);
    part(sword, G.cone4, M.steel, 0, -1.6, 0, 0.048, 0.2, 0.026, Math.PI, 0, 0);
    armR.rotation.set(-0.18, 0, 0.2);
    const armL = new THREE.Group(); armL.position.set(-0.32, 1.58, 0); visual.add(armL);
    part(armL, G.sph, M.ink2, -0.015, 0, 0, 0.145, 0.145, 0.145);
    part(armL, cylGeo(0.085, 0.145, 0.62, 8), M.ink, 0, -0.31, 0);
    part(armL, G.sph, M.paper, 0, -0.63, 0, 0.115, 0.11, 0.115);
    armL.rotation.set(0.06, 0, -0.2);
    // 腰间短匕
    part(visual, G.box, M.ink2, -0.3, 0.98, 0.2, 0.05, 0.44, 0.045, 0.3, 0, 0.5);
    part(visual, G.sph, M.red, -0.38, 1.17, 0.22, 0.06, 0.06, 0.05);
    visual.scale.setScalar(0.98);
    return { group, visual, armR, armL, sword, radius: 0.54, height: 2.2 };
  }

  // ================= 铁笔 · 刀客 =================
  function createTiebi() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    part(visual, cylGeo(0.4, 0.68, 1.22, 12), M.ink, 0, 0.88, 0);
    part(visual, G.sph, M.ink, 0, 0.36, 0, 0.66, 0.36, 0.66);
    part(visual, cylGeo(0.4, 0.42, 0.52, 10), M.ink2, 0, 1.48, 0);
    part(visual, G.sph, M.ink2, -0.46, 1.66, 0, 0.26, 0.21, 0.27);
    part(visual, G.sph, M.ink2, 0.46, 1.66, 0, 0.26, 0.21, 0.27);
    // 纸白交领与护心符
    part(visual, G.box, M.paper, 0.12, 1.52, 0.365, 0.1, 0.4, 0.035, 0, 0, -0.4);
    part(visual, G.box, M.paper, -0.12, 1.52, 0.365, 0.1, 0.4, 0.035, 0, 0, 0.4);
    part(visual, G.box, M.paper, 0, 1.28, 0.42, 0.26, 0.3, 0.03);
    part(visual, G.box, M.red, 0, 1.3, 0.44, 0.14, 0.12, 0.02);
    part(visual, G.box, M.red, 0.02, 1.22, 0.44, 0.05, 0.2, 0.02);
    // 朱红腰带
    part(visual, cylGeo(0.44, 0.47, 0.16, 12), M.red, 0, 1.12, 0);
    part(visual, G.sph, M.red, 0.34, 1.1, 0.31, 0.14, 0.12, 0.1);
    // 头
    part(visual, G.sph, M.paper, 0, 1.9, 0.02, 0.24, 0.26, 0.24);
    part(visual, G.sph, M.ink, 0, 1.95, -0.05, 0.26, 0.25, 0.24);
    part(visual, torusFlat(0.235, 0.032, 22), M.red, 0, 1.99, 0.01);
    part(visual, G.sph, M.ink, 0, 2.22, -0.05, 0.115, 0.13, 0.115);
    part(visual, G.cone, M.red, 0.04, 2.34, -0.05, 0.035, 0.18, 0.035, 0, 0, -0.4);
    part(visual, G.sph, M.ink, -0.095, 1.92, 0.22, 0.03, 0.036, 0.025);
    part(visual, G.sph, M.ink, 0.095, 1.92, 0.22, 0.03, 0.036, 0.025);
    part(visual, G.box, M.ink, 0, 2.02, 0.215, 0.3, 0.045, 0.04, 0, 0, 0);
    part(visual, G.cone, M.ink, 0, 1.72, 0.2, 0.11, 0.24, 0.08, Math.PI, 0, 0); // 短须
    // 背后披带
    visual.add(makeRibbon({ length: 2.1, width: 0.36, color: PAL.red, tip: PAL.redDeep, droop: 0.1, amp: 0.28, speed: 4.6, pos: [0.08, 1.66, -0.32], rot: [0.12, 0.35, 0] }));
    visual.add(makeRibbon({ length: 1.5, width: 0.22, color: 0x2a2a30, tip: 0x0d0d11, droop: 0.06, amp: 0.24, speed: 5.2, pos: [-0.16, 1.62, -0.3], rot: [0.1, -0.4, 0] }));
    // 手臂
    const armR = new THREE.Group(); armR.position.set(0.5, 1.62, 0); visual.add(armR);
    part(armR, G.sph, M.ink2, 0.03, 0, 0, 0.21, 0.2, 0.21);
    part(armR, cylGeo(0.15, 0.23, 0.64, 8), M.ink, 0, -0.32, 0);
    part(armR, G.sph, M.ink, 0, -0.65, 0, 0.175, 0.16, 0.175);
    const sword = new THREE.Group(); sword.position.set(0, -0.65, 0); armR.add(sword);
    part(sword, G.box, M.ink2, 0, -0.05, 0, 0.44, 0.085, 0.14);
    part(sword, G.cyl8, M.redDeep, 0, 0.13, 0, 0.055, 0.34, 0.055);
    part(sword, G.sph, M.red, 0, 0.32, 0, 0.075, 0.075, 0.075);
    part(sword, G.box, M.steel, -0.05, -0.86, 0, 0.25, 1.5, 0.058);
    part(sword, G.box, M.ink2, 0.08, -0.86, 0.015, 0.07, 1.44, 0.07);
    part(sword, G.box, M.ink, 0.045, -1.24, 0.03, 0.16, 0.035, 0.06);
    part(sword, G.box, M.red, -0.05, -0.86, 0.034, 0.035, 1.36, 0.02);
    part(sword, G.cone4, M.steel, -0.14, -1.7, 0, 0.115, 0.26, 0.05, Math.PI, 0, 0.12);
    armR.rotation.set(-0.18, 0, 0.22);
    const armL = new THREE.Group(); armL.position.set(-0.5, 1.62, 0); visual.add(armL);
    part(armL, G.sph, M.ink2, -0.03, 0, 0, 0.21, 0.2, 0.21);
    part(armL, cylGeo(0.15, 0.23, 0.64, 8), M.ink, 0, -0.32, 0);
    part(armL, G.sph, M.ink, 0, -0.65, 0, 0.175, 0.16, 0.175);
    part(armL, torusFlat(0.24, 0.04, 14), M.red, 0, -0.5, 0);
    armL.rotation.set(0.06, 0, -0.22);
    visual.scale.setScalar(1.06);
    return { group, visual, armR, armL, sword, radius: 0.68, height: 2.55 };
  }

  function createHero(type) {
    if (type === 'qingfeng') return createQingfeng();
    if (type === 'tiebi') return createTiebi();
    return createPlayer();
  }

  // ================= 墨蛛 =================
  function createSpider() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    const body = part(visual, G.sph, M.ink, 0, 0.72, -0.25, 0.58, 0.46, 0.66);
    part(visual, G.sph, M.ink2, 0, 0.6, 0.3, 0.34, 0.3, 0.38);
    part(visual, G.sph, M.ink, 0, 0.5, 0.66, 0.22, 0.2, 0.22);
    // 朱砂背纹（墨蛛印记）
    part(visual, G.cone4, M.red, 0, 1.08, -0.32, 0.11, 0.2, 0.11, Math.PI, 0, 0);
    part(visual, G.sph, M.red, 0, 0.92, -0.56, 0.07, 0.05, 0.07);
    // 螯牙
    part(visual, G.cone4, M.paper, -0.09, 0.38, 0.82, 0.045, 0.24, 0.045, 1.9, 0, 0.2);
    part(visual, G.cone4, M.paper, 0.09, 0.38, 0.82, 0.045, 0.24, 0.045, 1.9, 0, -0.2);
    // 赤目
    eyes(visual, 0, 0.56, 0.86, 0.036, 0.09);
    eyes(visual, 0, 0.63, 0.82, 0.028, 0.16);
    // 八足
    const legs = [];
    const zs = [-0.35, -0.08, 0.2, 0.45];
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const pv = new THREE.Group(); pv.position.set(s * 0.28, 0.62, zs[i]); visual.add(pv);
      const up = part(pv, G.box, M.ink2, s * 0.36, 0.2, 0, 0.72, 0.075, 0.075, 0, 0, -s * 0.62);
      const lo = part(pv, G.box, M.ink, s * 0.82, -0.2, 0, 0.85, 0.06, 0.06, 0, 0, s * 0.72);
      legs.push({ pv, up, lo, s, i });
    }
    return { group, visual, legs, body, radius: 0.82, height: 1.05, hitY: 0.55, type: 'spider' };
  }

  // ================= 纸弓（纸人弓手） =================
  function createArcher() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    part(visual, cylGeo(0.24, 0.46, 1.34, 10), M.paper, 0, 0.76, 0);
    part(visual, cylGeo(0.47, 0.5, 0.24, 10), M.ink, 0, 0.14, 0);
    part(visual, cylGeo(0.2, 0.26, 0.5, 8), M.paperDim, 0, 1.42, 0);
    part(visual, cylGeo(0.27, 0.28, 0.14, 10), M.red, 0, 1.14, 0);
    // 墨纹袖口与腰封
    part(visual, G.box, M.ink, 0.06, 1.46, 0.22, 0.26, 0.26, 0.06, 0.1, 0, 0.6);
    part(visual, G.box, M.red, -0.1, 1.1, 0.26, 0.08, 0.34, 0.04, 0.2, 0, 0.25);
    // 头 + 纸冠
    part(visual, G.sph, M.paper, 0, 1.84, 0.02, 0.22, 0.24, 0.22);
    part(visual, G.sph, M.ink, 0, 1.9, -0.05, 0.235, 0.23, 0.225);
    part(visual, G.cone, M.paperDim, 0, 2.24, 0, 0.24, 0.42, 0.2);   // 高纸冠
    part(visual, G.box, M.red, 0, 2.2, 0.16, 0.08, 0.16, 0.03);
    eyes(visual, 0, 1.86, 0.2, 0.032, 0.085);
    part(visual, G.box, M.red, 0, 1.76, 0.215, 0.04, 0.09, 0.02);
    // 背负箭囊
    part(visual, G.cyl8, M.ink2, -0.16, 1.56, -0.28, 0.09, 0.72, 0.09, 0.3, 0, 0.25);
    for (let i = 0; i < 3; i++) part(visual, G.cone4, M.paper, -0.27 + i * 0.07, 1.98, -0.4 + i * 0.04, 0.035, 0.2, 0.035);
    // 手臂
    const armR = new THREE.Group(); armR.position.set(0.3, 1.56, 0); visual.add(armR);
    part(armR, cylGeo(0.08, 0.16, 0.6, 8), M.paper, 0, -0.3, 0);
    part(armR, G.sph, M.paper, 0, -0.6, 0, 0.1, 0.1, 0.1);
    armR.rotation.set(-0.2, 0, 0.22);
    const armL = new THREE.Group(); armL.position.set(-0.3, 1.56, 0); visual.add(armL);
    part(armL, cylGeo(0.08, 0.16, 0.6, 8), M.paper, 0, -0.3, 0);
    part(armL, G.sph, M.paper, 0, -0.6, 0, 0.1, 0.1, 0.1);
    armL.rotation.set(0.1, 0, -0.22);
    // 长弓（握于右臂前伸）
    const bow = new THREE.Group(); bow.position.set(0, -0.6, 0.05); armR.add(bow);
    const bowGeo = new THREE.TorusGeometry(0.58, 0.036, 6, 18, Math.PI * 1.15); bowGeo.rotateZ(-Math.PI * 0.575);
    part(bow, bowGeo, M.ink2, 0.3, 0, 0, 1, 1, 1, 0, Math.PI / 2, 0);
    part(bow, G.cyl8, M.paper, 0.3, 0, 0.55, 0.012, 1.08, 0.012);
    part(bow, G.sph, M.red, 0.3, 0.56, 0, 0.05, 0.05, 0.05);
    part(bow, G.sph, M.red, 0.3, -0.56, 0, 0.05, 0.05, 0.05);
    return { group, visual, armR, armL, bow, radius: 0.68, height: 2.25, hitY: 1.15, type: 'archer' };
  }

  // ================= 墨盾卫 =================
  function createGuard() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    part(visual, cylGeo(0.46, 0.64, 1.34, 10), M.ink2, 0, 0.98, 0);
    part(visual, cylGeo(0.64, 0.68, 0.3, 10), M.ink, 0, 0.2, 0);
    part(visual, G.cyl8, M.ink, -0.3, 0.26, 0.05, 0.22, 0.52, 0.24);
    part(visual, G.cyl8, M.ink, 0.3, 0.26, 0.05, 0.22, 0.52, 0.24);
    part(visual, G.sph, M.ink, -0.56, 1.66, 0, 0.32, 0.28, 0.32);
    part(visual, G.sph, M.ink, 0.56, 1.66, 0, 0.32, 0.28, 0.32);
    part(visual, G.sph, M.ink2, 0, 1.68, -0.22, 0.5, 0.5, 0.3);    // 背甲
    // 头盔 + 纸面
    const head = new THREE.Group(); head.position.set(0, 2.2, 0.06); visual.add(head);
    part(head, G.sph, M.paper, 0, 0, 0.04, 0.24, 0.27, 0.2);
    part(head, G.sph, M.ink, 0, 0.1, -0.06, 0.27, 0.27, 0.25);
    part(head, G.cone, M.ink2, 0, 0.42, -0.02, 0.12, 0.4, 0.12);
    part(head, G.cone, M.red, 0, 0.68, -0.04, 0.045, 0.3, 0.045, -0.3, 0, 0);
    eyes(head, 0, 0.02, 0.22, 0.04, 0.095);
    part(head, G.box, M.ink, 0, -0.12, 0.2, 0.18, 0.035, 0.03);
    // 右手长矛
    const armR = new THREE.Group(); armR.position.set(0.58, 1.62, 0); visual.add(armR);
    part(armR, cylGeo(0.12, 0.17, 0.7, 8), M.ink, 0, -0.35, 0);
    part(armR, G.box, M.ink2, 0, -0.74, 0.05, 0.16, 1.9, 0.06, 1.15, 0, 0);
    part(armR, G.cone4, M.steel, 0, -0.06, 1.16, 0.11, 0.46, 0.06, 1.15, 0, 0);
    part(armR, G.box, M.red, 0, -0.42, 0.5, 0.1, 0.22, 0.04, 1.15, 0, 0);
    // 左手巨盾（可被击破）
    const shield = new THREE.Group(); shield.position.set(-0.28, 1.2, 0.62); visual.add(shield);
    part(shield, G.box, M.ink2, 0, 0, 0, 1.45, 1.85, 0.16);
    part(shield, G.box, M.ink, 0, 0.92, 0.04, 1.52, 0.16, 0.24);
    part(shield, G.box, M.ink, 0, -0.92, 0.04, 1.52, 0.16, 0.24);
    part(shield, G.box, M.paper, 0, 0.02, 0.1, 0.86, 1.12, 0.06);
    part(shield, G.box, M.red, 0, 0.18, 0.145, 0.34, 0.34, 0.03);
    part(shield, G.box, M.ink, 0, 0.18, 0.16, 0.16, 0.16, 0.02, 0, 0, Math.PI / 4);
    part(shield, G.sph, M.ink, 0, 0, 0.16, 0.2, 0.2, 0.08);
    part(shield, G.cone4, M.steel, 0, 0, 0.28, 0.1, 0.34, 0.1, Math.PI / 2, 0, 0);
    for (const sx of [-0.55, 0.55]) for (const sy of [-0.65, 0.65]) part(shield, G.sph, M.steel, sx, sy, 0.11, 0.06, 0.06, 0.04);
    return { group, visual, head, armR, shield, radius: 1.0, height: 2.7, hitY: 1.3, type: 'guard' };
  }

  // ================= 墨影刺客 =================
  function createAssassin() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    part(visual, cylGeo(0.17, 0.36, 1.3, 10), M.ink, 0, 0.86, 0);
    part(visual, cylGeo(0.2, 0.22, 0.48, 8), M.ink2, 0, 1.46, 0);
    part(visual, cylGeo(0.24, 0.27, 0.1, 10), M.red, 0, 1.24, 0);
    // 破碎下摆
    for (let i = 0; i < 4; i++) part(visual, G.cone, M.ink, Math.cos(i * 1.57 + 0.5) * 0.22, 0.12, Math.sin(i * 1.57 + 0.5) * 0.22, 0.12, 0.5 + (i % 2) * 0.2, 0.12, Math.PI, 0, 0);
    // 兜帽与半面纸
    const head = new THREE.Group(); head.position.set(0, 1.86, 0); visual.add(head);
    part(head, G.sph, M.paper, 0, -0.03, 0.11, 0.19, 0.21, 0.15);
    part(head, G.sph, M.ink, 0, 0.07, -0.04, 0.25, 0.27, 0.24);
    part(head, G.cone, M.ink, 0, 0.2, -0.2, 0.14, 0.4, 0.14, -1.9, 0, 0);
    eyes(head, 0, 0.03, 0.21, 0.036, 0.08);
    part(head, G.box, M.red, 0, -0.1, 0.2, 0.2, 0.035, 0.03, 0, 0, 0.1);
    // 暗影披带
    visual.add(makeRibbon({ length: 2.0, width: 0.3, color: 0x1c1c22, tip: 0x07070a, droop: 0.08, amp: 0.3, speed: 6.4, pos: [0, 1.56, -0.18], rot: [0.1, 0.35, 0] }));
    visual.add(makeRibbon({ length: 1.5, width: 0.14, color: PAL.red, tip: PAL.redDeep, droop: 0.05, amp: 0.26, speed: 6.8, pos: [-0.12, 1.5, -0.16], rot: [0.1, -0.4, 0] }));
    // 双臂双刃
    const mkArm = (side) => {
      const arm = new THREE.Group(); arm.position.set(side * 0.28, 1.56, 0); visual.add(arm);
      part(arm, G.sph, M.ink2, 0, 0, 0, 0.13, 0.13, 0.13);
      part(arm, cylGeo(0.07, 0.12, 0.58, 8), M.ink, 0, -0.29, 0);
      part(arm, G.sph, M.ink, 0, -0.58, 0, 0.11, 0.1, 0.11);
      const blade = new THREE.Group(); blade.position.set(0, -0.58, 0); arm.add(blade);
      part(blade, G.box, M.ink2, 0, -0.03, 0, 0.22, 0.05, 0.08);
      part(blade, G.box, M.steel, 0, -0.5, 0, 0.07, 0.95, 0.026);
      part(blade, G.box, M.redDeep, 0, -0.5, 0.018, 0.022, 0.9, 0.018);
      part(blade, G.cone4, M.steel, 0.04, -1.04, 0, 0.06, 0.22, 0.028, Math.PI, 0, -0.35);
      arm.rotation.set(-0.2, 0, side * 0.24);
      return { arm, blade };
    };
    const aR = mkArm(1), aL = mkArm(-1);
    return { group, visual, head, armR: aR.arm, armL: aL.arm, sword: aR.blade, radius: 0.6, height: 2.1, hitY: 1.1, type: 'assassin' };
  }

  window.InkModels = { G, M, part, cylGeo, capGeo, torusFlat, makeRibbon, updateRibbons, createShadow, createPlayer, createQingfeng, createTiebi, createHero, createWolf, createPuppet, createCrow, createBrute, createSpider, createArcher, createGuard, createAssassin, makeSilhouette };
})();