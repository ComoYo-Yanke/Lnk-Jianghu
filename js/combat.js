/* 墨江湖 · 战斗（上）：四段连斩（可取消接招） / 闪避变招（墨影·见切反击） / 侠客墨技 / 三侠客专属大招 + 水墨神兽 */
(function () {
  const PAL = InkFX.PAL, D = GameData;
  const { TAU, clamp, lerp, smooth, easeOut, rand, lerpAngle } = GameUtils;
  const $ = (id) => document.getElementById(id);

  // 四段普攻：横云 / 回锋 / 挑月(上挑浮空) / 墨旋(回旋终结)
  const ATK_STEPS = [
    { name: '横云', dmg: 9, range: 3.6, arc: 2.55, hitTime: 0.07, dur: 0.25, knock: 5.2, inner: 0.34, lunge: 0.95, launch: 0 },
    { name: '回锋', dmg: 10, range: 3.8, arc: 2.55, hitTime: 0.07, dur: 0.25, knock: 5.8, inner: 0.34, lunge: 0.85, launch: 0 },
    { name: '挑月', dmg: 14, range: 4.0, arc: 2.1, hitTime: 0.09, dur: 0.33, knock: 4.2, inner: 0.38, lunge: 0.6, launch: 8.2 },
    { name: '墨旋', dmg: 20, range: 4.6, arc: TAU, hitTime: 0.11, dur: 0.44, knock: 12.5, inner: 0.28, lunge: 0.25, launch: 3.8 },
  ];
  // 闪避后普攻变招：闪·反击（见切后强化）
  const COUNTER_DEF = { name: '反击', dmg: 20, range: 4.6, arc: 2.95, hitTime: 0.11, dur: 0.36, knock: 11.5, inner: 0.28, launch: 3.6 };

  Object.assign(Game.prototype, {

    // ================= 初始角色（按所选侠客套用属性） =================
    resetRun(countRun) {
      const h = this.hero;
      this.run = { layersCleared: 0, actsCleared: 0, boonStacks: 0, noHit: true };
      if (countRun) {
        this.save.runs = (this.save.runs || 0) + 1;
        this.save.heroesUsed = this.save.heroesUsed || {}; this.save.heroesUsed[this.heroId] = true;
        this.writeSave();
        if (Object.keys(this.save.heroesUsed).length >= 3) this.unlockAchievement('heroes');
        this.unlockAchievement('first_step');
      }
      this.p = {
        x: 0, z: 8.5, kx: 0, kz: 0, facing: Math.PI, targetFacing: Math.PI, radius: 0.58, speed: h.speed,
        hp: h.hp, maxHp: h.hp, attack: null, queued: false, chainStep: 0, chainT: 0, waveCast: 0, skillCast: null,
        dashT: 0, dashCd: 0, dashCdMax: h.dashCd, dashDist: h.dashDist, dashSpeed: 34, dashDirX: 0, dashDirZ: -1, dashAfterT: 0, dashHitSet: null, dashLineT: 0,
        dodgeBuff: 0, dodgeT: 0, counterFrom: null, counterTarget: null, perfectT: 0, perfectDone: true, comboMileT: 0,
        heavy: null, skillCd: 0, skillCdMax: h.skillCd, skillMul: 1, skillRangeMul: 1, rangeMul: h.id === 'tiebi' ? 1.12 : (h.id === 'qingfeng' ? 0.96 : 1.0),
        ult: 0, ultT: 0, ultHero: '', ultFlags: null, ultLeap: null, ultAnim: null, ultOrigin: { x: 0, z: 0 }, ultStrikeT: 0, ultStrikes: 0, ultFinal: false, ultDmgMul: 1, dragonMul: 1, ultChars: null, ultTitle: '', ultFinalChar: '破',
        energy: 0, energyMul: 1, invuln: 0, hurtT: 0, slowT: 0, runPhase: 0, moveX: 0, moveZ: 0, movX: 0, movZ: 0, moving: false, dead: false, deadT: 0,
        combo: 0, comboT: 0, comboBump: 0, comboMul: 0.003, comboTime: 3.0,
        level: 1, xp: 0, xpNeed: 42,
        dmgMul: h.dmg, atkSpd: h.atkSpd, moveMul: 1, crit: h.crit, critMul: h.critMul, lifeSteal: 0, killBoom: 0, boons: {},
      };
      this.mouse.leftDown = false; this.mouse.rightDown = false; this._seenTypes = {}; this.boonGuard = 0;
      this.score = 0; this.kills = 0; this.maxCombo = 0; this.pendingBoons = 0;
      this.ultFx = 0; this.hurtFlash = 0; this.shake = 0; this.flash = 0; this.warmFx = 0; this.camZoom = 0;
      this.ultCam = null; this.ultDur = 1.95; this._ultHorses = null;
      if (this.hideUltCine) this.hideUltCine();
      if (this.resetFeel) this.resetFeel();
      this.clearBattlefield();
      if (this.ui) {
        this.ui['boss-bar'].classList.add('hidden'); this.ui['subtitle'].classList.remove('on'); this.ui['stamp'].classList.remove('show');
        this.ui['combo'].classList.remove('on', 'hot', 'blaze', 'bump', 'mile');
      }
      document.querySelectorAll('#float-layer > *').forEach(el => el.remove());
      const enso = $('ult-enso'); if (enso) enso.classList.remove('show');
      this.aimRing.visible = false; this.aimDot.visible = false;
      if (this.pm) { this.pm.visual.position.set(0, 0, 0); this.pm.visual.rotation.set(0, 0, 0); this.pm.visual.scale.set(1, 1, 1); }
    },

    norm(x, z) { const l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; },

    // 第三人称：以镜头朝向为准，并在前方锥形内吸附最近之敌
    getAim(source, maxDist) {
      const p = this.p, yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), md = maxDist || 14;
      let best = null, bscore = 1e9;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
        if (d > md + e.radius) continue;
        const dot = (dx * fx + dz * fz) / (d || 1), ang = Math.acos(clamp(dot, -1, 1));
        if (ang > 0.9 && d > 3.4) continue;
        const sc = ang * 5.2 + d * 0.22 - (d < 3.4 ? 1.6 : 0) - (e.isBoss ? 0.4 : 0);
        if (sc < bscore) { bscore = sc; best = e; }
      }
      if (best) return this.norm(best.x - p.x, best.z - p.z);
      return { x: fx, z: fz };
    },

    // ================= 挥墨 · 四段连击（输入缓冲 + 命中取消后摇） =================
    tryAttack(source) {
      const p = this.p;
      if (this.state !== 'playing' || p.dead || p.ult > 0 || p.heavy || p.skillCast) return;
      if (p.attack) { if (!p.attack.counter) p.queued = true; return; }   // 任何时候按键都会被缓存到下一段
      // 闪避变招：闪避后立刻普攻 → 闪·反击（见切后为见切·反击）
      if (p.dodgeBuff > 0) { this.startCounterAttack(source); return; }
      const step = p.chainT > 0 ? p.chainStep : 0;
      this.startAttack(source, step);
    },
    startAttack(source, step) {
      const p = this.p, def = ATK_STEPS[step], h = this.hero, spd = p.atkSpd;
      const aim = this.getAim(source, 10);
      p.facing = Math.atan2(aim.x, aim.z); p.targetFacing = p.facing;
      p.chainT = 0; p.waveCast = 0;
      p.attack = { step, t: 0, dur: def.dur / spd, hitTime: def.hitTime / spd, hitDone: false, dir: aim, def, source, lungeLeft: def.lunge * (0.85 + 0.3 * (p.rangeMul - 0.8)), counter: false };
      p.queued = false;
      this.audio.slash(step, h.id);
      this.pulseSkill('skill-attack');
      const range = def.range * p.rangeMul * 1.05, bx = p.x + aim.x * 0.4, bz = p.z + aim.z * 0.4;
      const big = h.id === 'tiebi' ? 1.14 : 1, rv = (v) => v / spd;
      if (step === 0) {
        this.fx.slash({ x: bx, y: 1.15, z: bz, angle: p.facing, radius: range * big, arc: def.arc, inner: def.inner, dur: 0.3, revealTime: rv(0.065), color: PAL.ink, tiltX: -0.05, opacity: 0.95 });
        this.fx.slash({ x: bx + aim.x * 0.35, y: 1.0, z: bz + aim.z * 0.35, angle: p.facing, radius: range * 0.82, arc: 1.9, inner: 0.5, dur: 0.24, revealTime: rv(0.05), color: h.id === 'qingfeng' ? PAL.red : PAL.paperLight, flip: true, opacity: 0.58 });
        this.fx.particles.burst({ x: bx + aim.x * 1.2, y: 1.1, z: bz + aim.z * 1.2, count: 4, speed: [2, 5], size: [0.25, 0.6], life: [0.2, 0.4], color: [PAL.ink, PAL.paperLight], up: 1.5, radius: 0.6, gravity: 5, angle: Math.atan2(aim.z, aim.x), cone: 2.0 });
      } else if (step === 1) {
        this.fx.slash({ x: bx, y: 1.1, z: bz, angle: p.facing, radius: range * big, arc: def.arc, inner: def.inner, dur: 0.3, revealTime: rv(0.065), color: PAL.ink, flip: true, tiltX: 0.08, opacity: 0.95 });
        this.fx.slash({ x: bx + aim.x * 0.3, y: 0.95, z: bz + aim.z * 0.3, angle: p.facing, radius: range * 0.8, arc: 1.8, inner: 0.5, dur: 0.24, revealTime: rv(0.05), color: PAL.red, opacity: 0.5 });
        this.fx.particles.burst({ x: bx + aim.x * 1.2, y: 0.95, z: bz + aim.z * 1.2, count: 4, speed: [2, 5], size: [0.25, 0.6], life: [0.2, 0.4], color: [PAL.ink, PAL.red], up: 1.8, radius: 0.6, gravity: 5, angle: Math.atan2(aim.z, aim.x), cone: 2.0 });
      } else if (step === 2) {
        this.fx.slash({ x: bx, y: 1.25, z: bz, angle: p.facing, radius: range * big, arc: 2.35, inner: 0.3, dur: 0.36, revealTime: rv(0.075), color: PAL.ink, tiltX: -0.66, tiltZ: 0.42, opacity: 0.96 });
        this.fx.slash({ x: bx, y: 1.05, z: bz, angle: p.facing, radius: range * 0.86, arc: 2.0, inner: 0.48, dur: 0.3, revealTime: rv(0.06), color: h.id === 'qingfeng' ? PAL.redBright : PAL.red, flip: true, tiltX: -0.66, opacity: 0.6 });
        const px = p.x + aim.x * 2.1, pz = p.z + aim.z * 2.1;
        this.fx.pillar({ x: px, z: pz, h: 5.4, w: 0.95, dur: 0.5, delay: 0.02, color: PAL.ink, lean: 0.9 });
        this.fx.pillar({ x: px - aim.z * 0.8, z: pz + aim.x * 0.8, h: 3.5, w: 0.55, dur: 0.42, delay: 0.05, color: PAL.inkMid, lean: 0.7 });
        this.fx.ring({ x: px, z: pz, r0: 0.2, r1: 2.1, dur: 0.26, color: PAL.paperLight, thick: 0.07, fill: 0.1, alpha: 0.5 });
        this.fx.particles.burst({ x: px, y: 0.4, z: pz, count: 14, speed: [1.5, 5], size: [0.4, 1.1], life: [0.35, 0.7], color: [PAL.ink, PAL.paper, PAL.red], up: 9, radius: 0.6, gravity: 13, drag: 1.2 });
      } else {
        this.fx.slash({ x: p.x, y: 1.12, z: p.z, angle: 0, radius: range * 1.02 * big, arc: TAU, inner: 0.3, dur: 0.42, revealTime: rv(0.1), color: PAL.ink, opacity: 0.96 });
        this.fx.slash({ x: p.x, y: 0.95, z: p.z, angle: 0.6, radius: range * 0.76, arc: TAU, inner: 0.5, dur: 0.38, revealTime: rv(0.11), color: h.id === 'qingfeng' ? PAL.redBright : PAL.red, opacity: 0.68 });
        this.fx.ring({ x: p.x, z: p.z, r0: 1.0, r1: range * 1.12, dur: 0.42, color: PAL.ink, thick: 0.18, fill: 0.3 });
        for (let i = 0; i < 4; i++) { const a = p.facing + i * Math.PI / 2 + 0.4; this.fx.pillar({ x: p.x + Math.sin(a) * 2.2, z: p.z + Math.cos(a) * 2.2, h: rand(2.8, 4.6), w: 0.62, dur: 0.46, delay: 0.03 + i * 0.025, color: i === 0 ? PAL.redDeep : PAL.ink, lean: 1.0 }); }
        this.fx.impact({ x: p.x, y: 1.2, z: p.z, size: 2.6, color: PAL.ink, alpha: 0.5, dur: 0.3 });
      }
    },
    // 闪避后普攻变招：闪·反击（突进 + 会心一击；见切后 ×1.45 并带专属演出）
    startCounterAttack(source) {
      const p = this.p; const yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
      const perfect = p.perfectT > 0; p.perfectT = 0; p.perfectDone = true;
      let target = null, bd = 12;
      for (const e of this.enemies) {
        if (e.dead) continue; const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
        if (d > bd + e.radius) continue;
        const dot = (dx * fx + dz * fz) / (d || 1); if (dot < 0.15 && d > 3.5) continue;
        const sc = d - dot * 4.0; if (sc < bd) { bd = sc; target = e; }
      }
      let dirX = fx, dirZ = fz;
      if (target) {
        const dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz) || 1, stop = Math.max(1.4, d - 2.4);
        p.counterTarget = { x: p.x + dx / d * stop, z: p.z + dz / d * stop }; dirX = dx / d; dirZ = dz / d;
      } else {
        const cr = Math.hypot(p.x + fx * 3.6, p.z + fz * 3.6), mr = ARENA_R - 1.6, k = cr > mr ? mr / cr : 1;
        p.counterTarget = { x: (p.x + fx * 3.6) * k, z: (p.z + fz * 3.6) * k };
      }
      p.counterFrom = { x: p.x, z: p.z };
      p.facing = Math.atan2(dirX, dirZ); p.targetFacing = p.facing;
      p.attack = { step: 'counter', t: 0, dur: 0.36, hitTime: 0.11, hitDone: false, dir: { x: dirX, z: dirZ }, def: COUNTER_DEF, source, counter: true, perfect, lungeLeft: 0, afterT: 0 };
      p.queued = false; p.chainT = 0; p.chainStep = 0; p.dodgeBuff = 0; p.invuln = Math.max(p.invuln, 0.34);
      this.audio.counter(); this.pulseSkill('skill-attack');
      this.camKick(perfect ? 0.06 : 0.03, 0, 0, 2.8, 0, 0.12);
      const R = (perfect ? 4.9 : 4.4) * p.rangeMul;
      this.fx.ring({ x: p.x, z: p.z, r0: 0.4, r1: 2.2, dur: 0.28, color: PAL.ink, thick: 0.1, fill: 0.2 });
      this.fx.smoke(p.x, 0.8, p.z, 5, 1.0, PAL.inkMid, 0.3);
      this.fx.slash({ x: p.x + dirX * 0.5, y: 1.2, z: p.z + dirZ * 0.5, angle: p.facing, radius: R, arc: 3.0, inner: 0.3, dur: 0.4, revealTime: 0.07, color: perfect ? PAL.red : PAL.ink, opacity: 0.96 });
      this.fx.slash({ x: p.x + dirX * 0.6, y: 1.05, z: p.z + dirZ * 0.6, angle: p.facing + 0.35, radius: R * 0.82, arc: 2.5, inner: 0.45, dur: 0.34, revealTime: 0.06, color: perfect ? PAL.paperLight : PAL.red, flip: true, opacity: 0.8 });
      if (perfect) { this.fx.shock({ x: p.x + dirX * 1.5, y: 1.25, z: p.z + dirZ * 1.5, size: 1.2, grow: 2.2, dur: 0.24, color: PAL.paperLight, alpha: 0.8 }); this.floatChar('见切·反击', 'red', window.innerWidth * 0.5, window.innerHeight * 0.22, 60); }
    },
    doMeleeHit(a) {
      const p = this.p, def = a.def, dir = a.dir, range = def.range * p.rangeMul, halfArc = def.arc * 0.5;
      let hitAny = false, critAny = false, impactN = 0, fx0 = 0, fz0 = 0;
      for (const e of this.enemies.slice()) {
        if (e.dead) continue;
        const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
        if (d > range + e.radius) continue;
        if (def.arc < 6) {
          const ang = Math.acos(clamp((dx * dir.x + dz * dir.z) / (d || 1), -1, 1));
          if (ang > halfArc + Math.atan2(e.radius * 0.95, Math.max(d, 0.4))) continue;
        }
        const crit = a.counter ? true : (Math.random() < p.crit);
        const stepBonus = a.counter ? (a.perfect ? 1.45 : 1.25) : 1;
        const dmg = def.dmg * stepBonus * p.dmgMul * (1 + p.combo * p.comboMul) * (crit ? p.critMul : 1);
        const nx = dx / (d || 1), nz = dz / (d || 1);
        this.damageEnemy(e, dmg, { dirX: nx, dirZ: nz, knock: def.knock * (a.step === 3 || a.counter ? 1 : 0.8) * (a.perfect ? 1.25 : a.counter ? 1.12 : 1), crit, source: a.counter ? 'counter' : 'melee', step: a.step, launch: def.launch, perfect: !!a.perfect });
        if (impactN < 3) {
          impactN++;
          const hy = (e.fly ? e.y : 1.2) + (e.ey || 0) + (e.baseY || 0);
          const sz = (a.counter ? (a.perfect ? 3.6 : 3.2) : a.step >= 2 ? 2.3 : (crit ? 1.9 : 1.35)) * (this.hero.id === 'tiebi' ? 1.12 : 1);
          if (a.counter || a.step === 3 || crit) this.fx.impact({ x: e.x - nx * e.radius * 0.2, y: hy, z: e.z - nz * e.radius * 0.2, size: sz, color: crit ? PAL.red : PAL.ink, dur: 0.22 });
          if (crit) this.fx.impact({ x: e.x, y: hy, z: e.z, size: a.counter ? 2.2 : 1.2, color: PAL.paperLight, dur: 0.16, alpha: 0.85 });
          if (fx0 === 0) { fx0 = e.x; fz0 = e.z; }
        }
        hitAny = true; if (crit) critAny = true;
      }
      this.clearProjectilesInArc(p.x, p.z, dir, range + 0.5, halfArc + 0.35, def.arc >= 6);
      if (hitAny) this.shake = Math.max(this.shake, a.counter ? 0.45 : a.step === 3 ? 0.38 : a.step === 2 ? 0.26 : critAny ? 0.18 : 0.10);
      if (a.counter) {
        const cx = p.x + dir.x * 1.8, cz = p.z + dir.z * 1.8;
        this.fx.ring({ x: cx, z: cz, r0: 0.8, r1: a.perfect ? 5.4 : 4.6, dur: 0.42, color: PAL.ink, thick: 0.18, fill: 0.35 });
        this.fx.ring({ x: cx, z: cz, r0: 0.4, r1: a.perfect ? 3.6 : 3.0, dur: 0.34, color: PAL.red, thick: 0.12, fill: 0.35 });
        if (hitAny) {
          this.fx.pillar({ x: fx0, z: fz0, h: 6.0, w: 1.05, dur: 0.55, color: PAL.ink, lean: 0.9 });
          this.fx.pillar({ x: fx0 + rand(-1, 1), z: fz0 + rand(-1, 1), h: 4.2, w: 0.65, dur: 0.46, color: PAL.redDeep, lean: 1.0 });
          this.fx.glyph({ char: a.perfect ? '切' : '破', x: fx0, z: fz0, size: 5.6, style: Math.random() < 0.5 ? 'sealChar' : 'red', dur: 2.2, alpha: 0.82, rot: rand(-0.4, 0.4) });
          this.fx.splat(p.x + dir.x * 2.6, p.z + dir.z * 2.6, 2.2, PAL.ink, 20);
          this.fx.crack({ x: fx0, z: fz0, r: a.perfect ? 2.6 : 2.0, dur: 1.2, arms: 8 });
          if (a.perfect) { this.fx.cut({ x: fx0, y: 1.35, z: fz0, size: 3.0, dur: 0.24, color: PAL.red, color2: PAL.paperLight, angle: rand(0, TAU) }); this.floatChar('见切', 'red', window.innerWidth * 0.5, window.innerHeight * 0.2, 52); }
          else this.floatChar('反击', 'red', window.innerWidth * 0.5, window.innerHeight * 0.24, 56);
          this.unlockAchievement('counter');
        }
      }
      if (a.step === 3) {
        const cx = p.x + dir.x * range * 0.55, cz = p.z + dir.z * range * 0.55;
        this.fx.splat(cx, cz, 2.4, PAL.ink, 22);
        this.fx.splat(p.x + dir.x * range * 0.45 + rand(-1, 1), p.z + dir.z * range * 0.45 + rand(-1, 1), 1.2, PAL.red, 16);
        this.fx.crack({ x: cx, z: cz, r: 2.0, dur: 1.1, arms: 8 });
        this.fx.shock({ x: p.x + dir.x * 1.4, y: 0.8, z: p.z + dir.z * 1.4, size: 1.5, dur: 0.22, color: PAL.paperLight, alpha: 0.75, roll: 0, squash: 0.55 });
        this.fx.ring({ x: p.x, z: p.z, r0: 0.6, r1: range * 1.15, dur: 0.36, color: PAL.ink, thick: 0.14, fill: 0.18 });
        this.audio.slam(0.45);
      }
      if (a.step === 2 && hitAny) this.audio.heavySwing();
    },// ================= 核心墨技（E）：随侠客而变 =================
    trySkill(source) {
      const p = this.p;
      if (this.state !== 'playing' || p.dead || p.ult > 0 || p.heavy || p.skillCast) return;
      if (p.skillCd > 0) { this.audio.click(); return; }
      const type = this.hero.skillType;
      if (type === 'wave') this.castWave(source);
      else if (type === 'lotus') this.castLotus(source);
      else this.castSlam(source);
    },
    // —— 无名：墨浪千重
    castWave(source) {
      const p = this.p; const aim = this.getAim(source || 'key', 16);
      p.facing = Math.atan2(aim.x, aim.z); p.targetFacing = p.facing;
      p.attack = null; p.queued = false; p.waveCast = 0.27; p.chainT = 0;
      p.skillCd = p.skillCdMax;
      this.audio.slashBig(); this.pulseSkill('skill-skill');
      this.camKick(0.04, 0, 0, 2.4, 0, 0.12);
      const bx = p.x + aim.x * 1.0, bz = p.z + aim.z * 1.0;
      this.fx.slash({ x: p.x + aim.x * 0.4, y: 1.15, z: p.z + aim.z * 0.4, angle: p.facing, radius: 4.3 * p.skillRangeMul, arc: 3.5, inner: 0.28, dur: 0.36, revealTime: 0.09, color: PAL.ink, opacity: 0.95 });
      this.fx.slash({ x: p.x + aim.x * 0.5, y: 1.0, z: p.z + aim.z * 0.5, angle: p.facing, radius: 3.5 * p.skillRangeMul, arc: 3.0, inner: 0.46, dur: 0.3, revealTime: 0.08, color: PAL.red, opacity: 0.6, flip: true });
      this.fx.ring({ x: p.x, z: p.z, r0: 0.5, r1: 3.2, dur: 0.32, color: PAL.ink, thick: 0.12, fill: 0.25 });
      this.fx.glyph({ char: '浪', x: bx + aim.x * 1.6, z: bz + aim.z * 1.6, size: 4.8, style: 'sealChar', dur: 1.8, alpha: 0.75, rot: -p.facing + Math.PI });
      this.fx.particles.burst({ x: bx, y: 1.1, z: bz, count: 18, angle: Math.atan2(aim.z, aim.x), cone: 1.3, speed: [4, 11], size: [0.4, 1.2], life: [0.3, 0.65], color: [PAL.ink, PAL.ink, PAL.red], up: 2, radius: 0.4, gravity: 6 });
      const dmg = 26 * p.skillMul * p.dmgMul * (1 + p.combo * p.comboMul);
      const count = (p.boons.surge || 0) >= 2 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const off = count === 1 ? 0 : (i - 0.5) * 0.24, ang = p.facing + off;
        this.fx.wave({ x: p.x + Math.sin(ang) * 1.0, z: p.z + Math.cos(ang) * 1.0, y: 1.12, angle: ang, radius: 2.5 * (0.9 + 0.1 * p.skillRangeMul), arc: 2.3, inner: 0.34, speed: 24, dur: 0.7, dmg: dmg * (count > 1 ? 0.82 : 1), knock: 6.5, color: PAL.ink, color2: PAL.redDeep });
      }
      this.shake = Math.max(this.shake, 0.22);
    },
    updateWaves(dt) {
      if (dt <= 0) return; const p = this.p; const W = this.fx.waves.slots;
      for (const s of W) {
        if (!s.active || !s.live) continue;
        const dx = Math.sin(s.angle), dz = Math.cos(s.angle), step = s.speed * dt;
        s.x += dx * step; s.z += dz * step; s.mesh.position.set(s.x, 1.12, s.z);
        if (Math.random() < 0.85) {
          const side = rand(-1.5, 1.5);
          this.fx.particles.spawn({ x: s.x - dx * 0.9 - dz * side, y: rand(0.3, 1.9), z: s.z - dz * 0.9 + dx * side, vx: dx * rand(1, 4) + rand(-1.2, 1.2), vy: rand(0, 1.6), vz: dz * rand(1, 4) + rand(-1.2, 1.2), life: rand(0.3, 0.62), size: rand(0.45, 1.2), color: Math.random() < 0.18 ? PAL.red : PAL.ink, alpha: 0.62, gravity: 2.2, drag: 1.8 });
        }
        if (Math.random() < 0.1) this.fx.splat(s.x - dx * 0.6, s.z - dz * 0.6, rand(0.7, 1.3), Math.random() < 0.2 ? PAL.red : PAL.ink, 13);
        if (Math.random() < 0.14) this.fx.pillar({ x: s.x - dx * 0.4 + rand(-0.6, 0.6), z: s.z - dz * 0.4 + rand(-0.6, 0.6), h: rand(1.8, 3.4), w: rand(0.35, 0.58), dur: 0.38, color: PAL.ink, alpha: 0.75, lean: 1.2 });
        for (const e of this.enemies.slice()) {
          if (e.dead || s.hitSet.has(e)) continue;
          const ex = e.x - s.x, ez = e.z - s.z, d = Math.hypot(ex, ez);
          if (d < s.radius * 0.82 + e.radius) {
            s.hitSet.add(e);
            const crit = Math.random() < p.crit;
            this.damageEnemy(e, s.dmg * (crit ? p.critMul : 1), { dirX: dx, dirZ: dz, knock: s.knock, crit, source: 'wave', launch: 2.5 });
            const hy = (e.fly ? e.y : 1.2) + (e.ey || 0);
            this.fx.impact({ x: e.x, y: hy, z: e.z, size: crit ? 2.4 : 1.7, color: crit ? PAL.red : PAL.ink, dur: 0.24 });
            if (crit) this.fx.paperSplash(e.x, hy, e.z, 8);
            this.shake = Math.max(this.shake, crit ? 0.3 : 0.18);
          }
        }
        this.clearProjectilesAround(s.x, s.z, s.radius * 0.9);
        if (Math.hypot(s.x, s.z) > ARENA_R + 2.5) { s.live = false; this.fx.particles.burst({ x: s.x, y: 1.2, z: s.z, count: 10, speed: [2, 6], size: [0.4, 1.1], life: [0.3, 0.6], color: [PAL.ink, PAL.red], up: 2, radius: 0.6, gravity: 8 }); }
      }
    },
    // —— 青锋：墨莲绽放（三绽叠「莲印」，终绽引爆：每层 +15% 伤害并回血）
    castLotus(source) {
      const p = this.p;
      p.attack = null; p.queued = false; p.chainT = 0; p.waveCast = 0;
      p.skillCast = { type: 'lotus', t: 0, dur: 0.66, pulses: 0, finalDone: false };
      p.skillCd = p.skillCdMax; p.invuln = Math.max(p.invuln, 0.86);
      this.audio.lotus(); this.pulseSkill('skill-skill');
      this.camKick(0.04, 0, 0, 2.6, 0, 0.12);
      this.fx.ring({ x: p.x, z: p.z, r0: 0.4, r1: 3.4, dur: 0.34, color: PAL.red, thick: 0.13, fill: 0.3 });
      this.fx.glyph({ char: '莲', x: p.x, z: p.z, size: 5.2, style: 'sealChar', dur: 2.4, alpha: 0.78 });
      this.fx.lotus({ x: p.x, z: p.z, size: 3.3, dur: 1.05, openDur: 0.24, glow: 0.35, alpha: 0.86, spin: 0.4 });
      this.fx.particles.burst({ x: p.x, y: 0.4, z: p.z, count: 16, speed: [2, 6], size: [0.35, 0.9], life: [0.5, 0.9], color: [PAL.red, PAL.redBright, PAL.ink, PAL.paperLight], up: 4, radius: 1.6, gravity: 3, drag: 2.2 });
    },
    updateLotus(dt) {
      const p = this.p, s = p.skillCast; s.t += dt;
      const times = [0.07, 0.23, 0.39];
      if (s.pulses < 3 && s.t >= times[s.pulses]) { s.pulses++; this.lotusPulse(false, s.pulses); }
      if (!s.finalDone && s.t >= 0.56) { s.finalDone = true; this.lotusPulse(true, 4); }
      if (s.t >= s.dur) p.skillCast = null;
    },
    lotusPulse(final, k) {
      const p = this.p, R = (final ? 6.8 : 5.3) * p.skillRangeMul;
      const dmg = (final ? 22 : 13) * p.skillMul * p.dmgMul * (1 + p.combo * p.comboMul);
      const ang = k * 1.35, spd = p.atkSpd;
      this.fx.slash({ x: p.x, y: 1.15, z: p.z, angle: ang, radius: R, arc: TAU, inner: final ? 0.34 : 0.42, dur: final ? 0.5 : 0.42, revealTime: (final ? 0.09 : 0.085) / spd, color: k % 2 ? PAL.ink : 0x2a2a31, opacity: 0.94 });
      this.fx.slash({ x: p.x, y: 0.98, z: p.z, angle: -ang - 0.7, radius: R * 0.8, arc: final ? TAU : 2.9, inner: 0.5, dur: 0.4, revealTime: 0.08 / spd, color: k % 2 ? PAL.red : PAL.redDeep, opacity: final ? 0.78 : 0.64, flip: k % 2 === 0 });
      this.fx.ring({ x: p.x, z: p.z, r0: 0.8, r1: R, dur: final ? 0.5 : 0.4, color: final ? PAL.red : PAL.ink, thick: final ? 0.2 : 0.15, fill: 0.32 });
      this.fx.impact({ x: p.x, y: 1.35, z: p.z, size: final ? 3.6 : 2.4, color: final ? PAL.red : PAL.ink, dur: 0.26, alpha: 0.85 });
      if (final) this.fx.lotus({ x: p.x, z: p.z, size: R * 0.62, dur: 1.2, openDur: 0.22, glow: 0.55, spin: 0.35, rot: p.facing });
      // 红瓣墨痕
      for (let i = 0; i < (final ? 8 : 5); i++) {
        const a = k * 1.4 + i / (final ? 8 : 5) * TAU, d = rand(1.8, R * 0.86);
        this.fx.splat(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, rand(0.5, 1.1), i % 3 === 0 ? PAL.ink : PAL.red, 12);
        if (i % 2 === 0) this.fx.pillar({ x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, h: rand(2.6, 4.4), w: rand(0.4, 0.62), dur: 0.44, delay: i * 0.02, color: i % 4 === 0 ? PAL.redDeep : PAL.ink, lean: 1.2 });
      }
      this.fx.particles.burst({ x: p.x, y: 1.0, z: p.z, count: final ? 36 : 18, speed: [4, final ? 13 : 9], size: [0.4, 1.2], life: [0.45, 0.95], color: [PAL.red, PAL.redBright, PAL.redDeep, PAL.paperLight, PAL.ink], up: 3.2, radius: 1.2, gravity: 4, drag: 1.6 });
      if (final) {
        this.fx.slash({ x: p.x, y: 1.5, z: p.z, angle: 0, radius: 3.2, arc: 2.4, inner: 0.4, dur: 0.3, revealTime: 0.06, color: PAL.paperLight, tiltX: -0.9, opacity: 0.72 });
        this.fx.glyph({ char: '莲', x: p.x, z: p.z, size: 7.4, style: 'seal', dur: 2.6, alpha: 0.82, rot: rand(-0.3, 0.3) });
        this.audio.lotusHit(4); this.audio.slam(0.6); this.shake = Math.max(this.shake, 0.5);
      } else { this.audio.lotusHit(k); this.audio.lotusBloom(k); this.shake = Math.max(this.shake, 0.28); }
      let hitAny = false, marksHit = 0, healed = 0;
      for (const e of this.enemies.slice()) {
        if (e.dead) continue; const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz); if (d - e.radius > R) continue;
        const crit = Math.random() < p.crit, marks = e.lotusMark || 0;
        let mult = crit ? p.critMul : 1; if (final) mult *= 1 + 0.15 * marks;
        this.damageEnemy(e, dmg * mult, { dirX: dx / (d || 1), dirZ: dz / (d || 1), knock: final ? 10 : 3.2, crit, source: 'lotus', launch: final ? 4.5 : 1.2, final });
        hitAny = true;
        if (final) { if (marks > 0) { marksHit += marks; healed += marks; } e.lotusMark = 0; e.lotusMarkT = 0; }
        else { e.lotusMark = Math.min(2, marks + 1); e.lotusMarkT = 4.5; }
      }
      if (final && healed > 0 && p.hp > 0) { const hv = Math.min(6, healed); p.hp = Math.min(p.maxHp, p.hp + hv); this.floatText(p.x, 2.4, p.z, '+' + hv, 'heal'); }
      if (hitAny && final) { this.fx.paperSplash(p.x, 1.6, p.z, 14); this.fx.shock({ x: p.x, y: 1.0, z: p.z, size: 1.8, grow: 2.3, dur: 0.24, color: PAL.paperLight, alpha: 0.8, squash: 0.7 }); }
      this.clearProjectilesAround(p.x, p.z, R);
      this.clearProjectilesInArc(p.x, p.z, { x: 0, z: 1 }, R, 0, true);
    },
    // —— 铁笔：崩山裂墨（跃斩）
    castSlam(source) {
      const p = this.p; const yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
      let target = null, bd = 12;
      for (const e of this.enemies) {
        if (e.dead) continue; const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
        if (d > 12) continue; const dot = (dx * fx + dz * fz) / (d || 1); if (dot < 0.15 && d > 4) continue;
        if (d < bd) { bd = d; target = e; }
      }
      let tx, tz, dirX = fx, dirZ = fz;
      if (target) {
        const dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz) || 1, stop = Math.max(1.6, d - 1.4);
        tx = p.x + dx / d * Math.min(stop, 8.2); tz = p.z + dz / d * Math.min(stop, 8.2); dirX = dx / d; dirZ = dz / d;
      } else { tx = p.x + fx * 6.0; tz = p.z + fz * 6.0; }
      const cr = Math.hypot(tx, tz), maxR = ARENA_R - 1.4; if (cr > maxR) { tx *= maxR / cr; tz *= maxR / cr; }
      p.facing = Math.atan2(dirX, dirZ); p.targetFacing = p.facing;
      p.attack = null; p.queued = false; p.chainT = 0; p.waveCast = 0;
      const radius = 5.3 * p.skillRangeMul;
      p.heavy = { t: 0, dur: 0.64, leapStart: 0.21, leapEnd: 0.44, fromX: p.x, fromZ: p.z, toX: tx, toZ: tz, dir: { x: dirX, z: dirZ }, landed: false, radius, dmg: 38 * p.skillMul * p.dmgMul };
      p.skillCd = p.skillCdMax; p.invuln = Math.max(p.invuln, 0.66);
      if (this.audio.leap) this.audio.leap(1.0);
      this.audio.heavySwing(); this.pulseSkill('skill-skill');
      this.fx.ring({ x: p.x, z: p.z, r0: 1.8, r1: 0.35, dur: 0.22, color: PAL.ink, thick: 0.14, fill: 0.3 });
      this.fx.smoke(p.x, 0.6, p.z, 4, 0.9, PAL.inkMid, 0.28);
      this.fx.particles.burst({ x: p.x, y: 0.3, z: p.z, count: 10, speed: [0.5, 1.5], size: [0.4, 0.9], life: [0.25, 0.45], color: PAL.ink, up: 5, radius: 1.2, gravity: -2, drag: 1 });
    },
    updateHeavy(dt) {
      const p = this.p, h = p.heavy;
      h.t += dt;
      if (h.t >= h.leapStart && h.t < h.leapEnd) {
        const k = (h.t - h.leapStart) / (h.leapEnd - h.leapStart);
        p.x = lerp(h.fromX, h.toX, k); p.z = lerp(h.fromZ, h.toZ, k);
        if (Math.random() < 0.75) this.fx.particles.spawn({ x: p.x + rand(-0.4, 0.4), y: 0.5 + rand(0, 0.8), z: p.z + rand(-0.4, 0.4), vx: -h.dir.x * rand(1, 3), vy: rand(0, 1), vz: -h.dir.z * rand(1, 3), life: rand(0.25, 0.5), size: rand(0.5, 1.2), color: Math.random() < 0.2 ? PAL.red : PAL.ink, alpha: 0.65, gravity: 2, drag: 2 });
        if (k > 0.3 && k < 0.75 && !h.sl) { h.sl = true; this.fx.slash({ x: p.x, y: 1.4, z: p.z, angle: p.facing, radius: 3.2, arc: 1.6, inner: 0.5, dur: 0.26, revealTime: 0.05, color: PAL.ink, tiltX: -1.05, opacity: 0.7 }); }
      }
      if (h.t >= h.leapEnd && !h.landed) { h.landed = true; p.x = h.toX; p.z = h.toZ; this.doHeavyLand(h); }
      if (h.t >= h.dur) p.heavy = null;
    },
    doHeavyLand(h) {
      const p = this.p, x = p.x, z = p.z, R = h.radius;
      this.audio.slam(1.2); this.audio.earthquake(0.55); this.audio.pillarSpawn(1, { gain: 0.9 });
      this.camKick(0.22, 0, -1.0, -6.0, 1.5, 0.60);
      this.fx.ring({ x, z, r0: 0.8, r1: R, dur: 0.6, color: PAL.ink, thick: 0.28, fill: 0.55 });
      this.fx.ring({ x, z, r0: 0.3, r1: R * 0.62, dur: 0.45, color: PAL.red, thick: 0.15, fill: 0.45 });
      this.fx.crack({ x, z, r: R * 0.62, dur: 1.9, arms: 9 });
      this.fx.shock({ x, y: 0.7, z, size: 2.4, grow: 2.2, dur: 0.24, color: PAL.paperLight, alpha: 0.85, squash: 0.55 });
      this.fx.slash({ x, y: 0.85, z, angle: 0, radius: R * 0.95, arc: TAU, inner: 0.55, dur: 0.5, revealTime: 0.12, color: PAL.ink, opacity: 0.86 });
      this.fx.slash({ x, y: 1.7, z, angle: p.facing, radius: R * 0.8, arc: 2.4, inner: 0.35, dur: 0.36, revealTime: 0.07, color: PAL.ink, tiltX: -0.9, opacity: 0.7 });
      this.fx.impact({ x, y: 1.5, z, size: 3.8, color: PAL.ink, dur: 0.3 });
      this.fx.impact({ x, y: 1.3, z, size: 2.1, color: PAL.red, dur: 0.24, alpha: 0.78 });
      this.fx.glyph({ char: '崩', x, z, size: R * 1.7, style: Math.random() < 0.5 ? 'seal' : 'ink', dur: 2.9, alpha: 0.84, rot: rand(-0.4, 0.4) });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + rand(-0.25, 0.25), d = rand(1.4, R * 0.88); this.fx.pillar({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, h: rand(3.6, 7.0), w: rand(0.58, 1.0), dur: rand(0.5, 0.72), delay: rand(0, 0.1), color: i === 0 ? PAL.redDeep : (i % 2 ? PAL.ink : PAL.ink2), lean: 0.85 }); }
      this.fx.pillar({ x, z, h: 8.0, w: 1.35, dur: 0.64, delay: 0, color: PAL.ink, lean: 0.4 });
      this.fx.splat(x, z, 3.2, PAL.ink, 24);
      for (let i = 0; i < 7; i++) { const a = rand(0, TAU), d = rand(1.4, R); this.fx.splat(x + Math.cos(a) * d, z + Math.sin(a) * d, rand(0.7, 1.7), i === 0 ? PAL.red : PAL.ink, 20); }
      this.fx.particles.burst({ x, y: 0.55, z, count: 34, speed: [4, 14], size: [0.5, 1.7], life: [0.4, 0.95], color: [PAL.ink, PAL.inkMid, PAL.paper, PAL.red], up: 4.5, radius: 1.1, gravity: 12 });
      this.fx.smoke(x, 0.8, z, 8, 1.8, PAL.inkMid, 0.36);
      let hitAny = false;
      for (const e of this.enemies.slice()) {
        if (e.dead) continue; const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz); if (d - e.radius > R) continue;
        const crit = Math.random() < p.crit, nx = dx / (d || 1), nz = dz / (d || 1); hitAny = true;
        this.damageEnemy(e, h.dmg * (1 + p.combo * p.comboMul) * (crit ? p.critMul : 1), { dirX: nx, dirZ: nz, knock: 13, crit, source: 'slam', heavy: true, launch: 5 });
      }
      this.queueHitstop(hitAny ? 0.10 : 0.06);
      if (!hitAny) this.mergePunch(0.16, 0, -1.0, -4.0, 1.0, 0.35);
      this.clearProjectilesAround(x, z, R + 0.6);
      this.after(0.13, () => {
        if (this.state !== 'playing' && this.state !== 'frozen') return;
        this.fx.ring({ x, z, r0: R * 0.5, r1: R * 1.3, dur: 0.44, color: PAL.ink, thick: 0.1, fill: 0.1, alpha: 0.55 });
        this.shake = Math.max(this.shake, 0.3);
      });
    },

    // ================= 踏墨 · 闪避（无敌帧 · 墨影 · 见切） =================
    tryDash() {
      const p = this.p;
      if (this.state !== 'playing' || p.dead || p.ult > 0) return;
      if (p.dashCd > 0 || p.dashT > 0) return;
      let dx, dz, hasInput = Math.hypot(p.moveX, p.moveZ) > 0.2;
      if (hasInput) { dx = p.moveX; dz = p.moveZ; } else { dx = -Math.sin(this.cam.yaw); dz = -Math.cos(this.cam.yaw); }
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      // 变招①：攻击中闪避 → 原地留下【墨影】，片刻后自行引爆
      const cancelling = !!p.attack && !p.attack.counter && p.attack.t > 0.02;
      if (cancelling) this.spawnInkShadow(p.x, p.z, p.facing);
      p.dashDirX = dx; p.dashDirZ = dz; p.dashSpeed = p.dashDist / 0.17;
      p.dashT = 0.17; p.dashAfterT = 0; p.dashLineT = 0; p.dashHitSet = new Set(); p.dashCd = p.dashCdMax;
      p.invuln = Math.max(p.invuln, 0.42);
      p.heavy = null; p.attack = null; p.queued = false; p.skillCast = null; p.waveCast = 0;
      p.dodgeBuff = 1.0; p.perfectDone = false; p.comboT = Math.max(p.comboT, 0.4); p.moving = false;
      if (hasInput) { p.facing = Math.atan2(dx, dz); p.targetFacing = p.facing; }
      this.audio.dash(); this.pulseSkill('skill-dash');
      this.camKick(0.03, 0, 0, 3.6, 0, 0);
      this.fx.smoke(p.x, 0.9, p.z, 6, 1.15, PAL.inkMid, 0.32);
      this.fx.ring({ x: p.x, z: p.z, r0: 0.2, r1: 2.2, dur: 0.34, color: PAL.ink, thick: 0.11, fill: 0.15 });
      this.fx.slash({ x: p.x - dx * 1.0, y: 1.1, z: p.z - dz * 1.0, angle: p.facing, radius: 3.4, arc: 1.3, inner: 0.6, dur: 0.24, revealTime: 0.04, color: PAL.ink, opacity: 0.55 });
      if (cancelling) this.floatChar('墨影', '', window.innerWidth * 0.5, window.innerHeight * 0.26, 46);
    },
    // 墨影：闪避取消普攻时留在原地的延时墨爆
    spawnInkShadow(x, z, facing) {
      const p = this.p;
      if (this.audio.shadowPlant) this.audio.shadowPlant();
      this.spawnAfterimage(0.6, 0.62, 0x17171b, x, z, facing, 0);
      this.fx.ring({ x, z, r0: 0.3, r1: 1.8, dur: 0.3, color: PAL.ink, thick: 0.12, fill: 0.35 });
      this.fx.splat(x, z, 1.2, PAL.ink, 10);
      const R = 4.2 * p.skillRangeMul, snow = p.boons.snow || 0, snowMul = 1 + 0.25 * Math.min(3, snow);
      this.after(0.24, () => {
        if (this.state !== 'playing' && this.state !== 'frozen') return;
        if (p.dead) return;
        const dmg = 15 * p.dmgMul * snowMul * (1 + p.combo * p.comboMul);
        this.fx.slash({ x, y: 1.15, z, angle: rand(0, TAU), radius: R, arc: TAU, inner: 0.3, dur: 0.4, revealTime: 0.08, color: PAL.ink, opacity: 0.95 });
        this.fx.slash({ x, y: 1.0, z, angle: rand(0, TAU), radius: R * 0.78, arc: 2.7, inner: 0.44, dur: 0.32, revealTime: 0.07, color: PAL.red, opacity: 0.64, flip: true });
        this.fx.ring({ x, z, r0: 0.5, r1: R, dur: 0.44, color: PAL.ink, thick: 0.2, fill: 0.35 });
        this.fx.crack({ x, z, r: 1.8, dur: 1.2, arms: 7 });
        this.fx.shock({ x, y: 1.1, z, size: 1.4, grow: 2.2, dur: 0.22, color: PAL.paperLight, alpha: 0.8, squash: 0.7 });
        this.fx.impact({ x, y: 1.25, z, size: 3.0, color: PAL.ink, dur: 0.26 });
        this.fx.pillar({ x, z, h: 5.0, w: 0.95, dur: 0.52, color: PAL.ink, lean: 0.9 });
        this.fx.glyph({ char: '影', x, z, size: 4.6, style: 'ink', dur: 1.8, alpha: 0.72, rot: rand(-0.4, 0.4) });
        this.fx.particles.burst({ x, y: 1.0, z, count: 22, speed: [3, 10], size: [0.4, 1.2], life: [0.35, 0.7], color: [PAL.ink, PAL.inkMid, PAL.red], up: 3.5, radius: 0.8, gravity: 10 });
        this.fx.splat(x, z, 2.4, PAL.ink, 20);
        this.audio.shadowBurst(); this.shake = Math.max(this.shake, 0.42);
        let shadowHit = false;
        for (const e of this.enemies.slice()) {
          if (e.dead) continue; const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz); if (d - e.radius > R) continue;
          const crit = Math.random() < p.crit; shadowHit = true;
          this.damageEnemy(e, dmg * (crit ? p.critMul : 1), { dirX: dx / (d || 1), dirZ: dz / (d || 1), knock: 8.5, crit, source: 'shadow', launch: 4 });
        }
        if (shadowHit) this.unlockAchievement('counter');
        else { this.queueHitstop(0.045); this.mergePunch(0.09, 0, -0.8, -2.5, 0.5, 0.3); }
        this.clearProjectilesAround(x, z, R);
      });
    },

