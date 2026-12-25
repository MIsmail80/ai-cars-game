// ============================================================
//  Maryam track — the orange and blue loop set, as a world
//  Built from the photos in models/Maryam_track: slotted blue rails, orange
//  curves with a tall outer wall, four loops on black stands, the GO! GO! gate,
//  the boosters, and the jump, on the wooden floor of a living room.
//  The circuit stands still and the car drives round it (see path.js).
// ============================================================

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { scene, renderer, registerGlow } from './scene.js';
import { roadState } from './road.js';
import { state } from './state.js';
import { buildCar } from './car.js';
import { getDayFactor } from './daynight.js';
import { hash } from './scenery.js';
import { tint, box, merge } from './geo.js';
import { TRACKS, trackWorld } from './tracks.js';

const world = trackWorld('maryam');
scene.add(world);

const { path } = TRACKS.find(t => t.id === 'maryam');
const FLOOR_Y = -1.3; // the wooden floor; a rail lying on it has its surface at 0
const HALF = 7.4;     // inside of the side walls
const OUT = 8.1;      // outside of their rims
const BLUE = 0x1487e6, ORANGE = 0xff6a10, BLACK = 0x1b1c20, RED = 0xe21f26, WHITE = 0xf6f6f4, YELLOW = 0xffcf1a, GREEN = 0x18b13c;

// ---------- Materials ----------
const plasticEnv = (() => { // soft studio reflections on the plastic
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return tex;
})();
const shiny = []; // reflections fade with the daylight
function plasticMat(options) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0, envMap: plasticEnv, ...options });
  shiny.push(mat);
  return mat;
}
const plastic = plasticMat({ vertexColors: true });
const furnitureMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  return tex;
}

// One rail piece seen from above, in greys that multiply the plastic colour
const RAIL = 24; // length of a rail piece = one texture repeat
function railMap(lanes) {
  return canvasTexture(512, 1024, (g, w, h) => {
    const X = x => w / 2 + (x / (HALF * 2)) * w;
    g.fillStyle = '#eeeeee';
    g.fillRect(0, 0, w, h);
    for (const side of [0, 1]) { // shade at the foot of the walls
      const grad = g.createLinearGradient(side ? w : 0, 0, side ? w - 46 : 46, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0.42)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(side ? w - 46 : 0, 0, 46, h);
    }
    for (const x of [-2.1, 2.1]) lanes(g, X(x), h);
    g.fillStyle = 'rgba(0,0,0,0.5)'; // the joint
    g.fillRect(0, 0, w, 6);
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.fillRect(0, 6, w, 5);
  });
}
// blue rails: rows of slots between the lanes
const slotMap = railMap((g, x, h) => {
  for (let i = 0; i < 4; i++) {
    const y = (i + 0.5) * h / 4;
    g.fillStyle = '#ffffff';
    g.beginPath(); g.roundRect(x - 15, y - 77, 30, 154, 15); g.fill();
    g.fillStyle = '#10151d';
    g.beginPath(); g.roundRect(x - 10, y - 72, 20, 144, 10); g.fill();
  }
});
// orange and black rails: a raised guide between the lanes
const ridgeMap = railMap((g, x, h) => {
  g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x - 11, 0, 22, h);
  g.fillStyle = '#ffffff'; g.fillRect(x - 6, 0, 12, h);
});

// In the dark the plastic glows a little, and its rims a lot
const railMats = Object.fromEntries(Object.entries({ blue: [BLUE, slotMap], orange: [ORANGE, ridgeMap], black: [0x303238, ridgeMap] })
  .map(([name, [color, map]]) => {
    const glow = { emissive: name === 'black' ? 0x6a7090 : color };
    return [name, {
      floor: registerGlow(plasticMat({ color, map, emissiveMap: map, roughness: 0.62, ...glow }), 0.3, 0.16),
      shell: registerGlow(plasticMat({ color, ...glow }), 0.16, 0.1),
      rim: registerGlow(plasticMat({ color, ...glow }), name === 'black' ? 0.8 : 1.7, 0.05),
    }];
  }));

