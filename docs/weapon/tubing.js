/* 耐圧チューブ / 双連ケーブル。取付面が XY、長手が X、外側が +Z。
   つなぎ方 (route): ARCH ゆるい弧 / LINE 直線 / ARC 円弧 / BEZIER ベジェ曲線。
   始点 a・終点 b は [x, y]、取っ手 c0 (始点から)・c1 (終点から) は [x, y, z]。どれも長さ L に対する比 */
window.WeaponTubing = function ({ THREE: T, add, L, R, accent, count, type, bend, route = "ARCH", a, b, c0, c1 }) {
  const twin = type === "twin", r = R * (twin ? 0.67 : 1), gap = twin ? 1.73 * r : 0;
  const sweep = bend * L, height = 2.08 * r, lift = L * 0.032;
  const v = window.WeaponTubing.resolve({ L, R, type, bend, route, a, b, c0, c1 });
  const A = new T.Vector2(v.a[0] * L, v.a[1] * L), B = new T.Vector2(v.b[0] * L, v.b[1] * L);
  const ch = B.clone().sub(A), cl = Math.max(1e-6, ch.length()), dir = ch.clone().divideScalar(cl), perp = new T.Vector2(-dir.y, dir.x), mid = A.clone().add(B).multiplyScalar(0.5);
  const hump = (t) => { const w = 1 - (2 * t - 1) ** 2; return w * w; };
  // 中心線 (t: 0〜1)
  let line = (t, p) => p.set(A.x + ch.x * t, A.y + ch.y * t, height);
  if (route === "ARCH") line = (t, p) => { const u = 2 * t - 1, w = 1 - u * u; return p.set(mid.x + dir.x * u * cl / 2 + perp.x * sweep * w, mid.y + dir.y * u * cl / 2 + perp.y * sweep * w, height + lift * w * w); };
  else if (route === "ARC" && Math.abs(sweep) > 1e-5) {
    // 始点・終点と、真ん中のふくらみ (たわみ) を通る円。ふくらみが弦の半分を超えると半円より大きくなる
    const h = cl / 2, s = Math.abs(sweep), sg = Math.sign(sweep), rad = (h * h + s * s) / (2 * s);
    const c = mid.clone().addScaledVector(perp, sg * (s - rad)), top = mid.clone().addScaledVector(perp, sg * s);
    const a0 = Math.atan2(A.y - c.y, A.x - c.x), span = s > h ? 2 * Math.PI - 2 * Math.asin(Math.min(1, h / rad)) : 2 * Math.asin(Math.min(1, h / rad));
    const at = (ang) => new T.Vector2(c.x + rad * Math.cos(ang), c.y + rad * Math.sin(ang));
    const turn = at(a0 + span / 2).distanceTo(top) < at(a0 - span / 2).distanceTo(top) ? span : -span;
    line = (t, p) => { const q = at(a0 + turn * t); return p.set(q.x, q.y, height + lift * hump(t)); };
  } else if (route === "BEZIER") {
    const V3 = T.Vector3, bz = new T.CubicBezierCurve3(new V3(A.x, A.y, height), new V3(A.x + v.c0[0] * L, A.y + v.c0[1] * L, height + v.c0[2] * L),
      new V3(B.x + v.c1[0] * L, B.y + v.c1[1] * L, height + v.c1[2] * L), new V3(B.x, B.y, height));
    line = (t, p) => bz.getPoint(t, p);
  }
  const steel = "#abb7be", iron = "#455364", rubber = "#141a23", shell = "#283444";
  const stripe = twin ? "GLOW" : "PAINT";

  // 曲がりの内側でも２本の間隔が一定になるよう、中心線の (取付面に沿った) 法線方向へずらす。
  const q0 = new T.Vector3(), q1 = new T.Vector3();
  class Route extends T.Curve {
    constructor(offset, rise = 0) { super(); this.offset = offset; this.rise = rise; }
    getPoint(t, p = new T.Vector3()) {
      line(t, p);
      if (this.offset) {
        line(Math.min(1, t + 1e-3), q1); line(Math.max(0, t - 1e-3), q0);
        let tx = q1.x - q0.x, ty = q1.y - q0.y; const l = Math.hypot(tx, ty);
        if (l < 1e-9) { tx = dir.x; ty = dir.y; } else { tx /= l; ty /= l; }
        p.x -= ty * this.offset; p.y += tx * this.offset;
      }
      p.z += this.rise;
      return p;
    }
  }
  // パネル側の六角座金、絶縁リング、エルボー、頭の六角穴。
  function socket(x, y) {
    function cap(z, h, bottom, top, finish, color, n = 20) {
      const g = new T.CylinderGeometry(top * r, bottom * r, h * r, n);
      g.rotateX(Math.PI / 2).translate(x, y, (z + h / 2) * r);
      add(g, finish, color, 1.65);
    }
    cap(-0.15, 0.44, 1.62, 1.62, "PAINT", shell, 6);
    cap(0.28, 0.12, 1.62, 1.46, "METAL", iron, 6);
    cap(0.38, 0.24, 1.27, 1.27, stripe, accent);
    cap(0.60, 0.44, 1.37, 1.26, "METAL", steel, 8);
    cap(1.02, 2.14, 1.12, 1.12, "PAINT", shell);
    cap(3.14, 0.16, 1.12, 0.95, "METAL", iron);
    cap(3.28, 0.09, 0.82, 0.82, "MATTE", rubber);
    cap(3.36, 0.13, 0.62, 0.56, "METAL", steel, 6);
    cap(3.48, 0.03, 0.34, 0.34, "MATTE", rubber, 6);
  }
  for (const offset of twin ? [-gap, gap] : [0]) {
    const path = new Route(offset), length = path.getLength();
    add(new T.TubeGeometry(path, 48, r, 16), "PAINT", shell);
    if (twin) add(new T.TubeGeometry(new Route(offset, 0.91 * r), 48, 0.23 * r, 8), "GLOW", accent, 1.65);

    // 弧長でリングを配置し、接線に合わせる。両端のかしめは互いに逆向き。
    function band(s, width, radius, finish, color, taper = 0, sides = 16) {
      const u = s / length, at = path.getPointAt(u), dir = path.getTangentAt(u);
      const g = new T.CylinderGeometry((radius + taper) * r, (radius - taper) * r, width, sides);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir));
      add(g.translate(at.x, at.y, at.z), finish, color, 1.65);
    }
    for (const sign of [1, -1]) {
      const end = sign > 0 ? 0 : length, at = path.getPointAt(end / length);
      socket(at.x, at.y);
      const sleeve = (s, w, radius, finish, color, taper = 0, n) =>
        band(end + sign * s * r, w * r, radius, finish, color, sign * taper, n);
      sleeve(0.88, 0.82, 1.08, "PAINT", shell);
      sleeve(1.22, 0.34, 1.25, "METAL", steel, 0, 8);
      sleeve(1.64, 0.62, 1.18, "MATTE", rubber);
      sleeve(1.55, 0.17, 1.21, stripe, accent);
      sleeve(2.04, 0.32, 1.17, "METAL", iron, -0.1);
      sleeve(2.33, 0.13, 1.08, "METAL", steel);
    }
    const pitch = (length - 5 * r) / count;
    for (let i = 0; i < count; i++) {
      const s = 2.5 * r + pitch * (i + 0.5);
      if (twin) {
        band(s, Math.min(0.36 * r, pitch * 0.5), 1.19, "METAL", iron);
      } else {
        const w = Math.min(0.72 * r, pitch * 0.68);
        band(s, w, 1.105, "MATTE", rubber);
        if (i === 0 || i === count - 1) band(s, w * 0.54, 1.13, "PAINT", accent);
      }
    }
  }
  if (twin) {
    // ２本を束ねるサドルと取付面まで届く支柱。
    const m = line(0.5, new T.Vector3()), tg = line(0.51, new T.Vector3()).sub(line(0.49, new T.Vector3())), z = m.z;
    const turn = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.atan2(tg.y, tg.x) || 0);
    add(new T.BoxGeometry(1.26 * r, 1.1 * r, z + 1.24 * r).applyQuaternion(turn).translate(m.x, m.y, z / 2 + 0.54 * r), "PAINT", shell);
    add(new T.BoxGeometry(1.25 * r, 5.56 * r, 0.46 * r).applyQuaternion(turn).translate(m.x, m.y, z + 1.05 * r), "METAL", iron);
    add(new T.CylinderGeometry(0.4 * r, 0.48 * r, 0.26 * r, 6).rotateX(Math.PI / 2).translate(m.x, m.y, z + 1.37 * r), "METAL", steel);
  }
};
// 省略された始点・終点・取っ手を、今の形から決める (画面の取っ手と、形の作り直しで同じ値を使う)
window.WeaponTubing.resolve = ({ L, R, type, bend = 0, route = "ARCH", a, b, c0, c1 }) => {
  const twin = type === "twin", r = R * (twin ? 0.67 : 1), gap = twin ? 1.73 * r : 0, span = (L / 2 - 1.65 * r - gap) / L;
  const A = a ?? [-span, 0], B = b ?? [span, 0], dx = (B[0] - A[0]) / 3, dy = (B[1] - A[1]) / 3, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len, k = bend * 1.33;   // 取っ手は、ゆるい弧と同じふくらみになる向きへ
  return { a: A, b: B, c0: c0 ?? [dx + nx * k, dy + ny * k, 0.04], c1: c1 ?? [-dx + nx * k, -dy + ny * k, 0.04], height: 2.08 * r / L };
};