// ================= 万墨归宗（Q 蓄能大招）· 三侠客电影化演出（不绕人公转、不旋身、以直线/成排/定向构图为主） =================
    tryUlt() {
      const p = this.p;
      if (this.state !== 'playing' || p.dead || p.ult > 0) return;
      if (p.energy < 100) { this.audio.click(); return; }
      this.unlockAchievement('ult');
      const hid = this.hero.id;
      p.attack = null; p.heavy = null; p.queued = false; p.dashT = 0; p.waveCast = 0; p.skillCast = null; p.kx = 0; p.kz = 0;
      p.energy = 0; p.invuln = Math.max(p.invuln, 3.6);
      p.ultHero = hid; p.ultT = 0; p.ultDur = hid === 'wuming' ? 2.92 : hid === 'qingfeng' ? 2.95 : 3.16; p.ult = p.ultDur;
      this.ultDur = p.ultDur; p.ultFlags = {}; p.ultLeap = null; p.ultAnim = {}; p.ultSlow = 0.2;
      p.ultOrigin.x = p.x; p.ultOrigin.z = p.z;
      p.facing = this.cam.yaw; p.targetFacing = p.facing;
      const yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
      const ox = p.x, oz = p.z;
      // 预估聚怪/打击中心：离玩家 5 米左右、朝前排最近的敌人质心
      const near = this.ultTargets(5, 15, ox, oz);
      let t0x = ox + fx * 5.2, t0z = oz + fz * 5.2;
      if (near.length) { let ax = 0, az = 0; near.forEach(e => { ax += e.x; az += e.z; }); t0x = ax / near.length; t0z = az / near.length; }
      const q0 = this.clampToArena(t0x, t0z, 2.6); p.ultT0 = { x: q0.x, z: q0.z };
      const qd = this.clampToArena(q0.x + fx * 2.0, q0.z + fz * 2.0, 2.0); p.ultTd = { x: qd.x, z: qd.z };
      p.ultStops = hid === 'qingfeng' ? [this.clampToArena(ox + fx * 3.0 + rx * -3.8, oz + fz * 3.0 + rz * -3.8, 2.0), this.clampToArena(ox + fx * 5.8 + rx * 0.2, oz + fz * 5.8 + rz * 0.2, 2.0), this.clampToArena(ox + fx * 3.2 + rx * 4.0, oz + fz * 3.2 + rz * 4.0, 2.0)] : null;
      p.ultChars = hid === 'qingfeng' ? ['墨', '莲', '天', '舞', '红', '瓣', '成', '刃'] : hid === 'tiebi' ? ['崩', '天', '墨', '柱', '万', '钧', '镇', '岳'] : ['墨', '龙', '出', '渊', '万', '剑', '归', '宗'];
      p.ultTitle = hid === 'qingfeng' ? '墨莲天舞' : hid === 'tiebi' ? '崩天墨柱' : '墨龙破渊';
      p.ultFinalChar = hid === 'qingfeng' ? '绽' : hid === 'tiebi' ? '碎' : '破';
      this.ultCam = { dist: 6.4, fov: 48, pitch: 0.26, side: 0, yOff: 0.45, tilt: 0, lag: 6, focusK: 12, sway: 0.01, focusY: 6 };
      this._ultHorses = [];
      if (this.bladeTrail) this.bladeTrail.reset();
      if (this.audio.setHero) this.audio.setHero(hid);
      this.fx.teleCircles.clear(); this.fx.teleLines.clear();
      if (hid === 'wuming') this.startUltWuming();
      else if (hid === 'qingfeng') this.startUltQingfeng();
      else this.startUltTiebi();
      this.pulseSkill('skill-ult');
    },
    ultMul() { const p = this.p; return p.dmgMul * (p.ultDmgMul || 1) * (1 + p.combo * p.comboMul); },
    ultTargets(maxN, radius, sx, sz) {
      const list = [];
      for (const e of this.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - sx, e.z - sz); if (d <= radius) list.push({ e, d }); }
      list.sort((a, b) => a.d - b.d);
      return list.slice(0, maxN).map(o => o.e);
    },
    clampToArena(x, z, pad) { const mr = ARENA_R - (pad || 1.6), cr = Math.hypot(x, z); return cr > mr ? { x: x * mr / cr, z: z * mr / cr } : { x, z }; },

    // ===== 大招电影演出辅助：标题卡 / 上下墨边 / 全屏墨斩 =====
    playUltCine(title, seal, poem, flip) {
      const el = $('ult-cine'); if (!el) return;
      const b = $('cine-big'), s = $('cine-seal'), p = $('cine-poem');
      if (b) b.textContent = title || ''; if (s) s.textContent = seal || '墨'; if (p) p.textContent = poem || '';
      el.classList.toggle('flip', !!flip);
      el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); document.body.classList.add('ult-on');
      this._cineShown = true; // 由大招时间轴（updateUlt, t>2.3）收起，而非真实时间计时器（低帧率下也不会提前消失）
    },
    hideUltCine() {
      this._cineShown = false;
      const el = $('ult-cine'); if (el) el.classList.remove('on', 'flip'); document.body.classList.remove('ult-on');
      const sl = $('cine-slash'); if (sl) sl.classList.remove('go');
    },
    playUltSlash() {
      const sl = $('cine-slash'); if (!sl) return;
      sl.classList.remove('go'); void sl.getBoundingClientRect(); sl.classList.add('go');
      clearTimeout(this._slashTO); this._slashTO = setTimeout(() => sl.classList.remove('go'), 680);
    },
    // 镜头硬切辅助：立即切换机位（避免平滑插值把切镜拖成"绕圈"）
    ultCut(cam, dist, fov, pitch, side, yOff, tilt, yawOff, fwd) {
      cam.dist = dist; cam.fov = fov; cam.pitch = pitch; cam.side = side; cam.yOff = yOff; cam.tilt = tilt || 0; cam.yawOff = yawOff || 0; cam.fwd = fwd; cam.snap = true;
    },
