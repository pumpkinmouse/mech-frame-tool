/* 撃つときのエフェクト (プレビュー用。GLB には入らない)
   current(): 部品に沿って走る電流。burst(): 筒先のエネルギーの放出 */
window.WeaponFx = function (T) {
  // ---- 帯 (視線に向く太さのある線)。芯は白く、まわりに色のにじみ
  const VS = `
    attribute vec3 aDir;
    uniform float width;
    varying vec2 arc;
    void main() {
      arc = uv;
      vec4 p = modelViewMatrix * vec4(position, 1.);
      vec2 d = (modelViewMatrix * vec4(aDir, 0.)).xy;
      vec2 n = vec2(-d.y, d.x) * inversesqrt(max(dot(d, d), 1.e-14));
      p.xy += n * length(modelViewMatrix[1].xyz) * width * arc.x * sqrt(max(arc.y, 0.));
      gl_Position = projectionMatrix * p;
    }`;
  const FS = `
    uniform vec3 tint;
    uniform float energy;
    varying vec2 arc;
    void main() {
      float d = abs(arc.x);
      float w = max(0.12, 0.45 * fwidth(arc.x));
      float core = exp(-d*d / (w*w)) * (0.12 / w);
      float halo = exp(-4.5*d) * (1. - smoothstep(0.6, 1., d));
      gl_FragColor = vec4((vec3(3.2)*core + tint*(8.*core + 1.8*halo)) * max(arc.y, 0.) * energy, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  class Ribbon {
    constructor(lens) {
      this.lens = lens; this.starts = [];
      let n = 0; for (const l of lens) { this.starts.push(n); n += l + 1; }
      const g = new T.BufferGeometry(), A = (k, s) => { const a = new T.BufferAttribute(new Float32Array(n * 2 * s), s).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; };
      this.pos = A("position", 3); this.dir = A("aDir", 3); this.uv = A("uv", 2);
      const idx = []; lens.forEach((l, j) => { for (let i = 0; i < l; i++) { const k = 2 * (this.starts[j] + i); idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } });
      g.setIndex(idx);
      this.mat = new T.ShaderMaterial({ uniforms: { tint: { value: new T.Color("#7fd8ff") }, width: { value: 0.05 }, energy: { value: 1 } }, vertexShader: VS, fragmentShader: FS, transparent: true, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false });
      this.mat.forceSinglePass = true;
      this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.userData.preview = true;
      this.tmp = new T.Vector3();
    }
    line(j, pts, gains) {   // pts: 長さ lens[j]+1 の点、gains: 明るさ (0 で見えない)
      const s = this.starts[j], l = this.lens[j];
      for (let i = 0; i <= l; i++) {
        const p = pts[i], d = this.tmp.subVectors(pts[Math.min(l, i + 1)], pts[Math.max(0, i - 1)]);
        for (let e = 0; e < 2; e++) { const v = 2 * (s + i) + e; this.pos.setXYZ(v, p.x, p.y, p.z); this.dir.setXYZ(v, d.x, d.y, d.z); this.uv.setXY(v, e * 2 - 1, gains[i]); }
      }
    }
    off(j) { const s = this.starts[j], l = this.lens[j]; for (let i = 0; i <= l; i++) for (let e = 0; e < 2; e++) this.uv.setY(2 * (s + i) + e, 0); }
    done() { this.pos.needsUpdate = this.dir.needsUpdate = this.uv.needsUpdate = true; }
    dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
  }

  // ---- にじむ光の画像
  const canvasTex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
  const glowTex = canvasTex(128, 128, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.18, "rgba(255,255,255,.75)"); g.addColorStop(0.5, "rgba(255,255,255,.18)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  const plumeTex = canvasTex(64, 256, (x, w, h) => {
    const img = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = (i + 0.5) / w * 2 - 1, v = j / h, a = Math.exp(-u * u * (6 + 30 * v)) * Math.pow(1 - v, 1.6);
      const k = 4 * (j * w + i); img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = 255 * Math.min(1, a);
    }
    x.putImageData(img, 0, 0);
  });
  const ringTex = canvasTex(128, 128, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.62, "rgba(255,255,255,0)"); g.addColorStop(0.84, "rgba(255,255,255,1)"); g.addColorStop(0.9, "rgba(255,255,255,.5)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  const sprite = () => { const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); s.userData.preview = true; s.visible = false; return s; };
  const hdr = (c, k) => new T.Color(c).multiplyScalar(k);
  const ease = (k) => 1 - Math.pow(1 - k, 3);
  const rnd = (seed) => () => 2 * ((seed = (seed * 16807) % 2147483647) / 2147483647) - 1;

  // ---- 電流: 道すじ (ワールド座標の点の列) に沿って、光る頭が尾を引いて走る
  const HEADS = 3, MAIN = 44, BR = 8;
  function current() {
    const rib = new Ribbon(Array.from({ length: HEADS }, () => [MAIN, BR, BR]).flat());
    const glows = Array.from({ length: HEADS }, sprite);
    const group = new T.Group(); group.userData.preview = true; group.add(rib.mesh, ...glows);
    const pts = Array.from({ length: MAIN + 1 }, () => new T.Vector3()), bpts = Array.from({ length: BR + 1 }, () => new T.Vector3());
    const gm = new Float32Array(MAIN + 1), gb = new Float32Array(BR + 1);
    const tg = new T.Vector3(), r = new T.Vector3(), q = new T.Vector3(), side = new T.Vector3();
    function at(path, s, out) {   // 道すじの長さ s の位置と向き
      const { p, cum } = path; s = Math.max(0, Math.min(cum[cum.length - 1], s));
      let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
      const k = (s - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]);
      out.lerpVectors(p[lo], p[hi], k); tg.subVectors(p[hi], p[lo]).normalize();
      return out;
    }
    // heads: [{ a, b }] 光っている区間 (道すじ全体を 0〜1 として、a: 尾 b: 頭。a > b なら逆向き)
    function update(path, heads, c, time) {
      const total = path ? path.cum[path.cum.length - 1] : 0;
      rib.mat.uniforms.tint.value.set(c.color); rib.mat.uniforms.width.value = c.width;
      rib.mat.uniforms.energy.value = c.power * (0.85 + 0.25 * Math.sin(time * 61));
      const tick = Math.floor(time * 32);
      for (let h = 0; h < HEADS; h++) {
        const hd = heads[h], gl = glows[h];
        if (!hd || !total || Math.abs(hd.b - hd.a) < 1e-4) { for (let j = 0; j < 3; j++) rib.off(h * 3 + j); gl.visible = false; continue; }
        const n = rnd(1 + tick * 31 + h * 977), amp = c.width * 1.6 * c.jitter;
        for (let i = 0; i <= MAIN; i++) {
          const t = i / MAIN, s = (hd.a + (hd.b - hd.a) * t) * total;
          at(path, s, pts[i]);
          r.set(n(), n(), n()); side.copy(r).addScaledVector(tg, -tg.dot(r));
          const env = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.6);
          pts[i].addScaledVector(side, amp * env * (i === MAIN ? 0 : 1));
          gm[i] = Math.pow(t, 0.75) * (hd.e ?? 1);
        }
        rib.line(h * 3, pts, gm);
        for (let j = 1; j <= 2; j++) {   // 頭の近くから枝分かれ
          const from = pts[Math.round(MAIN * (0.62 + 0.3 * Math.abs(n())))];
          r.set(n(), n(), n()).normalize(); const len = c.width * (5 + 6 * Math.abs(n())) * c.jitter;
          for (let i = 0; i <= BR; i++) {
            const t = i / BR; q.set(n(), n(), n());
            bpts[i].copy(from).addScaledVector(r, len * t).addScaledVector(q, amp * 0.5 * t);
            gb[i] = 0.55 * (1 - t) * (hd.e ?? 1);
          }
          if (c.jitter > 0.05) rib.line(h * 3 + j, bpts, gb); else rib.off(h * 3 + j);
        }
        gl.visible = true; gl.position.copy(pts[MAIN]); gl.scale.setScalar(c.width * 9 * (0.8 + 0.3 * n()));
        gl.material.color.copy(hdr(c.color, 2.2)); gl.material.opacity = Math.min(1, c.power * 0.8) * (hd.e ?? 1);
      }
      rib.done();
    }
    return { group, update, dispose() { rib.dispose(); glows.forEach((g) => g.material.dispose()); } };
  }

  // ---- 筒先のエネルギーの放出: 光の球、前へ伸びる光、広がる輪、放射する光線。チャージ中は光を集める
  const SPIKES = 12;
  function burst() {
    const group = new T.Group(); group.userData.preview = true; group.visible = false;
    const core = sprite(), halo = sprite();
    const mk = (geo, map) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map, blending: T.AdditiveBlending, transparent: true, depthWrite: false, side: T.DoubleSide, opacity: 0 })); m.userData.preview = true; m.frustumCulled = false; return m; };
    const plumeGeo = new T.PlaneGeometry(1, 1).translate(0, -0.5, 0);
    const plume = [mk(plumeGeo, plumeTex), mk(plumeGeo.clone().rotateY(Math.PI / 2), plumeTex)];
    const ringGeo = new T.PlaneGeometry(2, 2).rotateX(Math.PI / 2);
    const rings = [mk(ringGeo, ringTex), mk(ringGeo.clone(), ringTex)];
    const rib = new Ribbon(Array.from({ length: SPIKES }, () => 4));
    const sp = Array.from({ length: 5 }, () => new T.Vector3()), sg = new Float32Array(5), dir = new T.Vector3();
    group.add(halo, core, ...plume, ...rings, rib.mesh);
    // age: 撃ってからの秒 (null なら撃っていない)、charge: チャージの量 0〜1
    function update(age, charge, c, time, seed) {
      const L = Math.max(0.03, c.life), k = age == null ? 1 : age / L, S = c.size, P = c.power;
      const shot = k < 1, ch = c.gather ? charge : 0;
      group.visible = shot || ch > 0.01;
      if (!group.visible) return 0;
      const col = hdr(c.color, 2.4), white = new T.Color(4, 4, 4);
      const e = shot ? Math.pow(1 - k, 1.6) : 0, pulse = 0.85 + 0.15 * Math.sin(time * 40);
      core.visible = halo.visible = true;
      core.scale.setScalar(S * (shot ? 0.5 + 0.9 * ease(Math.min(1, k * 3)) : 0.25 + 0.45 * ch * pulse));
      core.material.color.copy(white).lerp(col, 0.25); core.material.opacity = Math.min(1, P * Math.max(e, ch * 0.9));
      halo.scale.setScalar(S * (shot ? 1.4 + 2.2 * ease(k) : 0.8 + 1.2 * ch)); halo.material.color.copy(col); halo.material.opacity = Math.min(1, P * Math.max(e * 0.8, ch * 0.45));
      for (const m of plume) { m.visible = shot; m.scale.set(S * 0.55 * (1 - 0.4 * k), S * (1.2 + 3.6 * ease(k)), 1); m.material.color.copy(col); m.material.opacity = Math.min(1, P * e); }
      rings.forEach((m, i) => {
        const kk = Math.max(0, (k - i * 0.18) / (1 - i * 0.18)); m.visible = shot && kk > 0;
        m.position.set(0, -S * (0.15 + (0.8 + i * 0.9) * ease(kk)), 0); m.scale.setScalar(S * (0.25 + (0.7 + i * 0.35) * ease(kk)));
        m.material.color.copy(col); m.material.opacity = Math.min(1, P * Math.pow(1 - kk, 1.4) * 1.2);
      });
      // 光線: 撃つと前へ扇状に飛び散り、チャージ中は外から中心へ吸い込まれる
      rib.mat.uniforms.tint.value.copy(new T.Color(c.color)); rib.mat.uniforms.width.value = S * 0.05; rib.mat.uniforms.energy.value = P;
      const n = rnd(1 + (shot ? seed : Math.floor(time * 12)) * 7919);
      for (let j = 0; j < SPIKES; j++) {
        const a = n() * Math.PI, spread = shot ? 0.35 + 0.65 * Math.abs(n()) : 1, len = S * (0.6 + 0.9 * Math.abs(n()));
        dir.set(Math.cos(a) * spread, -(shot ? 1.4 : 0.2 * n()), Math.sin(a) * spread).normalize();
        const r0 = shot ? len * 0.15 * ease(k) : len * (1.4 - 1.1 * ((time * 2.5 + j / SPIKES) % 1)), r1 = shot ? len * (0.4 + 1.1 * ease(k)) : r0 + len * 0.35;
        for (let i = 0; i <= 4; i++) { const t = i / 4; sp[i].copy(dir).multiplyScalar(r0 + (r1 - r0) * t).add(new T.Vector3(n(), n(), n()).multiplyScalar(S * 0.03)); sg[i] = (shot ? e * (1 - t) : ch * t * 0.8); }
        rib.line(j, sp, sg);
      }
      rib.done();
      return Math.max(e, ch * 0.5);   // 筒先の明かりの強さ
    }
    return { group, update, dispose() { rib.dispose(); plumeGeo.dispose(); ringGeo.dispose(); for (const m of [...plume, ...rings]) { m.geometry.dispose(); m.material.dispose(); } core.material.dispose(); halo.material.dispose(); } };
  }

  return { current, burst };
};
