// ============================================================
//  Character body — a child-sized figure wearing one outfit
//  Units: feet on y = 0, top of the head near y = 1.75, facing +Z.
// ============================================================

import * as THREE from 'three';
import { tint, merge, box } from './geo.js';
import { grid, loft, canvasTexture } from './sculpt.js';
import { buildHead } from './characterHead.js';
import { TORSO_TOP, TORSO_BOTTOM, torsoTexture, sleeveTexture, legTexture, skirtTexture, helmetTexture } from './outfitArt.js';

const { smoothstep } = THREE.MathUtils;
const HEAD_Y = 1.5, HEAD_SIZE = 0.268; // middle of a head of this size
const TAU = Math.PI * 2;

// half width / half depth every 6 cm from the neck to below the hips
const TORSO = [
  [0.062, 0.058], [0.128, 0.08], [0.153, 0.096], [0.151, 0.104], [0.145, 0.103], [0.139, 0.1],
  [0.138, 0.1], [0.144, 0.106], [0.148, 0.108], [0.132, 0.1], [0.03, 0.03],
].map(([rx, rz], i) => [0, TORSO_TOP - i * 0.06, 0, rx, rz]);
const arm = s => [
  [0.08 * s, 1.135, -0.002, 0.045, 0.05], [0.172 * s, 1.105, -0.004, 0.058, 0.06], [0.212 * s, 1.005, -0.008, 0.052, 0.055],
  [0.238 * s, 0.905, -0.002, 0.046, 0.049], [0.25 * s, 0.81, 0.018, 0.043, 0.045], [0.254 * s, 0.722, 0.044, 0.037, 0.04],
];
const leg = s => [
  [0.068 * s, 0.79, 0, 0.076, 0.09], [0.076 * s, 0.65, 0.002, 0.075, 0.084], [0.082 * s, 0.51, 0.005, 0.065, 0.072],
  [0.087 * s, 0.375, 0.006, 0.059, 0.065], [0.091 * s, 0.24, -0.004, 0.057, 0.064], [0.094 * s, 0.1, -0.006, 0.053, 0.062],
];

// what each cut adds to the bare figure (outward, in units)
const CUTS = {
  suit: { arm: 0.005, leg: 0.004, torso: 0.006 },
  crew: { arm: 0, leg: 0.012, torso: 0.012, hem: 0.795, short: true },
  overall: { arm: 0, leg: 0.02, torso: 0.01, short: true },
  jacket: { arm: 0.013, leg: 0.002, torso: 0.026, hem: 0.795, puff: 0.007 },
  skirt: { arm: 0.007, leg: -0.012, torso: 0.014, hem: 0.795 },
};

// creases: strongest around `at` (0–1 along the limb)
const creases = (at, spread, size, k = 1) => (u, v) => {
  const near = Math.exp(-((v - at) ** 2) / (2 * spread * spread));
  return size * near * Math.sin(v * 62 * k + 2.2 * Math.sin(u * TAU + 1) + 0.9 * Math.sin(u * TAU * 2));
};

// fine weave, shared by all cloth
let weave = null;
function weaveTexture() {
  weave ??= canvasTexture(64, 64, (g) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 64; i += 4) {
      g.fillStyle = 'rgba(255, 255, 255, 0.35)';
      g.fillRect(i, 0, 2, 64);
      g.fillStyle = 'rgba(0, 0, 0, 0.3)';
      g.fillRect(0, i, 64, 2);
    }
  });
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.repeat.set(14, 14);
  return weave;
}

