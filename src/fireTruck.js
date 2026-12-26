// ============================================================
//  Fire truck — the kids' red toy fire engine, built in code
//  Modelled on photos of the toy (models/firecar/, local only).
//  Every big part is a side profile ([z, y] points) stretched across the
//  truck, then narrowed towards the roof and bowed at the front. Units are
//  world units: x = sideways, y = up, z = along the truck (nose at -z).
// ============================================================

import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, merge, tint } from './geo.js';
import { canvasTexture } from './sculpt.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const SILVER = 0xd4d8df, GLASS = 0x141822, BLACK = 0x101013;
const FRONT = -1.138, REAR = 0.99, AXLE = 0.36; // wheels, as in CAR_MODELS
const ROOF = 2.47, BELT = 1.42, RIM = 1.87;     // top of the cab, of the body, of the open box

// Half width at a height: cab, and the body a touch inside it
const cabHalf = y => 0.9 - (y - 0.7) * 0.124;
const bodyHalf = y => cabHalf(y) - 0.02;
// The front is curved seen from above: u = 0 in the middle, 1 at the corner
const bow = (u, z) => 0.15 * Math.abs(u) ** 2.4 * smoothstep(-z, 0.9, 1.6);
const crown = (u, y) => 0.04 * (1 - u * u) * smoothstep(y, 2.3, ROOF);

// Windscreen side of the cab, from the roof down
const FACE = [[-1.33, ROOF], [-1.4, 2.3], [-1.5, 2.03], [-1.597, 1.68], [-1.648, 1.325], [-1.675, 0.95], [-1.68, 0.45]];
const faceCurve = new THREE.CatmullRomCurve3(FACE.map(([z, y]) => new THREE.Vector3(0, y, z))).getPoints(40).map(p => [p.z, p.y]);
function faceZ(y) {
  const i = clamp(faceCurve.findIndex(p => p[1] <= y), 1, faceCurve.length - 1);
  const [a, b] = [faceCurve[i - 1], faceCurve[i]];
  return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1]));
}

// ---------- Shaping ----------
const white = geo => tint(geo, 0xffffff);
const sides = make => [make(1), make(-1)];
const smooth = (geo, angle = 0.5) => toCreasedNormals(geo, angle);

function eachPoint(geo, move) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...move(p.getX(i), p.getY(i), p.getZ(i)));
  return geo;
}

// The same part on the other side of the truck
function mirror(geo) {
  const g = (geo.index ? geo.toNonIndexed() : geo.clone()).scale(-1, 1, 1);
  for (const { array, itemSize: n } of Object.values(g.attributes)) {
    for (let i = 0; i < array.length; i += n * 3) { // turn the triangles to face outwards again
      for (let k = 0; k < n; k++) [array[i + k], array[i + n + k]] = [array[i + n + k], array[i + k]];
    }
  }
  return g;
}
const both = geo => [geo, mirror(geo)];

// Polygon with rounded corners, as a list of points
function rounded(points, r, closed = true) {
  const v = points.map(p => new THREE.Vector2(...p)), n = v.length, out = [];
  v.forEach((p, i) => {
    if (!closed && (i === 0 || i === n - 1)) { out.push(p); return; }
    const towards = q => p.clone().lerp(q, Math.min(0.45, r / p.distanceTo(q)));
    out.push(...new THREE.QuadraticBezierCurve(towards(v[(i + n - 1) % n]), p, towards(v[(i + 1) % n])).getPoints(6));
  });
  return out;
}

// Upper half circle over a wheel, from its nose side to its tail side (or back)
function arch(z, r, floor, back = false) {
  const a = Math.asin((floor - AXLE) / r), pts = [];
  for (let i = 0; i <= 28; i++) {
    const t = lerp(Math.PI - a, a, i / 28);
    pts.push([z + Math.cos(t) * r, AXLE + Math.sin(t) * r]);
  }
  return back ? pts.reverse() : pts;
}

// Side profile across the whole truck: half(y) = its half width there, front = curve of the nose
function across(points, half, { bevel = 0.06, front = bow } = {}) {
  const shape = new THREE.Shape(points.map(p => new THREE.Vector2(...p)));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 2 - bevel * 2, steps: 16, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4,
  }).translate(0, 0, bevel - 1).rotateY(-Math.PI / 2);
  return white(smooth(eachPoint(geo, (u, y, z) => [u * half(y), y + crown(u, y), z + front(u, z)])));
}

