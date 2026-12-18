/* 墨江湖 · 战斗（下）：逐帧动作 / 镜头相对移动 / 残影 / 伤害与掉落 / 心法与结算 */
(function () {
  const PAL = InkFX.PAL, D = GameData;
  const { TAU, clamp, lerp, smooth, easeOut, rand, lerpAngle, cn } = GameUtils;
  const $ = (id) => document.getElementById(id);
  const HERO_TIPS = { wuming: new THREE.Vector3(0, -1.66, 0), qingfeng: new THREE.Vector3(0, -1.72, 0), tiebi: new THREE.Vector3(0, -1.86, 0) };
  const _tipV = new THREE.Vector3();

// ============ 手感总线（InkFeel）：顿帧 / 镜头顿挫 / 击退 / 受击后仰 / 见切 ============
  window.InkFeel = {
    HERO: { wuming: { kick: 1.0, hs: 1.0 }, qingfeng: { kick: 0.85, hs: 0.92 }, tiebi: { kick: 1.22, hs: 1.10 } },
    KB: { wolf: 1.0, spider: 1.35, crow: 1.25, puppet: 0.95, archer: 1.25, assassin: 1.05, guard: 0.55, brute: 0.32 },
    KB_DAMP: { wolf: 5.5, spider: 5.2, crow: 5.0, puppet: 6.0, archer: 5.8, assassin: 5.5, guard: 12, brute: 9.5 },
    LB: { wolf: 1.0, spider: 1.15, crow: 1.0, puppet: 0.95, archer: 1.0, assassin: 0.95, brute: 0, guard: 0 },
    STAGGER: { wolf: 0.30, puppet: 0.32, spider: 0.36, archer: 0.36, assassin: 0.32, crow: 0.42 },
  };

  Object.assign(Game.prototype, {
    resetFeel() {
      this.hitstop = 0; this._hsWin = 0; this._hsSpent = 0;
      this.camPunch = this.camPunch || { amp: 0, sx: 0, sy: -0.65, t: 0, decay: 22 };
      this.camPunch.amp = 0; this.camPunch.t = 0;
      this.camFovJ = this.camFovJ || { amp: 0, t: 0 }; this.camFovJ.amp = 0; this.camFovJ.t = 0;
      this.camRollJ = this.camRollJ || { amp: 0, t: 0 }; this.camRollJ.amp = 0; this.camRollJ.t = 0;
      this.impactFx = 0; this._pendHit = 0; this._pendHitForce = false; this._pendHitN = 0; this._pendKills = 0;
      this._pendAmp = 0; this._pendSX = 0; this._pendSY = 0; this._pendFov = 0; this._pendRoll = 0; this._pendImpact = 0; this._pendFlash = 0;
      this._lastMultiT = -9; this._lastFlashT = -9; this.killChain = 0; this.killChainT = -9;
      this.prefersReducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    },
    clearPending() {
      this._pendHit = 0; this._pendHitForce = false; this._pendHitN = 0; this._pendKills = 0;
      this._pendAmp = 0; this._pendSX = 0; this._pendSY = 0; this._pendFov = 0; this._pendRoll = 0; this._pendImpact = 0; this._pendFlash = 0;
    },
    juiceLite() { return this.isTouch || this.renderScale < 0.72; },
    queueHitstop(sec, force) {
      if (!(sec > 0)) return;
      if (force) { this._pendHitForce = true; this._pendHit = Math.max(this._pendHit, sec); }
      else { this._pendHit = Math.max(this._pendHit, sec); this._pendHitN++; }
    },
    mergePunch(amp, sx, sy, fovDeg, rollDeg, impact, flash) {
      if (amp > this._pendAmp) this._pendAmp = amp;
      this._pendSX += (sx || 0) * amp; this._pendSY += (sy || 0) * amp;
      if (fovDeg !== undefined && fovDeg !== null && fovDeg < this._pendFov) this._pendFov = fovDeg;
      if (rollDeg !== undefined && rollDeg !== null && Math.abs(rollDeg) > Math.abs(this._pendRoll)) this._pendRoll = rollDeg;
      if (impact !== undefined && impact !== null && impact > this._pendImpact) this._pendImpact = impact;
      if (flash !== undefined && flash !== null && flash > this._pendFlash) this._pendFlash = flash;
    },
    camKick(amp, sx, sy, fovDeg, rollDeg, impact) {
      if (!this.camPunch) return;
      if (this.p && this.p.ult > 0) amp *= 0.6;
      const pk = this.camPunch, rem = pk.amp * Math.exp(-pk.decay * pk.t);
      if (amp >= rem) { pk.amp = amp; pk.sx = sx || 0; pk.sy = sy !== undefined ? sy : -0.65; pk.t = 0; pk.decay = 26 - Math.min(10, amp * 30); }
      if (fovDeg) { const pj = this.camFovJ, remF = pj.amp * Math.exp(-14 * pj.t); pj.amp = clamp(remF + fovDeg, -11, 6); pj.t = 0; }
      if (rollDeg) { const rj = this.camRollJ, remR = rj.amp * Math.exp(-18 * rj.t), nr = rollDeg * Math.PI / 180; if (Math.abs(nr) >= Math.abs(remR)) { rj.amp = nr; rj.t = 0; } }
      if (impact) this.impactFx = Math.min(1, Math.max(this.impactFx || 0, impact));
    },
    addSlowmo(dur, factor) {
      const active = this.slowmoT > 0;
      this.slowmoT = Math.max(this.slowmoT, dur);
      this.slowmoFactor = active ? Math.min(this.slowmoFactor || 1, factor) : factor;
    },
    hitDirToScreen(dirX, dirZ) { const y = this.cam.yaw; return dirX * (-Math.cos(y)) + dirZ * Math.sin(y); },
    flushFeel() {
      const p = this.p;
      if (this.state !== 'playing' || this.transition || !p || p.dead) { this.clearPending(); return; }
      const F = window.InkFeel, hf = F.HERO[this.heroId] || F.HERO.wuming;
      if (this._pendHit > 0) {
        let hs = this._pendHit;
        if (this._pendHitForce) { hs = Math.min(0.34, hs); this.hitstop = Math.max(this.hitstop, hs); }
        else {
          hs *= hf.hs; hs += Math.min(0.018, 0.006 * Math.max(0, this._pendHitN - 1));
          if (this._pendKills > 0) hs += 0.012;
          if (p.ult > 0) hs = Math.min(0.02, hs * 0.4);
          if (this.slowmoT > 0) hs *= 0.6;
          hs = Math.min(hs, 0.16);
          if (this._hsWin <= 0) { this._hsWin = 0.35; this._hsSpent = 0; }
          if (this._hsSpent + hs > 0.17) hs = Math.max(0.012, (0.17 - this._hsSpent) * 0.5);
          this.hitstop = Math.max(this.hitstop, hs); this._hsSpent += hs;
        }
      }
      if (this._pendAmp > 0) {
        let amp = this._pendAmp * hf.kick * (1 + 0.15 * Math.min(2, Math.max(0, this._pendHitN - 1)));
        let sx = this._pendSX, sy = this._pendSY; const l = Math.hypot(sx, sy);
        if (l > 0.001) { sx /= l; sy /= l; } else { sx = 0; sy = -0.65; }
        if (this.juiceLite()) amp *= 0.65;
        if (this.prefersReducedMotion) amp *= 0.45;
        this.camKick(amp, sx, sy, this._pendFov, (this.juiceLite() || this.prefersReducedMotion) ? 0 : this._pendRoll, this._pendImpact);
      }
      if (this._pendImpact > 0 && this._pendImpact > (this.impactFx || 0)) this.impactFx = Math.min(1, this._pendImpact);
      if (this._pendFlash > 0 && this.time - this._lastFlashT > 0.1) { this.flash = Math.max(this.flash, this._pendFlash); this._lastFlashT = this.time; }
      if (this._pendKills >= 3 && p.ult <= 0 && !this.bossWave && !this.clearing && this.time - this._lastMultiT > 1.2) {
        this._lastMultiT = this.time; this.addSlowmo(0.18, 0.5); this.camKick(0.10, 0.25, -0.55, -3.0, 0.8, 0.5);
        this.floatChar(this._pendKills >= 5 ? '五连破' : '三连破', 'red', window.innerWidth * 0.5, window.innerHeight * 0.24, 66);
        if (this.audio && this.audio.multiKill) this.audio.multiKill(this._pendKills);
      }
      this.clearPending();
    },
    onComboMilestone(n) {
      const p = this.p; p.comboMileT = 0.45;
      const idx = [10, 25, 50, 100].indexOf(n), lab = ['十连', '墨意纵横', '横扫千军', '万夫莫敌'][idx] || (n + '连');
      this.floatChar(lab, 'red', window.innerWidth * 0.5, window.innerHeight * 0.16, 54 + idx * 8);
      this.fx.ring({ x: p.x, z: p.z, r0: 0.6, r1: 3.6, dur: 0.32, color: PAL.red, thick: 0.10, fill: 0.15 });
      this.mergePunch(0.05, 0, 0.4, -1.5, 0, 0.25);
      if (this.audio && this.audio.comboHit) this.audio.comboHit(n);
    },
    // 见切：在闪避无敌帧的“闪身瞬间”贴身躲过攻击 → 慢镜 + 强化反击
    perfectDodge(dirX, dirZ) {
      const p = this.p; p.perfectDone = true; p.dodgeBuff = 1.25; p.perfectT = 0.9;
      p.energy = Math.min(100, p.energy + 8 * p.energyMul); p.skillCd = Math.max(0, p.skillCd - 0.5); p.comboT = Math.max(p.comboT, 0.6);
      this.addSlowmo(0.22, 0.42);
      this.queueHitstop(0.06); this.mergePunch(0.10, 0, 0.50, 3.0, 1.0, 0.45, 0.16);
      this.fx.shock({ x: p.x, y: 1.3, z: p.z, size: 1.2, grow: 2.2, dur: 0.22, color: PAL.paperLight, alpha: 0.9 });
      this.fx.ring({ x: p.x, z: p.z, r0: 0.4, r1: 3.4, dur: 0.32, color: PAL.red, thick: 0.12, fill: 0.15 });
      this.fx.paperSplash(p.x, 1.3, p.z, 10);
      this.floatChar('见切', 'red', window.innerWidth * 0.5, window.innerHeight * 0.26, 60);
      if (this.audio && this.audio.perfect) this.audio.perfect();
    },
    // 受击后仰（叠加在 animateEnemy / animateBoss 之后，不写入基础骨架）
    applyFlinch(e, v) {
      if (!(e.flinchT > 0) || !(e.flinchAmt > 0)) return;
      const k = e.flinchT / (e.flinchDur || 0.15), s = k * k * (3 - 2 * k);
      const cf = Math.cos(e.facing), sf = Math.sin(e.facing);
      const lx = e.flinchDX * cf - e.flinchDZ * sf, lz = e.flinchDX * sf + e.flinchDZ * cf;
      v.rotation.x += lz * e.flinchAmt * s;
      v.rotation.z += -lx * e.flinchAmt * s;
      v.position.x += lx * e.flinchAmt * 0.45 * s;
      v.position.z += lz * e.flinchAmt * 0.45 * s;
    },
  });

  Object.assign(Game.prototype, {

// ================= 逐帧更新主角（三时钟：dt 真实 / wdt 世界 / pdt 动作） =================
    updatePlayer(dt, wdt, pdt) {
      const p = this.p, pm = this.pm;
      if (p.dead) return;
      if (pdt === undefined) pdt = dt;
      p.invuln = Math.max(0, p.invuln - dt); p.dashCd = Math.max(0, p.dashCd - dt); p.skillCd = Math.max(0, p.skillCd - dt);
      p.hurtT = Math.max(0, p.hurtT - dt); if (p.perfectT > 0) p.perfectT = Math.max(0, p.perfectT - dt);
      if (p.waveCast > 0) p.waveCast = Math.max(0, p.waveCast - pdt);
      if (p.comboMileT > 0) p.comboMileT = Math.max(0, p.comboMileT - dt);
      if (p.slowT > 0) { p.slowT = Math.max(0, p.slowT - dt); if (Math.random() < 0.25) this.fx.particles.spawn({ x: p.x + rand(-0.4, 0.4), y: rand(0.2, 1.2), z: p.z + rand(-0.4, 0.4), vx: rand(-0.5, 0.5), vy: rand(0.3, 1.0), vz: rand(-0.5, 0.5), life: 0.4, size: rand(0.3, 0.6), color: 0x24242c, alpha: 0.55, gravity: -0.5, drag: 1 }); }
      if (p.dodgeBuff > 0) p.dodgeBuff = Math.max(0, p.dodgeBuff - (p.attack ? dt * 0.25 : dt));
      if (p.chainT > 0 && !p.attack) { p.chainT -= dt; if (p.chainT <= 0) p.chainStep = 0; }
      if (p.combo > 0) { p.comboT -= dt; if (p.comboT <= 0) p.combo = 0; }

      // 相机相对移动：W 朝镜头前方，D 朝镜头右侧
      let ix = 0, iz = 0; const K = this.keys;
      if (K.KeyW || K.ArrowUp) iz += 1; if (K.KeyS || K.ArrowDown) iz -= 1;
      if (K.KeyD || K.ArrowRight) ix += 1; if (K.KeyA || K.ArrowLeft) ix -= 1;
      if (this.touch && this.touch.active) { ix += this.touch.dx; iz -= this.touch.dy; }
      let wx = 0, wz = 0; const il = Math.hypot(ix, iz);
      if (il > 0.01) {
        const f = Math.min(1, il) / il, yaw = this.cam.yaw, fwx = Math.sin(yaw), fwz = Math.cos(yaw), rx = -fwz, rz = fwx;
        wx = (fwx * iz + rx * ix) * f; wz = (fwz * iz + rz * ix) * f;
      }
      p.moveX = wx; p.moveZ = wz;
      if (this.isTouch) {
        let ta = null;
        if (p.ult > 0) { ta = null; }
        else if (p.attack || this.enemies.length) { const a = this.getAim('key', 13); ta = Math.atan2(a.x, a.z); }
        else if (p.moving) ta = Math.atan2(wx, wz);
        if (ta !== null && pdt > 0) this.cam.yaw = lerpAngle(this.cam.yaw, ta, 1 - Math.exp(-2.2 * dt));
      }

      if (p.ult > 0) this.updateUlt(dt);

      if (p.skillCast) {
        // 墨莲绽放：旋身原地施法
        this.updateLotus(pdt);
        p.x += p.kx * pdt; p.z += p.kz * pdt;
        if (pdt > 0) p.facing = lerpAngle(p.facing, this.cam.yaw, 1 - Math.exp(-10 * pdt));
      } else if (p.dashT > 0) {
        p.dashT -= dt;
        p.x += p.dashDirX * p.dashSpeed * dt; p.z += p.dashDirZ * p.dashSpeed * dt;
        p.dashAfterT -= dt; if (p.dashAfterT <= 0) { p.dashAfterT = 0.026; this.spawnAfterimageNote(this.heroId === 'qingfeng' ? 0x7a2418 : 0x17171b, 0.42); }
        p.dashLineT -= dt;
        if (p.dashLineT <= 0) {
          p.dashLineT = 0.05;
          this.fx.slash({ x: p.x - p.dashDirX * 1.2 + rand(-0.5, 0.5), y: rand(0.6, 1.8), z: p.z - p.dashDirZ * 1.2 + rand(-0.5, 0.5), angle: p.facing, radius: 3.2, arc: 0.9, inner: 0.42, dur: 0.22, revealTime: 0.035, color: PAL.ink, opacity: 0.5 });
        }
        this.fx.particles.spawn({ x: p.x + rand(-0.3, 0.3), y: rand(0.3, 1.7), z: p.z + rand(-0.3, 0.3), vx: -p.dashDirX * rand(1, 3.5), vy: rand(0.2, 1), vz: -p.dashDirZ * rand(1, 3.5), life: rand(0.25, 0.5), size: rand(0.4, 1.0), color: Math.random() < 0.15 ? PAL.red : PAL.ink, alpha: 0.6, gravity: 0.5, drag: 2 });
        if (p.dashT <= 0) { p.dashT = 0; this.fx.ring({ x: p.x, z: p.z, r0: 0.2, r1: 1.6, dur: 0.26, color: PAL.ink, thick: 0.1, fill: 0.15, alpha: 0.6 }); }
      } else if (p.heavy) {
        this.updateHeavy(pdt);
      } else {
        let sp = p.speed * p.moveMul;
        if (p.slowT > 0) sp *= 0.55;
        if (p.attack) sp *= 0.16; if (p.ult > 0) sp = 0; if (p.waveCast > 0) sp *= 0.2;
        const moving = il > 0.1 && pdt > 0.0001;
        p.x += wx * sp * pdt + p.kx * pdt; p.z += wz * sp * pdt + p.kz * pdt;
        p.moving = moving && p.ult <= 0 && p.waveCast <= 0;
        if (p.moving && !p.attack && pdt > 0.0001) {
          p._stepT = (p._stepT || 0) + pdt;
          if (p._stepT > 0.29) { p._stepT = 0; if (this.audio.footstep) this.audio.footstep(p.runPhase, this.endless ? 3 : this.actIndex + 1, this.areaIdx); }
        } else p._stepT = 0;
        if (moving && !p.attack) {
          p.facing = lerpAngle(p.facing, Math.atan2(wx, wz), 1 - Math.exp(-14 * pdt));
          p.runPhase += pdt * 11 * (sp / 7.7);
        } else if (!p.attack && p.ult <= 0 && p.waveCast <= 0 && pdt > 0.0001) {
          p.facing = lerpAngle(p.facing, this.cam.yaw, 1 - Math.exp(-3.2 * pdt));
        }
        if (p.attack) {
          const a = p.attack; a.t += pdt;
          if (a.counter) {
            const k = smooth(clamp(a.t / a.hitTime, 0, 1));
            p.x = lerp(p.counterFrom.x, p.counterTarget.x, k); p.z = lerp(p.counterFrom.z, p.counterTarget.z, k);
            a.afterT -= pdt; if (a.afterT <= 0 && a.t < a.hitTime) { a.afterT = 0.024; this.spawnAfterimageNote(a.perfect ? 0xb0392a : 0x17171b, 0.55); }
          } else if (a.lungeLeft > 0) {
            const lsp = a.def.lunge / (a.hitTime + 0.05), st = Math.min(a.lungeLeft, lsp * pdt);
            p.x += a.dir.x * st; p.z += a.dir.z * st; a.lungeLeft -= st;
          }
          if (!a.hitDone && a.t >= a.hitTime) { a.hitDone = true; this.doMeleeHit(a); }
          if (this.mouse.leftDown && !a.counter) p.queued = true;
          if (a.counter) {
            if (a.t >= a.dur && this.state === 'playing') { p.attack = null; p.queued = false; p.chainT = 0; p.chainStep = 0; }
          } else {
            // 命中后取消后摇直接接下一段：连斩如水，砍瓜切菜
            const cancelAt = a.hitDone ? Math.max(a.hitTime + 0.04, a.dur * (a.step >= 2 ? 0.64 : 0.56)) : a.dur;
            if (a.t >= cancelAt && this.state === 'playing' && p.queued && p.attack === a) {
              p.queued = false; this.startAttack(a.source || 'key', (a.step + 1) % 4);
            }
            if (p.attack === a && a.t >= a.dur && this.state === 'playing') {
              const next = (a.step + 1) % 4;
              if (p.queued && !p.dead && p.ult <= 0) { p.queued = false; this.startAttack(a.source, next); }
              else { p.attack = null; p.queued = false; p.chainStep = next; p.chainT = 0.55; }
            }
          }
        }
      }
      p.kx *= Math.exp(-10 * pdt); p.kz *= Math.exp(-10 * pdt);
      if (p.dashT <= 0) this.clampArena(p, 0.58);

      pm.group.position.set(p.x, 0, p.z); pm.group.rotation.y = p.facing;
      this.pmShadow.position.set(p.x, 0.026, p.z); this.pmShadow.scale.setScalar(p.ult > 0 ? 1.25 : (p.dashT > 0 ? 1.1 : 0.95));
      this.animatePlayer(dt);
      this.updateBladeTrail(dt);
      this.updateAimRing();
    },

    // 刀锋拖尾：取剑尖世界坐标，写入动态笔触带
    updateBladeTrail(dt) {
      const p = this.p, pm = this.pm;
      if (!this.bladeTrail && window.InkBeasts && InkBeasts.BladeTrail) { this.bladeTrail = new InkBeasts.BladeTrail(this.scene, 16); }
      const tr = this.bladeTrail;
      if (tr) {
        const active = !p.dead && (p.attack || p.ult > 0 || p.heavy || p.waveCast > 0 || (p.skillCast && p.skillCast.type === 'lotus'));
        if (active) {
          const tip = HERO_TIPS[this.heroId] || HERO_TIPS.wuming;
          pm.group.updateMatrixWorld(true);
          _tipV.copy(tip); pm.sword.localToWorld(_tipV);
          const hot = (p.attack && p.attack.counter) || p.ult > 0;
          const col = this.heroId === 'qingfeng' ? [0.84, 0.30, 0.22] : (hot ? [0.78, 0.28, 0.20] : [0.08, 0.08, 0.11]);
          const core = this.heroId === 'tiebi' ? [0.78, 0.72, 0.62] : [0.97, 0.94, 0.88];
          let wMul = 1.0; if (p.ult > 0) wMul = this.heroId === 'tiebi' ? 2.1 : 1.7; else if (p.attack && p.attack.step === 3) wMul = 1.5;
          tr.push(_tipV.x, _tipV.y, _tipV.z, col, core, wMul);
        }
        tr.update(dt, this.camera);
      }
    },

    updateAimRing() {
      const p = this.p; const aim = this.getAim('key', 13);
      const ax = p.x + aim.x * 3.0, az = p.z + aim.z * 3.0;
      this.aimRing.visible = true; this.aimDot.visible = true;
      const buff = (p.dodgeBuff > 0.04 && !p.attack) || p.perfectT > 0;
      this.aimRing.position.set(ax, 0.05, az); this.aimDot.position.set(ax, 0.05, az);
      this.aimRing.rotation.y = this.time * (buff ? 2.6 : 0.9);
      this.aimRing.scale.setScalar((p.attack ? 1.25 : 1.0) * (buff ? 1.4 : 1.0));
      this.aimRing.material.color.set(buff ? PAL.red : PAL.ink);
      this.aimDot.material.color.set(buff ? PAL.red : PAL.ink);
    },

    // ================= 主角动作模组（蓄势→出招→随势→收势 关键帧 + 侠客风格差异） =================
    animatePlayer(dt) {
      const p = this.p, pm = this.pm, v = pm.visual, t = this.time, hid = this.heroId;
      if (p.dead) {
        v.position.y = lerp(v.position.y, 0.3, 1 - Math.exp(-5 * dt));
        v.rotation.x = lerp(v.rotation.x, -1.3, 1 - Math.exp(-5 * dt));
        v.rotation.z = lerp(v.rotation.z, 0.3, 1 - Math.exp(-4 * dt)); v.rotation.y = 0; v.scale.set(1, 1, 1);
        pm.armR.rotation.set(-2.5, 0, 0.7); pm.armL.rotation.set(-2.1, 0, -0.7);
        return;
      }
      // 起手式 / 待机
      const P = { bob: 0, vx: 0, vz: 0, lean: 0, roll: 0, twist: 0, sx: 1, sy: 1, sz: 1, rX: -0.28, rY: 0.15, rZ: 0.24, lX: -0.12, lY: 0.2, lZ: -0.30, swX: 0, swY: 0, swZ: 0 };
      if (hid === 'qingfeng') { P.rX = -0.38; P.rY = 0.28; P.rZ = 0.32; P.lX = -0.22; P.lY = 0.38; P.lZ = -0.42; P.twist = 0.12; P.bob = -0.02; }
      else if (hid === 'tiebi') { P.rX = -0.24; P.rY = 0.08; P.rZ = 0.18; P.lX = -0.42; P.lY = 0.55; P.lZ = -0.36; P.twist = -0.05; P.bob = -0.03; }
      let kk = 22, directSpin = null;
      const mixN = (k, a, b) => a + (b - a) * k;
      const apply = (to, k) => { if (k <= 0) return; for (const key in to) P[key] = mixN(k, P[key], to[key]); };

      if (p.skillCast && p.skillCast.type === 'lotus') {
        kk = 30; const k = clamp(p.skillCast.t / p.skillCast.dur, 0, 1), sn = Math.sin(k * Math.PI);
        P.bob = 0.35 + sn * 0.5; P.lean = -0.05; P.rX = -1.48; P.rY = 0.5 + Math.sin(t * 15) * 0.5; P.rZ = 0.35;
        P.lX = -1.25 - 0.35 * Math.sin(k * Math.PI * 3); P.lY = -0.2; P.lZ = -1.15; P.roll = Math.sin(t * 16) * 0.08; P.swZ = Math.sin(t * 18) * 0.6; P.sy = 1.03; P.sz = 1.02;
        directSpin = p.skillCast.t * 16.5;
      } else if (p.attack) {
        kk = 42; const a = p.attack, hitT = a.hitTime, dur = a.dur, tt = a.t;
        if (a.counter) {
          const per = !!a.perfect;
          if (tt < hitT) {
            const u = easeOut(clamp(tt / hitT, 0, 1));
            Object.assign(P, { lean: 0.62, twist: mixN(u, 0.35, -0.1), bob: 0.07, rX: -1.5, rY: mixN(u, 1.55, 0.35), rZ: 0.08, lX: -1.12, lY: 0.5, lZ: 0.32, swX: 0.25, swZ: 0.15, sz: 1.12, sy: 0.93 });
          } else {
            const u = easeOut(clamp((tt - hitT) / Math.max(0.05, dur - hitT), 0, 1));
            Object.assign(P, { lean: mixN(u, 0.34, 0.12), twist: mixN(u, -0.1, -0.45), bob: 0.05 * (1 - u), rX: -1.45, rY: mixN(u, 0.35, -1.35), rZ: 0.06, lX: mixN(u, -0.7, 0.45), lY: mixN(u, 0.2, 0.5), lZ: -0.45, swZ: mixN(u, 0.2, -0.3) });
          }
          if (per) { P.twist *= 1.15; P.lean *= 1.08; }
        } else {
          const step = a.step;
          const kw = smooth(clamp(tt / (hitT * 0.62), 0, 1));
          const ks = easeOut(clamp((tt - hitT * 0.62) / (hitT * 0.38 + 0.025), 0, 1));
          const kr = smooth(clamp((tt - hitT - 0.055) / Math.max(0.05, dur - hitT - 0.055), 0, 1));
          const W = step === 0 ? { twist: 0.46, lean: -0.03, bob: -0.05, rX: -1.12, rY: 1.38, rZ: 0.28, lX: -0.78, lY: -0.38, lZ: -0.55, swZ: 0.38, sx: 0.97, sy: 0.96 }
            : step === 1 ? { twist: -0.46, lean: 0.05, bob: -0.03, rX: -1.32, rY: -1.45, rZ: 0.12, lX: 0.52, lY: 0.62, lZ: -0.7, swZ: -0.32, sx: 0.98, sy: 0.97 }
            : step === 2 ? { twist: 0.36, lean: 0.24, bob: -0.24, rX: 0.58, rY: 0.12, rZ: 0.36, lX: -0.88, lY: 0.42, lZ: -0.5, swZ: 0.3, sx: 1.06, sy: 0.86, sz: 1.04 }
            : { twist: 0.42, lean: 0.20, bob: -0.20, rX: -0.6, rY: 0.95, rZ: 0.32, lX: -0.62, lY: 0.3, lZ: -0.35, swZ: 0.3, sx: 1.07, sy: 0.84, sz: 1.06 };
          const H = step === 0 ? { twist: -0.5, lean: 0.17, bob: 0.03, rX: -1.52, rY: -1.38, rZ: 0.14, lX: 0.58, lY: 0.52, lZ: -0.76, swZ: -0.25, sx: 1.05, sy: 0.97, sz: 1.03 }
            : step === 1 ? { twist: 0.48, lean: 0.14, bob: 0.02, rX: -1.52, rY: 1.42, rZ: 0.2, lX: -0.72, lY: -0.42, lZ: -0.5, swZ: 0.3, sx: 1.04, sy: 0.97, sz: 1.02 }
            : step === 2 ? { twist: -0.32, lean: -0.28, bob: 0.54, rX: -2.94, rY: 0.26, rZ: 0.08, lX: -1.02, lY: -0.28, lZ: -0.86, swZ: 0.28, sx: 0.95, sy: 1.11, sz: 0.97 }
            : { twist: 0, lean: 0.1, bob: 0.24, rX: -1.5, rY: 0.26, rZ: 0.4, lX: -0.4, lY: 0.0, lZ: -1.28, swZ: 0.6, sx: 1.0, sy: 1.0, sz: 1.0 };
          const FO = step === 0 ? { twist: -0.56, lean: 0.12, bob: 0.02, rX: -1.45, rY: -1.66, rZ: 0.16, lX: 0.38, lY: 0.45, lZ: -0.7, swZ: -0.15, sx: 1.02, sy: 0.99, sz: 1.01 }
            : step === 1 ? { twist: 0.54, lean: 0.1, bob: 0.02, rX: -1.46, rY: 1.66, rZ: 0.22, lX: -0.55, lY: -0.35, lZ: -0.5, swZ: 0.2, sx: 1.02, sy: 0.99, sz: 1.01 }
            : step === 2 ? { twist: -0.24, lean: -0.18, bob: 0.44, rX: -2.72, rY: 0.34, rZ: 0.1, lX: -0.9, lY: -0.2, lZ: -0.82, swZ: 0.2, sx: 0.98, sy: 1.05, sz: 0.99 }
            : null;
          if (step === 3) {
            // 墨旋：沉身蓄势 → 旋身横斩 → 落势收刀
            const k1 = smooth(clamp(tt / 0.06, 0, 1));
            const ks3 = clamp((tt - 0.05) / Math.max(0.08, dur - 0.16), 0, 1), spinE = easeOut(ks3);
            const kEnd = smooth(clamp((tt - (dur - 0.11)) / 0.11, 0, 1));
            for (const key in W) P[key] = mixN(k1, P[key], W[key]);
            P.twist = TAU * spinE + TAU * kEnd;
            P.bob = mixN(k1, P.bob, W.bob) + 0.26 * Math.sin(Math.PI * ks3);
            P.rX = mixN(k1, P.rX, -1.5); P.rY = 0.24; P.rZ = mixN(k1, P.rZ, 0.42);
            P.lX = -0.42; P.lY = 0.1; P.lZ = mixN(k1, P.lZ, -1.3);
            P.lean = mixN(W.lean, H.lean, ks3) * (1 - kEnd) + 0.2 * kEnd; P.roll = Math.sin(Math.PI * ks3) * 0.14;
            P.sy = 1 + 0.05 * Math.sin(Math.PI * ks3) - 0.12 * kEnd; P.sx = 1 + 0.05 * Math.sin(Math.PI * ks3) + 0.06 * kEnd; P.sz = 1.03;
            P.swZ = 0.5; P.swX = 0.2 * kEnd;
          } else { apply(W, kw); apply(H, ks); if (FO) apply(FO, kr); }
        }
        // 侠客风格：青锋轻灵带腕花与跃步；铁笔双手重刀、沉肩阔步
        const kdur = clamp(tt / dur, 0, 1), sn = Math.sin(Math.PI * kdur);
        if (hid === 'qingfeng') { P.twist *= 1.12; P.bob += 0.07 * sn; P.swZ += 0.42 * sn; P.lean *= 0.9; P.sy += 0.03 * sn; }
        else if (hid === 'tiebi') {
          P.lX = mixN(0.72, P.lX, P.rX * 0.78 + 0.06); P.lY = mixN(0.6, P.lY, P.rY * 0.5 - 0.1); P.lZ = mixN(0.6, P.lZ, -0.44);
          P.lean *= 1.22; P.bob *= 1.2; P.twist *= 1.12; P.swZ *= 0.35;
        }
      } else if (p.heavy) {
        kk = 40; const h = p.heavy, tt = h.t;
        if (tt < h.leapStart) {
          const k = smooth(tt / h.leapStart); P.bob = -0.26 * k; P.lean = -0.24 * k + 0.1; P.rX = lerp(-0.24, 0.62, k); P.rY = -0.3 * k; P.rZ = 0.3; P.lX = lerp(-0.42, -0.95, k); P.lY = 0.4; P.lZ = -0.3; P.sx = 1 + 0.07 * k; P.sy = 1 - 0.09 * k; P.twist = -0.25 * k;
        } else if (tt < h.leapEnd) {
          const k = (tt - h.leapStart) / (h.leapEnd - h.leapStart);
          P.bob = 1.75 * Math.sin(k * Math.PI) + 0.32; P.lean = 0.38; P.rX = -3.05; P.rY = 0.05; P.rZ = 0.14; P.lX = -2.2; P.lY = 0.45; P.lZ = -0.4; P.twist = lerp(0.4, -0.25, k) + TAU * k; P.sy = 1 + 0.1 * Math.sin(k * Math.PI); P.sx = 1 - 0.04 * Math.sin(k * Math.PI); P.sz = 1.04;
        } else {
          const k = clamp((tt - h.leapEnd) / (h.dur - h.leapEnd), 0, 1), u = easeOut(k);
          P.bob = 0.28 * (1 - u); P.lean = lerp(0.64, 0.16, u); P.rX = lerp(-2.75, -0.5, u); P.rY = 0.05; P.rZ = 0.24; P.lX = lerp(-1.6, 0.15, u); P.lY = 0.35; P.lZ = -0.3; P.roll = 0.05 * (1 - u); P.sx = 1 + 0.07 * (1 - u); P.sy = 1 - 0.1 * (1 - u); P.twist = TAU;
        }
      } else if (p.dashT > 0) {
        kk = 34; P.lean = 0.66; P.bob = 0.06; P.rX = 1.0; P.rY = 0.25; P.rZ = 0.35; P.lX = 1.1; P.lY = 0.1; P.lZ = -0.25; P.roll = 0.06; P.sz = 1.15; P.sy = 0.92; P.sx = 1.04; P.twist = -0.2; P.swZ = 0.3;
      } else if (p.waveCast > 0) {
        kk = 40; const k = 1 - p.waveCast / 0.27, e = easeOut(k);
        P.rX = -1.42; P.rY = lerp(1.75, -1.35, e); P.rZ = 0.0; P.lX = -1.35; P.lY = 0.4; P.lZ = lerp(0.55, 0.2, e); P.twist = lerp(0.55, -0.5, e);
        P.lean = 0.15; P.bob = 0.05 * Math.sin(k * Math.PI); P.sx = 1 + 0.05 * Math.sin(k * Math.PI); P.swZ = 0.3 * Math.sin(k * Math.PI);
      } else if (p.ult > 0) {
        kk = 44; const ua = p.ultAnim;
        if (ua) { for (const key in ua) if (key in P) P[key] = ua[key]; if (ua.spin !== undefined) directSpin = ua.spin; }
        else { P.bob = 0.35 + Math.sin(t * 9) * 0.06; P.lean = -0.04; P.rX = -2.6; P.rY = 0.2; P.rZ = 0.3; P.lX = -0.6; P.lY = 0.3; P.lZ = -1.0; }
      } else if (p.moving) {
        const ph = p.runPhase, hidR = hid === 'tiebi' ? 0.78 : hid === 'qingfeng' ? 1.16 : 1.0;
        P.bob = Math.abs(Math.sin(ph)) * 0.09 * hidR; P.lean = 0.15 * hidR;
        P.rX = -0.34 + Math.sin(ph) * 0.66 * hidR; P.rY = 0.18; P.rZ = 0.26; P.lX = -0.05 - Math.sin(ph) * 0.72 * hidR; P.lY = 0.15; P.lZ = -0.28;
        P.roll = Math.sin(ph) * 0.03; P.twist = Math.sin(ph) * 0.08; P.swZ = Math.sin(ph + 0.6) * 0.16;
      } else {
        const br = Math.sin(t * 2.2);
        P.bob = br * 0.035; P.rX += br * 0.03; P.lX += Math.sin(t * 2.0 + 1) * 0.035; P.swZ = Math.sin(t * 1.6) * 0.05; P.lean = 0.02 + br * 0.015;
        if (hid === 'qingfeng') { P.bob += Math.sin(t * 2.6) * 0.012; P.twist += Math.sin(t * 1.3) * 0.07; }
        else if (hid === 'tiebi') { P.bob += Math.sin(t * 2.0 + 0.6) * 0.018; P.rX += Math.sin(t * 2.0) * 0.04; }
      }
      if (p.hurtT > 0) { const k = p.hurtT / 0.45; P.roll += Math.sin(p.hurtT * 50) * 0.12 * k; P.lean -= 0.1 * k; }
      // 闪避后“势”在剑上：红缨轻颤
      if (p.dodgeBuff > 0.04 && !p.attack && p.ult <= 0) { P.swZ += Math.sin(t * 22) * 0.08; P.rY += 0.25; }
      // 防止旋身结束残留整圈角度
      if (p.attack && p.attack.step === 3) v.rotation.y = P.twist;
      else if (directSpin !== null) v.rotation.y = directSpin;
      else { if (Math.abs(v.rotation.y) > 3.2) v.rotation.y = ((v.rotation.y + Math.PI) % TAU + TAU) % TAU - Math.PI; v.rotation.y = lerp(v.rotation.y, P.twist, 1 - Math.exp(-(p.attack || p.ult > 0 ? 40 : 16) * dt)); }

      const f = 1 - Math.exp(-kk * dt);
      pm.armR.rotation.x = lerp(pm.armR.rotation.x, P.rX, f); pm.armR.rotation.y = lerp(pm.armR.rotation.y, P.rY, f); pm.armR.rotation.z = lerp(pm.armR.rotation.z, P.rZ, f);
      pm.armL.rotation.x = lerp(pm.armL.rotation.x, P.lX, f); pm.armL.rotation.y = lerp(pm.armL.rotation.y, P.lY, f); pm.armL.rotation.z = lerp(pm.armL.rotation.z, P.lZ, f);
      pm.sword.rotation.x = lerp(pm.sword.rotation.x, P.swX, f); pm.sword.rotation.z = lerp(pm.sword.rotation.z, P.swZ, f);
      v.position.y = lerp(v.position.y, P.bob, f); v.position.x = lerp(v.position.x, P.vx, f); v.position.z = lerp(v.position.z, P.vz, f);
      v.rotation.x = lerp(v.rotation.x, P.lean, f); v.rotation.z = lerp(v.rotation.z, P.roll, f);
      v.scale.x = lerp(v.scale.x, P.sx, f); v.scale.y = lerp(v.scale.y, P.sy, f); v.scale.z = lerp(v.scale.z, P.sz, f);
    },

    // ================= 残影 =================
    spawnAfterimage(dur, opacity, color, px, pz, py, facing) {
      const p = this.p; let a = this.afterimages.find(q => !q.active);
      if (!a) { a = this.afterimages[0]; for (const q of this.afterimages) if (q.t / q.dur > a.t / a.dur) a = q; }
      const custom = px !== undefined, v = this.pm.visual;
      a.active = true; a.t = 0; a.dur = dur || 0.34;
      a.group.visible = true;
      a.group.position.set(custom ? px : p.x, custom ? (py || 0.05) : v.position.y, custom ? pz : p.z);
      if (custom) a.group.rotation.set(0, facing || 0, 0);
      else {
        a.group.rotation.set(v.rotation.x, p.facing + v.rotation.y, v.rotation.z);
        if (v.scale.x !== 1) a.group.scale.set(v.scale.x, v.scale.y, v.scale.z); else a.group.scale.setScalar(1);
      }
      if (custom) a.group.scale.setScalar(1);
      a.baseOp = opacity !== undefined ? opacity : 0.52;
      a.mat.opacity = a.baseOp; a.mat.color.set(color !== undefined ? color : 0x17171b);
    },
    spawnAfterimageNote(color, opacity) { this.spawnAfterimage(0.34, opacity || 0.5, color !== undefined ? color : 0x17171b); },
    updateAfterimages(dt) {
      for (const a of this.afterimages) {
        if (!a.active) continue;
        a.t += dt; const k = a.t / a.dur;
        if (k >= 1) { a.active = false; a.group.visible = false; continue; }
        const o = a.baseOp || 0.52;
        a.mat.opacity = o * (1 - k) * (1 - k);
        a.group.scale.multiplyScalar(1 + dt * 0.25);
      }
    },

// ================= 伤害与击杀 =================
    damageEnemy(e, dmg, o) {
      if (!e || e.dead || !e.hittable) return;
      o = o || {}; const p = this.p, F = window.InkFeel;
      let final = Math.max(1, Math.round(dmg));
      const breaker = o.heavy || o.source === 'counter' || o.source === 'ult' || o.source === 'slam' || o.source === 'shadow';
      const hdx = o.dirX || 0, hdz = o.dirZ || 0;
      // 墨盾卫：正面格挡普通攻击；重击 / 闪避反击 / 墨影可破盾
      if (e.type === 'guard' && !o.noBlock && !(e.stagger > 0)) {
        const fdx = Math.sin(e.facing), fdz = Math.cos(e.facing);
        const dot = hdx * fdx + hdz * fdz, bx = e.x + fdx * 0.72, bz = e.z + fdz * 0.72;
        if (dot > 0.05 && !breaker) {
          final = Math.max(1, Math.round(final * 0.16));
          e.hp -= final; e.hitFlash = 0.45;
          this.audio.block(false);
          this.fx.impact({ x: bx, y: 1.25, z: bz, size: 1.5, color: PAL.paperLight, dur: 0.18, alpha: 0.92 });
          this.fx.shock({ x: bx, y: 1.3, z: bz, size: 0.85, grow: 2.0, dur: 0.16, color: PAL.paperLight, alpha: 0.85 });
          this.fx.cut({ x: bx, y: 1.3, z: bz, size: 1.05, dur: 0.12, color: PAL.paperLight, color2: PAL.ink });
          this.fx.particles.burst({ x: bx, y: 1.3, z: bz, count: 7, speed: [2, 6], size: [0.3, 0.7], life: [0.2, 0.4], color: [PAL.paperLight, PAL.ink], up: 2, radius: 0.25, gravity: 8 });
          this.floatText(e.x, 2.55, e.z, '格挡 ' + final, 'guard');
          this.queueHitstop(0.045); this.mergePunch(0.05, -this.hitDirToScreen(hdx, hdz), -0.4, -1.2, 0, 0.15);
          p.kx -= hdx * 2.4; p.kz -= hdz * 2.4;
          e.flinchT = e.flinchDur = 0.08; e.flinchAmt = 0.08; e.flinchDX = hdx; e.flinchDZ = hdz;
          if (e.hp <= 0) this.killEnemy(e, o);
          return;
        }
        if (breaker && dot > -0.2) {
          e.stagger = 2.1; e.state = 'chase'; e.stT = 0;
          this.floatChar('破盾', 'red', window.innerWidth * 0.5, window.innerHeight * 0.27, 52);
          this.fx.impact({ x: e.x + fdx * 0.5, y: 1.4, z: e.z + fdz * 0.5, size: 2.7, color: PAL.red, dur: 0.28 });
          this.fx.ring({ x: e.x, z: e.z, r0: 0.5, r1: 3.2, dur: 0.36, color: PAL.red, thick: 0.14, fill: 0.3 });
          this.fx.cut({ x: e.x + fdx * 0.6, y: 1.4, z: e.z + fdz * 0.6, size: 2.4, dur: 0.22, color: PAL.red, color2: PAL.paperLight });
          this.fx.shock({ x: e.x + fdx * 0.5, y: 1.4, z: e.z + fdz * 0.5, size: 1.4, grow: 2.4, dur: 0.22, color: PAL.red, alpha: 0.9 });
          this.audio.block(true);
          this.queueHitstop(0.075); this.mergePunch(0.15, this.hitDirToScreen(hdx, hdz), 0.2, -4.0, 1.4, 0.45, 0.1);
          this.unlockAchievement('shield');
          final = Math.round(final * 1.2);
          e.flinchT = e.flinchDur = 0.26; e.flinchAmt = 0.5; e.flinchDX = hdx; e.flinchDZ = hdz;
        }
      }
      e.hp -= final; e.hitFlash = 1;
      const attacking = e.state === 'windup' || e.state === 'lunge' || e.state === 'strike' || e.state === 'bash';
      const willKill = e.hp <= 0;
      const isMelee = o.source === 'melee' || o.source === 'counter';
      const hy = (e.fly ? e.y : (e.baseY || 0)) + (e.ey || 0) + (e.hitY || 1.0);
      // 击退：轻怪被明显推开，重怪 / 首领沉如磐石
      let kb = e.kbResist !== undefined ? e.kbResist : 0.85;
      if (attacking) kb *= 0.35;
      if (e.stagger > 0 && e.type !== 'guard') kb *= 1.15;
      if (e.type === 'guard') kb = 0.55;
      if (e.isBoss) kb = 0.05;
      if (o.crit) kb *= 1.2;
      const knock = o.knock !== undefined ? o.knock : 3;
      e.kx += hdx * knock * kb; e.kz += hdz * knock * kb;
      const ksp = Math.hypot(e.kx, e.kz); if (ksp > 26) { e.kx *= 26 / ksp; e.kz *= 26 / ksp; }
      // 受击后仰：按招式读取幅度/时长
      let fa = 0.2, fd = 0.15;
      if (o.source === 'counter') { fa = o.perfect ? 0.60 : 0.50; fd = o.perfect ? 0.26 : 0.24; }
      else if (o.source === 'melee') { if (o.step === 3) { fa = 0.40; fd = 0.20; } else if (o.step === 2) { fa = 0.26; fd = 0.16; } else if (o.crit) { fa = 0.30; fd = 0.16; } }
      else if (o.source === 'wave') { fa = 0.28; fd = 0.16; } else if (o.source === 'lotus') { fa = 0.24; fd = 0.14; } else if (o.source === 'shadow') { fa = 0.36; fd = 0.20; }
      else if (o.source === 'slam') { fa = 0.46; fd = 0.24; } else if (o.source === 'boom') { fa = 0.24; fd = 0.16; } else if (o.source === 'ult') { fa = o.heavy ? 0.52 : 0.26; fd = o.heavy ? 0.26 : 0.14; }
      if (!isMelee) fa *= 0.85;
      if (attacking) fa *= 0.35; if (e.elite) fa *= 0.8; if (e.type === 'brute') fa *= 0.55; if (e.isBoss) fa = Math.min(0.12, fa * 0.22);
      if (e.stagger > 0 && e.type !== 'guard') fa *= 1.15;
      if (!willKill) { e.flinchT = e.flinchDur = fd; e.flinchAmt = fa; e.flinchDX = hdx; e.flinchDZ = hdz; }
      // 浮空
      if (o.launch) {
        const lr = e.launchResist !== undefined ? e.launchResist : 1;
        const canLaunch = !e.isBoss && lr > 0 && (e.ey || 0) <= 0.06 && (!e.elite || o.heavy || o.source === 'counter' || Math.random() < 0.45);
        if (canLaunch) { const v = o.launch * lr * (e.elite ? 0.7 : 1); e.vy = v; e.ey = 0.06; e.kx += hdx * v * 0.5 * kb; e.kz += hdz * v * 0.5 * kb; }
      }
      // 短硬直：终结技 / 闪反 / 墨影 / 重击可短暂打断小怪出招（不锁死 AI）
      const heavySrc = o.heavy || o.source === 'counter' || o.source === 'shadow' || o.source === 'slam' || o.source === 'ult';
      if (!willKill && heavySrc && !e.isBoss && e.type !== 'guard' && (e.type !== 'brute' || o.source === 'counter' || o.source === 'ult')) {
        let st = F.STAGGER[e.type] !== undefined ? F.STAGGER[e.type] : 0.3;
        if (o.source === 'counter') st *= 1.4; if (e.elite) st *= 0.6;
        if (e.type === 'brute') st = 0.30;
        if (!attacking || o.source === 'counter' || o.source === 'shadow' || o.heavy) { e.stagger = Math.max(e.stagger || 0, st); e.state = 'chase'; e.stT = 0; e.hitDone = false; }
      }
      // 命中反馈总线：顿帧 / 镜头顿挫 / 斩痕
      const sx = this.hitDirToScreen(hdx, hdz);
      let hs = o.source === 'melee' ? [0.030, 0.030, 0.058, 0.078][o.step || 0] || 0.03 : o.source === 'counter' ? (o.perfect ? 0.115 : 0.095) : o.source === 'wave' ? 0.028 : o.source === 'lotus' ? (o.final ? 0.055 : 0.026) : o.source === 'shadow' ? 0.045 : o.source === 'slam' ? 0.10 : o.source === 'boom' ? 0.030 : o.source === 'ult' ? (o.heavy ? 0.16 : 0.015) : 0.03;
      if (o.crit && isMelee && o.source === 'melee') hs = Math.max(hs, 0.048 + (o.step >= 2 ? 0.01 : 0));
      if (e.isBoss) hs = (o.source === 'ult' && o.heavy) ? 0.03 : Math.min(hs, 0.035); if (e.elite) hs *= 0.9;
      this.queueHitstop(hs);
      let amp = 0.045, fov = -1.2, roll = 0, impact = 0.10, syD = -0.70, flash = 0;
      if (o.source === 'melee') {
        if (o.step === 2) { amp = 0.075; syD = 0.5; fov = -2.8; roll = 0.6; impact = 0.25; flash = 0.06; }
        else if (o.step === 3) { amp = 0.14; syD = -0.8; fov = -4.2; roll = 1.2; impact = 0.40; flash = 0.08; }
        if (o.crit) { amp = Math.max(amp, 0.085); fov = Math.min(fov, -2.4); roll = Math.max(roll, 0.8); impact = Math.max(impact, 0.25); flash = Math.max(flash, 0.06); }
      } else if (o.source === 'counter') { amp = o.perfect ? 0.21 : 0.17; syD = 0.25; fov = o.perfect ? -6.5 : -5.5; roll = o.perfect ? 2.2 : 1.8; impact = o.perfect ? 0.70 : 0.55; flash = 0.12; }
      else if (o.source === 'wave') { amp = 0.05; syD = -0.6; fov = -1.5; impact = 0.15; }
      else if (o.source === 'lotus') { amp = o.final ? 0.13 : 0.06; syD = o.final ? -0.85 : -0.7; fov = o.final ? -4.5 : -2.0; roll = o.final ? 1.2 : 0; impact = o.final ? 0.45 : 0.15; }
      else if (o.source === 'shadow') { amp = 0.09; syD = -0.8; fov = -2.5; roll = 0.5; impact = 0.30; }
      else if (o.source === 'slam') { amp = 0.22; syD = -1.0; fov = -6.0; roll = 1.5; impact = 0.60; flash = 0.16; }
      else if (o.source === 'ult') { amp = o.heavy ? 0.30 : 0.05; syD = o.heavy ? -1.0 : -0.5; fov = o.heavy ? -8.0 : -1.5; roll = o.heavy ? 2.8 : 0.3; impact = o.heavy ? 1.0 : 0.15; flash = o.heavy ? 0.3 : 0; }
      else if (o.source === 'boom') { amp = 0.05; syD = -0.6; fov = -1.5; impact = 0.15; }
      if (e.isBoss) amp *= 0.6;
      this.mergePunch(amp * (o.crit ? 1.15 : 1), sx, syD, fov, roll, impact, flash);
      // 斩痕（每击可见的笔锋墨痕；会心 / 终结 / 反击更大并带冲击环）
      if (!o.noCut) {
        const cs = (o.step === 3 ? 2.2 : o.source === 'counter' ? 2.6 : (o.step === 2 ? 1.75 : (o.crit ? 1.9 : 1.4))) * (e.type === 'brute' ? 1.3 : e.isBoss ? 1.5 : 1);
        const hot = o.crit || o.step === 3 || o.source === 'counter' || o.source === 'ult';
        this.fx.cut({ x: e.x - hdx * e.radius * 0.25, y: hy, z: e.z - hdz * e.radius * 0.25, size: cs, dur: o.step === 3 || o.source === 'counter' ? 0.20 : 0.15, angle: Math.atan2(hdz, hdx) + rand(-0.45, 0.45), cross: 1.2 + rand(-0.25, 0.25), color: hot ? PAL.red : PAL.ink, color2: hot ? PAL.paperLight : PAL.ink });
        if (hot) this.fx.shock({ x: e.x, y: hy, z: e.z, size: o.source === 'counter' ? 1.3 : 0.85, grow: 2.3, dur: 0.18, color: PAL.paperLight, alpha: 0.85 });
      }
      this.fx.hit(e.x + hdx * e.radius * 0.35, hy, e.z + hdz * e.radius * 0.35, Math.atan2(hdx, hdz), o.heavy ? 1.65 : 1, o.crit ? [PAL.ink, PAL.red, PAL.redDeep, PAL.ink] : PAL.ink);
      this.audio.hit(!!o.crit, { heavy: !!(o.heavy || o.source === 'counter' || o.source === 'ult' || o.source === 'slam'), step: o.step, source: o.source });
      this.floatText(e.x, hy + e.height * 0.4 + 0.3, e.z, final, o.crit ? 'crit' : '');
      if (o.crit) this.fx.paperSplash(e.x, hy, e.z, 6);
      const prevC = p.combo; p.combo++; p.comboT = p.comboTime; p.comboBump = 1; if (p.combo > this.maxCombo) this.maxCombo = p.combo;
      if (prevC < 10 && p.combo >= 10) this.onComboMilestone(10); else if (prevC < 25 && p.combo >= 25) this.onComboMilestone(25); else if (prevC < 50 && p.combo >= 50) this.onComboMilestone(50); else if (prevC < 100 && p.combo >= 100) this.onComboMilestone(100);
      if (p.combo >= 30) this.unlockAchievement('combo30');
      if (p.ult <= 0) p.energy = Math.min(100, p.energy + 1.2 * p.energyMul);
      if (p.lifeSteal > 0 && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + p.lifeSteal);
      this.score += Math.round(final * (1 + Math.min(p.combo, 60) * 0.02));
      if (e.hp <= 0) this.killEnemy(e, o);
    },

    killEnemy(e, o) {
      if (e.dead) return; e.dead = true; e.hp = 0; o = o || {};
      const p = this.p, feel = !o.noFeel;
      const size = e.isBoss ? 2.9 : e.type === 'brute' ? 1.55 : e.type === 'wolf' ? 0.9 : 1.0;
      this.kills++; this.score += e.score || 20;
      this.save.totalKills = (this.save.totalKills || 0) + 1;
      if (this.save.totalKills === 100) this.unlockAchievement('kills100');
      if (this.save.totalKills === 500) this.unlockAchievement('kills500');
      const cy = (e.fly ? e.y : 0) + (e.ey || 0);
      if (feel) {
        this.killChain = (this.time - this.killChainT <= 1.2) ? (this.killChain || 0) + 1 : 1; this.killChainT = this.time;
        if (p.ult <= 0) p.energy = Math.min(100, p.energy + (3.0 + 0.5 * Math.min(5, this.killChain - 1)) * p.energyMul);
      } else if (p.ult <= 0) p.energy = Math.min(100, p.energy + 3.0 * p.energyMul);
      p.combo++; p.comboT = p.comboTime; p.comboBump = 1; if (p.combo > this.maxCombo) this.maxCombo = p.combo;
      if (!o.silent) this.audio.kill(p.combo);
      const chainK = 1 + 0.05 * Math.min(4, Math.max(0, (this.killChain || 1) - 1));
      this.fx.kill(e.x, e.z, size * chainK, PAL.ink, e.isBoss);
      this.fx.impact({ x: e.x, y: 1.1 + cy, z: e.z, size: e.isBoss ? 5.5 : size * 2.2, color: e.isBoss ? PAL.red : PAL.ink, dur: e.isBoss ? 0.4 : 0.24 });
      if (e.type === 'brute' || e.isBoss) this.fx.pillar({ x: e.x, z: e.z, h: e.isBoss ? 10 : 5.5, w: e.isBoss ? 1.8 : 0.9, dur: 0.6, color: PAL.ink, lean: 0.8 });
      this.shake = Math.max(this.shake, e.isBoss ? 1.5 : (e.type === 'brute' ? 0.55 : 0.18));
      if (feel) {
        // 击杀顿帧 / 镜头 / 斩痕 / 地裂
        const hk = e.isBoss ? 0.32 : e.type === 'brute' ? 0.085 : e.elite ? 0.07 : 0.055;
        this.queueHitstop(hk, e.isBoss); this._pendKills++;
        const kx = o.dirX !== undefined ? o.dirX : (e.x - p.x), kz = o.dirZ !== undefined ? o.dirZ : (e.z - p.z), kd = Math.hypot(kx, kz) || 1;
        const ksx = this.hitDirToScreen(kx / kd, kz / kd);
        const kAmp = (e.isBoss ? 0.32 : e.type === 'brute' ? 0.10 : e.elite ? 0.08 : 0.07) * chainK;
        this.mergePunch(kAmp, e.isBoss ? 0 : ksx, -0.5, e.isBoss ? -8.5 : (e.type === 'brute' ? -3.8 : e.elite ? -3.4 : -3.0), e.isBoss ? 3.0 : (e.type === 'brute' ? 0.9 : e.elite ? 0.8 : 0.6), e.isBoss ? 0.95 : e.type === 'brute' ? 0.55 : 0.40, e.isBoss ? 0.40 : e.type === 'brute' ? 0.14 : 0.08);
        const ky = 1.2 + cy;
        this.fx.cut({ x: e.x, y: ky, z: e.z, size: e.isBoss ? 4.6 : e.elite ? 2.8 : e.type === 'brute' ? 3.2 : 2.4, dur: 0.22, color: PAL.ink, color2: e.isBoss ? PAL.red : PAL.redBright, angle: rand(0, TAU), cross: 1.3 });
        this.fx.shock({ x: e.x, y: ky, z: e.z, size: e.isBoss ? 2.6 : e.elite ? 1.3 : 1.0, grow: 2.4, dur: e.isBoss ? 0.3 : 0.2, color: e.isBoss ? PAL.red : PAL.paperLight, alpha: 0.88 });
        if (e.isBoss) this.fx.crack({ x: e.x, z: e.z, r: 4.2, dur: 2.4, color2: PAL.redBright, arms: 9 });
        else if (e.type === 'brute') this.fx.crack({ x: e.x, z: e.z, r: 2.4, dur: 1.6 });
        else if (Math.random() < 0.25 && !this.juiceLite()) this.fx.crack({ x: e.x, z: e.z, r: 1.5, dur: 1.0, arms: 6 });
      }
      // 尸体飞退：保留 group 由 updateEnemies 播放短暂翻飞/缩小后再移除；首领/清场击杀则立即隐藏
      if (!e.isBoss && !o.noFling) {
        const kv = Math.min(16, 5.5 + (o.knock || 4) * 0.9) * (e.elite ? 0.7 : 1);
        e.deathT = 0; e.deathDur = (e.elite ? 0.20 : 0.15) + (e.type === 'brute' ? 0.09 : 0);
        e.deathVX = (o.dirX || 0) * kv; e.deathVZ = (o.dirZ || 0) * kv; e.deathRoll = rand(-0.8, 0.8); e.deathSpin = rand(-3.5, 3.5); e.group.visible = true;
      } else e.group.visible = false;
      if (e.hpBar) e.hpBar.visible = false; if (e.shadow) e.shadow.visible = false;
      this.dropLoot(e);
      if (p.killBoom > 0 && !o.noBoom && !e.isBoss) this.after(0.07, () => this.killBoomBlast(e.x, e.z, p.killBoom));
      if (e.isBoss) this.floatChar('破', 'red', window.innerWidth * 0.5, window.innerHeight * 0.32, 156);
      else if (feel && Math.random() < (e.type === 'brute' ? 0.85 : 0.2)) { const pos = this.project(e.x, 2.0 + cy, e.z); if (pos.ok) this.floatChar(Math.random() < 0.5 ? '斩' : (Math.random() < 0.5 ? '墨' : '散'), Math.random() < 0.3 ? 'red' : '', pos.x, pos.y - 26, e.type === 'brute' ? 88 : 62); }
      if (e.isBoss) this.onBossDefeated(e);
    },


    killBoomBlast(x, z, stacks) {
      const p = this.p; const R = 4.4, dmg = 10 * stacks * p.dmgMul;
      this.fx.ring({ x, z, r0: 0.5, r1: R, dur: 0.4, color: PAL.red, thick: 0.16, fill: 0.3 });
      this.fx.impact({ x, y: 1.0, z, size: 2.6, color: PAL.red, dur: 0.24 });
      this.fx.splat(x, z, 2.0, PAL.red, 14);
      this.fx.particles.burst({ x, y: 0.8, z, count: 16, speed: [3, 8.5], size: [0.4, 1.2], life: [0.3, 0.6], color: [PAL.ink, PAL.red], up: 3, radius: 0.5, gravity: 10 });
      this.audio.boom();
      for (const e of this.enemies.slice()) {
        if (e.dead) continue; const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz);
        if (d - e.radius <= R) this.damageEnemy(e, dmg, { dirX: dx / (d || 1), dirZ: dz / (d || 1), knock: 5, crit: false, source: 'boom', noBoom: true, launch: 2 });
      }
      this.clearProjectilesAround(x, z, R);
    },

    dropLoot(e) {
      const xpTotal = e.xp || 6; const count = e.isBoss ? 16 : e.type === 'brute' ? 6 : e.type === 'wolf' ? 2 : 3; const per = xpTotal / count;
      for (let i = 0; i < count; i++) this.spawnPickup(e.x, e.z, 'xp', per);
      let healChance = e.isBoss ? 1 : e.type === 'brute' ? 0.3 : e.type === 'guard' ? 0.15 : e.type === 'puppet' ? 0.06 : 0.04;
      const healN = e.isBoss ? 2 : 1;
      for (let i = 0; i < healN; i++) if (Math.random() < healChance) this.spawnPickup(e.x, e.z, 'heal', 24);
    },

    // ================= 掉落物 =================
    spawnPickup(x, z, type, value) {
      const o = this.pickups.find(q => !q.active); if (!o) return;
      const a = rand(0, TAU), sp = rand(1.6, 5.2);
      o.active = true; o.type = type; o.value = value; o.age = 0;
      o.x = x + rand(-0.3, 0.3); o.z = z + rand(-0.3, 0.3); o.y = rand(0.4, 0.9);
      o.vx = Math.cos(a) * sp; o.vz = Math.sin(a) * sp; o.vy = rand(4.5, 7.8);
      o.mesh.visible = true; o.mesh.material.color.set(type === 'heal' ? PAL.redBright : 0x17171b);
      o.mesh.scale.setScalar(type === 'heal' ? 0.25 : 0.16); o.mesh.position.set(o.x, o.y, o.z);
    },
    updatePickups(dt) {
      if (dt <= 0) return; const p = this.p;
      for (const o of this.pickups) {
        if (!o.active) continue;
        o.age += dt;
        const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 0.001;
        const pullR = o.type === 'heal' ? 6.5 : 5.6;
        if (!p.dead && (d < pullR || o.age > 2.4)) {
          if (o.age > 2.4 && d > 0.9) { const st = Math.min(d, 10 * dt); o.x += dx / d * st; o.z += dz / d * st; o.vx *= 0.9; o.vz *= 0.9; }
          else { o.vx += dx / d * 64 * dt; o.vz += dz / d * 64 * dt; o.vx *= Math.max(0, 1 - 3 * dt); o.vz *= Math.max(0, 1 - 3 * dt); }
          o.vy = Math.max(o.vy, 0);
        } else { o.vx *= Math.max(0, 1 - 4 * dt); o.vz *= Math.max(0, 1 - 4 * dt); }
        o.x += o.vx * dt; o.z += o.vz * dt;
        o.vy -= 16 * dt; o.y += o.vy * dt; if (o.y < 0.28) { o.y = 0.28; o.vy *= -0.35; }
        this.clampArena(o, 0.45);
        o.mesh.position.set(o.x, o.y + Math.sin(this.time * 6 + o.x * 3) * 0.05, o.z);
        o.mesh.rotation.y += dt * 4;
        if (!p.dead && d < 0.95 && o.age > 0.2) {
          o.active = false; o.mesh.visible = false;
          if (o.type === 'xp') {
            this.addXp(o.value); this.audio.pickup(p.combo);
            this.fx.particles.spawn({ x: p.x, y: 1.1, z: p.z, vx: rand(-1, 1), vy: rand(1, 2.5), vz: rand(-1, 1), life: 0.3, size: 0.35, color: PAL.ink, alpha: 0.6, gravity: 0 });
          } else {
            p.hp = Math.min(p.maxHp, p.hp + o.value);
            this.floatText(p.x, 2.3, p.z, '+' + o.value, 'heal'); this.audio.heal();
            this.fx.particles.burst({ x: p.x, y: 1.2, z: p.z, count: 10, speed: [1, 4], size: [0.4, 1.0], life: [0.4, 0.8], color: [PAL.red, PAL.redBright, PAL.paperLight], up: 2.4, radius: 0.5, gravity: 2 });
          }
        }
      }
    },
    addXp(n) {
      const p = this.p; p.xp += n;
      while (p.xp >= p.xpNeed) { p.xp -= p.xpNeed; p.level++; p.xpNeed = Math.round(p.xpNeed * 1.22 + 12); this.pendingBoons++; p.hp = Math.min(p.maxHp, p.hp + 10); }
      if (this.pendingBoons > 0 && this.state === 'playing' && !p.dead && !this.transition && p.ult <= 0) this.openBoon();
    },

    // ================= 顿悟（三选一） =================
    openBoon() {
      if (this.state !== 'playing' || this.transition || (this.p && this.p.ult > 0)) return;
      const p = this.p; const pool = D.boons.filter(b => (p.boons[b.id] || 0) < b.max);
      if (pool.length === 0) { p.maxHp += 10; p.hp += 10; this.pendingBoons = 0; return; }
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      const picks = pool.slice(0, 3); this.boonChoices = picks;
      this.state = 'boon'; this.setPlayingClass(false); this.aimRing.visible = false; this.aimDot.visible = false; this.unlock();
      this.boonGuard = 0.75; this.mouse.leftDown = false; this.keys = {}; this.hitstop = 0; if (this.clearPending) this.clearPending();
      const cardsEl = this.ui['boon-cards']; cardsEl.classList.add('locked');
      const hintEl = document.querySelector('.boon-hint'); if (hintEl) { hintEl.dataset.normal = '点击卷帖，或按 <b>1</b> <b>2</b> <b>3</b> 择之'; hintEl.innerHTML = '定 神 片 刻 …'; }
      this.audio.levelup(); if (this.audio.boonReveal) this.audio.boonReveal(); this.warmFx = 1; this.flash = 0.3; this.showStamp('悟', true);
      this.ui['subtitle'].classList.remove('on'); clearTimeout(this._sayT); this.ui['tip-line'].classList.add('fade');
      this.fx.ring({ x: p.x, z: p.z, r0: 0.5, r1: 8.5, dur: 0.7, color: PAL.ink, thick: 0.22, fill: 0.4 });
      this.fx.ring({ x: p.x, z: p.z, r0: 0.3, r1: 4.6, dur: 0.55, color: PAL.red, thick: 0.12, fill: 0.4 });
      this.fx.glyph({ char: '悟', x: p.x, z: p.z, size: 5.5, style: 'sealChar', dur: 2.6, alpha: 0.8 });
      this.fx.paperSplash(p.x, 1.4, p.z, 18);
      this.ui['boon-cards'].innerHTML = picks.map((b, i) => {
        const cur = p.boons[b.id] || 0;
        return `<div class="boon-card" data-id="${b.id}" style="animation-delay:${(0.06 + i * 0.09).toFixed(2)}s">
          <div class="boon-num">${i + 1}</div><div class="boon-stamp">悟</div>
          <div class="boon-glyph">${b.glyph}</div><div class="boon-name">${b.name}</div>
          <div class="boon-desc">${b.desc}</div><div class="boon-stack">已修 ${cur} 重 · 上限 ${b.max} 重</div></div>`;
      }).join('');
      this.ui['screen-boon'].classList.remove('hidden');
    },
    unlockBoonUI() {
      this.ui['boon-cards'].classList.remove('locked');
      const hintEl = document.querySelector('.boon-hint'); if (hintEl) hintEl.innerHTML = hintEl.dataset.normal || '点击卷帖，或按 <b>1</b> <b>2</b> <b>3</b> 择之';
    },
    chooseBoonByIndex(i) { if (this.state === 'boon' && (this.boonGuard || 0) <= 0 && this.boonChoices && this.boonChoices[i]) this.chooseBoon(this.boonChoices[i].id); },
    chooseBoon(id) {
      if (this.state !== 'boon' || (this.boonGuard || 0) > 0) return;
      const b = this.boonChoices.find(x => x.id === id); if (!b) return;
      const p = this.p; const n = (p.boons[id] || 0) + 1; p.boons[id] = n;
      switch (id) {
        case 'sword': p.dmgMul *= 1.2; break;
        case 'wind': p.atkSpd *= 1.14; p.moveMul *= 1.08; break;
        case 'iron': p.maxHp += 30; p.hp = Math.min(p.maxHp, p.hp + 30); break;
        case 'drink': p.lifeSteal += 1.5; break;
        case 'burst': p.killBoom += 1; break;
        case 'snow': p.dashCdMax *= 0.8; break;
        case 'inkheart': p.crit += 0.12; break;
        case 'return': p.skillCdMax *= 0.84; p.skillMul *= 1.12; p.skillRangeMul *= 1.12; break;
        case 'gather': p.energyMul *= 1.25; p.ultDmgMul *= 1.22; break;
        case 'chain': p.comboMul *= 2; p.comboTime += 1; break;
        case 'splash': p.skillCdMax *= 0.9; p.skillMul *= 1.2; break;
        case 'dragon': p.dragonMul *= 1.2; p.energyMul *= 1.1; break;
      }
      if (this.run) { this.run.boonStacks = Object.values(p.boons).reduce((a, b) => a + b, 0); if (this.run.boonStacks >= 10) this.unlockAchievement('boons10'); }
      this.audio.click(); this.audio.heal(); if (this.audio.boonPick) this.audio.boonPick();
      this.flash = 0.26; this.warmFx = 0.7; this.pendingBoons = Math.max(0, this.pendingBoons - 1);
      this.floatChar(b.glyph, 'red', window.innerWidth * 0.5, window.innerHeight * 0.24, 100);
      this.ui['screen-boon'].classList.add('hidden');
      if (this.pendingBoons > 0) this.openBoon();
      else { this.state = 'playing'; this.setPlayingClass(true); this.last = performance.now(); this.requestLock(); }
    },

    // ================= 墨网迟滞区 =================
    spawnWebZone(x, z, r, dur, dmg) {
      if (!this.webZones) this.webZones = [];
      if (this.webZones.length > 6) this.webZones.shift();
      this.webZones.push({ x, z, r, t: dur, dur, pulseT: 0.5 });
      this.fx.ring({ x, z, r0: 0.4, r1: r, dur: 0.4, color: PAL.ink, thick: 0.16, fill: 0.3 });
      this.fx.impact({ x, y: 0.8, z, size: r * 1.05, color: PAL.ink, dur: 0.24, alpha: 0.72 });
      this.fx.splat(x, z, r * 0.55, 0x1f1f26, dur + 3); this.fx.splat(x + rand(-1, 1), z + rand(-1, 1), r * 0.4, 0x2c2c36, dur + 2);
      this.fx.particles.burst({ x, y: 0.4, z, count: 16, speed: [2, 6], size: [0.4, 1.0], life: [0.3, 0.6], color: [PAL.ink, 0x2a2a32], up: 2, radius: r * 0.6, gravity: 8 });
      this.audio.web();
      const p = this.p;
      if (Math.hypot(p.x - x, p.z - z) < r + 0.3) { if (this.damagePlayer(dmg, p.x - x, p.z - z)) p.slowT = Math.max(p.slowT || 0, 1.5); }
    },
    updateWebZones(dt) {
      if (!this.webZones || this.webZones.length === 0) return;
      const p = this.p;
      for (let i = this.webZones.length - 1; i >= 0; i--) {
        const w = this.webZones[i]; if (dt > 0) { w.t -= dt; w.pulseT -= dt; }
        if (w.pulseT <= 0) { w.pulseT = 1.0; this.fx.ring({ x: w.x, z: w.z, r0: 0.4, r1: w.r, dur: 0.8, color: 0x2c2c34, thick: 0.06, fill: 0, alpha: 0.5 }); }
        if (!p.dead && Math.hypot(p.x - w.x, p.z - w.z) < w.r) p.slowT = Math.max(p.slowT || 0, 0.4);
        if (dt > 0 && w.t <= 0) this.webZones.splice(i, 1);
      }
    },

    // ================= 敌方弹丸 =================
    fireProjectile(x, y, z, dx, dz, speed, dmg, opts) {
      const pr = this.projectiles.find(q => !q.active); if (!pr) return;
      const l = Math.hypot(dx, dz) || 1; opts = opts || {};
      pr.active = true; pr.x = x; pr.y = y; pr.z = z; pr.vx = dx / l * speed; pr.vz = dz / l * speed;
      pr.dmg = dmg; pr.r = opts.r || 0.42; pr.life = opts.life || 5.5; pr.trailT = 0;
      pr.mesh.visible = true; pr.mesh.position.set(x, y, z); pr.mesh.rotation.y = Math.atan2(pr.vx, pr.vz);
    },
    updateProjectiles(dt) {
      if (dt <= 0) return; const p = this.p;
      for (const pr of this.projectiles) {
        if (!pr.active) continue;
        pr.life -= dt; pr.x += pr.vx * dt; pr.z += pr.vz * dt; pr.trailT -= dt;
        if (pr.trailT <= 0) {
          pr.trailT = 0.035;
          this.fx.particles.spawn({ x: pr.x + rand(-0.1, 0.1), y: pr.y + rand(-0.1, 0.1), z: pr.z + rand(-0.1, 0.1), vx: -pr.vx * 0.08 + rand(-0.5, 0.5), vy: rand(-0.3, 0.5), vz: -pr.vz * 0.08 + rand(-0.5, 0.5), life: rand(0.2, 0.45), size: rand(0.3, 0.7), color: Math.random() < 0.25 ? PAL.redDeep : PAL.ink, alpha: 0.55, gravity: 1.0, drag: 2 });
        }
        pr.mesh.position.set(pr.x, pr.y, pr.z); pr.mesh.rotation.y = Math.atan2(pr.vx, pr.vz); pr.mesh.rotation.z += dt * 7;
        if (pr.life <= 0 || Math.hypot(pr.x, pr.z) > ARENA_R + 2.5) { this.deactivateProjectile(pr, false); continue; }
        if (!p.dead && Math.hypot(pr.x - p.x, pr.z - p.z) < pr.r + p.radius * 0.72) {
          if (this.damagePlayer(pr.dmg, pr.vx, pr.vz)) this.deactivateProjectile(pr, true);
        }
      }
    },
    deactivateProjectile(pr, fx) {
      pr.active = false; pr.mesh.visible = false;
      if (fx) { this.fx.particles.burst({ x: pr.x, y: pr.y, z: pr.z, count: 6, speed: [1, 4], size: [0.3, 0.8], life: [0.2, 0.45], color: PAL.ink, up: 1.5, radius: 0.2, gravity: 6 }); this.fx.splat(pr.x, pr.z, 0.7, PAL.ink, 8); }
    },
    clearProjectilesInArc(x, z, dir, range, halfArc, full) {
      let n = 0;
      for (const pr of this.projectiles) {
        if (!pr.active) continue;
        const dx = pr.x - x, dz = pr.z - z, d = Math.hypot(dx, dz);
        if (d > range) continue;
        if (!full && Math.acos(clamp((dx * dir.x + dz * dir.z) / (d || 1), -1, 1)) > halfArc) continue;
        this.deactivateProjectile(pr, true); n++;
        this.p.energy = Math.min(100, this.p.energy + 0.8);
      }
      if (n > 0) { this.fx.paperSplash(x, 1.2, z, 4); if (this.audio.projectileCut) this.audio.projectileCut(n); }
    },
    clearProjectilesAround(x, z, r) {
      let n = 0;
      for (const pr of this.projectiles) {
        if (!pr.active) continue;
        if (Math.hypot(pr.x - x, pr.z - z) <= r) { this.deactivateProjectile(pr, true); n++; }
      }
      if (n > 0 && this.audio.projectileCut) this.audio.projectileCut(n);
    },

    // ================= 主角受击 / 阵亡 =================
    damagePlayer(dmg, dirX, dirZ) {
      const p = this.p;
      if (p.dead || p.ult > 0 || this.state !== 'playing') return false;
      if (p.invuln > 0) {
        if (p.dashT > 0 && !p.perfectDone) this.perfectDodge(dirX, dirZ);
        return false;
      }
      if (this.run) this.run.noHit = false;
      const final = Math.max(1, Math.round(dmg));
      p.hp -= final; p.invuln = 0.68; p.hurtT = 0.45; p.combo = 0; p.comboT = 0; this.killChain = 0;
      const l = Math.hypot(dirX, dirZ) || 1; p.kx += dirX / l * 7.5; p.kz += dirZ / l * 7.5;
      this.hurtFlash = Math.min(1, this.hurtFlash + 0.95); this.shake = Math.max(this.shake, 0.7);
      this.audio.hurt();
      this.queueHitstop(0.05); this.mergePunch(0.15, -this.hitDirToScreen(dirX, dirZ), -0.35, 2.2, 1.6, 0.40, 0.10);
      this.fx.cut({ x: p.x, y: 1.3, z: p.z, size: 2.0, dur: 0.18, color: PAL.red, color2: PAL.paperLight, angle: rand(0, TAU) });
      this.fx.impact({ x: p.x, y: 1.3, z: p.z, size: 2.2, color: PAL.red, dur: 0.26 });
      this.fx.shock({ x: p.x, y: 1.3, z: p.z, size: 0.9, grow: 2.1, dur: 0.18, color: PAL.red, alpha: 0.8 });
      this.fx.particles.burst({ x: p.x, y: 1.2, z: p.z, count: 14, speed: [2, 7], size: [0.4, 1.0], life: [0.3, 0.6], color: [PAL.ink, PAL.red], up: 3, radius: 0.4, gravity: 10 });
      this.fx.splat(p.x, p.z, 1.3, PAL.red, 10);
      this.floatText(p.x, 2.3, p.z, '-' + final, 'hurt');
      if (p.attack) { p.attack = null; p.queued = false; }
      if (p.heavy) p.heavy = null;
      if (p.skillCast) p.skillCast = null;
      if (p.hp <= 0) { p.hp = 0; this.playerDie(); }
      return true;
    },
    playerDie() {
      const p = this.p; p.dead = true; p.deadT = 0;
      this.state = 'dying'; this.setPlayingClass(false); this.aimRing.visible = false; this.aimDot.visible = false; this.unlock();
      this.audio.death(); this.audio.setCombat(false); if (this.audio.lowHp) this.audio.lowHp(0, 1);
      this.showStamp('陨', true); this.flash = 0.35;
      this.fx.dragon.stop(); if (this.fx.beasts) this.fx.beasts.stop();
      if (this.hideUltCine) this.hideUltCine();
      this.resetFeel(); this.camKick(0.18, 0, -1, 5.0, 2.0, 0.5);
      this.fx.kill(p.x, p.z, 1.5, PAL.ink, false); this.fx.splat(p.x, p.z, 3.0, PAL.red, 26);
      this.shake = 1.0; this.hitstop = 0; p.ult = 0;
      this.fx.teleCircles.clear(); this.fx.teleLines.clear(); this.timers.length = 0;
      const enso = $('ult-enso'); if (enso) enso.classList.remove('show');
    },
    updateDying(dt) {
      const p = this.p; p.deadT += dt;
      this.camDist = lerp(this.camDist, 9.0, 1 - Math.exp(-1.2 * dt));
      this.updateCamera(dt, true);
      this.animatePlayer(dt);
      this.updateHUD(dt);
      if (p.deadT > 1.55) this.showOver();
    },
    showOver() {
      if (this.state === 'over') return;
      this.state = 'over'; this._overAt = this.time; this.audio.setCombat(false); this.unlock();
      this.save.best = Math.max(this.save.best, this.score); this.save.bestCombo = Math.max(this.save.bestCombo, this.maxCombo); this.writeSave();
      const act = this.endless ? '无尽 · 墨渊回响' : D.acts[this.actIndex].label;
      const layerTxt = this.endless ? ('无尽 · 第 ' + Math.max(1, this.endlessWave || 1) + ' 阵') : ((this.run ? this.run.layersCleared : 0) + ' / 9 层');
      this.ui['over-stats'].innerHTML =
        `<div class="over-stat"><span>止 步 之 处</span><b>${act}</b></div>
         <div class="over-stat"><span>通 过 层 数</span><b>${layerTxt}</b></div>
         <div class="over-stat"><span>斩 妖</span><b>${this.kills}</b></div>
         <div class="over-stat"><span>最 高 连 斩</span><b>${this.maxCombo}</b></div>
         <div class="over-stat"><span>墨 痕</span><b class="red">${this.score}</b></div>
         <div class="over-stat"><span>最 佳 层 数</span><b>${this.save.bestLayers || 0} / 9 层</b></div>`;
      this.setPlayingClass(false); this.ui.hud.classList.remove('show');
      this.ui['screen-over'].classList.remove('hidden');
    },

    // ================= 首领伏诛 =================
    onBossDefeated(e) {
      this.clearing = true; this.bossWave = false; this.boss = null;
      this.timers.length = 0; this.fx.teleCircles.clear(); this.fx.teleLines.clear(); this.fx.dragon.stop(); if (this.fx.beasts) this.fx.beasts.stop();
      for (const pr of this.projectiles) { if (pr.active) this.deactivateProjectile(pr, true); }
      this.save.totalBosses = (this.save.totalBosses || 0) + 1; this.writeSave();
      this.p.invuln = 6; this.shake = 1.6; this.flash = 0.75; this.hitstop = 0; this.queueHitstop(0.32, true); this.mergePunch(0.32, 0, -1.0, -8.5, 3.0, 0.95, 0.4);
      this.audio.slam(1.35); this.audio.victory(); if (this.audio.setBoss) this.audio.setBoss(false);
      this.showStamp('破', false);
      this.fx.glyph({ char: '破', x: e.x, z: e.z, size: 12, style: 'seal', dur: 4.2, alpha: 0.9 });
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rand(-0.3, 0.3), d = rand(2.5, 8); this.fx.pillar({ x: e.x + Math.cos(a) * d, z: e.z + Math.sin(a) * d, h: rand(4, 9), w: rand(0.7, 1.3), dur: 0.8, delay: rand(0, 0.2), color: i % 3 === 0 ? PAL.redDeep : PAL.ink, lean: 1.0 }); }
      if (e.deathLine) this.say('<b>' + e.name + '</b>　' + e.deathLine, 3600);
      for (const o of this.enemies.slice()) { if (o.dead || o === e) continue; this.killEnemy(o, { noBoom: true, silent: true, noFeel: true, noFling: true }); }
      if (e.isMid && !this.endless) {
        this.after(1.8, () => {
          if (this.state !== 'playing') return;
          this.clearing = false; this.bossWave = false; this.waveIdx++;
          const act = D.acts[this.actIndex]; let nextArea = 2;
          if (this.waveIdx < act.waves.length) nextArea = this.areaForWave(act, this.waveIdx);
          this.waveState = 'intermission';
          if (nextArea !== this.areaIdx) { this.waveTimer = 999; this.ui['wave-label'].textContent = '此 处 已 清 · 墨 门 将 启'; this.after(0.7, () => { if (this.state === 'playing' && this.waveState === 'intermission') this.openGate(nextArea); }); }
          else this.waveTimer = 1.3;
        });
      } else this.after(2.5, () => { if (this.state === 'playing') this.actClear(); });
    },
    actClear() {
      if (this.endless) { this.clearing = false; this.waveIdx++; this.waveState = 'intermission'; this.waveTimer = 1.8; return; }
      this.clearing = false;
      const clearedLayers = this.actIndex * 3 + 3;
      if (this.run) { this.run.layersCleared = Math.max(this.run.layersCleared || 0, clearedLayers); this.run.actsCleared = Math.max(this.run.actsCleared || 0, this.actIndex + 1); if (this.run.noHit) this.unlockAchievement('nohit'); }
      this.save.bestLayers = Math.max(this.save.bestLayers || 0, clearedLayers);
      this.save.bestActs = Math.max(this.save.bestActs || 0, this.actIndex + 1);
      this.unlockAchievement('act' + (this.actIndex + 1));
      this.writeSave();
      this.audio.setCombat(false); this.setPlayingClass(false); this.ui['boss-bar'].classList.add('hidden');
      this.aimRing.visible = false; this.aimDot.visible = false; this.unlock();
      if (this.actIndex < 2) this.showStory('clear' + (this.actIndex + 1), () => this.beginAct(this.actIndex + 1));
      else {
        this.save.endlessUnlocked = true; this.save.best = Math.max(this.save.best, this.score); this.save.bestCombo = Math.max(this.save.bestCombo, this.maxCombo); this.writeSave();
        this.audio.victory(); if (this.audio.ending) this.audio.ending();
        this.showStory('ending', () => { this.resetRun(true); this.startEndless(); this.requestLock(); });
      }
    },

    // ================= 清场 =================
    clearBattlefield() {
      for (const e of this.enemies) {
        if (e.group) this.scene.remove(e.group);
        if (e.hpBar) this.scene.remove(e.hpBar);
        if (e.shadow) this.scene.remove(e.shadow);
      }
      this.enemies.length = 0; this.boss = null; this.bossWave = false; this.clearing = false; this.pendingSpawns = 0;
      if (this.projectiles) for (const pr of this.projectiles) { pr.active = false; pr.mesh.visible = false; }
      if (this.pickups) for (const o of this.pickups) { o.active = false; o.mesh.visible = false; }
      this.timers.length = 0; this.transition = null; this.inkWipe = 0; this.gate.active = false;
      this.webZones = []; this.slowmoT = 0;
      if (this.gateGroup) this.gateGroup.visible = false;
      if (this.gateHint) this.gateHint.classList.add('hidden');
      if (this.world) { this.world.theme.position.y = 0; this.world.theme.position.x = 0; }
      if (this.fx) this.fx.clearTransient();
      if (this.ui) { this.ui['boss-bar'].classList.add('hidden'); this.ui['subtitle'].classList.remove('on'); }
      if (this.afterimages) for (const a of this.afterimages) { a.active = false; a.group.visible = false; }
      if (this.bladeTrail) this.bladeTrail.reset();
      if (this.clearPending) this.clearPending();
      if (this.fx && this.fx.beasts) this.fx.beasts.stop();
      if (this.audio && this.audio.setBoss) this.audio.setBoss(false);
    },
  });
})();