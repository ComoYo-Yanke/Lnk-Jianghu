'use strict';

// 墨江湖 · Electron 主进程（网页版不受影响：index.html 仍可直接用浏览器打开）
// 便携版单文件 exe 由 electron-builder 的 portable 目标生成；存档写在 exe 同目录的 userdata/ 下。
// 支持自检参数：--smoke-test=<png 路径>  [--smoke-wait=<毫秒>]
//   加载游戏 → 等待若干毫秒 → 收集渲染/音频状态并截图 → 写出 .result.json 后退出。

const { app, BrowserWindow, Menu, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const argValue = (name) => {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : null;
};
const smokeTestPath = argValue('smoke-test');
const smokeWaitMs = Math.max(500, Number(argValue('smoke-wait') || 2400));

// 数据目录（真正绿色，不写 C 盘）：
//  · 便携版：exe 旁 userdata/（NSIS portable 会导出 PORTABLE_EXECUTABLE_DIR）
//  · 绿色文件夹版：exe 所在目录可写则放 userdata/，只读目录（如 Program Files）回退系统默认
//  · 开发运行：项目 .tmp/userdata/
const portableDir = process.env.PORTABLE_EXECUTABLE_DIR || null;
try {
  if (portableDir) app.setPath('userData', path.join(portableDir, 'userdata'));
  else if (!app.isPackaged) app.setPath('userData', path.join(__dirname, '.tmp', 'userdata'));
  else {
    try {
      const ud = path.join(path.dirname(app.getPath('exe')), 'userdata');
      fs.mkdirSync(ud, { recursive: true }); fs.accessSync(ud, fs.constants.W_OK); app.setPath('userData', ud);
    } catch (e) { /* 只读目录：保留默认 userData */ }
  }
} catch (e) { /* ignore */ }

app.setAppUserModelId('com.mojanghu.game');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

let win = null;
const consoleErrors = [];

function createWindow() {
  let w = 1600, h = 900;
  try {
    const wa = screen.getPrimaryDisplay().workAreaSize;
    if (wa && wa.width && wa.height) { w = Math.min(1600, Math.max(1024, wa.width - 40)); h = Math.min(900, Math.max(640, wa.height - 64)); }
  } catch (e) { /* ignore */ }
  const iconFile = path.join(__dirname, 'build', 'icon.ico');
  win = new BrowserWindow({
    width: w, height: h, useContentSize: true, minWidth: 1024, minHeight: 640,
    show: false, backgroundColor: '#ece6d6', title: '墨江湖 · 一纸江湖 以墨为剑',
    icon: fs.existsSync(iconFile) ? iconFile : undefined,
    webPreferences: {
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required',
    },
  });
  Menu.setApplicationMenu(null);
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => { try { win.show(); } catch (e) { /* ignore */ } });
  win.on('closed', () => { win = null; });
  win.webContents.on('console-message', (...args) => {
    // Electron 新旧签名兼容：新版是 (event, details)，旧版是 (event, level, message, line, sourceId)
    let level, msg;
    const d = args[1];
    if (d && typeof d === 'object' && 'message' in d) { level = d.level; msg = d.message; }
    else { level = args[1]; msg = args[2]; }
    if (level === 'error' || level === 3) { if (consoleErrors.length < 40) consoleErrors.push(String(msg).slice(0, 300)); }
  });
  win.webContents.on('did-fail-load', (_e, code, desc, url) => console.error('[did-fail-load]', code, desc, url));
  win.webContents.on('render-process-gone', (_e, details) => console.error('[render-process-gone]', details));
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.once('did-finish-load', () => { if (smokeTestPath) runSmokeTest(); });
}

let finished = false;
function finish(code) { if (finished) return; finished = true; app.exit(code); }