// —— 无名 · 墨龙破渊：正面定式敕剑 → 墨龙自墨池横贯长空（S 形游走）→ 墨涡聚怪 + 成排剑雨 → 龙息墨流 → 举剑万剑归宗 + 墨龙俯冲直刺 ——
    startUltWuming() {
      const p = this.p, yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx, ox = p.x, oz = p.z;
      this.audio.ult('wuming'); this.audio.dragon();
      this.playUltCine('墨龙破渊', '墨', '墨龙出渊，一剑既出，万剑归宗。', false);
      this.flash = 0.42; this.shake = Math.max(this.shake, 0.5);
      // （大招台词改由电影标题卡 playUltCine 呈现，不再叠加底部对白）
      const uc = this.ultCam;
      // 镜头一：正面 3/4 近景（机位定在身前侧望剑客，非公转；fwd 0.6 让人物居中而非沉底）
      this.ultCut(uc, 5.2, 44, 0.04, -0.45, -0.34, -0.03, Math.PI - 0.6, 0.8);
      p.ultSlow = 0.24;
      // 墨龙不在镜头一（正面近景）里抢镜：等第一刀硬切（t=0.50）再从墨池破空而出，横贯长空
      const a0x = ox - fx * 5.0 - rx * 4.2, a0z = oz - fz * 5.0 - rz * 4.2;
      this.fx.glyph({ char: '墨', x: a0x, z: a0z, size: 6.4, style: 'ink', dur: 2.8, alpha: 0.62, rot: rand(-0.2, 0.2) });
      this.fx.crack({ x: a0x, z: a0z, r: 2.4, dur: 2.6, arms: 8 });
      this.fx.splat(a0x, a0z, 2.8, PAL.ink, 26);
      this.fx.pillar({ x: a0x, z: a0z, h: 7.0, w: 1.1, dur: 0.55, color: PAL.ink, lean: 0.5 });
      this.fx.pillar({ x: a0x + rx * 1.2, z: a0z + rz * 1.2, h: 4.8, w: 0.7, dur: 0.46, delay: 0.04, color: PAL.redDeep, lean: 0.7 });
      this.fx.particles.burst({ x: a0x, y: 0.5, z: a0z, count: 28, speed: [2, 8], size: [0.5, 1.5], life: [0.4, 0.9], color: [PAL.ink, PAL.inkMid, PAL.red], up: 9, radius: 1.0, gravity: 11 });
      this.fx.splat(ox, oz, 3.0, PAL.ink, 22);
      this.fx.crack({ x: ox, z: oz, r: 1.6, dur: 2.0, arms: 6, color2: PAL.paperLight });
      this.fx.particles.burst({ x: ox, y: 0.4, z: oz, count: 16, speed: [2, 6], size: [0.4, 1.1], life: [0.3, 0.6], color: [PAL.ink, PAL.paper], up: 2, radius: 0.7, gravity: 9, angle: Math.atan2(-fz, -fx), cone: 1.1 });
      this.audio.heavySwing();
    },
    updateUltWuming(dt, t) {
      const p = this.p, f = p.ultFlags, m = this.ultMul(), uc = this.ultCam;
      const yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx, ox = p.ultOrigin.x, oz = p.ultOrigin.z;
      const gx = ox + fx * 4.8, gz = oz + fz * 4.8;
      const T0 = p.ultT0, Td = p.ultTd;
      const D = this.fx.beasts ? this.fx.beasts.dragon : null;
      // ---- 机位：三个不公转的硬切镜头 ----
      if (t < 0.52) {
        const k = clamp(t / 0.5, 0, 1);
        uc.dist = lerp(5.2, 5.7, k); uc.fov = lerp(44, 47, k); uc.pitch = lerp(0.04, 0.08, k); uc.side = lerp(-0.45, -0.25, k); uc.yOff = -0.34; uc.tilt = -0.03; uc.yawOff = Math.PI - 0.6; uc.fwd = 0.8; uc.lag = 7; uc.focusK = 14;
      } else if (!f.cut2) { f.cut2 = true; this.ultCut(uc, 9.6, 58, 0.32, 2.8, 0.35, 0.025, -0.22); }
      else if (t < 1.86) {
        const k = smooth(clamp((t - 0.52) / 1.34, 0, 1));
        uc.dist = lerp(9.6, 9.0, k); uc.fov = lerp(58, 52, k); uc.pitch = lerp(0.32, 0.07, k); uc.side = lerp(2.8, -2.2, k); uc.yOff = lerp(0.35, 0.8, k); uc.tilt = lerp(0.025, -0.02, k); uc.yawOff = -0.22; uc.lag = 4.5; uc.focusK = 12;
      } else if (!f.cut3) { f.cut3 = true; this.ultCut(uc, 10.6, 44, 0.15, -2.1, 0.55, 0.025, 0); }
      else if (t < 2.34) { uc.dist = 10.6; uc.fov = 44; uc.pitch = 0.15; uc.side = -2.1; uc.yOff = 0.55; uc.tilt = 0.025; uc.yawOff = 0; uc.lag = 10; uc.focusK = 12; }
      else { const k = smooth(clamp((t - 2.34) / 0.5, 0, 1)); uc.dist = lerp(10.6, 7.4, k); uc.fov = lerp(44, 54, k); uc.pitch = lerp(0.15, 0.3, k); uc.side = lerp(-2.1, 0, k); uc.yOff = lerp(0.55, 0.3, k); uc.tilt = 0.025 * (1 - k); uc.lag = 6; }
      p.ultSlow = t < 1.86 ? 0.16 : (t < 2.14 ? 0.07 : 0.34);
      // ---- 墨龙：游走 → 悬停吐息 → 俯冲直刺 ----
      if (D) {
        if (!f.dStart && t >= 0.50) {
          f.dStart = true;
          D.start({ x: ox, z: oz, yaw, mode: 'streak' });
          D.setUltPath({ yaw, ox, oz, t0x: T0.x, t0z: T0.z, tdx: Td.x, tdz: Td.z });
          D.trigger('roar'); this.audio.dragonRoar(); this.shake = Math.max(this.shake, 0.42);
        }
        D.target.x = T0.x; D.target.z = T0.z;
        if (!f.breath0 && t >= 1.4) { f.breath0 = true; D.setMode('breath'); D.target.x = T0.x; D.target.z = T0.z; D.trigger('roar'); this.audio.dragonRoar(); this.camKick(0.07, 0, -0.5, -2.2, 0, 0.2); }
        if (t >= 1.4 && t < 1.86) { D.breath = 1; if (Math.random() < 0.5) D.trigger('breath'); }
        if (!f.plunge && t >= 1.86) { f.plunge = true; D.setMode('plunge'); D.target.x = Td.x; D.target.z = Td.z; D.trigger('roar'); D.trigger('breath'); this.audio.dragonRoar(); }
        if (f.plunge && !f.hit && t >= 2.14) { f.hit = true; D.trigger('clawL'); D.trigger('clawR'); }
        if (t >= 2.26) { const k = clamp((t - 2.26) / 0.42, 0, 1); D.setDissolve(k); if (k >= 1 && D.active) D.stop(); }
      }
      // ---- 墨池剑印 / 墨涡牵引（定向吸向聚怪中心，粒子成流而非画圈） ----
      if (t > 0.5 && t < 1.86) {
        const pull = 7.0 * smooth(clamp((t - 0.5) / 0.25, 0, 1)) * (1 - smooth(clamp((t - 1.62) / 0.24, 0, 1)));
        for (const e of this.enemies) {
          if (e.dead || e.isBoss) continue; const dx = T0.x - e.x, dz = T0.z - e.z, d = Math.hypot(dx, dz); if (d > 15 || d < 1.5) continue;
          const k = pull * (e.elite ? 0.55 : 1) * (1 - d / 30) * dt; e.x += dx / d * k; e.z += dz / d * k; e.kx *= 0.9; e.kz *= 0.9;
        }
        // 地面墨流向中心汇聚（直线拖尾）
        for (let i = 0; i < 2; i++) { const a = rand(0, TAU), rr = rand(6, 12.5), dx = T0.x + Math.cos(a) * rr, dz = T0.z + Math.sin(a) * rr, nx = (T0.x - dx) / rr, nz = (T0.z - dz) / rr; this.fx.particles.spawn({ x: dx, y: rand(0.2, 0.5), z: dz, vx: nx * rand(11, 17), vy: rand(0, 0.4), vz: nz * rand(11, 17), life: rand(0.3, 0.5), size: rand(0.45, 0.95), color: Math.random() < 0.22 ? PAL.red : PAL.ink, alpha: 0.62, gravity: 0, drag: 0.4 }); }
      }
      // 墨涡中心地书（阵纹随牵引渐亮）
      if (!f.geng && t >= 0.52) { f.geng = true; this.fx.glyph({ char: '渊', x: T0.x, z: T0.z, size: 9.5, style: 'ink', dur: 2.6, alpha: 0.5, rot: -yaw }); this.fx.splat(T0.x, T0.z, 3.0, PAL.ink, 24); }
      // ---- 成排剑雨 ×3 ----
      const volT = [0.66, 0.90, 1.14], vi = f.vol || 0;
      if (vi < volT.length && t >= volT[vi]) { f.vol = vi + 1; this.ultSwordVolley(vi, T0, ox, oz, yaw, m); }
      // ---- 龙息墨流（口 → 聚怪中心；直线洪流 + 沿线持续伤害） ----
      if (t >= 1.44 && t < 1.84 && D && D.mouth) {
        const mx = D.mouth.x, my = D.mouth.y, mz = D.mouth.z;
        for (let k2 = 0; k2 < 4; k2++) {
          const tx = T0.x + rand(-1.6, 1.6) - mx, ty = rand(0.4, 1.8) - my, tz = T0.z + rand(-1.6, 1.6) - mz, l = Math.hypot(tx, ty, tz) || 1, sp = rand(22, 32);
          this.fx.particles.spawn({ x: mx + rand(-0.25, 0.25), y: my + rand(-0.25, 0.25), z: mz + rand(-0.25, 0.25), vx: tx / l * sp, vy: ty / l * sp, vz: tz / l * sp, life: rand(0.22, 0.4), size: rand(0.7, 1.9), color: Math.random() < 0.26 ? PAL.red : (Math.random() < 0.38 ? PAL.inkMid : PAL.ink), alpha: 0.82, gravity: 1.0, drag: 0.5 });
        }
        if (Math.random() < 0.5) { const q = this.clampToArena(T0.x + rand(-2.4, 2.4), T0.z + rand(-2.4, 2.4), 1.4); this.fx.particles.burst({ x: q.x, y: 0.5, z: q.z, count: 4, speed: [4, 10], size: [0.5, 1.4], life: [0.3, 0.6], color: [PAL.ink, PAL.red, PAL.paper], up: 7, radius: 0.7, gravity: 12 }); }
      }
      if (!f.bp1 && t >= 1.5) { f.bp1 = true; this.ultBreathPulse(T0, D, m); }
      if (!f.bp2 && t >= 1.66) { f.bp2 = true; this.ultBreathPulse(T0, D, m); }
      // ---- 终式：举剑 → 万剑成列 + 墨龙俯冲 → 斩落 ----
      if (!f.cols && t >= 1.9) {
        f.cols = true;
        // 两列剑雨夹道而落（沿镜头前方排成纵列，取代散乱同心）
        for (let sd = -1; sd <= 1; sd += 2) for (let i = 0; i < 5; i++) {
          const along = -2.6 + i * 2.1, lat = sd * (2.0 + i * 0.18);
          const q = this.clampToArena(T0.x + fx * along + rx * lat, T0.z + fz * along + rz * lat, 1.6);
          this.fx.blade({ x: q.x, z: q.z, delay: (sd > 0 ? 0.03 : 0) + i * 0.032, dur: 0.17, tilt: -sd * 0.3, rotY: yaw, onLand: () => this.ultSwordLand(q.x, q.z, 22 * m, false) });
        }
        // 阵心四剑
        for (let i = 0; i < 4; i++) { const a = rand(0, TAU), d = rand(1.3, 3.6), q = this.clampToArena(T0.x + Math.cos(a) * d + fx * 1.6, T0.z + Math.sin(a) * d + fz * 1.6, 1.6); this.fx.blade({ x: q.x, z: q.z, delay: 0.05 + i * 0.035, dur: 0.17, tilt: 0.1, rotY: yaw, onLand: () => this.ultSwordLand(q.x, q.z, 22 * m, false) }); }
        this.audio.swordRain(6, { spread: 0.16, landing: 0.22, gain: 0.95 }); this.camKick(0.06, 0, -0.5, -2.0, 0, 0.2);
      }
      if (!f.final && t >= 2.14) { f.final = true; this.ultFinalWuming(Td, m); }
      // ---- 姿态：定式敕剑（正面镜头）→ 三段御剑敕令 → 举剑承天 → 斩落 ----
      const a = p.ultAnim; a.spin = undefined; a.vx = 0; a.vz = 0; a.roll = 0; a.sx = 1; a.sy = 1; a.sz = 1;
      if (t < 0.52) {
        // 举剑过顶（绕肩在体侧远端划弧，全程不朝镜头）→ 沉肩拄剑定式
        if (t < 0.11) { const k = easeOut(clamp(t / 0.1, 0, 1)); a.rX = lerp(-0.24, -0.32, k); a.rY = 0.25; a.rZ = lerp(0.35, 2.2, k); a.lX = lerp(-0.3, -0.5, k); a.lY = -0.45; a.lZ = -0.85; a.lean = lerp(0, -0.1, k); a.bob = lerp(0, 0.08, k); a.twist = lerp(0, -0.22, k); a.swZ = lerp(0.1, 0.3, k); a.sy = 0.97; a.sx = 1.02; }
        else if (t < 0.24) { const k = easeOut(clamp((t - 0.11) / 0.09, 0, 1)); a.rX = lerp(-0.32, -0.32, k); a.rY = lerp(0.25, 0.2, k); a.rZ = lerp(2.2, 0.35, k); a.lX = lerp(-0.5, -0.9, k); a.lY = lerp(-0.45, 0.3, k); a.lZ = lerp(-0.85, -0.6, k); a.lean = lerp(-0.1, 0.22, k); a.bob = lerp(0.08, -0.22, k); a.twist = lerp(-0.22, 0.22, k); a.swZ = lerp(0.3, -0.15, k); a.sy = lerp(0.97, 0.92, k); a.sx = lerp(1.02, 1.05, k); a.sz = 1.03; }
        else { const k = smooth(clamp((t - 0.24) / 0.08, 0, 1)), br = Math.sin(t * 38) * 0.025; a.rX = -0.32; a.rY = 0.2; a.rZ = 0.35; a.lX = -0.9; a.lY = 0.3; a.lZ = -0.6; a.lean = 0.22; a.bob = -0.22 + br * 0.4; a.twist = 0.22; a.swZ = -0.15 + Math.sin(t * 40) * 0.05 * k; a.sy = 0.92; a.sx = 1.05; a.sz = 1.03; }
      }
      else if (t < 1.86) {
        // 御剑三段：左前斜指 → 右前横引 → 前指吐息
        const segs = [[0.52, 0.78, { rX: -1.72, rY: 0.95, rZ: 0.25, twist: 0.36, lean: 0.12, bob: 0.06, lX: 0.42, lY: 0.3, lZ: -0.95, swZ: 0.25 }],
                      [0.78, 1.04, { rX: -1.62, rY: -1.05, rZ: 0.15, twist: -0.4, lean: 0.18, bob: 0.08, lX: -0.6, lY: 0.55, lZ: -0.6, swZ: -0.2 }],
                      [1.04, 1.36, { rX: -2.95, rY: 0.15, rZ: 0.1, twist: 0.0, lean: -0.26, bob: 0.22, lX: -0.42, lY: 0.2, lZ: -0.72, swZ: 0.5 }],
                      [1.36, 1.86, { rX: -1.55, rY: 0.12, rZ: 0.08, twist: -0.22, lean: 0.24, bob: 0.04, lX: -1.05, lY: 0.55, lZ: -0.5, swZ: 0.15 }]];
        let si = 0; for (let i = 0; i < segs.length; i++) if (t >= segs[i][0]) si = i;
        const Sg = segs[si], k = easeOut(clamp((t - Sg[0]) / (si === 3 ? 0.1 : 0.12), 0, 1));
        const prev = si === 0 ? { rX: -0.32, rY: 0.2, rZ: 0.35, twist: 0.22, lean: 0.22, bob: -0.22, lX: -0.9, lY: 0.3, lZ: -0.6, swZ: -0.15 } : segs[si - 1][2];
        for (const key in Sg[2]) a[key] = lerp(prev[key], Sg[2][key], k);
        a.sy = 1; a.sx = 1; a.sz = 1; a.roll = 0; a.lean += 0.015 * Math.sin(t * 3.2);
      }
      else if (t < 2.04) { const k = easeOut(clamp((t - 1.86) / 0.1, 0, 1)); a.rX = lerp(-1.55, -3.02, k); a.rY = 0.08; a.rZ = 0.1; a.lX = lerp(-1.05, -2.85, k); a.lY = 0.12; a.lZ = -0.4; a.lean = lerp(0.24, -0.3, k); a.bob = lerp(0.04, 0.32, k); a.twist = 0; a.swZ = lerp(0.15, 0.55, k); a.sy = lerp(1, 1.07, k); a.sx = lerp(1, 0.97, k); a.sz = 1; }
      else if (t < 2.14) { a.rX = -3.02; a.rY = 0.08; a.rZ = 0.1; a.lX = -2.85; a.lY = 0.12; a.lZ = -0.4; a.lean = -0.32 + 0.04 * Math.sin(t * 22); a.bob = 0.34; a.twist = 0; a.swZ = 0.55; a.sy = 1.07; a.sx = 0.97; a.sz = 1; }
      else if (t < 2.36) { const k = easeOut(clamp((t - 2.14) / 0.09, 0, 1)); a.rX = lerp(-3.02, -0.36, k); a.rY = lerp(0.08, 0.2, k); a.rZ = lerp(0.1, 0.28, k); a.lX = lerp(-2.85, -0.2, k); a.lY = 0.25; a.lZ = -0.35; a.lean = lerp(-0.3, 0.46, k); a.bob = lerp(0.34, -0.16, k); a.twist = lerp(0, 0.24, k); a.swZ = lerp(0.55, 0.3, k); a.sy = lerp(1.07, 0.9, k); a.sx = lerp(0.97, 1.08, k); a.sz = 1; }
      else { const k = easeOut(clamp((t - 2.36) / 0.26, 0, 1)); a.rX = lerp(-0.36, -0.5, 1); a.rY = 0.15; a.rZ = 0.25; a.lX = -0.2; a.lY = 0.25; a.lZ = -0.35; a.lean = 0.46 - 0.34 * k; a.bob = -0.16 * (1 - k); a.twist = 0.24 * (1 - k); a.swZ = 0.3 * (1 - k); a.sy = 0.9 + 0.1 * k; a.sx = 1.08 - 0.08 * k; a.sz = 1; }
    },
    // 成排剑雨：横线排列（朝向聚怪中心）
    ultSwordVolley(vi, T0, ox, oz, yaw, m) {
      const p = this.p, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
      const along = 4.4 + vi * 2.5, bl = 1 - clamp(vi * 0.34, 0, 0.75);
      const cx = lerp(ox + fx * along, T0.x, 0.55 + vi * 0.15), cz = lerp(oz + fz * along, T0.z, 0.55 + vi * 0.15);
      const lat0 = -6.4, step = 3.2;
      this.audio.swordRain(5, { spread: 0.12, landing: 0.16, gain: 0.9 });
      for (let i = 0; i < 5; i++) {
        const lat = lat0 + i * step + rand(-0.15, 0.15), q = this.clampToArena(cx + rx * lat, cz + rz * lat, 1.6);
        this.fx.ring({ x: q.x, z: q.z, r0: 0.4, r1: 1.9, dur: 0.22, color: PAL.red, thick: 0.05, fill: 0.04, alpha: 0.45 });
        this.fx.blade({ x: q.x, z: q.z, delay: i * 0.03, dur: 0.18, tilt: (i % 2 ? 0.12 : -0.12), rotY: yaw, onLand: () => this.ultSwordLand(q.x, q.z, 19 * m, true) });
      }
      this.camKick(0.04, 0, -0.4, -1.6, 0, 0.12);
    },
    ultSwordLand(x, z, dmg, mark) {
      const p = this.p, R = 2.05, yaw = this.cam.yaw;
      // 无环落剑：贴地细斩 + 墨柱 + 墨痕
      this.fx.slash({ x, y: 0.34, z, angle: yaw + Math.PI / 2, radius: 2.4, arc: 0.95, inner: 0.82, dur: 0.24, revealTime: 0.04, color: PAL.ink, opacity: 0.88, tiltX: 0 });
      this.fx.impact({ x, y: 1.1, z, size: 1.7, color: PAL.ink, dur: 0.2 });
      this.fx.cut({ x, y: 1.2, z, size: 1.9, dur: 0.16, color: PAL.ink, color2: PAL.paperLight, angle: rand(0.9, 1.4) });
      this.fx.pillar({ x, z, h: rand(2.6, 4.4), w: 0.46, dur: 0.4, color: Math.random() < 0.3 ? PAL.redDeep : PAL.ink, lean: 0.55 });
      this.fx.splat(x, z, 1.1, PAL.ink, 14);
      this.fx.particles.burst({ x, y: 0.5, z, count: 8, speed: [3, 8], size: [0.35, 1.0], life: [0.28, 0.55], color: [PAL.ink, PAL.inkMid, PAL.red, PAL.paper], up: 4.5, radius: 0.5, gravity: 12 });
      this.shake = Math.max(this.shake, 0.16);
      for (const e of this.enemies.slice()) {
        if (e.dead) continue; const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz); if (d - e.radius > R) continue;
        const crit = Math.random() < p.crit, vuln = (e.jianMark || 0) > 0 ? 1.18 : 1;
        if (mark && !(e.jianMark > 0)) { this.fx.paperSplash(e.x, 1.4, e.z, 5); this.floatText(e.x, 2.4, e.z, '剑痕', 'crit'); }
        this.damageEnemy(e, dmg * vuln * (crit ? p.critMul : 1), { dirX: dx / (d || 1), dirZ: dz / (d || 1), knock: 3.5, crit, source: 'ult', launch: 0.9 });
        if (mark && !e.dead) e.jianMark = 2.4;
      }
    },
    // 龙息脉冲：沿口→聚怪中心直线冲刷
    ultBreathPulse(T0, D, m) {
      const p = this.p, yaw = this.cam.yaw;
      const sx = D && D.wp ? D.wp.P[4].x : T0.x, sz = D && D.wp ? D.wp.P[4].z : T0.z;
      let dx = T0.x - sx, dz = T0.z - sz; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      this.fx.slash({ x: T0.x, y: 2.2, z: T0.z, angle: Math.atan2(dx, dz), radius: 5.4, arc: 1.4, inner: 0.5, dur: 0.32, revealTime: 0.06, color: PAL.ink, opacity: 0.9, tiltX: -0.72 });
      this.fx.slash({ x: T0.x, y: 1.7, z: T0.z, angle: Math.atan2(dx, dz) + 0.14, radius: 4.4, arc: 1.3, inner: 0.6, dur: 0.28, revealTime: 0.05, color: PAL.red, opacity: 0.78, flip: true, tiltX: -0.6 });
      this.fx.impact({ x: T0.x, y: 1.5, z: T0.z, size: 2.6, color: PAL.ink, dur: 0.24 });
      this.fx.pillar({ x: T0.x + rand(-0.8, 0.8), z: T0.z + rand(-0.8, 0.8), h: 5.5, w: 0.9, dur: 0.46, color: PAL.redDeep, lean: 0.7 });
      this.fx.splat(T0.x, T0.z, 2.0, PAL.ink, 18);
      this.fx.particles.burst({ x: T0.x, y: 0.6, z: T0.z, count: 22, speed: [5, 15], size: [0.5, 1.6], life: [0.3, 0.7], color: [PAL.ink, PAL.inkMid, PAL.red, PAL.paper], up: 7, radius: 1.4, gravity: 10 });
      this.audio.hitHeavy(true, { heavy: true }); this.audio.slam(0.62); this.audio.ultHit('wuming', 4);
      this.shake = Math.max(this.shake, 0.52);
      for (const e of this.enemies.slice()) {
        if (e.dead) continue; const ex = e.x - T0.x, ez = e.z - T0.z, d = Math.hypot(ex, ez);
        const px = e.x - (T0.x - dx * 5.5), pz = e.z - (T0.z - dz * 5.5), proj = px * dx + pz * dz, perp = Math.abs(px * dz - pz * dx);
        if (!(d - e.radius < 3.3 || (proj > 0 && proj < 5.5 && perp < 2.2 + e.radius * 0.5))) continue;
        const crit = Math.random() < p.crit, vuln = (e.jianMark || 0) > 0 ? 1.18 : 1;
        this.damageEnemy(e, 14 * m * vuln * (crit ? p.critMul : 1), { dirX: dx, dirZ: dz, knock: 4.5, crit, source: 'ult', launch: 1.4 });
      }
    },
    ultFinalWuming(Td, m) {
      const p = this.p, yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx, tx = Td.x, tz = Td.z;
      if (this.audio.ultFinale) this.audio.ultFinale('wuming'); else { this.audio.slam(1.45); this.audio.ultHit(); this.audio.dragonRoar(); }
      this.showStamp('破', false); this.flash = Math.max(this.flash, 0.74); this.shake = Math.max(this.shake, 1.5);
      this.queueHitstop(0.11, true); this.mergePunch(0.3, 0, -1, -8, 2.8, 1.0, 0.3);
      this.playUltSlash();
      // 斜向巨斩（立在场景中，不再同心）
      this.fx.slash({ x: tx, y: 2.3, z: tz, angle: yaw + 0.5, radius: 11.5, arc: 2.2, inner: 0.54, dur: 0.6, revealTime: 0.09, color: PAL.ink, tiltX: -1.12, tiltZ: -0.16, opacity: 0.95 });
      this.fx.slash({ x: tx, y: 1.9, z: tz, angle: yaw - 0.42, radius: 9.8, arc: 2.0, inner: 0.62, dur: 0.5, revealTime: 0.08, color: PAL.red, tiltX: -1.0, tiltZ: 0.12, flip: true, opacity: 0.84 });
      this.fx.slash({ x: tx, y: 2.9, z: tz, angle: yaw + 0.05, radius: 13.5, arc: 1.9, inner: 0.74, dur: 0.72, revealTime: 0.12, color: PAL.inkMid, tiltX: -1.22, opacity: 0.7 });
      this.fx.crack({ x: tx, z: tz, r: 4.6, dur: 2.8, arms: 11, color2: PAL.redBright });
      for (let k = 0; k < 2; k++) { const a = yaw + (k ? 0.7 : -0.7); this.fx.crack({ x: tx + Math.sin(a) * 4.2, z: tz + Math.cos(a) * 4.2, r: 2.4, dur: 2.2, arms: 6, color2: PAL.redBright }); }
      this.fx.shock({ x: tx, y: 1.3, z: tz, size: 3.8, grow: 2.4, dur: 0.28, color: PAL.paperLight, alpha: 0.88, squash: 0.42 });
      this.fx.impact({ x: tx, y: 1.9, z: tz, size: 5.2, color: PAL.ink, dur: 0.4 });
      this.fx.impact({ x: tx, y: 1.6, z: tz, size: 3.4, color: PAL.red, dur: 0.3, alpha: 0.85 });
      this.fx.cut({ x: tx, y: 1.8, z: tz, size: 5.0, dur: 0.24, color: PAL.ink, color2: PAL.red, angle: 1.15, cross: 1.35 });
      // 地书：破（阵心前）/ 墨（侧翼）
      this.fx.glyph({ char: '破', x: tx + fx * 3.4, z: tz + fz * 3.4, size: 8.6, style: 'seal', dur: 4.0, alpha: 0.94, rot: -yaw + rand(-0.12, 0.12) });
      this.fx.glyph({ char: '墨', x: tx - fx * 3.2 + rx * 4.0, z: tz - fz * 3.2 + rz * 4.0, size: 5.6, style: 'sealChar', dur: 3.2, alpha: 0.82, rot: rand(-0.3, 0.3) });
      // 墨柱长阵：自阵心向前成列破土
      for (let i = 0; i < 8; i++) {
        const along = -2.6 + i * 1.9, lat = (i % 2 ? 1 : -1) * (i === 0 ? 0 : 1.7 + (i % 3) * 0.5);
        this.fx.pillar({ x: tx + fx * along + rx * lat, z: tz + fz * along + rz * lat, h: (i === 1 ? 11.0 : rand(5.6, 8.8) * (1 - i * 0.04)), w: (i === 1 ? 1.5 : rand(0.65, 1.05)), dur: rand(0.58, 0.8), delay: 0.02 + i * 0.032, color: i === 1 ? PAL.ink : (i % 4 === 0 ? PAL.redDeep : (i % 2 ? PAL.ink : PAL.ink2)), lean: 0.6 });
      }
      for (let i = 0; i < 8; i++) { const a = yaw + rand(-0.8, 0.8), d = rand(2.5, 12); this.fx.splat(tx + Math.sin(a) * d, tz + Math.cos(a) * d, rand(1.2, 2.8), i % 3 === 0 ? PAL.red : PAL.ink, 26); }
      this.fx.splat(tx, tz, 4.4, PAL.ink, 32);
      this.fx.particles.burst({ x: tx, y: 1.0, z: tz, count: 76, speed: [6, 22], size: [0.6, 2.3], life: [0.5, 1.25], color: [PAL.ink, PAL.inkMid, PAL.red, PAL.paper, PAL.redBright], up: 5.5, radius: 1.6, gravity: 11, angle: Math.atan2(fz, fx), cone: 2.4 });
      this.fx.paperSplash(tx, 1.8, tz, 22);
      // 放射三向墨浪追击
      for (let k = 0; k < 3; k++) { const ang = yaw + (k - 1) * 0.44; this.fx.wave({ x: tx + Math.sin(ang) * 1.2, z: tz + Math.cos(ang) * 1.2, y: 1.12, angle: ang, radius: 3.3, arc: 2.2, inner: 0.34, speed: 27, dur: 0.75, dmg: 26 * m, knock: 9, color: PAL.ink, color2: PAL.redDeep }); }
      for (const e of this.enemies.slice()) {
        if (e.dead) continue; const dx = e.x - tx, dz = e.z - tz, d = Math.hypot(dx, dz); if (d - e.radius > 16.5) continue;
        const crit = Math.random() < Math.max(p.crit, 0.3), vuln = (e.jianMark || 0) > 0 ? 1.18 : 1;
        this.damageEnemy(e, 80 * m * vuln * (crit ? p.critMul : 1), { dirX: dx / (d || 1), dirZ: dz / (d || 1), knock: 16, crit, source: 'ult', heavy: true, launch: 6.5 });
      }
      this.clearProjectilesAround(tx, tz, 60);
    },