function addMesh(geo, mat, { cast = true, receive = true, parent = world } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

// ---------- Strips swept along the road ----------
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _n = new THREE.Vector3();

// faces(d) → list of edges [x1, y1, x2, y2] in the plane across the road; seen
// along the road, the outside is on the left when going from point 1 to point 2
function sweep(from, to, faces, step = 1.5) {
  const rows = Math.max(1, Math.round((to - from) / step));
  const n = faces(from).length;
  const position = [], normal = [], uv = [], index = [];
  for (let i = 0; i <= rows; i++) {
    // stay inside this piece, so the last row does not read the next one
    const d = THREE.MathUtils.clamp(from + (i / rows) * (to - from), from + 1e-3, to - 1e-3);
    path.frame(d, _m);
    faces(d).forEach(([x1, y1, x2, y2], f) => {
      _n.set(y1 - y2, x2 - x1, 0).normalize().transformDirection(_m);
      for (const [x, y] of [[x1, y1], [x2, y2]]) {
        _v.set(x, y, 0).applyMatrix4(_m);
        position.push(_v.x, _v.y, _v.z);
        normal.push(_n.x, _n.y, _n.z);
        uv.push(x / (HALF * 2) + 0.5, d / RAIL);
      }
      if (i === rows) return;
      const a = (i * n + f) * 2, b = a + n * 2;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  return geo;
}

// ---------- Rails ----------
const WALL = 1;
const OUTER_WALL = 3.6; // added to the outside of the orange curves

function buildRail(p, from, to) {
  const mats = railMats[p.base ? 'black' : p.color ?? 'blue'];
  const heights = (d) => { // [left, right]
    if (p.type !== 'turn') return [WALL, WALL];
    const tall = WALL + THREE.MathUtils.smoothstep(path.bend(d), 0, 1) * OUTER_WALL;
    return p.degrees > 0 ? [WALL, tall] : [tall, WALL];
  };
  addMesh(sweep(from, to, () => [[-HALF, 0, HALF, 0]]), mats.floor);
  addMesh(sweep(from, to, (d) => {
    const [l, r] = heights(d);
    return [
      [HALF, 0, HALF, r], [OUT, r - 0.4, 7.8, r - 0.4], [7.8, r - 0.4, 7.8, -0.5],
      [7.8, -0.5, -7.8, -0.5],
      [-7.8, -0.5, -7.8, l - 0.4], [-7.8, l - 0.4, -OUT, l - 0.4], [-HALF, l, -HALF, 0],
    ];
  }), mats.shell);
  addMesh(sweep(from, to, (d) => {
    const [l, r] = heights(d);
    return [
      [HALF, r, OUT, r], [OUT, r, OUT, r - 0.4],
      [-OUT, l - 0.4, -OUT, l], [-OUT, l, -HALF, l],
    ];
  }), mats.rim, { cast: false });
}

// A stand: fills the space between the rail and the floor
function buildStand(from, to, width = 6.6) {
  const faces = (d) => {
    path.frame(d, _m);
    const drop = -0.5 - (_m.elements[13] - FLOOR_Y); // straight down, in world units
    return [drop];
  };
  // the sides hang straight down, so they are swept by hand
  const position = [], index = [];
  const rows = Math.max(1, Math.round((to - from) / 1.5));
  for (let i = 0; i <= rows; i++) {
    faces(from + (i / rows) * (to - from));
    for (const x of [-width, width]) {
      _v.set(x, -0.45, 0).applyMatrix4(_m);
      position.push(_v.x, _v.y, _v.z, _v.x, FLOOR_Y, _v.z);
    }
    if (i === rows) continue;
    const a = i * 4, b = a + 4;
    index.push(a, a + 1, b, a + 1, b + 1, b, a + 2, b + 2, a + 3, a + 3, b + 2, b + 3);
  }
  const e = rows * 4;
  index.push(0, 2, 1, 1, 2, 3, e, e + 1, e + 2, e + 1, e + 3, e + 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setIndex(index);
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  addMesh(tint(flat, BLACK), standMat);
}
const standMat = plasticMat({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide });

// ---------- Things placed along the road ----------
const props = []; // merged into one mesh at the end
const boosters = [];

// Matrix of a spot on the floor beside the road: x to the right, facing back down the road
function spot(d, x, y = FLOOR_Y) {
  path.point(d, _v);
  const m = new THREE.Matrix4().makeRotationY(path.yaw(d));
  m.setPosition(_v.x, 0, _v.z);
  return m.multiply(new THREE.Matrix4().makeTranslation(x, y, 0));
}
const put = (parts, matrix) => { for (const g of parts) props.push(g.applyMatrix4(matrix)); };
const cylinder = (r1, r2, h, x, y, z, n = 16) => new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z);

// Clear floor: no low road within r of the point
const _q = new THREE.Vector3();
function isClear(x, z, r) {
  for (let d = 0; d < path.lap; d += 4) {
    path.point(d, _q);
    if (_q.y < 30 && Math.hypot(_q.x - x, _q.z - z) < r + OUT) return false;
  }
  return true;
}

// ---------- Printed boards ----------
function carArt(g, x, y, s, color) { // side view of a toy car
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-100, 10);
  g.quadraticCurveTo(-98, -16, -58, -20);
  g.quadraticCurveTo(-28, -52, 14, -52);
  g.quadraticCurveTo(52, -50, 74, -22);
  g.quadraticCurveTo(102, -18, 100, 10);
  g.closePath();
  g.fill();
  g.fillStyle = '#10141c';
  g.beginPath(); g.moveTo(-44, -20); g.quadraticCurveTo(-22, -44, 6, -44); g.lineTo(8, -20); g.fill();
  g.beginPath(); g.moveTo(15, -20); g.lineTo(15, -44); g.quadraticCurveTo(42, -42, 58, -20); g.fill();
  for (const wx of [-58, 58]) {
    g.fillStyle = '#0c0d10'; g.beginPath(); g.arc(wx, 12, 20, 0, 7); g.fill();
    g.fillStyle = '#d8dce4'; g.beginPath(); g.arc(wx, 12, 11, 0, 7); g.fill();
  }
  g.restore();
}
const FONT = '"Segoe UI Black", "Arial Black", "Segoe UI", Tahoma, sans-serif';
const POSTERS = [['SPORT', '#ffcf1a', '#e21f26'], ['TURBO', '#1590e8', '#ffcf1a'], ['LOOP!', '#ff6a10', '#1590e8'], ['مريم 11', '#b03adf', '#ff6fb5']];
const posterMap = canvasTexture(1024, 384, (g) => {
  POSTERS.forEach(([text, bg, color], i) => {
    g.save();
    g.translate(i * 256, 0);
    g.beginPath(); g.rect(0, 0, 256, 384); g.clip();
    g.fillStyle = '#121318'; g.fillRect(0, 0, 256, 384);
    g.fillStyle = bg; g.fillRect(14, 14, 228, 356);
    g.fillStyle = 'rgba(255,255,255,0.28)'; // speed rays
    for (let k = 0; k < 9; k++) {
      const a = k * 0.7;
      g.beginPath(); g.moveTo(128, 180);
      g.lineTo(128 + Math.cos(a) * 400, 180 + Math.sin(a) * 400);
      g.lineTo(128 + Math.cos(a + 0.3) * 400, 180 + Math.sin(a + 0.3) * 400);
      g.fill();
    }
    g.fillStyle = '#121318'; g.fillRect(0, 0, 256, 14); g.fillRect(0, 370, 256, 14); g.fillRect(0, 0, 14, 384); g.fillRect(242, 0, 14, 384);
    carArt(g, 128, 200, 1.02, color);
    g.fillStyle = '#121318'; g.fillRect(14, 280, 228, 70);
    g.fillStyle = '#ffffff'; g.font = `900 50px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 316, 210);
    g.restore();
  });
});
const gateMap = canvasTexture(1024, 300, (g, w, h) => {
  g.fillStyle = '#15161b'; g.fillRect(0, 0, w, h);
  g.save();
  g.beginPath(); g.rect(18, 18, w - 36, h - 36); g.clip();
  g.fillStyle = '#ffcf1a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ff6a10';
  g.beginPath(); g.moveTo(0, h); g.quadraticCurveTo(w * 0.5, h * 0.45, w, h * 0.7); g.lineTo(w, h); g.fill();
  for (let y = 0; y < 8; y++) for (let x = 0; x < 9 - y * 0.6; x++) { // chequered corner
    g.fillStyle = (x + y) % 2 ? '#ffffff' : '#15161b';
    g.fillRect(18 + x * 26 - y * 6, 18 + y * 34, 26, 34);
  }
  g.restore();
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.lineJoin = 'round';
  g.lineWidth = 16;
  g.strokeStyle = '#15161b';
  g.font = `italic 900 138px ${FONT}`;
  g.strokeText('GO! GO!', w * 0.64, h * 0.36, 620);
  g.fillStyle = '#ffffff'; g.fillText('GO! GO!', w * 0.64, h * 0.36, 620);
  g.lineWidth = 12;
  g.font = `900 74px ${FONT}`;
  g.strokeText('تراك مريم  MARYAM TRACK', w * 0.53, h * 0.77, 880);
  g.fillStyle = '#ffffff'; g.fillText('تراك مريم  MARYAM TRACK', w * 0.53, h * 0.77, 880);
});
const checkMap = canvasTexture(256, 256, (g) => {
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
    g.fillStyle = (x + y) % 2 ? '#ffffff' : '#141519';
    g.fillRect(x * 43, y * 43, 43, 43);
  }
});
const printed = (map, extra) => registerGlow(new THREE.MeshStandardMaterial({
  map, emissiveMap: map, emissive: 0xffffff, roughness: 0.45, ...extra,
}), 0.55, 0.12);
const posterMat = printed(posterMap), gateMat = printed(gateMap), checkMat = printed(checkMap, { side: THREE.DoubleSide });

const posterGeo = POSTERS.map((_, i) => {
  const g = new THREE.PlaneGeometry(5.2, 7.8).translate(0, 0, 0.32);
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) + i) / POSTERS.length);
  return g;
});
const posters = [], flags = [];

// ---------- Building the circuit ----------
function connectors(from, to) { // clips where two rail pieces meet
  const n = Math.max(1, Math.round((to - from) / RAIL));
  for (let i = 0; i <= n; i++) {
    const d = THREE.MathUtils.clamp(from + (i / n) * (to - from), from + 0.8, to - 0.8);
    path.frame(d, _m);
    for (const s of [-1, 1]) {
      const p = path.piece(d);
      put([tint(box(1.1, 0.7, 2.4, s * 8.2, -0.15, 0), p.color === 'orange' ? ORANGE : BLUE),
        tint(cylinder(0.62, 0.62, 1.2, s * 8.7, -0.35, 0), p.color === 'orange' ? ORANGE : BLUE)], _m);
    }
  }
}

function buildLoop(p) {
  const LOW = p.radius * 0.3;
  let up = p.start;
  while (path.point(up, _q).y < LOW) up += 0.5;
  let down = p.end;
  while (path.point(down, _q).y < LOW) down -= 0.5;
  buildStand(p.start + 1, up);
  buildStand(down, p.end - 1);

  // the black plates that hold each loop upright, on its free side
  for (const [d, side] of [[up, -1], [down, 1]]) {
    path.point(d, _q);
    const z = _q.z, x = _q.x + side * 9.4;
    put([
      tint(box(0.9, LOW + 6, 9, 0, (LOW + 6) / 2, 0), BLACK),
      tint(box(9, 0.8, 11, side * 4, 0.4, 0), BLACK),
    ], new THREE.Matrix4().makeTranslation(x, FLOOR_Y, z));
  }
  // base plate under both ends
  path.point(p.start, _q);
  const [x0, z0] = [_q.x, _q.z];
  path.point(p.end, _q);
  const depth = Math.abs(_q.z - z0) + 18;
  put([tint(box(Math.abs(_q.x - x0) + 18, 0.5, depth), BLACK)],
    new THREE.Matrix4().makeTranslation((x0 + _q.x) / 2, FLOOR_Y + 0.25, (z0 + _q.z) / 2));
}

function buildGate(d) {
  const at = spot(d, 0);
  const parts = [];
  for (const s of [-1, 1]) {
    parts.push(tint(cylinder(0.42, 0.5, 17, s * 10, 8.5, 0), BLACK), tint(cylinder(1.5, 1.8, 0.8, s * 10, 0.4, 0), BLACK));
    parts.push(tint(cylinder(0.26, 0.26, 12, 0, 6, 0).rotateZ(-s * 0.5).translate(s * 10, 12.5, 0), BLACK));
  }
  parts.push(tint(box(22.4, 7, 0.7, 0, 16, 0), BLACK));
  put(parts, at);
  for (const back of [0, Math.PI]) {
    addMesh(new THREE.PlaneGeometry(21.6, 6.4).translate(0, 16, 0.4).rotateY(back).applyMatrix4(at), gateMat, { cast: false });
  }
  for (const s of [-1, 1]) { // waving chequered flags
    const g = new THREE.PlaneGeometry(6.4, 5, 12, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 1.3) * 0.45);
    g.rotateZ(-s * 0.35).translate(s * 18.2, 19.2, 0);
    flags.push(g.applyMatrix4(at));
  }
}

function buildBooster(d) {
  boosters.push(d);
  const at = spot(d, 0);
  const parts = [];
  for (const s of [-1, 1]) {
    parts.push(tint(new THREE.CylinderGeometry(1.5, 2.9, 12, 4, 1).rotateY(Math.PI / 4).scale(0.8, 1, 1.5).translate(s * 10.4, 6, 0), BLUE));
    for (const y of [3, 6, 9]) parts.push(tint(box(0.5, 0.5, 5.4, s * 12.2, y, 0), 0x0f6fc4));
  }
  parts.push(
    tint(box(25, 7, 10, 0, 14.6, 0), BLUE),
    tint(box(26, 0.8, 11, 0, 11.4, 0), 0x0f6fc4),
    tint(box(11, 4.6, 0.4, -4, 14.8, 5.1), 0x0f6fc4), // battery lid
    tint(cylinder(6, 6, 4, 0, 0, 0, 40).rotateX(Math.PI / 2).translate(0, 21, 0), BLUE),
    tint(cylinder(5, 5, 4.3, 0, 0, 0, 40).rotateX(Math.PI / 2).translate(0, 21, 0), 0x0f6fc4),
    ...[-10.6, 4.6, 10.6].map(x => tint(cylinder(0.7, 0.7, 0.6, 0, 0, 0).rotateX(Math.PI / 2).translate(x, 14.6, 5.1), BLACK)),
  );
  for (let ring = 0; ring < 3; ring++) { // the dotted speaker disc
    const n = ring ? ring * 6 : 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      parts.push(tint(cylinder(0.36, 0.36, 4.6, 0, 0, 0, 8).rotateX(Math.PI / 2).translate(Math.cos(a) * ring * 1.8, 21 + Math.sin(a) * ring * 1.8, 0), BLUE));
    }
  }
  put(parts, at);

  // glowing arrows on the road, before and under the arch
  for (let i = 0; i < 4; i++) {
    const shape = new THREE.Shape([[-3.4, -1.6], [0, 0.6], [3.4, -1.6], [3.4, 0.2], [0, 2.4], [-3.4, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)));
    path.frame(d - 20 + i * 6, _m);
    addMesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, 0.06, 0).applyMatrix4(_m), arrowMat, { cast: false });
  }
}
const arrowMat = registerGlow(new THREE.MeshBasicMaterial({ color: 0xffe14a }), 2, 0.95);

function buildSign(d, side, i) {
  const at = spot(d, side * 11.5);
  put([
    tint(cylinder(0.4, 0.5, 16, 0, 8, 0), BLACK), tint(cylinder(1.5, 1.8, 0.8, 0, 0.4, 0), BLACK),
    tint(box(5.8, 8.4, 0.6, side * 3.2, 12, 0), BLACK),
  ], at);
  posters.push(posterGeo[i % POSTERS.length].clone().translate(side * 3.2, 12, 0).applyMatrix4(at));
}

const toyCone = () => [
  tint(box(6, 0.7, 6, 0, 0.35, 0), BLACK),
  tint(new THREE.CylinderGeometry(0.6, 2.1, 7, 20).translate(0, 4.2, 0), RED),
  tint(new THREE.CylinderGeometry(1.12, 1.6, 2, 20).translate(0, 4.4, 0), WHITE),
  tint(new THREE.CylinderGeometry(0.62, 0.72, 0.9, 20).translate(0, 7.4, 0), BLACK),
];

// Toy cars from the box, parked on the floor
const CAR_PAINT = [YELLOW, BLUE, RED, GREEN, 0xf4f4f4];
function parkCar(matrix, i, scale = 1.35) {
  const car = buildCar('sports', CAR_PAINT[i % CAR_PAINT.length]);
  car.applyMatrix4(matrix.multiply(new THREE.Matrix4().makeScale(scale, scale, scale)));
  world.add(car);
}

let signs = 0;
for (const p of path.pieces) {
  if (p.type === 'jump') {
    for (const [from, to] of [[p.start, p.gapFrom], [p.gapTo, p.end]]) {
      buildRail(p, from, to);
      buildStand(from + 1, to - 0.3);
    }
    for (const d of [p.gapFrom, p.gapTo]) { // the lips
      path.frame(d, _m);
      put([tint(box(15.6, 0.62, 0.5, 0, -0.28, 0), ORANGE)], _m);
    }
    // a row of cars to fly over
    for (let i = 0; i < 5; i++) {
      const d = p.gapFrom + 11 + i * ((p.gapTo - p.gapFrom - 22) / 4);
      parkCar(spot(d, 0).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)), i, 1.7);
    }
    continue;
  }
  buildRail(p, p.start, p.end);
  if (p.type === 'loop') buildLoop(p);
  else if (p.type === 'wave') buildStand(p.start + 1, p.end - 1);
  else connectors(p.start, p.end);
  if (p.gate) buildGate(p.start + p.gate);
  if (p.booster) buildBooster(p.start + p.booster);
  if (p.type === 'straight' && !p.base) {
    for (let d = p.start + 14; d < p.end - 8; d += 46) {
      if (p.gate && Math.abs(d - p.start - p.gate) < 16) continue;
      if (p.booster && Math.abs(d - p.start - p.booster) < 18) continue;
      buildSign(d, signs % 2 ? 1 : -1, signs++);
    }
  }
}

// Cones and cars scattered beside the road
for (let i = 0; i < 60; i++) {
  const d = (i / 60) * path.lap + hash(i, 3) * 20;
  if (path.piece(d).type === 'loop') continue;
  const side = hash(i, 5) < 0.5 ? -1 : 1;
  const at = spot(d, side * (20 + hash(i, 7) * 16));
  _q.setFromMatrixPosition(at);
  if (!isClear(_q.x, _q.z, 7)) continue;
  at.multiply(new THREE.Matrix4().makeRotationY(hash(i, 9) * 6.28));
  if (i % 3) put(toyCone(), at);
  else parkCar(at, i / 3);
}

// ---------- The room ----------
const ROOM = { x0: -400, x1: 210, z0: -750, z1: 230, h: 250 };
const roomX = (ROOM.x0 + ROOM.x1) / 2, roomZ = (ROOM.z0 + ROOM.z1) / 2;
const roomW = ROOM.x1 - ROOM.x0, roomL = ROOM.z1 - ROOM.z0;

const PLANK = 26, PLANKS = 8; // boards across one texture repeat
const woodMap = canvasTexture(1024, 1024, (g, w, h) => {
  const board = w / PLANKS;
  for (let b = 0; b < PLANKS; b++) {
    for (const [from, len] of [[0, 0.5], [0.5, 0.5]]) {
      const seam = (from + (b % 3) * 0.17) * h;
      g.save();
      g.beginPath(); g.rect(b * board, 0, board, h); g.clip();
      const k = hash(b, from * 10 + 1);
      for (const wrap of [0, -h]) {
        g.fillStyle = `hsl(${27 + k * 5}, ${42 + k * 10}%, ${57 + hash(b, from + 4) * 9}%)`;
        g.fillRect(b * board, seam + wrap, board, len * h);
        g.lineWidth = 1.4;
        for (let i = 0; i < 26; i++) { // grain
          const x = (b + hash(i, b + from)) * board, bend = (hash(i, b + 7) - 0.5) * 14;
          g.strokeStyle = `rgba(92,52,22,${0.08 + hash(i, b + 9) * 0.2})`;
          g.beginPath(); g.moveTo(x, seam + wrap);
          g.bezierCurveTo(x + bend, seam + wrap + len * h * 0.3, x - bend, seam + wrap + len * h * 0.7, x, seam + wrap + len * h);
          g.stroke();
        }
        g.fillStyle = 'rgba(60,32,12,0.55)';
        g.fillRect(b * board, seam + wrap, board, 3);
      }
      g.restore();
    }
    g.fillStyle = 'rgba(60,32,12,0.5)';
    g.fillRect(b * board, 0, 2.5, h);
  }
});
woodMap.repeat.set(roomW / (PLANK * PLANKS), roomL / (PLANK * PLANKS));
addMesh(new THREE.PlaneGeometry(roomW, roomL).rotateX(-Math.PI / 2).translate(roomX, FLOOR_Y, roomZ),
  new THREE.MeshStandardMaterial({ map: woodMap, roughness: 0.55 }), { cast: false });

// Rug with stars in the middle of the circuit
const RUG = [150, 250];
const rugMap = canvasTexture(600, 1000, (g, w, h) => {
  const star = (x, y, r, c) => {
    g.fillStyle = c;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2, k = i % 2 ? r * 0.45 : r;
      g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    g.fill();
  };
  for (const [inset, c] of [[0, '#f3b6cf'], [26, '#fbf3e6'], [46, '#8fd0e8'], [58, '#fbf3e6']]) {
    g.fillStyle = c; g.beginPath(); g.roundRect(inset, inset, w - inset * 2, h - inset * 2, 40); g.fill();
  }
  const colors = ['#f3b6cf', '#8fd0e8', '#ffd98a', '#c9b3ea', '#a9dcb4'];
  for (let y = 0; y < 7; y++) for (let x = 0; x < 4; x++) star(130 + x * 114 + (y % 2 ? 25 : -5), 130 + y * 124, 32, colors[(x + y * 2) % 5]);
  for (let i = 0; i < 30000; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.18)' : 'rgba(90,60,40,0.1)';
    g.fillRect(hash(i, 1) * w, hash(i, 2) * h, 3, 3);
  }
});
addMesh(new THREE.PlaneGeometry(...RUG).rotateX(-Math.PI / 2).translate(-115, FLOOR_Y + 0.15, -420),
  new THREE.MeshStandardMaterial({ map: rugMap, roughness: 1, alphaTest: 0.5 }), { cast: false });

// Walls, skirting, and tall windows
const furniture = [];
const furnish = (parts, x, z, rot = 0) => {
  const m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, FLOOR_Y, z);
  for (const g of parts) furniture.push(g.applyMatrix4(m));
};
const windowMat = registerGlow(new THREE.MeshBasicMaterial({
  map: canvasTexture(256, 512, (g, w, h) => { // garden behind the glass
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#bfe0f7'); grad.addColorStop(0.62, '#f3fbff'); grad.addColorStop(0.66, '#bcd8a0'); grad.addColorStop(1, '#8fbb74');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(${90 + hash(i, 1) * 50},${150 + hash(i, 2) * 40},90,0.6)`;
      g.beginPath(); g.arc(hash(i, 3) * w, h * 0.62 + hash(i, 4) * 40, 18 + hash(i, 5) * 26, 0, 7); g.fill();
    }
  }),
}), 0.1, 1.15);

const wallTone = 0xf0e6d8;
for (const [w, x, z, rot, windows] of [
  [roomW, roomX, ROOM.z0, 0, [-150, 60, 200]],
  [roomW, roomX, ROOM.z1, Math.PI, []],
  [roomL, ROOM.x0, roomZ, Math.PI / 2, [-300, 330]],
  [roomL, ROOM.x1, roomZ, -Math.PI / 2, [-40]],
]) {
  furnish([
    tint(new THREE.PlaneGeometry(w, ROOM.h).translate(0, ROOM.h / 2, 0), wallTone),
    tint(box(w, 16, 3, 0, 8, 1.5), 0xffffff),
  ], x, z, rot);
  const m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, FLOOR_Y, z);
  for (const wx of windows) {
    addMesh(new THREE.PlaneGeometry(96, 150).translate(wx, 125, 1).applyMatrix4(m), windowMat, { cast: false, receive: false });
    furnish([
      ...[-49, 0, 49].map(o => tint(box(5, 156, 5, wx + o, 125, 2), 0xffffff)),
      ...[47, 150, 203].map(y => tint(box(106, 5, 5, wx, y, 2), 0xffffff)),
      tint(box(170, 3, 3, wx, 222, 9), 0xb98a52),
      ...[-1, 1].flatMap(s => Array.from({ length: 6 }, (_, i) => // curtain folds
        tint(cylinder(4, 4.6, 214, wx + s * (54 + i * 6.4), 112, 8 + (i % 2) * 2.5, 8), i % 2 ? 0xf6d5de : 0xeec2cf))),
    ], x, z, rot);
  }
}

