// ============================================================
//  Car factory — low-poly sedan / truck / sports traffic cars
//  All geometry and materials are shared between instances.
// ============================================================

import * as THREE from 'three';
import { envMap } from './scene.js';
import { tint, box, merge, profile } from './geo.js';

// ---------- Shared materials ----------
const partsMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.6, envMap, envMapIntensity: 0.5 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x0c1424, metalness: 0.9, roughness: 0.08, envMap, envMapIntensity: 1.3 });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff1428).multiplyScalar(1.3) });
const brakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a30).multiplyScalar(4.5) });
const signalMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff9a00).multiplyScalar(4) });

const paintMats = new Map();
export function paintMaterial(hex) {
  if (!paintMats.has(hex)) {
    paintMats.set(hex, new THREE.MeshStandardMaterial({ color: hex, metalness: 0.45, roughness: 0.3, envMap, envMapIntensity: 0.9 }));
  }
  return paintMats.get(hex);
}

const shadowMat = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 8, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,0.75)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
})();
const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

// Soft contact shadow that grounds a car on the road
export function contactShadow(w, l) {
  const m = new THREE.Mesh(shadowGeo, shadowMat);
  m.scale.set(w * 1.5, 1, l * 1.3);
  m.position.y = 0.04;
  return m;
}

export function wheelGeometry(r, w) {
  const parts = [tint(new THREE.CylinderGeometry(r, r, w, 20).rotateZ(Math.PI / 2), 0x0c0c10)];
  parts.push(tint(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.03, 12).rotateZ(Math.PI / 2), 0x23232c));
  for (let i = 0; i < 3; i++) {
    parts.push(tint(box(w + 0.06, r * 1.16, r * 0.17).rotateX((i / 3) * Math.PI), 0xb9bdd0));
  }
  return merge(parts);
}
export { partsMat as wheelMat };

// ---------- Type definitions (front of the car faces -Z) ----------
const pair = (w, h, d, x, y, z) => [box(w, h, d, -x, y, z), box(w, h, d, x, y, z)];
const all = (geos, hex, boost) => geos.map(g => tint(g, hex, boost));

function define({ paint, glass, parts, glow, tail, signals, wheel, wheels, size }) {
  const strip = gs => merge(gs.map(g => tint(g, 0xffffff)));
  return {
    paint: strip(paint), glass: strip(glass), parts: merge(parts), glow: merge(glow), tail: strip(tail),
    signals: signals.map(s => strip([s])), wheel: wheelGeometry(...wheel), wheels, size,
  };
}

const TYPES = {
  sedan: define({
    paint: [
      profile([[-2.15, 0.34], [-2.2, 0.62], [-2.0, 0.78], [-0.95, 0.94], [1.5, 0.98], [2.15, 0.92], [2.2, 0.4]], 1.9, 0.12),
      profile([[-0.3, 1.4], [0.0, 1.46], [0.8, 1.46], [1.05, 1.38]], 1.46, 0.08),
    ],
    glass: [profile([[-1.05, 0.9], [-0.3, 1.41], [1.0, 1.41], [1.65, 0.92]], 1.58, 0.1)],
    parts: [
      ...all([box(1.86, 0.2, 4.2, 0, 0.32, 0)], 0x14141c),
      ...all(pair(0.2, 0.14, 0.12, 1.02, 1.0, -0.75), 0x14141c),
      tint(box(0.5, 0.16, 0.04, 0, 0.62, 2.24), 0xd8dce8),
    ],
    glow: all(pair(0.46, 0.12, 0.08, 0.62, 0.68, -2.18), 0xfff3cc, 3),
    tail: [...pair(0.5, 0.13, 0.08, 0.62, 0.8, 2.2), box(0.9, 0.04, 0.06, 0, 0.8, 2.2)],
    signals: pair(0.16, 0.13, 0.1, 0.92, 0.66, 2.18),
    wheel: [0.36, 0.26],
    wheels: [[-0.86, -1.35], [0.86, -1.35], [-0.86, 1.35], [0.86, 1.35]],
    size: [1.9, 4.4],
  }),
  sports: define({
    paint: [
      profile([[-2.15, 0.24], [-2.2, 0.42], [-1.1, 0.74], [1.2, 0.86], [2.1, 0.84], [2.15, 0.36]], 1.95, 0.12),
      ...pair(0.1, 0.3, 0.2, 0.7, 0.98, 1.95),
      box(1.9, 0.07, 0.46, 0, 1.14, 1.98),
    ],
    glass: [profile([[-0.95, 0.72], [-0.05, 1.16], [0.55, 1.17], [1.55, 0.84]], 1.46, 0.12)],
    parts: [
      ...all([box(1.9, 0.14, 4.1, 0, 0.24, 0), box(1.5, 0.2, 0.1, 0, 0.42, 2.16)], 0x111118),
      ...all(pair(0.14, 0.14, 0.16, 0.3, 0.34, 2.2), 0x8a8f9c),
    ],
    glow: [
      ...all(pair(0.5, 0.07, 0.1, 0.62, 0.52, -2.02), 0xe6f4ff, 3.2),
      tint(box(1.7, 0.03, 3.4, 0, 0.15, 0), 0x9d4dff, 1.6),
    ],
    tail: [box(1.6, 0.07, 0.08, 0, 0.72, 2.18)],
    signals: pair(0.18, 0.09, 0.1, 0.84, 0.6, 2.18),
    wheel: [0.36, 0.3],
    wheels: [[-0.88, -1.3], [0.88, -1.3], [-0.88, 1.35], [0.88, 1.35]],
    size: [1.95, 4.3],
  }),
  truck: define({
    paint: [
      profile([[-3.55, 0.5], [-3.6, 1.5], [-3.35, 2.45], [-3.1, 2.6], [-1.95, 2.6], [-1.95, 0.5]], 2.2, 0.1),
      box(2.36, 0.22, 5.35, 0, 3.12, 0.95),
    ],
    glass: [box(1.96, 0.72, 0.1, 0, 1.95, -3.53), ...pair(0.06, 0.6, 0.9, 1.1, 1.95, -2.75)],
    parts: [
      tint(box(2.3, 2.3, 5.3, 0, 1.95, 0.95), 0xb9bccb),
      ...all([box(1.9, 0.3, 7, 0, 0.62, 0), box(2.3, 0.14, 0.12, 0, 0.5, 3.62)], 0x15151d),
      ...all([box(0.05, 2.1, 0.06, 0, 1.95, 3.6)], 0x5a5d6c),
    ],
    glow: [
      ...all(pair(0.4, 0.2, 0.08, 0.78, 0.85, -3.6), 0xfff3cc, 3),
      tint(box(2.2, 0.06, 0.06, 0, 2.98, 3.62), 0xffaa33, 2.2),
      ...all(pair(0.04, 0.06, 5, 1.17, 0.86, 0.95), 0x00e5ff, 1.8),
    ],
    tail: pair(0.4, 0.2, 0.08, 0.86, 0.72, 3.62),
    signals: pair(0.2, 0.2, 0.1, 0.5, 0.72, 3.62),
    wheel: [0.5, 0.36],
    wheels: [[-0.96, -2.6], [0.96, -2.6], [-0.96, 1.5], [0.96, 1.5], [-0.96, 2.65], [0.96, 2.65]],
    size: [2.4, 7.2],
  }),
};