// —— 青锋 · 墨莲天舞：侧移跟拍的三段莲步（0.6s 一绽，红绸连缀残影）→ 归位蓄势 → 凌空展臂（不旋身）→ 巨莲绽放引爆莲印 ——
    startUltQingfeng() {
      const p = this.p; const yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), ox = p.x, oz = p.z;
      this.audio.ult('qingfeng');
      this.playUltCine('墨莲天舞', '莲', '一舞红莲千万瓣，片片皆作杀人刃。', true);
      this.flash = 0.3; this.shake = Math.max(this.shake, 0.32);
      this.ultCut(this.ultCam, 4.8, 45, 0.14, 0.8, 0.55, 0.02, -0.3);
      p.ultSlow = 0.22;
      // （大招台词改由电影标题卡 playUltCine 呈现，不再叠加底部对白）
      const ph = this.fx.beasts ? this.fx.beasts.phoenix : null;
      if (ph) ph.start({ x: ox + fx * 2.0, z: oz + fz * 2.0, th0: yaw + 1.2, R: 7.4, y: 4.8, w: 1.45, tx: ox, tz: oz });
      this.fx.crack({ x: ox, z: oz, r: 2.0, dur: 2.4, arms: 7, color2: PAL.redBright });
      this.fx.lotus({ x: ox, z: oz, size: 2.4, dur: 1.0, openDur: 0.24, glow: 0.4, alpha: 0.9, spin: 0.3 });
      this.fx.particles.burst({ x: ox, y: 1.0, z: oz, count: 26, speed: [3, 9], size: [0.4, 1.1], life: [0.5, 1.0], color: [PAL.red, PAL.redBright, PAL.redDeep, PAL.paperLight], up: 4, radius: 0.9, gravity: 3, drag: 1.8 });
      this.camKick(0.05, 0, -0.4, -2.0, 0.5, 0.2);
    },
    updateUltQingfeng(dt, t) {
      const p = this.p, f = p.ultFlags, m = this.ultMul(), O = p.ultOrigin, stops = p.ultStops || [], yaw = this.cam.yaw, uc = this.ultCam;
      const ph = this.fx.beasts ? this.fx.beasts.phoenix : null;
      // ---- 机位：起手近景 → 侧移长镜跟随（非公转）→ 归位推近 → 凌空低机位仰拍 → 落势拉远 ----
      if (t < 0.30) { const k = clamp(t / 0.28, 0, 1); uc.dist = lerp(4.8, 5.1, k); uc.fov = 45; uc.pitch = 0.14; uc.side = 0.8; uc.yOff = 0.55; uc.tilt = 0.02; uc.yawOff = -0.3; uc.lag = 7; uc.focusK = 10; }
      else if (t < 1.98) { const k = smooth(clamp((t - 0.30) / 1.68, 0, 1)); uc.dist = 7.4; uc.fov = 50; uc.pitch = lerp(0.2, 0.25, k); uc.side = lerp(-1.0, 0.95, k); uc.yOff = 0.08; uc.tilt = lerp(0.022, -0.02, k); uc.yawOff = -0.12; uc.lag = 4.2; uc.focusK = 9; uc.fwd = 1.0; }
      else if (t < 2.16) { const k = smooth(clamp((t - 1.98) / 0.18, 0, 1)); uc.dist = lerp(7.4, 5.6, k); uc.fov = lerp(50, 46, k); uc.pitch = 0.24; uc.side = lerp(0.95, 0.15, k); uc.yOff = lerp(0.08, 0.4, k); uc.tilt = 0; uc.yawOff = -0.12; uc.lag = 7; uc.focusK = 10; uc.fwd = 1.0; }
      else if (!f.cut2) { f.cut2 = true; this.ultCut(uc, 5.2, 47, 0.05, 0.1, 0.55, -0.035, -0.22); }
      else if (t < 2.74) { const k = smooth(clamp((t - 2.16) / 0.56, 0, 1)); uc.dist = lerp(5.2, 8.2, k * k); uc.fov = lerp(47, 55, k); uc.pitch = lerp(0.05, 0.34, k); uc.side = lerp(0.1, -0.55, k); uc.yOff = lerp(0.6, 0.3, k); uc.tilt = lerp(-0.04, 0.012, k); uc.yawOff = -0.22; uc.lag = 6.5; uc.focusK = 11; }
      else { const k = smooth(clamp((t - 2.74) / 0.2, 0, 1)); uc.dist = lerp(8.2, 7.0, k); uc.fov = lerp(55, 52, k); uc.pitch = lerp(0.34, 0.3, k); uc.side = lerp(-0.55, 0, k); uc.yOff = lerp(0.3, 0.35, k); uc.tilt = 0; uc.yawOff = lerp(-0.22, 0, k); uc.lag = 5; }
      p.ultSlow = t < 2.16 ? 0.22 : (t < 2.7 ? 0.12 : 0.38);
      // ---- 凤凰：大弧掠场 → 回旋 → 俯冲相伴 → 化瓣 ----
      if (ph) {
        if (!f.ph1 && t >= 0.5) { f.ph1 = true; ph.cry(); ph.setOrbit(6.6, 4.9, 2.0); }
        // 二段盘旋把圆心前移、抬高，避免凤凰从镜头前贴脸掠过
        if (!f.ph2 && t >= 1.42) { f.ph2 = true; ph.cx = O.x + Math.sin(yaw) * 2.2; ph.cz = O.z + Math.cos(yaw) * 2.2; ph.setOrbit(6.0, 5.8, -2.2); }
        if (!f.ph3 && t >= 2.12) { f.ph3 = true; ph.cry(); ph.cx = O.x; ph.cz = O.z; ph.setOrbit(4.2, 4.8, 2.9); }
        if (!f.diss && t >= 2.56) { f.diss = true; ph.cry(); }
        if (f.diss) { const k = clamp((t - 2.56) / 0.42, 0, 1); ph.setDissolve(k); if (k >= 1 && ph.active) ph.stop(); }
      }
      // ---- 三段莲步 ----
      const stopT = [0.30, 0.90, 1.48], si = f.stop || 0;
      if (si < 3 && t >= stopT[si]) {
        f.stop = si + 1;
        const from = { x: p.x, z: p.z }, dest = stops[si] || from;
        this.spawnAfterimage(0.5, 0.66, 0xb0392a, from.x, from.z, p.facing, 0);
        this.fx.smoke(from.x, 1.0, from.z, 3, 1.0, PAL.redDeep, 0.24);
        const dx = dest.x - from.x, dz = dest.z - from.z, dl = Math.hypot(dx, dz) || 1, ang = Math.atan2(dx, dz);
        // 红绸连缀：两绽之间的细长赤练 + 飘散花瓣
        this.fx.slash({ x: (from.x + dest.x) / 2, y: 0.95, z: (from.z + dest.z) / 2, angle: ang, radius: dl * 0.62, arc: 0.66, inner: 0.86, dur: 0.6, revealTime: 0.06, color: PAL.red, opacity: 0.78 });
        this.fx.slash({ x: (from.x + dest.x) / 2, y: 1.5, z: (from.z + dest.z) / 2, angle: ang, radius: dl * 0.56, arc: 0.52, inner: 0.9, dur: 0.5, revealTime: 0.07, color: PAL.redBright, flip: true, opacity: 0.6 });
        for (let i = 0; i < 12; i++) { const k = (i + 0.5) / 12; this.fx.particles.spawn({ x: lerp(from.x, dest.x, k) + rand(-0.3, 0.3), y: rand(0.5, 2.0), z: lerp(from.z, dest.z, k) + rand(-0.3, 0.3), vx: rand(-1.2, 1.2), vy: rand(0.4, 1.7), vz: rand(-1.2, 1.2), life: rand(0.4, 0.85), size: rand(0.35, 0.9), color: Math.random() < 0.55 ? PAL.redBright : PAL.paperLight, alpha: 0.82, gravity: 2.4, drag: 1.8 }); }
        p.x = dest.x; p.z = dest.z; p.kx = 0; p.kz = 0;
        p.facing = Math.atan2(O.x - dest.x, O.z - dest.z) * 0.45 + ang * 0.55; p.targetFacing = p.facing;
        this.spawnAfterimage(0.32, 0.5, 0xb0392a, p.x, p.z, p.facing, 0);
        this.audio.lotusBloom(si + 1, { gain: 1.0 }); if (this.audio.ultHit) this.audio.ultHit('qingfeng', si);
        this.ultLotusStep(si, dest.x, dest.z, m);
        if (ph) ph.cry();
        this.camKick(0.05, 0, -0.4, -1.8, 0.6, 0.2);
      }
      if (!f.home && t >= 1.96) {
        f.home = true; this.spawnAfterimage(0.46, 0.6, 0xb0392a, p.x, p.z, p.facing, 0); this.fx.smoke(p.x, 1.0, p.z, 3, 1.0, PAL.redDeep, 0.24);
        const dx = O.x - p.x, dz = O.z - p.z, dl = Math.hypot(dx, dz) || 1, ang = Math.atan2(dx, dz);
        this.fx.slash({ x: (p.x + O.x) / 2, y: 1.0, z: (p.z + O.z) / 2, angle: ang, radius: dl * 0.62, arc: 0.6, inner: 0.86, dur: 0.42, revealTime: 0.05, color: PAL.red, opacity: 0.7 });
        p.x = O.x; p.z = O.z; p.kx = 0; p.kz = 0; p.facing = yaw;
        this.fx.lotus({ x: O.x, z: O.z, size: 2.2, dur: 0.9, openDur: 0.2, glow: 0.5, spin: 0.3 });
      }
      if (!f.final && t >= 2.16) { f.final = true; this.ultFinalQingfeng(O.x, O.z, m); }
      // ---- 姿态：三式莲舞（各 0.6s，起手 0.06s 闪身）→ 俯身蓄势 → 凌空展臂（不旋身）→ 落地 ----
      const a = p.ultAnim; a.spin = undefined; a.vx = 0; a.vz = 0; a.roll = 0; a.sx = 1; a.sy = 1; a.sz = 1;
      const set = (rX, rY, rZ, lX, lY, lZ, lean, twist, bob, roll, swZ, sx, sy, sz) => { a.rX = rX; a.rY = rY; a.rZ = rZ; a.lX = lX; a.lY = lY; a.lZ = lZ; a.lean = lean; a.twist = twist; a.bob = bob; a.roll = roll; a.swZ = swZ; a.sx = sx; a.sy = sy; a.sz = sz; };
      if (t < 0.30) { const k = easeOut(clamp(t / 0.24, 0, 1)); set(lerp(-0.38, -0.95, k), 0.85, 0.3, -0.42, 0.5, -0.72, 0.08, 0.1, 0.08, 0.02, 0.45 * k, 1, 1, 1); }
      else if (t < 1.96) {
        let idxS = 0; for (let i = 0; i < 3; i++) if (t >= stopT[i]) idxS = i;
        const dS = t - stopT[idxS], blink = dS < 0.07, e2 = easeOut(clamp(dS / 0.15, 0, 1));
        if (blink) set(-1.25, 0.95, 0.22, -0.55, 0.35, -1.0, 0.54, 0.3, 0.16, -0.08, 0.25, 1, 0.95, 1.05);
        else if (idxS === 0) set(-1.5, lerp(-1.15, -1.72, e2), 0.14, -1.1, 0.4, -1.2, 0.26, lerp(0.35, 0.68, e2), 0.2, 0.08, -0.3, 1.02, 1, 1.02);
        else if (idxS === 1) set(lerp(-2.25, -2.55, e2), lerp(0.2, 0.6, e2), 0.2, 0.45, 0.5, -1.0, -0.18, -0.58, 0.58, -0.08, 0.45, 0.98, 1.04, 1);
        else set(-1.1, -1.45, 0.3, -0.4, 0.2, -1.3, 0.42, 0.86, 0.12, 0.16, -0.25, 1.04, 0.95, 1.02);
      }
      else if (t < 2.16) { const k = easeOut(clamp((t - 1.96) / 0.18, 0, 1)); set(lerp(-1.2, -0.85, k), 0.6, 0.3, -0.9, 0.4, -0.5, lerp(0.2, 0.3, k), 0.1, -0.24 * k, 0.02, 0.2, 1 + 0.07 * k, 1 - 0.1 * k, 1.03); }
      else if (t < 2.7) { const r = t - 2.16, k = clamp(r / 0.5, 0, 1), sn = Math.sin(k * Math.PI), u = smooth(clamp((r - 0.5) / 0.2, 0, 1)); set(lerp(-2.55, -0.5, u), lerp(0.85, 0.3, u), 0.28, lerp(-2.3, -0.15, u), lerp(-0.55, 0.3, u), -0.6, lerp(-0.22, 0.12, u) * sn + 0.1 * (1 - sn), 0, 0.25 + 1.65 * sn, 0.04 * sn, 0.5 * (1 - u), 1, 1 + 0.06 * sn, 1); }
      else { const k = easeOut(clamp((t - 2.7) / 0.2, 0, 1)); set(-0.5, 0.3, 0.3, -0.15, 0.3, -0.45, 0.1, 0, 0, 0, 0.2 * (1 - k), 1, 1, 1); }
    },
    ultLotusStep(si, x, z, m) {
      const p = this.p, yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx, R = 4.8;
      const dir = si === 0 ? -1 : (si === 1 ? 1 : -1), spinDir = si % 2 ? -1 : 1;
      this.fx.lotus({ x, z, size: 3.1, dur: 1.35, openDur: 0.26, glow: 0.55, spin: 0.28 * spinDir + 0.05 * si, rot: rand(0, TAU) });
      // 三道斜向花瓣斩（交叉笔锋，一绽一势）
      for (let k = 0; k < 3; k++) {
        this.fx.slash({ x, y: 1.1 + k * 0.38, z, angle: yaw + dir * (0.5 + k * 0.52), radius: R * (0.94 - k * 0.1), arc: 2.2, inner: 0.36, dur: 0.34 + k * 0.03, revealTime: 0.06 + k * 0.01, color: k === 0 ? PAL.ink : (k === 1 ? PAL.red : PAL.redBright), opacity: k === 0 ? 0.95 : 0.84, flip: k % 2 === 1, tiltX: -0.25 - k * 0.22 });
      }
      this.fx.crack({ x, z, r: 2.2, dur: 1.4, arms: 7, color2: PAL.redBright });
      this.fx.impact({ x, y: 1.25, z, size: 2.8, color: PAL.red, dur: 0.24, alpha: 0.85 });
      this.fx.glyph({ char: '莲', x, z, size: 2.6, style: 'red', dur: 1.4, alpha: 0.62, rot: rand(-0.6, 0.6) });
      this.fx.particles.burst({ x, y: 0.8, z, count: 28, speed: [4, 12], size: [0.4, 1.2], life: [0.45, 0.95], color: [PAL.red, PAL.redBright, PAL.redDeep, PAL.paperLight, PAL.ink], up: 4, radius: 1.0, gravity: 4.5, drag: 1.7, angle: Math.atan2(fz * 0.4 + dir * fx, fx * 0.4 - dir * fz), cone: 1.4 });
      this.fx.splat(x, z, 2.2, si % 2 ? PAL.red : PAL.ink, 18);
      this.shake = Math.max(this.shake, 0.36); this.flash = Math.max(this.flash, 0.12);
      for (const e of this.enemies.slice()) {
        if (e.dead) continue; const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz); if (d - e.radius > R) continue;
        const crit = Math.random() < p.crit;
        this.damageEnemy(e, 24 * m * (crit ? p.critMul : 1), { dirX: dx / (d || 1), dirZ: dz / (d || 1), knock: 3.5, crit, source: 'lotus', launch: 1.8, final: false });
        if (!e.dead) { e.lotusMark = Math.min(3, (e.lotusMark || 0) + 1); e.lotusMarkT = 4.0; }
      }
    },
    ultFinalQingfeng(ox, oz, m) {
      const p = this.p, yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
      if (this.audio.ultFinale) this.audio.ultFinale('qingfeng'); else { this.audio.slam(1.2); this.audio.ultHit(); }
      this.showStamp('绽', true); this.flash = Math.max(this.flash, 0.56); this.shake = Math.max(this.shake, 1.2);
      this.queueHitstop(0.1, true); this.mergePunch(0.28, 0, -0.95, -7.5, 2.4, 0.9, 0.25);
      this.playUltSlash();
      const ph = this.fx.beasts ? this.fx.beasts.phoenix : null; if (ph) { ph.cry(); ph.cx = ox; ph.cz = oz; ph.setOrbit(4.2, 4.8, 2.9); }
      // 巨莲 + 四角小莲（离镜头更远，不遮画面）
      this.fx.lotus({ x: ox, z: oz, size: 5.0, dur: 2.3, openDur: 0.28, glow: 0.95, spin: 0.3 });
      for (let i = 0; i < 4; i++) { const a = yaw + (i - 1.5) * 0.72, d = rand(6.4, 8.0), q = this.clampToArena(ox + Math.sin(a) * d, oz + Math.cos(a) * d, 2.0); this.fx.lotus({ x: q.x, z: q.z, size: rand(1.8, 2.3), delay: 0.06 + i * 0.05, dur: 1.3, openDur: 0.2, glow: 0.55, spin: 0.4, rot: rand(0, TAU) }); }
      // 三道立斩（面朝前展开，不再是同心圆）
      this.fx.slash({ x: ox + fx * 0.8, y: 2.3, z: oz + fz * 0.8, angle: yaw, radius: 9.6, arc: 2.1, inner: 0.5, dur: 0.6, revealTime: 0.09, color: PAL.redBright, tiltX: -1.14, opacity: 0.93 });
      this.fx.slash({ x: ox + fx * 0.8, y: 1.9, z: oz + fz * 0.8, angle: yaw + 0.2, radius: 8.4, arc: 1.95, inner: 0.6, dur: 0.52, revealTime: 0.08, color: PAL.ink, tiltX: -1.02, flip: true, opacity: 0.88 });
      this.fx.slash({ x: ox + fx * 0.8, y: 2.9, z: oz + fz * 0.8, angle: yaw - 0.18, radius: 11.4, arc: 1.85, inner: 0.72, dur: 0.7, revealTime: 0.12, color: PAL.paperLight, tiltX: -1.2, opacity: 0.75 });
      this.fx.crack({ x: ox, z: oz, r: 4.2, dur: 2.4, arms: 10, color2: PAL.redBright });
      for (let k = 0; k < 2; k++) { const a = yaw + (k ? 0.72 : -0.72); this.fx.crack({ x: ox + Math.sin(a) * 3.8, z: oz + Math.cos(a) * 3.8, r: 2.2, dur: 2.0, arms: 6, color2: PAL.redBright }); }
      this.fx.shock({ x: ox, y: 1.2, z: oz, size: 3.4, grow: 2.4, dur: 0.28, color: PAL.paperLight, alpha: 0.9, squash: 0.48 });
      this.fx.impact({ x: ox, y: 1.7, z: oz, size: 5.0, color: PAL.red, dur: 0.38, alpha: 0.9 });
      this.fx.glyph({ char: '绽', x: ox + fx * 4.0, z: oz + fz * 4.0, size: 8.2, style: 'seal', dur: 4.0, alpha: 0.94, rot: -yaw + rand(-0.12, 0.12) });
      this.fx.glyph({ char: '莲', x: ox + rx * 4.8 + fx * 0.6, z: oz + rz * 4.8 + fz * 0.6, size: 5.2, style: 'red', dur: 3.2, alpha: 0.8, rot: rand(-0.4, 0.4) });
      for (let i = 0; i < 10; i++) { const a = yaw + rand(-1.0, 1.0), d = rand(3.0, 12.5); this.fx.splat(ox + Math.sin(a) * d, oz + Math.cos(a) * d, rand(1.3, 2.6), i % 3 === 0 ? PAL.ink : PAL.red, 26); }
      this.fx.splat(ox, oz, 4.2, PAL.red, 30);
      this.fx.particles.burst({ x: ox + fx * 1.2, y: 1.2, z: oz + fz * 1.2, count: 96, speed: [5, 20], size: [0.5, 1.9], life: [0.6, 1.35], color: [PAL.red, PAL.redBright, PAL.redDeep, PAL.paperLight, PAL.ink], up: 6.5, radius: 1.8, gravity: 5.0, drag: 1.4, angle: Math.atan2(fz, fx), cone: 2.6 });
      this.fx.paperSplash(ox + fx * 1.2, 1.8, oz + fz * 1.2, 22);
      // 引爆莲印：每层 +16 伤害并回 2 血（单次上限 30）
      let heal = 0, marked = 0;
      for (const e of this.enemies.slice()) {
        if (e.dead) continue; const dx = e.x - ox, dz = e.z - oz, d = Math.hypot(dx, dz); if (d - e.radius > 16) continue;
        const marks = e.lotusMark || 0, crit = Math.random() < Math.max(p.crit, 0.2);
        const dmg = (64 + 16 * marks) * m * (crit ? p.critMul : 1);
        this.damageEnemy(e, dmg, { dirX: dx / (d || 1), dirZ: dz / (d || 1), knock: 13, crit, source: 'ult', heavy: true, launch: 5.5 });
        if (marks > 0) {
          marked++; heal += marks * 2;
          this.fx.lotus({ x: e.x, z: e.z, size: 2.1, dur: 0.9, openDur: 0.16, glow: 0.8, spin: 0.5, rot: rand(0, TAU) });
          this.fx.cut({ x: e.x, y: 1.3 + (e.ey || 0), z: e.z, size: 2.6, dur: 0.2, color: PAL.red, color2: PAL.paperLight, angle: rand(0, TAU) });
          if (marked <= 4) this.floatChar('莲爆×' + marks, 'red', window.innerWidth * (0.3 + 0.12 * marked), window.innerHeight * (0.3 + rand(-0.05, 0.05)), 46);
        }
        e.lotusMark = 0; e.lotusMarkT = 0;
      }
      if (heal > 0 && p.hp > 0) { const hv = Math.min(30, heal); p.hp = Math.min(p.maxHp, p.hp + hv); this.floatText(p.x, 3.6, p.z, '+' + hv, 'heal'); this.fx.particles.burst({ x: p.x, y: 1.4, z: p.z, count: 18, speed: [2, 6], size: [0.4, 1.0], life: [0.5, 0.9], color: [PAL.redBright, PAL.paperLight, PAL.red], up: 3, radius: 0.6, gravity: 2 }); }
      this.clearProjectilesAround(ox, oz, 40);
    },