// Furniture, larger than life
const cushion = (w, h, d, x, y, z, color) => tint(new THREE.SphereGeometry(0.5, 20, 12).scale(w, h, d).translate(x, y, z), color);
furnish([ // sofa
  tint(box(250, 34, 90, 0, 31, 45), 0xe7dccb), tint(box(250, 74, 26, 0, 74, 13), 0xddd0bc),
  ...[-1, 1].map(s => tint(box(26, 62, 92, s * 126, 45, 46), 0xd9cbb6)),
  ...[-1, 1].map(s => tint(box(108, 16, 70, s * 56, 55, 54), 0xf1e8da)),
  ...[-1, 1].flatMap(s => [18, 76].map(z => tint(cylinder(4, 3, 16, s * 116, 7, z), 0x8a5a30))),
  cushion(46, 44, 20, -84, 82, 38, 0xff9ec2), cushion(46, 44, 20, 84, 82, 38, 0x6cc3ea), cushion(42, 40, 20, 40, 80, 40, 0xffc94f),
], ROOM.x0 + 4, -330, Math.PI / 2);

const books = [];
for (let shelf = 0; shelf < 4; shelf++) {
  for (let i = 0; i < 17; i++) {
    const h = 24 + hash(i, shelf) * 14;
    if (hash(i, shelf + 20) < 0.14) continue;
    books.push(tint(box(7.2, h, 22, -72 + i * 9, 13 + shelf * 48 + h / 2, 16), [RED, BLUE, YELLOW, GREEN, 0xb03adf, 0xff8fb8, 0xf4f4f4, 0x2a3f6e][Math.floor(hash(i, shelf + 40) * 8)]));
  }
}
furnish([ // bookcase
  tint(box(176, 206, 4, 0, 103, 2), 0xc9a273), ...[-88, 88].map(x => tint(box(6, 206, 36, x, 103, 18), 0xb98a58)),
  ...[4, 11, 59, 107, 155, 204].map(y => tint(box(176, 4, 36, 0, y, 18), 0xb98a58)), ...books,
], ROOM.x1 - 2, -400, -Math.PI / 2);