// Flat piece lying on the side of the truck
function onSide(points, half, out, depth) {
  const shape = new THREE.Shape(points.map(p => new THREE.Vector2(p.x, p.y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateY(-Math.PI / 2);
  return eachPoint(geo, (x, y, z) => [x + depth + half(y) + out, y, z]);
}

const tube = (points, r, closed) => new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3(points, closed, 'centripetal'), points.length * 4, r, 6, closed);
const sideTube = (points, r, closed = true) => tube(points.map(p => new THREE.Vector3(cabHalf(p.y), p.y, p.x)), r, closed);
const onFace = (x, y, out) => new THREE.Vector3(x, y, faceZ(y) + bow(x / cabHalf(y), faceZ(y)) - out);

// ---------- Body ----------
function cab() {
  return across([...faceCurve, ...arch(FRONT, 0.5, 0.45), [-0.3, 0.45], [-0.3, 1.52], [-0.374, 2.07], [-0.43, ROOF]], cabHalf);
}

// Body behind the cab; its top is the floor of the open box
function rearBody() {
  return across([[-0.5, 0.45], ...arch(REAR, 0.5, 0.45), [1.79, 0.45], [1.755, BELT], [-0.5, BELT]], bodyHalf, { bevel: 0.035 });
}

// One moulding all the way round: bumpers, wheel arches and running boards
function skirt() {
  const low = 0.31;
  const outline = [
    [-2.05, low], [-2.05, 0.37], [-1.9, 0.54], [-1.76, 0.66], [-1.64, 0.7],
    ...arch(FRONT, 0.58, 0.52).slice(5), ...arch(REAR, 0.58, 0.52).slice(0, -4),
    [1.62, 0.64], [2.02, 0.6], [2.05, 0.57], [2.05, low],
    ...arch(REAR, 0.45, low, true), ...arch(FRONT, 0.45, low, true),
  ];
  return across(outline, () => 1, { bevel: 0.04, front: (u, z) => 0.2 * Math.abs(u) ** 3 * smoothstep(-z, 1.6, 2.05) });
}

// Walls of the open box, and a bench along each of them
function openBox() {
  const wall = new THREE.Shape([[-0.7, 0.55], [0.7, 0.55], [0.7, -1.62], [-0.7, -1.62]].map(p => new THREE.Vector2(...p)));
  wall.holes.push(new THREE.Path([[-0.59, 0.5], [-0.59, -1.51], [0.59, -1.51], [0.59, 0.5]].map(p => new THREE.Vector2(...p))));
  const b = 0.015;
  const walls = new THREE.ExtrudeGeometry(wall, { depth: RIM - BELT, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 2 });
  return [
    white(smooth(walls.rotateX(-Math.PI / 2).translate(0, BELT - b, 0))),
    ...sides(s => white(box(0.24, 0.2, 1.95, 0.48 * s, BELT + 0.1, 0.55))),
  ];
}

// Two rows of beads down each side, silver in the gaps between them
const BEAD = 0.1, ROWS = [BELT + 0.115, BELT + 0.335];
const railHalf = y => 0.725 - (y - BELT) * 0.05;
function rails() {
  const beads = [];
  for (const y of ROWS) for (let i = 0; i < 20; i++) {
    beads.push(white(new THREE.CapsuleGeometry(0.033, 0.15, 4, 10).scale(1.15, 1, 1).translate(railHalf(y) + 0.012, y, 1.655 - i * BEAD)));
  }
  const board = [[-0.4, BELT], [1.7, BELT], [1.7, RIM - 0.02], [-0.4, RIM - 0.02]].map(p => new THREE.Vector2(...p));
  return [...beads, white(onSide(board, railHalf, -0.09, 0.09))].flatMap(both);
}
function railSilver() {
  return ROWS.flatMap((y) => {
    const strip = [[-0.26, y - 0.1], [1.6, y - 0.1], [1.6, y + 0.1], [-0.26, y + 0.1]];
    return both(tint(onSide(rounded(strip, 0.03), railHalf, 0, 0.012), SILVER));
  });
}

// ---------- Windows ----------
const WINDOW = rounded([[-0.63, 2.25], [-1.22, 2.25], [-1.33, 1.75], [-0.63, 1.75]], 0.05);
const DOOR = rounded([[-0.53, 1.02], [-0.53, 2.36], [-1.29, 2.36], [-1.45, 1.75], [-1.54, 0.98]], 0.06, false);
const SCREEN = rounded([[-0.57, 2.33], [0.57, 2.33], [0.65, 1.7], [-0.65, 1.7]], 0.05)
  .flatMap((p, i, all) => { // extra points on the long edges, to follow the curve of the nose
    const q = all[(i + 1) % all.length], n = Math.ceil(p.distanceTo(q) / 0.12);
    return Array.from({ length: n }, (_, k) => p.clone().lerp(q, k / n));
  });

function windscreen() {
  const geo = new THREE.PlaneGeometry(2, 1, 20, 14).rotateY(Math.PI); // faces the nose
  return eachPoint(geo, (u, v) => {
    const y = lerp(1.7, 2.33, v + 0.5);
    return onFace(u * lerp(0.65, 0.57, v + 0.5), y, 0.008).toArray();
  });
}

// ---------- Roof light and lamp ----------
const BEACON = { z: -0.94, y: ROOF + 0.03 };
function lightBar() {
  const { y, z } = BEACON;
  return [
    white(box(0.56, 0.05, 0.09, 0, y + 0.035, z)),
    white(new THREE.CylinderGeometry(0.095, 0.11, 0.07, 20).translate(0, y + 0.04, z)),
    ...sides(s => white(new THREE.CapsuleGeometry(0.035, 0.34, 4, 10).rotateX(Math.PI / 2).translate(0.28 * s, y + 0.045, z))),
    ...[-1, 1].flatMap(s => [-0.19, 0.19].map(d => white(new THREE.SphereGeometry(0.055, 12, 8).translate(0.28 * s, y + 0.05, z + d)))),
  ];
}
const beacon = () => white(new THREE.CapsuleGeometry(0.07, 0.1, 6, 18).translate(0, BEACON.y + 0.12, BEACON.z));

function lamp() { // the round one in the middle of the nose
  const y = 1.5, z = faceZ(y), tilt = -Math.PI / 2 + Math.atan((faceZ(y + 0.1) - faceZ(y - 0.1)) / 0.2);
  const disc = (r, h, color) => tint(new THREE.CylinderGeometry(r, r, h, 28).rotateX(tilt).translate(0, y, z), color);
  return [disc(0.125, 0.05, SILVER), disc(0.1, 0.06, BLACK), disc(0.072, 0.075, 0xffffff)];
}

// ---------- Writing ----------
function writing() {
  const map = canvasTexture(1024, 256, (g) => {
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 210px "Arial Black", "Segoe UI Black", Arial, sans-serif';
    g.fillText('FIRE', 300, 138, 560);
    g.font = '900 190px "Arial Black", "Segoe UI Black", Arial, sans-serif';
    g.fillText('180', 812, 138, 390);
  });
  // u0..u1: part of the picture
  const sticker = (w, h, u0, u1) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, lerp(u0, u1, uv.getX(i)));
    return geo;
  };
  const label = (s, w, h, y, z, half, u0, u1) => {
    const geo = sticker(w, h, u0, u1).rotateY(s * Math.PI / 2).translate(0, y, z);
    return eachPoint(geo, (x, py, pz) => [s * (half(py) + 0.006), py, pz]);
  };
  const labels = sides(s => merge([
    label(s, 0.72, 0.31, 1.12, 0.13, bodyHalf, 0, 0.586),
    label(s, 0.56, 0.35, 1.4, -1.0, cabHalf, 0.586, 1),
  ]));
  const back = eachPoint(sticker(0.62, 0.39, 0.586, 1), (x, y) => [x, y + 1.05, 1.776 - y * 0.036]); // the back leans in a little
  return new THREE.Mesh(merge([...labels, back]), new THREE.MeshStandardMaterial({ name: 'Writing', map, transparent: true, roughness: 0.4 }));
}

