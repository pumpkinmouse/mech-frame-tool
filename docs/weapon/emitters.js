/* エネルギー砲身。長さは銃口からの割合、断面は元の筒の外径を基準にする。 */
window.WeaponEmitters = function ({ THREE: T, group, add, type, L, D, accent }) {
  const steel = "#afbccc", dark = "#384452", blue = "#62788e", trim = "#a64635", inset = "#161f2a";
  const y = t => L * (t - 0.5), glow = (g, k = 3.6) => add(g, "GLOW", accent, k);
  const put = (g, c) => c === accent ? glow(g) : add(g, c === inset ? "MATTE" : c === blue || c === trim ? "PAINT" : "METAL", c);
  const box = (a, b, z, width, height, c, x = 0) => put(new T.BoxGeometry(width * D, (b - a) * L, height * D)
    .translate(x * D, y((a + b) / 2), z * D), c);
  const tube = (a, b, r, c, r2 = r) => put(new T.CylinderGeometry(r2 * D, r * D, (b - a) * L, 32)
    .translate(0, y((a + b) / 2), 0), c);
  const bevel = Math.min(D * 0.019, L * 0.0025);
  // 側面図を押し出して左右対称の装甲を作る。放熱口は貫通穴。
  function panel(path, x, w, c, slots = []) {
    const points = p => p.map(([t, z]) => new T.Vector2(y(t), D * z));
    const shape = new T.Shape(points(path));
    for (const s of slots) shape.holes.push(new T.Path(points(s)));
    const g = new T.ExtrudeGeometry(shape, { depth: w * D, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 });
    g.applyMatrix4(new T.Matrix4().set(0, 0, 1, (x - w / 2) * D, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));
    put(g, c);
  }
  const rails = type === "rails", origin = rails ? 0.056 : 0.019;
  if (!rails) {
    tube(0.067, 1, 0.46, dark);
    for (const t of [0.38, 0.51, 0.58, 0.73, 0.91]) {
      tube(t, t + 0.042, 0.51, inset);
      tube(t + 0.01, t + 0.024, 0.535, steel);
    }
    // 根元の二重装甲と、両側の熱交換器
    panel([[0.34,0.42],[0.46,0.79],[0.81,0.73],[0.91,0.32],[0.81,0.12],[0.4,0.19]],0,1.03,blue);
    for (const s of [-1,1]) {
      panel([[0.41,0.12],[0.55,0.46],[0.8,0.41],[0.89,0.06],[0.79,-0.41],[0.52,-0.49]],s*0.485,0.3,dark);
      panel([[0.47,0.04],[0.56,0.37],[0.78,0.32],[0.83,0.08],[0.76,-0.3],[0.55,-0.37]],s*0.647,0.08,blue);
      box(0.54,0.774,0.019,0.068,0.236,inset,s*0.69);
      box(0.559,0.745,0.019,0.04,0.084,accent,s*0.724);
    }
    // 開口縁から奥へ段を重ねる。中央の発光面は銃口より内側。
    const shell = (path, c) => put(new T.LatheGeometry(path.map(([t, r]) => new T.Vector2(D * r, y(t))), 40), c);
    shell([[0.062, 0.36], [0.024, 0.53], [0.005, 0.56], [0, 0.59], [0.002, 0.63], [0.013, 0.65], [0.16, 0.595], [0.19, 0.51]], steel);
    shell([[0.063, 0.33], [0.059, 0.405], [0.038, 0.502], [0.027, 0.535]], accent);
    tube(0.06, 0.069, 0.375, accent);
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 4;
      put(new T.BoxGeometry(0.045 * D, L * 0.028, 0.09 * D).rotateX(-Math.atan2(D * 0.132, L * 0.028))
        .translate(0, y(0.029), D * 0.51).rotateY(a), dark);
    }
    panel([[0.048, 0.55], [0.082, 0.72], [0.24, 0.84], [0.37, 0.69], [0.39, 0.34], [0.14, 0.19], [0.094, 0.3]], 0, 1.08, blue);
    panel([[0.157, 0.76], [0.21, 0.92], [0.355, 0.86], [0.397, 0.6], [0.28, 0.59]], 0, 1.16, dark);
    box(0.04, 0.12, 0.685, 0.37, 0.14, dark);
    box(0.039, 0.054, 0.685, 0.275, 0.072, accent);
    for (const s of [-1, 1]) {
      const slits = [0.114, 0.154, 0.194].map(t => [[t, -0.65], [t + 0.014, -0.65], [t + 0.035, -0.325], [t + 0.021, -0.325]]);
      panel([[0.066, -0.777], [0.099, -0.232], [0.266, -0.14], [0.315, -0.29], [0.256, -0.706]], s * 0.785, 0.112, blue, slits);
      box(0.207, 0.248, -0.34, 0.37, 0.29, dark, s * 0.555);
      panel([[0.216, -0.041], [0.272, 0.435], [0.387, 0.424], [0.466, 0.144], [0.438, -0.22], [0.268, -0.295]], s * 0.61, 0.551, blue);
      for (const t of [0.282, 0.322, 0.362]) {
        panel([[t, -0.211], [t + 0.013, -0.211], [t + 0.041, 0.251], [t + 0.028, 0.251]], s * 0.89, 0.063, inset);
        panel([[t + 0.004, -0.18], [t + 0.01, -0.18], [t + 0.034, 0.215], [t + 0.028, 0.215]], s * 0.921, 0.025, accent);
      }
      box(0.246, 0.356, 0.61, 0.11, 0.19, inset, s * 0.615);
      box(0.259, 0.342, 0.61, 0.04, 0.069, accent, s * 0.672);
    }
  } else {
    tube(0.8, 1, 0.47, dark);
    panel([[0.69, -0.81], [0.69, 0.81], [0.79, 1.04], [0.935, 0.43], [0.935, -0.43], [0.79, -1.04]], 0, 0.85, dark);
    box(0.688, 0.712, 0, 0.6, 1.15, inset);
    tube(0.67, 0.702, 0.275, steel);
    tube(0.665, 0.689, 0.194, accent);
    for (const s of [-1, 1]) {
      const rail = (path, x, w, c) => panel(path.map(([t, z]) => [t, s * z]), x, w, c);
      rail([[0.002, 1.135], [0.039, 0.68], [0.671, 0.68], [0.738, 0.44], [0.875, 0.524], [0.79, 1.135]], 0, 0.73, dark);
      box(0.034, 0.78, 1.161 * s, 0.73, 0.083, trim);
      box(0.041, 0.654, 0.651 * s, 0.32, 0.07, inset);
      box(0.049, 0.629, 0.618 * s, 0.117, 0.033, accent);
      rail([[0.002, 1.16], [0.037, 0.718], [0.088, 0.718], [0.122, 1.161]], 0, 0.803, steel);
      rail([[0.476, 1.186], [0.532, 0.617], [0.714, 0.581], [0.832, 0.981], [0.803, 1.186]], 0, 0.927, steel);
      for (const side of [-1, 1]) {
        box(0.122, 0.492, 0.905 * s, 0.044, 0.126, inset, side * 0.37);
        rail([[0.548, 1.085], [0.581, 0.755], [0.716, 0.724], [0.783, 1.085]], side * 0.466, 0.046, trim);
        box(0.616, 0.709, 0.923 * s, 0.037, 0.063, accent, side * 0.491);
      }
      for (const t of [0.222, 0.334, 0.446]) {
        const terminal = (r, z, h, c) => put(new T.CylinderGeometry(r * D, r * D, h * D, 12)
          .rotateX(Math.PI / 2).translate(0, y(t), s * z * D), c);
        terminal(0.211, 0.619, 0.22, steel);
        terminal(0.17, 0.49, 0.08, inset);
        terminal(0.135, 0.436, 0.063, accent);
      }
    }
  }

  // 放電の芯と余光は同じシェーダで描く。GLB に残るのは発光面と実体部分。
  function effect(geometry, vertex, fragment) {
    const mat = new T.ShaderMaterial({
      uniforms: { tint: { value: new T.Color(accent) }, energy: { value: 1 }, radius: { value: D } },
      transparent: true, premultipliedAlpha: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `uniform float radius; varying vec2 v; void main(){${vertex}}`,
      fragmentShader: `uniform float energy; uniform vec3 tint; varying vec2 v;
        void main(){ ${fragment}
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    mat.forceSinglePass = true;
    const mesh = new T.Mesh(geometry, mat);
    mesh.userData.preview = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  }
  const orb = effect(new T.PlaneGeometry(2.4, 2.4),
    `v = position.xy;
     vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.);
     p.xy += v * radius * length(modelViewMatrix[0].xyz);
     gl_Position = projectionMatrix * p;`,
    `float r = length(v);
     float halo = exp(-4.8*r) * (1. - smoothstep(.8,1.2,r));
     float core = exp(-24.*r*r);
     float rim = exp(-97.*(r-.32)*(r-.32));
     gl_FragColor = vec4((vec3(7.)*core + tint*(halo*11. + rim*1.25))*energy, 0.);`);
  orb.position.y = y(origin);
  if (!rails) return (time, boost) => {
    orb.material.uniforms.energy.value = 0.28 + 0.07 * Math.sin(time * 7) + boost * 1.7;
  };

  // 三対の端子をつなぐ稲妻と、その交点を通り銃口へ集束する放電。
  const paths = 10, steps = 24, g = new T.BufferGeometry(), indices = [];
  const attribute = (name, size) => {
    const a = new T.BufferAttribute(new Float32Array(paths * (steps + 1) * 2 * size), size).setUsage(T.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  };
  const pos = attribute("position", 3), dir = attribute("normal", 3), uv = attribute("uv", 2);
  const pts = Array.from({ length: steps + 1 }, () => new T.Vector3()), d = new T.Vector3();
  for (let p = 0; p < paths; p++) for (let i = 0; i < steps; i++) {
    const a = (p * (steps + 1) + i) * 2;
    indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  g.setIndex(indices);
  const arcs = effect(g,
    `v = uv;
     vec4 p = modelViewMatrix * vec4(position,1.);
     vec2 delta = (modelViewMatrix * vec4(normal,0.)).xy;
     vec2 side = vec2(-delta.y,delta.x) * inversesqrt(max(dot(delta,delta),1.e-15));
     p.xy += side * v.x * length(modelViewMatrix[0].xyz) * radius * .114 * sqrt(v.y);
     gl_Position = projectionMatrix * p;`,
    `float w = max(.075, .42 * fwidth(v.x));
     float core = exp(-v.x*v.x/(w*w)) * .075/w;
     float bloom = exp(-abs(v.x)*5.1);
     gl_FragColor = vec4((vec3(3.2)*core + tint*(core*11.+bloom*1.7))*energy*v.y,0.);`);
  let last = -1;
  return (time, boost) => {
    const tick = Math.floor(time * 15);
    arcs.material.uniforms.energy.value = 0.84 + 0.19 * Math.sin(time * 41) + 1.5 * boost;
    orb.material.uniforms.energy.value = 0.43 + 0.12 * Math.cos(time * 13) + 1.6 * boost;
    if (tick === last) return;
    last = tick;
    let seed = tick * 31 + group.id * 151 + 1;
    const rand = () => (seed = seed * 16807 % 2147483647) / 1073741824 - 1;
    for (let p = 0; p < paths; p++) {
      const center = p < 2, a = pts[0], b = pts[steps], phase = Math.PI * rand();
      if (center) {
        a.set(0, y(origin), 0);
        b.set(0, y(0.665), 0);
      } else if (p < 8) {
        const t = 0.222 + 0.112 * ((p - 2) % 3);
        a.set(0, y(t), 0.413 * D);
        b.set(0, y(p < 5 ? t : t - 0.112), -0.413 * D);
      } else {
        a.set(0, y(origin), 0);
        b.set(0, y(0.061), (p === 8 ? 1 : -1) * D * 0.68);
      }
      for (let i = 1; i < steps; i++) {
        const t = i / steps, q = pts[i].lerpVectors(a, b, t), r = D * Math.sin(t * Math.PI);
        q.x += r * (0.15 * Math.sin(phase + t * 12) + 0.105 * rand());
        q.y += r * (center ? 0.05 : 0.22) * rand();
        q.z += r * (0.16 * Math.cos(phase + t * 11) + 0.12 * rand());
      }
      for (let i = 0; i <= steps; i++) {
        const q = pts[i], gain = (p === 0 ? 1.16 : p > 4 ? 0.47 : 0.78) + 0.2 * rand();
        d.subVectors(pts[i + 1] || b, pts[i - 1] || a);
        for (let edge = 0; edge < 2; edge++) {
          const k = (p * (steps + 1) + i) * 2 + edge;
          pos.setXYZ(k, q.x, q.y, q.z);
          dir.setXYZ(k, d.x, d.y, d.z);
          uv.setXY(k, 2 * edge - 1, gain);
        }
      }
    }
    pos.needsUpdate = dir.needsUpdate = uv.needsUpdate = true;
  };
};
