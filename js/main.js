/* 墨江湖 · 启动 */
(function () {
  function boot() {
    try {
      window.game = new Game();
    } catch (err) {
      console.error('BOOT ERROR: ' + (err && err.stack ? err.stack : err));
      const el = document.createElement('div');
      el.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#ece6d6;color:#17171b;font-family:"KaiTi",serif;font-size:22px;z-index:99;text-align:center;padding:40px;line-height:2;';
      el.innerHTML = '画卷展开失败：' + (err && err.message ? err.message : err) + '<br>请使用支持 WebGL 的现代浏览器（Chrome / Edge / Firefox）打开。';
      document.body.appendChild(el);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();