// —— 铁笔 · 崩天墨柱：拖刀蓄势 → 开山一挑 → 三跃三踏（侧移镜头 + 成列墨柱与地裂 + 墨马横贯）→ 登天悬停（不空翻）→ 崩天重砸 ——
    startUltTiebi() {
      const p = this.p; const yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), ox = p.x, oz = p.z;
      this.audio.ult('tiebi');
      this.playUltCine('崩天墨柱', '崩', '三跃三踏定乾坤，一柱擎天镇山河。', false);
      this.flash = 0.28; this.shake = Math.max(this.shake, 0.42);
      this.ultCut(this.ultCam, 4.9, 44, 0.12, 1.25, 0.7, 0.03, -0.28);
      p.ultSlow = 0.24;
      // （大招台词改由电影标题卡 playUltCine 呈现，不再叠加底部对白）
      this.fx.crack({ x: ox, z: oz, r: 2.8, dur: 2.8, arms: 9 });
      this.fx.smoke(ox, 0.6, oz, 4, 1.1, PAL.inkMid, 0.26);
      this.fx.particles.burst({ x: ox, y: 0.4, z: oz, count: 18, speed: [1, 4], size: [0.5, 1.2], life: [0.3, 0.6], color: [PAL.ink, PAL.inkMid, PAL.red], up: 6, radius: 1.4, gravity: 10 });
      this.fx.splat(ox, oz, 2.6, PAL.ink, 24);
      this.audio.heavySwing(); this.audio.earthquake(0.42);
    },
    spawnUltHorse(side, cx, cz) {
      if (!this.fx.beasts) return;
      const yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
      const sx = cx + rx * side * 13 - fx * 1.5, sz = cz + rz * side * 13 - fz * 1.5;
      const tx = cx - rx * side * 13 + fx * 1.5, tz = cz - rz * side * 13 + fz * 1.5;
      const dx = tx - sx, dz = tz - sz, dl = Math.hypot(dx, dz) || 1, hyaw = Math.atan2(dx, dz), speed = 25;
      const h = this.fx.beasts.horses.spawn({ x: sx, z: sz, yaw: hyaw, speed, dur: dl / speed + 0.22, scale: 1.14 });
      h._hs = new Set();
      if (!this._ultHorses) this._ultHorses = [];
      this._ultHorses.push(h);
      this.fx.splat(sx, sz, 2.0, PAL.ink, 12);
      this.fx.particles.burst({ x: sx, y: 0.5, z: sz, count: 14, speed: [3, 9], size: [0.5, 1.4], life: [0.3, 0.6], color: [PAL.ink, PAL.inkMid], up: 4, radius: 1.0, gravity: 10 });
      if (this.audio.gallop) this.audio.gallop();
    },
    updateUltTiebi(dt, t) {
      const p = this.p, f = p.ultFlags, m = this.ultMul(), uc = this.ultCam, O = p.ultOrigin;
      const yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
      const fcx = O.x + fx * 4.4, fcz = O.z + fz * 4.4;
      // ---- 机位：侧前低机位蓄势 → 横移跟拍（非公转）→ 登天仰拍 → 落势拉远 ----
      if (t < 0.58) { const k = clamp(t / 0.56, 0, 1); uc.dist = lerp(4.9, 5.4, k); uc.fov = lerp(44, 46, k); uc.pitch = 0.12; uc.side = lerp(1.25, 0.9, k); uc.yOff = 0.7; uc.tilt = 0.03; uc.yawOff = -0.28; uc.lag = 7; uc.focusK = 12; }
      else if (!f.cut2) { f.cut2 = true; this.ultCut(uc, 6.8, 48, 0.2, 1.15, 0.45, 0.02, -0.18); }
      else if (t < 2.44) { const k = smooth(clamp((t - 0.58) / 1.86, 0, 1)); uc.dist = lerp(6.8, 7.5, k); uc.fov = lerp(48, 52, k); uc.pitch = lerp(0.2, 0.33, k); uc.side = Math.sin((t - 0.58) * 3.1) * 1.15; uc.yOff = 0.42; uc.tilt = Math.sin(t * 2.7) * 0.02; uc.yawOff = -0.18; uc.lag = 4.5; uc.focusK = 10; }
      else if (!f.cut3) { f.cut3 = true; this.ultCut(uc, 7.4, 55, 0.03, -1.35, 1.15, -0.03, 0, 0.8); }
      else if (t < 2.82) { const k = smooth(clamp((t - 2.44) / 0.38, 0, 1)); uc.dist = lerp(7.4, 7.0, k); uc.fov = 55; uc.pitch = 0.03; uc.side = -1.35; uc.yOff = 1.15; uc.tilt = -0.03; uc.yawOff = 0; uc.fwd = 0.8; uc.lag = 8; uc.focusK = 12; }
      else if (t < 2.92) { const k = clamp((t - 2.82) / 0.1, 0, 1); uc.dist = lerp(7.0, 7.6, k); uc.fov = 55; uc.pitch = lerp(0.03, 0.26, k); uc.side = lerp(-1.35, -0.5, k); uc.yOff = lerp(1.15, 0.5, k); uc.tilt = -0.03 * (1 - k); uc.yawOff = 0; uc.fwd = 0.8; uc.lag = 14; uc.focusK = 12; }
      else { const k = smooth(clamp((t - 2.92) / 0.2, 0, 1)); uc.dist = lerp(7.6, 10.2, k); uc.fov = lerp(57, 58, k); uc.pitch = lerp(0.26, 0.48, k); uc.side = lerp(-0.5, 0, k); uc.yOff = lerp(0.5, 0.3, k); uc.tilt = 0.02 * (1 - k); uc.yawOff = 0; uc.lag = 9; uc.focusK = 12; }
      p.ultSlow = t < 0.58 ? 0.24 : (t < 2.44 ? 0.22 : (t < 2.92 ? 0.06 : 0.34));
      // ---- 开山一挑 ----
      if (!f.cleave && t >= 0.60) { f.cleave = true; this.ultCleaveTiebi(m); }
      // ---- 三跃三踏 ----
      const leaps = [{ t0: 0.94, t1: 1.12, R: 5.2, dmg: 26 }, { t0: 1.40, t1: 1.58, R: 5.2, dmg: 28 }, { t0: 1.84, t1: 2.02, R: 5.4, dmg: 30 }];
      for (let i = 0; i < leaps.length; i++) {
        const L = leaps[i], key = 'l' + i, keyS = 's' + i;
        if (!f[key] && t >= L.t0) {
          f[key] = true;
          let tx = O.x + fx * (4.6 + i * 1.3), tz = O.z + fz * (4.6 + i * 1.3);
          const cands = this.ultTargets(2, 16, i === 0 ? O.x : p.x, i === 0 ? O.z : p.z);
          if (cands.length) { let ax = 0, az = 0; cands.forEach(e => { ax += e.x; az += e.z; }); tx = ax / cands.length; tz = az / cands.length; }
          const q = this.clampToArena(tx, tz, 2.2);
          p.ultLeap = { i, t0: L.t0, t1: L.t1, fromX: p.x, fromZ: p.z, toX: q.x, toZ: q.z, R: L.R, dmg: L.dmg, mega: false, done: false };
        }
        if (f[key] && !f[keyS] && t >= L.t1) {
          f[keyS] = true; const lp = p.ultLeap; if (lp && lp.i === i) lp.done = true;
          const qx = lp ? lp.toX : p.x, qz = lp ? lp.toZ : p.z;
          p.x = qx; p.z = qz; p.kx = 0; p.kz = 0;
          this.ultQuake(qx, qz, L.R, L.dmg * m, false, i);
          if (i === 0) this.spawnUltHorse(1, fcx, fcz);
        }
        if (f[key] && !f[keyS] && p.ultLeap && p.ultLeap.i === i) {
          const k = clamp((t - L.t0) / (L.t1 - L.t0), 0, 1), e = smooth(k);
          p.x = lerp(p.ultLeap.fromX, p.ultLeap.toX, e); p.z = lerp(p.ultLeap.fromZ, p.ultLeap.toZ, e);
        }
      }
      // 墨马踏阵：每次踏地后一匹横贯阵前（直线冲撞）
      if (!f.h1 && t >= 1.60) { f.h1 = true; this.spawnUltHorse(-1, fcx, fcz); }
      if (!f.h2 && t >= 2.04) { f.h2 = true; this.spawnUltHorse(1, fcx, fcz); }
      // ---- 登天：起跳（2.44）→ 悬停（2.68–2.82）→ 俯冲（2.82）→ 崩天落（2.92） ----
      if (!f.mega && t >= 2.44) {
        f.mega = true;
        const cands = this.ultTargets(4, 16, p.x, p.z); let tx = O.x + fx * 3.4, tz = O.z + fz * 3.4;
        if (cands.length) { let ax = 0, az = 0; cands.forEach(e => { ax += e.x; az += e.z; }); tx = ax / cands.length; tz = az / cands.length; }
        const q = this.clampToArena(tx, tz, 2.0);
        p.ultLeap = { i: 3, t0: 2.44, t1: 2.92, fromX: p.x, fromZ: p.z, toX: q.x, toZ: q.z, R: 10, dmg: 88, mega: true, done: false };
        if (this.audio.leap) this.audio.leap(1.7);
        this.audio.heavySwing();
      }
      if (f.mega && p.ultLeap && p.ultLeap.mega) {
        const lp = p.ultLeap;
        if (t < 2.68) { const k = easeOut(clamp((t - 2.44) / 0.24, 0, 1)); p.x = lerp(lp.fromX, lp.toX, k); p.z = lerp(lp.fromZ, lp.toZ, k); }
        if (!lp.done && t >= 2.92) {
          lp.done = true; p.x = lp.toX; p.z = lp.toZ; p.kx = 0; p.kz = 0;
          this.ultQuake(lp.toX, lp.toZ, lp.R, lp.dmg * m, true, 3);
          this.spawnUltHorse(1, lp.toX, lp.toZ); this.spawnUltHorse(-1, lp.toX, lp.toZ);
          if (this.audio.ultFinale) this.audio.ultFinale('tiebi');
          this.playUltSlash();
          this.floatChar(p.ultTitle + ' · 碎', 'red', window.innerWidth * 0.5, window.innerHeight * 0.22, 64);
        }
      }
      // 墨马冲撞判定
      if (this._ultHorses && this._ultHorses.length) {
        for (const h of this._ultHorses) {
          if (!h.active || !h._hs) continue;
          for (const e of this.enemies.slice()) {
            if (e.dead || h._hs.has(e)) continue;
            const dx = e.x - h.x, dz = e.z - h.z, d = Math.hypot(dx, dz);
            if (d < 2.1 + e.radius * 0.4) {
              h._hs.add(e);
              this.damageEnemy(e, 20 * m, { dirX: Math.sin(h.yaw), dirZ: Math.cos(h.yaw), knock: 11, crit: false, source: 'ult', launch: 4.8 });
              this.fx.impact({ x: e.x, y: 1.2, z: e.z, size: 2.2, color: PAL.ink, dur: 0.22 });
              this.fx.cut({ x: e.x, y: 1.3, z: e.z, size: 2.0, dur: 0.16, color: PAL.ink, color2: PAL.paperLight, angle: h.yaw });
              this.audio.hit(true, { heavy: true });
            }
          }
        }
      }
      // ---- 姿态：沉身拖刀 → 开山挑斩 → 三跃（不空翻）→ 登天悬停 → 俯冲砸落 → 落地深蹲收势 ----
      const a = p.ultAnim; a.spin = undefined; a.vx = 0; a.vz = 0; a.roll = 0;
      const set = (bob, lean, rX, rY, rZ, lX, lY, lZ, twist, sy, sx, sz, swZ, roll) => { a.bob = bob; a.lean = lean; a.rX = rX; a.rY = rY; a.rZ = rZ; a.lX = lX; a.lY = lY; a.lZ = lZ; a.twist = twist; a.sy = sy; a.sx = sx; a.sz = sz; a.swZ = swZ; a.roll = roll || 0; };
      const lp = p.ultLeap;
      if (lp && lp.mega && !lp.done) {
        if (t < 2.68) { const k = easeOut(clamp((t - 2.44) / 0.24, 0, 1)); set(lerp(-0.18, 3.0, k), lerp(0.3, -0.18, k), -3.05, 0.05, 0.1, -2.6, 0.45, -0.4, 0.12 * (1 - k), 1 + 0.1 * k, 1 - 0.04 * k, 1.03, 0.3); }
        else if (t < 2.82) { const k = clamp((t - 2.68) / 0.14, 0, 1); set(3.05 + 0.08 * Math.sin(k * Math.PI), -0.24 + 0.1 * k, -3.12, 0.04, 0.1, -2.78, 0.4, -0.38, 0, 1.1, 0.96, 1.04, 0.35); }
        else { const k = clamp((t - 2.82) / 0.1, 0, 1); set(lerp(3.05, 0.02, k * k), lerp(0.05, 0.64, k), lerp(-3.0, -0.7, k), 0.05, 0.2, lerp(-2.6, 0.1, k), 0.4, -0.35, 0, lerp(1.06, 0.83, k), lerp(0.97, 1.14, k), 1.02, 0.1 * (1 - k)); }
      }
      else if (lp && !lp.mega && !lp.done && t >= lp.t0 && t < lp.t1) { const k = clamp((t - lp.t0) / (lp.t1 - lp.t0), 0, 1); set(0.2 + 1.55 * Math.sin(k * Math.PI), lerp(0.28, -0.26, smooth(clamp(k / 0.6, 0, 1))), -3.05, 0.05, 0.12, -2.5, 0.45, -0.4, 0.12 * (1 - k), 1 + 0.09 * Math.sin(k * Math.PI), 1 - 0.03 * Math.sin(k * Math.PI), 1.03, 0.3); }
      else if (t < 0.58) { const k = smooth(clamp(t / 0.54, 0, 1)); set(-0.34 * k, 0.34 * k, lerp(-0.24, 0.55, k), 0.5 * k, 0.38, lerp(-0.42, -1.05, k), 0.5, -0.3, 0.4 * k, 1 - 0.14 * k, 1 + 0.1 * k, 1.03, 0); }
      else if (t < 0.9) { const k = easeOut(clamp((t - 0.58) / 0.1, 0, 1)); set(lerp(-0.34, 0.46, k), lerp(0.34, -0.34, k), lerp(0.55, -3.02, k), lerp(0.5, 0.1, k), 0.12, lerp(-1.05, -2.35, k), 0.5, -0.4, lerp(0.4, -0.2, k), lerp(0.86, 1.1, k), lerp(1.1, 0.96, k), 1.02, 0.25 * k); }
      else {
        let landT = -9; if (f.s0) landT = 1.12; if (f.s1) landT = 1.58; if (f.s2) landT = 2.02; if (f.mega && lp && lp.done) landT = 2.92;
        const r = t - landT, u = smooth(clamp(r / 0.2, 0, 1)), rec = smooth(clamp((t - 3.0) / 0.16, 0, 1));
        set(lerp(-0.34, 0.02, u) * (1 - 0.6 * rec), lerp(0.58, 0.16, u), lerp(-0.52, -0.3, u), 0.08, 0.3, lerp(0.15, -0.42, u), 0.5, -0.36, lerp(-0.22, 0, u), lerp(0.82, 1, u), lerp(1.14, 1, u), 1, 0);
      }
    },
    ultCleaveTiebi(m) {
      const p = this.p, yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), R = 8.2, half = 1.1;
      this.audio.slashBig(); this.audio.heavySwing();
      this.queueHitstop(0.05, true); this.camKick(0.17, 0, -1.0, -5.2, 1.5, 0.5, 0.14);
      this.shake = Math.max(this.shake, 0.9); this.flash = Math.max(this.flash, 0.12);
      // 立起的弯月巨挑（面朝前，非同心圆）
      this.fx.slash({ x: p.x + fx * 1.2, y: 2.0, z: p.z + fz * 1.2, angle: p.facing, radius: 8.8, arc: 2.0, inner: 0.42, dur: 0.44, revealTime: 0.07, color: PAL.ink, tiltX: -1.14, opacity: 0.96 });
      this.fx.slash({ x: p.x + fx * 1.4, y: 1.7, z: p.z + fz * 1.4, angle: p.facing + 0.06, radius: 7.4, arc: 1.8, inner: 0.56, dur: 0.38, revealTime: 0.06, color: PAL.red, tiltX: -1.02, flip: true, opacity: 0.82 });
      this.fx.shock({ x: p.x + fx * 1.6, y: 1.2, z: p.z + fz * 1.6, size: 2.4, grow: 2.2, dur: 0.24, color: PAL.paperLight, alpha: 0.85, squash: 0.58 });
      this.fx.crack({ x: p.x + fx * 2.0, z: p.z + fz * 2.0, r: 2.4, dur: 1.6, arms: 7 });
      this.fx.particles.burst({ x: p.x + fx * 2.6, y: 1.0, z: p.z + fz * 2.6, count: 26, speed: [5, 14], size: [0.5, 1.5], life: [0.35, 0.75], color: [PAL.ink, PAL.inkMid, PAL.red, PAL.paper], up: 7, radius: 1.4, gravity: 12, angle: Math.atan2(fz, fx), cone: 1.4 });
      for (const e of this.enemies.slice()) {
        if (e.dead) continue; const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz); if (d > R + e.radius) continue;
        const dot = (dx * fx + dz * fz) / (d || 1); if (d > 2.2 && Math.acos(clamp(dot, -1, 1)) > half + Math.atan2(e.radius, Math.max(d, 0.5))) continue;
        const crit = Math.random() < p.crit;
        this.damageEnemy(e, 22 * m * (crit ? p.critMul : 1), { dirX: fx, dirZ: fz, knock: 5, crit, source: 'slam', heavy: true, launch: 8.2 });
      }
      this.clearProjectilesInArc(p.x, p.z, { x: fx, z: fz }, R, half, false);
    },
    ultQuake(x, z, R, dmg, mega, idx) {
      const p = this.p, yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
      this.audio.slam(mega ? 1.5 : 1.0); this.audio.earthquake(mega ? 1.35 : 0.66); this.audio.pillarSpawn(idx || 0, { gain: mega ? 0.6 : 0.85 });
      if (mega) { this.queueHitstop(0.14, true); this.mergePunch(0.3, 0, -1, -8.2, 2.6, 1.0, 0.4); this.flash = Math.max(this.flash, 0.8); this.shake = Math.max(this.shake, 1.7); this.showStamp('崩', false); }
      else { this.queueHitstop(0.045, true); this.mergePunch(0.17, 0, -1, -5.0, 1.4, 0.5, 0.1); this.flash = Math.max(this.flash, 0.12); this.shake = Math.max(this.shake, 0.95); }
      // 地裂（定向成列）
      this.fx.crack({ x, z, r: mega ? 5.6 : R * 0.6, dur: mega ? 2.9 : 1.7, arms: mega ? 12 : 7, color2: mega ? PAL.redBright : PAL.paperLight });
      if (mega) { for (let k = 0; k < 4; k++) { const a = yaw + k * Math.PI / 2 + 0.42; this.fx.crack({ x: x + Math.sin(a) * 4.0, z: z + Math.cos(a) * 4.0, r: 3.0, dur: 2.4, arms: 5, rot: rand(0, TAU), color2: PAL.redBright }); } }
      else { this.fx.crack({ x: x + fx * 2.4, z: z + fz * 2.4, r: R * 0.42, dur: 1.5, arms: 6, color2: PAL.paperLight }); }
      // 贴地冲击与立斩（取代同心正圆）
      this.fx.shock({ x, y: 0.7, z, size: mega ? 4.0 : 2.3, grow: 2.2, dur: mega ? 0.3 : 0.22, color: PAL.paperLight, alpha: 0.88, squash: mega ? 0.4 : 0.48 });
      this.fx.slash({ x, y: 0.6, z, angle: yaw + Math.PI / 2, radius: R * 0.96, arc: 1.5, inner: 0.74, dur: mega ? 0.44 : 0.34, revealTime: 0.06, color: PAL.ink, opacity: 0.78, tiltX: 0 });
      this.fx.slash({ x: x + fx * 0.5, y: 1.6, z: z + fz * 0.5, angle: yaw, radius: R * 0.78, arc: 1.8, inner: 0.5, dur: mega ? 0.46 : 0.36, revealTime: 0.07, color: PAL.redDeep, opacity: 0.72, tiltX: -1.08, flip: true });
      this.fx.impact({ x, y: 1.4, z, size: mega ? 5.2 : 3.0, color: PAL.ink, dur: mega ? 0.4 : 0.26 });
      // 墨柱成阵：向前成列破土
      if (mega) {
        this.fx.pillar({ x, z, h: 17.5, w: 2.5, dur: 0.96, delay: 0, color: PAL.ink, lean: 0.22 });
        this.fx.pillar({ x, z, h: 13.0, w: 1.5, dur: 0.82, delay: 0.05, color: PAL.redDeep, lean: 0.4 });
        for (let i = 0; i < 7; i++) { const d = 4.2 + i * 2.2; this.fx.pillar({ x: x + fx * d + rx * (i % 2 ? 1.5 : -1.5), z: z + fz * d + rz * (i % 2 ? 1.5 : -1.5), h: rand(9.5, 13.5) * (1 - i * 0.07), w: rand(0.85, 1.35), dur: rand(0.55, 0.8), delay: 0.03 + i * 0.045, color: i % 3 === 0 ? PAL.redDeep : PAL.ink, lean: 0.62 }); }
        for (let i = 0; i < 3; i++) { const d = 5.2 + i * 2.4; this.fx.pillar({ x: x - fx * d + rx * (i - 1) * 3.2, z: z - fz * d + rz * (i - 1) * 3.2, h: rand(6.5, 9.5), w: rand(0.8, 1.2), dur: rand(0.5, 0.7), delay: 0.04 + i * 0.05, color: i === 0 ? PAL.redDeep : PAL.ink2, lean: 0.7 }); }
        this.fx.glyph({ char: '崩', x: x + fx * 4.4, z: z + fz * 4.4, size: 8.8, style: 'seal', dur: 4.0, alpha: 0.94, rot: -yaw + rand(-0.12, 0.12) });
        this.fx.glyph({ char: '岳', x: x - fx * 2.6 + rx * 4.6, z: z - fz * 2.6 + rz * 4.6, size: 5.8, style: 'sealChar', dur: 3.2, alpha: 0.84, rot: rand(-0.4, 0.4) });
        for (let k = 0; k < 3; k++) { const ang = yaw + (k - 1) * 0.5; this.fx.wave({ x: x + Math.sin(ang) * 1.4, z: z + Math.cos(ang) * 1.4, y: 1.0, angle: ang, radius: 3.4, arc: 2.2, inner: 0.34, speed: 24, dur: 0.72, dmg: 24 * this.ultMul(), knock: 8, color: PAL.ink, color2: PAL.redDeep }); }
        this.fx.paperSplash(x, 1.8, z, 24);
      } else {
        // 主柱破土于落点前方（不再竖在镜头与角色之间挡住人物），三支副柱成排前推
        this.fx.pillar({ x: x + fx * 2.4, z: z + fz * 2.4, h: 7.2, w: 1.15, dur: 0.46, color: PAL.ink, lean: 0.5 });
        for (let k = 0; k < 3; k++) { const d = 3.6 + k * 2.0, lat = (k - 1) * 2.8; this.fx.pillar({ x: x + fx * d + rx * lat, z: z + fz * d + rz * lat, h: rand(4.0, 6.4), w: rand(0.6, 0.9), dur: rand(0.34, 0.44), delay: 0.03 + k * 0.035, color: k === 1 ? PAL.redDeep : PAL.ink, lean: 0.8 }); }
      }
      for (let i = 0; i < (mega ? 10 : 4); i++) { const a = rand(-1.0, 1.0), d = rand(1.6, R * 0.9); this.fx.splat(x + Math.sin(yaw + a) * d, z + Math.cos(yaw + a) * d, rand(0.9, mega ? 3.0 : 1.6), i % 3 === 0 ? PAL.red : PAL.ink, 22); }
      this.fx.splat(x, z, mega ? 4.4 : 2.6, PAL.ink, 26);
      this.fx.particles.burst({ x, y: 0.7, z, count: mega ? 62 : 22, speed: [4, mega ? 21 : 12], size: [0.5, mega ? 2.2 : 1.4], life: [0.45, mega ? 1.2 : 0.8], color: [PAL.ink, PAL.inkMid, PAL.paper, PAL.red], up: mega ? 6 : 4, radius: 1.4, gravity: 12, angle: Math.atan2(fz, fx), cone: mega ? 2.8 : 2.0 });
      this.fx.smoke(x, 0.9, z, mega ? 5 : 2, mega ? 1.6 : 1.0, PAL.inkMid, mega ? 0.28 : 0.2);
      for (const e of this.enemies.slice()) {
        if (e.dead) continue; const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz); if (d - e.radius > R) continue;
        const crit = Math.random() < p.crit, nx = dx / (d || 1), nz = dz / (d || 1);
        this.damageEnemy(e, dmg * (crit ? p.critMul : 1), { dirX: nx, dirZ: nz, knock: mega ? 16 : 11, crit, source: mega ? 'ult' : 'slam', heavy: true, launch: mega ? 7.2 : 4.8 });
      }
      this.clearProjectilesAround(x, z, R + 0.5);
    },