// ---------- Hands ----------
function handGeometry(side, color, cuff) {
  const parts = [tint(new THREE.SphereGeometry(1, 20, 16).scale(0.02, 0.043, 0.036).translate(0, -0.038, 0), color)];
  const finger = (y, z, len, r, tiltX, tiltZ) => {
    // two joints, gently curled toward the thigh
    const a = new THREE.CapsuleGeometry(r, len * 0.5, 4, 10).translate(0, -len * 0.25, 0);
    const b = new THREE.CapsuleGeometry(r * 0.93, len * 0.42, 4, 10).translate(0, -len * 0.21, 0).rotateZ(-side * 0.42).translate(0, -len * 0.5, 0);
    for (const g of [a, b]) parts.push(tint(g.rotateZ(-side * tiltZ).rotateX(tiltX).translate(0, y, z), color));
  };
  finger(-0.068, 0.025, 0.043, 0.0098, -0.1, 0.16);
  finger(-0.074, 0.0085, 0.048, 0.0102, -0.03, 0.2);
  finger(-0.073, -0.0085, 0.044, 0.0098, 0.04, 0.26);
  finger(-0.066, -0.0245, 0.034, 0.0088, 0.12, 0.32);
  finger(-0.024, 0.03, 0.042, 0.0108, -0.62, 0.25); // thumb
  if (!cuff) parts.push(tint(new THREE.CapsuleGeometry(0.0305, 0.04, 6, 24).scale(1, 1, 1.1).translate(0, 0.008, 0), color));
  else parts.push(tint(new THREE.CylinderGeometry(0.037, 0.041, 0.05, 24).translate(0, 0.008, 0), cuff));
  return merge(parts);
}

// ---------- Shoes ----------
function shoeGeometry(o, boot) {
  const upper = new THREE.Color(o.shoes), trim = new THREE.Color(boot ? o.accent : (o.cut === 'jacket' ? '#17181c' : o.second));
  const halfWidth = t => 0.05 * (0.82 + 0.26 * smoothstep(t, 0.2, 0.7)) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 3.4)), 0.42);
  const length = t => -0.072 + 0.235 * t;
  const height = t => 0.05 + 0.052 * (1 - smoothstep(t, 0.34, 0.68)) + 0.012 * Math.sin(Math.PI * t);
  const body = grid(36, 26, (u, v, out) => {
    const a = (u - 0.5) * Math.PI; // over the top, from side to side
    const w = halfWidth(v);
    out.set(Math.sin(a) * w, 0.02 + Math.pow(Math.cos(a), 0.75) * height(v) * Math.min(1, w / 0.03), length(v));
  });
  // toe cap and heel in the second colour
  const colors = [], p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), y = p.getY(i);
    const c = (z > 0.105 && y < 0.052) || z < -0.045 || (Math.abs(z - 0.03 - (y - 0.05) * 0.5) < 0.011 && y < 0.07) ? trim : upper;
    colors.push(c.r, c.g, c.b);
  }
  body.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  body.deleteAttribute('uv');
  const parts = [body.toNonIndexed()];

  const outline = [];
  for (let i = 0; i <= 28; i++) outline.push(new THREE.Vector2(halfWidth(i / 28) * 1.08 + 0.001, -length(i / 28)));
  for (let i = 28; i >= 0; i--) outline.push(new THREE.Vector2(-halfWidth(i / 28) * 1.08 - 0.001, -length(i / 28)));
  const sole = new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.02, bevelSize: 0.003, bevelThickness: 0.004, bevelSegments: 2 });
  parts.push(tint(sole.rotateX(-Math.PI / 2).translate(0, 0.004, 0), boot ? 0x16171b : 0xf5f4ef));
  // laces, or a strap on racing boots
  if (boot) {
    parts.push(tint(new THREE.TorusGeometry(0.05, 0.011, 8, 28).scale(1, 1.12, 1.5).rotateX(Math.PI / 2).translate(0, 0.105, -0.012), trim.getHex()));
    parts.push(tint(new THREE.CylinderGeometry(0.054, 0.052, 0.07, 28, 1, true).scale(1, 1, 1.12).translate(0, 0.13, -0.008), upper.getHex()));
  } else {
    for (let i = 0; i < 4; i++) {
      parts.push(tint(new THREE.CapsuleGeometry(0.0042, 0.03, 3, 8).rotateZ(Math.PI / 2).rotateY(i % 2 ? 0.3 : -0.3).translate(0, 0.1 - i * 0.0085, 0.032 + i * 0.014), o.cut === 'jacket' ? 0x17181c : 0xffffff));
    }
    parts.push(tint(new THREE.CylinderGeometry(0.047, 0.05, 0.04, 28, 1, true).scale(1, 1, 1.15).translate(0, 0.105, -0.01), trim.getHex()));
  }
  return merge(parts);
}