function plant(s = 1) {
  const parts = [tint(cylinder(17, 12, 30, 0, 15, 0, 24), 0xffffff), tint(cylinder(15.5, 15.5, 1, 0, 30, 0, 24), 0x5a4030)];
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, tall = 44 + hash(i, 2) * 46, lean = 0.25 + hash(i, 3) * 0.6;
    parts.push(tint(new THREE.SphereGeometry(1, 10, 8).scale(8, tall / 2, 1.2).translate(0, tall / 2, 0).rotateX(lean).rotateY(a).translate(0, 30, 0), i % 2 ? 0x3f9a4c : 0x2f7d42));
  }
  return parts.map(g => g.scale(s, s, s));
}
furnish(plant(1.5), -350, -690);
furnish(plant(1.3), 165, -690);
furnish(plant(1.4), -345, -140);
furnish(plant(1.2), 160, 180);
furnish([ // drawers under the south wall
  tint(box(240, 62, 54, 0, 38, 27), 0xc89a66), ...[-1, 0, 1].flatMap(i => [
    tint(box(74, 50, 2, i * 78, 38, 55), 0xf5ede2), tint(cylinder(2.4, 2.4, 4, 0, 0, 0).rotateX(Math.PI / 2).translate(i * 78, 46, 57), 0x8a5a30)]),
  ...[-1, 1].map(s => tint(box(8, 8, 40, s * 108, 4, 27), 0x8a5a30)),
], roomX, ROOM.z1 - 2, Math.PI);

