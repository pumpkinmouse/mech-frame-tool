/* 放電コイル。X は軸方向、Z は取り付け面からの高さ。放電だけをプレビューで描く。 */
window.WeaponCoil = function ({ THREE: T, group, add, L, R, accent, count, power }) {
  const turn = 2 * Math.PI, cap = Math.min(0.185 * L, 2.15 * R), h = L / 2 - cap, z = 1.36 * R;
  const steel = "#9eafbd", graphite = "#343e4b", rubber = "#141a21", copper = "#e5874b";
  const metal = (g, c) => add(g, "METAL", c);
  const light = (g) => add(g, "GLOW", accent, 1.8 * power);
  const axle = (x, r, w, sides = 28) => new T.CylinderGeometry(r * R, r * R, w, sides).rotateZ(Math.PI / 2).translate(x, 0, z);

  // 巻線の奥に発光管を通し、縦リブの間から光を見せる。
  metal(new T.BoxGeometry(L * 0.94, 1.42 * R, 0.20 * R).translate(0, 0, 0.04 * R), graphite);
  light(axle(0, 0.675, 2 * h));
  for (let i = 0; i < 6; i++) {
    metal(new T.BoxGeometry(2 * h, 0.315 * R, 0.14 * R).translate(0, 0, 0.696 * R)
      .rotateX((i + 0.5) * turn / 6).translate(0, 0, z), graphite);
  }
  class Winding extends T.Curve {
    getPoint(t, v = new T.Vector3()) {
      const a = turn * count * t;
      return v.set((2 * t - 1) * h, Math.sin(a) * R, z + Math.cos(a) * R);
    }
  }
  const wire = Math.min(0.184 * R, 0.57 * h / count);
  metal(new T.TubeGeometry(new Winding(), count * 24, wire, 10), copper);

  // 面取りした端子台、六角ボルト、絶縁フィン、集電環。
  const profile = new T.Shape([[-1.2, -0.04], [1.2, -0.04], [1.2, 1.94], [0.64, 2.46], [-0.64, 2.46], [-1.2, 1.94]]
    .map(([y, height]) => new T.Vector2(-height * R, y * R)));
  for (const s of [-1, 1]) {
    const x = (f) => s * (h + f * cap);
    metal(new T.ExtrudeGeometry(profile, { depth: 0.4 * cap, bevelSize: 0.055 * R, bevelThickness: 0.055 * R, bevelSegments: 1 })
      .rotateY(Math.PI / 2).translate(x(0.7) - 0.2 * cap, 0, 0), graphite);
    for (const y of [-0.46, 0.46]) {
      metal(new T.CylinderGeometry(0.125 * R, 0.14 * R, 0.07 * R, 6).rotateX(Math.PI / 2).translate(x(0.7), y * R, 2.545 * R), steel);
      add(new T.CylinderGeometry(0.063 * R, 0.063 * R, 0.01 * R, 6).rotateX(Math.PI / 2).translate(x(0.7), y * R, 2.58 * R), "MATTE", rubber);
    }
    light(new T.BoxGeometry(cap * 0.099, 0.49 * R, 0.04 * R).translate(x(0.7), 0, 2.52 * R));
    metal(axle(x(0.943), 1.05, cap * 0.062, 12), steel);
    metal(axle(x(0.986), 0.78, cap * 0.028, 8), graphite);
    add(axle(x(0.30), 0.86, cap * 0.54), "MATTE", rubber);
    for (const f of [0.20, 0.34]) add(axle(x(f), 1.06, cap * 0.082), "PAINT", "#cfcec4");
    light(axle(x(0.432), 0.99, cap * 0.066));
    metal(axle(x(0.057), 1.155, cap * 0.114), copper);
    metal(new T.CylinderGeometry(0.112 * R, 0.165 * R, 0.22 * R, 8).rotateX(Math.PI / 2).translate(x(0.057), 0, z + 1.22 * R), steel);
  }
  if (!power) return;

  // 主放電と巻線へ落ちる分岐を一つの帯メッシュにまとめる。芯と光暈の幅は視線に合わせる。
  const segments = [32, 10, 10], n = segments.reduce((a, b) => a + b + 1, 0);
  const points = Array.from({ length: n }, () => new T.Vector3()), geom = new T.BufferGeometry();
  const attr = (k, size) => {
    const a = new T.BufferAttribute(new Float32Array(n * 2 * size), size).setUsage(T.DynamicDrawUsage);
    geom.setAttribute(k, a);
    return a;
  };
  const pos = attr("position", 3), tangent = attr("aDir", 3), uv = attr("uv", 2), idx = [];
  let base = 0;
  for (const len of segments) {
    for (let i = 0; i < len; i++) {
      const k = 2 * (base + i);
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
    base += len + 1;
  }
  geom.setIndex(idx);
  const mat = new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color(accent) }, width: { value: R * 0.42 }, energy: { value: 1 } },
    transparent: true, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: `
      attribute vec3 aDir;
      uniform float width;
      varying vec2 arc;
      void main() {
        arc = uv;
        vec4 p = modelViewMatrix * vec4(position, 1.);
        vec2 d = (modelViewMatrix * vec4(aDir, 0.)).xy;
        vec2 normal = vec2(-d.y, d.x) * inversesqrt(max(dot(d, d), 1.e-14));
        p.xy += normal * length(modelViewMatrix[1].xyz) * width * arc.x * sqrt(arc.y);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float energy;
      varying vec2 arc;
      void main() {
        float d = abs(arc.x);
        float w = max(0.097, 0.45 * fwidth(arc.x));
        float core = exp(-d*d / (w*w)) * (0.097 / w);
        float halo = exp(-5.5*d) * (1. - smoothstep(0.6, 1., d));
        gl_FragColor = vec4((vec3(3.6)*core + tint*(10.*core + 1.65*halo)) * arc.y * energy, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  mat.forceSinglePass = true;
  const arc = new T.Mesh(geom, mat);
  arc.userData.preview = true;
  arc.frustumCulled = false;
  group.add(arc);

  // 時間を刻んで火花の経路を更新。端点は電極と実際の巻線上に固定する。
  const winding = new Winding(), dir = new T.Vector3();
  let last = -1;
  return (time, boost) => {
    const phase = time * 11 + (group.id * 0.618) % 1, tick = Math.floor(phase);
    mat.uniforms.energy.value = power * (0.65 + 0.20 * Math.cos(phase * 5) + 0.28 * Math.cos(phase * 1.7) + 1.9 * boost);
    if (last === tick) return;
    last = tick;
    let seed = 1 + tick + group.id * 179;
    const noise = () => 2 * ((seed = seed * 16807 % 2147483647) / 2147483647) - 1;
    const main = segments[0], end = h + 0.057 * cap;
    let start = 0;
    for (let j = 0; j < segments.length; j++) {
      const len = segments[j], a = points[start], b = points[start + len];
      if (!j) {
        a.set(-end, 0, z + 1.33 * R);
        b.set(end, 0, a.z);
      } else {
        const t = j / 3 + 0.095 * noise(), side = j === 1 ? -1 : 1;
        a.copy(points[Math.round(t * main)]);
        winding.getPoint((Math.round(t * count) + side * 0.16) / count, b);
      }
      const phi = Math.PI * noise();
      for (let i = 1; i < len; i++) {
        const t = i / len, p = points[start + i].lerpVectors(a, b, t), m = R * Math.sin(t * Math.PI) * (j ? 0.48 : 1);
        p.x += h * 0.026 * noise();
        p.y += m * (0.40 * Math.sin(9 * t + phi) + 0.25 * noise());
        p.z += m * (0.54 + 0.22 * Math.cos(11 * t + phi) + 0.25 * noise());
      }
      for (let i = 0; i <= len; i++) {
        const k = start + i, p = points[k], gain = j ? 0.48 + 0.23 * noise() : 1 + 0.14 * noise();
        dir.subVectors(i === len ? b : points[k + 1], i ? points[k - 1] : a);
        for (let edge = 0; edge < 2; edge++) {
          const v = 2 * k + edge;
          pos.setXYZ(v, p.x, p.y, p.z);
          tangent.setXYZ(v, dir.x, dir.y, dir.z);
          uv.setXY(v, edge * 2 - 1, gain);
        }
      }
      start += len + 1;
    }
    pos.needsUpdate = tangent.needsUpdate = uv.needsUpdate = true;
  };
};
