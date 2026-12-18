/* 墨江湖 · 群妖与三魁首：生成 / 行为 / 攻击编排 / 动画 */
(function () {
  const PAL = InkFX.PAL, D = GameData;
  const { TAU, clamp, lerp, smooth, easeOut, rand, lerpAngle, cn } = GameUtils;
  const easeOutBack = (k) => { const c = 1.70158, t = k - 1; return 1 + (c + 1) * t * t * t + c * t * t; };

  const EDEF = {
    wolf: { hp: 58, speed: 7.0, dmg: 12, xp: 8, score: 24, radius: 0.7, height: 1.35, hitY: 0.95, shadow: 0.85 },
    puppet: { hp: 120, speed: 4.4, dmg: 16, xp: 15, score: 48, radius: 0.78, height: 2.25, hitY: 1.2, shadow: 0.9 },
    crow: { hp: 48, speed: 5.8, dmg: 12, xp: 12, score: 40, radius: 0.66, height: 1.1, hitY: 0, shadow: 0.7 },
    brute: { hp: 290, speed: 3.0, dmg: 24, xp: 34, score: 100, radius: 1.15, height: 3.0, hitY: 1.65, shadow: 1.5 },
    spider: { hp: 46, speed: 7.1, dmg: 11, xp: 10, score: 34, radius: 0.82, height: 1.05, hitY: 0.55, shadow: 0.95 },
    archer: { hp: 64, speed: 3.8, dmg: 13, xp: 13, score: 50, radius: 0.68, height: 2.25, hitY: 1.15, shadow: 0.85 },
    guard: { hp: 170, speed: 2.9, dmg: 20, xp: 24, score: 84, radius: 1.0, height: 2.6, hitY: 1.3, shadow: 1.25 },
    assassin: { hp: 52, speed: 7.6, dmg: 14, xp: 13, score: 56, radius: 0.6, height: 2.1, hitY: 1.1, shadow: 0.85 },
  };
  const ENEMY_TYPES = Object.keys(EDEF);

  Object.assign(Game.prototype, {

    // ================= 生成小妖 =================
    spawnEnemy(type, x, z, opts) {
      opts = opts || {};
      const def = EDEF[type]; if (!def) return;
      const factories = { wolf: () => InkModels.createWolf(), puppet: () => InkModels.createPuppet(), crow: () => InkModels.createCrow(), brute: () => InkModels.createBrute(), spider: () => InkModels.createSpider(), archer: () => InkModels.createArcher(), guard: () => InkModels.createGuard(), assassin: () => InkModels.createAssassin() };
      const model = factories[type]();
      const hpMul = opts.hpMul !== undefined ? opts.hpMul : 1, dmgMul = opts.dmgMul !== undefined ? opts.dmgMul : 1;
      const elite = !!opts.elite;
      const group = model.group; group.position.set(x, type === 'crow' ? 1.85 : 0, z); group.rotation.y = Math.atan2(this.p.x - x, this.p.z - z);
      group.scale.setScalar(0.01);
      this.scene.add(group);
      const shadow = InkModels.createShadow(def.shadow); shadow.position.set(x, 0.026, z); this.scene.add(shadow);
      // 头顶血条
      const bar = new THREE.Group();
      const bgMat = new THREE.MeshBasicMaterial({ color: 0x17171b, transparent: true, opacity: 0.55, depthWrite: false });
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.11), bgMat); bar.add(bg);
      const fgGeo = new THREE.PlaneGeometry(0.92, 0.065); fgGeo.translate(0.46, 0, 0);
      const fgMat = new THREE.MeshBasicMaterial({ color: PAL.redBright, depthWrite: false, transparent: true });
      const fg = new THREE.Mesh(fgGeo, fgMat); fg.position.set(-0.46, 0, 0.005); bar.add(fg);
      bar.visible = false; bar.renderOrder = 8; this.scene.add(bar);
      const barScale = (type === 'brute' || type === 'guard' ? 1.5 : 1.0) * (elite ? 1.2 : 1);
      let hp = def.hp * hpMul * rand(0.94, 1.08);
      if (elite) hp *= 1.9;
      const sizeScale = elite ? 1.24 : 1;
      if (elite) { group.scale.setScalar(0.01); shadow.scale.setScalar(def.shadow * sizeScale); if (type !== 'crow' && type !== 'guard') { const mark = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 5), InkModels.M.red); mark.position.set(0, (model.height || 2) + 0.12, -0.05); group.add(mark); } }
      const e = {
        type, group, visual: model.visual, parts: model, visualBase: 1, radius: def.radius * sizeScale, height: def.height * sizeScale, hitY: def.hitY,
        x, z, y: type === 'crow' ? 1.85 : 0, kx: 0, kz: 0, hp, maxHp: hp, dmg: def.dmg * dmgMul * (elite ? 1.25 : 1), speed: def.speed * rand(0.94, 1.07) * (elite ? 1.08 : 1),
        xp: def.xp * (elite ? 2.2 : 1), score: def.score * (elite ? 2.5 : 1), state: 'spawn', spawnT: 0, spawnDur: 0.36, t: 0, stT: 0, atkCd: rand(0.15, 0.7), hitDone: false,
        facing: group.rotation.y, phase: rand(0, 6.28), orbitDir: Math.random() < 0.5 ? -1 : 1, hitFlash: 0, dead: false, hittable: false, stunT: 0,
        fly: type === 'crow', shadow, hpBar: bar, hpBarFill: fg, barScale, baseY: 0, isBoss: false, ey: 0, vy: 0, shadowBase: def.shadow * sizeScale,
        elite, sizeScale, stagger: 0, hopCd: 0,
      };
      { const F = window.InkFeel || { KB: {}, KB_DAMP: {}, LB: {} };
        e.kbResist = (F.KB && F.KB[type] !== undefined) ? F.KB[type] : 0.85; if (elite) e.kbResist *= 0.72;
        e.kbDamp = ((F.KB_DAMP && F.KB_DAMP[type]) || 6.5) * (elite ? 1.25 : 1);
        e.launchResist = (F.LB && F.LB[type] !== undefined) ? F.LB[type] : 1;
        e.flinchT = 0; e.flinchDur = 0.15; e.flinchAmt = 0; e.flinchDX = 0; e.flinchDZ = 0; e.deathDur = 0; e.deathT = 0;
        group.rotation.order = 'YXZ';
      }
      if (elite) { this.fx.ring({ x, z, r0: 0.4, r1: 2.6, dur: 0.5, color: PAL.red, thick: 0.14, fill: 0.2 }); this.fx.glyph({ char: '煞', x, z, size: 2.2, style: 'red', dur: 3.2, alpha: 0.75 }); }
      // 初次遭遇时提示机制
      if (!opts.silentHint) { if (!this._seenTypes) this._seenTypes = {}; if (!this._seenTypes[type]) { this._seenTypes[type] = true; const HINTS = { wolf: '成群扑咬，见其伏身即闪避反击。', puppet: '突进横斩，纸面泛红便出刀。', crow: '盘旋连吐墨羽，优先击落。', brute: '重砸范围极大，红圈散尽再近身；力士会震出墨环。', spider: '吐网迟滞，莫在墨网中恋战。', archer: '三连扇射，近身则后跃——贴脸或闪避反击。', guard: '正面格挡，重击 / 反击 / 墨影可破盾。', assassin: '隐入墨烟闪现侧后，留意脚下红圈。' }; const h = HINTS[type]; if (h) { let tries = 0; const tryHint = () => { if (this.state !== 'playing' || this.boss) return; if (this.ui['subtitle'].className.indexOf('on') >= 0 && tries < 10) { tries++; this.after(0.6, tryHint); return; } this.say('<b>新敌 · ' + D.enemyNames[type] + '</b>　' + h, 3200); }; this.after(0.4, tryHint); } } }
      this.enemies.push(e);
      this.fx.splat(x, z, 1.5, PAL.ink, 14);
      this.fx.smoke(x, 0.5, z, 5, 1.1, PAL.inkMid, 0.35);
      this.fx.ring({ x, z, r0: 0.3, r1: 1.9, dur: 0.42, color: PAL.ink, thick: 0.12, fill: 0.3 });
      this.fx.particles.burst({ x, y: 0.4, z, count: 10, speed: [2, 5], size: [0.4, 1.0], life: [0.3, 0.6], color: PAL.ink, up: 3.5, radius: 0.4, gravity: 11 });
      if (this.audio.spawn) this.audio.spawn(type, elite);
    },

    // ================= 生成魁首 =================
    startBossWave(spec, hpMul, dmgMul, isActBoss, isMid) {
      this.waveState = 'fighting'; this.bossWave = true; this.pendingSpawns = 0;
      const p = this.p;
      const bAng = this.cam.yaw + rand(-0.22, 0.22);
      const bx = Math.sin(bAng) * 11.5, bz = Math.cos(bAng) * 11.5;
      const model = spec.type === 'general' ? InkBosses.createGeneral() : spec.type === 'painter' ? InkBosses.createPainter() : spec.type === 'wuxiang' ? InkBosses.createWuxiang() : spec.type === 'tiger' ? InkBosses.createTiger() : spec.type === 'bride' ? InkBosses.createBride() : InkBosses.createJudge();
      const group = model.group; group.position.set(bx, 0, bz); group.rotation.y = Math.atan2(p.x - bx, p.z - bz); group.scale.setScalar(0.01);
      this.scene.add(group);
      const shadow = InkModels.createShadow(model.radius * 0.92); shadow.position.set(bx, 0.026, bz); this.scene.add(shadow);
      const hp = spec.hp * hpMul;
      const e = {
        type: spec.type, bossType: spec.type, isBoss: true, name: spec.name, epithet: spec.epithet || '', group, visual: model.visual, parts: model,
        visualBase: model.visual.scale.x, radius: model.radius, height: model.height, hitY: model.height * 0.5,
        x: bx, z: bz, y: 0, kx: 0, kz: 0, baseY: model.hover || 0, hoverBase: model.hover || 0, hp, maxHp: hp, dmg: spec.dmg * dmgMul,
        speed: spec.type === 'general' ? 2.5 : spec.type === 'painter' ? 2.8 : 3.0, xp: 140, score: 1000,
        state: 'spawn', spawnT: 0, spawnDur: 1.25, t: 0, facing: group.rotation.y, hitFlash: 0, dead: false, hittable: false, stunT: 0,
        cd: 1.7, cast: 0, castMax: 1, pat: 0, phase2: false, charge: null, lastSummon: -99, shadow, hpBar: null,
        sHp: hpMul, sDmg: dmgMul, ultCd: 14, ultUsed: 0, deathLine: spec.deathLine || (isActBoss ? (D.bossDeathLines[spec.type] || '') : ''),
        kbResist: 0.05, kbDamp: 16, launchResist: 0, flinchT: 0, flinchDur: 0.12, flinchAmt: 0, flinchDX: 0, flinchDZ: 0, deathDur: 0, deathT: 0, isMid: !!isMid,
      };
      group.rotation.order = 'YXZ';
      this.boss = e; this.enemies.push(e);
      this.fx.ring({ x: bx, z: bz, r0: 1, r1: 8.5, dur: 0.85, color: PAL.ink, thick: 0.34, fill: 0.45 });
      this.fx.ring({ x: bx, z: bz, r0: 0.5, r1: 5, dur: 0.65, color: PAL.red, thick: 0.16, fill: 0.4 });
      this.fx.splat(bx, bz, 4.2, PAL.ink, 28);
      this.fx.particles.burst({ x: bx, y: 0.6, z: bz, count: 50, speed: [3, 11], size: [0.6, 2.2], life: [0.5, 1.2], color: [PAL.ink, PAL.inkMid, PAL.red], up: 6, radius: 1.4, gravity: 8 });
      this.fx.smoke(bx, 1.4, bz, 10, 2.6, PAL.inkMid, 0.4);
      this.ui['wave-label'].textContent = (isMid ? '小魁首 · ' : '魁 首 · ') + spec.name;
      this.showBanner(spec.epithet || '', spec.name, spec.sub || '', true);
      this.audio.bossRoar(); this.shake = Math.max(this.shake, 0.55);
      if (this.audio.setBoss) this.audio.setBoss(true, 1);
      if (this.audio.bossSpawn) this.audio.bossSpawn(spec.type, !!isMid);
      const lines = spec.lines || D.bossLines[spec.type] || D.bossLines.endless;
      this.after(3.1, () => { if (this.state === 'playing' && !e.dead) this.say(`<b>${spec.name}</b>　“${lines[0]}”`, 2900); });
      if (lines[1]) this.after(6.5, () => { if (this.state === 'playing' && !e.dead) this.say(`<b>${spec.name}</b>　“${lines[1]}”`, 3200); });
    },

    // ================= 每帧更新群妖 =================
    updateEnemies(dt) {
      const p = this.p; const N = this.enemies.length; if (N === 0) return;
      if (dt > 0) {
        for (let i = 0; i < N; i++) {
          const e = this.enemies[i]; if (e.dead) continue;
          e.t += dt; if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 6); if (e.stunT > 0) e.stunT -= dt; if (!e.isBoss && e.atkCd > 0) e.atkCd -= dt;
          if (e.flinchT > 0) e.flinchT = Math.max(0, e.flinchT - dt);
          const kdamp = e.kbDamp || 6;
          e.x += e.kx * dt; e.z += e.kz * dt; e.kx *= Math.exp(-kdamp * dt); e.kz *= Math.exp(-kdamp * dt);
          // 上挑浮空
          if (e.ey > 0 || e.vy > 0) {
            e.vy -= 26 * dt; e.ey += e.vy * dt;
            if (e.ey <= 0) {
              e.ey = 0;
              if (e.vy < -7) {
                e.vy = -e.vy * 0.22;
                this.fx.splat(e.x, e.z, 0.85, PAL.ink, 8);
                this.fx.particles.burst({ x: e.x, y: 0.4, z: e.z, count: 6, speed: [2, 5], size: [0.4, 0.9], life: [0.25, 0.45], color: PAL.ink, up: 2, radius: 0.4, gravity: 12 });
              } else e.vy = 0;
            }
          }
          if (e.state === 'spawn') {
            e.spawnT += dt; const k = Math.min(1, e.spawnT / e.spawnDur);
            e.group.scale.setScalar(Math.max(0.01, easeOutBack(k) * (e.sizeScale || 1)));
            if (e.isBoss) { e.facing = lerpAngle(e.facing, Math.atan2(p.x - e.x, p.z - e.z), 1 - Math.exp(-3 * dt)); }
            if (k >= 1) { e.group.scale.setScalar(e.sizeScale || 1); e.state = 'chase'; e.hittable = true; }
            e.group.position.set(e.x, (e.baseY || 0) + (e.ey || 0), e.z); e.group.rotation.y = e.facing;
            continue;
          }
          if (e.stagger > 0) e.stagger = Math.max(0, e.stagger - dt);
          if (e.isBoss) this.aiBoss(e, dt);
          else if (e.stagger <= 0 && (e.ey || 0) < 0.06 && e.stunT <= 0.5) this.aiEnemy(e, dt);
          this.clampArena(e, e.radius * 0.35 + 0.4);
          let baseY = e.baseY || 0;
          if (e.fly) { e.y = 1.85 + Math.sin(e.t * 2.6 + e.phase) * 0.22; baseY = e.y; }
          e.group.position.set(e.x, baseY + (e.ey || 0), e.z); e.group.rotation.y = e.facing;
          this.animateEnemy(e, dt);
          if (e.shadow) {
            e.shadow.position.set(e.x, 0.026, e.z);
            e.shadow.scale.setScalar((e.shadowBase || 0.85) * (1 - Math.min(0.55, (e.ey || 0) * 0.065)));
          }
          if (e.hpBar) {
            const show = e.hp < e.maxHp - 0.5 && !e.isBoss && !e.dead;
            e.hpBar.visible = show;
            if (show) {
              e.hpBar.position.set(e.x, baseY + (e.ey || 0) + e.height * e.barScale + 0.34, e.z);
              e.hpBar.quaternion.copy(this.camera.quaternion);
              e.hpBarFill.scale.x = Math.max(0.001, e.hp / e.maxHp);
            }
          }
        }
        // 群妖相互分离
        for (let i = 0; i < N; i++) {
          const a = this.enemies[i]; if (a.dead || a.isBoss) continue;
          for (let j = i + 1; j < N; j++) {
            const b = this.enemies[j]; if (b.dead || b.isBoss) continue;
            const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = (a.radius + b.radius) * 0.92;
            if (d < min && d > 0.001) { const push = (min - d) * Math.min(1, dt * 12) * 0.5, nx = dx / d, nz = dz / d; a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push; }
          }
        }
      }
      // 清理
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.dead) {
          if (e.deathDur > 0 && (e.deathT || 0) < e.deathDur) {
            // 尸体飞退：被斩落的妖魔向后翻飞、缩小化墨（顿帧期间冻结）
            if (dt > 0) {
              e.deathT = (e.deathT || 0) + dt; const k = Math.min(1, e.deathT / e.deathDur);
              e.x += e.deathVX * dt; e.z += e.deathVZ * dt; e.deathVX *= Math.exp(-3.5 * dt); e.deathVZ *= Math.exp(-3.5 * dt);
              const tip = Math.min(1, e.deathT / 0.07), lift = Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.55;
              e.group.position.set(e.x, (e.fly ? e.y : (e.baseY || 0)) + lift + (e.ey || 0) * (1 - k), e.z);
              e.group.rotation.set(-1.15 * tip, e.facing + e.deathSpin * k * 0.25, e.deathRoll * k, 'YXZ');
              e.group.scale.setScalar(Math.max(0.01, (e.sizeScale || 1) * (k > 0.45 ? 1 - (k - 0.45) / 0.55 : 1)));
            }
            continue;
          }
          this.scene.remove(e.group); if (e.hpBar) this.scene.remove(e.hpBar); if (e.shadow) this.scene.remove(e.shadow);
          this.enemies.splice(i, 1);
        }
      }
      if (this.boss && this.boss.dead) this.boss = null;
    },

    // ================= 小妖行为 =================
    aiEnemy(e, dt) {
      const p = this.p; const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz) || 0.001;
      const nx = dx / dist, nz = dz / dist, angTo = Math.atan2(dx, dz);
      if (e.type === 'wolf') {
        if (e.state === 'windup') {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-12 * dt)); e.stT -= dt;
          if (e.stT <= 0) { e.state = 'lunge'; e.stT = 0.26; e.dirX = nx; e.dirZ = nz; e.hitDone = false; e.facing = Math.atan2(nx, nz); this.audio.shoot(); }
        } else if (e.state === 'lunge') {
          e.stT -= dt; e.x += e.dirX * 19.5 * dt; e.z += e.dirZ * 19.5 * dt;
          if (!e.hitDone && Math.hypot(p.x - e.x, p.z - e.z) < 1.35 + e.radius * 0.25) { e.hitDone = true; this.damagePlayer(e.dmg, e.dirX, e.dirZ); }
          if (e.stT <= 0) { e.state = 'chase'; e.atkCd = rand(0.45, 0.85); }
        } else {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-10 * dt));
          const tang = dist > 4.2 ? 0 : e.orbitDir * 0.26;
          let mx = nx - nz * tang, mz = nz + nx * tang; const ml = Math.hypot(mx, mz) || 1;
          if (dist > e.radius + p.radius + 0.5) { e.x += mx / ml * e.speed * dt; e.z += mz / ml * e.speed * dt; }
          if (dist < 3.1 && e.atkCd <= 0) { e.state = 'windup'; e.stT = 0.3; }
        }
      } else if (e.type === 'puppet') {
        if (e.state === 'windup') {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-6 * dt)); e.stT -= dt;
          if (e.stT > 0.26 && dist > 2.3) { e.x += nx * 10.5 * dt; e.z += nz * 10.5 * dt; }
          if (e.stT <= 0) {
            e.state = 'strike'; e.stT = 0.26; e.hitDone = false; e.dirX = Math.sin(e.facing); e.dirZ = Math.cos(e.facing);
            this.fx.slash({ x: e.x + e.dirX * 0.4, y: 1.15, z: e.z + e.dirZ * 0.4, angle: e.facing, radius: 3.6, arc: 2.6, inner: 0.34, dur: 0.34, revealTime: 0.1, color: 0x26262c, opacity: 0.9 });
            this.audio.slash(0);
          }
        } else if (e.state === 'strike') {
          e.stT -= dt;
          if (e.stT < 0.2 && !e.hitDone) {
            e.hitDone = true; const d2x = p.x - e.x, d2z = p.z - e.z, d = Math.hypot(d2x, d2z);
            const ang = Math.acos(clamp((d2x * e.dirX + d2z * e.dirZ) / (d || 1), -1, 1));
            if (d < 3.6 && ang < 1.3) this.damagePlayer(e.dmg, e.dirX, e.dirZ);
          }
          if (e.stT <= 0) { e.state = 'recover'; e.stT = 0.3; }
        } else if (e.state === 'recover') {
          e.stT -= dt; if (e.stT <= 0) { e.state = 'chase'; e.atkCd = rand(0.45, 0.85); }
        } else {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-8 * dt));
          if (dist > 4.6) { e.x += nx * e.speed * 1.25 * dt; e.z += nz * e.speed * 1.25 * dt; }
          else if (dist < 1.9) { e.x -= nx * e.speed * 0.4 * dt; e.z -= nz * e.speed * 0.4 * dt; }
          else if (dist > 2.9) { const tw = e.orbitDir * 0.35; e.x += (nx - nz * tw) * e.speed * dt; e.z += (nz + nx * tw) * e.speed * dt; }
          if (dist < 5.6 && e.atkCd <= 0) { e.state = 'windup'; e.stT = 0.44; e.facing = angTo; }
        }
      } else if (e.type === 'crow') {
        if (e.state === 'windup') {
          e.stT -= dt; e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-10 * dt));
          if (e.stT <= 0) {
            e.state = 'chase'; e.atkCd = rand(1.45, 1.95) * (e.elite ? 0.75 : 1);
            const a = Math.atan2(p.z - e.z, p.x - e.x), dm = e.dmg * (e.elite ? 0.95 : 0.68);
            this.fireProjectile(e.x + Math.cos(a) * 0.8, e.y + 0.1, e.z + Math.sin(a) * 0.8, Math.cos(a), Math.sin(a), 13.5, dm, { r: 0.4 });
            this.after(0.16, () => { if (e.dead) return; const a2 = Math.atan2(p.z - e.z, p.x - e.x) + rand(-0.14, 0.14); this.fireProjectile(e.x + Math.cos(a2) * 0.8, e.y + 0.1, e.z + Math.sin(a2) * 0.8, Math.cos(a2), Math.sin(a2), 13.5, dm, { r: 0.4 }); this.audio.shoot(); });
            this.audio.shoot();
            this.fx.particles.burst({ x: e.x, y: e.y, z: e.z, count: 5, speed: [1, 3], size: [0.3, 0.7], life: [0.2, 0.4], color: PAL.ink, up: 1, radius: 0.3, gravity: 3 });
          }
        } else {
          const curA = Math.atan2(e.z - p.z, e.x - p.x);
          const wantR = dist < 6.5 ? 14.6 : dist > 15 ? 10.2 : 12.2;
          const na = curA + e.orbitDir * (dist < 6.5 ? 0.8 : 0.4) * dt;
          let tx = p.x + Math.cos(na) * wantR, tz = p.z + Math.sin(na) * wantR;
          const cr = Math.hypot(tx, tz), mr = ARENA_R - 2.0; if (cr > mr) { tx *= mr / cr; tz *= mr / cr; }
          const mdx = tx - e.x, mdz = tz - e.z, ml = Math.hypot(mdx, mdz);
          if (ml > 0.15) { const st = Math.min(ml, e.speed * dt); e.x += mdx / ml * st; e.z += mdz / ml * st; e.facing = lerpAngle(e.facing, Math.atan2(mdx, mdz), 1 - Math.exp(-6 * dt)); }
          if (e.atkCd <= 0 && dist < 19) { e.state = 'windup'; e.stT = 0.4; }
        }
      } else if (e.type === 'brute') {
        if (e.state === 'windup') {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-3 * dt)); e.stT -= dt;
          if (e.stT <= 0) {
            const R = 4.0, dP = Math.hypot(p.x - e.x, p.z - e.z);
            if (dP < R + p.radius * 0.35) this.damagePlayer(e.dmg, p.x - e.x, p.z - e.z);
            this.fx.ring({ x: e.x, z: e.z, r0: 0.8, r1: R, dur: 0.55, color: PAL.ink, thick: 0.24, fill: 0.5 });
            this.fx.ring({ x: e.x, z: e.z, r0: 0.4, r1: R * 0.6, dur: 0.4, color: PAL.red, thick: 0.14, fill: 0.4 });
            this.fx.splat(e.x, e.z, 2.6, PAL.ink, 20);
            for (let i = 0; i < 4; i++) { const a = rand(0, TAU), d = rand(1.4, 4); this.fx.splat(e.x + Math.cos(a) * d, e.z + Math.sin(a) * d, rand(0.6, 1.2), i === 0 ? PAL.red : PAL.ink, 16); }
            this.fx.particles.burst({ x: e.x, y: 0.5, z: e.z, count: 22, speed: [4, 10], size: [0.5, 1.4], life: [0.4, 0.8], color: [PAL.ink, PAL.inkMid], up: 4, radius: 1.0, gravity: 12 });
            this.audio.slam(0.85); this.shake = Math.max(this.shake, 0.65 * clamp(1.25 - dP / 8, 0.2, 1));
            if (e.elite || this.actIndex >= 2) {
              const base = Math.atan2(p.z - e.z, p.x - e.x);
              for (let k = 0; k < 4; k++) { const a = base + k * Math.PI / 2 + 0.4; this.fireProjectile(e.x + Math.cos(a) * 1.3, 0.7, e.z + Math.sin(a) * 1.3, Math.cos(a), Math.sin(a), 7.6, e.dmg * 0.55, { r: 0.5, life: 3.4 }); }
              this.audio.shoot();
            }
            e.state = 'recover'; e.stT = 0.62; e.atkCd = rand(0.6, 1.1);
          }
        } else if (e.state === 'recover') {
          e.stT -= dt; if (e.stT <= 0) e.state = 'chase';
        } else {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-5 * dt));
          if (dist > 3.3) { e.x += nx * e.speed * dt; e.z += nz * e.speed * dt; }
          if (dist < 4.6 && e.atkCd <= 0) { e.state = 'windup'; e.stT = 0.82; this.fx.telegCircle(e.x, e.z, 4.0, 0.82, PAL.red, 1); this.audio.telegraph(); }
        }
      } else if (e.type === 'spider') {
        // 墨蛛：绕行游走，吐网迟滞
        if (e.webCd === undefined) { e.webCd = rand(1.1, 2.0); e.biteCd = rand(0.3, 0.9); }
        e.webCd -= dt; e.biteCd -= dt;
        if (e.state === 'windup') {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-10 * dt)); e.stT -= dt;
          if (e.stT <= 0) {
            e.state = 'chase'; e.webCd = rand(1.6, 2.3) * (e.elite ? 0.72 : 1);
            const tx = p.x + p.moveX * 0.95, tz = p.z + p.moveZ * 0.95;
            this.fx.telegCircle(tx, tz, 2.7, 0.5, PAL.red, 1); this.audio.telegraph();
            this.fx.particles.burst({ x: e.x, y: 0.7, z: e.z + 0.6, count: 6, angle: Math.atan2(tz - e.z, tx - e.x), cone: 0.7, speed: [2, 6], size: [0.3, 0.7], life: [0.3, 0.5], color: PAL.ink, up: 3, radius: 0.2, gravity: 9 });
            this.after(0.5, () => { if (!e.dead) this.spawnWebZone(tx, tz, 2.7, 4.6, 4 + e.dmg * 0.4); });
          }
        } else {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-10 * dt));
          const tang = dist < 5.5 ? e.orbitDir * 1.15 : e.orbitDir * 0.35;
          let mx = nx - nz * tang, mz = nz + nx * tang; const ml = Math.hypot(mx, mz) || 1;
          if (dist > 2.0) { e.x += mx / ml * e.speed * dt; e.z += mz / ml * e.speed * dt; }
          if (dist < 2.2 && e.biteCd <= 0) { e.biteCd = rand(0.75, 1.15); this.damagePlayer(e.dmg, nx, nz); this.fx.impact({ x: p.x, y: 1.0, z: p.z, size: 1.3, color: PAL.ink, dur: 0.18, alpha: 0.7 }); }
          if (e.webCd <= 0 && dist > 2.4 && dist < 14) { e.state = 'windup'; e.stT = 0.36; e.facing = angTo; }
        }
      } else if (e.type === 'archer') {
        // 纸弓：保持距离，三连扇射，近身则后撤
        if (e.hopCd === undefined) e.hopCd = 0; e.hopCd -= dt;
        if (e.state === 'windup') {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-10 * dt)); e.stT -= dt;
          if (e.stT <= 0) {
            e.state = 'chase'; e.atkCd = rand(1.45, 1.95) * (e.elite ? 0.75 : 1);
            const a0 = Math.atan2(p.z - e.z, p.x - e.x);
            for (const off of (e.elite ? [-0.34, -0.17, 0, 0.17, 0.34] : [-0.24, 0, 0.24])) this.fireProjectile(e.x + Math.cos(a0) * 0.7, 1.25, e.z + Math.sin(a0) * 0.7, Math.cos(a0 + off), Math.sin(a0 + off), 14.2, e.dmg * 0.85, { r: 0.36 });
            this.audio.shoot(); this.shake = Math.max(this.shake, 0.08);
            this.fx.particles.burst({ x: e.x, y: 1.3, z: e.z, count: 6, angle: Math.atan2(p.z - e.z, p.x - e.x), cone: 0.8, speed: [2, 5], size: [0.3, 0.65], life: [0.2, 0.4], color: PAL.ink, up: 2, radius: 0.3, gravity: 5 });
          }
        } else {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-7 * dt));
          if (dist < 5.8 && e.hopCd <= 0) { e.hopCd = 1.05; const d = 2.8; let bx = e.x - nx * d, bz = e.z - nz * d; const cr = Math.hypot(bx, bz), mr = ARENA_R - 1.4; if (cr > mr) { bx *= mr / cr; bz *= mr / cr; } this.fx.smoke(e.x, 0.5, e.z, 4, 0.9, PAL.inkMid, 0.3); e.x = bx; e.z = bz; this.fx.smoke(e.x, 0.5, e.z, 4, 0.9, PAL.inkMid, 0.3); }
          else if (dist > 12.5) { e.x += nx * e.speed * dt; e.z += nz * e.speed * dt; }
          else { const sp = e.orbitDir * 0.5; e.x += -nz * e.speed * sp * dt; e.z += nx * e.speed * sp * dt; }
          if (e.atkCd <= 0 && dist < 18) { e.state = 'windup'; e.stT = 0.5; e.facing = angTo; }
        }
      } else if (e.type === 'guard') {
        // 墨盾卫：正面格挡，蓄势盾冲；重击 / 闪避反击可破盾
        if (e.state === 'windup') {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-6 * dt)); e.stT -= dt;
          if (e.stT <= 0) { e.state = 'bash'; e.stT = 0.42; e.hitDone = false; e.dirX = Math.sin(e.facing); e.dirZ = Math.cos(e.facing); this.audio.heavySwing(); this.fx.smoke(e.x, 0.5, e.z, 4, 1.0, PAL.inkMid, 0.3); }
        } else if (e.state === 'bash') {
          e.stT -= dt; e.x += e.dirX * 15.5 * dt; e.z += e.dirZ * 15.5 * dt;
          if (!e.hitDone && Math.hypot(p.x - e.x, p.z - e.z) < 1.95 + p.radius) { e.hitDone = true; this.damagePlayer(e.dmg * 1.15, e.dirX, e.dirZ); this.shake = Math.max(this.shake, 0.42); this.fx.impact({ x: p.x, y: 1.2, z: p.z, size: 1.8, color: PAL.ink, dur: 0.22 }); }
          if (e.stT <= 0) { e.state = 'recover'; e.stT = 0.42; e.atkCd = rand(0.9, 1.5) * (e.elite ? 0.75 : 1); }
        } else if (e.state === 'recover') {
          e.stT -= dt; if (e.stT <= 0) e.state = 'chase';
        } else {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-4.5 * dt));
          if (dist > 2.7) { e.x += nx * e.speed * dt; e.z += nz * e.speed * dt; }
          if (dist < 8.5 && e.atkCd <= 0) { e.state = 'windup'; e.stT = 0.6; this.fx.telegLine(e.x, e.z, Math.atan2(p.z - e.z, p.x - e.x), Math.min(9.5, dist + 3.2), 1.9, 0.6, PAL.red); this.audio.telegraph(); }
        }
      } else if (e.type === 'assassin') {
        // 墨影：隐入墨烟，闪现侧后，双刃突斩
        if (e.blinkCd === undefined) e.blinkCd = rand(1.2, 2.2);
        e.blinkCd -= dt;
        if (e.state === 'windup') {
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-9 * dt)); e.stT -= dt;
          if (e.stT <= 0) {
            e.state = 'strike'; e.stT = 0.3; e.hitDone = false; e.dirX = Math.sin(e.facing); e.dirZ = Math.cos(e.facing);
            this.fx.slash({ x: e.x + e.dirX * 0.3, y: 1.1, z: e.z + e.dirZ * 0.3, angle: e.facing, radius: 3.4, arc: 2.5, inner: 0.32, dur: 0.3, revealTime: 0.07, color: 0x17171b, opacity: 0.95 });
            this.fx.slash({ x: e.x, y: 1.0, z: e.z, angle: e.facing + 0.5, radius: 2.8, arc: 2.2, inner: 0.45, dur: 0.26, revealTime: 0.06, color: PAL.red, flip: true, opacity: 0.72 });
            this.audio.slash(3);
          }
        } else if (e.state === 'strike') {
          e.stT -= dt;
          if (!e.hitDone && e.stT < 0.21) {
            e.hitDone = true; const d2x = p.x - e.x, d2z = p.z - e.z, d = Math.hypot(d2x, d2z);
            const ang = Math.acos(clamp((d2x * e.dirX + d2z * e.dirZ) / (d || 1), -1, 1));
            if (d < 3.5 && ang < 1.3) this.damagePlayer(e.dmg, e.dirX, e.dirZ);
          }
          if (e.stT <= 0) { e.state = 'recover'; e.stT = 0.26; }
        } else if (e.state === 'recover') {
          e.stT -= dt; if (e.stT <= 0) { e.state = 'chase'; e.blinkCd = rand(1.7, 2.5) * (e.elite ? 0.72 : 1); }
        } else {
          if (dist > 1.9) { e.x += nx * e.speed * dt; e.z += nz * e.speed * dt; }
          e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-10 * dt));
          if (e.blinkCd <= 0 && dist > 2.4) {
            this.fx.smoke(e.x, 0.8, e.z, 6, 1.1, PAL.inkMid, 0.42); this.fx.splat(e.x, e.z, 1.0, PAL.ink, 10);
            const a = angTo + Math.PI + rand(-0.65, 0.65);
            let bx = p.x + Math.sin(a) * 3.2, bz = p.z + Math.cos(a) * 3.2; const cr = Math.hypot(bx, bz), mr = ARENA_R - 1.6; if (cr > mr) { bx *= mr / cr; bz *= mr / cr; }
            e.x = bx; e.z = bz; e.facing = Math.atan2(p.x - bx, p.z - bz); e.blinkCd = rand(1.9, 2.7);
            this.fx.telegCircle(bx, bz, 1.8, 0.5, PAL.red, 0.7);
            this.fx.smoke(bx, 0.8, bz, 6, 1.1, PAL.inkMid, 0.42); this.fx.ring({ x: bx, z: bz, r0: 0.2, r1: 1.8, dur: 0.3, color: PAL.ink, thick: 0.1, fill: 0.2 });
            e.state = 'windup'; e.stT = 0.4; this.audio.telegraph();
          } else if (dist < 2.3 && e.blinkCd > 1.0) { e.state = 'windup'; e.stT = 0.38; }
        }
      }
    },

    // ================= 小妖动画 =================
    animateEnemy(e, dt) {
      if (e.isBoss) { this.animateBoss(e, dt); return; }
      const v = e.visual, P = e.parts, fh = e.hitFlash, t = e.t;
      if (e.type === 'wolf') {
        let bob = Math.abs(Math.sin(t * 13 + e.phase)) * 0.045, lean = 0, hop = 0, legAmp = 0.7;
        if (e.state === 'windup') { lean = -0.26; bob = -0.08; legAmp = 0.1; }
        else if (e.state === 'lunge') { lean = 0.24; hop = 0.18 + Math.sin(clamp(1 - e.stT / 0.24, 0, 1) * Math.PI) * 0.35; legAmp = 0.15; }
        v.position.y = bob + hop; v.rotation.set(lean, 0, Math.sin(t * 5 + e.phase) * 0.025);
        v.scale.set(1 + fh * 0.14, 1 - fh * 0.15, 1 + fh * 0.14);
        for (let i = 0; i < 4; i++) P.legs[i].rotation.x = Math.sin(t * 15 + i * 1.6 + e.phase) * legAmp;
        P.head.rotation.x = e.state === 'windup' ? -0.3 : Math.sin(t * 3 + e.phase) * 0.06;
        P.tail.rotation.z = Math.sin(t * 8 + e.phase) * 0.3;
      } else if (e.type === 'puppet') {
        let armX = -0.2 + Math.sin(t * 6 + e.phase) * 0.14, armLX = 0.08, lean = 0, bob = Math.sin(t * 2.4 + e.phase) * 0.04, armZ = 0.18;
        if (e.state === 'windup') { const k = smooth(1 - clamp(e.stT / 0.44, 0, 1)); armX = lerp(-0.2, -2.75, k); armLX = -0.6 * k; lean = -0.14 * k; bob = 0.05 * k; armZ = 0.25; }
        else if (e.state === 'strike') { const k = easeOut(1 - clamp(e.stT / 0.26, 0, 1)); armX = lerp(-2.75, -0.45, k); armLX = lerp(-0.6, 0.4, k); lean = 0.07 + 0.16 * Math.sin(k * Math.PI); }
        else if (e.state === 'recover') { const k = 1 - clamp(e.stT / 0.3, 0, 1); armX = lerp(-0.45, -0.2, k); armLX = lerp(0.4, 0.08, k); lean = 0.12 * (1 - k); }
        v.position.y = bob; v.rotation.set(lean, 0, Math.sin(t * 3 + e.phase) * 0.03);
        v.scale.set(1 + fh * 0.13, 1 - fh * 0.14, 1 + fh * 0.13);
        P.armR.rotation.set(armX, 0, armZ); P.armL.rotation.set(armLX, 0, -0.2);
        P.head.rotation.z = Math.sin(t * 1.8 + e.phase) * 0.06;
      } else if (e.type === 'crow') {
        const flare = e.state === 'windup' ? 1 : 0;
        v.position.y = Math.sin(t * 3 + e.phase) * 0.1;
        v.rotation.set(flare ? 0.3 : -0.08, 0, Math.sin(t * 2 + e.phase) * 0.08);
        v.scale.set(1 + fh * 0.14, 1 - fh * 0.14, 1 + fh * 0.14);
        const flap = Math.sin(t * 17 + e.phase);
        P.wingL.rotation.z = 0.28 + flare * 0.45 + flap * 0.7; P.wingR.rotation.z = -0.28 - flare * 0.45 - flap * 0.7;
        P.tail.rotation.x = Math.sin(t * 5 + e.phase) * 0.15;
        P.head.rotation.x = flare ? 0.25 : 0;
      } else if (e.type === 'brute') {
        let aX = -0.25 + Math.sin(t * 5 + e.phase) * 0.18, bX = -0.25 - Math.sin(t * 5 + e.phase) * 0.18, lean = 0.08, bob = Math.abs(Math.sin(t * 6 + e.phase)) * 0.04;
        if (e.state === 'windup') { const k = smooth(1 - clamp(e.stT / 0.92, 0, 1)); aX = bX = lerp(-0.25, -2.85, k); lean = -0.16 * k; bob = 0.06 * k; }
        else if (e.state === 'recover') { const k = clamp(e.stT / 0.8, 0, 1); aX = bX = lerp(-0.4, -0.25, k); lean = 0.1 + 0.22 * Math.sin(Math.min(1, (1 - k) * 4) * Math.PI); }
        v.position.y = bob; v.rotation.set(lean, 0, Math.sin(t * 4 + e.phase) * 0.035);
        v.scale.set(1 + fh * 0.1, 1 - fh * 0.1, 1 + fh * 0.1);
        P.armL.rotation.set(aX, 0, -0.12); P.armR.rotation.set(bX, 0, 0.12);
        if (P.head) P.head.rotation.x = -0.1 + Math.sin(t * 2 + e.phase) * 0.05;
      } else if (e.type === 'spider') {
        const wind = e.state === 'windup';
        v.position.y = Math.sin(t * 9 + e.phase) * 0.035 + (wind ? 0.16 : 0);
        v.rotation.set(wind ? -0.28 : Math.sin(t * 3 + e.phase) * 0.04, 0, Math.sin(t * 4 + e.phase) * 0.05);
        v.scale.set(1 + fh * 0.16, 1 - fh * 0.16, 1 + fh * 0.16);
        P.legs.forEach((L, i) => {
          const sw = Math.sin(t * (wind ? 5 : 20) + i * 1.9 + (L.s > 0 ? 0 : Math.PI)) * (wind ? 0.12 : 0.42);
          L.pv.rotation.y = sw * L.s * (L.i < 2 ? 1 : -1);
          L.pv.rotation.z = (e.stagger > 0 ? 0.55 * L.s : 0) + (wind ? -0.3 : 0);
        });
      } else if (e.type === 'archer') {
        const aim = e.state === 'windup', k = aim ? smooth(1 - clamp(e.stT / 0.5, 0, 1)) : 0;
        v.position.y = Math.sin(t * 2.4 + e.phase) * 0.04;
        v.rotation.set(aim ? -0.06 * k : (e.stagger > 0 ? 0.3 : 0.04), 0, Math.sin(t * 3 + e.phase) * 0.03);
        v.scale.set(1 + fh * 0.13, 1 - fh * 0.14, 1 + fh * 0.13);
        P.armR.rotation.set(lerp(-0.2, -1.45, k), 0, lerp(0.22, 0.1, k)); P.armL.rotation.set(lerp(0.1, -1.3, k), 0, lerp(-0.22, -0.35, k));
        if (P.head) P.head.rotation.x = 0.1 * k;
      } else if (e.type === 'guard') {
        if (e.stagger > 0) {
          v.position.y = -0.12 + Math.sin(t * 24) * 0.03; v.rotation.set(-0.3, 0, Math.sin(t * 18) * 0.1);
          P.shield.position.y = 0.55; P.shield.position.z = 0.62; P.shield.rotation.x = 0.9; P.armR.rotation.set(0.4, 0, 0.3);
        } else if (e.state === 'windup') {
          const k = smooth(1 - clamp(e.stT / 0.6, 0, 1));
          v.position.y = -0.08 * k; v.rotation.set(-0.2 * k, 0, 0);
          P.shield.position.y = 1.2 - 0.12 * k; P.shield.position.z = 0.62 + 0.25 * k; P.shield.rotation.x = -0.12 * k; P.armR.rotation.set(0.2 * k, 0, 0.2);
        } else if (e.state === 'bash') {
          v.position.y = 0.04; v.rotation.set(0.3, 0, 0); P.shield.position.y = 1.2; P.shield.position.z = 0.95; P.shield.rotation.x = 0.15; P.armR.rotation.set(-0.4, 0, 0.3);
        } else {
          v.position.y = e.state === 'chase' ? Math.abs(Math.sin(t * 6 + e.phase)) * 0.04 : 0; v.rotation.set(0.08, 0, Math.sin(t * 4 + e.phase) * 0.03);
          P.shield.position.y = 1.2; P.shield.position.z = 0.62; P.shield.rotation.x = 0.02; P.armR.rotation.set(-0.2, 0, 0.25);
        }
        v.scale.set(1 + fh * 0.08, 1 - fh * 0.08, 1 + fh * 0.08);
        P.head.rotation.x = e.stagger > 0 ? 0.3 : 0;
      } else if (e.type === 'assassin') {
        const wind = e.state === 'windup', strike = e.state === 'strike';
        v.position.y = Math.sin(t * 8 + e.phase) * 0.03 - (e.state === 'recover' ? 0.1 : 0.06);
        v.rotation.set((e.state === 'chase' || e.state === 'recover' ? 0.18 : 0.08) + (e.state === 'recover' ? 0.2 : 0), 0, Math.sin(t * 5 + e.phase) * 0.04);
        v.scale.set(1 + fh * 0.14, 1 - fh * 0.15, 1 + fh * 0.14);
        if (wind) { const k = smooth(1 - clamp(e.stT / 0.4, 0, 1)); P.armR.rotation.set(-0.2 - 1.4 * k, 0.9 * k, 0.24 + 0.5 * k); P.armL.rotation.set(-0.2 - 1.2 * k, -0.8 * k, -0.24 - 0.5 * k); }
        else if (strike) { const k = easeOut(1 - clamp(e.stT / 0.3, 0, 1)); P.armR.rotation.set(-1.45, lerp(1.3, -1.3, k), 0.1); P.armL.rotation.set(-1.45, lerp(-1.3, 1.3, k), -0.1); }
        else if (e.state === 'recover') { P.armR.rotation.set(0.3, 0.2, 0.5); P.armL.rotation.set(0.3, -0.2, -0.5); }
        else { P.armR.rotation.set(-0.25 + Math.sin(t * 9 + e.phase) * 0.18, 0, 0.28); P.armL.rotation.set(-0.25 - Math.sin(t * 9 + e.phase) * 0.18, 0, -0.28); }
        P.head.rotation.x = wind ? 0.2 : 0.05;
      }
      this.applyFlinch(e, v);
    },

    // ================= 魁首行为 =================
    aiBoss(e, dt) {
      const p = this.p;
      if (e.hoverBase > 0) e.baseY = e.hoverBase + Math.sin(e.t * 1.7) * 0.14;
      if (e.charge) {
        const c = e.charge; c.t += dt; const sp = 16 / c.dur;
        e.x += c.dirX * sp * dt; e.z += c.dirZ * sp * dt;
        if (Math.random() < 0.7) this.fx.particles.spawn({ x: e.x + rand(-0.6, 0.6), y: rand(0.4, 2.4), z: e.z + rand(-0.6, 0.6), vx: -c.dirX * rand(2, 5), vy: rand(0.2, 1.5), vz: -c.dirZ * rand(2, 5), life: rand(0.25, 0.5), size: rand(0.6, 1.4), color: PAL.ink, alpha: 0.6, gravity: 1, drag: 2 });
        if (!c.hit && Math.hypot(p.x - e.x, p.z - e.z) < 2.3 + p.radius * 0.5) { c.hit = true; this.damagePlayer(e.dmg * 1.1, c.dirX, c.dirZ); }
        if (c.t >= c.dur) {
          e.charge = null;
          this.fx.ring({ x: e.x, z: e.z, r0: 0.8, r1: 5, dur: 0.5, color: PAL.ink, thick: 0.2, fill: 0.4 });
          this.fx.splat(e.x, e.z, 2.8, PAL.ink, 18); this.shake = Math.max(this.shake, 0.6); this.audio.slam(0.8);
        }
        return;
      }
      const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz) || 0.001, angTo = Math.atan2(dx, dz);
      e.cd -= dt; e.ultCd -= dt;
      if (e.cast > 0) { e.cast -= dt; e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-4 * dt)); return; }
      if (!e.phase2 && e.hp < e.maxHp * 0.5) this.bossEnterPhase2(e);
      e.facing = lerpAngle(e.facing, angTo, 1 - Math.exp(-5 * dt));
      const wantDist = e.bossType === 'general' ? 5.0 : e.bossType === 'painter' ? 8.6 : 6.4;
      if (dist > wantDist + 0.9) { e.x += dx / dist * e.speed * dt; e.z += dz / dist * e.speed * dt; }
      else if (dist < wantDist - 1.3) { e.x -= dx / dist * e.speed * 0.8 * dt; e.z -= dz / dist * e.speed * 0.8 * dt; }
      else if (e.bossType !== 'general') { const s = e.pat % 2 ? 1 : -1; e.x += (-dz / dist) * e.speed * 0.5 * s * dt; e.z += (dx / dist) * e.speed * 0.5 * s * dt; }
      if (e.cd <= 0) this.bossChoose(e);
    },

    bossChoose(e) {
      const p = this.p;
      // 墨煞大招：进入二阶段或久战之后释放，慢动作蓄势 + 全屏震慑
      if (e.ultCd <= 0 && (e.phase2 || e.t > 17) && !e.charge) { e.ultCd = 20; e.ultUsed = (e.ultUsed || 0) + 1; this.bossUlt(e); return; }
      const p2 = e.phase2, B = e.bossType; let pick; const smallAlive = this.enemies.filter(o => !o.dead && !o.isBoss).length;
      if (B === 'general') {
        let opts = p2 ? ['slam', 'sweep', 'charge', 'quake', 'ring', 'sweep', 'volley'] : ['sweep', 'slam', 'charge', 'ring', 'sweep'];
        if (smallAlive === 0 && e.t - e.lastSummon > 9) opts.splice(2, 0, 'summon');
        pick = opts[e.pat % opts.length]; e.pat++;
        if (pick === 'sweep') {
          e.cast = e.castMax = 0.55; e.cd = 0.55 + 1.45 * (p2 ? 0.72 : 1) + (p2 ? 0.45 : 0);
          this.after(0.55, () => { if (!e.dead && !e.charge) this.bossGeneralSweep(e); });
          if (p2) this.after(1.0, () => { if (!e.dead && !e.charge) this.bossGeneralSweep(e); });
        } else if (pick === 'slam') {
          e.cast = e.castMax = 0.85; e.cd = 0.85 + 1.6 * (p2 ? 0.72 : 1);
          this.fx.telegCircle(e.x, e.z, 5.0, 0.85, PAL.red, 1); this.audio.telegraph();
          this.after(0.85, () => { if (!e.dead) this.bossGeneralSlam(e); });
        } else if (pick === 'charge') {
          const dir = this.norm(p.x - e.x, p.z - e.z); e.facing = Math.atan2(dir.x, dir.z);
          this.fx.telegLine(e.x, e.z, e.facing, 16, 2.5, 0.85, PAL.red);
          e.cast = e.castMax = 0.85; e.cd = 0.85 + 1.55 * (p2 ? 0.72 : 1); this.audio.telegraph();
          this.after(0.85, () => { if (e.dead) return; e.charge = { dirX: dir.x, dirZ: dir.z, t: 0, dur: 0.34, hit: false }; this.audio.heavySwing(); this.shake = Math.max(this.shake, 0.3); });
        } else if (pick === 'ring') {
          e.cast = e.castMax = 0.55; e.cd = 0.55 + 1.35;
          this.after(0.55, () => { if (e.dead) return; this.bossRing(e, 12, 8.6, 0.85, 0); this.after(0.32, () => { if (!e.dead) this.bossRing(e, 12, 8.6, 0.85, Math.PI / 12); }); });
        } else if (pick === 'quake') {
          const q = this.clampBossPt(p.x, p.z); e.cast = e.castMax = 0.9; e.cd = 0.9 + 1.7 * (p2 ? 0.72 : 1);
          this.fx.telegCircle(q.x, q.z, 4.8, 0.9, PAL.red, 1); this.audio.telegraph();
          this.after(0.9, () => { if (e.dead) return; this.fx.smoke(e.x, 1.6, e.z, 6, 2.0, PAL.inkMid, 0.4); e.x = q.x; e.z = q.z; this.bossGeneralSlam(e); this.fx.pillar({ x: q.x, z: q.z, h: 7, w: 1.1, dur: 0.55, color: PAL.ink, lean: 0.5 }); this.audio.heavySwing(); });
        } else if (pick === 'volley') {
          e.cast = e.castMax = 0.6; e.cd = 0.6 + 1.6;
          this.after(0.6, () => { if (e.dead) return; this.bossRing(e, 14, 9.2, 0.7, rand(0, 1)); this.after(0.36, () => { if (!e.dead) this.bossRing(e, 14, 9.2, 0.7, 0.2); }); if (p2) this.after(0.9, () => { if (!e.dead) this.bossGeneralSweep(e); }); });
        } else {
          e.cast = e.castMax = 0.6; e.cd = 0.6 + 2.1; e.lastSummon = e.t;
          this.after(0.6, () => { if (!e.dead) this.bossSummon(e, p2 ? ['wolf', 'wolf', 'wolf', 'puppet'] : ['wolf', 'wolf', 'wolf']); });
        }
      } else if (B === 'painter') {
        const opts = p2 ? ['rain', 'sweep', 'cage', 'ring', 'sweep', 'rain', 'summon'] : ['rain', 'sweep', 'ring', 'summon'];
        pick = opts[e.pat % opts.length]; e.pat++;
        if (pick === 'rain') {
          e.cast = e.castMax = 0.45; e.cd = 0.45 + 1.75 * (p2 ? 0.72 : 1);
          this.after(0.32, () => { if (!e.dead) this.bossRain(e, p2 ? 11 : 7, 1.9, 0.95, 0.95); });
        } else if (pick === 'sweep') {
          e.cast = e.castMax = 0.6; e.cd = 0.6 + 1.65 * (p2 ? 0.72 : 1) + (p2 ? 0.42 : 0);
          this.after(0.6, () => { if (!e.dead) this.bossPainterSweep(e); });
          if (p2) this.after(1.05, () => { if (!e.dead) this.bossPainterSweep(e); });
        } else if (pick === 'ring') {
          e.cast = e.castMax = 0.55; e.cd = 0.55 + 1.6;
          this.after(0.55, () => { if (e.dead) return; this.bossRing(e, p2 ? 14 : 12, 8.2, 0.8, rand(0, 1)); if (p2) this.after(0.32, () => { if (!e.dead) this.bossRing(e, 14, 8.2, 0.8, Math.PI / 14); }); });
        } else if (pick === 'cage') {
          const cx = p.x, cz = p.z; e.cast = e.castMax = 0.95; e.cd = 0.95 + 1.85;
          this.fx.telegCircle(cx, cz, 4.4, 0.95, PAL.red, 1); this.audio.telegraph();
          e.facing = Math.atan2(cx - e.x, cz - e.z);
          this.after(0.95, () => { if (e.dead) return; const R = 4.5;
            if (Math.hypot(p.x - cx, p.z - cz) < R + p.radius * 0.3) this.damagePlayer(e.dmg * 1.0, p.x - cx, p.z - cz);
            this.fx.ring({ x: cx, z: cz, r0: 0.6, r1: R, dur: 0.5, color: PAL.ink, thick: 0.26, fill: 0.45 }); this.fx.ring({ x: cx, z: cz, r0: 0.3, r1: R * 0.6, dur: 0.4, color: PAL.red, thick: 0.14, fill: 0.4 });
            this.fx.slash({ x: cx, y: 1.2, z: cz, angle: rand(0, TAU), radius: R * 0.92, arc: TAU, inner: 0.5, dur: 0.46, revealTime: 0.1, color: PAL.ink, opacity: 0.9 });
            this.fx.glyph({ char: '牢', x: cx, z: cz, size: 6.5, style: 'sealChar', dur: 2.4, alpha: 0.8, rot: rand(-0.3, 0.3) });
            for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + rand(-0.2, 0.2), d = R * 0.86; this.fx.pillar({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, h: rand(3.4, 6), w: rand(0.55, 0.85), dur: 0.52, delay: rand(0, 0.08), color: i % 2 ? PAL.ink : PAL.redDeep, lean: 0.5 }); }
            this.fx.splat(cx, cz, 2.8, PAL.ink, 22); this.fx.particles.burst({ x: cx, y: 0.8, z: cz, count: 30, speed: [4, 12], size: [0.5, 1.6], life: [0.4, 0.9], color: [PAL.ink, PAL.red, PAL.inkMid], up: 5, radius: 1.2, gravity: 11 });
            this.audio.slam(1.0); this.audio.slashBig(); this.shake = Math.max(this.shake, 0.9); });
        } else {
          e.cast = e.castMax = 0.6; e.cd = 0.6 + 2.3;
          this.after(0.6, () => { if (!e.dead) this.bossSummon(e, ['crow', 'crow', 'crow']); });
        }
      } else if (B === 'tiger') {
        const opts = p2 ? ['pounce', 'roar', 'tail', 'pounce', 'volley', 'roar'] : ['pounce', 'roar', 'tail', 'pounce'];
        pick = opts[e.pat % opts.length]; e.pat++;
        if (pick === 'pounce') { this.bossTigerPounce(e, p2); }
        else if (pick === 'roar') { this.bossTigerRoar(e, p2); }
        else if (pick === 'tail') { this.bossTigerTail(e); }
        else { e.cast = e.castMax = 0.6; e.cd = 0.6 + 1.7; this.after(0.6, () => { if (e.dead) return; this.bossRing(e, 12, 8.8, 0.75, rand(0, 1)); if (p2) this.after(0.32, () => { if (!e.dead) this.bossRing(e, 12, 8.8, 0.75, 0.26); }); if (p2) this.after(0.8, () => { if (!e.dead) this.bossSummon(e, ['wolf', 'wolf']); }); }); }
      } else if (B === 'bride') {
        const opts = p2 ? ['umbrella', 'paper', 'blink', 'umbrella', 'paper', 'summon'] : ['umbrella', 'paper', 'blink', 'umbrella'];
        pick = opts[e.pat % opts.length]; e.pat++;
        if (pick === 'umbrella') { e.cast = e.castMax = 0.6; e.cd = 0.6 + 1.55 * (p2 ? 0.72 : 1); this.after(0.6, () => { if (e.dead) return; this.bossRing(e, p2 ? 16 : 12, 8.2, 0.78, rand(0, 1)); this.audio.lotusHit(2); this.fx.ring({ x: e.x, z: e.z, r0: 0.6, r1: 4.6, dur: 0.42, color: PAL.red, thick: 0.14, fill: 0.2 }); if (p2) this.after(0.34, () => { if (!e.dead) this.bossRing(e, 16, 8.2, 0.78, 0.2); }); }); }
        else if (pick === 'paper') { e.cast = e.castMax = 0.6; e.cd = 0.6 + 1.45 * (p2 ? 0.72 : 1); const dir = this.norm(p.x - e.x, p.z - e.z); e.facing = Math.atan2(dir.x, dir.z); this.fx.telegLine(e.x, e.z, e.facing, 15, 5.0, 0.6, PAL.red); this.audio.telegraph(); this.after(0.6, () => { if (e.dead) return; const n = p2 ? 7 : 5, y = 2.0 + (e.baseY || 0); for (let i = 0; i < n; i++) { const a = e.facing + (i - (n - 1) / 2) * 0.16; this.fireProjectile(e.x + Math.sin(a) * 1.2, y, e.z + Math.cos(a) * 1.2, Math.sin(a), Math.cos(a), 15.5, e.dmg * 0.8, { r: 0.44, life: 4.5 }); } this.fx.slash({ x: e.x + dir.x * 1.0, y: 2.1, z: e.z + dir.z * 1.0, angle: e.facing, radius: 4.2, arc: 2.4, inner: 0.4, dur: 0.3, revealTime: 0.07, color: PAL.paperLight, opacity: 0.8 }); this.audio.shoot(); this.shake = Math.max(this.shake, 0.3); }); }
        else if (pick === 'blink') { const a0 = rand(0, TAU), q = this.clampBossPt(p.x + Math.cos(a0) * 4.6, p.z + Math.sin(a0) * 4.6); this.fx.telegCircle(q.x, q.z, 4.6, 0.85, PAL.red, 1); this.audio.telegraph(); e.cast = e.castMax = 0.85; e.cd = 0.85 + 1.35 * (p2 ? 0.72 : 1); this.after(0.85, () => { if (e.dead) return; const ox = e.x, oz = e.z; this.fx.smoke(ox, 1.8, oz, 8, 1.8, PAL.inkMid, 0.4); this.fx.splat(ox, oz, 2.2, PAL.ink, 14);
          this.fx.smoke(q.x, 1.6, q.z, 8, 1.8, PAL.redDeep, 0.35); this.fx.ring({ x: q.x, z: q.z, r0: 0.6, r1: 4.8, dur: 0.46, color: PAL.red, thick: 0.22, fill: 0.4 }); this.fx.slash({ x: q.x, y: 1.9, z: q.z, angle: rand(0, TAU), radius: 4.6, arc: TAU, inner: 0.4, dur: 0.4, revealTime: 0.08, color: PAL.ink, opacity: 0.9 }); this.fx.slash({ x: q.x, y: 1.4, z: q.z, angle: rand(0, TAU), radius: 3.6, arc: 2.6, inner: 0.5, dur: 0.34, revealTime: 0.07, color: PAL.red, opacity: 0.7 });
          this.fx.glyph({ char: '纸', x: q.x, z: q.z, size: 5.2, style: 'sealChar', dur: 2.0, alpha: 0.75 }); this.fx.particles.burst({ x: q.x, y: 1.4, z: q.z, count: 34, speed: [4, 12], size: [0.4, 1.2], life: [0.4, 0.85], color: [PAL.paperLight, PAL.red, PAL.ink], up: 4, radius: 1.0, gravity: 6 });
          e.x = q.x; e.z = q.z; e.kx = e.kz = 0; e.facing = Math.atan2(p.x - q.x, p.z - q.z); this.audio.slam(0.9); this.audio.lotusHit(2); this.shake = Math.max(this.shake, 0.75);
          if (Math.hypot(p.x - q.x, p.z - q.z) < 4.7 + p.radius * 0.3) this.damagePlayer(e.dmg * 1.05, p.x - q.x, p.z - q.z); if (p2) this.bossRing(e, 10, 8.4, 0.65, rand(0, 1)); }); }
        else { e.cast = e.castMax = 0.6; e.cd = 0.6 + 2.2; this.after(0.6, () => { if (!e.dead) this.bossSummon(e, p2 ? ['crow', 'crow', 'archer', 'crow'] : ['crow', 'crow', 'archer']); }); }
      } else if (B === 'judge') {
        const opts = p2 ? ['brush', 'seal', 'chain', 'brush', 'seal', 'summon'] : ['brush', 'seal', 'chain', 'brush'];
        pick = opts[e.pat % opts.length]; e.pat++;
        if (pick === 'brush') { const dir = this.norm(p.x - e.x, p.z - e.z); e.facing = Math.atan2(dir.x, dir.z); e.cast = e.castMax = 0.9; e.cd = 0.9 + 1.6 * (p2 ? 0.72 : 1); this.fx.telegLine(e.x, e.z, e.facing, 16, 3.4, 0.9, PAL.red); this.audio.telegraph();
          this.after(0.9, () => { if (e.dead) return; const mx = e.x + dir.x * 6.5, mz = e.z + dir.z * 6.5; this.fx.slash({ x: e.x + dir.x * 1.2, y: 2.4, z: e.z + dir.z * 1.2, angle: e.facing, radius: 14.5, arc: 0.62, inner: 0.86, dur: 0.42, revealTime: 0.07, color: PAL.ink, opacity: 0.95, tiltX: 0.35 }); this.fx.slash({ x: e.x + dir.x * 1.2, y: 1.6, z: e.z + dir.z * 1.2, angle: e.facing, radius: 13.2, arc: 0.56, inner: 0.9, dur: 0.36, revealTime: 0.06, color: PAL.red, opacity: 0.72, flip: true, tiltX: 0.35 });
            for (let i = 0; i < 5; i++) { const d = 3 + i * 2.6; this.fx.pillar({ x: e.x + dir.x * d + rand(-0.5, 0.5), z: e.z + dir.z * d + rand(-0.5, 0.5), h: rand(3.2, 6.5), w: rand(0.55, 0.9), dur: 0.5, delay: i * 0.03, color: i % 2 ? PAL.ink : PAL.redDeep, lean: 0.8 }); this.fx.splat(e.x + dir.x * d, e.z + dir.z * d, rand(1.0, 2.0), PAL.ink, 18); }
            this.fx.crack({ x: mx, z: mz, r: 2.6, dur: 1.6 }); this.fx.impact({ x: mx, y: 1.8, z: mz, size: 3.6, color: PAL.ink, dur: 0.28 }); this.fx.particles.burst({ x: mx, y: 1.4, z: mz, count: 30, speed: [4, 13], size: [0.5, 1.6], life: [0.4, 0.9], color: [PAL.ink, PAL.inkMid, PAL.red, PAL.paper], up: 4, radius: 1.2, gravity: 10 }); this.audio.slashBig(); this.audio.slam(0.95); this.shake = Math.max(this.shake, 0.95);
            const px = p.x - e.x, pz = p.z - e.z, proj = px * dir.x + pz * dir.z, perp = Math.abs(px * dir.z - pz * dir.x); if (proj > 0 && proj < 16 && perp < 2.3 + p.radius * 0.3) this.damagePlayer(e.dmg * 1.15, dir.x, dir.z); }); }
        else if (pick === 'seal') { e.cast = e.castMax = 1.5; e.cd = 1.5 + 1.8 * (p2 ? 0.72 : 1); const n = p2 ? 4 : 3; for (let k = 0; k < n; k++) { const q = { x: p.x + rand(-1.2, 1.2), z: p.z + rand(-1.2, 1.2) }; this.fx.telegCircle(q.x, q.z, 3.0, 0.9 + k * 0.22, PAL.red, 1); this.after(0.9 + k * 0.22, () => { if (e.dead) return; this.bossSealHit(q.x, q.z, e.dmg * 0.95); }); } this.audio.telegraph(); }
        else if (pick === 'chain') { e.cast = e.castMax = 0.62; e.cd = 0.62 + 1.65; this.after(0.62, () => { if (e.dead) return; this.bossRing(e, 12, 8.6, 0.75, rand(0, 1)); this.after(0.3, () => { if (!e.dead) this.bossRing(e, 12, 8.6, 0.75, 0.26); }); this.after(0.55, () => { if (!e.dead) this.bossSealHit(p.x, p.z, e.dmg * 0.85, true); }); }); }
        else { e.cast = e.castMax = 0.6; e.cd = 0.6 + 2.3; this.after(0.6, () => { if (!e.dead) this.bossSummon(e, p2 ? ['archer', 'guard', 'guard'] : ['guard', 'guard']); }); }
      } else {
        const opts = p2 ? ['blink', 'rain', 'ring', 'slam', 'blink', 'summon'] : ['blink', 'slam', 'ring', 'rain', 'summon'];
        pick = opts[e.pat % opts.length]; e.pat++;
        if (pick === 'blink') {
          let a = rand(0, TAU), x = p.x + Math.cos(a) * 5.4, z = p.z + Math.sin(a) * 5.4;
          let cr = Math.hypot(x, z); const maxR = ARENA_R - 3.2; if (cr > maxR) { x *= maxR / cr; z *= maxR / cr; }
          this.fx.telegCircle(x, z, 4.8, 0.95, PAL.red, 1); this.audio.telegraph();
          e.cast = e.castMax = 0.95; e.cd = 0.95 + 1.15 * (p2 ? 0.72 : 1);
          this.after(0.95, () => { if (!e.dead) this.bossWuxiangBlink(e, x, z); });
        } else if (pick === 'rain') {
          e.cast = e.castMax = 0.42; e.cd = 0.42 + 1.7 * (p2 ? 0.72 : 1);
          this.after(0.32, () => { if (!e.dead) this.bossRain(e, p2 ? 13 : 9, 2.0, 1.0, 1.0); });
          if (p2) this.after(0.95, () => { if (!e.dead) this.bossRain(e, 7, 1.7, 0.85, 0.8); });
        } else if (pick === 'ring') {
          e.cast = e.castMax = 0.5; e.cd = 0.5 + 1.6;
          this.after(0.5, () => { if (e.dead) return; this.bossRing(e, 16, 8.0, 0.8, 0); if (p2) this.after(0.34, () => { if (!e.dead) { this.bossRing(e, 16, 8.0, 0.8, Math.PI / 16); } }); });
        } else if (pick === 'slam') {
          e.cast = e.castMax = 1.0; e.cd = 1.0 + 1.6 * (p2 ? 0.72 : 1);
          this.fx.telegCircle(e.x, e.z, 5.9, 1.0, PAL.red, 1); this.audio.telegraph();
          this.after(1.0, () => { if (!e.dead) this.bossWuxiangSlam(e); });
        } else {
          e.cast = e.castMax = 0.6; e.cd = 0.6 + 2.4;
          this.after(0.6, () => { if (!e.dead) this.bossSummon(e, p2 ? ['wolf', 'wolf', 'crow', 'crow', 'brute'] : ['wolf', 'wolf', 'crow', 'crow']); });
        }
      }
    },

    clampBossPt(x, z, pad) { const mr = ARENA_R - (pad || 3.0), cr = Math.hypot(x, z); return cr > mr ? { x: x * mr / cr, z: z * mr / cr } : { x, z }; },
    bossSealHit(x, z, dmg, small) {
      const p = this.p, R = small ? 2.5 : 3.0;
      if (Math.hypot(p.x - x, p.z - z) < R + p.radius * 0.3) this.damagePlayer(dmg, p.x - x, p.z - z);
      this.fx.ring({ x, z, r0: 0.4, r1: R, dur: 0.42, color: PAL.ink, thick: 0.2, fill: 0.45 });
      this.fx.ring({ x, z, r0: 0.2, r1: R * 0.6, dur: 0.32, color: PAL.red, thick: 0.12, fill: 0.4 });
      this.fx.crack({ x, z, r: R * 0.75, dur: 1.4, arms: 7 });
      this.fx.glyph({ char: '判', x, z, size: small ? 3.6 : 4.6, style: 'sealChar', dur: 1.8, alpha: 0.82, rot: rand(-0.3, 0.3) });
      this.fx.pillar({ x, z, h: rand(4.5, 6.5), w: 1.0, dur: 0.5, color: PAL.ink, lean: 0.4 });
      this.fx.splat(x, z, small ? 1.6 : 2.2, PAL.ink, 18);
      this.fx.particles.burst({ x, y: 0.6, z, count: small ? 14 : 20, speed: [3, 9], size: [0.5, 1.4], life: [0.35, 0.7], color: [PAL.ink, PAL.inkMid, PAL.red, PAL.paper], up: 4.5, radius: 0.8, gravity: 12 });
      this.fx.impact({ x, y: 1.4, z, size: small ? 2.2 : 2.9, color: PAL.ink, dur: 0.24 });
      this.audio.slam(small ? 0.7 : 0.88); this.audio.slashBig(); this.shake = Math.max(this.shake, 0.55);
    },
    bossTigerPounce(e, p2) {
      const p = this.p, q = this.clampBossPt(p.x, p.z, 2.4), R = 4.0;
      e.cast = e.castMax = 0.78; e.cd = 0.78 + 1.15 * (p2 ? 0.72 : 1);
      this.fx.telegCircle(q.x, q.z, R, 0.78, PAL.red, 1); this.audio.telegraph();
      const dir = this.norm(q.x - e.x, q.z - e.z); e.facing = Math.atan2(dir.x, dir.z);
      this.after(0.78, () => {
        if (e.dead) return; const ox = e.x, oz = e.z;
        this.fx.smoke(ox, 1.0, oz, 5, 1.5, PAL.inkMid, 0.32); this.fx.splat(ox, oz, 1.6, PAL.ink, 12);
        e.x = q.x; e.z = q.z; e.kx = e.kz = 0;
        this.fx.ring({ x: q.x, z: q.z, r0: 0.6, r1: R, dur: 0.46, color: PAL.ink, thick: 0.24, fill: 0.45 });
        this.fx.ring({ x: q.x, z: q.z, r0: 0.3, r1: R * 0.6, dur: 0.36, color: PAL.red, thick: 0.14, fill: 0.4 });
        this.fx.slash({ x: q.x, y: 1.3, z: q.z, angle: rand(0, TAU), radius: R * 0.92, arc: 2.8, inner: 0.4, dur: 0.36, revealTime: 0.07, color: PAL.ink, opacity: 0.92 });
        this.fx.slash({ x: q.x, y: 1.1, z: q.z, angle: rand(0, TAU), radius: R * 0.78, arc: 2.5, inner: 0.5, dur: 0.32, revealTime: 0.06, color: PAL.red, opacity: 0.7, flip: true });
        this.fx.crack({ x: q.x, z: q.z, r: 2.2, dur: 1.4, arms: 8 }); this.fx.impact({ x: q.x, y: 1.3, z: q.z, size: 3.4, color: PAL.ink, dur: 0.26 });
        this.fx.glyph({ char: '扑', x: q.x, z: q.z, size: 4.8, style: 'sealChar', dur: 1.8, alpha: 0.78, rot: rand(-0.3, 0.3) });
        this.fx.splat(q.x, q.z, 2.6, PAL.ink, 20); this.fx.particles.burst({ x: q.x, y: 0.7, z: q.z, count: 28, speed: [4, 12], size: [0.5, 1.5], life: [0.35, 0.8], color: [PAL.ink, PAL.inkMid, PAL.red, PAL.paper], up: 5, radius: 1.0, gravity: 12 });
        this.audio.slam(0.95); this.audio.slashBig(); this.shake = Math.max(this.shake, 0.85);
        if (Math.hypot(p.x - q.x, p.z - q.z) < R + p.radius * 0.3) this.damagePlayer(e.dmg * 1.1, p.x - q.x, p.z - q.z);
        if (p2) this.after(0.42, () => { if (!e.dead && this.state === 'playing') { const q2 = this.clampBossPt(p.x, p.z, 2.4); this.fx.telegCircle(q2.x, q2.z, 3.6, 0.6, PAL.red, 1); e.cast = Math.max(e.cast, 0.6); this.audio.telegraph(); this.after(0.6, () => { if (e.dead) return; e.x = q2.x; e.z = q2.z; this.fx.ring({ x: q2.x, z: q2.z, r0: 0.6, r1: 3.6, dur: 0.42, color: PAL.ink, thick: 0.22, fill: 0.4 }); this.fx.slash({ x: q2.x, y: 1.2, z: q2.z, angle: rand(0, TAU), radius: 3.4, arc: 2.6, inner: 0.42, dur: 0.34, revealTime: 0.07, color: PAL.ink, opacity: 0.9 }); this.fx.splat(q2.x, q2.z, 2.0, PAL.ink, 16); this.fx.impact({ x: q2.x, y: 1.2, z: q2.z, size: 2.8, color: PAL.red, dur: 0.24 }); this.audio.slam(0.8); this.shake = Math.max(this.shake, 0.65); if (Math.hypot(p.x - q2.x, p.z - q2.z) < 3.7 + p.radius * 0.3) this.damagePlayer(e.dmg * 0.95, p.x - q2.x, p.z - q2.z); }); } });
      });
    },
    bossTigerRoar(e, p2) {
      const p = this.p, dir = this.norm(p.x - e.x, p.z - e.z); e.facing = Math.atan2(dir.x, dir.z);
      e.cast = e.castMax = 0.8; e.cd = 0.8 + 1.7 * (p2 ? 0.72 : 1);
      this.fx.telegLine(e.x, e.z, e.facing, 12, 6.0, 0.8, PAL.red); this.audio.telegraph();
      this.after(0.8, () => {
        if (e.dead) return; const px = e.x + dir.x * 1.2, pz = e.z + dir.z * 1.2;
        this.fx.slash({ x: px, y: 1.9, z: pz, angle: e.facing, radius: 11.0, arc: 1.9, inner: 0.34, dur: 0.44, revealTime: 0.09, color: PAL.ink, opacity: 0.94, tiltX: 0.42 });
        this.fx.slash({ x: px, y: 1.5, z: pz, angle: e.facing, radius: 9.6, arc: 1.7, inner: 0.46, dur: 0.38, revealTime: 0.08, color: PAL.red, opacity: 0.72, flip: true, tiltX: 0.42 });
        for (let k = 0; k < 3; k++) this.fx.ring({ x: e.x, z: e.z, r0: 1.2 + k * 1.6, r1: 9.5 + k * 1.2, dur: 0.46 + k * 0.08, color: k === 1 ? PAL.red : PAL.ink, thick: 0.2 - k * 0.04, fill: 0.14, alpha: 0.62 });
        this.fx.impact({ x: px, y: 1.8, z: pz, size: 4.2, color: PAL.red, dur: 0.3, alpha: 0.8 });
        this.fx.particles.burst({ x: px, y: 1.6, z: pz, count: 34, speed: [6, 16], size: [0.5, 1.7], life: [0.4, 0.85], color: [PAL.ink, PAL.inkMid, PAL.red, PAL.paper], up: 3, radius: 1.4, gravity: 6, angle: Math.atan2(dir.z, dir.x), cone: 1.8 });
        for (let i = 0; i < 3; i++) { const a = e.facing + (i - 1) * 0.5, d = 4 + i * 2.2; this.fx.pillar({ x: e.x + Math.sin(a) * d, z: e.z + Math.cos(a) * d, h: rand(3.5, 6), w: 0.62, dur: 0.46, color: PAL.ink, lean: 1.1 }); }
        this.audio.bossRoar(); this.audio.slashBig(); this.shake = Math.max(this.shake, 0.95); this.hitstop = 0;
        const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz), ang = Math.acos(clamp((dx * dir.x + dz * dir.z) / (d || 1), -1, 1));
        if (d < 12 && ang < 0.95 + p.radius * 0.2 / Math.max(d, 1)) this.damagePlayer(e.dmg * 1.05, dir.x, dir.z);
      });
    },
    bossTigerTail(e) {
      const p = this.p, R = 6.2;
      e.cast = e.castMax = 0.52; e.cd = 0.52 + 1.25;
      this.fx.telegCircle(e.x, e.z, R, 0.52, PAL.red, 1); this.audio.telegraph();
      this.after(0.52, () => {
        if (e.dead) return;
        this.fx.slash({ x: e.x, y: 1.25, z: e.z, angle: rand(0, TAU), radius: R, arc: TAU, inner: 0.42, dur: 0.4, revealTime: 0.07, color: PAL.ink, opacity: 0.92 });
        this.fx.slash({ x: e.x, y: 1.05, z: e.z, angle: rand(0, TAU), radius: R * 0.8, arc: 2.7, inner: 0.54, dur: 0.34, revealTime: 0.06, color: PAL.red, opacity: 0.66, flip: true });
        this.fx.ring({ x: e.x, z: e.z, r0: 0.8, r1: R, dur: 0.42, color: PAL.ink, thick: 0.2, fill: 0.3 });
        this.fx.impact({ x: e.x, y: 1.3, z: e.z, size: 3.0, color: PAL.ink, dur: 0.24 });
        this.fx.particles.burst({ x: e.x, y: 0.9, z: e.z, count: 22, speed: [5, 13], size: [0.4, 1.2], life: [0.3, 0.6], color: [PAL.ink, PAL.inkMid, PAL.red], up: 2.5, radius: 2.4, gravity: 8 });
        this.audio.heavySwing(); this.audio.slash(3); this.shake = Math.max(this.shake, 0.6);
        if (Math.hypot(p.x - e.x, p.z - e.z) < R + p.radius * 0.3) this.damagePlayer(e.dmg * 0.95, p.x - e.x, p.z - e.z);
      });
    },
    bossUltTiger(e) {
      const p = this.p; e.cast = e.castMax = 2.6; e.cd = 2.6 + 2.0;
      this.fx.glyph({ char: '虎', x: e.x, z: e.z, size: 11, style: 'seal', dur: 4.2, alpha: 0.85 });
      for (let i = 0; i < 3; i++) {
        this.after(0.35 + i * 0.62, () => {
          if (e.dead) return; const q = this.clampBossPt(p.x + (i === 1 ? rand(-1.5, 1.5) : 0), p.z + (i === 1 ? rand(-1.5, 1.5) : 0), 2.4), R = i === 2 ? 6.2 : 4.8;
          this.fx.telegCircle(q.x, q.z, R, 0.6, PAL.red, 1); this.after(0.6, () => {
            if (e.dead) return; e.x = q.x; e.z = q.z; e.kx = e.kz = 0;
            this.fx.ring({ x: q.x, z: q.z, r0: 0.8, r1: R, dur: 0.55, color: PAL.ink, thick: 0.32, fill: 0.5 });
            this.fx.ring({ x: q.x, z: q.z, r0: 0.4, r1: R * 0.62, dur: 0.45, color: PAL.red, thick: 0.18, fill: 0.45 });
            this.fx.slash({ x: q.x, y: 1.25, z: q.z, angle: rand(0, TAU), radius: R * 0.95, arc: TAU, inner: 0.52, dur: 0.5, revealTime: 0.1, color: PAL.ink, opacity: 0.9 });
            this.fx.crack({ x: q.x, z: q.z, r: R * 0.7, dur: 2.2, arms: 10, color2: PAL.redBright });
            this.fx.glyph({ char: i === 2 ? '震' : '山', x: q.x, z: q.z, size: i === 2 ? 10 : 6, style: 'sealChar', dur: 3.0, alpha: 0.85 });
            for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + rand(-0.2, 0.2), d = rand(2.4, R * 0.85); this.fx.pillar({ x: q.x + Math.cos(a) * d, z: q.z + Math.sin(a) * d, h: rand(4, 8), w: rand(0.6, 1.0), dur: 0.6, delay: rand(0, 0.1), color: k % 3 === 0 ? PAL.redDeep : PAL.ink, lean: 0.9 }); }
            this.fx.splat(q.x, q.z, 4.0, PAL.ink, 26); for (let k = 0; k < 8; k++) { const a = rand(0, TAU), d = rand(1.8, R); this.fx.splat(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, rand(1.0, 2.2), k % 3 === 0 ? PAL.red : PAL.ink, 22); }
            this.fx.impact({ x: q.x, y: 1.8, z: q.z, size: i === 2 ? 5.4 : 4.2, color: PAL.ink, dur: 0.34 });
            this.fx.particles.burst({ x: q.x, y: 0.9, z: q.z, count: i === 2 ? 70 : 40, speed: [5, 17], size: [0.6, 2.0], life: [0.5, 1.1], color: [PAL.ink, PAL.inkMid, PAL.red, PAL.paper], up: 6, radius: 1.4, gravity: 12 });
            this.audio.slam(i === 2 ? 1.35 : 1.05); this.audio.bossRoar(); this.shake = Math.max(this.shake, i === 2 ? 1.35 : 1.0);
            if (i === 0) this.bossSummon(e, ['wolf', 'wolf', 'wolf']);
            if (Math.hypot(p.x - q.x, p.z - q.z) < R + p.radius * 0.35) this.damagePlayer(e.dmg * (i === 2 ? 1.3 : 1.05), p.x - q.x, p.z - q.z);
          });
        });
      }
    },
    bossUltBride(e) {
      const p = this.p; e.cast = e.castMax = 2.45; e.cd = 2.45 + 2.1;
      this.fx.glyph({ char: '葬', x: p.x, z: p.z, size: 11, style: 'seal', dur: 4.4, alpha: 0.82 });
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.2; this.fx.pillar({ x: p.x + Math.cos(a) * 4.6, z: p.z + Math.sin(a) * 4.6, h: rand(3.5, 6.5), w: rand(0.55, 0.9), dur: 1.3, delay: 0.35 + i * 0.03, color: i % 2 ? PAL.redDeep : PAL.ink, lean: 0.5 }); }
      this.after(0.55, () => { if (!e.dead) this.bossRain(e, 13, 2.0, 1.0, 0.8); });
      // 妖姬踏纸移位，三度旋转伞骨放出纸刃环
      [[1.0, 0], [1.38, 0.26], [1.76, 0.52]].forEach(([d, off], k) => {
        this.after(d, () => {
          if (e.dead) return; const a = rand(0, TAU), q = this.clampBossPt(p.x + Math.cos(a) * 6.0, p.z + Math.sin(a) * 6.0, 3.2);
          this.fx.smoke(e.x, 1.7, e.z, 6, 1.8, PAL.redDeep, 0.35); e.x = q.x; e.z = q.z; e.kx = e.kz = 0; e.facing = Math.atan2(p.x - q.x, p.z - q.z);
          this.fx.ring({ x: q.x, z: q.z, r0: 0.6, r1: 4.8, dur: 0.42, color: k % 2 ? PAL.ink : PAL.red, thick: 0.22, fill: 0.35 });
          this.fx.slash({ x: q.x, y: 2.0, z: q.z, angle: rand(0, TAU), radius: 4.6, arc: TAU, inner: 0.44, dur: 0.36, revealTime: 0.06, color: k % 2 ? PAL.red : PAL.ink, opacity: 0.88 });
          this.fx.splat(q.x, q.z, 2.0, k % 2 ? PAL.red : PAL.ink, 16); this.audio.lotusHit(k + 1);
          this.bossRing(e, 14, 8.4, 0.62, off);
        });
      });
      this.after(2.0, () => { if (e.dead) return; this.bossRing(e, 16, 8.0, 0.6, 0); this.audio.lotusHit(4); });
    },
    bossUltJudge(e) {
      const p = this.p; e.cast = e.castMax = 2.8; e.cd = 2.8 + 2.0;
      this.fx.glyph({ char: '判', x: 0, z: 0, size: 15, style: 'sealChar', dur: 4.8, alpha: 0.5 });
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.25; this.fx.pillar({ x: p.x + Math.cos(a) * 5.0, z: p.z + Math.sin(a) * 5.0, h: rand(4, 7.5), w: rand(0.6, 0.95), dur: 1.4, delay: 0.3 + i * 0.03, color: i % 3 === 0 ? PAL.redDeep : PAL.ink, lean: 0.6 }); }
      this.after(0.5, () => { if (!e.dead) this.bossRain(e, 10, 1.9, 1.0, 0.8); });
      [[1.05, 7.0, 0.95], [1.5, 9.6, 1.0], [1.95, 12.4, 1.15]].forEach(([d, R, m], i) => { this.after(d, () => { if (e.dead) return; this.bossGroundWave(e, R, e.dmg * m, i === 1 ? PAL.redDeep : PAL.ink, { thick: 0.46 }); if (i === 1) this.bossRing(e, 14, 8.6, 0.6, 0); }); });
      this.after(1.2, () => { if (e.dead) return; const dir = this.norm(p.x - e.x, p.z - e.z); e.facing = Math.atan2(dir.x, dir.z); this.fx.slash({ x: e.x + dir.x * 1.2, y: 2.5, z: e.x * 0 + e.z + dir.z * 1.2, angle: e.facing, radius: 17, arc: 0.5, inner: 0.88, dur: 0.5, revealTime: 0.08, color: PAL.ink, opacity: 0.95, tiltX: 0.35 }); this.fx.slash({ x: e.x + dir.x * 1.2, y: 1.6, z: e.z + dir.z * 1.2, angle: e.facing, radius: 16, arc: 0.46, inner: 0.9, dur: 0.44, revealTime: 0.07, color: PAL.red, opacity: 0.75, flip: true, tiltX: 0.35 }); for (let k = 0; k < 6; k++) this.fx.pillar({ x: e.x + dir.x * (3 + k * 2.4), z: e.z + dir.z * (3 + k * 2.4), h: rand(4, 7), w: 0.8, dur: 0.5, delay: k * 0.03, color: k % 2 ? PAL.ink : PAL.redDeep, lean: 0.7 }); this.audio.slashBig(); this.audio.bossRoar(); this.shake = Math.max(this.shake, 1.0);
        const px = p.x - e.x, pz = p.z - e.z, proj = px * dir.x + pz * dir.z, perp = Math.abs(px * dir.z - pz * dir.x); if (proj > 0 && proj < 18 && perp < 2.6 + p.radius * 0.3) this.damagePlayer(e.dmg * 1.15, dir.x, dir.z); });
      this.after(2.25, () => { if (e.dead) return; this.bossSummon(e, ['assassin', 'guard']); });
    },
    bossEnterPhase2(e) {
      e.phase2 = true; e.speed *= 1.25; e.cd = Math.min(e.cd, 0.85); e.ultCd = Math.min(e.ultCd, 1.0);
      this.audio.bossRoar(); this.shake = Math.max(this.shake, 0.95); this.flash = 0.3;
      if (this.audio.setBoss) this.audio.setBoss(true, 2);
      if (this.audio.bossPhase) this.audio.bossPhase(e.bossType);
      this.showStamp('狂', true); this.floatChar('墨 煞', 'red', window.innerWidth * 0.5, window.innerHeight * 0.3, 82);
      this.say(`<b>${e.name}</b>　${D.bossPhaseLines[e.bossType] || ''}`, 3300);
      this.fx.ring({ x: e.x, z: e.z, r0: 1, r1: 8.5, dur: 0.7, color: PAL.red, thick: 0.24, fill: 0.4 });
      this.fx.ring({ x: e.x, z: e.z, r0: 0.5, r1: 6, dur: 0.55, color: PAL.ink, thick: 0.2, fill: 0.45 });
      this.fx.splat(e.x, e.z, 3.6, PAL.red, 24);
      this.fx.particles.burst({ x: e.x, y: 2.0, z: e.z, count: 40, speed: [4, 12], size: [0.6, 1.8], life: [0.5, 1.0], color: [PAL.ink, PAL.red], up: 5, radius: 1, gravity: 9 });
      this.fx.impact({ x: e.x, y: 2.4, z: e.z, size: 5.0, color: PAL.red, dur: 0.36 });
      this.fx.impact({ x: e.x, y: 2.2, z: e.z, size: 3.4, color: PAL.ink, dur: 0.3 });
      this.fx.glyph({ char: '狂', x: e.x, z: e.z + 1.2, size: 8.5, style: 'seal', dur: 3.2, alpha: 0.86 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.3; this.fx.pillar({ x: e.x + Math.cos(a) * 3.2, z: e.z + Math.sin(a) * 3.2, h: rand(3.8, 6.5), w: 0.8, dur: 0.66, delay: i * 0.025, color: i % 2 ? PAL.redDeep : PAL.ink, lean: 1.0 }); }
    },

    bossGeneralSweep(e) {
      const p = this.p; const dir = this.norm(p.x - e.x, p.z - e.z); e.facing = Math.atan2(dir.x, dir.z);
      this.fx.slash({ x: e.x + dir.x * 0.7, y: 2.35, z: e.z + dir.z * 0.7, angle: e.facing, radius: 6.8, arc: 3.0, inner: 0.3, dur: 0.42, revealTime: 0.1, color: PAL.ink, opacity: 0.94 });
      this.fx.slash({ x: e.x + dir.x * 0.7, y: 1.9, z: e.z + dir.z * 0.7, angle: e.facing, radius: 6.2, arc: 2.6, inner: 0.42, dur: 0.36, revealTime: 0.09, color: PAL.red, opacity: 0.45, flip: true });
      for (let i = 0; i < 3; i++) { const a = e.facing + rand(-1.2, 1.2), d = rand(2.5, 6.5); this.fx.splat(e.x + Math.sin(a) * d, e.z + Math.cos(a) * d, rand(1.0, 2.0), PAL.ink, 20); }
      this.fx.impact({ x: e.x + dir.x * 3.4, y: 2.1, z: e.z + dir.z * 3.4, size: 3.2, color: PAL.redDeep, dur: 0.26, alpha: 0.75 });
      this.fx.pillar({ x: e.x + dir.x * 3.8 - dir.z * 1.4, z: e.z + dir.z * 3.8 + dir.x * 1.4, h: 4.6, w: 0.7, dur: 0.5, color: PAL.ink, lean: 1.3 });
      this.audio.slash(2); this.shake = Math.max(this.shake, 0.45);
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
      const ang = Math.acos(clamp((dx * dir.x + dz * dir.z) / (d || 1), -1, 1));
      if (d < 7.0 && ang < 1.52 + p.radius * 0.25 / Math.max(d, 1)) this.damagePlayer(e.dmg * 1.05, dir.x, dir.z);
    },

    bossGeneralSlam(e) {
      const p = this.p, R = 5.0;
      if (Math.hypot(p.x - e.x, p.z - e.z) < R + p.radius * 0.35) this.damagePlayer(e.dmg * 1.25, p.x - e.x, p.z - e.z);
      this.fx.ring({ x: e.x, z: e.z, r0: 1, r1: R, dur: 0.6, color: PAL.ink, thick: 0.32, fill: 0.55 });
      this.fx.ring({ x: e.x, z: e.z, r0: 0.5, r1: R * 0.62, dur: 0.46, color: PAL.red, thick: 0.16, fill: 0.45 });
      this.fx.slash({ x: e.x, y: 1.2, z: e.z, angle: 0, radius: R * 0.92, arc: TAU, inner: 0.55, dur: 0.5, revealTime: 0.12, color: PAL.ink, opacity: 0.85 });
      this.fx.splat(e.x, e.z, 3.6, PAL.ink, 24);
      for (let i = 0; i < 6; i++) { const a = rand(0, TAU), d = rand(1.6, R); this.fx.splat(e.x + Math.cos(a) * d, e.z + Math.sin(a) * d, rand(0.7, 1.6), i === 0 ? PAL.red : PAL.ink, 20); }
      this.fx.particles.burst({ x: e.x, y: 0.8, z: e.z, count: 36, speed: [5, 14], size: [0.6, 1.8], life: [0.5, 1.0], color: [PAL.ink, PAL.inkMid, PAL.red], up: 5, radius: 1.2, gravity: 12 });
      this.fx.smoke(e.x, 1.0, e.z, 8, 2.0, PAL.inkMid, 0.35);
      this.fx.impact({ x: e.x, y: 2.0, z: e.z, size: 4.2, color: PAL.ink, dur: 0.32 });
      this.fx.impact({ x: e.x, y: 1.7, z: e.z, size: 2.4, color: PAL.red, dur: 0.26, alpha: 0.8 });
      this.fx.glyph({ char: '镇', x: e.x, z: e.z, size: 8, style: 'sealChar', dur: 2.8, alpha: 0.8 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + rand(-0.2, 0.2), d = rand(2.0, 4.4); this.fx.pillar({ x: e.x + Math.cos(a) * d, z: e.z + Math.sin(a) * d, h: rand(3, 5.8), w: rand(0.55, 0.85), dur: 0.55, delay: rand(0, 0.1), color: i % 3 === 0 ? PAL.redDeep : PAL.ink, lean: 0.8 }); }
      this.audio.slam(1.15); this.shake = Math.max(this.shake, 1.05);
      if (e.phase2) this.bossRing(e, 10, 7.5, 0.8, 0);
    },

    bossPainterSweep(e) {
      const p = this.p; const dir = this.norm(p.x - e.x, p.z - e.z); e.facing = Math.atan2(dir.x, dir.z);
      this.fx.slash({ x: e.x + dir.x * 0.6, y: 2.3, z: e.z + dir.z * 0.6, angle: e.facing, radius: 6.7, arc: 3.75, inner: 0.28, dur: 0.44, revealTime: 0.11, color: PAL.ink, opacity: 0.94 });
      this.fx.slash({ x: e.x, y: 1.7, z: e.z, angle: e.facing, radius: 5.8, arc: 3.2, inner: 0.46, dur: 0.38, revealTime: 0.09, color: PAL.red, opacity: 0.5, flip: true });
      for (let i = 0; i < 4; i++) { const a = e.facing + rand(-1.7, 1.7), d = rand(2.5, 6.5); this.fx.splat(e.x + Math.sin(a) * d, e.z + Math.cos(a) * d, rand(1.0, 2.2), i === 0 ? PAL.red : PAL.ink, 22); }
      for (let i = 0; i < 3; i++) { const a = e.facing + (i - 1) * 0.85, d = rand(3.5, 5.2); this.fx.pillar({ x: e.x + Math.sin(a) * d, z: e.z + Math.cos(a) * d, h: rand(3.5, 5.5), w: rand(0.55, 0.8), dur: 0.5, delay: i * 0.03, color: i === 1 ? PAL.redDeep : PAL.ink, lean: 1.1 }); }
      this.fx.impact({ x: e.x + dir.x * 3.2, y: 2.2, z: e.z + dir.z * 3.2, size: 3.0, color: PAL.ink, dur: 0.26 });
      this.fx.particles.burst({ x: e.x + dir.x * 3, y: 1.6, z: e.z + dir.z * 3, count: 10, speed: [2, 6], size: [0.35, 0.8], life: [0.4, 0.8], color: [PAL.red, PAL.redBright, PAL.paper], up: 2, radius: 1.6, gravity: 3 });
      this.audio.slash(2); this.shake = Math.max(this.shake, 0.5);
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
      const ang = Math.acos(clamp((dx * dir.x + dz * dir.z) / (d || 1), -1, 1));
      if (d < 6.9 && ang < 1.88 + p.radius * 0.25 / Math.max(d, 1)) this.damagePlayer(e.dmg * 1.1, dir.x, dir.z);
    },

    bossRain(e, count, radius, delay, dmgMul) {
      const p = this.p, pts = [{ x: p.x, z: p.z }];
      for (let i = 1; i < count; i++) {
        const a = rand(0, TAU), r = rand(2.2, 9.6);
        let x = clamp(p.x + Math.cos(a) * r, -ARENA_R + 1.8, ARENA_R - 1.8), z = clamp(p.z + Math.sin(a) * r, -ARENA_R + 1.8, ARENA_R - 1.8);
        const cr = Math.hypot(x, z), mr = ARENA_R - 1.8; if (cr > mr) { x *= mr / cr; z *= mr / cr; }
        pts.push({ x, z });
      }
      pts.forEach((q) => {
        this.fx.telegCircle(q.x, q.z, radius, delay, PAL.red, 1);
        this.after(delay, () => { if (!e.dead) this.rainHit(q.x, q.z, radius, e.dmg * dmgMul); });
      });
      this.audio.telegraph();
    },
    rainHit(x, z, R, dmg) {
      const p = this.p;
      if (Math.hypot(p.x - x, p.z - z) < R + p.radius * 0.3) this.damagePlayer(dmg, p.x - x, p.z - z);
      this.fx.ring({ x, z, r0: 0.4, r1: R, dur: 0.45, color: PAL.ink, thick: 0.22, fill: 0.5 });
      this.fx.ring({ x, z, r0: 0.2, r1: R * 0.6, dur: 0.35, color: PAL.red, thick: 0.1, fill: 0.4 });
      this.fx.splat(x, z, 2.0, PAL.ink, 20);
      this.fx.particles.burst({ x, y: 0.4, z, count: 18, speed: [3, 9], size: [0.5, 1.4], life: [0.35, 0.75], color: [PAL.ink, PAL.inkMid, PAL.ink], up: 5, radius: 0.8, gravity: 13 });
      this.fx.smoke(x, 0.7, z, 4, 1.4, PAL.inkMid, 0.3);
      this.fx.impact({ x, y: 1.1, z, size: R * 0.95, color: PAL.ink, dur: 0.22, alpha: 0.8 });
      if (Math.random() < 0.45) this.fx.pillar({ x: x + rand(-0.4, 0.4), z: z + rand(-0.4, 0.4), h: rand(3, 5), w: 0.6, dur: 0.42, color: Math.random() < 0.3 ? PAL.redDeep : PAL.ink, lean: 0.9 });
      this.audio.boom();
      if (Math.hypot(p.x - x, p.z - z) < 9) this.shake = Math.max(this.shake, 0.28);
    },

    bossWuxiangBlink(e, x, z) {
      const p = this.p, ox = e.x, oz = e.z;
      this.fx.smoke(ox, 1.6, oz, 10, 2.2, PAL.inkMid, 0.45);
      this.fx.particles.burst({ x: ox, y: 1.8, z: oz, count: 26, speed: [3, 9], size: [0.6, 1.8], life: [0.4, 0.9], color: PAL.ink, up: 4, radius: 1.0, gravity: 4 });
      this.fx.splat(ox, oz, 2.4, PAL.ink, 16);
      e.x = x; e.z = z; e.kx = e.kz = 0;
      e.facing = Math.atan2(p.x - x, p.z - z);
      this.fx.slash({ x, y: 1.7, z, angle: 0, radius: 5.3, arc: TAU, inner: 0.38, dur: 0.46, revealTime: 0.1, color: PAL.ink, opacity: 0.92 });
      this.fx.slash({ x, y: 1.25, z, angle: 0.4, radius: 4.1, arc: TAU, inner: 0.5, dur: 0.4, revealTime: 0.08, color: PAL.red, opacity: 0.62 });
      this.fx.ring({ x, z, r0: 0.8, r1: 5.1, dur: 0.5, color: PAL.ink, thick: 0.26, fill: 0.5 });
      this.fx.splat(x, z, 3.0, PAL.ink, 22);
      this.fx.particles.burst({ x, y: 1.5, z, count: 40, speed: [4, 13], size: [0.6, 1.8], life: [0.4, 0.9], color: [PAL.ink, PAL.inkMid, PAL.red], up: 5, radius: 1.0, gravity: 11 });
      this.fx.impact({ x, y: 1.8, z, size: 4.4, color: PAL.ink, dur: 0.32 });
      this.fx.impact({ x, y: 1.5, z, size: 2.6, color: PAL.red, dur: 0.26, alpha: 0.8 });
      this.fx.glyph({ char: '空', x, z, size: 7.5, style: 'sealChar', dur: 2.6, alpha: 0.8, rot: rand(-0.4, 0.4) });
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + rand(-0.2, 0.2), d = rand(1.8, 4.2); this.fx.pillar({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, h: rand(3.2, 6), w: rand(0.55, 0.85), dur: 0.55, delay: rand(0, 0.08), color: i % 2 ? PAL.ink : PAL.redDeep, lean: 0.9 }); }
      this.audio.slam(1.0); this.audio.slash(2); this.shake = Math.max(this.shake, 0.9);
      if (Math.hypot(p.x - x, p.z - z) < 5.15 + p.radius * 0.3) this.damagePlayer(e.dmg * 1.2, p.x - x, p.z - z);
      if (e.phase2) this.bossRing(e, 8, 7.6, 0.75, rand(0, 1));
    },

    bossWuxiangSlam(e) {
      const p = this.p, R = 5.9;
      if (Math.hypot(p.x - e.x, p.z - e.z) < R + p.radius * 0.35) this.damagePlayer(e.dmg * 1.3, p.x - e.x, p.z - e.z);
      this.fx.ring({ x: e.x, z: e.z, r0: 1, r1: R, dur: 0.65, color: PAL.ink, thick: 0.34, fill: 0.55 });
      this.fx.ring({ x: e.x, z: e.z, r0: 0.5, r1: R * 0.66, dur: 0.5, color: PAL.red, thick: 0.18, fill: 0.45 });
      this.fx.slash({ x: e.x, y: 1.3, z: e.z, angle: 0, radius: R * 0.94, arc: TAU, inner: 0.52, dur: 0.52, revealTime: 0.12, color: PAL.ink, opacity: 0.88 });
      this.fx.splat(e.x, e.z, 4.0, PAL.ink, 26);
      for (let i = 0; i < 7; i++) { const a = rand(0, TAU), d = rand(1.8, R); this.fx.splat(e.x + Math.cos(a) * d, e.z + Math.sin(a) * d, rand(0.8, 1.8), i < 2 ? PAL.red : PAL.ink, 22); }
      this.fx.particles.burst({ x: e.x, y: 0.9, z: e.z, count: 44, speed: [5, 15], size: [0.6, 2.0], life: [0.5, 1.1], color: [PAL.ink, PAL.inkMid, PAL.red, PAL.paper], up: 5.5, radius: 1.3, gravity: 12 });
      this.fx.smoke(e.x, 1.2, e.z, 9, 2.2, PAL.inkMid, 0.38);
      this.fx.impact({ x: e.x, y: 2.4, z: e.z, size: 5.4, color: PAL.ink, dur: 0.36 });
      this.fx.impact({ x: e.x, y: 2.0, z: e.z, size: 3.2, color: PAL.red, dur: 0.3, alpha: 0.85 });
      this.fx.glyph({ char: '灭', x: e.x, z: e.z, size: 9.5, style: 'seal', dur: 3.0, alpha: 0.86 });
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rand(-0.2, 0.2), d = rand(2.2, 5.2); this.fx.pillar({ x: e.x + Math.cos(a) * d, z: e.z + Math.sin(a) * d, h: rand(4, 7.5), w: rand(0.6, 1.0), dur: 0.6, delay: rand(0, 0.12), color: i % 3 === 0 ? PAL.redDeep : PAL.ink, lean: 0.9 }); }
      this.audio.slam(1.25); this.shake = Math.max(this.shake, 1.15);
      if (e.phase2) this.bossRing(e, 12, 7.8, 0.75, rand(0, 1));
    },

    bossRing(e, n, speed, dmgMul, offset) {
      const y = (e.baseY || 0) + 1.9;
      for (let i = 0; i < n; i++) {
        const a = offset + i / n * TAU;
        this.fireProjectile(e.x + Math.cos(a) * 1.3, y, e.z + Math.sin(a) * 1.3, Math.cos(a), Math.sin(a), speed, e.dmg * dmgMul, { r: 0.46, life: 5 });
      }
      this.audio.shoot();
      this.fx.ring({ x: e.x, z: e.z, r0: 0.6, r1: 2.6, dur: 0.3, color: PAL.ink, thick: 0.14, fill: 0.2 });
    },

    bossSummon(e, types) {
      types.forEach((type, i) => {
        if (this.enemies.length >= 38) return;
        const a = rand(0, TAU), r = 3.6 + i * 0.8;
        let x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r; const cr = Math.hypot(x, z), mr = ARENA_R - 1.6; if (cr > mr) { x *= mr / cr; z *= mr / cr; }
        this.spawnEnemy(type, x, z, { hpMul: (e.sHp || 1) * 0.5, dmgMul: (e.sDmg || 1) * 0.8 });
      });
    },

    // ================= 魁首 · 墨煞大招（慢动作蓄势 + 震撼连段） =================
    bossSlow(dur, factor) { this.addSlowmo(dur, factor || 0.35); },
    bossGroundWave(e, R, dmg, colorA, opts) {
      const p = this.p; opts = opts || {};
      const colA = colorA !== undefined ? colorA : PAL.ink;
      this.fx.ring({ x: e.x, z: e.z, r0: 0.8, r1: R, dur: 0.56, color: colA, thick: opts.thick || 0.44, fill: 0.55 });
      this.fx.ring({ x: e.x, z: e.z, r0: 0.3, r1: R * 0.72, dur: 0.44, color: PAL.red, thick: 0.18, fill: 0.45 });
      this.fx.slash({ x: e.x, y: 1.25, z: e.z, angle: rand(0, TAU), radius: R * 0.94, arc: TAU, inner: 0.6, dur: 0.5, revealTime: 0.12, color: colA, opacity: 0.9 });
      this.fx.impact({ x: e.x, y: 1.6, z: e.z, size: R * 0.62, color: colA, dur: 0.3, alpha: 0.8 });
      for (let i = 0; i < 6; i++) { const a = rand(0, TAU), d = rand(2, R * 0.9); this.fx.splat(e.x + Math.cos(a) * d, e.z + Math.sin(a) * d, rand(1.0, 2.2), i === 0 ? PAL.red : PAL.ink, 20); }
      this.fx.particles.burst({ x: e.x, y: 0.9, z: e.z, count: 28, speed: [5, 15], size: [0.5, 1.7], life: [0.4, 0.9], color: [PAL.ink, PAL.inkMid, PAL.red], up: 4.5, radius: 1.2, gravity: 10 });
      this.audio.slam(0.95); this.shake = Math.max(this.shake, 0.85); this.queueHitstop(0.03);
      if (Math.hypot(p.x - e.x, p.z - e.z) < R + p.radius * 0.35) this.damagePlayer(dmg, p.x - e.x, p.z - e.z);
    },
    bossUlt(e) {
      const info = (D.bossUlts && D.bossUlts[e.bossType]) || { name: '墨煞', stamp: '煞' };
      this.bossSlow(0.62, 0.3);
      this.flash = Math.max(this.flash, 0.28); this.shake = Math.max(this.shake, 0.7);
      this.showStamp(info.stamp, false);
      this.floatChar(info.name, 'red', window.innerWidth * 0.5, window.innerHeight * 0.25, 72);
      const line = e.bossType === 'general' ? '千军万马，皆化墨啸！' : e.bossType === 'painter' ? '此方天地，已入我画中！' : e.bossType === 'wuxiang' ? '轮回无尽，你逃不出这墨渊！' : e.bossType === 'tiger' ? '一啸山河动，万兽听我号令！' : e.bossType === 'bride' ? '纸伞既开，便请公子入葬！' : '判词已下——墨狱，开！';
      this.say(`<b>${e.name}</b>　「${info.name}」——${line}`, 3600);
      this.audio.dragonRoar(); this.audio.ultHit(); if (this.audio.bossUltCue) this.audio.bossUltCue(e.bossType);
      if (this.playUltOverlay) this.playUltOverlay(info.stamp);
      this.fx.glyph({ char: info.stamp, x: e.x, z: e.z + 1.2, size: 12, style: 'seal', dur: 4.4, alpha: 0.86 });
      this.fx.ring({ x: e.x, z: e.z, r0: 0.8, r1: 14, dur: 0.8, color: PAL.ink, thick: 0.34, fill: 0.4 });
      this.fx.particles.burst({ x: e.x, y: 2.2, z: e.z, count: 40, speed: [4, 13], size: [0.6, 1.9], life: [0.5, 1.1], color: [PAL.ink, PAL.red, PAL.inkMid], up: 6, radius: 1.5, gravity: 8 });
      if (e.bossType === 'general') this.bossUltGeneral(e);
      else if (e.bossType === 'painter') this.bossUltPainter(e);
      else if (e.bossType === 'wuxiang') this.bossUltWuxiang(e);
      else if (e.bossType === 'tiger') this.bossUltTiger(e);
      else if (e.bossType === 'bride') this.bossUltBride(e);
      else this.bossUltJudge(e);
    },
    bossUltGeneral(e) {
      const dmg = e.dmg * 1.1;
      e.cast = e.castMax = 2.75; e.cd = 2.75 + 1.8;
      this.fx.telegCircle(e.x, e.z, 12.5, 1.15, PAL.red, 1);
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.3; this.fx.pillar({ x: e.x + Math.cos(a) * rand(3, 9), z: e.z + Math.sin(a) * rand(3, 9), h: rand(4, 8), w: rand(0.6, 1.0), dur: 1.2, delay: 0.25 + i * 0.05, color: i % 3 === 0 ? PAL.redDeep : PAL.ink, lean: 0.9 }); }
      for (let w = 0; w < 3; w++) {
        this.after(1.15 + w * 0.5, () => {
          if (e.dead) return;
          this.bossGroundWave(e, 13.5, dmg, w === 1 ? PAL.redDeep : PAL.ink);
          this.bossRing(e, 10, 8.4, 0.55, w * Math.PI / 10);
          if (w === 0) this.bossSummon(e, ['wolf', 'wolf', 'spider']);
          if (w === 2) this.audio.bossRoar();
        });
      }
      this.after(1.2, () => { if (e.dead) return; this.fx.slash({ x: e.x, y: 2.8, z: e.z, angle: e.facing, radius: 9.5, arc: 3.6, inner: 0.3, dur: 0.5, revealTime: 0.1, color: PAL.ink, opacity: 0.95 }); this.audio.slashBig(); });
    },
    bossUltPainter(e) {
      const p = this.p;
      e.cast = e.castMax = 2.25; e.cd = 2.25 + 2.2;
      const cx = p.x, cz = p.z;
      this.fx.glyph({ char: '囚', x: cx, z: cz, size: 13, style: 'seal', dur: 4.6, alpha: 0.8 });
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.2; this.fx.pillar({ x: cx + Math.cos(a) * 4.2, z: cz + Math.sin(a) * 4.2, h: rand(3.5, 6.5), w: rand(0.5, 0.85), dur: 1.3, delay: 0.3 + i * 0.03, color: i % 2 ? PAL.redDeep : PAL.ink, lean: 0.5 }); }
      this.after(0.55, () => { if (!e.dead) this.bossRain(e, 15, 2.0, 1.05, 0.8); });
      this.after(1.25, () => {
        if (e.dead) return;
        this.fx.slash({ x: e.x, y: 2.6, z: e.z, angle: e.facing, radius: 9.0, arc: TAU, inner: 0.34, dur: 0.56, revealTime: 0.12, color: PAL.ink, opacity: 0.95 });
        this.fx.slash({ x: e.x, y: 2.1, z: e.z, angle: -e.facing, radius: 7.4, arc: TAU, inner: 0.5, dur: 0.48, revealTime: 0.1, color: PAL.red, opacity: 0.75 });
        this.fx.ring({ x: e.x, z: e.z, r0: 1, r1: 9.8, dur: 0.6, color: PAL.ink, thick: 0.36, fill: 0.5 });
        this.fx.ring({ x: e.x, z: e.z, r0: 0.5, r1: 7, dur: 0.48, color: PAL.red, thick: 0.2, fill: 0.45 });
        this.fx.impact({ x: e.x, y: 2.4, z: e.z, size: 4.5, color: PAL.ink, dur: 0.32 });
        this.fx.particles.burst({ x: e.x, y: 2.2, z: e.z, count: 46, speed: [5, 16], size: [0.5, 1.7], life: [0.5, 1.0], color: [PAL.ink, PAL.red, PAL.redBright, PAL.paperLight], up: 4, radius: 2.2, gravity: 6 });
        this.audio.slashBig(); this.audio.slam(0.9); this.shake = Math.max(this.shake, 1.0);
        if (Math.hypot(p.x - e.x, p.z - e.z) < 9.6) this.damagePlayer(e.dmg * 1.25, p.x - e.x, p.z - e.z);
      });
      this.after(1.5, () => { if (!e.dead) this.bossRing(e, 16, 8.8, 0.6, 0); });
      this.after(1.9, () => { if (e.dead) return; this.bossRing(e, 16, 8.8, 0.6, Math.PI / 16); this.bossSummon(e, ['crow', 'crow', 'archer']); });
    },
    bossUltWuxiang(e) {
      e.cast = e.castMax = 2.55; e.cd = 2.55 + 2.1;
      this.fx.smoke(e.x, 1.6, e.z, 10, 2.2, PAL.inkMid, 0.45); this.fx.splat(e.x, e.z, 3.0, PAL.ink, 20);
      e.x = 0; e.z = 0; e.kx = e.kz = 0; e.baseY = (e.hoverBase || 0) + 0.8;
      this.fx.smoke(0, 1.8, 0, 12, 2.6, PAL.inkMid, 0.5); this.fx.ring({ x: 0, z: 0, r0: 0.5, r1: 8.5, dur: 0.7, color: PAL.ink, thick: 0.32, fill: 0.45 });
      this.fx.glyph({ char: '轮', x: 0, z: 0, size: 14, style: 'sealChar', dur: 4.6, alpha: 0.82 });
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; this.fx.pillar({ x: Math.cos(a) * 5.2, z: Math.sin(a) * 5.2, h: rand(4, 8), w: rand(0.55, 0.95), dur: 1.4, delay: 0.3 + i * 0.03, color: i % 3 === 0 ? PAL.redDeep : PAL.ink, lean: 0.7 }); }
      this.after(0.3, () => { if (!e.dead) this.bossSummon(e, ['assassin', 'assassin']); });
      [[1.05, 7.2, 0.95], [1.55, 10.2, 1.05], [2.05, 13.2, 1.2]].forEach(([d, R, m], i, arr) => {
        this.after(d, () => { if (e.dead) return; this.bossGroundWave(e, R, e.dmg * m, i === 1 ? PAL.redDeep : PAL.ink, { thick: 0.5 }); });
      });
      for (let k = 0; k < 10; k++) {
        this.after(1.0 + k * 0.125, () => {
          if (e.dead) return; const off = k * 0.42, y = (e.baseY || 0) + 2.0;
          for (let j = 0; j < 4; j++) { const a = off + j * Math.PI / 2; this.fireProjectile(e.x + Math.cos(a) * 1.4, y, e.z + Math.sin(a) * 1.4, Math.cos(a), Math.sin(a), 8.2, e.dmg * 0.6, { r: 0.42, life: 4.5 }); }
          if (k % 2 === 0) this.audio.shoot();
        });
      }
      this.after(2.1, () => { if (e.dead) return; this.fx.slash({ x: 0, y: 2.8, z: 0, angle: 0, radius: 11, arc: TAU, inner: 0.55, dur: 0.6, revealTime: 0.14, color: PAL.ink, opacity: 0.92 }); this.fx.impact({ x: 0, y: 2.2, z: 0, size: 5.2, color: PAL.redDeep, dur: 0.36 }); this.audio.dragonRoar(); this.shake = Math.max(this.shake, 1.1); });
    },

    // ================= 魁首动画 =================
    animateBoss(e, dt) {
      const v = e.visual, P = e.parts, t = e.t, fh = e.hitFlash;
      const raise = e.cast > 0 ? smooth(clamp(1 - e.cast / Math.max(0.01, e.castMax), 0, 1)) : 0;
      v.position.y = Math.sin(t * 2.1) * 0.04 + (e.charge ? 0.05 : 0);
      v.rotation.x = e.charge ? 0.42 : -0.07 * raise;
      v.rotation.z = e.charge ? Math.sin(t * 30) * 0.03 : Math.sin(t * 1.7) * 0.015;
      v.scale.set(e.visualBase * (1 + fh * 0.045), e.visualBase * (1 - fh * 0.045), e.visualBase * (1 + fh * 0.045));
      if (e.bossType === 'tiger') {
        P.legs.forEach((L, i) => { L.rotation.x = Math.sin(t * (e.charge ? 19 : 4.6) + i * 1.7) * (e.charge ? 0.95 : 0.28) + (e.cast > 0 && i >= 2 ? -0.25 * raise : 0); });
        P.tail.rotation.y = Math.sin(t * 3.2) * 0.5; P.tail.rotation.x = -0.2 + Math.sin(t * 2.1) * 0.15;
        P.head.rotation.x = (e.cast > 0 ? -0.25 * raise : 0) + Math.sin(t * 2.4) * 0.05; P.head.rotation.z = Math.sin(t * 1.9) * 0.06;
        P.jaw.rotation.x = e.cast > 0 ? raise * 0.55 : 0.12 + 0.08 * Math.sin(t * 3);
        if (e.charge) v.position.y += Math.abs(Math.sin(t * 19)) * 0.2;
      } else if (e.bossType === 'bride') {
        P.umbrella.rotation.y += dt * (e.phase2 ? 7.5 : 4.5) * (e.cast > 0 ? 2.2 : 1);
        P.orbit.rotation.y += dt * (e.phase2 ? 2.2 : 1.3);
        P.armR.rotation.x = -0.5 + Math.sin(t * 1.8) * 0.08 - raise * 0.5; P.armL.rotation.x = 0.1 - raise * 0.6; P.armL.rotation.z = -0.4 - raise * 0.5;
        P.head.rotation.z = Math.sin(t * 1.5) * 0.08; P.head.rotation.x = raise * 0.12; v.position.y += Math.sin(t * 2.2) * 0.10;
      } else if (e.bossType === 'judge') {
        P.orbit.rotation.y += dt * (e.phase2 ? 1.7 : 1.0);
        P.armR.rotation.x = 0.15 - raise * 2.4 + Math.sin(t * 1.4) * 0.05; P.armR.rotation.z = 0.3;
        P.armL.rotation.x = -0.3 - raise * 0.8; P.armL.rotation.z = -0.3;
        P.head.rotation.x = -0.08 * raise + Math.sin(t * 1.1) * 0.03; P.head.rotation.y = Math.sin(t * 0.8) * 0.07; v.position.y += Math.sin(t * 1.9) * 0.04;
      } else if (e.bossType === 'general') {
        P.armR.rotation.x = e.charge ? -0.5 : lerp(-0.2, -2.8, raise); P.armR.rotation.z = 0.24;
        P.armL.rotation.x = lerp(-0.1, -0.7, raise);
        P.head.rotation.x = -0.12 * raise; P.head.rotation.y = Math.sin(t * 0.9) * 0.08;
      } else if (e.bossType === 'painter') {
        P.armR.rotation.x = lerp(-0.25, -2.3, raise) + Math.sin(t * 1.9) * 0.06; P.armR.rotation.z = 0.3;
        P.armL.rotation.x = lerp(-0.2, -1.1, raise); P.armL.rotation.z = -0.34 - 0.3 * raise;
        P.head.rotation.x = 0.08 * raise; P.head.rotation.z = Math.sin(t * 1.4) * 0.05;
        P.orbit.rotation.y += dt * (e.phase2 ? 2.6 : 1.4);
      } else {
        P.armR.rotation.x = lerp(-0.35, -2.0, raise); P.armR.rotation.z = 0.5 + 0.35 * raise;
        P.armL.rotation.x = lerp(-0.35, -2.0, raise); P.armL.rotation.z = -0.5 - 0.35 * raise;
        P.head.rotation.z = Math.sin(t * 1.2) * 0.06; P.head.rotation.x = Math.sin(t * 0.8) * 0.04;
        P.orbit.rotation.y += dt * (e.phase2 ? 2.6 : 1.5);
      }
      this.applyFlinch(e, v);
    },

    // ================= 无尽模式 =================
    startEndlessWave() {
      this.endlessWave++; const n = this.endlessWave;
      if (n >= 10) this.unlockAchievement('endless10');
      if (n >= 20) this.unlockAchievement('endless20');
      this.save.bestEndless = Math.max(this.save.bestEndless || 0, n);
      if (n % 5 === 0) this.writeSave();
      this.updateLayerLabel();
      const hpS = 1 + 0.17 * (n - 1), dmgS = 1 + 0.075 * (n - 1);
      this.waveState = 'fighting';
      if (n % 5 === 0) {
        const types = ['general', 'tiger', 'painter', 'bride', 'wuxiang', 'judge']; const type = types[(((n / 5) - 1) % 6 + 6) % 6];
        const base = type === 'general' ? { hp: 620, dmg: 16 } : type === 'tiger' ? { hp: 470, dmg: 14 } : type === 'painter' ? { hp: 1000, dmg: 18 } : type === 'bride' ? { hp: 620, dmg: 16 } : type === 'wuxiang' ? { hp: 1650, dmg: 20 } : { hp: 780, dmg: 18 };
        this.waveIdx++;
        this.startBossWave({ type, hp: base.hp * 1.15, dmg: base.dmg, name: D.enemyNames[type], epithet: '无尽第 ' + cn(n) + ' 阵 · 魁首', sub: '墨渊回响 · 再战不休', lines: D.bossLines.endless, deathLine: '……墨痕……不灭……' }, hpS, dmgS, false);
        this.ui['wave-label'].textContent = '无尽 · 第 ' + cn(n) + ' 阵 / 魁首';
      } else {
        const comp = { wolf: Math.min(7, 3 + Math.floor(n * 0.35)), puppet: Math.min(4, 1 + Math.floor(n * 0.25)), crow: Math.min(4, Math.floor(n * 0.22)), brute: Math.min(3, Math.floor(n / 3.2)), spider: Math.min(4, Math.floor(n / 2.4)), archer: Math.min(4, 1 + Math.floor(n * 0.2)), guard: Math.min(3, Math.floor(n / 3.4)), assassin: Math.min(4, Math.floor(n / 2.8)) };
        let total = Object.values(comp).reduce((a, b) => a + b, 0);
        while (total > 28) { for (const k of ['crow', 'puppet', 'brute', 'spider', 'archer', 'guard', 'assassin', 'wolf']) { if (total > 28 && comp[k] > 1) { comp[k]--; total--; } if (total <= 28) break; } }
        this.waveIdx = n; this.bossWave = false;
        this.ui['wave-label'].textContent = `无尽 · 第 ${cn(n)} 阵`;
        this.showBanner('无 尽 墨 渊', `第 ${cn(n)} 阵`, (n % 5 === 4) ? '下一阵 · 魁首将至' : '', false, 'wave');
        this.audio.banner();
        this.scheduleComp(comp, 2.3 * hpS, 1.5 * dmgS);
      }
    },
  });
})();