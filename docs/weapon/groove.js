/* 部品の表面に溝を彫る。面を溝の形で切り分け、溝の中を内側へ下げ、縁に壁を作る。three.js には依存しない。
   使い方: prep(pos, nor, idx) で表面を用意し、build(mesh, grooves) で溝入りの三角形を作る。
   groove: { mode: "LINE" 枠だけ | "FILL" 囲った内側 | "OPEN" 閉じない線, pts: [{ p, n }], width, depth } */
window.WeaponGroove = (() => {
  "use strict";
  const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => add(a, b, -1);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.sqrt(dot(a, a));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const FACING = 0.05;   // 溝の向きに対して、これより表を向いた面だけを彫る
  const WIDE = "点の間が離れすぎています。間に点を足してください。", CROSS = "線が交わっています。点の順番を直してください。", FAR = "囲った範囲が裏側まで回り込んでいます。範囲を狭くしてください。";

  function prep(pos, nor, idx) {
    const tris = [], V = (arr, i) => [arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); }
    const diag = len(sub(hi, lo)) || 1, key = (p) => p.map((v) => Math.round(v / diag * 1e6)).join(), edges = new Map();
    for (let t = 0; t < idx.length; t += 3) {
      const v = [0, 1, 2].map((k) => V(pos, idx[t + k])), c = cross(sub(v[1], v[0]), sub(v[2], v[0]));
      if (len(c) < diag * diag * 1e-12) continue;
      const tri = { v, n: [0, 1, 2].map((k) => V(nor, idx[t + k])), N: norm(c), adj: [null, null, null] }, ks = v.map(key);
      for (let k = 0; k < 3; k++) edges.set(ks[k] + "|" + ks[(k + 1) % 3], tri);
      tri.ks = ks; tris.push(tri);
    }
    for (const t of tris) for (let k = 0; k < 3; k++) t.adj[k] = edges.get(t.ks[(k + 1) % 3] + "|" + t.ks[k]) ?? null;
    return { tris, diag };
  }
  // 半直線が最初に当たる所。front: 表を向いた面だけに当てる
  function ray(mesh, o, d, front) {
    let best = null, bt = Infinity;
    for (const t of mesh.tris) {
      const nd = dot(t.N, d);
      if (front ? nd > -1e-6 : Math.abs(nd) < 1e-9) continue;
      const s = dot(t.N, sub(t.v[0], o)) / nd;
      if (s < 0 || s >= bt) continue;
      const x = add(o, d, s); let ok = true;
      for (let k = 0; k < 3 && ok; k++) ok = dot(cross(sub(t.v[(k + 1) % 3], t.v[k]), sub(x, t.v[k])), t.N) >= -1e-9 * mesh.diag * mesh.diag;
      if (ok) { best = t; bt = s; }
    }
    return best && { p: add(o, d, bt), n: best.N, t: bt };
  }
  function closest(t, p) {
    const q = add(p, t.N, -dot(t.N, sub(p, t.v[0])));
    let inside = true, best = null, bd = Infinity;
    for (let k = 0; k < 3; k++) {
      const a = t.v[k], e = sub(t.v[(k + 1) % 3], a);
      if (dot(cross(e, sub(q, a)), t.N) < 0) inside = false;
      const x = add(a, e, Math.max(0, Math.min(1, dot(sub(p, a), e) / dot(e, e)))), d = len(sub(x, p));
      if (d < bd) { bd = d; best = x; }
    }
    return inside ? q : best;
  }
  // 形が変わっても点が表面に乗るよう、いちばん近い表面に合わせる
  function snap(mesh, pt) {
    let best = null, bd = Infinity;
    for (const t of mesh.tris) {
      const x = closest(t, pt.p), f = dot(t.N, pt.n), d = len(sub(x, pt.p)) + (f < 0.3 ? mesh.diag * 0.5 : 0) + (1 - f) * mesh.diag * 1e-4;
      if (d < bd) { bd = d; best = { p: x, n: t.N }; }
    }
    return best;
  }
  // 2 点の間を、表面に沿って並ぶ点
  function between(mesh, a, b, nav, K) {
    const out = [];
    for (let k = 0; k <= K; k++) { const h = ray(mesh, add(lerp(a.p, b.p, k / K), nav, mesh.diag * 2), [-nav[0], -nav[1], -nav[2]], true); if (h) out.push(h); }
    return out;
  }
  const segNav = (a, b) => { const s = add(a.n, b.n); return len(s) < 0.5 ? null : norm(s); };
  function basis(d) { const u = norm(cross(Math.abs(d[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], d)); return [u, cross(d, u)]; }
  const area2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  function crosses(P) {
    const n = P.length;
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const a = P[i], b = P[(i + 1) % n], c = P[j], d = P[(j + 1) % n];
      if (area2(a, b, c) * area2(a, b, d) < 0 && area2(c, d, a) * area2(c, d, b) < 0) return true;
    }
    return false;
  }
  function earcut(P) {   // P: 反時計回り
    const I = P.map((_, i) => i), out = [];
    let guard = 0;
    while (I.length > 3 && guard++ < 2000) {
      let cut = -1;
      for (let i = 0; i < I.length && cut < 0; i++) {
        const a = I[(i + I.length - 1) % I.length], b = I[i], c = I[(i + 1) % I.length], A = area2(P[a], P[b], P[c]);
        if (A <= 1e-12) { if (Math.abs(A) <= 1e-12) cut = i; continue; }
        if (!I.some((q) => q !== a && q !== b && q !== c && area2(P[a], P[b], P[q]) >= 0 && area2(P[b], P[c], P[q]) >= 0 && area2(P[c], P[a], P[q]) >= 0)) cut = i;
      }
      if (cut < 0) return null;
      const tri = [I[(cut + I.length - 1) % I.length], I[cut], I[(cut + 1) % I.length]];
      if (area2(...tri.map((q) => P[q])) > 1e-12) out.push(tri);
      I.splice(cut, 1);
    }
    if (area2(...I.map((q) => P[q])) > 1e-12) out.push([...I]);
    return out;
  }
  // 囲った範囲の、彫る向きと平面上の形
  function outline2(pts) {
    const s = pts.reduce((a, q) => add(a, q.n), [0, 0, 0]);
    if (len(s) < 0.2 * pts.length) return { warn: FAR };
    const d = norm(s);
    if (pts.some((q) => dot(q.n, d) < 0.12)) return { warn: FAR };
    const [u, v] = basis(d); let P = pts.map((q) => [dot(q.p, u), dot(q.p, v)]), order = pts;
    if (P.reduce((a, q, i) => { const r = P[(i + 1) % P.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) < 0) { P = [...P].reverse(); order = [...pts].reverse(); }
    return crosses(P) ? { warn: CROSS } : { d, u, v, P, order };
  }
  // 画面に出す線 (表面に沿った折れ線)
  function path(mesh, raw, mode, done = true) {
    const pts = raw.map((q) => snap(mesh, q)), out = [], n = pts.length, close = done && mode !== "OPEN" && n > 2;
    const o = mode === "FILL" && n > 2 ? outline2(pts) : null;
    for (let i = 0; i < (close ? n : n - 1); i++) { const a = pts[i], b = pts[(i + 1) % n], nav = o?.d ?? segNav(a, b); out.push(nav ? between(mesh, a, b, nav, 16) : [a, b]); }
    return { pts, lines: out };
  }

  // 溝 1 本を、凸の立体 (平面の集まり) に分ける。立体と表面の重なりが、溝の形になる
  function region(mesh, g) {
    const pts = g.pts.map((q) => snap(mesh, q)).filter((q, i, a) => !i || len(sub(q.p, a[i - 1].p)) > mesh.diag * 1e-4), cells = [], samples = [];
    if (pts.length > 2 && g.mode !== "OPEN" && len(sub(pts[0].p, pts.at(-1).p)) < mesh.diag * 1e-4) pts.pop();
    if (pts.length < (g.mode === "OPEN" ? 2 : 3)) return { warn: CROSS };
    const cell = (nav, planes, h) => cells.push({ nav, planes: [...planes, [...nav.map((v) => -v), -h]] });
    if (g.mode === "FILL") {
      const o = outline2(pts); if (o.warn) return o;
      const T = earcut(o.P); if (!T || !T.length) return { warn: CROSS };
      o.order.forEach((a, i) => samples.push(...between(mesh, a, o.order[(i + 1) % o.order.length], o.d, 8)));
      for (const t of T) for (const [a, b] of [[1 / 3, 1 / 3], [0.6, 0.2], [0.2, 0.6], [0.2, 0.2], [0.45, 0.45], [0.45, 0.1], [0.1, 0.45]]) {
        const [A, B, C] = t.map((q) => o.order[q].p), x = add(add(lerp(A, B, a), sub(C, A), b), o.d, mesh.diag * 2), h = ray(mesh, x, o.d.map((v) => -v), true);
        if (h) samples.push(h);
      }
      const h = Math.min(...samples.map((q) => dot(q.p, o.d))) - mesh.diag * 0.02;
      for (const t of T) cell(o.d, [0, 1, 2].map((k) => { const a = o.P[t[k]], b = o.P[t[(k + 1) % 3]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, m = add(o.u.map((v) => v * nx), o.v, ny); return [...m, nx * a[0] + ny * a[1]]; }), h);
    } else {
      const w = g.width / 2, n = pts.length, m = g.mode === "OPEN" ? n - 1 : n;
      for (let i = 0; i < m; i++) {
        const a = pts[i], b = pts[(i + 1) % n], nav = segNav(a, b);
        if (!nav) return { warn: WIDE };
        const S = between(mesh, a, b, nav, 8); samples.push(...S);
        const c = sub(b.p, a.p), t0 = add(c, nav, -dot(c, nav)), L = len(t0);
        if (L < mesh.diag * 1e-5) return { warn: WIDE };
        const t = norm(t0), u = cross(nav, t), da = dot(a.p, t), ua = dot(a.p, u);
        cell(nav, [[...t, da + L], [...t.map((v) => -v), -da], [...u, ua + w], [...u.map((v) => -v), w - ua]], Math.min(dot(a.p, nav), dot(b.p, nav), ...S.map((q) => dot(q.p, nav))) - g.width - mesh.diag * 0.005);
      }
      for (const q of pts) {   // 曲がり角と端は丸くつなぐ
        const [u, v] = basis(q.n); samples.push(q);
        cell(q.n, Array.from({ length: 16 }, (_, k) => { const a = (k / 16) * Math.PI * 2 + 0.1234, d = add(u.map((x) => x * Math.cos(a)), v, Math.sin(a)); return [...d, dot(d, q.p) + w]; }), dot(q.p, q.n) - g.width - mesh.diag * 0.005);
      }
    }
    // 突き抜けないよう、いちばん薄い所の 8 割までにする
    let thin = Infinity;
    for (const q of samples) { const h = ray(mesh, add(q.p, q.n, -mesh.diag * 1e-5), q.n.map((v) => -v), false); if (h) thin = Math.min(thin, h.t); }
    return { cells, samples, depth: Math.max(mesh.diag * 1e-4, Math.min(g.depth, thin * 0.8)), limited: g.depth > thin * 0.8 + 1e-6 };
  }

  function split(poly, pl, eps) {   // poly: [{ p, n, e }]。e は「次の頂点までの辺」が元の三角形の何番の辺か (−1: 切り口)
    const s = poly.map((q) => { const d = pl[0] * q.p[0] + pl[1] * q.p[1] + pl[2] * q.p[2] - pl[3]; return Math.abs(d) < eps ? 0 : d; });
    if (s.every((d) => d <= 0)) return [poly, null];
    if (s.every((d) => d >= 0)) return [null, poly];
    const I = [], O = [];
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length, a = poly[i], b = poly[j], sa = s[i], sb = s[j];
      if (sa <= 0) I.push({ ...a, e: sa === 0 && sb > 0 ? -1 : a.e });
      if (sa >= 0) O.push({ ...a, e: sa === 0 && sb < 0 ? -1 : a.e });
      if (sa * sb < 0) { const t = sa / (sa - sb), m = { p: lerp(a.p, b.p, t), n: lerp(a.n, b.n, t) }; I.push({ ...m, e: sa < 0 ? -1 : a.e }); O.push({ ...m, e: sa > 0 ? -1 : a.e }); }
    }
    return [I.length > 2 ? I : null, O.length > 2 ? O : null];
  }

  function build(mesh, grooves) {
    const info = grooves.map((g) => region(mesh, g)), act = info.filter((r) => !r.warn).sort((a, b) => b.depth - a.depth);
    const eps = mesh.diag * 1e-7, pos = [], nor = [], tag = [], S = act.flatMap((r) => r.samples), memo = new Map();
    // 下げる向き。近くの溝の線の向きをなめらかに混ぜるので、角をまたいでも底が途切れない
    const dir = (p) => {
      const k = p.map((v) => Math.round(v / mesh.diag * 1e6)).join(); let d = memo.get(k);
      if (!d) { d = [0, 0, 0]; const r = (mesh.diag * 0.004) ** 2; for (const q of S) { const e = sub(q.p, p), w = 1 / (dot(e, e) + r) ** 2; d = add(d, q.n, w); } d = norm(d); memo.set(k, d); }
      return d;
    };
    const down = (p, d) => (d ? add(p, dir(p), -d) : p), out = (a, b, c, cutFace = 0) => { tag.push(cutFace); for (const q of [a, b, c]) { pos.push(...q.p); nor.push(...norm(q.n)); } };
    const fan = (P, c) => { for (let i = 1; i < P.length - 1; i++) out(P[0], P[i], P[i + 1], c); };
    const within = (c, p, tol) => c.planes.every((q) => q[0] * p[0] + q[1] * p[1] + q[2] * p[2] - q[3] <= tol);
    const depthAt = (p, N) => { for (const r of act) for (const c of r.cells) if (dot(N, c.nav) > FACING && within(c, p, eps * 2)) return r.depth; return 0; };
    for (const tri of mesh.tris) {
      let free = [tri.v.map((p, i) => ({ p, n: tri.n[i], e: i }))]; const cut = [], near = [];
      for (const r of act) for (const c of r.cells) {
        if (dot(tri.N, c.nav) <= FACING || c.planes.some((q) => tri.v.every((p) => q[0] * p[0] + q[1] * p[1] + q[2] * p[2] - q[3] >= -eps))) continue;
        near.push(c); const next = [];
        for (const P of free) {
          let rest = P; const outs = [];
          for (const q of c.planes) { const [a, b] = split(rest, q, eps); if (b) outs.push(b); rest = a; if (!rest) break; }
          if (rest) { cut.push({ P: rest, d: r.depth }); next.push(...outs); } else next.push(P);
        }
        free = next;
      }
      free.forEach((P) => fan(P, 0));
      for (const { P, d } of cut) {
        fan(P.map((q) => ({ p: down(q.p, d), n: q.n })), 1);
        for (let i = 0; i < P.length; i++) {
          const a = P[i].p, b = P[(i + 1) % P.length].p, tag = P[i].e, e = sub(b, a), L = len(e);
          if (L < eps * 10) continue;
          const other = tag >= 0 ? tri.adj[tag] : null, N = tag >= 0 ? other?.N : tri.N;
          const side = N ? norm(tag >= 0 ? cross(N, sub(a, b)) : cross(e, tri.N)) : null, ts = [0, 1];
          if (N) for (const r of act) for (const c of r.cells) for (const q of c.planes) {
            const x = dot(q, a) - q[3], y = dot(q, b) - q[3];
            if (x * y < 0) { const t = x / (x - y); if (within(c, lerp(a, b, t), mesh.diag * 1e-4)) ts.push(t); }
          }
          ts.sort((x, y) => x - y);
          for (let k = 0; k < ts.length - 1; k++) {
            const t0 = ts[k], t1 = ts[k + 1]; if ((t1 - t0) * L < eps * 4) continue;
            const o = N ? depthAt(add(lerp(a, b, (t0 + t1) / 2), side, mesh.diag * 2e-5), N) : 0;
            if (o >= d - 1e-9) continue;
            const lo0 = down(a, d), lo1 = down(b, d), hi0 = down(a, o), hi1 = down(b, o), q = [lerp(hi0, hi1, t0), lerp(hi0, hi1, t1), lerp(lo0, lo1, t1), lerp(lo0, lo1, t0)];
            const n = norm(cross(sub(q[1], q[0]), sub(q[3], q[0]))); const w = q.map((p) => ({ p, n }));
            out(w[0], w[1], w[2], 1); out(w[0], w[2], w[3], 1);
          }
        }
      }
    }
    return { pos, nor, tag, info: info.map((r) => ({ warn: r.warn ?? null, depth: r.depth, limited: !!r.limited })) };
  }
  return { prep, ray, path, build, WIDE, CROSS, FAR };
})();
