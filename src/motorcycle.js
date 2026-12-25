// ============================================================
//  Motorcycle — the plastic toy bike and its rider, built in code
//  Measured from photos of the real toy (models/motorcycle/, local only).
//  Every number is in photo pixels of the side view: [px, py] = along the bike
//  (nose at high px) and down from the top; x = sideways from the middle.
//  models.js scales the result to the length set in CAR_MODELS.
// ============================================================

import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, grid } from './sculpt.js';

const GROUND = 1055, MIDDLE = 657;
const PINK = 0xf0147c, GREEN = 0x86d30c, BLUE = 0x1e9bff;
const REAR = { at: [288, GROUND - 195], r: 195 }, FRONT = { at: [1100, GROUND - 172], r: 172 };

const place = ([px, py], x = 0) => new THREE.Vector3(x, GROUND - py, MIDDLE - px);

// ---------- Building blocks ----------
function finish(geo, shade = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(shade), 3));
  return g;
}

function mirror(geo) {
  const g = geo.clone().scale(-1, 1, 1);
  for (const { array } of Object.values(g.attributes)) { // turn the triangles back outside
    for (let i = 0; i < array.length; i += 9) {
      for (let k = 3; k < 6; k++) [array[i + k], array[i + k + 3]] = [array[i + k + 3], array[i + k]];
    }
  }
  return g;
}
const both = (...geos) => geos.flatMap(g => [g, mirror(g)]);

function roundedShape(points, radius) {
  const v = points.map(([px, py]) => new THREE.Vector2(px - MIDDLE, GROUND - py));
  const shape = new THREE.Shape();
  v.forEach((p, i) => {
    const step = (q) => {
      const d = q.clone().sub(p);
      return d.setLength(Math.min(radius, d.length() * 0.48)).add(p);
    };
    const a = step(v.at(i - 1)), b = step(v[(i + 1) % v.length]);
    if (i) shape.lineTo(a.x, a.y); else shape.moveTo(a.x, a.y);
    shape.quadraticCurveTo(p.x, p.y, b.x, b.y);
  });
  return shape.closePath();
}

// Side outline given thickness from x0 to x1. round: corner radius — bevel: edge radius
function extrude(shape, x0, x1, bevel, shade) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: x1 - x0 - bevel * 2, curveSegments: 5,
    bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 2,
  });
  geo.translate(0, 0, x0 + bevel).rotateY(Math.PI / 2);
  return finish(toCreasedNormals(geo, 0.6), shade);
}
const plate = (points, x0, x1, { round = 14, bevel = 7, shade = 1 } = {}) => extrude(roundedShape(points, round), x0, x1, bevel, shade);

function rod(a, b, r, shade) {
  const dir = b.clone().sub(a);
  const geo = new THREE.CapsuleGeometry(r, dir.length(), 5, 16);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  return finish(geo.translate(...a.clone().add(b).multiplyScalar(0.5)), shade);
}
const bar = (a, b, x, r, shade) => rod(place(a, x), place(b, x), r, shade);

// Round part facing sideways; profile: [radius, x] from the inside out
function dial(at, profile, shade) {
  const geo = new THREE.LatheGeometry(profile.map(([r, x]) => new THREE.Vector2(r, x)), 48).rotateZ(-Math.PI / 2);
  return finish(toCreasedNormals(geo.translate(...place(at)), 0.5), shade);
}
const rivet = (at, x, r = 14) => finish(new THREE.SphereGeometry(r, 14, 10).scale(0.7, 1, 1).translate(...place(at, x)));