// ---------- Extras ----------
function headsetGeometry(o) {
  const band = o.cut === 'overall' ? o.accent : '#1d2027';
  const parts = [
    tint(new THREE.TorusGeometry(0.985, 0.045, 12, 60, Math.PI).scale(0.77, 1.18, 1.6).translate(0, -0.06, -0.2), band),
  ];
  for (const s of [-1, 1]) {
    parts.push(tint(new THREE.CylinderGeometry(0.2, 0.22, 0.12, 32).rotateZ(Math.PI / 2).scale(1, 1.12, 1).translate(s * 0.75, -0.17, -0.1), 0x23262e));
    parts.push(tint(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 32).rotateZ(Math.PI / 2).scale(1, 1.12, 1).translate(s * 0.82, -0.17, -0.1), o.cut === 'overall' ? '#ffd75e' : o.second));
  }
  const boom = new THREE.CatmullRomCurve3([[-0.78, -0.27, 0], [-0.7, -0.55, 0.36], [-0.5, -0.74, 0.68], [-0.32, -0.78, 0.82]].map(p => new THREE.Vector3(...p)));
  parts.push(tint(new THREE.TubeGeometry(boom, 24, 0.018, 8), 0x1d2027));
  parts.push(tint(new THREE.CapsuleGeometry(0.042, 0.06, 4, 12).rotateZ(1.3).translate(-0.3, -0.78, 0.83), 0x101115));
  return merge(parts);
}

function buildHelmet(o, def, add) {
  const g = new THREE.Group();
  const shell = grid(64, 40, (u, v, out) => {
    const a = (u - 0.5) * TAU, el = (0.5 - v * 0.86) * Math.PI;
    const chin = smoothstep(-Math.sin(el), 0, 0.8) * Math.max(0, Math.cos(a));
    out.set(Math.sin(a) * Math.cos(el) * 0.92, Math.sin(el), Math.cos(a) * Math.cos(el) * (1.02 + chin * 0.2));
  }, { closed: true });
  add(g, shell, { map: helmetTexture(o, def), roughness: 0.18, metalness: 0.1, envMapIntensity: 1.1 });
  const visor = grid(40, 12, (u, v, out) => {
    const a = (u - 0.5) * 2.5, el = THREE.MathUtils.lerp(0.36, -0.3, v) * (1 - 0.35 * Math.abs(u - 0.5) * 2);
    out.set(Math.sin(a) * Math.cos(el) * 0.955, Math.sin(el) + 0.02, Math.cos(a) * Math.cos(el) * 1.09);
  });
  add(g, visor, { color: 0x0b0e16, roughness: 0.05, metalness: 0.85, envMapIntensity: 1.8, side: THREE.DoubleSide });
  g.scale.setScalar(0.19);
  g.position.set(0.42, 0.162, 0.1);
  g.rotation.y = 0.35;
  return g;
}

