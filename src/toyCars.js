// ============================================================
//  Toy cars — four of the kids' real toy cars, built in code
//  Modelled on photos of the toys (models/car1..4/, local only).
//  A car is a smooth shell driven by a few curves along its length, plus a
//  sticker sheet painted on a canvas. Units are world units: x = sideways,
//  y = up, z = along the car (nose at -z). models.js uses the size as it is.
// ============================================================

import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, merge, tint } from './geo.js';
import { canvasTexture } from './sculpt.js';

const { lerp } = THREE.MathUtils;
const BLACK = 0x101013;

// ---------- Curves ----------
// Smooth curve through [z, value] keys that never overshoots them
function curve(keys) {
  const n = keys.length, m = [];
  const slope = i => (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1) { m.push(slope(i ? n - 2 : 0)); continue; }
    const a = slope(i - 1), b = slope(i);
    m.push(a * b <= 0 ? 0 : 2 * a * b / (a + b));
  }
  return (z) => {
    if (z <= keys[0][0]) return keys[0][1];
    if (z >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (z > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], t = (z - keys[i][0]) / h, s = 1 - t;
    return keys[i][1] * (1 + 2 * t) * s * s + keys[i + 1][1] * t * t * (3 - 2 * t) + h * t * s * (m[i] * s - m[i + 1] * t);
  };
}

// Cubic B-spline that starts on the first point; the last one is on the car's centre line
function spline(p, u) {
  const n = p.length - 1, i = Math.min(n - 1, Math.floor(u)), t = u - i;
  const at = (k) => {
    if (k < 0) return [2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]];
    return k > n ? [-p[n - 1][0], p[n - 1][1]] : p[k];
  };
  const w = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3];
  let x = 0, y = 0;
  w.forEach((k, j) => { const q = at(i - 1 + j); x += q[0] * k / 6; y += q[1] * k / 6; });
  return [x, y];
}

// ---------- Shell ----------
// spec: nose, tail    z of the two ends — edge: radius of their rounded rims
//       bow           [front, rear] how far the corners are swept back
//       half, shoulder, top, cabin, roof   curves: half width, height of the wings,
//                     height of the centre line, half width of the cabin at its base / roof
//       wheels        { r, arch, front, rear, x } — sill: lower edge of the body
//       lip           { out, y, h } the step along the lower edge; painted: in the body colour
function shape(spec) {
  const c = Object.fromEntries(['half', 'shoulder', 'top', 'cabin', 'roof'].map(k => [k, curve(spec[k])]));
  const section = (z) => {
    const h = c.half(z), s = c.shoulder(z), t = c.top(z), a = c.cabin(z), b = c.roof(z), y0 = spec.sill;
    return [
      [h - 0.05, y0], [h - 0.01, lerp(y0, s, 0.22)], [h + 0.01, lerp(y0, s, 0.6)], [h, s - 0.07], [h - 0.07, s + 0.01],
      [a, s + 0.012], [lerp(a, b, 0.55), lerp(s, t, 0.55)], [b + 0.035, lerp(s, t, 0.93)], [b - 0.13, t - 0.008], [0.2, t], [0, t],
    ];
  };
  const reach = 0.85; // the sweep of the corners fades out over this length
  const sweep = (x, z) => {
    const k = Math.abs(x) ** 2.4;
    const f = Math.max(0, 1 - (z - spec.nose) / reach), r = Math.max(0, 1 - (spec.tail - z) / reach);
    return spec.bow[0] * k * f * f - spec.bow[1] * k * r * r;
  };
  return { ...c, section, sweep };
}

const LOW = 10, HIGH = 26; // columns below and above the shoulder, per side

function shellGeometry(spec) {
  const { section, sweep } = shape(spec);
  const { r, arch, front, rear } = spec.wheels;
  const rows = [];

  const addRow = (z, bottom, inset = 0, out = 0, scale = 1) => {
    const pts = section(z), top = pts.at(-1)[1], yc = (spec.sill + top) / 2;
    // cut the wheel arch out of the section without changing the rest of the surface
    let lo = 0, hi = 4;
    if (bottom > spec.sill) {
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (spline(pts, m)[1] < bottom) lo = m; else hi = m; }
    }
    const kx = 1 - inset / pts[2][0], ky = 1 - inset / (top - yc);
    const half = [];
    for (let i = 0; i <= LOW + HIGH; i++) {
      const u = i < LOW ? lerp(lo, 4, i / LOW) : lerp(4, 10, (i - LOW) / HIGH);
      const [x, y] = spline(pts, u);
      half.push([x * kx, yc + (y - yc) * ky]);
    }
    const y0 = half[0][1]; // the flat ends close towards the middle of their lower edge
    for (const q of half) { q[0] *= scale; q[1] = y0 + (q[1] - y0) * scale; }
    const row = [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
    rows.push(row.map(([x, y]) => [x, y, z + out + sweep(x, z)]));
  };

  const cap = (z, dir) => {
    const flat = [0, 0.25, 0.5, 0.75, 0.93].map(s => [z, 0, spec.edge, dir * spec.edge, s]);
    const rim = [90, 72, 54, 36, 18].map((deg) => {
      const a = deg * Math.PI / 180;
      return [z, 0, spec.edge * (1 - Math.cos(a)), dir * spec.edge * Math.sin(a), 1];
    });
    const all = [...flat, ...rim];
    for (const a of dir < 0 ? all : all.reverse()) addRow(...a);
  };

  const zs = [];
  const span = (a, b, n) => { for (let i = 0; i <= n; i++) zs.push([lerp(a, b, i / n), spec.sill]); };
  const over = (at) => { // finer towards the steep ends of the arch
    for (let i = 0; i <= 28; i++) {
      const a = Math.PI * i / 28;
      zs.push([at - Math.cos(a) * arch, r + Math.sin(a) * arch]);
    }
  };
  span(spec.nose, front - arch, 14);
  over(front);
  span(front + arch, rear - arch, 44);
  over(rear);
  span(rear + arch, spec.tail, 14);

  cap(spec.nose, -1);
  for (const [z, bottom] of zs) addRow(z, bottom);
  cap(spec.tail, 1);

  const w = rows[0].length, index = [];
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < w - 1; i++) {
    const a = j * w + i;
    index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return wrap(geo.toNonIndexed(), spec);
}

