// 交換パーツ。各部の取付位置を原点に、編集可能な箱・角柱・円柱だけで組み立てる。
window.WeaponFurniture = (() => {
  const names = {
    stock: { skeleton: "三角フレーム", rail: "フローティングレール", heavy: "重装ストック", linked: "グリップ連結ストック" },
    grip: { ribbed: "リブグリップ", frame: "開放フレーム", heavy: "装甲グリップ" },
    trigger: { hook: "フック式", blade: "ブレード式", paddle: "パドル式" },
    sight: { reflex: "ホロサイト", scope: "望遠スコープ", sensor: "複眼センサー" },
  };
  const en = {
    グリップ連結ストック: "Grip-linked stock", 連結フレーム: "Link frame",
    三角フレーム: "Triangle frame", フローティングレール: "Floating rails", 重装ストック: "Heavy stock",
    リブグリップ: "Ribbed grip", 開放フレーム: "Open frame", 装甲グリップ: "Armored grip",
    フック式: "Hook", ブレード式: "Blade", パドル式: "Paddle",
    ホロサイト: "Holo sight", 望遠スコープ: "Telescopic sight", 複眼センサー: "Multi-eye sensor",
    固定ピン: "Lock pin", 識別帯: "Marking", 発光ライン: "Light strip", 補強リブ: "Stiffener",
    ストック基部: "Stock mount", 肩当て: "Shoulder pad", 後端プレート: "Rear plate", 頬当て: "Cheek rest",
    フレーム上梁: "Upper beam", 斜材: "Diagonal brace", 案内ロッド: "Guide rod", スライド枠: "Slide frame",
    ストック外装: "Stock shell", 側面パネル: "Side panel", グリップ基部: "Grip mount", 握り: "Handle",
    グリップエンド: "Grip end", グリップリブ: "Grip rib", 背面ガード: "Back guard",
    トリガーガード: "Trigger guard", 引き金: "Trigger lever", 引き金の先端: "Trigger tip", 安全レバー: "Safety lever",
    サイト基部: "Sight base", 照準枠: "Sight hood", 投影部: "Projector", 照準点: "Aim point", 鏡筒: "Scope body",
    調整リング: "Focus ring", 照準レンズ: "Sight lens", 調整ダイヤル: "Adjustment dial", 光学センサー: "Optical sensor",
  };
  const ink = "#18222e", blue = "#405367", silver = "#b3babe", orange = "#f47923", black = "#0d131c";
  const metal = { finish: "METAL" }, matte = { finish: "MATTE" }, glow = { finish: "GLOW" };

  function build(role, key, { add, anchor: [x, y, z], triggerGroup, accent = "#51e4fa", gripEnd }) {
    if (!Object.hasOwn(names[role] ?? {}, key)) return;
    const part = (name, size, dy, dz, color, opt = {}, dx = 0) =>
      add({ name, size, pos: [x + dx, y + dy, z + dz], color, bevel: Math.min(0.045, Math.min(...size) * 0.18), ...opt });
    const cyl = (axis, sides = 8) => ({ shape: "PRISM", axis, sides });
    const tilt = a => ({ rot: [a, 0, 0] });
    function pin(dy, dz, length, diameter) {
      part("固定ピン", [length, diameter, diameter], dy, dz, silver, { ...cyl("X"), ...metal });
      part("固定ピン", [length + 0.006, diameter * 0.48, diameter * 0.48], dy, dz, black, cyl("X", 6));
    }
    // 側面図の２点を結ぶ角材。中心と傾きは端点から求める。
    function bar(name, y1, z1, y2, z2, width, thickness, color, opt = {}) {
      const a = Math.atan2(z2 - z1, y2 - y1);
      part(name, [width, Math.hypot(y2 - y1, z2 - z1), thickness], (y1 + y2) / 2, (z1 + z2) / 2, color, { ...tilt(a * 180 / Math.PI), ...opt });
    }
    if (role === "stock") {
      part("ストック基部", [0.52, 0.29, 0.65], 0.11, 0.06, ink);
      part("識別帯", [0.53, 0.066, 0.66], 0.17, 0.06, orange);
      part("後端プレート", [0.44, 0.23, 1.04], 1.68, -0.06, blue, tilt(-5));
      part("肩当て", [0.49, 0.16, 1.09], 1.84, -0.06, black, { ...tilt(-5), ...matte });
      if (key === "linked") {
        const [gx, gy, gz] = gripEnd ?? [x, y - 1, z - 1.50];
        const dy = y + 1.67 - gy, dz = z - 0.52 - gz, dx = x - gx;
        const rot = [Math.atan2(dz, dy) * 180 / Math.PI, 0, -Math.atan2(dx, Math.hypot(dy, dz)) * 180 / Math.PI];
        part("連結フレーム", [0.33, Math.hypot(dx, dy, dz) + 0.095, 0.186], gy - y + dy / 2, gz - z + dz / 2, blue, { rot }, -dx / 2);
        part("フレーム上梁", [0.45, 1.56, 0.25], 0.92, 0.217, silver);
        part("頬当て", [0.51, 1.37, 0.194], 0.954, 0.427, blue, { taper: 0.77 });
        part("補強リブ", [0.42, 1.21, 0.094], 1.025, 0.552, black, matte);
        bar("斜材", 0.64, 0.132, 1.36, -0.51, 0.232, 0.16, ink);
        part("発光ライン", [0.46, 0.38, 0.027], 0.53, 0.205, accent, glow);
      } else if (key === "skeleton") {
        part("フレーム上梁", [0.38, 1.53, 0.23], 0.92, 0.245, blue);
        part("頬当て", [0.43, 1.02, 0.14], 1.11, 0.40, ink, { taper: 0.65 });
        bar("斜材", 0.18, 0.04, 1.66, -0.47, 0.31, 0.17, blue);
        bar("補強リブ", 0.25, -0.05, 1.61, -0.52, 0.26, 0.064, ink);
        bar("斜材", 0.36, 0.19, 0.66, -0.1, 0.26, 0.11, silver, metal);
        part("発光ライン", [0.387, 0.46, 0.029], 0.68, 0.245, accent, glow);
      } else if (key === "rail") {
        for (const h of [-0.12, 0.235]) {
          part("案内ロッド", [0.155, 1.56, 0.155], 0.91, h, silver, { ...cyl("Y", 16), ...metal });
          part("スライド枠", [0.28, 0.52, 0.28], 1.39, h, blue, cyl("Y"));
          part("識別帯", [0.285, 0.07, 0.285], 1.22, h, orange, cyl("Y"));
        }
        part("頬当て", [0.46, 0.87, 0.155], 1.28, 0.416, silver, { taper: 0.62 });
        bar("補強リブ", 1.18, -0.18, 1.68, -0.48, 0.3, 0.14, ink);
      } else {
        part("ストック外装", [0.51, 1.49, 0.75], 0.93, 0.03, blue, { taper: 0.71, bevel: 0.105 });
        bar("補強リブ", 0.19, -0.12, 1.66, -0.49, 0.43, 0.19, ink);
        part("頬当て", [0.57, 1.21, 0.20], 1.053, 0.391, ink);
        part("側面パネル", [0.54, 0.81, 0.39], 1.13, 0.025, silver, { taper: 0.68 });
        for (let i = 0; i < 3; i++) part("補強リブ", [0.554, 0.068, 0.25], 1.09 + i * 0.138, 0.02, i ? ink : orange, tilt(-25));
      }
      pin(0.062, 0.19, 0.535, 0.115);
      pin(1.66, -0.34, 0.485, 0.118);
    }
    if (role === "grip") {
      const frame = key === "frame", heavy = key === "heavy", angle = frame ? 18 : heavy ? 8 : 14;
      const s = Math.sin(angle * Math.PI / 180), c = Math.cos(angle * Math.PI / 180);
      const grip = (name, size, depth, offset, color, opt) =>
        part(name, size, depth * s + offset * c, offset * s - depth * c, color, { ...tilt(angle), ...opt });
      part("グリップ基部", [0.49, 0.56, 0.18], 0.049, -0.047, blue);
      grip("握り", [heavy ? 0.42 : 0.35, frame ? 0.245 : 0.426, 1.072], 0.558, frame ? -0.066 : 0, ink, { bevel: 0.066 });
      if (frame) {
        grip("背面ガード", [0.224, 0.104, 1.06], 0.612, 0.295, silver, metal);
        grip("発光ライン", [0.36, 0.034, 0.70], 0.56, -0.065, accent, glow);
      } else if (heavy) {
        grip("背面ガード", [0.46, 0.25, 0.855], 0.59, 0.151, blue);
        grip("側面パネル", [0.474, 0.202, 0.55], 0.62, 0.06, silver);
        for (let i = 0; i < 3; i++) grip("グリップリブ", [0.449, 0.102, 0.12], 0.49 + i * 0.191, -0.188, black, matte);
      } else {
        for (let i = 0; i < 6; i++) grip("グリップリブ", [0.386, 0.456, 0.078], 0.291 + i * 0.125, 0, black, matte);
      }
      grip("識別帯", [0.425, frame ? 0.59 : 0.485, 0.064], 1.012, 0.028, orange);
      grip("グリップエンド", [0.48, frame ? 0.646 : 0.558, 0.144], 1.106, 0.048, blue);
      pin(0.114, -0.045, 0.505, 0.102);
      return [x, y + 1.106 * s + 0.048 * c, z + 0.048 * s - 1.106 * c];
    }
    if (role === "trigger") {
      const paddle = key === "paddle", hook = key === "hook", front = paddle ? -0.36 : -0.32;
      const moving = { group: triggerGroup, ...metal };
      bar("トリガーガード", front - 0.08, 0.045, front, -0.405, 0.135, 0.088, ink);
      bar("トリガーガード", front - 0.032, -0.391, 0.31, -0.406, 0.142, 0.083, blue);
      part("識別帯", [0.148, 0.082, 0.088], front + 0.082, -0.394, orange);
      part("引き金", [0.166, 0.152, 0.152], 0, 0, ink, { ...cyl("X"), group: triggerGroup });
      if (hook) {
        bar("引き金", 0, 0, 0.047, -0.175, 0.104, 0.082, silver, moving);
        bar("引き金の先端", -0.051, -0.299, 0.048, -0.166, 0.105, 0.077, silver, moving);
      } else {
        part("引き金", [paddle ? 0.168 : 0.094, paddle ? 0.132 : 0.078, 0.29], -0.021, -0.16, silver, { ...moving, ...tilt(-8) });
        part("安全レバー", [0.059, 0.057, 0.199], paddle ? -0.09 : -0.069, -0.187, orange, { group: triggerGroup, ...tilt(-8) });
        if (paddle) part("引き金の先端", [0.183, 0.145, 0.079], -0.044, -0.286, ink, { group: triggerGroup, ...tilt(-8) });
      }
      pin(0, 0, 0.184, 0.09);
    }
    if (role === "sight") {
      const scope = key === "scope", base = scope ? 1.12 : 0.79;
      part("サイト基部", [0.446, base, 0.124], 0, 0.045, ink);
      for (const s of [-1, 1]) pin(s * base * 0.33, 0.047, 0.474, 0.078);
      if (key === "reflex") {
        part("照準枠", [0.493, 0.245, 0.489], -0.163, 0.332, blue, { ...cyl("Y"), hollow: 0.742 });
        part("照準枠", [0.513, 0.059, 0.51], -0.262, 0.332, silver, { ...cyl("Y"), hollow: 0.821 });
        part("投影部", [0.34, 0.35, 0.135], 0.142, 0.16, blue, { taper: 0.7 });
        part("発光ライン", [0.19, 0.068, 0.03], 0.109, 0.22, accent, glow);
        part("照準点", [0.032, 0.019, 0.032], -0.161, 0.343, accent, { ...cyl("Y"), ...glow });
      } else if (scope) {
        for (const s of [-1, 1]) {
          part("補強リブ", [0.261, 0.183, 0.26], s * 0.334, 0.19, blue);
          part("調整リング", [0.398, 0.124, 0.398], s * 0.334, 0.384, silver, cyl("Y"));
          part("調整リング", [0.399, 0.052, 0.399], s * 0.482, 0.384, orange, cyl("Y", 16));
        }
        part("鏡筒", [0.327, 1.61, 0.327], -0.02, 0.384, ink, cyl("Y", 16));
        part("鏡筒", [0.426, 0.469, 0.426], -0.69, 0.384, blue, { ...cyl("Y", 16), taper: 1.29, hollow: 0.77 });
        part("調整リング", [0.441, 0.336, 0.441], 0.675, 0.384, black, { ...cyl("Y"), hollow: 0.76 });
        for (const s of [-1, 1]) part("照準レンズ", [0.347, 0.033, 0.347], s * 0.809 - 0.034, 0.384, accent, { ...cyl("Y", 16), ...glow });
        part("調整ダイヤル", [0.218, 0.218, 0.121], 0, 0.581, blue, cyl("Z"));
      } else {
        part("光学センサー", [0.613, 0.857, 0.357], 0, 0.268, blue, { bevel: 0.076 });
        part("側面パネル", [0.648, 0.39, 0.297], 0.09, 0.282, silver);
        for (const s of [-1, 1]) {
          const diameter = s > 0 ? 0.274 : 0.174;
          part("照準枠", [diameter, 0.187, diameter], -0.446, 0.268, ink, { ...cyl("Y"), hollow: 0.742 }, s * 0.135);
          part("照準レンズ", [diameter * 0.774, 0.038, diameter * 0.774], -0.49, 0.268, accent, { ...cyl("Y", 16), ...glow }, s * 0.135);
        }
        part("発光ライン", [0.302, 0.059, 0.076], 0.43, 0.268, accent, glow);
      }
    }
  }
  return { names, en, build };
})();
