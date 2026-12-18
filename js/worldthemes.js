/* 墨江湖 · 三幕九景（环绕式布景；高景物皆在半径 27.5 之外，避免遮挡第三人称镜头） */
(function () {
  const P = InkWorldProps, World = window.InkWorld;
  const rnd = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
  const polar = (r, a) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r });

  const addCrane = (w, mats, o) => { const c = P.buildCrane(mats[0], mats[1], mats[2]); c.group.scale.setScalar(o.s || 1.2); c.group.userData.noMerge = true; w.theme.add(c.group); w.floaters.push({ type: 'crane', mesh: c.group, wingL: c.wingL, wingR: c.wingR, cx: o.cx || 0, cz: o.cz !== undefined ? o.cz : -4, r: o.r || 32, baseY: o.y || 12, ph: o.ph || Math.random() * 6.28, sp: o.sp || 0.1 }); };
  const addKoin = (w, k, x, z, rot) => { k.position.set(x, 0, z); k.rotation.y = rot || 0; k.userData.noMerge = true; w.theme.add(k); w.floaters.push({ type: 'koin', mesh: k.userData.koin, ph: Math.random() * 6.28 }); };
  const addWagasa = (w, x, z, kind, rot, s) => { const can = w._basicDS(kind === 0 ? 0xb0392a : kind === 1 ? 0xe9e2d0 : 0x2a2a31), rib = w._basic(kind === 1 ? 0x2a2a31 : 0xe9e2d0), pole = w._basic(0x1c1c21); const u = P.buildWagasa(can, rib, pole); u.position.set(x, 0, z); u.rotation.y = rot || 0; u.scale.setScalar(s || 1.15); w.theme.add(u); };
  const zenGarden = (w, cx, cz, color) => {
    const rockM = w._basic(color || 0x232329), ringM = w._basicDS(0x55545a);
    [[0, 0, 0.8], [2.7, 1.5, 0.5], [-2.2, 2.3, 0.6], [-1.5, -2.4, 0.38]].forEach(([dx, dz, s]) => {
      w.theme.add(P.buildRock(cx + dx, cz + dz, s, rockM));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0 + s, 0.03, 4, 26).rotateX(Math.PI / 2), ringM); ring.position.set(cx + dx, 0.056, cz + dz); ring.scale.set(1, 0.5, 1); w.theme.add(ring);
    });
  };
  // ================== 第一幕 · 听雨竹林 ==================
  World.prototype._buildAct1 = function (area) {
    area = area || 0;
    const lg = this.leafGeo;
    const stalkA = this._basic(0x1b1b20), stalkB = this._basic(0x3b3a40), stalkC = this._basic(0x6e6c69);
    const leafA = this._basicDS(0x1e1e23), leafB = this._basicDS(0x45444a), leafC = this._basicDS(0x7d7b76);
    const redM = this._basic(0xb0392a), redD = this._basic(0x7a2418), darkT = this._basic(0x1f1f24), midT = this._basic(0x3a3a40);
    const rockM = this._basic(0x27272d), rockM2 = this._basic(0x4b4a50), stone = this._basic(0x2a2a30), stone2 = this._basic(0x3d3c42), poles = this._basic(0x1c1c21);
    const glow = new THREE.MeshBasicMaterial({ color: 0xd94a34 });
    const mkFlag = (x, z, rot, ch, bg, fg) => { const f = P.buildFlag(x, z, rot, ch, poles, bg, fg); this.theme.add(f); this.flagMats.push(f.userData.flagMat); };
    const leavesGround = (n, redChance, rMax) => {
      const g = new THREE.CircleGeometry(0.16, 5); g.rotateX(-Math.PI / 2);
      const lr = this._basic(0x9c3226), li = this._basic(0x2a2f2c);
      for (let i = 0; i < n; i++) { const p = polar(rnd(2.5, rMax || 30), Math.random() * TAU); const lm = new THREE.Mesh(g, Math.random() < redChance ? lr : li); lm.position.set(p.x, 0.04, p.z); lm.scale.set(1.6, 1, 0.7); lm.rotation.y = Math.random() * TAU; this.theme.add(lm); }
    };
    const tree = (x, z, s) => { const t = P.buildRedTree(darkT, midT, redM, redD, null, null); t.position.set(x, 0, z); t.scale.setScalar(s); t.rotation.y = Math.random() * TAU; this.theme.add(t); };
    const rocks = (n) => { for (let i = 0; i < n; i++) { const p = polar(rnd(20.4, 27), Math.random() * TAU); this.theme.add(P.buildRock(p.x, p.z, rnd(0.55, 1.9), i % 3 === 0 ? rockM2 : rockM)); } };
    const lanterns = (r) => { for (let i = 0; i < 4; i++) { const p = polar(r || 26.2, i * TAU / 4 + 0.65); this.theme.add(P.buildLantern(p.x, p.z, 1.02, stone, stone2, glow, -i * TAU / 4 + 0.2)); } };
    const bambooBelt = (far, mid, low, near) => {
      for (let i = 0; i < far; i++) { const p = polar(rnd(40, 58), Math.random() * TAU); this.theme.add(P.buildBamboo(lg, stalkC, leafC, p.x, p.z, rnd(12, 18), rnd(-0.6, 0.6), 1.55)); }
      for (let i = 0; i < mid; i++) { const p = polar(rnd(29.5, 41), Math.random() * TAU); this.theme.add(P.buildBamboo(lg, stalkB, leafB, p.x, p.z, rnd(9.5, 15), rnd(-0.5, 0.5), rnd(1.15, 1.42))); }
      for (let i = 0; i < low; i++) { const p = polar(rnd(28.2, 32), Math.random() * TAU); this.theme.add(P.buildBamboo(lg, stalkB, leafB, p.x, p.z, rnd(7, 10.5), rnd(-0.4, 0.4), rnd(0.92, 1.1))); }
      for (let i = 0; i < near; i++) { const p = polar(rnd(29, 37), Math.random() * TAU); this.theme.add(P.buildBamboo(lg, stalkA, leafA, p.x, p.z, rnd(11, 15.5), rnd(-0.45, 0.45), rnd(1.22, 1.42))); }
    };

    if (area === 1) {
      // —— 其二 · 风起竹海：万竿斜倚，红叶乱飞 ——
      bambooBelt(52, 66, 20, 20);
      // 被风压弯的长竹（靠外一圈，探入画面）
      [[-28.2, 2.5, 2.2, 1.35], [-29, -7, 1.9, 1.3], [28.4, -4, 2.1, 1.35], [29, 10, 2.3, 1.3], [-9, 28.8, 2.1, 1.3], [11, 29.2, 2.2, 1.35], [30, -19, 2.0, 1.3], [-29.5, 19, 2.15, 1.3], [20, 29, 1.9, 1.3], [-21, 28.5, 2.0, 1.3]].forEach(([x, z, lean, sc]) => this.theme.add(P.buildBamboo(lg, stalkA, leafA, x, z, 14.5, lean, sc)));
      [[-31, -15, 1.45], [30, -20, 1.35], [28.5, 18, 1.4], [-29, 17, 1.3], [10, -34, 1.35], [-38, 6, 1.25], [36, 4, 1.3]].forEach(([x, z, s]) => tree(x, z, s));
      rocks(16);
      const grass = new THREE.Mesh(P.buildGrassField(0x2e2e34, 170, 20.0, 29), this._basicDS(0x2e2e34)); grass.frustumCulled = false; this.theme.add(grass);
      leavesGround(110, 0.42, 32);
      // 文化点缀：千本鸟居 · 鲤鱼旗 · 松 · 鹤
      { const ink = this._basic(0x1b1b20), red = this._basic(0xb0392a);
        for (let i = 0; i < 5; i++) { const a = 0.86, r = 29.5 + i * 2.7; const tor = P.buildTorii(red, ink); tor.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); tor.rotation.y = -a - Math.PI / 2; this.theme.add(tor); }
        addKoin(this, P.buildKoinobori(ink, [this._basic(0x1c1c21), this._basic(0xb0392a), this._basic(0xe9e2d0)]), 30.5, -8.5, -0.85);
        addKoin(this, P.buildKoinobori(this._basic(0x1c1c21), [this._basic(0x1c1c21), this._basic(0xb0392a), this._basic(0xe9e2d0)]), -30, 11, 2.2);
        const pt = this._basic(0x241d18), p1 = this._basic(0x26332b), p2 = this._basic(0x394a3e);
        [[31, -22, 1.35], [-32, 24, 1.25], [26, 28, 1.15], [-24, -27, 1.2]].forEach(([x, z, s]) => { const pn = P.buildPine(pt, p1, p2, null); pn.position.set(x, 0, z); pn.scale.setScalar(s); this.theme.add(pn); });
        const cw = [this._basic(0xf1ead9), this._basic(0x1a1a1f), this._basic(0xb0392a)];
        addCrane(this, cw, { cx: 0, cz: -4, r: 27, y: 13.5, sp: 0.1, ph: 0.5 }); addCrane(this, cw, { cx: 0, cz: -4, r: 32, y: 15.5, sp: 0.085, ph: 3.2, s: 1.05 });
      }
      return;
    }

    if (area === 2) {
      // —— 其三 · 古塔残庭：斜阳塔影，残碑石灯 ——
      const pagoda = P.buildPagoda(this._basic(0x201f25), this._basic(0x37363c), this._basic(0x8f8c85));
      pagoda.position.set(-3, 0, -38); pagoda.scale.setScalar(2.35); this.theme.add(pagoda);
      const hill = P.buildRock(-3, -40, 15, this._basic(0x5a5856)); hill.scale.y = 0.42; this.theme.add(hill);
      // 石阶与香炉
      const stepM = this._basic(0x45444a), stepM2 = this._basic(0x2c2c32);
      for (let i = 0; i < 5; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(4.6 - i * 0.35, 0.24, 1.5), i % 2 ? stepM : stepM2); st.position.set(-3 + rnd(-0.1, 0.1), 0.12 + i * 0.14, -22.0 - i * 1.12); st.rotation.y = rnd(-0.04, 0.04); this.theme.add(st); }
      const censer = new THREE.Group(); censer.position.set(-5.8, 0.5, -26.8);
      for (let k = 0; k < 3; k++) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 1.0, 6), stone2); leg.position.set(Math.cos(k * 2.094) * 0.55, 0.5, Math.sin(k * 2.094) * 0.55); censer.add(leg); }
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 9), stone); belly.scale.y = 0.8; belly.position.y = 1.35; censer.add(belly);
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.62, 0.28, 12), stone2); lip.position.y = 2.02; censer.add(lip);
      const lid = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.7, 8), stone); lid.position.y = 2.5; censer.add(lid);
      const cOrb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 9, 7), redM); cOrb.position.y = 2.0; censer.add(cOrb);
      censer.scale.setScalar(1.05); this.theme.add(censer);
      // 残碑环立（外圈）
      const warmPale = this._basic(0xb8ae9c);
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * TAU + 0.35 + rnd(-0.12, 0.12), r = rnd(28.2, 34);
        if (Math.abs(Math.sin(a) + 1) < 0.28) continue;
        const st = P.buildStele(rnd(5.5, 9), rnd(1.7, 2.3), i % 2 ? darkT : midT, i % 2 ? midT : darkT, warmPale, redM, redD);
        st.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); st.rotation.set(rnd(-0.08, 0.08), rnd(-0.5, 0.5), rnd(-0.13, 0.13)); this.theme.add(st);
      }
      bambooBelt(18, 22, 8, 10);
      [[-28.4, 4, 1.6, 1.25], [28.8, 1.5, -1.5, 1.25], [-24, 27, 1.35, 1.2], [25.5, 26.5, -1.4, 1.2]].forEach(([x, z, lean, sc]) => this.theme.add(P.buildBamboo(lg, stalkA, leafA, x, z, 13, lean, sc)));
      lanterns(26.0);
      mkFlag(-28.6, 13.5, 0.45, '酒', '#e7dcc3', '#17171b'); mkFlag(28.8, -12.5, -0.5, '墨', '#b0392a', '#f1ead9');
      [[-31, -13, 1.3], [31, -16, 1.25], [28.5, 18, 1.3], [-28.5, 19, 1.25]].forEach(([x, z, s]) => tree(x, z, s));
      rocks(16);
      const grass = new THREE.Mesh(P.buildGrassField(0x3a362f, 100, 20.0, 28), this._basicDS(0x3a362f)); grass.frustumCulled = false; this.theme.add(grass);
      leavesGround(80, 0.5, 31);
      // 文化点缀：鸟居 · 梵钟 · 砚台 · 松鹤 · 枯山水
      { const ink = this._basic(0x1b1b20), red = this._basic(0xb0392a);
        const tor = P.buildTorii(red, ink); tor.position.set(-3, 0, -27.9); tor.scale.setScalar(1.18); this.theme.add(tor);
        const bell = P.buildBell(this._basic(0x1c1c22), this._basic(0x3a3a42), this._basic(0xb0392a), this._basic(0xe9e2d0)); bell.position.set(7.2, 0, -31); bell.scale.setScalar(1.12); bell.rotation.y = -0.35; this.theme.add(bell);
        const ins = P.buildInkstone(this._basic(0x2c2c33), this._basic(0x111116), this._basic(0xb0392a)); ins.position.set(-11.5, 0, -29.5); ins.scale.setScalar(1.15); ins.rotation.y = 0.5; this.theme.add(ins);
        const pt = this._basic(0x241d18), p1 = this._basic(0x333626), p2 = this._basic(0x4a4c38);
        [[-29, -13, 1.3], [29, 14, 1.25], [-30, 18, 1.2], [22, -28, 1.15]].forEach(([x, z, s]) => { const pn = P.buildPine(pt, p1, p2, null); pn.position.set(x, 0, z); pn.scale.setScalar(s); pn.rotation.y = Math.random() * 6.28; this.theme.add(pn); });
        zenGarden(this, -5.8, -5.2); zenGarden(this, 6.2, 2.6, 0x2c2c33);
        const cw = [this._basic(0xf1ead9), this._basic(0x1a1a1f), this._basic(0xb0392a)];
        addCrane(this, cw, { cx: 0, cz: -4, r: 29, y: 15, sp: 0.09, ph: 1.4, s: 1.1 }); addCrane(this, cw, { cx: 0, cz: -4, r: 34, y: 17, sp: 0.075, ph: 4.1 });
        this.emitters.push({ x: -5.8, y: 3.45, z: -26.8, t: 0 });
      }
      return;
    }

    // —— 其一 · 细雨竹径 ——
    bambooBelt(40, 46, 16, 18);
    [[-28.2, 5.5, 1.75, 1.3], [28.6, 0.5, -1.65, 1.3], [-27.6, -5.0, 1.35, 1.2], [27.2, 26.5, -1.5, 1.25], [-5, 28.6, 1.2, 1.22], [-31, 23, 1.55, 1.25], [32, 18, -1.3, 1.22]].forEach(([x, z, lean, sc]) => this.theme.add(P.buildBamboo(lg, stalkA, leafA, x, z, 13.5, lean, sc)));
    const pagoda = P.buildPagoda(this._basic(0x232329), this._basic(0x3d3c42), this._basic(0x8f8c85));
    pagoda.position.set(-21, 0, -40); pagoda.scale.setScalar(1.45); this.theme.add(pagoda);
    const hill = P.buildRock(-21, -41, 10, this._basic(0x5f5d5b)); hill.scale.y = 0.5; this.theme.add(hill);
    [[-31, -14, 1.3], [31, -19, 1.2], [28.5, 18, 1.25], [-29, 18, 1.2], [9, -35, 1.25], [-38, 5, 1.15], [36, -6, 1.2]].forEach(([x, z, s]) => tree(x, z, s));
    lanterns(26.2);
    mkFlag(-28.8, 13.2, 0.45, '酒', '#e7dcc3', '#17171b'); mkFlag(29.2, -12.0, -0.5, '墨', '#b0392a', '#f1ead9');
    mkFlag(27.5, 15.5, 2.4, '剑', '#e7dcc3', '#17171b'); mkFlag(-18, 28.8, 3.6, '墨', '#b0392a', '#f1ead9');
    rocks(22);
    const grass = new THREE.Mesh(P.buildGrassField(0x2e2e34, 120, 20.0, 29), this._basicDS(0x2e2e34)); grass.frustumCulled = false; this.theme.add(grass);
    leavesGround(56, 0.2, 31);
    // 文化点缀：松鹤
    { const pt = this._basic(0x241d18), p1 = this._basic(0x26332b), p2 = this._basic(0x394a3e);
      [[31, -20, 1.3], [-31, 20, 1.25], [-26, -28, 1.2]].forEach(([x, z, s]) => { const pn = P.buildPine(pt, p1, p2, null); pn.position.set(x, 0, z); pn.scale.setScalar(s); this.theme.add(pn); });
      const cw = [this._basic(0xf1ead9), this._basic(0x1a1a1f), this._basic(0xb0392a)];
      addCrane(this, cw, { cx: 0, cz: -4, r: 30, y: 14, sp: 0.09, ph: 2.2 }); addCrane(this, cw, { cx: 0, cz: -4, r: 35, y: 16, sp: 0.075, ph: 5.0, s: 1.05 });
    }
  };

  // ================== 第二幕 · 断桥残雪 ==================
  World.prototype._buildAct2 = function (area) {
    area = area || 0;
    const dark = this._basic(0x1f1f24), mid = this._basic(0x3c3b41), snow = this._basic(0xf4f1e8), redM = this._basic(0xb0392a), redD = this._basic(0x7a2418);
    const stone = this._basic(0x2a2a30), stone2 = this._basic(0x3d3c42), glow = new THREE.MeshBasicMaterial({ color: 0xd94a34 });
    const rockM = this._basic(0x25252b), rockM2 = this._basic(0x49484e);
    const plum = (x, z, s) => { const tr = P.buildRedTree(dark, mid, redM, redD, snow, snow); tr.position.set(x, 0, z); tr.scale.setScalar(s); tr.rotation.y = Math.random() * TAU; this.theme.add(tr); };
    const mounds = (n) => { for (let i = 0; i < n; i++) { const p = polar(rnd(20.6, 28), Math.random() * TAU); const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), snow); m.scale.set(rnd(2, 4.2), rnd(0.3, 0.65), rnd(1.4, 2.6)); m.position.set(p.x, 0.04, p.z); m.rotation.y = Math.random() * TAU; this.theme.add(m); } };
    const rocks = (n) => { for (let i = 0; i < n; i++) { const p = polar(rnd(20.5, 27), Math.random() * TAU); this.theme.add(P.buildRock(p.x, p.z, rnd(0.6, 1.8), i % 3 === 0 ? rockM2 : rockM, 0, snow)); } };
    const lanterns = () => { for (let i = 0; i < 4; i++) { const p = polar(26.2, i * TAU / 4 + 0.9); this.theme.add(P.buildLantern(p.x, p.z, 1.0, stone, stone2, glow, -i * TAU / 4)); } };
    const farPlum = (n, rMin, rMax, sMin, sMax) => { for (let i = 0; i < n; i++) { const p = polar(rnd(rMin, rMax), Math.random() * TAU); const tr = P.buildRedTree(mid, mid, redM, redD, snow, snow); tr.position.set(p.x, 0, p.z); tr.scale.setScalar(rnd(sMin, sMax)); this.theme.add(tr); } };
    const grass = (n) => { const g = new THREE.Mesh(P.buildGrassField(0x55545a, n, 20.0, 28), this._basicDS(0x55545a)); g.frustumCulled = false; this.theme.add(g); };

    if (area === 1) {
      // —— 其二 · 断桥残雪：长桥横卧冰河，风雪正急 ——
      const bridge = P.buildBridge(dark, mid, snow, redM, redD); bridge.position.set(0, 0, -31.5); bridge.scale.setScalar(1.18); this.theme.add(bridge);
      const riverMat = new THREE.MeshBasicMaterial({ color: 0xb6c4ca, transparent: true, opacity: 0.55, depthWrite: false }); this.themeMats.push(riverMat);
      const river = new THREE.Mesh(new THREE.PlaneGeometry(130, 17), riverMat); river.rotation.x = -Math.PI / 2; river.position.set(0, 0.022, -37.5); this.theme.add(river);
      const river2 = new THREE.Mesh(new THREE.PlaneGeometry(96, 4.2), riverMat); river2.rotation.x = -Math.PI / 2; river2.position.set(-6, 0.024, -32.2); this.theme.add(river2);
      const pav = P.buildPavilion(dark, mid, redM, redD, snow, this._basic(0xe6dcc6)); pav.position.set(28.5, 0, -19); pav.rotation.y = -0.9; pav.scale.setScalar(1.05); this.theme.add(pav);
      [[30, 10, 1.3], [-29, -12, 1.25], [-33, 11, 1.15], [30, 24, 1.2], [-28.5, 22, 1.25], [9, 31, 1.15], [-9, -42, 1.3], [37, -6, 1.1], [-30, 28, 1.1]].forEach(([x, z, s]) => plum(x, z, s));
      lanterns(); rocks(20); mounds(24); grass(90);
      farPlum(10, 38, 50, 1.2, 1.6);
      // 文化点缀：浮世绘墨浪 · 和伞 · 雪松
      { const wv = P.buildInkWave(0x101014, 0xeee8d8, 2.3); wv.position.set(-8, 5.0, -38.6); wv.scale.set(1.35, 1.18, 1); this.theme.add(wv); this.themeMats.push(wv.material);
        addWagasa(this, 25.2, -13.2, 0, 0.4, 1.2); addWagasa(this, 27.0, -15.2, 1, -0.5, 1.05); addWagasa(this, 23.6, -14.6, 2, 1.2, 0.95);
        const pt = this._basic(0x231c18), p1 = this._basic(0x2c3a34), p2 = this._basic(0x44524a), sn = this._basic(0xf4f1e8);
        [[-31, 21, 1.3], [31, 22, 1.25], [-26, -24, 1.2], [34, -24, 1.15]].forEach(([x, z, s]) => { const pn = P.buildPine(pt, p1, p2, sn); pn.position.set(x, 0, z); pn.scale.setScalar(s); this.theme.add(pn); });
      }
      return;
    }

    if (area === 2) {
      // —— 其三 · 寒亭梅林：红梅成林，寒亭灯火，落瓣如雨 ——
      const pav = P.buildPavilion(dark, mid, redM, redD, snow, this._basic(0xe6dcc6)); pav.position.set(0, 0, -32); pav.rotation.y = 0; pav.scale.setScalar(1.75); this.theme.add(pav);
      const pav2 = P.buildPavilion(dark, mid, redM, redD, snow, this._basic(0xe6dcc6)); pav2.position.set(28.5, 0, 11.5); pav2.rotation.y = -1.15; pav2.scale.setScalar(0.98); this.theme.add(pav2);
      const pav3 = P.buildPavilion(dark, mid, redM, redD, snow, this._basic(0xe6dcc6)); pav3.position.set(-28.5, 0, 10.5); pav3.rotation.y = 1.2; pav3.scale.setScalar(0.92); this.theme.add(pav3);
      const ringN = 24;
      for (let i = 0; i < ringN; i++) { const a = i / ringN * TAU + rnd(-0.1, 0.1), r = rnd(28.2, 36.5); plum(Math.cos(a) * r, Math.sin(a) * r, rnd(1.2, 1.7)); }
      for (let i = 0; i < 10; i++) { const p = polar(rnd(38, 50), Math.random() * TAU); plum(p.x, p.z, rnd(1.3, 1.75)); }
      lanterns(); rocks(16); mounds(14); grass(60);
      // 文化点缀：和伞成丛 · 雪松
      { addWagasa(this, -25.6, 6.4, 0, 0.3, 1.22); addWagasa(this, -26.8, 8.6, 1, -0.6, 1.08); addWagasa(this, -24.2, 8.6, 0, 1.0, 1.0); addWagasa(this, -27.2, 10.8, 2, 2.0, 0.95);
        addWagasa(this, 25.2, 6.4, 0, 0.2, 1.2); addWagasa(this, 27.2, 8.4, 1, -0.4, 1.05);
        const pt = this._basic(0x231c18), p1 = this._basic(0x2c3a34), p2 = this._basic(0x44524a), sn = this._basic(0xf4f1e8);
        [[-32, -17, 1.35], [33, 19, 1.3], [-25, -25, 1.2], [22, -26, 1.2], [34, -14, 1.1]].forEach(([x, z, s]) => { const pn = P.buildPine(pt, p1, p2, sn); pn.position.set(x, 0, z); pn.scale.setScalar(s); this.theme.add(pn); });
      }
      return;
    }

    // —— 其一 · 雪原桥头 ——
    const bridge = P.buildBridge(dark, mid, snow, redM, redD); bridge.position.set(0, 0, -42); bridge.scale.setScalar(1.0); this.theme.add(bridge);
    const pav = P.buildPavilion(dark, mid, redM, redD, snow, this._basic(0xe6dcc6)); pav.position.set(29, 0, -17); pav.rotation.y = -0.95; pav.scale.setScalar(1.0); this.theme.add(pav);
    [[30, 10, 1.3], [-29, -11, 1.25], [-32, 11, 1.15], [30, 24, 1.2], [-10, 31, 1.15], [11, -37, 1.25], [36, -3, 1.05], [-22, 27, 1.1], [22, 28, 1.1]].forEach(([x, z, s]) => plum(x, z, s));
    lanterns(); rocks(22); mounds(28); grass(80);
    farPlum(12, 38, 52, 1.1, 1.55);
    // 文化点缀：和伞 · 雪松 · 鹤
    { addWagasa(this, 26.6, -9.5, 0, 0.3, 1.2); addWagasa(this, 28.4, -7.4, 1, -0.5, 1.05); addWagasa(this, 24.8, -7.2, 2, 1.1, 0.95); addWagasa(this, -27.2, 13.4, 0, 2.1, 1.1);
      const pt = this._basic(0x231c18), p1 = this._basic(0x2c3a34), p2 = this._basic(0x44524a), sn = this._basic(0xf4f1e8);
      [[31, -21, 1.35], [-31, 22, 1.3], [24, 28, 1.2], [-25, -25, 1.2]].forEach(([x, z, s]) => { const pn = P.buildPine(pt, p1, p2, sn); pn.position.set(x, 0, z); pn.scale.setScalar(s); this.theme.add(pn); });
      const cw = [this._basic(0xf1ead9), this._basic(0x1a1a1f), this._basic(0xb0392a)];
      addCrane(this, cw, { cx: 0, cz: -4, r: 31, y: 15, sp: 0.085, ph: 0.8, s: 1.15 });
    }
  };

  // ================== 第三幕 · 归墟墨渊 ==================
  World.prototype._buildAct3 = function (area) {
    area = area || 0;
    const dark = this._basic(0x15151a), mid = this._basic(0x2c2c33), pale = this._basic(0xbdb6a6), redM = this._basic(0xb0392a), redD = this._basic(0x7a2418);
    const rockD = this._basic(0x1a1a1f);
    const rocks = (n) => { for (let i = 0; i < n; i++) { const p = polar(rnd(20.4, 27), Math.random() * TAU); this.theme.add(P.buildRock(p.x, p.z, rnd(0.6, 1.8), rockD)); } };
    const floaters = (n, rMin, rMax) => {
      const rockG = new THREE.DodecahedronGeometry(1, 0);
      for (let i = 0; i < n; i++) { const m = new THREE.Mesh(rockG, i % 3 === 0 ? mid : dark); const p = polar(rnd(rMin, rMax), Math.random() * TAU); m.position.set(p.x, rnd(5.5, 14), p.z); const s = rnd(0.6, 2.0); m.scale.set(s, s * rnd(0.6, 1.0), s * rnd(0.7, 1.0)); m.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3)); this.theme.add(m); this.floaters.push({ mesh: m, baseY: m.position.y, ph: rnd(0, 6.28), sp: rnd(0.4, 0.9), amp: rnd(0.35, 0.95), rs: rnd(-0.3, 0.3) }); }
    };
    const stele = (x, z, h, w, i) => { const st = P.buildStele(h, w, i % 2 ? dark : mid, i % 2 ? mid : dark, pale, redM, redD); st.position.set(x, 0, z); st.rotation.set(rnd(-0.1, 0.1), rnd(-0.55, 0.55), rnd(-0.18, 0.18)); this.theme.add(st); };
    const orb = (x, z, y) => {
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 9), redM); o.position.set(x, y || 6.6, z); this.theme.add(o);
      const rg = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.2, 6, 20), redD); rg.position.copy(o.position); rg.rotation.x = 0.4; this.theme.add(rg);
      this.floaters.push({ mesh: o, baseY: o.position.y, ph: rnd(0, 6), sp: 1.1, amp: 0.6, rs: 0.25 });
      this.floaters.push({ mesh: rg, baseY: o.position.y, ph: 0, sp: 1.1, amp: 0.6, rs: 0.25 });
    };
    const grass = (n) => { const g = new THREE.Mesh(P.buildGrassField(0x1d1d22, n, 20.0, 28), this._basicDS(0x1d1d22)); g.frustumCulled = false; this.theme.add(g); };

    if (area === 1) {
      // —— 其二 · 残碑碑林：万碑无名，皆刻前尘 ——
      for (let i = 0; i < 34; i++) { const p = polar(rnd(28.2, 42), Math.random() * TAU); stele(p.x, p.z, rnd(6, 15), rnd(1.7, 2.8), i); }
      const pillars = [[-28.5, -19, 12, 0.85], [28.5, -19, 12, 0.85], [29.5, 17, 10, 0.75], [-29.5, 17, 10, 0.75]];
      const built = pillars.map(([x, z, h, r]) => { const p = P.buildInkPillar(x, z, h, r, dark, mid, redM, redD); this.theme.add(p); return { x, z, h }; });
      this.theme.add(P.buildChain({ x: built[0].x, y: built[0].h, z: built[0].z }, { x: built[1].x, y: built[1].h, z: built[1].z }, mid));
      this.theme.add(P.buildChain({ x: built[2].x, y: built[2].h, z: built[2].z }, { x: built[3].x, y: built[3].h, z: built[3].z }, dark));
      floaters(14, 28, 40); orb(38, -23, 8); orb(-37, 24, 8);
      P.addGlyphMesh(this, '碑', 'seal', 0, -12.5, 10.5, 0.5, -0.1, false, 0.048);
      P.addGlyphMesh(this, '前', 'red', -11.5, 4.5, 6.5, 0.45, 0.25, true, 0.046);
      P.addGlyphMesh(this, '尘', 'ink', 12.0, 3.5, 7, 0.5, -0.2, true, 0.046);
      P.addGlyphMesh(this, '忘', 'red', 0, 13.0, 6.5, 0.35, 0.2, true, 0.046);
      rocks(22); grass(90);
      // 文化点缀：残破鸟居 · 枯松
      { const ink = this._basic(0x15151a), red = this._basic(0x5e1c15);
        [[30.5, 8.5, -0.5, 0.24, 1.15], [-31, -6, 2.2, -0.2, 1.1], [5, 31, 1.2, 0.16, 1.05]].forEach(([x, z, ry, rz, s]) => { const t = P.buildTorii(red, ink); t.position.set(x, 0, z); t.rotation.set(0.05, ry, rz); t.scale.setScalar(s); this.theme.add(t); });
        const pt = this._basic(0x15151a), p1 = this._basic(0x1c2420), p2 = this._basic(0x2a332c);
        [[-32, 16, 1.25], [33, -22, 1.2], [27, 28, 1.1]].forEach(([x, z, s]) => { const pn = P.buildPine(pt, p1, p2, null); pn.position.set(x, 0, z); pn.scale.setScalar(s); this.theme.add(pn); });
      }
      return;
    }

    if (area === 2) {
      // —— 其三 · 无相归墟：四柱锁链，巨笔悬空，赤珠如眼 ——
      const R = 28.5;
      const pillars = [[0, -R, 15, 1.0], [R, 0, 14, 0.95], [0, R, 14, 0.95], [-R, 0, 15, 1.0]];
      const built = pillars.map(([x, z, h, r]) => { const p = P.buildInkPillar(x, z, h, r, dark, mid, redM, redD); this.theme.add(p); return { x, z, h }; });
      for (let i = 0; i < 4; i++) { const a = built[i], b = built[(i + 1) % 4]; this.theme.add(P.buildChain({ x: a.x, y: a.h, z: a.z }, { x: b.x, y: b.h, z: b.z }, i % 2 ? dark : mid)); }
      const brush = P.buildGiantBrush(dark, mid, redM); brush.position.set(0, 0, -38); brush.rotation.set(0.1, 0.3, -0.3); brush.scale.setScalar(1.5); this.theme.add(brush);
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + 0.22, r = rnd(33, 45); stele(Math.cos(a) * r, Math.sin(a) * r, rnd(8, 17), rnd(2, 2.9), i); }
      orb(40, -22, 8); orb(-40, -22, 8); orb(38, 26, 7); orb(-38, 26, 7);
      floaters(24, 29, 44);
      P.addGlyphMesh(this, '无', 'seal', -3.6, -12.5, 10.5, 0.55, -0.06, false, 0.05);
      P.addGlyphMesh(this, '相', 'seal', 5.2, -12.5, 10.5, 0.55, 0.06, false, 0.05);
      P.addGlyphMesh(this, '归', 'red', -11.5, 5.0, 7, 0.45, 0.25, true, 0.046);
      P.addGlyphMesh(this, '墟', 'red', 11.5, 5.0, 7, 0.45, -0.25, true, 0.046);
      P.addGlyphMesh(this, '墨', 'ink', 0, 13.5, 7.5, 0.45, 0.1, true, 0.046);
      rocks(18); grass(70);
      // 文化点缀：枯山水 · 归墟鸟居 · 枯松
      { zenGarden(this, 0, 2.5, 0x1d1d23); zenGarden(this, -6.5, 1.8, 0x202027); zenGarden(this, 6.8, 1.5, 0x202027);
        const ink = this._basic(0x111116), red = this._basic(0x6e2018);
        for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.78, r = 28.5 + (i % 2) * 2.2; const t = P.buildTorii(red, ink); t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); t.rotation.y = -a - Math.PI / 2; t.rotation.z = (i % 2 ? 1 : -1) * 0.06; t.scale.setScalar(1.2); this.theme.add(t); }
        const pt = this._basic(0x15151a), p1 = this._basic(0x1c2420), p2 = this._basic(0x2a332c);
        [[-33, -12, 1.3], [33, 14, 1.25]].forEach(([x, z, s]) => { const pn = P.buildPine(pt, p1, p2, null); pn.position.set(x, 0, z); pn.scale.setScalar(s); this.theme.add(pn); });
      }
      return;
    }

    // —— 其一 · 墨渊外环 ——
    for (let i = 0; i < 20; i++) { const a = i / 20 * TAU + rnd(-0.1, 0.1), r = rnd(28.2, 38); stele(Math.cos(a) * r, Math.sin(a) * r, rnd(6, 12.5), rnd(1.7, 2.5), i); }
    const brush = P.buildGiantBrush(dark, mid, redM); brush.position.set(28, 0, -13); brush.rotation.set(0.16, 0.4, -0.4); this.theme.add(brush);
    const pillars = [[-28, -19, 12, 0.85], [-34, -5, 10, 0.75], [28.5, -21.5, 12.5, 0.85], [34, -9, 10, 0.75], [28, 18, 9, 0.7], [-28.5, 18, 9.5, 0.75]];
    const built = pillars.map(([x, z, h, r]) => { const p = P.buildInkPillar(x, z, h, r, dark, mid, redM, redD); this.theme.add(p); return { x, z, h }; });
    this.theme.add(P.buildChain({ x: built[0].x, y: built[0].h, z: built[0].z }, { x: built[1].x, y: built[1].h, z: built[1].z }, dark));
    this.theme.add(P.buildChain({ x: built[2].x, y: built[2].h, z: built[2].z }, { x: built[3].x, y: built[3].h, z: built[3].z }, dark));
    this.theme.add(P.buildChain({ x: built[0].x, y: built[0].h, z: built[0].z }, { x: built[2].x, y: built[2].h, z: built[2].z }, mid));
    this.theme.add(P.buildChain({ x: built[4].x, y: built[4].h, z: built[4].z }, { x: built[5].x, y: built[5].h, z: built[5].z }, mid));
    floaters(20, 28, 42); orb(38, -25, 8); orb(-37, 22, 8);
    P.addGlyphMesh(this, '封', 'seal', 0, -12.5, 10.5, 0.5, -0.1, false, 0.048);
    P.addGlyphMesh(this, '渊', 'red', -11.5, 4.5, 6.5, 0.45, 0.25, true, 0.046);
    P.addGlyphMesh(this, '无', 'ink', 12.0, 3.5, 7, 0.5, -0.2, true, 0.046);
    P.addGlyphMesh(this, '灭', 'red', 0, 13.0, 6.5, 0.35, 0.2, true, 0.046);
    rocks(20); grass(80);
    // 文化点缀：残破鸟居 · 枯松
    { const ink = this._basic(0x15151a), red = this._basic(0x5e1c15);
      [[30, -7, -0.65, 0.2, 1.15], [-30.5, 6, 2.4, -0.25, 1.1]].forEach(([x, z, ry, rz, s]) => { const t = P.buildTorii(red, ink); t.position.set(x, 0, z); t.rotation.set(0.04, ry, rz); t.scale.setScalar(s); this.theme.add(t); });
      const pt = this._basic(0x15151a), p1 = this._basic(0x1c2420), p2 = this._basic(0x2a332c);
      [[-32, -22, 1.25], [33, 20, 1.2]].forEach(([x, z, s]) => { const pn = P.buildPine(pt, p1, p2, null); pn.position.set(x, 0, z); pn.scale.setScalar(s); this.theme.add(pn); });
    }
  };
})();