// ---------- Sticker sheet: one drawing per side of the car ----------
// Each panel is drawn as seen by someone standing on that side; the top is seen with
// the nose on the left. a, b = (z, y) for the sides, (z, x) for the top, (x, y) for the ends.
const PX = 430, SHEET_W = 2048, SHEET_H = 2524;
const PANELS = {
  left: { rect: [0, 0, 2048, 600], to: (z, y) => [(z + 2.3) * PX, (1.56 - y) * PX] },
  right: { rect: [0, 600, 2048, 600], to: (z, y) => [(2.3 - z) * PX, 600 + (1.56 - y) * PX] },
  top: { rect: [0, 1200, 2048, 862], to: (z, x) => [(z + 2.3) * PX, 1200 + (1 - x) * PX] },
  front: { rect: [0, 2064, 880, 460], to: (x, y) => [(1 - x) * PX, 2064 + (1.05 - y) * PX] },
  rear: { rect: [900, 2064, 880, 460], to: (x, y) => [900 + (x + 1) * PX, 2064 + (1.05 - y) * PX] },
};

// Every triangle takes its picture from the panel it faces
function wrap(geo, spec) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const mean = (get) => get(i) + get(i + 1) + get(i + 2);
    const nx = mean(k => n.getX(k)), ny = mean(k => n.getY(k)), nz = mean(k => n.getZ(k)), z = mean(k => p.getZ(k)) / 3;
    const end = Math.abs(nz) > 0.7 * Math.hypot(nx, ny, nz);
    let panel = Math.abs(nx) > ny ? (nx < 0 ? 'left' : 'right') : 'top';
    if (end && nz < 0 && z < spec.nose + 0.3) panel = 'front';
    if (end && nz > 0 && z > spec.tail - 0.3) panel = 'rear';
    for (let k = i; k < i + 3; k++) {
      const x = p.getX(k), y = p.getY(k), zz = p.getZ(k);
      const [px, py] = PANELS[panel].to(...{ left: [zz, y], right: [zz, y], top: [zz, x], front: [x, y], rear: [x, y] }[panel]);
      uv[k * 2] = px / SHEET_W;
      uv[k * 2 + 1] = 1 - py / SHEET_H;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

const FROM_FRONT = Math.PI / 2; // turns a text on the top panel to be read from the nose

function pen(g, to) {
  const line = (width, stroke) => {
    if (!stroke) return;
    g.strokeStyle = stroke;
    g.lineWidth = width * PX;
    g.stroke();
  };
  return {
    // Polygon with rounded corners; open: just a line
    poly(points, { fill, stroke, width = 0.012, round = 0, open = false } = {}) {
      const v = points.map(q => to(...q)), n = v.length;
      g.beginPath();
      if (open) g.moveTo(...v[0]);
      else g.moveTo((v[n - 1][0] + v[0][0]) / 2, (v[n - 1][1] + v[0][1]) / 2);
      for (let i = open ? 1 : 0; i < n - (open ? 1 : 0); i++) {
        const p = v[i], a = v[(i + n - 1) % n], b = v[(i + 1) % n];
        const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
        const cos = ((a[0] - p[0]) * (b[0] - p[0]) + (a[1] - p[1]) * (b[1] - p[1])) / (la * lb);
        const fits = Math.min(la, lb) * 0.49 * Math.sqrt((1 - cos) / Math.max(1e-6, 1 + cos)); // keep arcs from overlapping
        g.arcTo(...p, ...b, Math.min(round * PX, fits));
      }
      if (open) g.lineTo(...v[n - 1]); else g.closePath();
      if (fill) { g.fillStyle = fill; g.fill(); }
      line(width, stroke);
    },
    oval([a, b], ra, rb, { fill, stroke, width = 0.012 } = {}) {
      g.beginPath();
      g.ellipse(...to(a, b), ra * PX, rb * PX, 0, 0, Math.PI * 2);
      if (fill) { g.fillStyle = fill; g.fill(); }
      line(width, stroke);
    },
    text(str, [a, b], size, { fill = '#fff', stroke, width = 0.03, turn = 0, italic = true, max } = {}) {
      g.save();
      g.translate(...to(a, b));
      g.rotate(turn);
      g.font = `${italic ? 'italic ' : ''}900 ${size * PX}px "Arial Black", "Segoe UI Black", Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      const fit = max && max * PX;
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = width * PX; g.strokeText(str, 0, 0, fit); }
      g.fillStyle = fill;
      g.fillText(str, 0, 0, fit);
      g.restore();
    },
  };
}

function stickerSheet(art) {
  const c = document.createElement('canvas');
  c.width = SHEET_W;
  c.height = SHEET_H;
  const g = c.getContext('2d');
  for (const [name, { rect, to }] of Object.entries(PANELS)) {
    g.save();
    g.beginPath();
    g.rect(...rect);
    g.clip();
    art[name === 'left' || name === 'right' ? 'side' : name](pen(g, to));
    g.restore();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.premultiplyAlpha = true;
  map.anisotropy = 8;
  return map;
}

// ---------- Bumper lip and sills ----------
function lipParts(spec) {
  const { half, sweep } = shape(spec);
  const { arch, front, rear } = spec.wheels;
  const { out, y, h, painted } = spec.lip;
  const plate = (points) => { // [x, z] outline seen from above
    const s = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ExtrudeGeometry(s, { depth: h - 0.03, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
    return tint(toCreasedNormals(geo.rotateX(-Math.PI / 2).translate(0, y + 0.015, 0), 0.6), painted ? 0xffffff : BLACK);
  };
  const bumper = (end, wheelZ, dir) => {
    const inner = wheelZ + dir * (arch + 0.01), side = [];
    for (let i = 0; i <= 10; i++) {
      const z = lerp(inner, end, i / 10), x = half(z);
      side.push([x + out, z + sweep(x, z)]);
    }
    const hw = half(end), across = [];
    for (let i = 1; i < 20; i++) {
      const x = lerp(hw, -hw, i / 20);
      across.push([x, end + dir * (spec.edge + out) + sweep(x, end)]);
    }
    return plate([...side, ...across, ...side.map(([x, z]) => [-x, z]).reverse()]);
  };
  const a = front + arch + 0.01, b = rear - arch - 0.01, sill = [];
  for (let i = 0; i <= 12; i++) { const z = lerp(a, b, i / 12); sill.push([half(z) + out * 0.6, z]); }
  return [
    bumper(spec.nose, front, -1), bumper(spec.tail, rear, 1),
    plate([...sill, ...sill.map(([x, z]) => [-x, z]).reverse()]),
  ];
}

// ---------- Black floor and axles ----------
function floorParts({ wheels: { r, arch, front, rear, x } }) {
  return [
    tint(box(1.1, 0.36, rear - front + arch * 2, 0, 0.36, (front + rear) / 2), 0x08080a),
    ...[front, rear].map(z => tint(new THREE.CylinderGeometry(0.05, 0.05, x * 2, 10).rotateZ(Math.PI / 2).translate(0, r, z), 0x08080a)),
  ];
}

// ---------- Wheels ----------
// rim: colour — spokes: count — tread: chunky blocks around the tyre
export function toyWheel(r, w, { rim, spokes, tread }) {
  const e = w / 2, hole = r * 0.68;
  const lathe = (pts, color) => tint(toCreasedNormals(
    new THREE.LatheGeometry(pts.map(([a, x]) => new THREE.Vector2(a, x)), 40).rotateZ(-Math.PI / 2), 0.5), color);
  const parts = [
    lathe([[hole, -e + 0.02], [hole + 0.02, -e], [r * 0.9, -e], [r, -e + 0.05], [r, e - 0.05], [r * 0.9, e], [hole + 0.02, e], [hole, e - 0.02]], 0x141417),
    lathe([[0, -e + 0.09], [hole, -e + 0.09], [hole, e - 0.09], [0, e - 0.09]], 0x0a0a0c),
  ];
  for (const s of [-1, 1]) {
    const x = s * (e - 0.045);
    parts.push(tint(new THREE.TorusGeometry(hole - 0.008, 0.017, 8, 40).rotateY(Math.PI / 2).translate(s * (e - 0.02), 0, 0), rim));
    parts.push(tint(new THREE.CylinderGeometry(r * 0.16, r * 0.2, 0.07, 16).rotateZ(-s * Math.PI / 2).translate(x, 0, 0), rim));
    for (let i = 0; i < spokes; i++) {
      const spoke = new THREE.CylinderGeometry(r * 0.1, r * 0.055, hole * 0.95, 4, 1).rotateY(Math.PI / 4);
      parts.push(tint(spoke.scale(0.6, 1, 1).translate(0, hole * 0.5, 0).rotateX((i / spokes) * Math.PI * 2).translate(x, 0, 0), rim));
    }
  }
  if (tread) {
    const n = 30;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const a = ((i + (s > 0 ? 0.5 : 0)) / n) * Math.PI * 2;
      parts.push(tint(box(w * 0.46, 0.03, r * 0.12).translate(s * w * 0.25, r, 0).rotateX(a), 0x141417));
    }
  }
  return merge(parts);
}

// ---------- Small parts ----------
const sides = make => [make(1), make(-1)];
const white = geo => tint(geo, 0xffffff);
const mirrorPod = (x, y, z) => sides(s => white(new THREE.SphereGeometry(1, 18, 12).scale(0.085, 0.055, 0.06).translate(x * s, y, z)));
const pipe = (x, y, z, r, color) => sides(s => tint(new THREE.LatheGeometry(
  [[0, -0.02], [r * 0.7, -0.02], [r * 0.75, 0.06], [r, 0.06], [r, -0.12]].map(p => new THREE.Vector2(...p)), 20).rotateX(Math.PI / 2).translate(x * s, y, z), color));
function archLips(spec, thick) {
  const { half } = shape(spec);
  const { r, arch, front, rear } = spec.wheels;
  return [front, rear].flatMap(z => sides(s => white(
    new THREE.TorusGeometry(arch + 0.01, thick, 8, 32, Math.PI).rotateY(Math.PI / 2).translate((half(z) - 0.005) * s, r, z))));
}

// ============================================================
//  1. Stock car: yellow and black, number 77
// ============================================================
const DARK = '#0d0d10', YELLOW = '#ffd21a', RED = '#e32a1e', WHITE = '#fbfbf7';

const stock = {
  nose: -2.1, tail: 2.1, edge: 0.09, bow: [0.42, 0.16], sill: 0.2,
  wheels: { r: 0.35, arch: 0.41, front: -1.32, rear: 1.32, x: 0.8 },
  lip: { out: 0.035, y: 0.13, h: 0.1 },
  half: [[-2.1, 0.86], [-1.6, 0.93], [-1.2, 0.94], [-0.2, 0.9], [0.6, 0.91], [1.3, 0.95], [1.8, 0.93], [2.1, 0.89]],
  shoulder: [[-2.1, 0.6], [-1.75, 0.76], [-1.32, 0.86], [-0.6, 0.88], [0.4, 0.9], [1.3, 0.97], [2.1, 0.96]],
  top: [[-2.1, 0.65], [-1.8, 0.8], [-1.35, 0.91], [-0.95, 0.96], [-0.3, 1.27], [0.1, 1.33], [0.7, 1.28], [1.45, 1.04], [1.75, 1.0], [2.0, 1.03], [2.1, 1.05]],
  cabin: [[-2.1, 0.7], [-1, 0.76], [0.3, 0.76], [1.2, 0.74], [2.1, 0.74]],
  roof: [[-2.1, 0.45], [-1, 0.6], [-0.3, 0.55], [0.7, 0.54], [1.5, 0.6], [2.1, 0.62]],
};

const stockArt = {
  side(d) {
    // black upper half, red pinstripe
    const belt = [[-1.05, 0.815], [-0.7, 0.81], [0.4, 0.835], [1.2, 0.9], [2.4, 0.9]];
    d.poly([...belt, [2.4, 1.5], [-1.05, 1.5]], { fill: DARK });
    d.poly(belt, { stroke: RED, width: 0.014, open: true, round: 0.4 });
    // window
    d.poly([[-0.74, 0.935], [-0.24, 1.125], [0.44, 1.125], [0.95, 0.985], [0.62, 0.945]], { fill: '#1b1d24', stroke: WHITE, width: 0.012, round: 0.16 });
    d.poly([[0.12, 0.94], [0.1, 1.2]], { stroke: DARK, width: 0.035, open: true });
    // white swoosh to the tail
    const swoosh = (y) => [[-1.0, y - 0.14], [-0.2, y - 0.09], [0.7, y + 0.02], [1.35, y + 0.2], [2.4, y + 0.33]];
    for (const y of [0.52, 0.6]) {
      d.poly(swoosh(y), { stroke: DARK, width: 0.07, open: true, round: 0.6 });
      d.poly(swoosh(y), { stroke: WHITE, width: 0.05, open: true, round: 0.6 });
    }
    d.text('77', [0.12, 0.56], 0.44, { fill: '#e0381f', stroke: DARK, width: 0.05 });
    d.text('FIRST', [-0.58, 0.66], 0.17, { stroke: DARK, width: 0.045 });
    d.text('SUPER', [-0.62, 0.5], 0.1, { stroke: DARK, width: 0.03 });
    d.text('RACING', [1.12, 0.8], 0.1, { fill: YELLOW, stroke: DARK, width: 0.03 });
    d.poly([[1.94, 0.93], [2.4, 0.93], [2.4, 1.5], [1.94, 1.5]], { fill: WHITE });
    d.oval([0.7, 0.43], 0.1, 0.06, { fill: '#24408f', stroke: WHITE });
    d.text('SPEED', [0.7, 0.43], 0.045, { italic: false });
  },
  top(d) {
    d.poly([[-1.98, 0.36], [-1.86, 0.6], [-1.5, 0.72], [-1.05, 0.79], [-1.05, 1], [2.4, 1], [2.4, -1], [-1.05, -1], [-1.05, -0.79], [-1.5, -0.72], [-1.86, -0.6], [-1.98, -0.36]],
      { fill: DARK, stroke: RED, width: 0.016, round: 0.14 });
    // bonnet
    d.oval([-1.22, 0.36], 0.1, 0.2, { fill: '#ffc21a', stroke: RED, width: 0.018 });
    d.text('CAR', [-1.22, 0.36], 0.12, { fill: RED, turn: FROM_FRONT });
    d.text('77', [-1.2, -0.33], 0.25, { fill: YELLOW, stroke: '#fff', width: 0.018, turn: FROM_FRONT });
    d.text('PASSION', [-1.38, -0.33], 0.075, { italic: false, turn: FROM_FRONT });
    d.text('SPEED', [-1.5, 0.02], 0.15, { turn: FROM_FRONT });
    d.text('RACING', [-1.69, 0], 0.2, { fill: DARK, stroke: '#3f7fd8', width: 0.022, turn: FROM_FRONT, max: 0.98 });
    d.text('R', [-1.69, 0.41], 0.2, { fill: RED, stroke: RED, width: 0.012, turn: FROM_FRONT });
    // windscreen with its banner
    d.poly([[-0.93, 0.7], [-0.93, -0.7], [-0.3, -0.54], [-0.3, 0.54]], { fill: '#15171d', stroke: WHITE, round: 0.05 });
    d.poly([[-0.47, 0.585], [-0.47, -0.585], [-0.3, -0.545], [-0.3, 0.545]], { fill: RED, stroke: WHITE, width: 0.01 });
    d.text('FOR SPEED', [-0.385, 0], 0.13, { turn: FROM_FRONT, max: 1 });
    // roof
    for (const x of [0.33, 0.42, -0.33, -0.42]) d.poly([[-0.26, x + 0.03], [0.72, x + 0.03], [0.72, x - 0.03], [-0.26, x - 0.03]], { fill: WHITE });
    d.poly([[-0.26, 0.27], [-0.26, -0.27], [-0.14, -0.27], [-0.08, 0], [-0.14, 0.27]], { fill: '#ffc21a', round: 0.04 });
    d.text('SPEED', [-0.19, 0], 0.09, { fill: DARK, turn: FROM_FRONT });
    d.text('77', [0.3, 0], 0.5, { fill: YELLOW, stroke: WHITE, width: 0.035 });
    // rear window and boot
    d.poly([[0.8, 0.52], [0.8, -0.52], [1.44, -0.62], [1.44, 0.62]], { fill: '#15171d', stroke: WHITE, round: 0.05 });
    d.text('SPEED', [1.7, 0], 0.22, { fill: YELLOW, turn: FROM_FRONT });
    d.poly([[1.93, -1], [1.93, 1]], { stroke: RED, width: 0.014, open: true });
    d.poly([[1.94, -1], [2.4, -1], [2.4, 1], [1.94, 1]], { fill: WHITE });
  },
  front(d) {
    for (const s of [-1, 1]) {
      d.poly([[0.8 * s, 0.61], [0.5 * s, 0.53], [0.48 * s, 0.46], [0.78 * s, 0.5]], { fill: DARK, round: 0.02 });
      d.oval([0.6 * s, 0.515], 0.035, 0.03, { fill: '#dfe9f5' });
      d.oval([0.69 * s, 0.535], 0.035, 0.03, { fill: '#dfe9f5' });
      d.poly([[0.6 * s, 0.41], [0.52 * s, 0.41], [0.52 * s, 0.34], [0.6 * s, 0.34]], { fill: '#ff8a1e', stroke: '#8a3a08' });
    }
    d.poly([[-0.42, 0.37], [0.42, 0.37], [0.36, 0.25], [-0.36, 0.25]], { fill: DARK, round: 0.03 });
    for (let x = -0.34; x < 0.35; x += 0.045) d.poly([[x, 0.35], [x, 0.27]], { stroke: '#8d929c', width: 0.012, open: true });
  },
  rear(d) {
    d.poly([[-1, 0.92], [1, 0.92], [1, 1.2], [-1, 1.2]], { fill: WHITE });
    d.poly([[-1, 0.915], [1, 0.915]], { stroke: DARK, width: 0.012, open: true });
    for (const s of [-1, 1]) {
      d.poly([[0.82 * s, 0.88], [0.44 * s, 0.82], [0.4 * s, 0.75], [0.8 * s, 0.78]], { fill: '#c01c14', stroke: DARK, width: 0.02, round: 0.02 });
      for (let k = 0; k < 5; k++) d.poly([[(0.5 + k * 0.065) * s, 0.815 + k * 0.007], [(0.49 + k * 0.065) * s, 0.775]], { stroke: '#ff9a2a', width: 0.014, open: true });
      d.poly([[0.42 * s, 0.65], [0.2 * s, 0.65], [0.18 * s, 0.57], [0.44 * s, 0.57]], { fill: DARK, round: 0.02 });
      for (const x of [0.26, 0.36]) d.oval([x * s, 0.61], 0.035, 0.03, { fill: '#30333b', stroke: '#c9ced8' });
    }
    d.poly([[-0.72, 0.48], [0.72, 0.48], [0.8, 0.1], [-0.8, 0.1]], { fill: DARK, round: 0.05 });
    d.text('SPEED FREAK', [0, 0.42], 0.075, { italic: false });
    for (const s of [-1, 1]) for (const x of [0.4, 0.5, 0.6]) d.poly([[x * s, 0.44], [(x + 0.05) * s, 0.24]], { stroke: RED, width: 0.028, open: true });
  },
};

const stockTrim = () => [];
const stockPaint = () => mirrorPod(0.9, 0.96, -0.62);

// ============================================================
//  2. Supercar: lemon yellow wedge with a tail wing, number 54
// ============================================================
const NAVY = '#1c2c6e';

const wedge = {
  nose: -2.1, tail: 2.08, edge: 0.07, bow: [0.55, 0.05], sill: 0.18,
  wheels: { r: 0.35, arch: 0.4, front: -1.36, rear: 1.42, x: 0.82 },
  lip: { out: 0.05, y: 0.1, h: 0.1 },
  half: [[-2.1, 0.88], [-1.6, 0.95], [-1.3, 0.96], [-0.5, 0.88], [0.3, 0.89], [1.1, 0.98], [1.6, 0.99], [2.08, 0.95]],
  shoulder: [[-2.1, 0.42], [-1.75, 0.68], [-1.36, 0.82], [-0.8, 0.79], [0.2, 0.78], [0.9, 0.87], [1.42, 0.94], [2.08, 0.9]],
  top: [[-2.1, 0.45], [-1.75, 0.61], [-1.3, 0.73], [-1.08, 0.8], [-0.45, 1.13], [0, 1.2], [0.5, 1.16], [1.2, 1.02], [2.08, 0.88]],
  cabin: [[-2.1, 0.62], [-1.36, 0.68], [-0.5, 0.74], [0.4, 0.72], [1.4, 0.66], [2.08, 0.66]],
  roof: [[-2.1, 0.4], [-1.1, 0.56], [-0.45, 0.5], [0.4, 0.45], [1.3, 0.42], [2.08, 0.45]],
};

const wedgeArt = {
  side(d) {
    // windows
    d.poly([[-0.88, 0.85], [-0.42, 1.05], [0.16, 1.08], [0.1, 0.875], [-0.2, 0.845]], { fill: DARK, round: 0.04 });
    d.poly([[0.24, 0.885], [0.3, 1.06], [0.72, 0.98], [0.62, 0.93]], { fill: DARK, round: 0.03 });
    // CRAZY board
    d.poly([[-0.92, 0.66], [0.62, 0.8], [0.5, 0.3], [-0.92, 0.24]], { fill: NAVY, round: 0.03 });
    d.poly([[-0.94, 0.6], [-0.02, 0.66], [-0.1, 0.33], [-0.94, 0.27]], { fill: WHITE, round: 0.02 });
    d.poly([[0.04, 0.68], [0.5, 0.72], [0.4, 0.37], [-0.02, 0.35]], { fill: '#ffc21a', round: 0.02 });
    d.text('CRAZY', [-0.51, 0.47], 0.23, { fill: '#0b0b0d', max: 0.8, italic: false });
    d.text('54', [0.23, 0.53], 0.27, { fill: '#0b0b0d' });
    // red flash over the rear wheel
    d.poly([[0.74, 0.32], [0.8, 0.62], [1.05, 0.8], [2.4, 0.95], [2.4, 0.86], [1.98, 0.83], [1.25, 0.7], [1.04, 0.52], [0.99, 0.32]], { fill: DARK, round: 0.03 });
    d.poly([[0.68, 0.32], [0.7, 0.6], [0.84, 0.74], [1.1, 0.83], [1.95, 0.89], [1.2, 0.74], [0.98, 0.58], [0.94, 0.32]], { fill: '#e0381f', round: 0.03 });
    for (const k of [0, 0.045, 0.09]) d.poly([[0.73 + k, 0.52], [0.76 + k, 0.62 - k * 0.3], [0.9 + k, 0.735 - k * 0.4], [1.12 + k, 0.805 - k * 0.55], [1.7, 0.862 - k * 0.35]], { stroke: '#ff9a3a', width: 0.011, open: true, round: 0.05 });
    d.text('RR', [0.82, 0.42], 0.15, { italic: false, stroke: '#7a130a', width: 0.02 });
    d.text('RACING MASTER', [1.25, 1.0], 0.05, { fill: '#0b0b0d', italic: false });
  },
  top(d) {
    // nose
    d.poly([[-1.04, 0.2], [-1.04, -0.2], [-1.72, -0.13], [-1.98, -0.06], [-1.98, 0.06], [-1.72, 0.13]], { fill: WHITE, round: 0.05 });
    d.text('54', [-1.34, 0], 0.27, { fill: RED, turn: FROM_FRONT, italic: false });
    d.poly([[-1.53, 0.1], [-1.53, -0.1], [-1.72, -0.09], [-1.82, 0], [-1.72, 0.09]], { fill: '#25262b', stroke: '#b9852a', width: 0.016, round: 0.03 });
    d.poly([[-1.6, 0.08], [-1.6, -0.08], [-1.66, -0.08], [-1.66, 0.08]], { fill: RED });
    d.poly([[-1.66, 0.08], [-1.66, -0.08], [-1.71, -0.07], [-1.71, 0.07]], { fill: '#ffc21a' });
    for (const s of [-1, 1]) {
      d.poly([[-1.28, 0.6 * s], [-1.5, 0.68 * s], [-1.92, 0.3 * s], [-1.74, 0.2 * s]], { fill: WHITE, round: 0.03 });
      d.poly([[-1.355, 0.585 * s], [-1.4, 0.62 * s], [-1.66, 0.34 * s], [-1.6, 0.31 * s]], { fill: RED, round: 0.01 });
      d.text('speed', [-1.69, 0.42 * s], 0.1, { fill: NAVY, turn: FROM_FRONT - s * 0.72 });
      d.poly([[-1.38, 0.78 * s], [-1.3, 0.83 * s], [-1.62, 0.84 * s], [-1.82, 0.72 * s], [-1.7, 0.7 * s]], { fill: '#17181c', stroke: '#6d5a2a', width: 0.01, round: 0.02 });
      for (let k = 0; k < 4; k++) d.oval([-1.46 - k * 0.075, (0.79 - k * 0.012) * s], 0.022, 0.022, { fill: '#e8d9a0' });
    }
    // windscreen with its banner
    d.poly([[-1.0, 0.68], [-1.14, 0.3], [-1.14, -0.3], [-1.0, -0.68], [-0.38, -0.5], [-0.38, 0.5]], { fill: '#8d929c', round: 0.08 });
    d.poly([[-0.94, 0.63], [-1.07, 0.28], [-1.07, -0.28], [-0.94, -0.63], [-0.38, -0.48], [-0.38, 0.48]], { fill: DARK, round: 0.08 });
    d.poly([[-0.52, 0.55], [-0.52, -0.55], [-0.36, -0.52], [-0.36, 0.52]], { fill: NAVY });
    d.text('NEED FOR SPEED', [-0.44, 0], 0.1, { turn: FROM_FRONT, max: 0.96 });
    // roof badge
    d.poly([[-0.27, 0.34], [-0.22, 0.38], [0.22, 0.38], [0.27, 0.3], [0.27, -0.3], [0.22, -0.38], [-0.22, -0.38], [-0.27, -0.34]], { fill: NAVY, stroke: WHITE, width: 0.02, round: 0.04 });
    d.poly([[-0.14, 0.37], [0.15, 0.37], [0.15, -0.37], [-0.14, -0.37]], { fill: '#e0281e', stroke: WHITE, width: 0.014 });
    d.text('54', [0.005, 0], 0.33, { turn: FROM_FRONT, italic: false });
    d.text('BLOOD RACING', [-0.2, 0], 0.065, { turn: FROM_FRONT, italic: false });
    d.text('SPEED', [0.21, 0], 0.065, { turn: FROM_FRONT, italic: false });
    // engine cover: central stripe between the louvres
    for (const s of [-1, 1]) {
      d.poly([[0.62, 0.38 * s], [0.86, 0.14 * s], [1.86, 0.14 * s], [1.86, 0.42 * s], [1.2, 0.5 * s]], { fill: '#1a1b20', round: 0.03 });
      for (let k = 0; k < 4; k++) {
        const z = 0.88 + k * 0.25;
        d.poly([[z, 0.42 * s], [z + 0.2, 0.15 * s]], { stroke: '#050506', width: 0.055, open: true });
        d.poly([[z + 0.045, 0.42 * s], [z + 0.245, 0.15 * s]], { stroke: '#7d828d', width: 0.016, open: true });
      }
    }
    d.poly([[0.36, 0.05], [0.36, -0.05], [0.5, -0.11], [2.4, -0.13], [2.4, 0.13], [0.5, 0.11]], { fill: NAVY, round: 0.04 });
    d.poly([[0.44, 0.075], [0.44, -0.075], [2.4, -0.09], [2.4, 0.09]], { fill: '#d8231b', round: 0.03 });
    d.text('ADVENTURER OR BLOOD TRACK', [1.15, 0], 0.085, { italic: false, max: 1.3 });
  },
  front(d) {
    d.poly([[-0.85, 0.3], [-0.4, 0.34], [0, 0.29], [0.4, 0.34], [0.85, 0.3], [0.85, 0.1], [-0.85, 0.1]], { fill: DARK, round: 0.03 });
    for (const s of [-1, 1]) d.poly([[0.75 * s, 0.27], [0.36 * s, 0.29]], { stroke: '#5d626d', width: 0.014, open: true });
  },
  rear(d) {
    d.poly([[-0.86, 0.79], [-0.3, 0.75], [0.3, 0.75], [0.86, 0.79], [0.86, 0.67], [0.3, 0.69], [-0.3, 0.69], [-0.86, 0.67]], { fill: DARK, round: 0.02 });
    for (const s of [-1, 1]) d.poly([[0.84 * s, 0.775], [0.42 * s, 0.745], [0.36 * s, 0.7], [0.84 * s, 0.685]], { fill: '#e8391c', stroke: '#ff9a2a', width: 0.01, round: 0.015 });
    d.poly([[-0.84, 0.58], [-0.52, 0.56], [-0.44, 0.5], [0.44, 0.5], [0.52, 0.56], [0.84, 0.58], [0.78, 0.38], [0.5, 0.36], [0.42, 0.42], [-0.42, 0.42], [-0.5, 0.36], [-0.78, 0.38]], { fill: '#1a1b20', stroke: '#050506', round: 0.03 });
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) d.poly([[(0.54 + k * 0.055) * s, 0.54], [(0.52 + k * 0.055) * s, 0.4]], { stroke: '#6b5a50', width: 0.012, open: true });
    d.text('BREAKNECK', [0, 0.46], 0.07, { fill: '#ff8a5a' });
  },
};

// Tail wing: a blade on two posts, and the small black plastic parts
function wedgeTrim() {
  const blade = new THREE.Shape([[1.84, 1.0], [2.02, 1.03], [2.2, 1.085], [2.2, 1.045], [2.0, 0.975], [1.84, 0.965]].map(([z, y]) => new THREE.Vector2(z, y)));
  const wing = new THREE.ExtrudeGeometry(blade, { depth: 1.84, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.92, 0, 0);
  return [
    tint(wing, BLACK),
    ...sides(s => tint(box(0.03, 0.17, 0.36, 0.925 * s, 1.01, 2.02), BLACK)),
    ...sides(s => tint(box(0.05, 0.18, 0.16, 0.5 * s, 0.91, 1.96), BLACK)),
    ...[-0.3, -0.1, 0.1, 0.3].map(x => tint(box(0.025, 0.12, 0.16, x, 0.18, 2.14), BLACK)),
    ...pipe(0.14, 0.31, 2.16, 0.06, 0x6d727d),
  ];
}
const wedgePaint = () => mirrorPod(0.88, 0.9, -0.8);

// ============================================================
//  3. Little black coupe with eyes in its windscreen
// ============================================================
const coupe = {
  nose: -1.82, tail: 1.86, edge: 0.1, bow: [0.22, 0.45], sill: 0.24,
  wheels: { r: 0.38, arch: 0.43, front: -1.1, rear: 1.05, x: 0.86 },
  lip: { out: 0.075, y: 0.2, h: 0.16 },
  half: [[-1.82, 0.85], [-1.4, 0.9], [-1.0, 0.91], [-0.2, 0.87], [0.4, 0.88], [1.05, 0.94], [1.5, 0.9], [1.86, 0.78]],
  shoulder: [[-1.82, 0.84], [-1.5, 0.93], [-1.1, 0.965], [-0.5, 0.97], [0.4, 0.98], [1.05, 0.98], [1.5, 0.87], [1.86, 0.68]],
  top: [[-1.82, 0.86], [-1.5, 0.96], [-0.86, 1.05], [-0.74, 1.09], [-0.42, 1.52], [-0.28, 1.58], [0.05, 1.61], [0.5, 1.53], [1.0, 1.28], [1.5, 0.98], [1.86, 0.74]],
  cabin: [[-1.82, 0.72], [-0.8, 0.77], [0.4, 0.77], [1.1, 0.7], [1.86, 0.55]],
  roof: [[-1.82, 0.45], [-0.8, 0.6], [-0.4, 0.58], [0.3, 0.55], [1.0, 0.5], [1.86, 0.36]],
};

const GROOVE = 'rgba(0,0,0,0.55)', SHINE = 'rgba(255,255,255,0.16)';
const groove = (d, points, round = 0) => { // a moulded panel line: dark, with a lit edge
  d.poly(points.map(([a, b]) => [a + 0.012, b]), { stroke: SHINE, width: 0.012, open: true, round });
  d.poly(points, { stroke: GROOVE, width: 0.014, open: true, round });
};

const coupeArt = {
  side(d) {
    const glass = { fill: '#23262e', stroke: '#d9dde4', width: 0.02, round: 0.05 };
    d.poly([[-0.56, 1.04], [-0.35, 1.38], [0.1, 1.4], [0.1, 1.04]], glass);
    d.poly([[0.2, 1.04], [0.2, 1.39], [0.52, 1.34], [0.95, 1.07]], glass);
    d.poly([[-0.42, 1.06], [-0.25, 1.36], [-0.14, 1.36], [-0.31, 1.06]], { fill: 'rgba(255,255,255,0.16)' });
    groove(d, [[-0.6, 1.0], [-0.6, 0.36], [0.22, 0.36], [0.26, 1.0]], 0.05);
    d.poly([[0.06, 0.87], [0.2, 0.87]], { stroke: '#c4c9d2', width: 0.03, open: true });
  },
  top(d) {
    // bonnet lines
    for (const s of [-1, 1]) groove(d, [[-1.86, 0.55 * s], [-1.3, 0.6 * s], [-0.84, 0.66 * s]], 0.3);
    for (const s of [-1, 1]) groove(d, [[-1.9, 0.055 * s], [-0.86, 0.055 * s]]);
    // eyes: one white panel each, heavy blue lids above
    d.poly([[-0.8, 0.73], [-0.8, -0.73], [-0.4, -0.56], [-0.4, 0.56]], { fill: '#08080a', round: 0.05 });
    for (const s of [-1, 1]) {
      const inside = (z, x) => [z, x * s];
      d.poly([inside(-0.755, 0.02), inside(-0.755, 0.655), inside(-0.47, 0.54), inside(-0.47, 0.02)], { fill: '#f7f8fa', round: 0.025 });
      d.oval(inside(-0.638, 0.235), 0.082, 0.112, { fill: '#0b3f78' });
      d.oval(inside(-0.638, 0.235), 0.07, 0.096, { fill: '#2f9fe0' });
      d.oval(inside(-0.638, 0.235), 0.042, 0.056, { fill: '#06070a' });
      d.oval(inside(-0.612, 0.235 - 0.045 * s), 0.018, 0.026, { fill: '#fff' });
      d.poly([inside(-0.565, 0.02), inside(-0.545, 0.575), inside(-0.47, 0.54), inside(-0.47, 0.02)], { fill: '#2a2f9c', round: 0.015 });
    }
    // rear window and engine lid
    d.poly([[0.66, 0.46], [0.6, 0], [0.66, -0.46], [1.08, -0.42], [1.18, 0], [1.08, 0.42]], { fill: '#1b1e25', stroke: GROOVE, width: 0.02, round: 0.12 });
    groove(d, [[1.28, 0.46], [1.75, 0.4], [1.75, -0.4], [1.28, -0.46]], 0.12);
    for (let k = 0; k < 5; k++) d.poly([[1.36 + k * 0.05, 0.2], [1.36 + k * 0.05, -0.2]], { stroke: GROOVE, width: 0.018, open: true });
  },
  front(d) {
    // a friendly grin, where the toy has lost its sticker
    d.poly([[-0.5, 0.62], [0, 0.56], [0.5, 0.62], [0.36, 0.42], [0, 0.38], [-0.36, 0.42]], { fill: '#050506', stroke: '#c4c9d2', width: 0.018, round: 0.06 });
    d.poly([[-0.42, 0.592], [0, 0.545], [0.42, 0.592], [0.38, 0.53], [0, 0.485], [-0.38, 0.53]], { fill: '#f7f8fa', round: 0.025 });
    for (const s of [-1, 1]) {
      d.oval([0.67 * s, 0.68], 0.115, 0.115, { fill: '#c4c9d2' });
      d.oval([0.67 * s, 0.68], 0.095, 0.095, { fill: '#fff6d8' });
      d.oval([0.67 * s, 0.68], 0.045, 0.045, { fill: '#ffffff' });
    }
  },
  rear(d) {
    for (const s of [-1, 1]) d.poly([[0.74 * s, 0.64], [0.42 * s, 0.62], [0.42 * s, 0.53], [0.74 * s, 0.53]], { fill: '#c01c14', stroke: '#c4c9d2', width: 0.014, round: 0.04 });
    d.poly([[-0.24, 0.6], [0.24, 0.6], [0.24, 0.47], [-0.24, 0.47]], { fill: '#f4f4f0', stroke: '#30333b', round: 0.02 });
    d.text('MIDNIGHT', [0, 0.535], 0.07, { fill: '#15161a', italic: false, max: 0.42 });
  },
};

const coupeTrim = () => [...pipe(0.4, 0.24, 1.88, 0.055, 0x6d727d)];
const coupePaint = () => [...mirrorPod(0.9, 1.04, -0.56), ...archLips(coupe, 0.035)];

// ============================================================
//  4. Blue sports coupe with a sloping back, number 07
// ============================================================
const fastback = {
  nose: -1.86, tail: 1.86, edge: 0.09, bow: [0.4, 0.17], sill: 0.26,
  wheels: { r: 0.36, arch: 0.43, front: -1.06, rear: 1.0, x: 0.86 },
  lip: { out: 0.03, y: 0.22, h: 0.15, painted: true },
  half: [[-1.86, 0.82], [-1.5, 0.88], [-1.06, 0.93], [-0.4, 0.87], [0.4, 0.88], [1.0, 0.94], [1.5, 0.93], [1.86, 0.88]],
  shoulder: [[-1.86, 0.6], [-1.6, 0.86], [-1.2, 1.02], [-0.8, 1.07], [-0.3, 1.04], [0.3, 1.01], [1.0, 1.05], [1.6, 1.07], [1.86, 1.05]],
  // the bonnet lies a little lower than the round wings beside it
  top: [[-1.86, 0.6], [-1.6, 0.82], [-1.2, 0.98], [-0.8, 1.07], [-0.52, 1.12], [-0.12, 1.55], [0.02, 1.62], [0.25, 1.65], [0.6, 1.58], [1.0, 1.38], [1.4, 1.13], [1.55, 1.09], [1.86, 1.07]],
  cabin: [[-1.86, 0.55], [-1.2, 0.62], [-0.5, 0.74], [0.4, 0.75], [1.0, 0.7], [1.45, 0.62], [1.86, 0.62]],
  roof: [[-1.86, 0.3], [-1.2, 0.42], [-0.5, 0.6], [0, 0.54], [0.6, 0.53], [1.4, 0.5], [1.86, 0.5]],
};

const fastbackArt = {
  side(d) {
    const glass = { fill: '#1a1d25', stroke: GROOVE, width: 0.022 };
    d.poly([[-0.24, 1.1], [-0.16, 1.27], [0.04, 1.43], [0.46, 1.46], [0.4, 1.1]], { ...glass, round: 0.07 });
    d.poly([[0.5, 1.12], [0.56, 1.45], [0.8, 1.36], [1.12, 1.15]], { ...glass, round: 0.03 });
    d.poly([[-0.05, 1.12], [0.1, 1.41], [0.2, 1.42], [0.05, 1.12]], { fill: 'rgba(255,255,255,0.14)' });
    groove(d, [[-0.38, 1.02], [-0.32, 0.4], [0.46, 0.4], [0.46, 1.05]], 0.05);
    d.text('07', [0.06, 0.72], 0.34, { stroke: '#0b2f66', width: 0.045 });
  },
  top(d) {
    groove(d, [[-0.56, 0.62], [-1.2, 0.47], [-1.55, 0.4], [-1.6, 0.3], [-1.6, -0.3], [-1.55, -0.4], [-1.2, -0.47], [-0.56, -0.62]], 0.12);
    d.oval([-1.06, 0], 0.27, 0.27, { fill: WHITE, stroke: '#0b2f66', width: 0.02 });
    d.text('07', [-1.05, 0], 0.3, { fill: '#0b2f66', turn: FROM_FRONT, italic: false });
    // windscreen with its banner
    d.poly([[-0.51, 0.66], [-0.51, -0.66], [-0.08, -0.5], [-0.08, 0.5]], { fill: '#1a1d25', stroke: GROOVE, width: 0.022, round: 0.05 });
    d.poly([[-0.2, 0.525], [-0.2, -0.525], [-0.09, -0.49], [-0.09, 0.49]], { fill: WHITE, round: 0.02 });
    d.text('SHARK', [-0.145, 0], 0.1, { fill: '#0b2f66', turn: FROM_FRONT, italic: false });
    // rear window
    d.poly([[0.68, 0.4], [0.68, -0.4], [1.34, -0.44], [1.34, 0.44]], { fill: '#1a1d25', stroke: GROOVE, width: 0.022, round: 0.08 });
  },
  front(d) {
    d.poly([[-0.42, 0.5], [0.42, 0.5], [0.36, 0.41], [-0.36, 0.41]], { fill: DARK, round: 0.04 });
  },
  rear(d) { // the white sticker the toy has half lost, between two lamps
    d.poly([[-0.4, 0.86], [0.4, 0.86], [0.4, 0.66], [-0.4, 0.66]], { fill: WHITE, round: 0.03 });
    d.text('RIPTIDE', [0, 0.757], 0.135, { fill: '#0b2f66', max: 0.7 });
    for (const s of [-1, 1]) d.poly([[0.76 * s, 0.86], [0.48 * s, 0.86], [0.48 * s, 0.7], [0.76 * s, 0.7]], { fill: '#c01c14', stroke: GROOVE, width: 0.016, round: 0.05 });
  },
};

// Round lamps lying on the front wings
function lamps(shell, size, color) {
  const mesh = new THREE.Mesh(shell);
  return sides((s) => {
    const [hit] = new THREE.Raycaster(new THREE.Vector3(0.6 * s, 3, -1.62), new THREE.Vector3(0, -1, 0)).intersectObject(mesh);
    const lie = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), hit.face.normal);
    const [x, y, z] = size;
    return tint(new THREE.SphereGeometry(1, 28, 14).scale(x, y, z).applyQuaternion(lie).translate(...hit.point), color);
  });
}
const fastbackTrim = shell => lamps(shell, [0.092, 0.042, 0.135], 0xf4f1e2);
const fastbackPaint = shell => [...lamps(shell, [0.118, 0.03, 0.165], 0xffffff), ...archLips(fastback, 0.045)];

// ---------- Assembly ----------
const plastic = (name, options) => new THREE.MeshStandardMaterial({ name, roughness: 0.3, metalness: 0, envMapIntensity: 0.8, ...options });

// Paint that shows through wherever the sticker sheet is empty, so any colour works
function stickerPaint(map) {
  const mat = plastic('Paint', { map });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      vec4 sticker = texture2D(map, vMapUv);
      diffuseColor.rgb = diffuseColor.rgb * (1.0 - sticker.a) + sticker.rgb;`);
  };
  return mat;
}

// White writing on the wing, read from behind the car
function wingSticker() {
  const map = canvasTexture(700, 96, (g) => {
    g.fillStyle = '#fff';
    g.font = 'italic 700 74px "Segoe Script", "Brush Script MT", cursive';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('«  Dangerous  »', 350, 46);
  });
  const geo = new THREE.PlaneGeometry(1.7, 0.16).rotateX(-Math.PI / 2 - 0.297).translate(0, 1.0615, 2.11);
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: 'Writing', map, transparent: true, roughness: 0.4 }));
}

function build(spec, art, trim, paint) {
  const car = new THREE.Group();
  const add = (geo, mat) => car.add(new THREE.Mesh(geo, mat));
  const shell = shellGeometry(spec);
  add(shell, stickerPaint(stickerSheet(art)));
  add(shell, new THREE.MeshBasicMaterial({ color: 0x050506, side: THREE.BackSide })); // the hollow inside
  const lip = lipParts(spec), painted = spec.lip.painted;
  add(merge([...floorParts(spec), ...(painted ? [] : lip), ...trim(shell)]), plastic('Trim', { vertexColors: true, roughness: 0.5 }));
  add(merge([...paint(shell), ...(painted ? lip : [])]), plastic('Paint', { vertexColors: true }));
  car.userData.ready = true; // already at its real size, standing on the road
  return car;
}

export const buildStockCar = () => build(stock, stockArt, stockTrim, stockPaint);
export const buildWedge = () => build(wedge, wedgeArt, wedgeTrim, wedgePaint).add(wingSticker());
export const buildCoupe = () => build(coupe, coupeArt, coupeTrim, coupePaint);
export const buildFastback = () => build(fastback, fastbackArt, fastbackTrim, fastbackPaint);
