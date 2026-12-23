/* 排熱煙。ノズルの +Z に噴き出し、武器が動いても空中に残って上昇する。プレビュー専用。 */
window.WeaponSmoke = (THREE, root) => {
  "use strict";
  // 周期の異なる滑らかなノイズを重ねる。RG を別々にずらして渦と濃淡に使う。
  function turbulence() {
    const n = 128, pixels = new Uint8Array(n * n * 2), smooth = (t) => t * t * (3 - 2 * t);
    for (let period = 4, weight = 120; period <= 64; period *= 2, weight *= 0.55) {
      const field = Float32Array.from({ length: period * period * 2 }, Math.random);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const a = x * period / n, b = y * period / n, i = Math.floor(a), j = Math.floor(b);
        const s = smooth(a - i), t = smooth(b - j), k = (i + 1) % period, l = (j + 1) % period;
        for (let c = 0; c < 2; c++) {
          const top = field[2 * (j * period + i) + c] * (1 - s) + field[2 * (j * period + k) + c] * s;
          const bottom = field[2 * (l * period + i) + c] * (1 - s) + field[2 * (l * period + k) + c] * s;
          pixels[2 * (y * n + x) + c] += Math.floor(weight * (top * (1 - t) + bottom * t));
        }
      }
    }
    const tex = new THREE.DataTexture(pixels, n, n, THREE.RGFormat);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true; tex.needsUpdate = true;
    return tex;
  }

  // 発煙するまで GPU リソースを作らない。全ノズルの煙を一度に描く。
  const limit = 192, pool = [], sources = new Map(), rand = Math.random;
  let cloud, texture, centers, params, cursor = 0;
  function init() {
    texture = turbulence();
    const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry());
    const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(limit * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("centerSize", centers = attr()); geo.setAttribute("puff", params = attr());
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { cloudMap: { value: texture } },
      vertexShader: `
        attribute vec4 centerSize, puff;
        varying vec2 p;
        varying vec4 v;
        void main() {
          v = puff;
          float a = puff.w, c = cos(a), s = sin(a);
          p = mat2(c, s, -s, c) * position.xy;
          vec4 eye = modelViewMatrix * vec4(centerSize.xyz, 1.);
          eye.xy += position.xy * centerSize.w * vec2(1., 1.17);
          gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader: `
        uniform sampler2D cloudMap;
        varying vec2 p;
        varying vec4 v;
        void main() {
          float t = v.x;
          vec2 offset = vec2(v.z, fract(v.z * 23.3));
          vec2 curl = texture2D(cloudMap, offset + p * .58 + t * vec2(.23, -.19)).rg - .5;
          vec2 q = p + curl * (.16 + .39 * t);
          vec2 cells = texture2D(cloudMap, offset.yx + q * .71 - t * vec2(.08, .23)).rg;
          float fine = texture2D(cloudMap, offset + 1.51 * q + t * .19).r;
          float edge = 1. - smoothstep(.105, .25, dot(p,p));
          float density = .68 * cells.x + .32 * fine - 1.45 * dot(q,q) + .13 * (1. - smoothstep(.0, .19, t));
          float alpha = edge * v.y * smoothstep(.07 + .18 * t, .66, density);
          vec3 color = mix(vec3(.17,.19,.21), vec3(.59,.65,.71), cells.y);
          gl_FragColor = vec4(color, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    cloud = new THREE.Mesh(geo, material);
    cloud.name = "WP_Smoke"; cloud.userData.preview = true; cloud.frustumCulled = false;
    cloud.renderOrder = 1; root.add(cloud);
    for (let i = 0; i < limit; i++) pool.push({ at: new THREE.Vector3(), dir: new THREE.Vector3(), age: 1 });
  }

  function emit(nozzle, scale, strength) {
    if (!(scale > 0 && strength > 0)) return;
    if (!cloud) init();
    let s = sources.get(nozzle);
    if (!s) {
      s = { at: nozzle.getWorldPosition(new THREE.Vector3()), now: new THREE.Vector3(), carry: 1, phase: rand() * 6.28 };
      sources.set(nozzle, s);
    }
    s.strength = Math.min(1, strength); s.size = scale;
  }

  function update(dt) {
    if (!cloud) return;
    const rate = Math.min(35, limit / (1.6 * Math.max(1, sources.size)));
    for (const p of pool) if (p.age < 1) p.age += dt / p.life;
    for (const [nozzle, s] of sources) {
      if (!s.strength) { sources.delete(nozzle); continue; }
      nozzle.getWorldPosition(s.now);
      const hz = rate * (.45 + .55 * s.strength);
      s.carry = Math.min(limit, s.carry + dt * hz);
      while (s.carry >= 1) {
        const p = pool[cursor], elapsed = --s.carry / hz;
        cursor = (cursor + 1) % limit;
        p.at.lerpVectors(s.at, s.now, 1 - elapsed / Math.max(dt, 1e-6));
        p.dir.set(0, 0, 1).transformDirection(nozzle.matrixWorld);
        p.life = 1.19 + rand() * .39; p.age = elapsed / p.life;
        p.size = s.size * (.88 + rand() * .24); p.power = s.strength;
        p.seed = rand(); p.phase = s.phase; s.phase += .19 + .09 * rand();
      }
      s.at.copy(s.now); s.strength = 0;
    }
    let n = 0;
    for (const p of pool) {
      const u = p.age;
      if (u >= 1) continue;
      const jet = 1 - Math.exp(-5 * u), a = p.phase + u * 4.3, r = p.size;
      const stroke = r * jet * (.7 + p.power * .55), drift = r * u * (.19 + .44 * p.seed);
      centers.setXYZW(n, p.at.x + p.dir.x * stroke + drift * Math.cos(a),
        p.at.y + p.dir.y * stroke + r * 3.28 * (u - .2 * jet),
        p.at.z + p.dir.z * stroke + drift * Math.sin(a), r * (.43 + 2.05 * u));
      const fade = Math.min(1, u * 50) * (1 - u * u * (3 - 2 * u));
      params.setXYZW(n++, u, .35 * p.power * fade, p.seed, 6.28 * p.seed + u * (p.seed - .5) * 3);
    }
    cloud.visible = n > 0; cloud.geometry.instanceCount = n;
    if (n) centers.needsUpdate = params.needsUpdate = true;
  }
  function dispose() {
    if (!cloud) return;
    cloud.removeFromParent(); cloud.geometry.dispose(); cloud.material.dispose(); texture.dispose();
    sources.clear(); pool.length = cursor = 0; cloud = null;
  }
  return { emit, update, dispose };
};