// ================= 大招计时与收尾 =================
    updateUlt(dt) {
      const p = this.p, hid = p.ultHero || this.hero.id;
      // 冲击帧：冻结大招时间轴（镜头顿挫 / 后期 / 特效仍以半速流动），让每一次落点都"定住"一拍
      if (this.hitstop > 0.001) return;
      p.ult -= dt; p.ultT += dt; const t = p.ultT;
      if (this._cineShown && t > 2.3) { this._cineShown = false; const ce = $('ult-cine'); if (ce) ce.classList.remove('on', 'flip'); }
      if (hid === 'qingfeng') this.updateUltQingfeng(dt, t);
      else if (hid === 'tiebi') this.updateUltTiebi(dt, t);
      else this.updateUltWuming(dt, t);
      if (p.ult <= 0) {
        p.ult = 0; p.ultAnim = null; this.ultCam = null; p.ultLeap = null; p.ultStops = null; document.body.classList.remove('ult-on'); this._cineShown = false; { const ce = $('ult-cine'); if (ce) ce.classList.remove('on', 'flip'); }
        this.pm.visual.rotation.set(0, 0, 0); this.pm.visual.position.set(0, 0, 0);
        if (this.fx.beasts) this.fx.beasts.stop();
        if (this.fx.dragon) this.fx.dragon.stop();
        if (this.bladeTrail) this.bladeTrail.reset();
        this._ultHorses = null; p.heavy = null;
        if (this.pendingBoons > 0 && this.state === 'playing' && !p.dead) this.openBoon();
      }
    },

    playUltOverlay(ch) {
      let el = $('ult-enso');
      if (!el) { el = document.createElement('div'); el.id = 'ult-enso'; $('ui').appendChild(el); }
      el.innerHTML = `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        <path class="enso e1" d="M 800 96 C 1120 82 1372 300 1360 520 C 1348 742 1086 838 800 812 C 500 786 282 632 270 440 C 258 252 470 108 742 108 C 960 108 1180 226 1236 430" />
        <path class="enso e2" d="M 836 168 C 1070 168 1256 310 1264 506 C 1272 680 1080 770 844 752 C 640 736 470 620 452 462 C 438 326 562 206 744 196" />
        <path class="enso e3" d="M 160 710 C 420 652 640 700 820 676 C 1020 650 1250 610 1470 660" />
        <text x="800" y="592" text-anchor="middle" class="enso-char">${ch || '墨'}</text>
      </svg>`;
      el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
      clearTimeout(this._ensoTO); this._ensoTO = setTimeout(() => { el.classList.remove('show'); }, 1750);
    },
  });
})();