// ---------- Assembly ----------
const plastic = (name, options) => new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: 0.3, metalness: 0, envMapIntensity: 0.8, ...options });

export function buildFireTruck() {
  const truck = new THREE.Group();
  const add = (parts, mat) => truck.add(new THREE.Mesh(merge(parts), mat));
  add([
    cab(), rearBody(), skirt(), ...openBox(), ...rails(), ...lightBar(),
    ...both(white(sideTube(DOOR, 0.014, false))), ...both(white(sideTube(WINDOW, 0.03))),
    white(tube(SCREEN.map(p => onFace(p.x, p.y, 0)), 0.032, true)),
  ], plastic('Paint'));
  add([
    ...railSilver(), ...lamp(),
    tint(box(1.4, 0.4, REAR - FRONT + 0.8, 0, 0.53, (FRONT + REAR) / 2), 0x08080a),
    ...[FRONT, REAR].map(z => tint(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 10).rotateZ(Math.PI / 2).translate(0, AXLE, z), 0x08080a)),
  ], plastic('Trim', { roughness: 0.35 }));
  add([...both(tint(onSide(WINDOW, cabHalf, 0, 0.008), GLASS)), tint(windscreen(), GLASS)], plastic('Glass', { roughness: 0.08, envMapIntensity: 1.3 }));
  add([beacon()], plastic('Beacon', { color: 0xff1005, emissive: 0xff0800, emissiveIntensity: 1 }));
  truck.add(writing());
  truck.userData.ready = true; // already at its real size, standing on the road
  return truck;
}