// ---------- Assembly ----------
export function buildCharacter(def, o, envMap) {
  const owned = [];
  const own = (x) => { owned.push(x); return x; };
  const root = new THREE.Group();
  const cut = CUTS[o.cut], short = !!cut.short;

  const add = (parent, geo, params) => {
    if (params.map) own(params.map);
    const mat = params.isMaterial ? params : own(new THREE.MeshStandardMaterial({ envMap, envMapIntensity: 0.4, ...params }));
    const m = new THREE.Mesh(own(geo), mat);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const cloth = map => ({ map, roughness: o.cut === 'suit' ? 0.58 : 0.8, bumpMap: weaveTexture(), bumpScale: 0.35 });

  const { head, lids, balls, skinMat } = buildHead(def, envMap, own);
  const { size, jaw } = def.face;
  head.scale.setScalar(size);
  const neck = new THREE.Group(); // the head turns around the top of the neck
  neck.position.set(0, HEAD_Y - 0.2, -0.01);
  head.position.set(0, 0.2 - (HEAD_SIZE - size * jaw), 0.012); // the chin stays at the same height
  neck.add(head);
  if (o.headset) add(head, headsetGeometry(o), { vertexColors: true, roughness: 0.35 });

  const upper = new THREE.Group(); // breathes
  root.add(upper);
  upper.add(neck);
  const skinTone = new THREE.Color(def.face.skin);
  const skinned = (geo) => {
    const n = geo.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([skinTone.r, skinTone.g, skinTone.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  };
  add(upper, skinned(loft([[0, 1.36, -0.016, 0.076, 0.07], [0, 1.3, -0.014, 0.072, 0.07], [0, 1.24, -0.006, 0.071, 0.069], [0, 1.18, 0, 0.085, 0.07]], { nv: 12 })), skinMat);

  // --- torso ---
  const hemV = cut.hem ? (TORSO_TOP - cut.hem) / (TORSO_TOP - TORSO_BOTTOM) : 2;
  const wrinkle = creases(0.62, 0.14, 0.0022);
  add(upper, loft(TORSO, {
    nu: 96, nv: 110, square: 2.35,
    fold(u, v) {
      const inside = 1 - smoothstep(v, hemV - 0.004, hemV + 0.012); // steps in under the hem
      const ends = smoothstep(v, 0, 0.12);
      const puff = cut.puff ? cut.puff * Math.abs(Math.sin((v - 0.04) / 0.0917 * Math.PI)) * (1 - smoothstep(v, 0.6, 0.66)) : 0;
      return (cut.torso * ends + puff) * inside + wrinkle(u, v);
    },
  }), cloth(torsoTexture(o, def)));

  // --- collar ---
  const ribColor = { suit: o.main, jacket: o.second, crew: o.second, overall: o.accent, skirt: o.accent }[o.cut];
  const rib = { color: ribColor, roughness: 0.75, side: THREE.DoubleSide };
  if (short) add(upper, new THREE.TorusGeometry(0.075, 0.011, 12, 40).rotateX(Math.PI / 2 + 0.12).scale(1, 1, 0.92).translate(0, 1.222, 0.002), rib);
  else {
    const wide = o.cut === 'jacket' ? 0.014 : 0;
    add(upper, loft([[0, 1.272, 0, 0.074 + wide, 0.074 + wide], [0, 1.25, 0, 0.076 + wide, 0.076 + wide], [0, 1.215, 0, 0.085 + wide, 0.08 + wide]], { nv: 10 }), rib);
    add(upper, new THREE.TorusGeometry(0.074 + wide, 0.0055, 10, 44).rotateX(Math.PI / 2).translate(0, 1.272, 0), { ...rib, color: o.cut === 'suit' ? o.accent : rib.color });
  }

  // --- arms ---
  const sleeve = sleeveTexture(o, def);
  const legs = legTexture(o, def);
  const gloves = o.cut === 'suit';
  const arms = [];
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.13 * s, 1.14, 0);
    const pivot = new THREE.Group();
    pivot.position.copy(shoulder.position).negate();
    shoulder.add(pivot);
    upper.add(shoulder);
    arms.push({ group: shoulder, side: s });

    const keys = arm(s), turn = s * Math.PI / 2;
    if (short) {
      add(pivot, skinned(loft(keys.map(([x, y, z, a, b]) => [x, y, z, a * 0.86, b * 0.86]), { nu: 28, nv: 40, turn })), skinMat);
      const cuffAt = keys[2].map((v, i) => (v + keys[3][i]) / 2);
      add(pivot, loft([keys[0], keys[1], keys[2], cuffAt].map(([x, y, z, a, b], i) => [x, y, z, a + 0.006 + i * 0.003, b + 0.006 + i * 0.003]), { nu: 40, nv: 40, turn, fold: creases(0.7, 0.25, 0.0018, 0.5) }), { ...cloth(sleeve), side: THREE.DoubleSide });
    } else {
      const wrinkles = creases(0.55, 0.15, 0.0028), cuffs = creases(0.88, 0.05, 0.003);
      add(pivot, loft(keys, {
        nu: 44, nv: 90, turn,
        fold: (u, v) => cut.arm * (1 - 0.9 * smoothstep(v, 0.9, 0.96)) + wrinkles(u, v) + cuffs(u, v)
          + (cut.puff ? cut.puff * Math.abs(Math.sin((v * 1024 - 120) / 92 * Math.PI)) * smoothstep(v, 0.1, 0.16) * (1 - smoothstep(v, 0.86, 0.92)) : 0),
      }), cloth(sleeve));
    }
    const hand = add(pivot, handGeometry(s, gloves ? o.accent : def.face.skin, gloves ? o.second : null), { vertexColors: true, roughness: gloves ? 0.6 : 0.52 });
    hand.position.set(0.2545 * s, 0.722, 0.045);
    hand.rotation.set(-0.27, 0, s * 0.03);

    // --- legs ---
    const bend = creases(0.52, 0.1, 0.0024), ankle = creases(0.9, 0.07, o.cut === 'skirt' ? 0.001 : 0.0042);
    add(root, loft(leg(s), {
      nu: 44, nv: 90, turn, fold: (u, v) => cut.leg * smoothstep(v, 0.02, 0.2) + bend(u, v) + ankle(u, v),
    }), cloth(legs));
    const shoe = add(root, shoeGeometry(o, o.cut === 'suit'), { vertexColors: true, roughness: 0.45 });
    shoe.position.set(0.094 * s, 0, 0);
    shoe.rotation.y = s * 0.2;
  }

  if (o.cut === 'skirt') {
    add(root, loft([[0, 0.845, 0, 0.142, 0.106], [0, 0.78, 0, 0.17, 0.132], [0, 0.7, 0, 0.202, 0.166], [0, 0.61, 0, 0.228, 0.194]], {
      nu: 240, nv: 24, square: 2.1, fold: (u, v) => 0.0095 * v * (Math.abs(((u * 22) % 1) * 2 - 1) - 0.5) * 2,
    }), { map: skirtTexture(o), roughness: 0.75, side: THREE.DoubleSide });
  }
  // a slighter build narrows the body, not the head or the helmet
  root.scale.set(def.build, 1, def.build);
  neck.scale.set(1 / def.build, 1, 1 / def.build);
  if (o.helmet) {
    const helmet = new THREE.Group();
    helmet.scale.copy(neck.scale);
    helmet.add(buildHelmet(o, def, add));
    root.add(helmet);
  }

  // ---------- Idle life ----------
  let time = 0, blinkAt = 1.5;
  return {
    root, neck,
    update(dt) {
      time += dt;
      const breath = Math.sin(time * 1.9);
      upper.scale.set(1 + breath * 0.004, 1 + breath * 0.0022, 1 + breath * 0.009);
      upper.rotation.z = Math.sin(time * 0.8) * 0.012;
      neck.rotation.set(Math.sin(time * 0.7) * 0.03, Math.sin(time * 0.45) * 0.13, Math.sin(time * 0.6 + 1) * 0.035);
      for (const { group, side } of arms) {
        group.rotation.z = side * (0.025 + breath * 0.012);
        group.rotation.x = Math.sin(time * 0.8 + side) * 0.03;
      }
      // blink: the upper lids roll down over the eyes
      const b = time - blinkAt;
      const shut = b > 0 ? Math.max(0, 1 - Math.abs(b - 0.08) / 0.08) : 0;
      if (b > 0.2) blinkAt = time + 1.6 + Math.random() * 3.2;
      for (const l of lids) l.rotation.x = shut * 0.95;
      for (const e of balls) e.rotation.x = Math.sin(time * 0.7) * -0.03;
    },
    dispose() {
      root.removeFromParent();
      for (const x of owned) x.dispose();
    },
  };
}