async function runSmokeTest() {
  const outPath = path.resolve(smokeTestPath);
  const killer = setTimeout(() => {
    try { fs.writeFileSync(outPath + '.result.json', JSON.stringify({ ok: false, error: 'hard timeout' }), 'utf8'); } catch (e) { /* ignore */ }
    finish(1);
  }, 40000);
  try {
    const t0 = Date.now();
    await new Promise((r) => setTimeout(r, smokeWaitMs));
    // --smoke-play[=<ms>]：自动点进战斗场景并试放一次连斩/大招，用于验证打包后的音频采样与实战渲染
    const playArg = argValue('smoke-play');
    if (playArg !== null) {
      const playWait = Math.max(600, Number(playArg || 1800));
      await win.webContents.executeJavaScript(`(async () => {
        try {
          const g = window.game; g._noLock = true; g.audio.init(); g.hideAllScreens(); g.resetRun(false); g.beginAct(0);
          g.waveState = 'intermission'; g.waveTimer = 999; g.state = 'playing';
          const put = (t, dx, dz) => { g.spawnEnemy(t, dx, dz, { hpMul: 8, dmgMul: 0.05, silentHint: true }); const e = g.enemies[g.enemies.length - 1]; e.hittable = true; e.state = 'chase'; e.spawnT = 2; e.atkCd = 3; };
          put('wolf', -2.2, 5.4); put('puppet', 0.6, 4.8); put('wolf', 2.6, 5.6); put('spider', -3.6, 6.8); put('brute', 1.6, 3.6);
          g.p.energy = 100; g.p.x = 0; g.p.z = 9.5; g.p.facing = Math.PI; g.cam.yaw = Math.PI; g.cam.pitch = 0.3; g.focus.x = 0; g.focus.z = 9.5; g.snapCamera();
          g.ui.banner && g.ui.banner.classList.remove('show');
          g.startAttack('key', 2);
          return true;
        } catch (e) { return String((e && e.stack) || e); }
      })()`, true).catch((e) => String(e));
      await new Promise((r) => setTimeout(r, playWait));
    }
    const state = await win.webContents.executeJavaScript(`(async () => {
      const out = {
        title: document.title, href: location.href,
        hasGame: typeof window.game === 'object' && !!window.game,
        state: (window.game && window.game.state) || null,
        hero: (window.game && window.game.hero && window.game.hero.id) || null,
        scripts: document.scripts.length,
        sfxData: typeof window.SFX_DATA === 'object' && !!window.SFX_DATA,
        enemies: (window.game && window.game.enemies ? window.game.enemies.length : 0),
        waveState: (window.game && window.game.waveState) || null,
        audio: null, webgl: null, viewport: [window.innerWidth, window.innerHeight], dpr: window.devicePixelRatio || 1,
      };
      try {
        const g = window.game, A = g && g.audio;
        if (A) { out.audio = { ctx: A.ctx ? A.ctx.state : 'none', samples: A.samples ? Object.keys(A.samples).reduce((s, k) => s + A.samples[k].length, 0) : 0, keys: A.samples ? Object.keys(A.samples).length : 0, pending: A.samplesLoading || 0, master: A.master ? +A.master.gain.value.toFixed(2) : null, ambAct: A.ambAct || null, active: A.active || 0 }; }
      } catch (e) { out.audioError = String(e); }
      try { const c = document.createElement('canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl'); out.webgl = gl ? { ok: true, ver: gl.getParameter(gl.VERSION) } : { ok: false }; } catch (e) { out.webgl = { ok: false, err: String(e) }; }
      return out;
    })()`, true).catch((e) => ({ error: String((e && e.stack) || e) }));
    const image = await win.webContents.capturePage();
    const png = image.toPNG();
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, png);
    const result = {
      ok: !!(state && !state.error && state.hasGame && state.webgl && state.webgl.ok && png.length > 8000 && consoleErrors.length === 0),
      png: outPath, pngBytes: png.length, pngSize: image.getSize(), elapsedMs: Date.now() - t0,
      isPackaged: app.isPackaged, userData: app.getPath('userData'),
      versions: { electron: process.versions.electron, chrome: process.versions.chrome },
      state, consoleErrors,
    };
    clearTimeout(killer);
    fs.writeFileSync(outPath + '.result.json', JSON.stringify(result, null, 2), 'utf8');
    console.log('SMOKE_RESULT ' + JSON.stringify(result));
    finish(result.ok ? 0 : 2);
  } catch (e) {
    clearTimeout(killer);
    try { fs.writeFileSync(outPath + '.result.json', JSON.stringify({ ok: false, error: String((e && e.stack) || e) }), 'utf8'); } catch (e2) { /* ignore */ }
    finish(1);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
  });
  app.whenReady().then(createWindow);
}
app.on('window-all-closed', () => app.quit());