// ---------- Blue plastic: frame, engine, fairing, seat, fork ----------
function noseGeometry() {
  // py, front px, back px, half width
  const keys = [
    [292, 1040, 1020, 40], [294, 1078, 985, 98], [330, 1096, 985, 106], [366, 1112, 985, 112], [386, 1128, 985, 162],
    [430, 1150, 985, 164], [480, 1148, 985, 148], [540, 1122, 985, 122], [600, 1088, 985, 96], [622, 1050, 1000, 60],
  ];
  const curve = new THREE.CatmullRomCurve3(keys.map(k => new THREE.Vector3(k[0], k[1], k[3])), false, 'centripetal');
  const p = new THREE.Vector3();
  return finish(grid(56, 60, (u, v, out) => {
    curve.getPoint(v, p);
    const back = 985;
    const a = -(u - 0.5) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const k = Math.pow(Math.abs(c) ** 5 + Math.abs(s) ** 5, -1 / 5); // squarish section
    const half = (p.y - back) / 2;
    out.set(s * k * p.z, GROUND - p.x, MIDDLE - (back + half + c * k * half));
  }, { closed: true }));
}

function bikeGeometry() {
  const low = 0.62, mid = 0.82; // recessed layers are darker, like the shaded hollows of the toy
  const parts = [
    // engine block and tank
    plate([[495, 1012], [850, 1010], [906, 955], [935, 722], [1000, 716], [1035, 640], [1040, 560], [1005, 385], [950, 392], [690, 438], [545, 548], [495, 560]], -128, 128, { round: 30, bevel: 12, shade: mid }),
    plate([[660, 600], [750, 625], [765, 455], [950, 392], [700, 436], [672, 470]], -138, 138, { bevel: 8 }),
    // seat, tail and box
    plate([[82, 520], [82, 655], [560, 655], [580, 545], [420, 542], [335, 520]], -118, 118, { bevel: 14, shade: mid }),
    plate([[62, 460], [75, 560], [335, 560], [326, 440]], -118, 118, { bevel: 10, shade: mid }),
    plate([[45, 432], [108, 388], [302, 388], [333, 432], [318, 470], [290, 462], [272, 500], [62, 500]], -136, 136, { round: 24, bevel: 16 }),
    rod(place([100, 632], -140), place([100, 632], 140), 38),
    plate([[88, 650], [92, 690], [190, 690], [230, 650]], -100, 100),
    // nose, headlight, the two beaks and the steering head
    noseGeometry(),
    finish(new THREE.SphereGeometry(1, 28, 18).scale(76, 46, 40).translate(...place([1132, 458]))),
    plate([[1085, 505], [1150, 488], [1212, 512], [1246, 558], [1232, 586], [1175, 574], [1085, 575]], -78, 78, { round: 26, bevel: 20 }),
    plate([[1070, 606], [1172, 608], [1192, 645], [1170, 674], [1070, 670]], -88, 88, { round: 22, bevel: 18 }),
    plate([[1000, 570], [1100, 570], [1100, 655], [1000, 655]], -95, 95, { shade: mid }),
    // handlebar and axles
    rod(place([1000, 328], -150), place([1000, 328], 150), 27),
    rod(place([1000, 328], -236), place([1000, 328], 236), 20),
    rod(place(FRONT.at, -90), place(FRONT.at, 90), 14, low),
    rod(place(REAR.at, -90), place(REAR.at, 90), 14, low),

    ...both(
      // rear frame beside the wheel
      plate([[380, 985], [432, 1013], [560, 1013], [560, 640], [430, 690], [395, 780], [415, 870]], 74, 122, { shade: mid }),
      plate([[415, 870], [505, 848], [532, 905], [534, 990], [440, 1008], [388, 980]], 100, 136, { round: 20 }),
      bar([410, 800], [512, 752], 122, 15), bar([420, 852], [535, 806], 122, 15),
      bar([236, 680], [236, 770], 112, 15), bar([316, 700], [316, 770], 112, 15),
      plate([[432, 1000], [560, 1000], [532, 1046], [500, 1052], [468, 1046]], 74, 150, { round: 26, bevel: 12 }),
      // rear hub cover with its grooves
      dial(REAR.at, [[0, 74], [122, 74], [125, 80], [125, 142], [118, 150], [84, 150], [81, 143], [76, 143], [73, 150], [43, 150], [40, 144], [36, 144], [32, 154], [0, 156]]),
      // silencers
      plate([[62, 600], [92, 548], [180, 532], [498, 638], [526, 700], [520, 756], [400, 722], [90, 668], [62, 645]], 96, 170, { round: 36, bevel: 24 }),
      bar([198, 566], [476, 652], 150, 27), bar([100, 604], [150, 618], 146, 44),
      rivet([293, 636], 172), rivet([346, 650], 172), rivet([400, 680], 172), rivet([460, 708], 170),
      // frame tube along the bottom and up the front
      bar([530, 980], [848, 980], 120, 21), bar([848, 980], [892, 935], 120, 21), bar([892, 935], [914, 740], 120, 21),
      bar([572, 850], [672, 972], 120, 17),
      // engine: cylinder head, slots, clutch cover
      plate([[722, 622], [852, 650], [840, 702], [718, 690]], 110, 142, { bevel: 6 }),
      bar([735, 662], [835, 676], 141, 7),
      plate([[730, 690], [832, 702], [796, 830], [748, 830]], 110, 136, { bevel: 6 }),
      bar([765, 712], [752, 738], 135, 6, low), bar([790, 716], [777, 748], 135, 6, low),
      dial([760, 872], [[0, 100], [56, 100], [56, 136], [50, 142], [38, 142], [34, 137], [30, 137], [27, 146], [0, 150]]),
      rivet([678, 702], 128, 18),
      // side fairing with its window panel and vents
      plate([[757, 486], [736, 604], [880, 652], [926, 652], [920, 722], [1000, 718], [1032, 640], [1092, 590], [1112, 520], [1104, 440], [1016, 440], [1008, 512], [985, 528]], 100, 148, { round: 16 }),
      plate([[764, 456], [772, 484], [985, 520], [1004, 500], [1006, 470], [972, 400], [945, 396]], 100, 146, { round: 16 }),
      bar([806, 548], [926, 572], 147, 16), bar([802, 592], [914, 612], 147, 16),
      rivet([820, 462], 146, 15), rivet([1043, 520], 148, 15), rivet([962, 666], 148, 15),
      // fork
      bar([1062, 620], [1122, 888], 112, 30),
      bar([1056, 600], [1064, 640], 112, 42), bar([1064, 640], [1072, 676], 112, 40),
      dial(FRONT.at, [[0, 70], [92, 70], [92, 92], [84, 100], [0, 100]]),
    ),
  ];
  return mergeGeometries(parts);
}

