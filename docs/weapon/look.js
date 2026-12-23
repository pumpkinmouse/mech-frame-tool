/* 見た目: 表面の質感 (テクスチャは計算で作る)、スタジオ照明、影、アンビエントオクルージョン、発光のにじみ、色の仕上げ。
   使い方: const look = WeaponLook(THREE, renderer, scene, camera) */
window.WeaponLook = (THREE, renderer, scene, camera) => {
  "use strict";
  // ------------------------------------------------------------ 継ぎ目なく並ぶノイズと質感テクスチャ
  const N = 512;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  function noise(px, py) {   // px × py 個の格子で 1 周するノイズ (0..1)
    const g = Float32Array.from({ length: px * py }, rnd), out = new Float32Array(N * N), s = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * py, y0 = Math.floor(fy), ty = s(fy - y0), r0 = (y0 % py) * px, r1 = ((y0 + 1) % py) * px;
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * px, x0 = Math.floor(fx), tx = s(fx - x0), a = x0 % px, b = (x0 + 1) % px;
        out[y * N + x] = (g[r0 + a] * (1 - tx) + g[r0 + b] * tx) * (1 - ty) + (g[r1 + a] * (1 - tx) + g[r1 + b] * tx) * ty;
      }
    }
    return out;
  }
  const mix = (...l) => { const o = new Float32Array(N * N), W = l.reduce((a, [, w]) => a + w, 0); for (const [f, w] of l) for (let i = 0; i < o.length; i++) o[i] += (f[i] * w) / W; return o; };
  function scratches(n, len) {   // 細い傷
    const o = new Float32Array(N * N);
    for (let k = 0; k < n; k++) {
      let x = rnd() * N, y = rnd() * N; const a = rnd() * Math.PI * 2, b = (rnd() - 0.5) * 0.01, l = len * (0.3 + rnd()), v = 0.3 + rnd() * 0.7;
      for (let i = 0; i < l; i++) { const q = a + b * i; x += Math.cos(q); y += Math.sin(q); o[(((y | 0) % N) + N) % N * N + ((((x | 0) % N) + N) % N)] = v * Math.sin((i / l) * Math.PI); }
    }
    return o;
  }
  function texture(fill) {
    const c = document.createElement("canvas"); c.width = c.height = N;
    const x = c.getContext("2d"), d = x.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { const [r, g, b] = fill(i); d.data.set([r, g, b, 255], i * 4); }
    x.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  const normalOf = (h, k) => texture((i) => {
    const x = i % N, y = (i / N) | 0, dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * k, dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * k, l = Math.hypot(dx, dy, 1);
    return [(-dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255];
  });
  // R: 汚れ・摩耗のむら  G: 粗さ  B: 金属らしさ (材質の値に掛ける)
  const orm = (wear, rough) => texture((i) => [wear[i] * 255, Math.max(0, Math.min(1, rough(i))) * 255, 255]);
  const cloud = (() => { const f = mix([noise(5, 5), 1], [noise(11, 11), 0.7], [noise(29, 29), 0.45], [noise(90, 90), 0.3]); let lo = 1, hi = 0; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return f.map((v) => (v - lo) / (hi - lo)); })();
  const fine = noise(256, 256), grain = noise(150, 150), brush = mix([noise(256, 5), 1], [noise(128, 3), 0.6], [noise(512, 9), 0.6]), scr = scratches(90, 90);
  const SETS = {
    PAINT: { rough: 0.46, metal: 0.0, scale: 0.16, normal: normalOf(mix([grain, 0.4], [fine, 0.6], [scr, 0.15]), 1.0), orm: orm(cloud, (i) => 0.78 + (cloud[i] - 0.5) * 0.35 + fine[i] * 0.1 - scr[i] * 0.2) },
    METAL: { rough: 0.42, metal: 1.0, scale: 0.45, normal: normalOf(mix([brush, 1], [scr, 0.25]), 1.4), orm: orm(cloud, (i) => 0.5 + brush[i] * 0.45 + (cloud[i] - 0.5) * 0.4) },
    MATTE: { rough: 0.8, metal: 0.0, scale: 0.5, normal: normalOf(mix([grain, 1], [fine, 0.6]), 2.6), orm: orm(cloud, (i) => 0.86 + (grain[i] - 0.5) * 0.25) },
  };

  // ------------------------------------------------------------ 材質
  const uWear = { value: 0.6 };
  function material(p) {
    const s = SETS[p.finish] ?? SETS.PAINT, m = new THREE.MeshStandardMaterial({ color: p.color, roughness: s.rough, metalness: s.metal, normalMap: s.normal, roughnessMap: s.orm, metalnessMap: s.orm });
    m.normalScale.setScalar(s.scale);
    if (p.finish === "GLOW") { m.metalness = 0; m.roughness = 0.35; m.emissive = new THREE.Color(p.color); m.emissiveIntensity = 2.4; }
    const ghost = (m.ghost = { value: 0 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uWear = uWear; sh.uniforms.uGhost = ghost;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aWear;\nvarying float vWear;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWear = aWear;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uWear;\nuniform float uGhost;\nvarying float vWear;")
        .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
          float big = texture2D(roughnessMap, vRoughnessMapUv * 0.31).r, small = texture2D(roughnessMap, vRoughnessMapUv * 1.9).r;
          float edge = max(vWear, 0.0), chip = edge * smoothstep(0.74 - uWear * 0.26, 0.8 - uWear * 0.24, mix(big, small, 0.6)) * step(0.01, uWear);
          if (metalness > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.38, 0.41), 0.3);
          float pit = max(-vWear, 0.0);
          diffuseColor.rgb *= mix(1.0, mix(0.84, 1.04, smoothstep(0.2, 0.75, big)), min(1.0, uWear));
          roughnessFactor = clamp(roughnessFactor + (0.5 - big) * 0.16 * uWear, 0.06, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + edge * 0.25), mix(vec3(0.42, 0.41, 0.4), diffuseColor.rgb * 1.5, metalnessFactor * 0.5), chip * 0.8);
          roughnessFactor = mix(roughnessFactor, 0.3, chip); metalnessFactor = mix(metalnessFactor, 1.0, chip);
          diffuseColor.rgb *= 1.0 - 0.6 * pit; roughnessFactor = mix(roughnessFactor, 0.85, pit * 0.7);`)
        .replace("#include <opaque_fragment>", `if (uGhost > 0.5) {
            float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0);
            diffuseColor.a = mix(0.07, 0.62, fr) + max(vWear, 0.0) * 0.3;
            outgoingLight = mix(outgoingLight * 0.7, vec3(0.22, 0.62, 0.72), 0.25 + 0.45 * fr);
          }
          #include <opaque_fragment>`);
    };
    return m;
  }

  // ------------------------------------------------------------ 形の仕上げ: テクスチャ座標と、角 (塗装がはげる所) の印
  function finish(pos, nor, idx, tag, off) {
    const n = idx ? idx.length : pos.length / 3, P = new Float32Array(n * 3), Q = new Float32Array(n * 3), U = new Float32Array(n * 2), E = new Float32Array(n), K = 0.8;
    for (let t = 0; t < n; t += 3) {
      for (let k = 0; k < 3; k++) { const i = idx ? idx[t + k] : t + k; for (let c = 0; c < 3; c++) { P[(t + k) * 3 + c] = pos[i * 3 + c]; Q[(t + k) * 3 + c] = nor[i * 3 + c]; } }
      const a = t * 3, ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = P[a + 5] - P[a + 2], vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = P[a + 8] - P[a + 2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z), m = ay > ax && ay > az ? 1 : ax > az ? 0 : 2; let bend = 1;
      for (let k = 0; k < 3; k++) {
        const b = a + k * 3, i = (t + k) * 2;
        U[i] = (m === 0 ? P[b + 2] : P[b]) * K + off; U[i + 1] = (m === 1 ? P[b + 2] : P[b + 1]) * K + off * 1.7;
        bend = Math.min(bend, x * Q[b] + y * Q[b + 1] + z * Q[b + 2]);
      }
      E[t] = E[t + 1] = E[t + 2] = tag?.[t / 3] ? -1 : bend < 0.965 ? 1 : 0;
    }
    return { position: [P, 3], normal: [Q, 3], uv: [U, 2], aWear: [E, 1] };
  }
  const geometry = (a) => { const g = new THREE.BufferGeometry(); for (const [k, [arr, n]] of Object.entries(a)) g.setAttribute(k, new THREE.BufferAttribute(arr, n)); return g; };

  // ------------------------------------------------------------ スタジオ照明
  {
    const s = new THREE.Scene(), box = new THREE.BoxGeometry(), panel = (w, h, p, col, k) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k) })); m.scale.set(w, h, 0.05); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
    s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: "varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec3 v; void main(){ gl_FragColor = vec4(mix(vec3(0.035, 0.04, 0.05), vec3(0.16, 0.2, 0.26), smoothstep(-0.35, 0.9, v.y)), 1.0); }" })));
    panel(9, 4, [-5, 9, 4], "#fff4e6", 9);        // 主光 (大きな面光源)
    panel(1.1, 12, [-11, 2, -3], "#e8f3ff", 11);  // 縁を光らせる縦長の光
    panel(1.1, 12, [11, 3, -4], "#8fd0ff", 10);
    panel(14, 0.9, [0, 5, -11], "#cfe6ff", 9);
    panel(14, 0.7, [0, 2.2, 12], "#ffe2c4", 5);
    panel(5, 3, [9, 6, 7], "#bcd8ff", 2.6);
    panel(7, 5, [-12, 3.5, 3], "#f4ecdf", 2.4);   // 側面を起こす柔らかい光
    panel(12, 12, [0, -9, 0], "#2a3644", 0.8);    // 床の照り返し
    const g = new THREE.PMREMGenerator(renderer); scene.environment = g.fromScene(s, 0.012).texture; g.dispose();
    s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    scene.environmentIntensity = 0.95;
  }
  const key = new THREE.DirectionalLight("#ffeedb", 2.5); key.position.set(-8, 8.5, 6); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.015;
  const rim = new THREE.DirectionalLight("#8ccbff", 0.8); rim.position.set(6, 4, -7);
  const muzzle = new THREE.PointLight("#ffb05a", 0, 14, 1.8);
  scene.add(key, rim, muzzle);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // 床とグリッド (遠くはゆっくり消える)
  const FLOOR = -1.6, fade = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, "#fff"); g.addColorStop(0.45, "#aaa"); g.addColorStop(1, "#000"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); })();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(15, 64), new THREE.MeshLambertMaterial({ color: "#262e36", transparent: true, alphaMap: fade, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR - 0.004; floor.receiveShadow = true; floor.renderOrder = -3; scene.add(floor);
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, vertexShader: "varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 p;
      float line(float s, float w){ vec2 q = p / s, d = fwidth(q), g = abs(fract(q - 0.5) - 0.5); vec2 a = 1.0 - smoothstep(d * w, d * (w + 1.0), g); return max(a.x, a.y) * (1.0 - smoothstep(0.25, 0.6, max(d.x, d.y))); }
      void main(){ float f = 1.0 - smoothstep(3.0, 13.0, length(p)); float a = max(line(0.5, 0.0) * 0.035, line(2.0, 0.15) * 0.11) * f; gl_FragColor = vec4(vec3(0.42, 0.72, 0.82), a); }`,
  }));
  grid.rotation.x = -Math.PI / 2; grid.position.y = FLOOR; grid.renderOrder = -2; scene.add(grid);

  // 発射炎
  const flare = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"); x.translate(128, 128); x.globalCompositeOperation = "lighter";
    const blob = (r, stops) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([o, s]) => g.addColorStop(o, s)); x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); };
    blob(126, [[0, "rgba(255,170,70,.55)"], [0.4, "rgba(255,100,20,.2)"], [1, "rgba(0,0,0,0)"]]);
    for (let i = 0; i < 9; i++) { x.save(); x.rotate((i / 9) * Math.PI * 2 + 0.2); x.scale(1, 0.085); blob(70 + (i * 37) % 55, [[0, "rgba(255,230,170,.9)"], [0.5, "rgba(255,150,50,.5)"], [1, "rgba(0,0,0,0)"]]); x.restore(); }
    blob(46, [[0, "rgba(255,255,240,1)"], [0.5, "rgba(255,215,130,.8)"], [1, "rgba(0,0,0,0)"]]);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  function flash() {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flare, color: new THREE.Color(3.4, 2.6, 2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    s.center.set(0.5, 0.5); return s;
  }

  // ------------------------------------------------------------ 仕上げ (描いた絵に、陰・にじみ・色の調整をかける)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false; qs.add(quad);
  const VS = "varying vec2 uv0; void main(){ uv0 = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const pass = (uniforms, fragmentShader, o = {}) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), vertexShader: VS, fragmentShader: "varying vec2 uv0;\n" + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...o });
  const draw = (m, t) => { quad.material = m; renderer.setRenderTarget(t); renderer.render(qs, qc); };
  const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const DEPTH = `uniform sampler2D tDepth; uniform mat4 invP;
    vec3 at(vec2 u){ vec4 q = invP * vec4(vec3(u, texture2D(tDepth, u).x) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }`;
  const main = rt({ depthBuffer: true, samples: 4 }); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const aoA = rt({ type: THREE.UnsignedByteType }), aoB = rt({ type: THREE.UnsignedByteType }), B = Array.from({ length: 5 }, () => rt());
  const mAO = pass({ tDepth: main.depthTexture, invP: new THREE.Matrix4(), P: new THREE.Matrix4(), px: new THREE.Vector2() }, `${DEPTH} uniform mat4 P; uniform vec2 px;
    void main(){
      if (texture2D(tDepth, uv0).x > 0.99999) { gl_FragColor = vec4(1.0); return; }
      vec3 c = at(uv0), r = at(uv0 + vec2(px.x, 0.0)) - c, l = c - at(uv0 - vec2(px.x, 0.0)), u = at(uv0 + vec2(0.0, px.y)) - c, d = c - at(uv0 - vec2(0.0, px.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
      vec2 q = mod(floor(gl_FragCoord.xy), 4.0); float a0 = (q.x * 4.0 + mod(q.y * 3.0 + q.x, 4.0)) / 16.0 * 6.2832, s = 0.0;
      for (int i = 0; i < 12; i++) {
        float f = (float(i) + 0.5) / 12.0, a = a0 + float(i) * 2.39996, R = mix(0.04, 0.5, f * f);
        vec4 e = P * vec4(c + vec3(cos(a), sin(a), 0.0) * R + n * 0.02, 1.0); vec3 v = at(e.xy / e.w * 0.5 + 0.5) - c; float len = length(v);
        s += max(0.0, dot(n, v / max(len, 1e-4)) - 0.08) * (1.0 - smoothstep(0.35, 0.8, len));
      }
      gl_FragColor = vec4(vec3(clamp(1.0 - s / 12.0 * 2.1, 0.0, 1.0)), 1.0);
    }`);
  const mBlur = pass({ t: null, tDepth: main.depthTexture, invP: new THREE.Matrix4(), px: new THREE.Vector2() }, `${DEPTH} uniform sampler2D t; uniform vec2 px;
    void main(){ float z = at(uv0).z, s = 0.0, w = 0.0; for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec2 u = uv0 + (vec2(float(x), float(y)) + 0.5) * px; float k = exp(-abs(at(u).z - z) * 12.0) + 1e-4; s += texture2D(t, u).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.0); }`);
  const mBright = pass({ t: null }, "uniform sampler2D t; void main(){ vec3 c = min(texture2D(t, uv0).rgb, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(1.8, 4.0, l), 1.0); }");
  const mDown = pass({ t: null, px: new THREE.Vector2() }, "uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D(t, uv0).rgb * 4.0; c += texture2D(t, uv0 + px).rgb + texture2D(t, uv0 - px).rgb + texture2D(t, uv0 + vec2(px.x, -px.y)).rgb + texture2D(t, uv0 + vec2(-px.x, px.y)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }");
  const mUp = pass({ t: null, px: new THREE.Vector2() }, "uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.0); for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) c += texture2D(t, uv0 + vec2(float(x), float(y)) * px).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); gl_FragColor = vec4(c / 16.0, 1.0); }", { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const FILM = `vec3 film(vec3 c){ c *= 1.02 / 0.6;
      c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
      c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
      return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0); }`;
  const mOut = pass({ t: main.texture, ao: aoB.texture, bloom: B[0].texture, useAO: 1, res: new THREE.Vector2(), time: 0 }, `uniform sampler2D t, ao, bloom; uniform float useAO, time; uniform vec2 res; ${FILM}
    void main(){
      vec4 s = texture2D(t, uv0); vec2 q = (uv0 - vec2(0.5, 0.56)) * vec2(res.x / res.y, 1.0);
      vec3 bg = mix(vec3(0.045, 0.062, 0.078), vec3(0.0045, 0.006, 0.0085), smoothstep(0.0, 0.95, length(q)));
      float a = mix(1.0, texture2D(ao, uv0).r, useAO * (1.0 - smoothstep(1.2, 3.0, max(s.r, max(s.g, s.b)))));
      vec3 c = s.rgb * a + bg * (1.0 - clamp(s.a, 0.0, 1.0)) + texture2D(bloom, uv0).rgb * 0.13;
      c *= 1.0 - 0.42 * smoothstep(0.45, 1.25, length((uv0 - 0.5) * 1.6));
      c = film(c); c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.08);
      c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.014;
      gl_FragColor = vec4(c, 1.0);
    }`);

  let quality = "HIGH", W = 1, H = 1, ratio = 1;
  function size(w, h) {
    W = Math.max(1, w); H = Math.max(1, h);
    renderer.setPixelRatio(ratio = Math.min(devicePixelRatio, quality === "HIGH" ? 1.5 : 1)); renderer.setSize(W, H, false);
    const pw = Math.round(W * ratio), ph = Math.round(H * ratio), hw = Math.max(2, pw >> 1), hh = Math.max(2, ph >> 1);
    main.setSize(pw, ph); aoA.setSize(hw, hh); aoB.setSize(hw, hh); mAO.uniforms.px.value.set(1 / hw, 1 / hh); mBlur.uniforms.px.value.set(1 / hw, 1 / hh); mOut.uniforms.res.value.set(pw, ph);
    B.forEach((b, i) => b.setSize(Math.max(2, hw >> i), Math.max(2, hh >> i)));
  }
  function setQuality(q) {
    quality = ["HIGH", "MID", "LOW"].includes(q) ? q : "HIGH";
    renderer.toneMapping = quality === "LOW" ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    const sh = quality !== "LOW"; if (key.castShadow !== sh) key.castShadow = sh;
    const n = quality === "HIGH" ? 4 : 2; if (main.samples !== n) { main.samples = n; main.dispose(); }
    size(W, H);
  }
  let tick = 0;
  function render() {
    if (quality === "LOW") { renderer.setRenderTarget(null); renderer.setClearColor(0x0a0e12, 1); renderer.render(scene, camera); return; }
    renderer.setRenderTarget(main); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera);
    const ao = quality === "HIGH"; mOut.uniforms.useAO.value = ao ? 1 : 0;
    if (ao) {
      for (const m of [mAO, mBlur]) m.uniforms.invP.value.copy(camera.projectionMatrixInverse);
      mAO.uniforms.P.value.copy(camera.projectionMatrix); draw(mAO, aoA); mBlur.uniforms.t.value = aoA.texture; draw(mBlur, aoB);
    }
    mBright.uniforms.t.value = main.texture; draw(mBright, B[0]);
    for (let i = 1; i < B.length; i++) { mDown.uniforms.t.value = B[i - 1].texture; mDown.uniforms.px.value.set(1 / B[i - 1].width, 1 / B[i - 1].height); draw(mDown, B[i]); }
    renderer.autoClear = false;
    for (let i = B.length - 1; i > 0; i--) { mUp.uniforms.t.value = B[i].texture; mUp.uniforms.px.value.set(1 / B[i].width, 1 / B[i].height); draw(mUp, B[i - 1]); }
    renderer.autoClear = true;
    mOut.uniforms.time.value = (tick = (tick + 1) % 97); draw(mOut, null);
  }
  return { material, finish, geometry, flash, muzzle, grid, floor, uWear, size, setQuality, render, get quality() { return quality; } };
};
