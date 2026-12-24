// ============================================================
//  Scenery — street lamps, buildings, palms, and billboards
// ============================================================

import * as THREE from 'three';
import { registerGlow } from './scene.js';
import { roadState, roadCenterX, roadHeading } from './road.js';
import { tint, box, merge } from './geo.js';
import { trackWorld } from './tracks.js';

// Each object owns a fixed slot along the track (slot * spacing), so it is
// static in the world; instances are recycled as slots scroll past the camera.
const BEHIND = 40;
const strips = [];
const neonWorld = trackWorld('neon');
const dummy = new THREE.Object3D();

// Stable pseudo-random value per slot
export function hash(n, salt) {
  const s = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// Zones alternate along the track: city → palm coast → open desert
function zone(slot, spacing) {
  return Math.floor((slot * spacing) / 1400) % 3;
}

// place(slot) → { offset, y, scale, rot } or null to leave the slot empty
//   offset is from the road centre; give x instead for a fixed sideways position
export function addStrip({ meshes, spacing, range, place, world = neonWorld }) {
  const count = Math.ceil((range + BEHIND) / spacing);
  for (const m of meshes) {
    m.frustumCulled = false;
    if (m.isInstancedMesh) m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    world.add(m);
  }
  strips.push({ meshes, spacing, count, place, world });
}

export function instanced(geo, mat, spacing, range) {
  return new THREE.InstancedMesh(geo, mat, Math.ceil((range + BEHIND) / spacing));
}

export function updateScenery() {
  for (const { meshes, spacing, count, place, world } of strips) {
    if (!world.visible) continue;
    const first = Math.ceil((roadState.distance - BEHIND) / spacing);
    let n = 0; // empty slots are not drawn
    for (let i = 0; i < count; i++) {
      const slot = first + i;
      const z = roadState.distance - slot * spacing;
      const p = place(slot);
      if (!p) continue;
      const fixed = p.x !== undefined;
      dummy.position.set(fixed ? p.x : roadCenterX(z) + p.offset, p.y || 0, z);
      dummy.rotation.y = (fixed ? 0 : roadHeading(z)) + (p.rot || 0);
      dummy.scale.setScalar(p.scale || 1);
      dummy.updateMatrix();
      for (const m of meshes) m.setMatrixAt(n, dummy.matrix);
      n++;
    }
    for (const m of meshes) { m.count = n; m.instanceMatrix.needsUpdate = true; }
  }
  if (neonWorld.visible) updateBillboards();
}

const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.2 });
const lampMat = registerGlow(new THREE.MeshBasicMaterial({ vertexColors: true }), 1, 0.25);

// ---------- Street lamps ----------
for (const side of [-1, 1]) {
  const spacing = 36, range = 330;
  const post = merge([
    tint(box(0.22, 7.4, 0.22, 0, 3.7, 0), 0x3a3a55),
    tint(box(2.6, 0.14, 0.2, -side * 1.2, 7.4, 0), 0x3a3a55),
    tint(box(0.6, 0.5, 0.6, 0, 0.25, 0), 0x2a2a3c),
  ]);
  const glow = merge([
    tint(box(1.3, 0.1, 0.36, -side * 1.9, 7.3, 0), 0x9ff8ff, 3),
    tint(box(0.08, 4.6, 0.08, -side * 0.14, 3.9, 0), 0x00fff0, 1.5),
  ]);
  addStrip({
    meshes: [instanced(post, solidMat, spacing, range), instanced(glow, lampMat, spacing, range)],
    spacing, range,
    place: () => ({ offset: side * 9 }),
  });
}

// ---------- Buildings ----------
// daynight.js darkens facadeMat.color at night so only the lit windows read
export const facadeMat = (() => {
  const N = 16;
  const mk = (bg, draw) => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 256);
    draw(g);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  };
  const cell = 256 / N;
  const map = mk('#a5a0c0', g => {
    g.fillStyle = '#46506e';
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) g.fillRect(x * cell + 3, y * cell + 3, cell - 6, cell - 5);
  });
  const lit = ['#ffd68a', '#ffd68a', '#7fe9ff', '#ff7ad9', '#b59bff'];
  const emissiveMap = mk('#000', g => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (Math.random() > 0.36) continue;
      g.globalAlpha = 0.35 + Math.random() * 0.65;
      g.fillStyle = lit[Math.floor(Math.random() * lit.length)];
      g.fillRect(x * cell + 3, y * cell + 3, cell - 6, cell - 5);
    }
  });
  return registerGlow(new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, roughness: 0.8 }), 1.1, 0.05);
})();

function buildingGeometry(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4); // +x -x +y -y +z -z
    const span = face < 2 ? d : w;
    if (face === 2 || face === 3) uv.setXY(i, 0.01, 0.01);
    else uv.setXY(i, uv.getX(i) * Math.round(span / 2) / 16, uv.getY(i) * Math.round(h / 2.4) / 16);
  }
  return g;
}