// ---------- Pink wheels: ribbed tyre, five windows ----------
function wheelGeometry({ r }) {
  const ring = (shape, radius) => shape.absarc(0, 0, radius, 0, Math.PI * 2, false);
  const tyre = new THREE.Shape();
  const RIBS = 64;
  for (let i = 0; i < RIBS * 4; i++) {
    const a = (i / (RIBS * 4)) * Math.PI * 2, d = i % 4 < 2 ? r : r - 5;
    tyre[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
  }
  tyre.closePath();
  tyre.holes.push(ring(new THREE.Path(), r * 0.72));
  const web = ring(new THREE.Shape(), r * 0.74);
  for (let i = 0; i < 5; i++) {
    const mid = (i / 5) * Math.PI * 2, wide = 0.47, narrow = 0.3;
    const hole = new THREE.Path();
    hole.absarc(0, 0, r * 0.7, mid - wide, mid + wide, false);
    hole.absarc(0, 0, r * 0.3, mid + narrow, mid - narrow, true);
    web.holes.push(hole.closePath());
  }
  const side = (shape, half, bevel) => {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: (half - bevel) * 2, curveSegments: 40, bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 2,
    });
    return finish(toCreasedNormals(geo.translate(0, 0, bevel - half).rotateY(Math.PI / 2), 0.4));
  };
  return mergeGeometries([side(tyre, 62, 4), side(web, 30, 3)]);
}