// ---------- Toys inside the circuit ----------
furnish((() => { // teddy bear
  const fur = 0xb9834f, light = 0xe9cda6, dark = 0x2a1a12;
  const ball = (x, y, z, sx, sy, sz, c) => tint(new THREE.SphereGeometry(1, 24, 18).scale(sx, sy, sz).translate(x, y, z), c);
  return [
    ball(0, 23, 0, 20, 23, 17, fur), ball(0, 22, 6, 14, 17, 13, light), ball(0, 57, 2, 17, 15.5, 15, fur),
    ball(0, 52.5, 14, 7.5, 6, 6, light), ball(0, 55.5, 19.4, 2.6, 1.9, 1.6, dark),
    ...[-1, 1].flatMap(s => [
      ball(s * 13, 70, 0, 6.2, 6.2, 3.6, fur), ball(s * 13, 70, 2.6, 3.8, 3.8, 1.8, light),
      ball(s * 6.4, 60, 15.6, 1.9, 2.3, 1.3, dark), ball(s * 22, 33, 5, 6.5, 14, 6.5, fur),
      ball(s * 14, 8, 20, 8, 8, 17, fur), ball(s * 14, 8.4, 36, 6.4, 6.4, 2, light),
      tint(new THREE.ConeGeometry(4.6, 9, 14).rotateZ(s * Math.PI / 2).translate(s * 5, 40.5, 16.5), 0xff5f9e), // bow
    ]),
    ball(0, 40.5, 17, 2.4, 2.4, 2, 0xe0357c),
  ];
})(), -110, -395, 0.55);

