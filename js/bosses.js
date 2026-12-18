/* 墨江湖 · 三幕首领法相：墨傀将 / 墨煞·丹青 / 无相 */
(function () {
  const PAL = InkFX.PAL;
  const { G, M, part, cylGeo, torusFlat, makeRibbon } = InkModels;

  function eyes(parent, x, y, z, r, gap) {
    part(parent, G.sph, M.glow, -(gap || 0.1), y, z, r, r * 1.15, r * 0.6);
    part(parent, G.sph, M.glow, (gap || 0.1), y, z, r, r * 1.15, r * 0.6);
  }

  // ================= 墨傀将 =================
  function createGeneral() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    // 袍身
    part(visual, cylGeo(0.62, 1.08, 2.2, 12), M.ink, 0, 1.1, 0);
    part(visual, G.sph, M.ink, 0, 0.34, 0, 1.08, 0.46, 1.02);
    part(visual, G.sph, M.ink2, 0, 0.16, 0.3, 0.75, 0.2, 0.72);
    // 胸甲
    part(visual, G.box, M.ink2, 0, 2.1, 0.04, 1.24, 0.86, 0.92, 0.05, 0, 0);
    part(visual, G.box, M.paperDim, 0, 2.16, 0.5, 0.62, 0.5, 0.09);
    part(visual, G.torus, M.red, 0, 2.16, 0.56, 0.25, 0.25, 0.25);
    part(visual, G.sph, M.glow, 0, 2.16, 0.58, 0.09, 0.09, 0.05);
    // 肩甲
    for (const s of [-1, 1]) {
      part(visual, G.sph, M.ink, s * 1.0, 2.45, 0, 0.6, 0.44, 0.6);
      part(visual, G.cone, M.redDeep, s * 1.18, 2.76, 0, 0.2, 0.56, 0.2, 0, 0, -s * 0.55);
      part(visual, torusFlat(0.5, 0.06, 18), M.ink2, s * 1.0, 2.2, 0, 1, 1, 1);
    }
    // 披风飘带
    visual.add(makeRibbon({ length: 3.6, width: 1.05, color: PAL.red, tip: PAL.redDeep, amp: 0.34, speed: 3.6, droop: 0.3, pos: [0, 2.62, -0.55] }));
    visual.add(makeRibbon({ length: 3.2, width: 0.62, color: 0x232328, tip: 0x0c0c10, amp: 0.3, speed: 4.1, droop: 0.25, pos: [-0.5, 2.5, -0.52] }));
    visual.add(makeRibbon({ length: 3.2, width: 0.62, color: 0x232328, tip: 0x0c0c10, amp: 0.3, speed: 4.4, droop: 0.25, pos: [0.5, 2.5, -0.52] }));
    // 头
    const head = new THREE.Group(); head.position.set(0, 3.05, 0.04); visual.add(head);
    part(head, G.sph, M.paper, 0, 0, 0.05, 0.36, 0.43, 0.3);
    part(head, G.sph, M.ink, 0, 0.12, -0.08, 0.41, 0.38, 0.35);
    eyes(head, 0, 0.04, 0.32, 0.055, 0.145);
    part(head, G.box, M.ink, 0, 0.18, 0.33, 0.36, 0.055, 0.05, 0, 0, -0.28);
    part(head, G.box, M.red, 0, 0.0, 0.355, 0.045, 0.24, 0.03);
    part(head, G.box, M.ink, 0, -0.2, 0.3, 0.2, 0.03, 0.035);
    // 双角盔
    for (const s of [-1, 1]) {
      part(head, G.cone, M.redDeep, s * 0.34, 0.42, -0.02, 0.1, 0.62, 0.1, 0.05, 0, -s * 0.72);
      part(head, G.cone, M.redDeep, s * 0.55, 0.66, -0.04, 0.065, 0.42, 0.065, 0.05, 0, s * 0.35);
    }
    part(head, G.cone, M.red, 0, 0.55, 0.02, 0.07, 0.32, 0.07);
    // 右臂 + 偃月刀
    const armR = new THREE.Group(); armR.position.set(0.98, 2.36, 0); visual.add(armR);
    part(armR, cylGeo(0.22, 0.3, 1.3, 8), M.ink, 0.04, -0.65, 0);
    part(armR, G.sph, M.ink2, 0.06, -1.36, 0, 0.32, 0.3, 0.32);
    part(armR, torusFlat(0.27, 0.05, 14), M.red, 0.04, -1.08, 0);
    const glaive = new THREE.Group(); glaive.position.set(0.06, -1.36, 0.05); armR.add(glaive);
    part(glaive, G.cyl8, M.ink2, 0, -0.5, 0, 0.06, 3.5, 0.06);
    part(glaive, G.sph, M.red, 0, 1.26, 0, 0.1, 0.12, 0.1);
    part(glaive, G.box, M.steel, 0, -2.55, 0.06, 0.56, 1.55, 0.075);
    part(glaive, G.cone4, M.steel, 0.16, -3.5, 0.06, 0.34, 0.56, 0.06, Math.PI, 0, 0.2);
    part(glaive, G.box, M.ink2, -0.16, -2.55, 0.08, 0.16, 1.4, 0.085);
    part(glaive, G.torus, M.red, 0.24, -1.86, 0.02, 0.2, 0.2, 0.14);
    armR.rotation.set(-0.2, 0, 0.24);
    // 左臂
    const armL = new THREE.Group(); armL.position.set(-0.98, 2.36, 0); visual.add(armL);
    part(armL, cylGeo(0.22, 0.3, 1.3, 8), M.ink, -0.04, -0.65, 0);
    part(armL, G.sph, M.ink2, -0.06, -1.36, 0, 0.34, 0.32, 0.34);
    part(armL, torusFlat(0.27, 0.05, 14), M.red, -0.04, -1.08, 0);
    armL.rotation.set(-0.1, 0, -0.3);
    visual.scale.setScalar(1.25);
    return { group, visual, head, armR, armL, glaive, radius: 1.7, height: 5.0, type: 'general' };
  }

  // ================= 墨煞·丹青 =================
  function createPainter() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    // 下身墨雾（倒锥）
    part(visual, G.cone, M.ink, 0, 1.05, 0, 0.66, 1.7, 0.66, Math.PI, 0, 0);
    part(visual, G.sph, M.ink, 0, 1.85, 0, 0.72, 0.5, 0.66);
    visual.add(makeRibbon({ length: 2.4, width: 0.5, color: 0x1b1b20, tip: 0x08080a, amp: 0.3, speed: 3.6, droop: 0.9, pos: [0, 1.6, -0.35] }));
    visual.add(makeRibbon({ length: 2.0, width: 0.34, color: 0x2b2b32, tip: 0x0d0d11, amp: 0.34, speed: 4.2, droop: 0.8, pos: [-0.4, 1.5, -0.3] }));
    visual.add(makeRibbon({ length: 2.0, width: 0.34, color: 0x2b2b32, tip: 0x0d0d11, amp: 0.34, speed: 4.5, droop: 0.8, pos: [0.4, 1.5, -0.3] }));
    // 袍身
    part(visual, cylGeo(0.36, 0.64, 1.75, 12), M.ink2, 0, 2.12, 0);
    // 画卷缠身
    part(visual, G.box, M.paper, 0, 2.44, 0.44, 0.94, 0.56, 0.08, 0.06, 0, 0.05);
    part(visual, G.box, M.paperDim, -0.3, 2.42, 0.49, 0.22, 0.42, 0.02, 0.06, 0, 0.05);
    part(visual, G.box, M.red, 0.2, 2.5, 0.52, 0.1, 0.22, 0.025, 0.06, 0, 0.05);
    part(visual, G.box, M.redDeep, 0.2, 2.3, 0.52, 0.22, 0.04, 0.025, 0.06, 0, 0.05);
    part(visual, G.box, M.ink, 0.05, 2.46, 0.53, 0.4, 0.035, 0.02, 0.06, 0, 0.05);
    // 肩
    part(visual, G.sph, M.ink, -0.52, 2.82, 0, 0.3, 0.26, 0.3);
    part(visual, G.sph, M.ink, 0.52, 2.82, 0, 0.3, 0.26, 0.3);
    // 背光墨环
    part(visual, G.torus, M.ink, 0, 2.75, -0.62, 1.18, 1.18, 0.55);
    part(visual, G.torus, M.paperDim, 0, 2.75, -0.66, 0.92, 0.92, 0.3);
    part(visual, G.torus, M.red, 0, 2.75, -0.64, 1.34, 1.34, 0.16);
    // 头
    const head = new THREE.Group(); head.position.set(0, 3.58, 0.02); visual.add(head);
    part(head, G.sph, M.paper, 0, 0, 0.05, 0.3, 0.37, 0.27);
    part(head, G.sph, M.ink, 0, 0.1, -0.08, 0.35, 0.36, 0.3);
    part(head, G.sph, M.ink, 0, 0.46, -0.08, 0.13, 0.15, 0.13);
    part(head, G.cone, M.red, 0, 0.66, -0.08, 0.045, 0.26, 0.045, 0, 0, 0.2);
    eyes(head, 0, 0.03, 0.3, 0.05, 0.12);
    part(head, G.box, M.red, 0, 0.2, 0.31, 0.05, 0.2, 0.025, 0, 0, 0);
    part(head, G.box, M.ink, 0, 0.08, 0.32, 0.32, 0.045, 0.04, 0, 0, 0.12);
    part(head, G.box, M.ink, 0, 0.08, 0.32, 0.32, 0.045, 0.04, 0, 0, -0.12);
    part(head, G.box, M.redDeep, 0, -0.18, 0.29, 0.06, 0.26, 0.03, 0, 0, 0);
    // 长发
    visual.add(makeRibbon({ length: 1.7, width: 0.25, color: 0x1a1a1f, tip: 0x09090b, amp: 0.18, speed: 4.0, droop: 0.5, pos: [-0.2, 3.6, -0.22] }));
    visual.add(makeRibbon({ length: 1.6, width: 0.22, color: 0x1a1a1f, tip: 0x09090b, amp: 0.2, speed: 4.4, droop: 0.5, pos: [0.2, 3.6, -0.22] }));
    // 右臂执巨笔
    const armR = new THREE.Group(); armR.position.set(0.56, 2.82, 0); visual.add(armR);
    part(armR, cylGeo(0.13, 0.27, 1.25, 8), M.ink, 0.05, -0.62, 0);
    part(armR, G.sph, M.ink, 0.06, -1.28, 0, 0.16, 0.15, 0.16);
    const brush = new THREE.Group(); brush.position.set(0.06, -1.28, 0.05); armR.add(brush);
    part(brush, G.cyl8, M.ink2, 0, -0.3, 0, 0.065, 2.5, 0.065);
    part(brush, G.sph, M.red, 0, 1.0, 0, 0.09, 0.11, 0.09);
    part(brush, G.cyl8, M.red, 0, -1.52, 0, 0.11, 0.24, 0.11);
    part(brush, G.cone, M.ink, 0, -2.1, 0, 0.26, 0.95, 0.26, Math.PI, 0, 0);
    part(brush, G.sph, M.ink, 0, -2.5, 0, 0.12, 0.16, 0.12);
    armR.rotation.set(-0.25, 0, 0.3);
    // 左臂 + 符纸
    const armL = new THREE.Group(); armL.position.set(-0.56, 2.82, 0); visual.add(armL);
    part(armL, cylGeo(0.13, 0.27, 1.25, 8), M.ink, -0.05, -0.62, 0);
    part(armL, G.sph, M.paper, -0.06, -1.28, 0, 0.15, 0.14, 0.15);
    part(armL, G.box, M.paper, -0.08, -1.62, 0.04, 0.2, 0.44, 0.025, 0.1, 0, -0.1);
    part(armL, G.box, M.red, -0.08, -1.58, 0.06, 0.1, 0.12, 0.02, 0.1, 0, -0.1);
    armL.rotation.set(-0.2, 0, -0.34);
    // 环绕墨珠
    const orbit = new THREE.Group(); orbit.position.set(0, 2.7, 0); visual.add(orbit);
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3;
      part(orbit, G.sph, M.ink, Math.cos(a) * 1.5, Math.sin(a * 2) * 0.25, Math.sin(a) * 1.5, 0.15, 0.15, 0.15);
      part(orbit, G.sph, M.glow, Math.cos(a) * 1.5, Math.sin(a * 2) * 0.25, Math.sin(a) * 1.5, 0.06, 0.06, 0.06);
    }
    visual.scale.setScalar(1.22);
    return { group, visual, head, armR, armL, brush, orbit, radius: 1.6, height: 4.9, hover: 0.45, type: 'painter' };
  }

  // ================= 无相 =================
  function createWuxiang() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    // 墨渊法身
    part(visual, cylGeo(0.6, 1.28, 2.8, 14), M.ink, 0, 1.78, 0);
    part(visual, G.sph, M.ink, 0, 0.55, 0, 1.3, 0.55, 1.2);
    // 破碎下摆
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + 0.3;
      part(visual, G.cone, M.ink, Math.cos(a) * 1.05, 0.2 + (i % 2) * 0.08, Math.sin(a) * 1.0, 0.26, 1.2 + (i % 3) * 0.25, 0.26, Math.PI, 0, 0);
    }
    // 胸前纸白交领与朱砂
    part(visual, G.box, M.paper, 0.2, 2.95, 0.52, 0.14, 0.9, 0.05, 0, 0, -0.34);
    part(visual, G.box, M.paper, -0.2, 2.95, 0.52, 0.14, 0.9, 0.05, 0, 0, 0.34);
    part(visual, G.box, M.red, 0, 2.5, 0.6, 0.09, 0.95, 0.04);
    part(visual, G.box, M.red, 0, 2.85, 0.59, 0.42, 0.08, 0.04);
    part(visual, G.torus, M.red, 0, 2.86, 0.58, 0.23, 0.23, 0.3);
    // 肩
    for (const s of [-1, 1]) {
      part(visual, G.sph, M.ink, s * 1.02, 3.1, 0, 0.65, 0.4, 0.62);
      part(visual, G.cone, M.ink2, s * 1.32, 3.32, 0, 0.22, 0.55, 0.22, 0, 0, -s * 0.85);
    }
    // 飘带（纸白 + 朱红）
    visual.add(makeRibbon({ length: 4.2, width: 0.85, color: PAL.paperLight, tip: PAL.paperDark, amp: 0.36, speed: 3.3, droop: 0.3, pos: [-0.45, 3.25, -0.5] }));
    visual.add(makeRibbon({ length: 3.8, width: 0.6, color: PAL.red, tip: PAL.redDeep, amp: 0.34, speed: 3.8, droop: 0.3, pos: [0.45, 3.25, -0.5] }));
    visual.add(makeRibbon({ length: 3.4, width: 0.7, color: 0x1c1c21, tip: 0x07070a, amp: 0.3, speed: 4.2, droop: 0.25, pos: [0, 3.15, -0.55] }));
    // 无面之首
    const head = new THREE.Group(); head.position.set(0, 4.12, 0.03); visual.add(head);
    part(head, G.sph, M.paper, 0, 0, 0.06, 0.42, 0.56, 0.35);
    part(head, G.sph, M.ink, 0, 0.12, -0.1, 0.48, 0.52, 0.36);
    part(head, G.box, M.red, 0.02, 0.02, 0.4, 0.045, 0.62, 0.035, 0, 0, 0.06);
    part(head, G.box, M.red, -0.13, 0.17, 0.385, 0.2, 0.035, 0.035, 0, 0, 0.35);
    part(head, G.box, M.redDeep, 0.12, -0.2, 0.37, 0.16, 0.03, 0.03, 0, 0, -0.3);
    // 无相之冠（悬环）
    part(head, G.torus, M.ink, 0, 0.72, -0.02, 0.6, 0.32, 0.5);
    part(head, G.torus, M.red, 0, 0.72, -0.02, 0.68, 0.36, 0.3);
    part(head, G.sph, M.glow, 0, 0.98, 0.02, 0.075, 0.11, 0.075);
    // 双臂
    const armR = new THREE.Group(); armR.position.set(1.0, 3.0, 0); visual.add(armR);
    part(armR, cylGeo(0.2, 0.4, 1.7, 8), M.ink, 0.18, -0.82, 0.12, 1, 1, 1, -0.15, 0, 0.15);
    part(armR, G.sph, M.paper, 0.3, -1.7, 0.26, 0.2, 0.19, 0.2);
    for (let i = 0; i < 3; i++) part(armR, G.cone, M.paper, 0.22 + i * 0.08, -1.95, 0.3, 0.045, 0.36, 0.045, Math.PI, 0, 0.15 * (i - 1));
    armR.rotation.set(-0.35, 0, 0.5);
    const armL = new THREE.Group(); armL.position.set(-1.0, 3.0, 0); visual.add(armL);
    part(armL, cylGeo(0.2, 0.4, 1.7, 8), M.ink, -0.18, -0.82, 0.12, 1, 1, 1, -0.15, 0, -0.15);
    part(armL, G.sph, M.paper, -0.3, -1.7, 0.26, 0.2, 0.19, 0.2);
    for (let i = 0; i < 3; i++) part(armL, G.cone, M.paper, -0.22 - i * 0.08, -1.95, 0.3, 0.045, 0.36, 0.045, Math.PI, 0, -0.15 * (i - 1));
    armL.rotation.set(-0.35, 0, -0.5);
    // 环绕墨刃
    const orbit = new THREE.Group(); orbit.position.set(0, 2.6, 0); visual.add(orbit);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      const b = new THREE.Group(); b.position.set(Math.cos(a) * 2.1, 0, Math.sin(a) * 2.1); b.rotation.y = -a; orbit.add(b);
      part(b, G.box, M.steel, 0, 0, 0, 0.11, 1.7, 0.045);
      part(b, G.box, M.ink2, 0, 0, 0.03, 0.15, 0.5, 0.05);
      part(b, G.cone4, M.steel, 0, 1.02, 0, 0.075, 0.34, 0.04);
      part(b, G.sph, M.glow, 0, -0.72, 0, 0.07, 0.07, 0.07);
    }
    visual.scale.setScalar(1.2);
    return { group, visual, head, armR, armL, orbit, radius: 1.85, height: 5.6, type: 'wuxiang' };
  }