// ---------- Green rider: smooth blobs melted together, then meshed ----------
const mix = (a, b, t) => a + (b - a) * t;
function melt(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

// Tapered limb between two [px, py, x, radius]; flat < 1 makes it thinner sideways
function limb([ax, ay, az, ar], [bx, by, bz, br], flat = 1) {
  const dx = bx - ax, dy = by - ay, dz = (bz - az) / flat, len = dx * dx + dy * dy + dz * dz || 1;
  return (px, py, x) => {
    const ux = px - ax, uy = py - ay, uz = (x - az) / flat;
    const t = Math.min(1, Math.max(0, (ux * dx + uy * dy + uz * dz) / len));
    return Math.hypot(ux - dx * t, uy - dy * t, uz - dz * t) - mix(ar, br, t);
  };
}

const RIDER = {
  chest: limb([640, 268, 52, 104], [560, 328, 40, 110], 0.95),
  belly: limb([560, 328, 40, 110], [458, 424, 38, 112], 0.95),
  thigh: limb([462, 446, 96, 76], [630, 456, 156, 62], 0.8),
  shin: limb([630, 456, 160, 60], [604, 610, 172, 52], 0.72),
  boot: limb([601, 660, 176, 60], [596, 768, 178, 58], 0.62),
  foot: limb([622, 768, 178, 40], [688, 796, 182, 32], 0.8),
  upperArm: limb([618, 262, 116, 66], [722, 356, 168, 55]),
  foreArm: limb([722, 356, 168, 54], [800, 344, 178, 48]),
  glove: limb([806, 342, 178, 52], [892, 330, 194, 50], 0.8),
  neck: limb([660, 215, 0, 72], [730, 175, 0, 60]),
};

function riderDistance(px, py, side) {
  const x = Math.abs(side), at = part => RIDER[part](px, py, x);
  let body = melt(melt(at('chest'), at('belly'), 30), at('neck'), 20);
  body = melt(body, melt(at('upperArm'), at('foreArm'), 14), 34);
  const leg = melt(at('thigh'), at('shin'), 16);
  const boot = melt(Math.max(at('boot'), 616 - py, py - 812), at('foot'), 16);
  return Math.min(
    melt(body, leg, 12),
    boot,
    Math.max(at('glove'), 792 - px), // the cuffs of the gloves and boots are hard steps
    body,
  );
}

// Surface nets: one vertex in every cell the surface passes through
function mesh(distance, min, max, cell) {
  const n = min.map((a, i) => Math.ceil((max[i] - a) / cell) + 1);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const d = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    d[at(i, j, k)] = distance(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  }
  const ids = new Int32Array(d.length).fill(-1);
  const pos = [], normal = [], index = [];
  const nrm = new THREE.Vector3();
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let hits = 0, sx = 0, sy = 0, sz = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      if (a & bit) continue;
      const b = a | bit;
      const da = d[at(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2))], db = d[at(i + (b & 1), j + (b >> 1 & 1), k + (b >> 2))];
      if (da < 0 === db < 0) continue;
      const t = da / (da - db);
      sx += mix(a & 1, b & 1, t); sy += mix(a >> 1 & 1, b >> 1 & 1, t); sz += mix(a >> 2, b >> 2, t);
      hits++;
    }
    if (!hits) continue;
    const px = min[0] + (i + sx / hits) * cell, py = min[1] + (j + sy / hits) * cell, x = min[2] + (k + sz / hits) * cell;
    ids[at(i, j, k)] = pos.length / 3;
    const p = place([px, py], x);
    pos.push(p.x, p.y, p.z);
    const e = 1.5;
    nrm.set(
      distance(px, py, x + e) - distance(px, py, x - e),
      distance(px, py - e, x) - distance(px, py + e, x),
      distance(px - e, py, x) - distance(px + e, py, x),
    ).normalize();
    normal.push(nrm.x, nrm.y, nrm.z);
  }
  // a quad around every grid edge that crosses the surface
  const step = [1, n[0], n[0] * n[1]];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const c = at(i, j, k);
    for (let axis = 0; axis < 3; axis++) {
      const inside = d[c] < 0;
      if (inside === d[c + step[axis]] < 0) continue;
      const u = step[(axis + 1) % 3], v = step[(axis + 2) % 3];
      const q = [ids[c], ids[c - u], ids[c - u - v], ids[c - v]];
      if (inside) q.reverse();
      index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setIndex(index);
  return geo;
}