// The black carry case, with its rainbow name badge
{
  const at = new THREE.Matrix4().makeRotationY(0.7).setPosition(-70, FLOOR_Y, -190);
  put([
    tint(cylinder(27, 27, 12, 0, 0, 0, 56).rotateX(Math.PI / 2).translate(0, 27, 0), BLACK),
    ...[-6, 6].map(z => tint(new THREE.TorusGeometry(27, 0.7, 8, 56).translate(0, 27, z), 0x4a4c55)),
    ...[-3.4, 3.4].map(z => tint(new THREE.TorusGeometry(10, 1.3, 10, 30, Math.PI).translate(0, 52, z), 0x26272d)),
  ], at);
  const badge = canvasTexture(512, 256, (g, w) => {
    ['#e8322e', '#ff8a1f', '#ffd21a', '#2fb457', '#2a8ce8', '#9a45d8'].forEach((c, i) => {
      g.strokeStyle = c; g.lineWidth = 12;
      g.beginPath(); g.arc(w / 2, 142, 122 - i * 12, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    });
    g.fillStyle = '#ffffff'; g.font = `900 104px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('MARYAM', w / 2, 178, 480);
  });
  addMesh(new THREE.PlaneGeometry(36, 18).translate(0, 26, 6.2).applyMatrix4(at),
    registerGlow(new THREE.MeshStandardMaterial({ map: badge, emissiveMap: badge, emissive: 0xffffff, transparent: true, roughness: 0.5 }), 0.6, 0.15), { cast: false });
}

// Letter blocks spelling her name beside the start
{
  const LETTERS = ['M', 'A', 'R', 'Y', 'A', 'M'], colors = ['#e21f26', '#1487e6', '#ffb400', '#18b13c', '#b03adf', '#ff6a10'];
  const map = canvasTexture(1536, 256, (g) => LETTERS.forEach((c, i) => {
    g.fillStyle = '#f4dcb4'; g.fillRect(i * 256, 0, 256, 256);
    g.strokeStyle = colors[i]; g.lineWidth = 22; g.strokeRect(i * 256 + 11, 11, 234, 234);
    g.fillStyle = colors[i]; g.font = `900 180px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(c, i * 256 + 128, 136);
  }));
  const blocks = LETTERS.map((_, i) => {
    const g = new THREE.BoxGeometry(11, 11, 11).rotateY((hash(i, 8) - 0.5) * 0.5).translate(-92 + i * 12.6, 5.5, i % 2 * 2);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) + i) / 6);
    return g;
  });
  const at = new THREE.Matrix4().makeRotationY(0.25).setPosition(0, FLOOR_Y, -128);
  addMesh(merge(blocks).applyMatrix4(at), registerGlow(new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, roughness: 0.6 }), 0.25, 0));
}

addMesh(merge(props), plastic);
addMesh(merge(furniture), furnitureMat);
addMesh(merge(posters), posterMat);
addMesh(merge(flags), checkMat);

// The circuit never moves: its matrices are worked out once
world.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });

// ---------- Boosters: a refill and a short burst, like the motor on the toy ----------
const BURST = 0.8; // seconds
export function passBoosters(move) {
  if (!world.visible) return;
  const lapsAt = (d, b) => Math.floor((d - b) / path.lap);
  if (!boosters.some(b => lapsAt(roadState.distance, b) > lapsAt(roadState.distance - move, b))) return;
  state.nitro = state.nitroMax;
  state.nitroTouch = Math.max(state.nitroTouch, BURST);
}

// ---------- Per-frame ----------
export function updateMaryamTrack() {
  if (!world.visible) return;
  const shine = 0.12 + getDayFactor() * 0.36;
  for (const m of shiny) m.envMapIntensity = shine;
}

updateMaryamTrack();