// Black roof and doors with the number 77, like Anas's toy car (sports type only)
let livery = null;
function liveryMesh() {
  if (!livery) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#101014';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#fff';
    for (const x of [14, 216]) g.fillRect(x, 0, 26, 256);
    g.fillStyle = '#ffc21a';
    g.font = 'italic 900 170px "Arial Black", "Segoe UI Black", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('77', 128, 138, 160);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    livery = {
      geo: merge([
        new THREE.PlaneGeometry(1.3, 0.85).rotateX(-Math.PI / 2).translate(0, 1.21, 0.25),
        new THREE.PlaneGeometry(0.62, 0.3).translate(0, 0.52, 2.24),
        new THREE.PlaneGeometry(0.9, 0.42).rotateY(Math.PI / 2).translate(1.0, 0.56, 0.1),
        new THREE.PlaneGeometry(0.9, 0.42).rotateY(-Math.PI / 2).translate(-1.0, 0.56, 0.1),
      ]),
      mat: new THREE.MeshStandardMaterial({ map, roughness: 0.4 }),
    };
  }
  return new THREE.Mesh(livery.geo, livery.mat);
}

export function buildCar(typeName, color) {
  const t = TYPES[typeName];
  const car = new THREE.Group();
  const body = new THREE.Group(); // sprung mass: rolls and pitches over the wheels
  const shadow = contactShadow(...t.size);
  car.add(body, shadow);

  const mesh = (geo, mat, shadow = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    body.add(m);
    return m;
  };
  const paint = mesh(t.paint, paintMaterial(color), true);
  mesh(t.parts, partsMat, true);
  mesh(t.glass, glassMat);
  mesh(t.glow, glowMat);
  const tail = mesh(t.tail, tailMat);
  const signals = t.signals.map(g => mesh(g, signalMat)); // [left, right]
  signals.forEach(s => { s.visible = false; });

  const wheels = t.wheels.map(([x, z]) => {
    const w = new THREE.Mesh(t.wheel, partsMat);
    w.position.set(x, typeName === 'truck' ? 0.5 : 0.36, z);
    car.add(w);
    return w;
  });

  car.userData = {
    type: typeName, body, wheels, signals, shadow,
    setColor: hex => { paint.material = paintMaterial(hex); },
    setBrake: on => { tail.material = on ? brakeMat : tailMat; },
  };
  if (typeName === 'sports') {
    const decal = liveryMesh();
    decal.visible = false;
    body.add(decal);
    car.userData.set77 = (on) => { decal.visible = on; };
  }
  return car;
}

export { tailMat, brakeMat };