function riderGeometry() {
  const fist = (notch) => {
    const c = [998, 318], r = 80, pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = notch ? mix(-1.22, Math.PI + 1.22, i / 40) : (i / 41) * Math.PI * 2;
      pts.push([c[0] + Math.cos(a) * r, c[1] - Math.sin(a) * r]);
    }
    // the right hand is open below the grip, the left one is closed
    if (notch) pts.push([972, 392], [972, 326], [998, 300], [1024, 326], [1024, 392]);
    return plate(pts, 174, 224, { round: 8, bevel: 13 });
  };
  return mergeGeometries([
    finish(mesh(riderDistance, [325, 15, -250], [980, 830, 250], 10)),
    fist(true), mirror(fist(false)),
  ]);
}

// ---------- Racing helmet: full-face shell, smoked visor, painted stripes ----------
// Own axes, from the middle of the head: x sideways, h up, f forward.
const HEAD = { at: [770, 124], tilt: -0.05 };
const SHELL = new THREE.CatmullRomCurve3([ // [h, front, back], top to bottom
  [120, 1, 1], [116, 36, 40], [102, 70, 80], [70, 102, 114], [26, 121, 127],
  [-20, 127, 123], [-60, 131, 106], [-94, 124, 86], [-112, 106, 72], [-108, 86, 56],
].map(([h, front, back]) => new THREE.Vector3(h, front, back)), false, 'centripetal');
const WIDTH = [[120, 1], [116, 32], [102, 62], [70, 90], [26, 105], [-20, 108], [-60, 104], [-94, 96], [-112, 84]];

const _k = new THREE.Vector3();
function halfWidth(h) {
  let i = 0;
  while (i < WIDTH.length - 2 && h < WIDTH[i + 1][0]) i++;
  const [h0, w0] = WIDTH[i], [h1, w1] = WIDTH[i + 1];
  return mix(w0, w1, Math.min(1, (h0 - h) / (h0 - h1)));
}

// Point on the shell. a: angle from straight ahead — v: 0 (top) to 1 (inside the neck opening)
function shellPoint(a, v, out, lift = 0) {
  SHELL.getPoint(v, _k);
  const h = _k.x, c = Math.cos(a), s = Math.sin(a);
  const deep = c > 0 ? _k.y : _k.z;
  const k = Math.pow(Math.abs(c) ** 2.3 + Math.abs(s) ** 2.3, -1 / 2.3);
  return out.set(s * k * (halfWidth(h) + lift), h, -c * k * (deep + lift));
}
const rowAt = (h) => { // v of a height on the outside of the shell
  let lo = 0, hi = 0.88;
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (SHELL.getPoint(m, _k).x > h) lo = m; else hi = m; }
  return lo;
};

const onHead = geo => geo.rotateX(HEAD.tilt).translate(...place(HEAD.at));

const shellGeometry = () => onHead(grid(72, 64, (u, v, out) => shellPoint((0.5 - u) * Math.PI * 2, v, out), { closed: true }));

// The visor follows the shell, a little proud of it, and sinks in at its edge
const VISOR = { reach: 1.62, middle: 20, half: 44 };
function visorGeometry(grow, lift) {
  return onHead(grid(56, 20, (u, v, out) => {
    const t = u * 2 - 1, s = v * 2 - 1;
    const h = VISOR.middle - 6 * t * t - s * (VISOR.half + grow) * Math.pow(1 - Math.abs(t) ** 4, 0.5);
    const edge = Math.min(1, (1 - Math.max(Math.abs(t) ** 3, Math.abs(s) ** 3)) * 3);
    shellPoint(-t * (VISOR.reach + grow * 0.008), rowAt(h), out, mix(-3, lift, Math.sqrt(edge)));
  }));
}