// ================= 墨虎 · 山君（第一幕小魁首） =================
  function createTiger() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    // 躯干
    part(visual, G.sph, M.ink, 0, 1.62, 0, 0.80, 0.76, 1.42);
    part(visual, G.sph, M.ink, 0, 1.70, 0.95, 0.74, 0.70, 0.68);
    part(visual, G.sph, M.ink, 0, 1.56, -0.98, 0.76, 0.72, 0.80);
    part(visual, G.sph, M.ink2, 0, 1.34, 0.25, 0.56, 0.42, 1.0);       // 腹
    part(visual, G.sph, M.paperDim, 0, 1.52, 1.28, 0.46, 0.46, 0.3);   // 胸白
    // 斑纹（墨色块）
    for (let i = 0; i < 5; i++) part(visual, G.box, M.ink2, 0, 2.32 - Math.abs(i - 2) * 0.03, 0.85 - i * 0.52, 0.52 + (i % 2) * 0.2, 0.07, 0.16, 0.05, 0, 0);
    part(visual, torusFlat(0.62, 0.06, 20), M.red, 0, 1.48, 0.86, 1, 1, 1, 0.1, 0, 0);  // 朱红项圈
    part(visual, G.sph, M.red, 0, 1.34, 1.3, 0.12, 0.12, 0.08);                        // 铃
    // 头
    const head = new THREE.Group(); head.position.set(0, 2.12, 1.42); visual.add(head);
    part(head, G.sph, M.ink, 0, 0.02, 0, 0.62, 0.56, 0.62);
    part(head, G.sph, M.paper, 0.22, 0.02, 0.40, 0.26, 0.24, 0.18, 0, 0.25, 0);
    part(head, G.sph, M.paper, -0.22, 0.02, 0.40, 0.26, 0.24, 0.18, 0, -0.25, 0);
    part(head, G.sph, M.paperDim, 0, -0.14, 0.56, 0.3, 0.22, 0.3);
    part(head, G.sph, M.ink, 0, -0.04, 0.82, 0.11, 0.085, 0.09);
    part(head, G.sph, M.glow, 0.25, 0.17, 0.47, 0.08, 0.055, 0.05);
    part(head, G.sph, M.glow, -0.25, 0.17, 0.47, 0.08, 0.055, 0.05);
    part(head, G.box, M.ink2, 0.25, 0.27, 0.46, 0.26, 0.07, 0.08, 0, 0, -0.3);
    part(head, G.box, M.ink2, -0.25, 0.27, 0.46, 0.26, 0.07, 0.08, 0, 0, 0.3);
    // 额上「王」字朱纹
    part(head, G.box, M.red, 0, 0.46, 0.44, 0.28, 0.04, 0.04, -0.35, 0, 0);
    part(head, G.box, M.red, 0, 0.39, 0.49, 0.22, 0.04, 0.04, -0.35, 0, 0);
    part(head, G.box, M.red, 0, 0.32, 0.53, 0.28, 0.04, 0.04, -0.35, 0, 0);
    part(head, G.box, M.red, 0, 0.40, 0.50, 0.045, 0.17, 0.04, -0.35, 0, 0);
    // 耳
    part(head, G.cone, M.ink, 0.44, 0.52, -0.04, 0.17, 0.36, 0.11, -0.1, 0, 0.34);
    part(head, G.cone, M.ink, -0.44, 0.52, -0.04, 0.17, 0.36, 0.11, -0.1, 0, -0.34);
    part(head, G.cone, M.paperDim, 0.44, 0.5, 0.01, 0.09, 0.22, 0.06, -0.1, 0, 0.34);
    part(head, G.cone, M.paperDim, -0.44, 0.5, 0.01, 0.09, 0.22, 0.06, -0.1, 0, -0.34);
    // 上獠牙
    for (const s of [-1, 1]) { part(head, G.cone, M.paper, s * 0.18, -0.24, 0.72, 0.07, 0.32, 0.07, Math.PI - 0.08, 0, 0); part(head, G.cone, M.paper, s * 0.1, -0.22, 0.82, 0.04, 0.16, 0.04, Math.PI, 0, 0); }
    // 下颌
    const jaw = new THREE.Group(); jaw.position.set(0, -0.28, 0.3); head.add(jaw);
    part(jaw, G.sph, M.ink, 0, -0.04, 0.26, 0.32, 0.14, 0.34);
    part(jaw, G.sph, M.ink, 0, -0.08, 0.52, 0.2, 0.1, 0.16);
    for (const s of [-1, 1]) part(jaw, G.cone, M.paper, s * 0.15, 0.04, 0.5, 0.055, 0.22, 0.05, 0.1, 0, 0);
    // 四肢
    const legs = [];
    const mkLeg = (x, z, front) => {
      const g = new THREE.Group(); g.position.set(x, 1.22, z); visual.add(g);
      part(g, G.sph, M.ink, 0, -0.42, 0.02, 0.27, 0.5, 0.32);
      part(g, G.sph, M.ink2, 0, -0.92, 0.1, 0.2, 0.34, 0.22);
      part(g, G.sph, M.ink, 0, -1.16, 0.18, 0.3, 0.18, 0.36);
      for (let k = -1; k <= 1; k++) part(g, G.cone, M.paper, k * 0.13, -1.16, 0.44, 0.06, 0.26, 0.06, 1.9, k * 0.2, 0);
      legs.push(g);
    };
    mkLeg(0.56, 0.86, true); mkLeg(-0.56, 0.86, true); mkLeg(0.58, -0.92, false); mkLeg(-0.58, -0.92, false);
    // 尾
    const tail = new THREE.Group(); tail.position.set(0, 1.78, -1.7); visual.add(tail);
    for (let i = 0; i < 5; i++) { const c = new THREE.Group(); c.position.set(0, i === 0 ? 0 : 0.22, i === 0 ? 0 : -0.34); tail.add(c); part(c, G.sph, M.ink, 0, 0.06, -0.18, 0.14 - i * 0.015, 0.14 - i * 0.015, 0.26, 0, 0, 0); part(c, G.sph, M.ink2, 0, 0.1, -0.32, 0.09, 0.08, 0.08); }
    part(tail, G.sph, M.paperDim, 0, 0.36, -1.76, 0.12, 0.14, 0.2);
    visual.scale.setScalar(1.12);
    return { group, visual, head, jaw, legs, tail, radius: 1.55, height: 3.0, type: 'tiger' };
  }

  // ================= 纸伞妖姬（第二幕小魁首） =================
  function createBride() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    part(visual, cylGeo(0.46, 1.02, 2.3, 12), M.ink, 0, 1.15, 0);
    part(visual, G.sph, M.ink, 0, 0.32, 0, 0.98, 0.36, 0.92);
    part(visual, G.sph, M.paperDim, 0, 0.36, 0.32, 0.62, 0.3, 0.52);
    part(visual, cylGeo(0.36, 0.44, 0.42, 10), M.ink2, 0, 2.05, 0);
    part(visual, cylGeo(0.44, 0.5, 0.16, 12), M.red, 0, 1.42, 0);
    part(visual, G.sph, M.red, 0.32, 1.36, 0.3, 0.16, 0.14, 0.12);
    // 纸白交领与长袖飘带
    part(visual, G.box, M.paper, 0.11, 2.0, 0.34, 0.09, 0.42, 0.04, 0, 0, -0.4);
    part(visual, G.box, M.paper, -0.11, 2.0, 0.34, 0.09, 0.42, 0.04, 0, 0, 0.4);
    visual.add(makeRibbon({ length: 2.4, width: 0.3, color: PAL.paperLight, tip: PAL.paperDark, droop: 0.08, amp: 0.3, speed: 5.0, pos: [0.1, 2.0, -0.34], rot: [0.1, 0.4, 0] }));
    visual.add(makeRibbon({ length: 1.9, width: 0.2, color: PAL.red, tip: PAL.redDeep, droop: 0.06, amp: 0.3, speed: 5.8, pos: [-0.14, 1.9, -0.3], rot: [0.1, -0.4, 0] }));
    // 头
    const head = new THREE.Group(); head.position.set(0, 2.92, 0.02); visual.add(head);
    part(head, G.sph, M.paper, 0, 0, 0, 0.32, 0.36, 0.31);
    part(head, G.sph, M.ink, 0, 0.1, -0.08, 0.36, 0.38, 0.32);
    part(head, G.sph, M.ink, 0, 0.02, -0.24, 0.3, 0.62, 0.2);          // 长发
    part(head, G.box, M.ink, 0, -0.22, 0.26, 0.5, 0.3, 0.2, 0.1, 0, 0); // 垂帘刘海
    part(head, G.sph, M.glow, 0.11, 0.02, 0.29, 0.045, 0.032, 0.03);
    part(head, G.sph, M.glow, -0.11, 0.02, 0.29, 0.045, 0.032, 0.03);
    part(head, G.box, M.red, 0, -0.13, 0.3, 0.085, 0.035, 0.03);
    part(head, G.box, M.red, 0, 0.2, 0.3, 0.04, 0.09, 0.03);
    part(head, G.cone, M.red, 0.3, 0.3, -0.06, 0.05, 0.36, 0.05, -0.5, 0, -0.6);
    part(head, G.cone, M.red, -0.3, 0.3, -0.06, 0.05, 0.36, 0.05, -0.5, 0, 0.6);
    part(head, G.sph, M.red, 0.36, 0.4, -0.1, 0.07, 0.07, 0.07);
    // 臂
    const armR = new THREE.Group(); armR.position.set(0.46, 2.35, 0.05); visual.add(armR);
    part(armR, G.sph, M.ink2, 0, 0, 0, 0.2, 0.2, 0.2);
    part(armR, cylGeo(0.13, 0.22, 0.76, 8), M.ink, 0, -0.38, 0);
    part(armR, G.sph, M.paper, 0, -0.78, 0, 0.15, 0.14, 0.15);
    armR.rotation.set(-0.5, 0.1, 0.35);
    // 油纸伞（挂在右手，可旋转）
    const umbrella = new THREE.Group(); umbrella.position.set(0, -0.78, 0.1); armR.add(umbrella);
    part(umbrella, G.cyl8, M.ink2, 0, 0.7, 0, 0.05, 2.7, 0.05);
    part(umbrella, G.cone, M.paperDim, 0, 2.15, 0, 2.0, 0.62, 2.0);
    part(umbrella, torusFlat(1.94, 0.07, 30), M.red, 0, 1.85, 0);
    part(umbrella, torusFlat(1.1, 0.045, 24), M.ink2, 0, 2.1, 0);
    part(umbrella, G.sph, M.ink, 0, 2.5, 0, 0.12, 0.12, 0.12);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; part(umbrella, G.box, M.red, Math.cos(a) * 1.2, 2.04, Math.sin(a) * 1.2, 0.05, 0.04, 1.5, 0, -a + Math.PI / 2, 0.24); }
    const armL = new THREE.Group(); armL.position.set(-0.46, 2.35, 0.05); visual.add(armL);
    part(armL, G.sph, M.ink2, 0, 0, 0, 0.2, 0.2, 0.2);
    part(armL, cylGeo(0.13, 0.22, 0.76, 8), M.ink, 0, -0.38, 0);
    part(armL, G.sph, M.paper, 0, -0.78, 0, 0.15, 0.14, 0.15);
    armL.rotation.set(0.1, 0, -0.4);
    // 环绕符纸
    const orbit = new THREE.Group(); orbit.position.set(0, 2.1, 0); visual.add(orbit);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const b = new THREE.Group(); b.position.set(Math.cos(a) * 1.9, 0.3 * Math.sin(a * 2), Math.sin(a) * 1.9); b.rotation.y = -a; orbit.add(b); part(b, G.box, M.paper, 0, 0, 0, 0.22, 0.62, 0.03); part(b, G.box, M.red, 0, 0.08, 0.02, 0.1, 0.12, 0.02); part(b, G.box, M.ink, 0, -0.12, 0.02, 0.14, 0.03, 0.02); }
    visual.scale.setScalar(1.08);
    return { group, visual, head, armR, armL, umbrella, orbit, radius: 1.2, height: 3.4, type: 'bride' };
  }

  // ================= 铁面判官（第三幕小魁首） =================
  function createJudge() {
    const group = new THREE.Group(); const visual = new THREE.Group(); group.add(visual);
    part(visual, cylGeo(0.72, 1.22, 2.4, 12), M.ink, 0, 1.2, 0);
    part(visual, G.sph, M.ink, 0, 0.36, 0, 1.22, 0.46, 1.16);
    part(visual, cylGeo(0.7, 0.82, 0.6, 10), M.ink2, 0, 2.3, 0);
    for (const s of [-1, 1]) part(visual, G.sph, M.ink2, s * 0.78, 2.42, 0, 0.36, 0.3, 0.38);
    // 胸前补子与朱带
    part(visual, G.box, M.paperDim, 0, 1.78, 0.68, 0.56, 0.56, 0.06);
    part(visual, G.box, M.red, 0, 1.78, 0.72, 0.26, 0.26, 0.03, 0, 0, Math.PI / 4);
    part(visual, G.box, M.ink, 0, 1.64, 0.58, 1.05, 0.3, 0.24);
    part(visual, cylGeo(0.86, 0.9, 0.18, 12), M.red, 0, 1.32, 0);
    // 头：纸面 + 铁面 + 乌纱帽
    const head = new THREE.Group(); head.position.set(0, 3.02, 0.02); visual.add(head);
    part(head, G.sph, M.paper, 0, 0, 0, 0.35, 0.38, 0.34);
    part(head, G.sph, M.ink, 0, 0.12, -0.08, 0.38, 0.4, 0.34);
    part(head, G.box, M.ink2, 0, 0.08, 0.28, 0.5, 0.26, 0.12);          // 铁面遮目
    part(head, G.sph, M.glow, 0.12, 0.08, 0.35, 0.05, 0.03, 0.03);
    part(head, G.sph, M.glow, -0.12, 0.08, 0.35, 0.05, 0.03, 0.03);
    part(head, G.cone, M.ink, 0, -0.34, 0.2, 0.2, 0.62, 0.12, Math.PI, 0, 0); // 长髯
    part(head, G.cone, M.ink, 0.18, -0.28, 0.14, 0.09, 0.42, 0.08, Math.PI - 0.2, 0, 0.25);
    part(head, G.cone, M.ink, -0.18, -0.28, 0.14, 0.09, 0.42, 0.08, Math.PI - 0.2, 0, -0.25);
    // 乌纱帽
    part(head, G.box, M.ink, 0, 0.44, 0, 0.62, 0.3, 0.58);
    part(head, G.box, M.ink2, 0, 0.6, -0.04, 0.42, 0.14, 0.42);
    for (const s of [-1, 1]) { part(head, G.box, M.ink, s * 0.66, 0.44, -0.06, 0.62, 0.1, 0.06); part(head, G.box, M.red, s * 0.38, 0.44, -0.06, 0.1, 0.14, 0.08); }
    // 右臂执巨笔
    const armR = new THREE.Group(); armR.position.set(0.86, 2.35, 0.1); visual.add(armR);
    part(armR, G.sph, M.ink2, 0, 0, 0, 0.32, 0.3, 0.32);
    part(armR, cylGeo(0.2, 0.34, 0.86, 8), M.ink, 0, -0.42, 0);
    part(armR, G.sph, M.paper, 0, -0.88, 0, 0.2, 0.18, 0.2);
    const brush = new THREE.Group(); brush.position.set(0, -0.88, 0.1); armR.add(brush);
    part(brush, G.cyl8, M.ink2, 0, 1.0, 0, 0.1, 2.5, 0.1);
    part(brush, G.cyl8, M.red, 0, 2.2, 0, 0.13, 0.24, 0.13);
    part(brush, G.cyl8, M.ink2, 0, -0.36, 0, 0.16, 0.34, 0.16);
    part(brush, G.cone, M.ink, 0, -0.88, 0, 0.3, 0.82, 0.3, Math.PI, 0, 0);
    part(brush, G.sph, M.paperDim, 0, -1.18, 0, 0.14, 0.2, 0.14);
    armR.rotation.set(0.15, 0, 0.3);
    // 左臂托状纸卷
    const armL = new THREE.Group(); armL.position.set(-0.86, 2.35, 0.1); visual.add(armL);
    part(armL, G.sph, M.ink2, 0, 0, 0, 0.32, 0.3, 0.32);
    part(armL, cylGeo(0.2, 0.34, 0.86, 8), M.ink, 0, -0.42, 0);
    part(armL, G.sph, M.paper, 0, -0.88, 0, 0.2, 0.18, 0.2);
    part(armL, G.box, M.paperDim, 0, -1.2, 0.36, 0.7, 1.4, 0.1, -0.25, 0, 0);
    part(armL, G.box, M.ink, 0, -1.2, 0.3, 0.78, 1.5, 0.08, -0.25, 0, 0);
    part(armL, G.box, M.red, 0, -0.86, 0.5, 0.24, 0.24, 0.04, -0.25, 0, Math.PI / 4);
    armL.rotation.set(-0.3, 0, -0.3);
    // 环绕铁链/灯笼
    const orbit = new THREE.Group(); orbit.position.set(0, 2.0, 0); visual.add(orbit);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; const b = new THREE.Group(); b.position.set(Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3); b.rotation.y = -a; orbit.add(b); part(b, G.cyl8, M.ink2, 0, 0.2, 0, 0.08, 2.2, 0.08); part(b, G.box, M.paperDim, 0, -1.1, 0, 0.36, 0.5, 0.36); part(b, G.box, M.red, 0, -1.1, 0.19, 0.26, 0.2, 0.03); part(b, G.box, M.ink, 0, -0.82, 0, 0.42, 0.06, 0.42); part(b, G.box, M.ink, 0, -1.38, 0, 0.42, 0.06, 0.42); }
    visual.scale.setScalar(1.12);
    return { group, visual, head, armR, armL, orbit, radius: 1.5, height: 3.8, type: 'judge' };
  }

  window.InkBosses = { createGeneral, createPainter, createWuxiang, createTiger, createBride, createJudge };
})();