/* 部品表面のプリセット。各ユニットは X が長手、Z が外向き、Z=0 が取付面。
   寸法・位置は取付先に対する比率で保存し、メッシュや時間は JSON に含めない。 */
window.WeaponFittings = (T, look, groove) => {
  "use strict";
  const { clamp, degToRad: rad } = T.MathUtils;
  const names = { hose: "耐圧チューブ", twin: "双連ケーブル", coil: "放電コイル", turbine: "タービン", vent: "放熱フィン", wing: "展開パネル", exhaust: "排煙ノズル", slits: "斜めスリット", panel: "段付きパネル溝" };
  const ROUTES = ["ARCH", "LINE", "ARC", "BEZIER"];
  const isCut = (type) => type === "slits" || type === "panel";
  const moving = (type) => ["turbine", "vent", "wing"].includes(type);
  const faceOf = (p) => p.shape === "PRISM" && p.axis === "X" ? "+Z" : "-X";
  // 面上の長い辺に長手を合わせる。X 側面では前後と上下、上面では前後と左右。
  function axes(p, face) {
    const k = "XYZ".indexOf(face[1]), s = face[0] === "+" ? 1 : -1;
    const [a, b] = [1, 2, 0].filter(i => i !== k).sort((i, j) => p.size[j] - p.size[i]);
    const unit = (i, v = 1) => new T.Vector3().setComponent(i, v);
    const N = unit(k, s), V = unit(b), U = V.clone().cross(N);
    return { U, V, N, a, b, k, length: p.size[a], width: p.size[b] };
  }
  function preset(type, p, face = faceOf(p)) {
    const { length, width } = axes(p, face), disc = type === "turbine" || type === "exhaust";
    const ratio = disc ? 0.85 : type === "coil" ? 3.2 : type === "twin" ? 3.6 : 4;
    const size = Math.max(0.08, Math.min(0.77, width * ratio / length));
    const d = { type, face, u: 0, v: 0, length: Math.round(size * 100) / 100, angle: 0, accent: "#56dfff" };
    if (type === "hose" || type === "twin") Object.assign(d, { radius: 0.04, bend: 0.08, count: 9, route: "ARCH", accent: type === "hose" ? "#f6892a" : "#3ae2f2" });
    if (type === "coil") Object.assign(d, { radius: 0.095, count: 8, power: 1 });
    if (moving(type)) Object.assign(d, { drive: type === "turbine" ? "RUN" : "HEAT", start: 0.55 });
    if (type === "vent") Object.assign(d, { count: 6, travel: 64, smoke: 0.75, accent: "#ff772d" });
    if (type === "wing") Object.assign(d, { travel: 67, accent: "#ffc04c" });
    if (type === "turbine") Object.assign(d, { speed: 72, smoke: 0.45 });
    if (type === "exhaust") Object.assign(d, { smoke: 1, accent: "#ff8936" });
    return d;
  }
  // JSON 読み込み時も UI と同じ範囲に収める。特に分割数は生成される面数に影響する。
  function readDetails(p, list) {
    if (!Array.isArray(list)) return [];
    return list.filter(q => q && Object.hasOwn(names, q.type) && !isCut(q.type)).map(q => {
      const d = preset(q.type, p, /^[+-][XYZ]$/.test(q.face) ? q.face : faceOf(p));
      const limits = { length: [0.05, 1.5], u: [-0.48, 0.48], v: [-0.48, 0.48], angle: [-180, 180],
        start: [0, 0.95], travel: [0, 100], smoke: [0, 1], power: [0, 2], count: [3, 16], speed: [-240, 240],
        bend: [-1, 1], radius: q.type === "coil" ? [0.05, 0.15] : [0.02, 0.075] };
      for (const k of Object.keys(d)) if (limits[k] && Number.isFinite(q[k])) d[k] = clamp(q[k], ...limits[k]);
      if (d.count) d.count = Math.round(d.count);
      if (d.drive && ["RUN", "HEAT", "FIRE", "CHARGE", "XFORM"].includes(q.drive)) d.drive = q.drive;
      if (/^#[0-9a-f]{6}$/i.test(q.accent)) d.accent = q.accent;
      if ("route" in d) {   // チューブのつなぎ方と、始点・終点・取っ手
        if (ROUTES.includes(q.route)) d.route = q.route;
        for (const [k, n, lim] of [["a", 2, 1.5], ["b", 2, 1.5], ["c0", 3, 2], ["c1", 3, 2]])
          if (Array.isArray(q[k]) && q[k].length === n && q[k].every(Number.isFinite)) d[k] = q[k].map((x) => clamp(x, -lim, lim));
      }
      return d;
    });
  }
  // 各面へレイを飛ばし、先細りや膨らみも含む実際の表面を使う。
  function project(mesh, frame, u, v) {
    const { U, V, N, length, width } = frame;
    const o = U.clone().multiplyScalar(u * length).addScaledVector(V, v * width).addScaledVector(N, 2 * mesh.diag);
    return groove.ray(mesh, o.toArray(), N.clone().negate().toArray(), true);
  }
  function locate(p, d, point) {
    const { U, V } = axes(p, d.face);
    const q = new T.Vector3(...point);
    d.u = clamp(+q.dot(U).toFixed(3), -0.48, 0.48);
    d.v = clamp(+q.dot(V).toFixed(3), -0.48, 0.48);
  }
  function mirror(p, d) {
    const { a, b, k } = axes(p, d.face);
    if (k === 0) d.face = d.face === "-X" ? "+X" : "-X";
    if (b === 0) d.v *= -1;
    if (a === 0 || k === 0) d.u *= -1;
    d.angle = -d.angle;
    if (b === 0 && d.bend) d.bend *= -1;
    for (const key of ["a", "b", "c0", "c1"]) if (d[key]) {   // チューブの点も同じように裏返す
      d[key] = [...d[key]];
      if (a === 0 || k === 0) d[key][0] *= -1;
      if (b === 0) d[key][1] *= -1;
    }
  }
  function mount(p, mesh, d, group) {
    const f = axes(p, d.face), h = project(mesh, f, d.u, d.v);
    if (!h) return false;
    const z = new T.Vector3(...h.n), y = z.clone().cross(f.U).normalize(), x = y.clone().cross(z);
    group.position.fromArray(h.p);
    group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
    group.rotateZ(rad(d.angle));
    return true;
  }
  // 標準の溝に変換する。各点の修正・深さ制限などは手描きの溝と共通。
  function cuts(type, p, mesh, face, ptIn) {
    const f = axes(p, face), w = Math.min(f.width, f.length * 0.5);
    const W = w * (p.shape === "BOX" ? 0.51 : 0.42), L = type === "slits" ? Math.min(w * 1.55, f.length * 0.63) : f.length * 0.65;
    const path = (points, mode) => {
      const pts = points.map(([u, v]) => project(mesh, f, u * L / f.length, v * W / f.width));
      return pts.every(Boolean) ? { mode, pts: pts.map(q => ptIn(p, q)), width: w * 0.044, depth: w * (mode === "FILL" ? 0.09 : 0.055) } : null;
    };
    const panel = [[-0.5, -0.23], [-0.43, -0.5], [0.14, -0.5], [0.22, -0.23], [0.44, -0.23], [0.5, 0.04], [0.5, 0.5], [-0.41, 0.5], [-0.5, 0.2]];
    const list = type === "panel" ? [path(panel, "LINE")] : Array.from({ length: 5 }, (_, i) => {
      const x = (i - 2) * 0.18;
      return path([[x - 0.12, -0.42], [x - 0.09, -0.5], [x - 0.04, -0.5], [x + 0.12, 0.42], [x + 0.09, 0.5], [x + 0.04, 0.5]], "FILL");
    });
    return list.every(Boolean) ? list : [];
  }

  // 静止部品を材質ごとにまとめ、回転軸ごとにだけノードを分ける。
  function batch(parent, p, index, layerLook) {
    const sets = new Map();
    function add(geo, finish, color, intensity = 2.4) {
      const key = [finish, color, intensity].join(":");
      if (!sets.has(key)) sets.set(key, { finish, color, intensity, geos: [] });
      sets.get(key).geos.push(geo);
    }
    function flush() {
      for (const { finish, color, intensity, geos } of sets.values()) {
        const n = geos.reduce((k, g) => k + (g.index ?? g.attributes.position).count, 0);
        const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
        let out = 0;
        for (const g of geos) {
          const a = g.attributes, idx = g.index;
          for (let i = 0; i < (idx ?? a.position).count; i++) {
            const j = (idx ? idx.array[i] : i) * 3;
            for (let k = j; k < j + 3; k++, out++) { pos[out] = a.position.array[k]; nor[out] = a.normal.array[k]; }
          }
          g.dispose();
        }
        const m = look.material({ finish, color });
        if (finish === "GLOW") m.emissiveIntensity = intensity;
        const mesh = new T.Mesh(look.geometry(look.finish(pos, nor, null, null, 0.37)), m);
        mesh.name = parent.name + "_" + finish + "_" + color.slice(1);
        mesh.userData = { layer: p.layer, part: p.id, detail: index };
        layerLook(mesh, p);
        parent.add(mesh);
      }
      sets.clear();
    }
    return { add, flush };
  }

  function build(p, index, mesh, layerLook) {
    const d = p.details[index], group = new T.Group(), { type, accent } = d;
    group.name = "WP_" + type + "_" + p.id + "_" + index;
    const L = axes(p, d.face).length * d.length, R = L * (d.radius || 0);
    const out = { group, p, index, d, pivots: [], length: L };
    const batches = [], make = (parent) => {
      const b = batch(parent, p, index, layerLook); batches.push(b); return b.add;
    };
    const add = make(group);
    function pivot(x, y, z, axis, sign) {
      const n = new T.Group(); n.name = group.name + "_joint_" + out.pivots.length;
      n.position.set(x, y, z); group.add(n);
      out.pivots.push({ node: n, axis, sign });
      return make(n);
    }
    function emitter(z, width) {
      out.source = new T.Object3D(); out.source.position.z = z; out.source.userData.preview = true;
      group.add(out.source); out.width = width;
    }
    const opts = { ...d, THREE: T, group, add, L, R };
    if (type === "coil") out.arcs = window.WeaponCoil(opts);
    else if (type === "hose" || type === "twin") window.WeaponTubing(opts);
    else machinery(opts, pivot, emitter);
    batches.forEach(b => b.flush());
    out.mounted = mount(p, mesh, d, group);
    group.visible = out.mounted;
    return out;
  }

  function machinery({ type, accent, L, add, count }, pivot, emitter) {
    const steel = "#929da5", charcoal = "#1c252e", shell = "#466072", rubber = "#0a1018", copper = "#b56839";
    const turn = Math.PI * 2;
    const cylinder = (r, h, sides = 40, end = r) => new T.CylinderGeometry(end, r, h, sides).rotateX(Math.PI / 2);
    const ring = (r, h) => new T.TorusGeometry(r, h, 8, 48);
    const block = (x, y, z) => new T.BoxGeometry(x, y, z);
    function plate(points, h, bevel) {
      const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
      shape.closePath();
      return new T.ExtrudeGeometry(shape, { depth: h, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1 });
    }
    function casing(x, y, h, cut) {
      return plate([[-x + cut, -y], [x - cut, -y], [x, -y + cut], [x, y - cut], [x - cut, y], [-x + cut, y], [-x, y - cut], [-x, -y + cut]], h, h * 0.12);
    }
    const bolt = (x, y, z, r) => {
      add(cylinder(r, r * 0.4, 10).translate(x, y, z), "MATTE", rubber);
      add(cylinder(r * 0.68, r * 0.5, 6).translate(x, y, z + r * 0.23), "METAL", steel);
    };
    if (type === "turbine" || type === "exhaust") {
      const r = L / 2, fan = type === "turbine";
      const disc = (z, w, h, color, finish, sides = 40, end = w) => add(cylinder(w * r, h * r, sides, end * r).translate(0, 0, z * r), finish, color);
      const rim = (z, w, h, color, finish) => add(ring(w * r, h * r).translate(0, 0, z * r), finish, color);
      disc(0.07, 0.97, 0.23, charcoal, "PAINT", 12);
      disc(0.2, 0.94, 0.12, steel, "METAL", 12, 0.84);
      disc(0.29, 0.86, 0.13, charcoal, "PAINT", 40, 0.8);
      disc(0.37, 0.76, 0.045, rubber, "MATTE");
      rim(0.27, 0.86, 0.025, accent, "GLOW");
      rim(0.39, 0.76, 0.052, copper, "METAL");
      rim(0.46, 0.77, 0.038, steel, "METAL");
      rim(0.402, 0.63, 0.031, accent, "GLOW");
      for (let i = 0; i < 12; i++) {
        const a = i * turn / 12;
        add(block(0.137 * r, 0.15 * r, 0.195 * r).translate(0.859 * r, 0, 0.318 * r).rotateZ(a), "PAINT", i % 3 ? shell : charcoal);
        bolt(0.86 * r * Math.cos(a), 0.86 * r * Math.sin(a), 0.418 * r, 0.052 * r);
      }
      if (fan) {
        const blade = pivot(0, 0, 0.45 * r, "z", 1);
        for (let i = 0; i < 13; i++) {
          const points = [[0.18, -0.044], [0.49, -0.025], [0.68, 0.09], [0.62, 0.28], [0.46, 0.16], [0.18, 0.065]];
          blade(plate(points, 0.028, 0.008).translate(0, -0.09, 0).rotateX(0.42).scale(r,r,r).rotateZ(turn * i / 13), "METAL", steel);
        }
        blade(cylinder(0.28 * r, 0.17 * r, 24, 0.19 * r).translate(0, 0, 0.04 * r), "PAINT", charcoal);
        blade(ring(0.185 * r, 0.015 * r).translate(0, 0, 0.12 * r), "GLOW", accent);
        blade(cylinder(0.109 * r, 0.08 * r, 6).translate(0, 0, 0.12 * r), "METAL", copper);
      } else {
        rim(0.4, 0.42, 0.037, accent, "GLOW");
        for (let i = -3; i <= 3; i++) {
          const x = 0.18 * r * i, y = Math.sqrt((0.703 * r) ** 2 - x * x);
          add(block(0.065 * r, 2 * y, 0.13 * r).rotateY(0.4).translate(x, 0, 0.445 * r), "METAL", steel);
        }
      }
      emitter(0.52 * r, 1.45 * r);
      return;
    }
    const wing = type === "wing", y = (wing ? 0.168 : 0.13) * L;
    add(casing(0.49 * L, y, 0.036 * L, y * 0.38).translate(0, 0, -0.008 * L), "PAINT", charcoal);
    add(casing(0.429 * L, y * 0.87, 0.016 * L, y * 0.24).translate(0, 0, 0.028 * L), "MATTE", rubber);
    for (const s of [-1, 1]) {
      add(block(0.76 * L, 0.024 * L, 0.022 * L).translate(0, s * (y - 0.016 * L), 0.04 * L), "METAL", steel);
      add(block(0.72 * L, 0.018 * L, 0.008 * L).translate(0, s * y * 0.51, 0.046 * L), "GLOW", accent);
      for (const t of [-1, 1]) bolt(t * L * 0.442, s * y * 0.52, 0.034 * L, 0.022 * L);
    }
    if (wing) {
      for (const s of [-1, 1]) {
        const flap = pivot(0, s * y * 0.9, 0.068 * L, "x", -s);
        const pts = [[-0.416, 0], [0.34, 0], [0.4, 0.055], [0.32, 0.136], [-0.24, 0.136], [-0.416, 0.06]];
        flap(plate(pts.map(([x,y]) => [x,-s*y]), 0.018, 0.006).scale(L, L, L), "PAINT", shell);
        flap(block(0.53 * L, 0.013 * L, 0.01 * L).translate(0.033 * L, -s * 0.115 * L, 0.024 * L), "GLOW", accent, 1.45);
        for (let i = 0; i < 3; i++) flap(block(0.025 * L, 0.075 * L, 0.006 * L).rotateZ(-s * 0.56).translate((0.22 - i * 0.055) * L, -s * 0.05 * L, 0.026 * L), "PAINT", accent);
        for (let i = -2; i <= 2; i++) add(cylinder(0.022 * L, 0.141 * L, 12).rotateY(Math.PI / 2).translate(i * 0.153 * L, s * y * 0.9, 0.068 * L), "METAL", i % 2 ? copper : steel);
      }
    } else {
      const step = 0.78 * L / count;
      for (let i = 0; i < count; i++) {
        const x = (i - count / 2 + 1) * step;
        const fin = pivot(x, 0, 0.066 * L, "y", 1);
        fin(casing(step * 0.425, y * 0.75, 0.012 * L, step * 0.11).translate(-step * 0.48, 0, 0), "PAINT", shell);
        fin(block(step * 0.09, y * 1.23, 0.016 * L).translate(-step * 0.88, 0, 0.003 * L), "METAL", steel);
        add(cylinder(Math.min(0.012 * L, step * 0.15), 2 * y, 10).rotateX(Math.PI / 2).translate(x, 0, 0.065 * L), "METAL", copper);
      }
      emitter(0.1 * L, 0.45 * L);
    }
  }
  return { batch, names, readDetails, isCut, moving, axes, faceOf, preset, cuts, locate, mirror, mount, build };
};