function helmetPaint() {
  const W = 1024, H = 512, p = new THREE.Vector3();
  const colors = { white: [248, 248, 244], pink: [240, 20, 124], blue: [22, 110, 226], dark: [18, 19, 24] };
  return canvasTexture(W, H, (g) => {
    const img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = (0.5 - (x + 0.5) / W) * Math.PI * 2;
      shellPoint(a, (y + 0.5) / H, p);
      const side = Math.abs(p.x), back = p.z, h = p.y;
      let c = [...colors.white];
      const paint = (color, d) => { // d: distance inside the shape, for a soft edge
        const k = Math.min(1, Math.max(0, d / 1.6 + 0.5));
        for (let i = 0; i < 3; i++) c[i] = mix(c[i], colors[color][i], k);
      };
      // a wave along the side, from the chin up to the back
      const wave = -62 + 58 / (1 + Math.exp(-(back - 25) / 26));
      paint('pink', wave + 13 - h);
      paint('white', wave + 2 - h);
      paint('blue', wave - 4 - h);
      // double stripe over the top
      if (h > 0 || back > 0) {
        paint('blue', 34 - side);
        paint('white', 14 - side);
        paint('pink', 9 - side);
      }
      // air vents: chin and forehead
      if (back < 0) {
        paint('dark', Math.min(16 - Math.abs(side - 34), 7 - Math.abs(h + 78 - (side - 34) * 0.15)));
        paint('dark', Math.min(9 - Math.abs(side - 48), 5 - Math.abs(h - 84)));
      }
      paint('dark', -106 - h); // rubber rim
      img.data.set([...c, 255], (y * W + x) * 4);
    }
    g.putImageData(img, 0, 0);
  });
}

function helmetTrimGeometry() {
  const paint = (geo, hex) => {
    const g = finish(geo), c = new THREE.Color(hex);
    for (let i = 0; i < g.attributes.color.count; i++) g.attributes.color.setXYZ(i, c.r, c.g, c.b);
    return g;
  };
  // small wing at the back of the head
  const p = new THREE.Vector3();
  const wing = grid(30, 12, (u, v, out) => {
    const a = Math.PI - (u - 0.5) * 1.5, round = (v * 2 - 1);
    const fade = Math.pow(Math.max(0, 1 - Math.abs(u * 2 - 1) ** 2.5), 0.6);
    shellPoint(a, rowAt(62 - round * 13), p, mix(-3, 20, fade * Math.max(0, 1 - Math.abs(round + 0.25) ** 1.6)));
    out.copy(p);
  });
  const hinge = s => new THREE.CylinderGeometry(15, 17, 12, 28).rotateZ(-s * Math.PI / 2).translate(s * 109, 14, -2);
  return mergeGeometries([
    paint(visorGeometry(7, 3), 0x121318),
    paint(onHead(wing), 0x166ee2),
    ...[1, -1].map(s => paint(onHead(hinge(s)), PINK)),
  ]);
}

// ---------- Assembly ----------
const plastic = (name, color) => new THREE.MeshStandardMaterial({ name, color, roughness: 0.32, metalness: 0, envMapIntensity: 0.7, vertexColors: true });

// Meshes named "Spin…" are turned as wheels by models.js
export function buildMotorcycle() {
  const bike = new THREE.Group();
  const add = (name, geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    bike.add(m);
    return m;
  };
  add('Body', bikeGeometry(), plastic('Paint', BLUE));
  add('Rider', riderGeometry(), plastic('Green', GREEN));
  add('Helmet', shellGeometry(), new THREE.MeshStandardMaterial({ name: 'Helmet', map: helmetPaint(), roughness: 0.16, envMapIntensity: 0.9, side: THREE.DoubleSide }));
  add('Visor', visorGeometry(0, 7), new THREE.MeshStandardMaterial({ name: 'Visor', color: 0x0b0e16, roughness: 0.05, metalness: 0.6, envMapIntensity: 1.6 }));
  add('HelmetTrim', helmetTrimGeometry(), new THREE.MeshStandardMaterial({ name: 'HelmetTrim', roughness: 0.35, vertexColors: true }));
  const pink = plastic('Pink', PINK);
  add('SpinFront', wheelGeometry(FRONT), pink).position.copy(place(FRONT.at));
  add('SpinRear', wheelGeometry(REAR), pink).position.copy(place(REAR.at));
  return bike;
}
