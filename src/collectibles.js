// ============================================================
//  Collectibles — lightning bolts and coins
// ============================================================

import * as THREE from 'three';
import { LANES, SPAWN_Z, COLLECTIBLE_TYPES } from './config.js';
import { roadCenterX } from './road.js';
import { scene } from './scene.js';
import { obstacles } from './obstacles.js';

export const collectibles = [];

// ---------- Shared geometry & materials ----------
const boltGeo = (() => {
  const s = new THREE.Shape([
    [0.12, 1], [-0.42, -0.08], [-0.06, -0.08], [-0.2, -1], [0.44, 0.2], [0.06, 0.2], [0.34, 1],
  ].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 1 })
    .translate(0, 0, -0.08);
})();
const coinGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.14, 24).rotateX(Math.PI / 2);
const coinRim = new THREE.TorusGeometry(0.62, 0.07, 8, 28);
const boltMat = new THREE.MeshStandardMaterial({ color: 0xffe84a, emissive: 0xffc400, emissiveIntensity: 0.9, roughness: 0.3 });
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffb700, emissive: 0xff9500, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.25 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xffd95e, emissive: 0xffc22e, emissiveIntensity: 1.5 });

function buildCollectible(type) {
  const group = new THREE.Group();
  if (type === 'lightning') group.add(new THREE.Mesh(boltGeo, boltMat));
  else group.add(new THREE.Mesh(coinGeo, coinMat), new THREE.Mesh(coinRim, rimMat));
  return group;
}

// Bolts come alone; coins come in a short line
export function spawnCollectible() {
  const type = COLLECTIBLE_TYPES[Math.floor(Math.random() * COLLECTIBLE_TYPES.length)];
  const z = SPAWN_Z - Math.random() * 60;
  const lanes = LANES.map((_, i) => i).filter(l =>
    !obstacles.some(o => o.userData.lane === l && Math.abs(o.position.z - z) < 22));
  if (!lanes.length) return;
  const laneX = LANES[lanes[Math.floor(Math.random() * lanes.length)]];
  const n = type === 'coin' ? 3 : 1;
  for (let i = 0; i < n; i++) {
    const c = buildCollectible(type);
    const cz = z - i * 5;
    c.position.set(roadCenterX(cz) + laneX, 1.2, cz);
    c.userData = { type, laneX, phase: i * 0.6 };
    scene.add(c);
    collectibles.push(c);
  }
}

export function removeCollectible(i) {
  scene.remove(collectibles[i]);
  collectibles.splice(i, 1);
}

export function updateCollectibles(move, dt) {
  for (let i = collectibles.length - 1; i >= 0; i--) {
    const c = collectibles[i];
    const u = c.userData;
    u.phase += dt;
    c.position.z += move;
    c.position.x = roadCenterX(c.position.z) + u.laneX;
    c.position.y = 1.2 + Math.sin(u.phase * 3) * 0.15;
    c.rotation.y = u.phase * 2.6;
    if (c.position.z > 5) removeCollectible(i);
  }
}

export function clearCollectibles() {
  for (const c of collectibles) scene.remove(c);
  collectibles.length = 0;
}
