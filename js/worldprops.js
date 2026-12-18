/* 墨江湖 · 三幕布景：听雨竹林 / 断桥残雪 / 归墟墨渊 */
(function () {
  const PAL = InkFX.PAL, NOISE = InkFX.GLSL_NOISE;
  const World = window.InkWorld;
  const { rnd, col } = InkWorldUtil;

  // ---------------- 竹叶簇 ----------------
  function leafGeometry() {
    const pos = [];
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2 + Math.random() * 0.7, len = 0.7 + Math.random() * 0.5, w = 0.1 + Math.random() * 0.05;
      const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, droop = 0.25 + Math.random() * 0.35;
      const base = [dx * 0.05, 0.05 * k, dz * 0.05], mid = [dx * len * 0.45, 0.16 - droop * 0.15, dz * len * 0.45], tip = [dx * len, 0.12 - droop, dz * len];
      pos.push(...base, mid[0] + px * w, mid[1] + 0.03, mid[2] + pz * w, ...tip, ...base, ...tip, mid[0] - px * w, mid[1] - 0.02, mid[2] - pz * w);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.computeVertexNormals(); return g;
  }
  function buildBamboo(leafGeo, stalkMat, leafMat, x, z, height, lean, scale) {
    const g = new THREE.Group(); const segs = 4 + Math.floor(Math.random() * 2);
    let y = 0, px = 0, pz = 0; const sh = height / segs;
    for (let i = 0; i < segs; i++) {
      const nx = px + lean * (i + 0.5) * 0.24, nz = pz - 0.05 * i;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.085 * (1 - i * 0.09), 0.11 * (1 - i * 0.09), sh * 1.02, 6), stalkMat);
      m.position.set((px + nx) / 2, y + sh / 2, (pz + nz) / 2); m.rotation.z = -Math.atan2(nx - px, sh) * 0.9; g.add(m);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.125 * (1 - i * 0.09), 0.125 * (1 - i * 0.09), 0.06, 6), stalkMat);
      ring.position.set(nx, y + sh, nz); g.add(ring);
      px = nx; pz = nz; y += sh * 0.98;
      if (i >= segs - 3) for (let k = 0; k < 2; k++) {
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.set(nx + rnd(-0.12, 0.12), y - 0.1 + rnd(-0.2, 0.1), nz + rnd(-0.12, 0.12));
        leaf.rotation.set(rnd(-0.5, 0.2), rnd(0, 6.28), rnd(-0.4, 0.4)); leaf.scale.setScalar(rnd(1.05, 1.85)); g.add(leaf);
      }
    }
    g.position.set(x, 0, z); g.scale.setScalar(scale); return g;
  }

  // ---------------- 山石 / 积雪 ----------------
  function buildRock(x, z, s, mat, rotY, capMat) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), mat);
    m.position.set(0, s * 0.3, 0); m.scale.set(s, s * 0.7, s * 0.9); m.rotation.set(rnd(-0.2, 0.2), rotY !== undefined ? rotY : rnd(0, 6.28), rnd(-0.15, 0.15));
    g.add(m);
    if (capMat) { const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 5), capMat); cap.scale.set(s * 0.82, s * 0.22, s * 0.72); cap.position.y = s * 0.78; g.add(cap); }
    g.position.set(x, 0, z); return g;
  }

  // ---------------- 草丛（合并的细笔触） ----------------
  function buildGrassField(color, count, rMin, rMax) {
    const pos = [];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, r = rnd(rMin, rMax), cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      const blades = 3 + Math.floor(Math.random() * 3);
      for (let k = 0; k < blades; k++) {
        const bx = cx + rnd(-0.3, 0.3), bz = cz + rnd(-0.3, 0.3), h = rnd(0.55, 1.5), w = rnd(0.045, 0.075), ln = rnd(-0.45, 0.45), dx = Math.sin(ln) * h, dz = Math.cos(ln) * h * 0.4;
        pos.push(bx - w, 0, bz, bx + w, 0, bz, bx + dx, h, bz + dz);
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); geo.computeVertexNormals();
    return geo;
  }

  // ---------------- 石灯笼 ----------------
  function buildLantern(x, z, s, mat, matRed, matGlow, rot) {
    const g = new THREE.Group();
    const add = (geo, m, y, ry) => { const mesh = new THREE.Mesh(geo, m); mesh.position.y = y; if (ry) mesh.rotation.y = ry; g.add(mesh); return mesh; };
    add(new THREE.BoxGeometry(0.95, 0.32, 0.95), mat, 0.16);
    add(new THREE.CylinderGeometry(0.2, 0.3, 1.7, 6), mat, 1.15);
    add(new THREE.BoxGeometry(0.42, 0.14, 0.42), mat, 2.05);
    add(new THREE.BoxGeometry(0.78, 0.62, 0.78), mat, 2.42);
    const glow = add(new THREE.SphereGeometry(0.21, 8, 6), matGlow, 2.42); glow.scale.set(1, 1.2, 1);
    const roof = add(new THREE.ConeGeometry(0.86, 0.52, 4), matRed, 3.02, Math.PI / 4);
    add(new THREE.SphereGeometry(0.09, 6, 5), mat, 3.34);
    g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = rot || 0; return g;
  }

  // ---------------- 酒旗 / 墨旗 ----------------
  const flagCache = {};
  function flagTexture(ch, bg, fg) {
    const key = ch + bg + fg; if (flagCache[key]) return flagCache[key];
    const c = document.createElement('canvas'); c.width = 128; c.height = 384; const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 128, 384);
    x.strokeStyle = 'rgba(60,40,25,.35)'; x.lineWidth = 6; x.strokeRect(6, 6, 116, 372);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'bold 104px "STKaiti","KaiTi","Kaiti SC","楷体",serif';
    x.fillText(ch, 64, 130); x.fillStyle = '#b0392a'; x.fillRect(44, 250, 40, 40); x.fillStyle = bg; x.font = 'bold 28px "STKaiti","KaiTi",serif'; x.fillText('墨', 64, 272);
    const t = new THREE.CanvasTexture(c); flagCache[key] = t; return t;
  }
  function buildFlag(x, z, rot, ch, matPole, bg, fg) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 6.6, 6), matPole); pole.position.y = 3.3; g.add(pole);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.5, 5), matPole); arm.rotation.z = Math.PI / 2; arm.position.set(0.7, 6.35, 0); g.add(arm);
    const geo = new THREE.PlaneGeometry(1.15, 3.4, 8, 12); geo.translate(0.58, -1.7, 0);
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: false,
      uniforms: { uMap: { value: flagTexture(ch, bg, fg) }, uTime: { value: 0 } },
      vertexShader: `uniform float uTime; varying vec2 vUv;
        void main(){ vUv = uv; vec3 p = position; float k = clamp(p.x / 1.15, 0.0, 1.0); p.z += sin(k * 3.4 - uTime * 3.6 + p.y * 0.9) * 0.22 * k; p.y += sin(k * 2.2 - uTime * 2.4) * 0.06 * k; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform sampler2D uMap; varying vec2 vUv; void main(){ vec4 c = texture2D(uMap, vUv); float sh = 0.86 + 0.14 * sin(vUv.x * 9.0); gl_FragColor = vec4(c.rgb * sh, 1.0); }`,
    });
    const cloth = new THREE.Mesh(geo, mat); cloth.position.set(0.06, 6.3, 0); g.add(cloth);
    g.userData.flagMat = mat;
    g.position.set(x, 0, z); g.rotation.y = rot || 0; return g;
  }

  // ---------------- 朱枫 / 红梅 ----------------
  function buildRedTree(matDark, matMid, matRed, matRedD, matPaper, snow) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.5, 4.6, 7), matDark); trunk.position.y = 2.2; trunk.rotation.z = 0.16; g.add(trunk);
    const branches = [[0.95, 5.0, 0.3, 3.4, -0.85, 0.15], [-0.5, 4.8, 0.1, 3.0, 1.0, -0.25], [0.35, 6.2, 0.2, 2.4, -0.4, 0.4], [1.8, 6.3, 0.4, 2.2, -1.15, 0.35], [-1.3, 5.9, 0.0, 2.1, 1.3, -0.2]];
    for (const [bx, by, bz, bl, rz, rx] of branches) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.16, bl, 6), matDark); br.position.set(bx, by, bz); br.rotation.set(rx, 0, rz); g.add(br);
      const tx = bx - Math.sin(rz) * bl * 0.5, ty = by + Math.cos(rz) * bl * 0.5;
      for (let k = 0; k < 4; k++) {
        const isPaper = snow && k === 3;
        const m = new THREE.Mesh(new THREE.SphereGeometry(rnd(0.3, 0.55), 7, 5), k === 0 ? matRed : k === 1 ? matRedD : (isPaper ? snow : matRedD));
        m.scale.y = isPaper ? 0.3 : rnd(0.55, 0.8); m.position.set(tx + rnd(-0.8, 0.8), ty + rnd(-0.5, 0.5), bz + rnd(-0.8, 0.8)); g.add(m);
      }
    }
    for (let k = 0; k < 5; k++) { const fl = new THREE.Mesh(new THREE.SphereGeometry(rnd(0.22, 0.4), 6, 4), k % 2 ? matRed : matRedD); fl.position.set(rnd(-2.2, 2.2), rnd(4.0, 6.2), rnd(-1.2, 1.2)); fl.scale.y = 0.65; g.add(fl); }
    return g;
  }

  // ---------------- 远山古塔 ----------------
  function buildPagoda(matDark, matBody, matLight) {
    const g = new THREE.Group();
    const add = (geo, m, x, y, z, ry) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); if (ry) mesh.rotation.y = ry; g.add(mesh); return mesh; };
    add(new THREE.BoxGeometry(6.4, 1.0, 6.4), matBody, 0, 0.5, 0);
    add(new THREE.BoxGeometry(3.0, 0.5, 1.2), matBody, 0, 0.3, 3.8);
    let y = 1.0; const tiers = [[4.2, 2.4, 1.25], [3.5, 2.0, 1.18], [2.8, 1.8, 1.12], [2.1, 1.6, 1.05], [1.4, 1.9, 0.95]];
    tiers.forEach(([w, h, rk], i) => {
      add(new THREE.BoxGeometry(w * 0.72, h, w * 0.72), matBody, 0, y + h / 2, 0);
      add(new THREE.BoxGeometry(w * 0.2, h * 0.5, 0.1), matDark, 0, y + h * 0.5, w * 0.36 + 0.03);
      add(new THREE.BoxGeometry(w * 0.1, h * 0.5, 0.1), matLight, 0, y + h * 0.5, w * 0.36 + 0.07);
      y += h;
      add(new THREE.ConeGeometry(w * 0.95 * rk, h * 0.62, 4), matDark, 0, y + h * 0.24, 0, Math.PI / 4);
      add(new THREE.BoxGeometry(w * 1.02, 0.16, w * 1.02), matDark, 0, y + 0.05, 0, Math.PI / 4);
      y += h * 0.42;
    });
    add(new THREE.CylinderGeometry(0.08, 0.14, 2.4, 6), matDark, 0, y + 1.0, 0);
    add(new THREE.SphereGeometry(0.22, 7, 6), matLight, 0, y + 1.0, 0); add(new THREE.SphereGeometry(0.16, 7, 6), matDark, 0, y + 1.7, 0);
    return g;
  }

  // ---------------- 断桥 ----------------
  function buildBridge(matDark, matMid, snow, matRed, matRedD) {
    const g = new THREE.Group();
    const x0 = -42, x1 = -3, zB = 0, segs = 16, gapA = 7, gapB = 8, height = 8.6;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs, tm = (t0 + t1) / 2;
      const broken = (i === gapA || i === gapB);
      const y0 = height * Math.sin(Math.PI * t0), y1 = height * Math.sin(Math.PI * t1), ym = height * Math.sin(Math.PI * tm);
      const xm = x0 + (x1 - x0) * tm, len = Math.abs(x1 - x0) / segs * 1.06, ang = Math.atan2(y1 - y0, (x1 - x0) / segs);
      if (!broken) {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.55, 3.0), matDark); deck.position.set(xm, ym, zB); deck.rotation.z = ang; g.add(deck);
        const sn = new THREE.Mesh(new THREE.BoxGeometry(len * 0.92, 0.16, 2.7), snow); sn.position.set(xm, ym + 0.34, zB); sn.rotation.z = ang; g.add(sn);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.15, 0.15), matMid); rail.position.set(xm, ym + 1.6, zB - 1.35); rail.rotation.z = ang; g.add(rail);
        const rail2 = rail.clone(); rail2.position.z = zB + 1.35; g.add(rail2);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.45, 0.18), matMid); post.position.set(x0 + (x1 - x0) * t0, y0 + 1.05, zB - 1.35); g.add(post);
        const post2 = post.clone(); post2.position.z = zB + 1.35; g.add(post2);
        if (i % 4 === 2) { const pier = new THREE.Mesh(new THREE.BoxGeometry(0.85, ym + 0.4, 2.5), matMid); pier.position.set(xm, (ym - 0.4) / 2, zB); g.add(pier); }
      } else {
        const dir = i === gapA ? -1 : 1;
        const stub = new THREE.Mesh(new THREE.BoxGeometry(len * 0.46, 0.5, 2.7), matDark); stub.position.set(xm + dir * len * 0.26, ym - 0.3, zB); stub.rotation.z = ang + dir * 0.5; g.add(stub);
        const hang = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.1, 0.22), matMid); hang.position.set(xm + dir * len * 0.2, ym - 1.2, zB + 0.7); hang.rotation.z = dir * 0.32; g.add(hang);
        const hang2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.2), matMid); hang2.position.set(xm + dir * len * 0.05, ym - 2.0, zB - 0.4); hang2.rotation.z = -dir * 0.25; g.add(hang2);
      }
    }
    // 桥头灯
    for (const bx of [x0 + 0.5, x1 - 0.6]) {
      const lan = new THREE.Group(); lan.position.set(bx, 0.9, zB + 1.8);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.9, 6), matDark); base.position.y = 0.45; lan.add(base);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), matRed); lamp.position.y = 1.15; lan.add(lamp);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.34, 6), matRedD); cap.position.y = 1.52; lan.add(cap);
      g.add(lan);
    }
    return g;
  }

  // ---------------- 雪中亭 ----------------
  function buildPavilion(matDark, matMid, matRed, matRedD, snow, matPaper) {
    const g = new THREE.Group();
    const add = (geo, m, x, y, z, ry) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); if (ry) mesh.rotation.y = ry; g.add(mesh); return mesh; };
    add(new THREE.BoxGeometry(7.0, 0.55, 5.2), matMid, 0, 0.28, 0);
    add(new THREE.BoxGeometry(2.8, 0.3, 1.3), matMid, 0, 0.16, 3.2); add(new THREE.BoxGeometry(2.4, 0.18, 1.0), matDark, 0, 0.04, 3.8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(0.17, 0.2, 3.3, 8), matRedD, sx * 2.7, 2.2, sz * 1.85);
    // 后墙格扇
    add(new THREE.BoxGeometry(5.0, 1.9, 0.1), matPaper, 0, 1.7, -1.9);
    for (let i = -2; i <= 2; i++) add(new THREE.BoxGeometry(0.08, 2.0, 0.14), matDark, i * 1.05, 1.7, -1.86);
    add(new THREE.BoxGeometry(5.4, 0.22, 0.3), matDark, 0, 3.05, -1.85); add(new THREE.BoxGeometry(5.4, 0.22, 0.3), matDark, 0, 3.05, 1.85);
    add(new THREE.BoxGeometry(0.3, 0.22, 3.6), matDark, -2.66, 3.05, 0); add(new THREE.BoxGeometry(0.3, 0.22, 3.6), matDark, 2.66, 3.05, 0);
    // 重檐四角攒尖顶
    add(new THREE.ConeGeometry(5.6, 1.55, 4), matDark, 0, 4.5, 0, Math.PI / 4);
    add(new THREE.ConeGeometry(5.7, 0.42, 4), snow, 0, 4.85, 0, Math.PI / 4);
    add(new THREE.CylinderGeometry(2.4, 2.8, 0.9, 4), matDark, 0, 5.6, 0, Math.PI / 4);
    add(new THREE.ConeGeometry(3.6, 1.5, 4), matDark, 0, 6.55, 0, Math.PI / 4);
    add(new THREE.ConeGeometry(3.7, 0.4, 4), snow, 0, 6.95, 0, Math.PI / 4);
    add(new THREE.SphereGeometry(0.2, 7, 6), matDark, 0, 7.4, 0); add(new THREE.CylinderGeometry(0.05, 0.08, 0.8, 5), matDark, 0, 7.75, 0);
    // 檐下红灯笼
    for (const sx of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 4), matDark, sx * 2.2, 3.62, 2.0);
      const l = add(new THREE.SphereGeometry(0.32, 9, 7), matRed, sx * 2.2, 3.18, 2.0); l.scale.y = 1.18;
      add(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 6), matRedD, sx * 2.2, 3.56, 2.0); add(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 6), matRedD, sx * 2.2, 2.8, 2.0);
    }
    return g;
  }

  // ---------------- 残碑 / 墨柱 / 锁链 / 巨笔 ----------------
  function buildStele(h, w, matDark, matMid, matPale, matRed, matRedD) {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.5), matDark); slab.position.y = h / 2 - 0.3; g.add(slab);
    const base = new THREE.Mesh(new THREE.BoxGeometry(w * 1.5, 0.75, 1.4), matMid); base.position.y = 0.28; g.add(base);
    const top = new THREE.Mesh(new THREE.ConeGeometry(w * 0.74, 1.3, 4), matMid); top.position.y = h + 0.55; top.rotation.y = Math.PI / 4; g.add(top);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, h * 0.6, 0.07), matPale); strip.position.set(0, h * 0.52, 0.29); g.add(strip);
    for (let k = 0; k < 4; k++) { const seal = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, h * 0.075, 0.035), k === 0 ? matRed : matDark); seal.position.set(k % 2 ? w * 0.05 : -w * 0.05, h * (0.76 - k * 0.13), 0.33); g.add(seal); }
    const glyph = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, w * 0.8), matRedD); glyph.position.set(0, h * 0.72, 0.34); g.add(glyph);
    return g;
  }
  function buildInkPillar(x, z, h, r, matDark, matMid, matRed, matRedD) {
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r, h, 8), matDark); p.position.y = h / 2; g.add(p);
    const band = new THREE.Mesh(new THREE.TorusGeometry(r * 1.12, 0.16, 6, 16), matMid); band.rotation.x = Math.PI / 2; band.position.y = h * 0.45; g.add(band);
    const band2 = new THREE.Mesh(new THREE.TorusGeometry(r * 1.05, 0.14, 6, 16), matRedD); band2.rotation.x = Math.PI / 2; band2.position.y = h * 0.82; g.add(band2);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 1.5, r * 2.2, 6), matDark); cap.position.y = h + r * 1.0; g.add(cap);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(r * 0.62, 10, 8), matRed); orb.position.y = h + r * 2.4; g.add(orb);
    g.position.set(x, 0, z);
    return g;
  }
  function buildChain(p1, p2, mat) {
    const mid = new THREE.Vector3((p1.x + p2.x) / 2, Math.min(p1.y, p2.y) - 2.6, (p1.z + p2.z) / 2);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(p1.x, p1.y, p1.z), mid, new THREE.Vector3(p2.x, p2.y, p2.z)]);
    const geo = new THREE.TubeGeometry(curve, 22, 0.09, 5, false);
    return new THREE.Mesh(geo, mat);
  }
  function buildGiantBrush(matDark, matMid, matRed) {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 10.5, 8), matDark); handle.position.y = 5.2; g.add(handle);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.7, 8), matRed); ring.position.y = 1.3; g.add(ring);
    const ring2 = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.4, 8), matRed); ring2.position.y = 9.6; g.add(ring2);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(1.0, 3.8, 9), matMid); tuft.position.y = -1.7; tuft.rotation.x = Math.PI; g.add(tuft);
    return g;
  }
  function addGlyphMesh(world, ch, style, x, z, size, op, rot, pulse, y) {
    const mat = new THREE.MeshBasicMaterial({ map: InkFX3.glyphTexture(ch, style), transparent: true, opacity: op, depthWrite: false });
    world.themeMats.push(mat);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
    m.position.set(x, y || 0.04, z); m.scale.setScalar(size); m.rotation.y = rot || 0; m.renderOrder = 2;
    world.theme.add(m); world.themeGlyphs.push({ mesh: m, baseOp: op, pulse: !!pulse, ph: Math.random() * 6 });
    return m;
  }

  // ================== 第一幕 · 听雨竹林 ==================
  World.prototype._buildAct1 = function () {
    const lg = this.leafGeo;
    const stalkA = this._basic(0x1b1b20), stalkB = this._basic(0x3b3a40), stalkC = this._basic(0x6e6c69);
    const leafA = this._basicDS(0x1e1e23), leafB = this._basicDS(0x45444a), leafC = this._basicDS(0x7d7b76);
    // 远竹
    for (let i = 0; i < 22; i++) this.theme.add(buildBamboo(lg, stalkC, leafC, rnd(-48, 48), rnd(-40, -27), rnd(10, 16), rnd(-0.6, 0.6), 1.45));
    // 中景左右竹林
    for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1; this.theme.add(buildBamboo(lg, stalkB, leafB, side * rnd(21.5, 34), rnd(-26, -1), rnd(9, 14), rnd(-0.5, 0.5), rnd(1.15, 1.35))); }
    //  arena 后方竹影
    for (let i = 0; i < 8; i++) this.theme.add(buildBamboo(lg, stalkB, leafB, rnd(-15, 15), rnd(-28.5, -24), rnd(8.5, 12.5), rnd(-0.4, 0.4), rnd(1.0, 1.2)));
    // 近景框景
    for (let i = 0; i < 10; i++) { const side = i % 2 ? 1 : -1; this.theme.add(buildBamboo(lg, stalkA, leafA, side * rnd(22, 29), rnd(1, 16), rnd(10, 14.5), rnd(-0.4, 0.4), rnd(1.2, 1.38))); }
    this.theme.add(buildBamboo(lg, stalkA, leafA, -22.2, 4.5, 13.5, 1.75, 1.28));
    this.theme.add(buildBamboo(lg, stalkA, leafA, 22.8, 0.0, 14, -1.65, 1.28));
    this.theme.add(buildBamboo(lg, stalkA, leafA, -22.6, -3.5, 13, 1.35, 1.2));
    // 古塔
    const pagoda = buildPagoda(this._basic(0x232329), this._basic(0x3d3c42), this._basic(0x8f8c85));
    pagoda.position.set(-19, 0, -35); pagoda.scale.setScalar(1.3); this.theme.add(pagoda);
    const hill = buildRock(-19, -36, 9, this._basic(0x5f5d5b)); hill.scale.y = 0.5; this.theme.add(hill);
    // 朱枫点睛
    const redM = this._basic(0xb0392a), redD = this._basic(0x7a2418), darkT = this._basic(0x1f1f24);
    let t1 = buildRedTree(darkT, this._basic(0x3a3a40), redM, redD, null, null); t1.position.set(-27, 0, -12); t1.scale.setScalar(1.25); this.theme.add(t1);
    let t2 = buildRedTree(darkT, this._basic(0x3a3a40), redM, redD, null, null); t2.position.set(27.5, 0, -17); t2.scale.setScalar(1.1); t2.rotation.y = 1.4; this.theme.add(t2);
    // 石灯
    this.theme.add(buildLantern(-21.8, -8.8, 1.15, this._basic(0x2a2a30), this._basic(0x3d3c42), new THREE.MeshBasicMaterial({ color: 0xd94a34 }), 0.4));
    this.theme.add(buildLantern(22.2, 9.8, 1.15, this._basic(0x2a2a30), this._basic(0x3d3c42), new THREE.MeshBasicMaterial({ color: 0xd94a34 }), -0.5));
    // 酒旗
    const flag = buildFlag(-23.4, 11.8, 0.45, '酒', this._basic(0x1c1c21), '#e7dcc3', '#17171b'); this.theme.add(flag); this.flagMats = [flag.userData.flagMat];
    const flag2 = buildFlag(24.2, -10.5, -0.5, '墨', this._basic(0x1c1c21), '#b0392a', '#f1ead9'); this.theme.add(flag2); this.flagMats.push(flag2.userData.flagMat);
    // 山石 / 草丛
    const rockM = this._basic(0x27272d), rockM2 = this._basic(0x4b4a50);
    [[-17.6, -8.8, 1.3], [17.8, 9.4, 1.5], [21.2, 12.6, 0.8], [-21.6, 12.2, 0.9], [12.5, -19.2, 1.1], [23.5, -16.5, 1.8], [-16.8, -20.2, 1.4], [-25, 2, 1.6], [26, 2.5, 1.2]].forEach(([x, z, s], i) => this.theme.add(buildRock(x, z, s, i % 3 === 0 ? rockM2 : rockM)));
    const grass = new THREE.Mesh(buildGrassField(0x2e2e34, 62, 19.8, 25.5), this._basicDS(0x2e2e34)); grass.frustumCulled = false; this.theme.add(grass);
    // 地面落叶（墨叶薄片）
    const leafFlat = new THREE.CircleGeometry(0.16, 5); leafFlat.rotateX(-Math.PI / 2);
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.283, r = rnd(3, 22), lm = new THREE.Mesh(leafFlat, i % 5 === 0 ? this._basic(0x9c3226) : this._basic(0x2a2f2c));
      lm.position.set(Math.cos(a) * r, 0.04, Math.sin(a) * r); lm.scale.set(1.6, 1, 0.7); lm.rotation.y = Math.random() * 6.28; this.theme.add(lm);
    }
  };

  // ================== 第二幕 · 断桥残雪 ==================
  World.prototype._buildAct2 = function () {
    const dark = this._basic(0x1f1f24), mid = this._basic(0x3c3b41), snow = this._basic(0xf4f1e8), redM = this._basic(0xb0392a), redD = this._basic(0x7a2418), pale = this._basic(0x8a8783);
    const bridge = buildBridge(dark, mid, snow, redM, redD); bridge.position.set(0, 0, -29); this.theme.add(bridge);
    const pav = buildPavilion(dark, mid, redM, redD, snow, this._basic(0xe6dcc6)); pav.position.set(23.5, 0, -18.5); pav.rotation.y = -0.95; pav.scale.setScalar(1.12); this.theme.add(pav);
    // 红梅
    [[27.5, 8, 1.35, 0.3], [-26.5, -10, 1.25, 1.2], [-30, 9, 1.1, 2.0], [29, -29, 1.3, 0.4], [-34, -33, 1.2, 1.6]].forEach(([x, z, s, ry]) => {
      const tr = buildRedTree(dark, mid, redM, redD, snow, snow); tr.position.set(x, 0, z); tr.scale.setScalar(s); tr.rotation.y = ry; this.theme.add(tr);
    });
    // 石灯
    this.theme.add(buildLantern(-22.4, 9.6, 1.15, this._basic(0x2a2a30), this._basic(0x3d3c42), new THREE.MeshBasicMaterial({ color: 0xd94a34 }), 0.5));
    this.theme.add(buildLantern(22.0, 11.4, 1.05, this._basic(0x2a2a30), this._basic(0x3d3c42), new THREE.MeshBasicMaterial({ color: 0xd94a34 }), -0.4));
    // 雪石
    const rockM = this._basic(0x25252b), rockM2 = this._basic(0x49484e);
    [[-17.8, -8.8, 1.3], [18.0, 9.4, 1.5], [21.5, 12.8, 0.8], [-21.8, 12.4, 0.9], [12.5, -19.6, 1.2], [24.2, -16.2, 1.9], [-17.2, -20.4, 1.5], [-25.5, 1.5, 1.7], [26.2, 3.0, 1.2], [-14, 19.5, 1.4], [14.5, 19.8, 1.2]].forEach(([x, z, s], i) => this.theme.add(buildRock(x, z, s, i % 3 === 0 ? rockM2 : rockM, 0, snow)));
    // 雪丘
    for (let i = 0; i < 10; i++) { const a = rnd(0.2, Math.PI - 0.2) + Math.PI, r = rnd(21, 27); const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), snow); m.scale.set(rnd(2, 4), rnd(0.35, 0.7), rnd(1.4, 2.4)); m.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r); this.theme.add(m); }
    // 枯草
    const grass = new THREE.Mesh(buildGrassField(0x55545a, 48, 19.8, 25), this._basicDS(0x55545a)); grass.frustumCulled = false; this.theme.add(grass);
    // 远处寒意群山上的雪线由雾与纸色表现，另加几株远梅
    for (let i = 0; i < 5; i++) { const tr = buildRedTree(mid, mid, redM, redD, snow, snow); tr.position.set(rnd(-44, 44), 0, rnd(-42, -33)); tr.scale.setScalar(rnd(1.1, 1.5)); this.theme.add(tr); }
  };

  // ================== 第三幕 · 归墟墨渊 ==================
  World.prototype._buildAct3 = function () {
    const dark = this._basic(0x15151a), mid = this._basic(0x2c2c33), pale = this._basic(0xbdb6a6), redM = this._basic(0xb0392a), redD = this._basic(0x7a2418);
    // 残碑林立
    const steles = [[-24, -13, 9.5, 2.2], [-27.5, -3, 7, 1.8], [-22, -22, 11, 2.4], [24.5, -16, 9, 2.1], [27.5, -5, 12, 2.5], [22.5, 6, 7, 1.8], [-21.5, 11, 6.5, 1.9], [6, -31, 11, 2.5], [-8, -33, 9, 2.2], [34, 8, 6, 1.6], [-35, 12, 5.5, 1.6]];
    steles.forEach(([x, z, h, w], i) => {
      const st = buildStele(h, w, i % 2 ? dark : mid, i % 2 ? mid : dark, pale, redM, redD);
      st.position.set(x, 0, z); st.rotation.set(rnd(-0.08, 0.08), rnd(-0.45, 0.45), rnd(-0.14, 0.14)); this.theme.add(st);
    });
    // 巨笔斜插
    const brush = buildGiantBrush(dark, mid, redM); brush.position.set(23, 0, -10.5); brush.rotation.set(0.16, 0.4, -0.4); this.theme.add(brush);
    // 墨柱与锁链
    const p1 = buildInkPillar(-22.5, -16.5, 12, 0.85, dark, mid, redM, redD), p2 = buildInkPillar(-29, -4, 10, 0.75, dark, mid, redM, redD);
    const p3 = buildInkPillar(23.5, -19.5, 12.5, 0.85, dark, mid, redM, redD), p4 = buildInkPillar(29.5, -8, 10, 0.75, dark, mid, redM, redD);
    this.theme.add(p1, p2, p3, p4);
    this.theme.add(buildChain({ x: -22.5, y: 11.2, z: -16.5 }, { x: -29, y: 9.2, z: -4 }, dark));
    this.theme.add(buildChain({ x: 23.5, y: 11.7, z: -19.5 }, { x: 29.5, y: 9.2, z: -8 }, dark));
    this.theme.add(buildChain({ x: -22.5, y: 11.2, z: -16.5 }, { x: 23.5, y: 11.7, z: -19.5 }, mid));
    // 悬浮墨岩
    const rockG = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(rockG, i % 3 === 0 ? mid : dark);
      const a = i / 14 * Math.PI * 2 + rnd(-0.2, 0.2), r = rnd(21, 34);
      m.position.set(Math.cos(a) * r, rnd(4, 12), Math.sin(a) * r * 0.85 - 8);
      const s = rnd(0.6, 1.9); m.scale.set(s, s * rnd(0.6, 1.0), s * rnd(0.7, 1.0)); m.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
      this.theme.add(m); this.floaters.push({ mesh: m, baseY: m.position.y, ph: rnd(0, 6.28), sp: rnd(0.4, 0.9), amp: rnd(0.35, 0.95), rs: rnd(-0.3, 0.3) });
    }
    // 渊口赤珠（碑顶红球）
    for (const s of [-1, 1]) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 9), redM); orb.position.set(s * 31.5, 6.4, -22); this.theme.add(orb);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.2, 6, 20), redD); ring.position.copy(orb.position); ring.rotation.x = 0.4; this.theme.add(ring);
      this.floaters.push({ mesh: orb, baseY: 6.4, ph: rnd(0, 6), sp: 1.1, amp: 0.6, rs: 0.25 });
      this.floaters.push({ mesh: ring, baseY: 6.4, ph: 0, sp: 1.1, amp: 0.6, rs: 0.25 });
    }
    // 地面镇字
    addGlyphMesh(this, '封', 'seal', 0, -12.5, 10.5, 0.5, -0.1, false, 0.048);
    addGlyphMesh(this, '渊', 'red', -11.5, 4.5, 6.5, 0.45, 0.25, true, 0.046);
    addGlyphMesh(this, '无', 'ink', 12.0, 3.5, 7, 0.5, -0.2, true, 0.046);
    // 焦黑枯枝 / 尖石
    const rockD = this._basic(0x1a1a1f);
    [[-19.5, -10.5, 1.5], [19.8, 10.2, 1.6], [23, 13, 0.9], [-23.5, 12.6, 1.0], [13, -20.6, 1.3], [-13.4, -21, 1.4]].forEach(([x, z, s]) => this.theme.add(buildRock(x, z, s, rockD)));
    const grass = new THREE.Mesh(buildGrassField(0x1d1d22, 46, 19.8, 25), this._basicDS(0x1d1d22)); grass.frustumCulled = false; this.theme.add(grass);
    // 暗色墨云（近处）
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0x2e2e36, transparent: true, opacity: 0.22, depthWrite: false, fog: false });
    this.themeMats.push(cloudMat);
    for (let i = 0; i < 4; i++) simCloud(this, cloudMat, rnd(-26, 26), rnd(15, 21), rnd(-52, -42), rnd(16, 26), rnd(4, 7));
  };
  function simCloud(world, mat, x, y, z, w, h) {
    const geo = new THREE.PlaneGeometry(w, h, 1, 1);
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.renderOrder = -1;
    world.theme.add(m);
    world.floaters.push({ mesh: m, baseY: y, ph: rnd(0, 6), sp: 0.12, amp: 0.5, rs: 0.0, spin: 0 });
    m.userData.drift = rnd(-0.04, 0.04);
  }

  // ---------------- 传统文化布景：鸟居 / 鲤鱼旗 / 和伞 / 松 / 鹤 / 梵钟 / 砚 / 浮世绘墨浪 ----------------
  const TAU2 = Math.PI * 2;
  // 鸟居（朱红）
  function buildTorii(matRed, matInk) {
    const g = new THREE.Group();
    const add = (geo, m, x, y, z, rz) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); if (rz) mesh.rotation.z = rz; g.add(mesh); return mesh; };
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.2, 0.27, 5.3, 8), matRed, s * 1.85, 2.65, 0, -s * 0.035);
      add(new THREE.CylinderGeometry(0.34, 0.4, 0.5, 8), matInk, s * 1.94, 0.25, 0);
    }
    add(new THREE.BoxGeometry(5.6, 0.32, 0.55), matInk, 0, 5.5, 0);
    add(new THREE.BoxGeometry(1.25, 0.3, 0.5), matInk, -3.2, 5.72, 0, 0.3);
    add(new THREE.BoxGeometry(1.25, 0.3, 0.5), matInk, 3.2, 5.72, 0, -0.3);
    add(new THREE.BoxGeometry(5.0, 0.24, 0.42), matRed, 0, 5.08, 0);
    add(new THREE.BoxGeometry(4.7, 0.28, 0.3), matRed, 0, 4.15, 0);
    add(new THREE.BoxGeometry(0.72, 0.78, 0.16), matInk, 0, 4.62, 0);
    add(new THREE.BoxGeometry(0.34, 0.42, 0.07), matRed, 0, 4.62, 0.11);
    return g;
  }
  // 鲤鱼旗（风起竹海）
  function buildKoinobori(matPole, mats) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 11, 6), matPole); pole.position.y = 5.5; g.add(pole);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), mats[1]); knob.position.y = 11.1; g.add(knob);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 5), matPole); arm.rotation.z = Math.PI / 2; arm.position.set(0.85, 10.5, 0); g.add(arm);
    const koin = new THREE.Group(); koin.position.set(0.05, 10.35, 0); g.add(koin);
    mats.forEach((mat, i) => {
      const fish = new THREE.Group(); fish.position.set(0.62 + i * 0.42, -i * 1.18 - 0.25, 0); koin.add(fish);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 2.5, 8, 1, true), mat); body.rotation.z = -Math.PI / 2; body.position.x = -1.25; body.material.side = THREE.DoubleSide; fish.add(body);
      const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.055, 5, 12), mat); mouth.rotation.y = Math.PI / 2; mouth.position.x = 0.02; fish.add(mouth);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.85, 8, 1, true), mat); tail.rotation.z = Math.PI / 2; tail.position.x = -2.85; tail.material.side = THREE.DoubleSide; fish.add(tail);
      const eyeM = i === 2 ? matPole : mats[2];
      for (const sz of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), eyeM); eye.position.set(-0.2, 0.1, sz * 0.29); fish.add(eye); }
      for (let k = 0; k < 4; k++) { const sc = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), i === 2 ? mats[1] : mats[2]); sc.position.set(-0.35 - k * 0.55, 0.05, 0); sc.scale.set(1, 0.5, 1.15); fish.add(sc); }
      g.userData.koin = koin;
    });
    return g;
  }
  // 和伞（油纸伞）
  function buildWagasa(matCanopy, matRib, matPole) {
    const g = new THREE.Group();
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.52, 26, 1, true), matCanopy); canopy.position.y = 1.55; g.add(canopy);
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 10), matPole); top.position.y = 1.92; g.add(top);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.055, 5, 30), matRib); ring1.rotation.x = Math.PI / 2; ring1.position.y = 1.44; g.add(ring1);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.045, 5, 22), matRib); ring2.rotation.x = Math.PI / 2; ring2.position.y = 1.74; g.add(ring2);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.045, 5, 30), matPole); rim.rotation.x = Math.PI / 2; rim.position.y = 1.29; g.add(rim);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.5, 6), matPole); pole.position.y = 0.95; g.add(pole);
    g.rotation.set(-0.12, 0, 0.2);
    return g;
  }
  // 松（岁寒三友）
  function buildPine(matTrunk, matPad, matPad2, matPaper) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.48, 5.2, 7), matTrunk); trunk.position.y = 2.45; trunk.rotation.z = 0.22; g.add(trunk);
    const tr2 = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 3.4, 6), matTrunk); tr2.position.set(-0.8, 5.3, 0.1); tr2.rotation.z = 0.78; g.add(tr2);
    const tr3 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 2.6, 6), matTrunk); tr3.position.set(0.95, 4.6, 0); tr3.rotation.z = -0.9; g.add(tr3);
    const pads = [[0.9, 6.1, 0.2, 2.3, 0.62], [-1.7, 6.6, 0.0, 2.1, 0.56], [0.1, 7.3, -0.2, 1.7, 0.5], [1.9, 5.3, 0.1, 1.5, 0.46], [-0.3, 4.7, 0.3, 1.6, 0.44], [-2.4, 5.8, -0.2, 1.2, 0.4]];
    pads.forEach(([x, y, z, w, h], i) => {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), i % 2 ? matPad : matPad2); pad.scale.set(w, h, w * 0.8); pad.position.set(x, y, z); g.add(pad);
      if (matPaper) { const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 5), matPaper); cap.scale.set(w * 0.86, 0.17, w * 0.66); cap.position.set(x, y + h * 0.62, z); g.add(cap); }
    });
    return g;
  }
  // 仙鹤（展翅）
  function buildCrane(matWhite, matInk, matRed) {
    const g = new THREE.Group();
    const add = (geo, m, x, y, z, sx, sy, sz, rx) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); if (rx) mesh.rotation.x = rx; g.add(mesh); return mesh; };
    add(new THREE.SphereGeometry(1, 9, 7), matWhite, 0, 0, 0, 0.16, 0.14, 0.54);
    add(new THREE.CylinderGeometry(0.04, 0.06, 0.95, 6), matInk, 0, 0.26, 0.5, 1, 1, 1, -0.62);
    add(new THREE.SphereGeometry(1, 8, 6), matWhite, 0, 0.5, 0.84, 0.095, 0.09, 0.11);
    add(new THREE.SphereGeometry(1, 6, 5), matRed, 0, 0.585, 0.84, 0.045, 0.04, 0.045);
    add(new THREE.ConeGeometry(0.04, 0.32, 5), matInk, 0, 0.47, 1.02, 1, 1, 1, 1.45);
    add(new THREE.ConeGeometry(0.13, 0.66, 6), matInk, 0, 0.02, -0.6, 1, 1, 1, -2.2);
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 4), matInk, s * 0.06, -0.06, -0.56, 1, 1, 1, 1.85);
    const wingL = new THREE.Group(); wingL.position.set(-0.1, 0.07, 0.02); g.add(wingL);
    const wl = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.05, 0.44), matWhite); wl.position.x = -0.68; wingL.add(wl);
    const wlt = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.052, 0.36), matInk); wlt.position.set(-1.5, 0, -0.08); wingL.add(wlt);
    const wingR = new THREE.Group(); wingR.position.set(0.1, 0.07, 0.02); g.add(wingR);
    const wr = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.05, 0.44), matWhite); wr.position.x = 0.68; wingR.add(wr);
    const wrt = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.052, 0.36), matInk); wrt.position.set(1.5, 0, -0.08); wingR.add(wrt);
    return { group: g, wingL, wingR };
  }
  // 梵钟
  function buildBell(matDark, matMid, matRed, matPaper) {
    const g = new THREE.Group();
    const add = (geo, m, x, y, z, rz) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); if (rz) mesh.rotation.z = rz; g.add(mesh); return mesh; };
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.2, 0.26, 5.2, 7), matMid, s * 1.7, 2.6, 0);
    add(new THREE.BoxGeometry(4.2, 0.32, 0.8), matDark, 0, 5.2, 0);
    add(new THREE.BoxGeometry(3.1, 0.22, 0.6), matMid, 0, 4.7, 0);
    add(new THREE.CylinderGeometry(0.5, 0.88, 1.85, 12), matDark, 0, 3.4, 0);
    add(new THREE.TorusGeometry(0.6, 0.07, 6, 18).rotateX(Math.PI / 2), matMid, 0, 4.1, 0);
    add(new THREE.TorusGeometry(0.84, 0.07, 6, 18).rotateX(Math.PI / 2), matMid, 0, 2.68, 0);
    add(new THREE.TorusGeometry(0.16, 0.05, 5, 12), matDark, 0, 4.48, 0);
    add(new THREE.BoxGeometry(0.34, 0.9, 0.05), matPaper, 0, 3.3, 0.79);
    add(new THREE.BoxGeometry(0.18, 0.22, 0.04), matRed, 0, 3.46, 0.82);
    add(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 5), matMid, 0.3, 1.45, 0.35, 0);
    add(new THREE.CylinderGeometry(0.16, 0.18, 1.2, 8), matMid, 0.3, 2.2, 0.35);
    return g;
  }
  // 砚台（文房）
  function buildInkstone(matStone, matInk, matRed) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.5, 2.6), matStone); base.position.y = 0.25; g.add(base);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.5, 2.1), matStone); rim.position.y = 0.62; g.add(rim);
    const pool = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 1.5), matInk); pool.position.y = 0.86; g.add(pool);
    const brush = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.4, 8), matStone); brush.rotation.z = Math.PI / 2 - 0.12; brush.position.set(0.2, 1.1, 0.35); g.add(brush);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.9, 8), matInk); tip.rotation.z = Math.PI / 2 - 0.12; tip.position.set(-1.75, 1.33, 0.35); g.add(tip);
    const seal = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), matRed); seal.position.set(1.1, 1.08, -0.55); seal.rotation.y = 0.3; g.add(seal);
    return g;
  }
  // 浮世绘墨浪（平面水墨巨浪屏风）
  function buildInkWave(color, paper, seed) {
    const geo = new THREE.PlaneGeometry(30, 10, 1, 1);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uInk: { value: col(color) }, uPaper: { value: col(paper) }, uSeed: { value: seed || 1.7 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: NOISE + `
        uniform vec3 uInk, uPaper; uniform float uSeed; varying vec2 vUv;
        void main(){
          vec2 p = vUv; float x = (p.x - 0.5) * 2.0; float y = p.y;
          float crest = 0.28 + 0.12 * sin(x * 2.4 + uSeed) + 0.06 * sin(x * 6.0 + uSeed * 2.0) + 0.2 * smoothstep(0.0, 0.9, x);
          // 右侧卷起的浪爪
          vec2 d = vec2(x - 0.58, (y - 0.64) * 0.55); float cr = length(d); float ca = atan(d.y, d.x);
          float curl = smoothstep(0.17, 0.22, cr) * (1.0 - smoothstep(0.3, 0.36, cr)) * smoothstep(-2.6, -1.9, ca) * (1.0 - smoothstep(1.3, 2.1, ca));
          float body = 1.0 - smoothstep(crest - 0.025, crest + 0.025, y);
          float mask = smoothstep(0.0, 0.07, y) * (1.0 - smoothstep(0.86, 1.0, y)) * (1.0 - smoothstep(0.93, 1.0, abs(x)));
          float ink = max(body, curl * step(0.24, y)) * mask;
          float foam = (1.0 - smoothstep(0.0, 0.035, abs(y - crest))) * mask * (0.6 + 0.4 * sin(x * 26.0 + uSeed));
          // 浪花碎沫
          float dots = 1.0 - smoothstep(0.03, 0.09, length(vec2(fract(x * 6.0 + uSeed) - 0.5, (y - crest - 0.06) * 5.0)));
          foam = max(foam, dots * 0.8 * smoothstep(0.0, 0.4, y) * mask);
          float tex = 0.72 + 0.28 * fbm(vec2(x * 5.0 + uSeed, y * 7.0));
          float alpha = max(ink * 0.9 * tex, foam * 0.85);
          if(alpha < 0.02) discard;
          vec3 c = mix(uInk, uPaper, clamp(foam * 1.1, 0.0, 1.0));
          gl_FragColor = vec4(c, alpha);
        }`,
    });
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 0; m.frustumCulled = false; return m;
  }

  window.InkWorldProps = { leafGeometry, buildBamboo, buildRock, buildGrassField, buildLantern, buildFlag, buildRedTree, buildPagoda, buildBridge, buildPavilion, buildStele, buildInkPillar, buildChain, buildGiantBrush, addGlyphMesh, buildTorii, buildKoinobori, buildWagasa, buildPine, buildCrane, buildBell, buildInkstone, buildInkWave };
})();