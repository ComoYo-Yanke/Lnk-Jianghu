/* 墨江湖 · 宣纸后期：墨线勾勒 / 纸纹 / 墨晕暗角 / 受伤与归宗滤镜 */
(function () {
  const PAL = InkFX.PAL;
  class PostFX {
    constructor(renderer) {
      this.renderer = renderer;
      const isWebGL2 = renderer.capabilities.isWebGL2;
      this.rt = new THREE.WebGLRenderTarget(4, 4, {
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType, depthBuffer: true, stencilBuffer: false, samples: isWebGL2 ? 2 : 0,
      });
      this.scene = new THREE.Scene();
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.mat = new THREE.ShaderMaterial({
        depthTest: false, depthWrite: false,
        uniforms: {
          tDiffuse: { value: this.rt.texture }, uRes: { value: new THREE.Vector2(1280, 720) }, uTime: { value: 0 },
          uHurt: { value: 0 }, uUlt: { value: 0 }, uFade: { value: 0 }, uMood: { value: 0 }, uVig: { value: 0.42 }, uFlash: { value: 0 }, uWarm: { value: 0 }, uInkWipe: { value: 0 }, uImpact: { value: 0 },
          uPaper: { value: new THREE.Color(PAL.paper) }, uInk: { value: new THREE.Color(PAL.ink) }, uRed: { value: new THREE.Color(PAL.red) },
        },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: InkFX.GLSL_NOISE + `
          precision highp float;
          uniform sampler2D tDiffuse; uniform vec2 uRes;
          uniform float uTime, uHurt, uUlt, uFade, uMood, uVig, uFlash, uWarm, uInkWipe, uImpact;
          uniform vec3 uPaper, uInk, uRed;
          varying vec2 vUv;
          float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
          void main(){
            vec2 uv = vUv; vec2 texel = 1.0 / uRes;
            vec3 c = texture2D(tDiffuse, uv).rgb;
            // 轻锐化，保持笔墨边缘利落
            vec3 nb = (texture2D(tDiffuse, uv + vec2(texel.x, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(texel.x, 0.0)).rgb
                     + texture2D(tDiffuse, uv + vec2(0.0, texel.y)).rgb + texture2D(tDiffuse, uv - vec2(0.0, texel.y)).rgb) * 0.25;
            c = clamp(c + (c - nb) * 0.42, 0.0, 1.0);
            // 墨线勾勒
            float lx = lum(texture2D(tDiffuse, uv + vec2(texel.x * 1.4, 0.0)).rgb) - lum(texture2D(tDiffuse, uv - vec2(texel.x * 1.4, 0.0)).rgb);
            float ly = lum(texture2D(tDiffuse, uv + vec2(0.0, texel.y * 1.4)).rgb) - lum(texture2D(tDiffuse, uv - vec2(0.0, texel.y * 1.4)).rgb);
            float edge = clamp(sqrt(lx * lx + ly * ly) * 2.6, 0.0, 1.0);
            c = mix(c, c * 0.56, edge * 0.6);
            // 纸纹
            float g1 = hash21(floor(uv * uRes * 0.55));
            float g2 = vnoise(uv * vec2(9.0, 7.0) + 2.0);
            float g3 = vnoise(vec2(uv.x * 6.0 + uv.y * 2.0, uv.y * 90.0));
            c *= 0.955 + 0.07 * (g1 - 0.5) + 0.05 * (g2 - 0.5) + 0.018 * (g3 - 0.5);
            c = mix(c, c * vec3(1.02, 1.0, 0.97), 0.6);
            // 暮色 / 墨渊低饱和压暗
            float tk = clamp(uMood * 0.72, 0.0, 0.82);
            c *= mix(1.0, 0.87, tk);
            c = mix(c, c * vec3(0.9, 0.9, 0.97), clamp(uMood * 0.55, 0.0, 0.6));
            // 不规则墨晕暗角
            vec2 q = (uv - 0.5) * vec2(1.1, 1.0);
            float r = length(q) * 1.36;
            float n = fbm(uv * 3.2 + vec2(uTime * 0.012, 1.0));
            float vig = smoothstep(0.60, 1.1, r + (n - 0.5) * 0.28);
            float dry = smoothstep(0.3, 0.75, vnoise(uv * 26.0 + 4.0));
            float vAmt = uVig + uMood * 0.2 + uUlt * 0.3;
            c = mix(c, uInk, vig * vAmt * (0.55 + 0.4 * dry));
            // 受伤：朱砂自边缘晕开
            float hv = smoothstep(0.32, 1.06, r + (n - 0.5) * 0.3);
            c = mix(c, uRed * 0.78, uHurt * hv * 0.82);
            c = mix(c, vec3(0.76, 0.2, 0.14), uHurt * 0.09);
            // 万墨归宗：墨气纵横
            if(uUlt > 0.001){
              float ang = atan(q.y, q.x);
              float streak = fbm(vec2(ang * 5.0 + 1.3, r * 2.4 - uTime * 0.7));
              float inkmask = smoothstep(0.5, 0.78, streak) * smoothstep(0.22, 0.82, r);
              c = mix(c, uInk, inkmask * uUlt * 0.58);
              c = mix(c, uRed * 0.82, smoothstep(0.55, 1.05, r + (n - 0.5) * 0.3) * uUlt * 0.36);
              float ring = smoothstep(0.035, 0.0, abs(r - 0.56 - 0.1 * sin(uTime * 3.0)));
              c = mix(c, vec3(1.0, 0.95, 0.86), ring * uUlt * 0.22);
            }
            // 顿悟：暖光
            c = mix(c, vec3(1.0, 0.93, 0.8), uWarm * smoothstep(0.9, 0.1, r) * 0.2);
            // 命中冲击帧：短促提对比 + 四周纸白迸边
            if(uImpact > 0.001){
              float snap = smoothstep(0.0, 0.55, uImpact);
              c = mix(c, clamp((c - 0.5) * 1.16 + 0.5, 0.0, 1.0), snap * 0.60);
              float er = smoothstep(0.50, 0.98, r + (n - 0.5) * 0.25);
              c = mix(c, vec3(0.99, 0.96, 0.90), er * snap * 0.24);
            }
            // 墨门穿行：浓墨自纸上晕开，吞没旧景再褪去
            if(uInkWipe > 0.002){
              vec2 q = uv * vec2(1.55, 1.0);
              float n1 = fbm(q * 3.1 + 3.2);
              float n2 = fbm(q * 8.5 + 1.7);
              float m = n1 * 0.72 + n2 * 0.28 + 0.12;
              float edge = uInkWipe * 1.42;
              float inkK = 1.0 - smoothstep(edge - 0.2, edge + 0.05, m);
              float rim = smoothstep(edge - 0.24, edge - 0.05, m) * (1.0 - smoothstep(edge - 0.05, edge + 0.1, m));
              c = mix(c, uRed * 0.85, rim * 0.55);
              c = mix(c, uInk, clamp(inkK, 0.0, 1.0) * 0.985);
            }
            // 白闪
            c = mix(c, vec3(0.99, 0.96, 0.9), uFlash);
            // 淡入淡出宣纸
            c = mix(c, uPaper, uFade);
            gl_FragColor = vec4(c, 1.0);
          }`,
      });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
      quad.frustumCulled = false; this.scene.add(quad);
    }
    setSize(w, h, pr) {
      const W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr));
      this.rt.setSize(W, H); this.mat.uniforms.uRes.value.set(W, H);
    }
    render(scene, camera, time) {
      const r = this.renderer;
      this.mat.uniforms.uTime.value = time;
      r.setRenderTarget(this.rt);
      r.clear();
      r.render(scene, camera);
      r.setRenderTarget(null);
      r.render(this.scene, this.cam);
    }
  }
  window.InkPost = PostFX;
})();