const SHAPES = [[14, 34, 14], [18, 22, 16], [11, 52, 12], [22, 15, 18]];
for (const side of [-1, 1]) {
  SHAPES.forEach(([w, h, d], k) => {
    const spacing = 76, range = 330;
    const geo = buildingGeometry(w, h, d);
    const trim = merge([
      tint(box(w + 0.4, 0.3, d + 0.4, 0, h, 0), k % 2 ? 0x00e5ff : 0xff00c8, 1.8),
    ]);
    addStrip({
      meshes: [instanced(geo, facadeMat, spacing, range), instanced(trim, lampMat, spacing, range)],
      spacing, range,
      place: (slot) => {
        const dens = [0.95, 0.12, 0.3][zone(slot, spacing)];
        const salt = k * 7 + side + 3;
        if (hash(slot, salt) > dens) return null;
        // shapes are interleaved by depth so neighbours never overlap
        return { offset: side * (27 + k * 21 + hash(slot, salt + 50) * 4), scale: 0.85 + hash(slot, salt + 90) * 0.35 };
      },
    });
  });
}

// ---------- Palms ----------
{
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.CylinderGeometry(0.17 - i * 0.015, 0.21 - i * 0.015, 1.5, 6);
    seg.translate(0.045 * i * i, 0.7 + i * 1.4, 0);
    parts.push(tint(seg, 0x5b4636));
  }
  for (let i = 0; i < 8; i++) {
    for (const [len, at, drop] of [[1.7, 0.8, -0.1], [1.6, 2.2, -0.65]]) {
      const leaf = box(len, 0.06, 0.55);
      leaf.rotateZ(drop);
      leaf.translate(at, drop < -0.3 ? -0.55 : -0.05, 0);
      leaf.rotateY((i / 8) * Math.PI * 2 + 0.2);
      leaf.translate(0.75, 7.1, 0);
      parts.push(tint(leaf, i % 2 ? 0x1f8a5c : 0x176b55));
    }
  }
  const geo = merge(parts);
  for (const side of [-1, 1]) {
    const spacing = 18, range = 300;
    const mesh = instanced(geo, solidMat, spacing, range);
    addStrip({
      meshes: [mesh], spacing, range,
      place: (slot) => {
        if (hash(slot, side + 20) > [0.3, 0.95, 0.12][zone(slot, spacing)]) return null;
        return {
          offset: side * (12.5 + hash(slot, side + 30) * 4),
          scale: 0.85 + hash(slot, side + 40) * 0.45,
          rot: hash(slot, side + 60) * 6.28,
        };
      },
    });
  }
}

// ---------- Billboards ----------
const billboards = [];
const BOARD_SPACING = 290;
{
  const frame = merge([
    tint(box(0.35, 6, 0.35, -3.4, 3, -0.3), 0x2c2c40),
    tint(box(0.35, 6, 0.35, 3.4, 3, -0.3), 0x2c2c40),
    tint(box(11, 5.4, 0.35, 0, 8, -0.25), 0x1a1a2a),
  ]);
  const ads = [
    ['NIGHT RACER', '#00fff0', '#ff00c8'],
    ['نيترو توربو', '#ffaa00', '#ff3355'],
    ['SYNTH FM 86', '#b07cff', '#00e5ff'],
  ];
  for (const [text, fg, edge] of ads) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 240;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 240);
    grad.addColorStop(0, '#0c0322');
    grad.addColorStop(1, '#2b0a4a');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 240);
    g.strokeStyle = edge;
    g.lineWidth = 10;
    g.strokeRect(12, 12, 488, 216);
    g.fillStyle = fg;
    g.font = '900 66px "Segoe UI", Tahoma, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 122, 440);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const group = new THREE.Group();
    group.add(new THREE.Mesh(frame, solidMat));
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(10.6, 5),
      registerGlow(new THREE.MeshBasicMaterial({ map: tex }), 1.1, 0.9)
    );
    face.position.set(0, 8, 0);
    group.add(face);
    neonWorld.add(group);
    billboards.push(group);
  }
}

function updateBillboards() {
  const n = billboards.length;
  const first = Math.ceil((roadState.distance - BEHIND - 120) / BOARD_SPACING);
  for (let i = 0; i < n; i++) {
    const slot = first + i;
    const b = billboards[((slot % n) + n) % n];
    const z = roadState.distance - slot * BOARD_SPACING - 120;
    const side = hash(slot, 5) > 0.5 ? 1 : -1;
    b.position.set(roadCenterX(z) + side * 19, 0, z);
    b.rotation.y = roadHeading(z) - side * 0.3;
  }
}

updateScenery();
