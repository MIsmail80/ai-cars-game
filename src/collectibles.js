// ============================================================
//  Collectibles — lightning bolts, coins, and repairs
// ============================================================

import * as THREE from 'three';
import { LANES, SPAWN_Z, COLLECTIBLE_TYPES, HEALTH_MAX, REPAIR_CHANCE } from './config.js';
import { roadCenterX, roadY } from './road.js';
import { scene } from './scene.js';
import { obstacles } from './obstacles.js';
import { game } from './views.js';
import { seatState } from './seats.js';
import { tail } from './world.js';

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
// repair: a chunky green plus inside a ring
const plusGeo = (() => {
  const a = 0.17, b = 0.5;
  const s = new THREE.Shape([
    [-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a],
  ].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 1 })
    .translate(0, 0, -0.1);
})();
const plusRing = new THREE.TorusGeometry(0.85, 0.07, 8, 32);
const plusMat = new THREE.MeshStandardMaterial({ color: 0x18d070, emissive: 0x0a9c48, emissiveIntensity: 0.5, roughness: 0.3 });
const boltMat = new THREE.MeshStandardMaterial({ color: 0xffe84a, emissive: 0xffc400, emissiveIntensity: 0.9, roughness: 0.3 });
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffb700, emissive: 0xff9500, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.25 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xffd95e, emissive: 0xffc22e, emissiveIntensity: 1.5 });

export function buildCollectible(type) {
  const group = new THREE.Group();
  if (type === 'lightning') group.add(new THREE.Mesh(boltGeo, boltMat));
  else if (type === 'repair') group.add(new THREE.Mesh(plusGeo, plusMat), new THREE.Mesh(plusRing, plusMat));
  else group.add(new THREE.Mesh(coinGeo, coinMat), new THREE.Mesh(coinRim, rimMat));
  return group;
}

// Repairs only show up for a damaged car, more often the worse it is
function pickType() {
  const health = Math.min(...Array.from({ length: game.seats }, (_, i) => seatState(i).health));
  const missing = 1 - health / HEALTH_MAX;
  if (missing > 0 && Math.random() < THREE.MathUtils.lerp(...REPAIR_CHANCE, missing)) return 'repair';
  return COLLECTIBLE_TYPES[Math.floor(Math.random() * COLLECTIBLE_TYPES.length)];
}

// Bolts and repairs come alone; coins come in a short line
export function spawnCollectible() {
  const type = pickType();
  const z = SPAWN_Z - Math.random() * 60;
  const lanes = LANES.map((_, i) => i).filter(l =>
    !obstacles.some(o => o.userData.lane === l && Math.abs(o.position.z - z) < 22));
  if (!lanes.length) return;
  const laneX = LANES[lanes[Math.floor(Math.random() * lanes.length)]];
  const n = type === 'coin' ? 3 : 1;
  for (let i = 0; i < n; i++) {
    const c = buildCollectible(type);
    const cz = z - i * 5;
    c.position.set(roadCenterX(cz) + laneX, roadY(cz) + 1.2, cz);
    c.userData = { type, laneX, phase: i * 0.6 };
    scene.add(c);
    collectibles.push(c);
  }
}

export function removeCollectible(i) {
  scene.remove(collectibles[i]);
  collectibles.splice(i, 1);
}

export function updateCollectibles(dt) {
  const last = tail();
  for (let i = collectibles.length - 1; i >= 0; i--) {
    const c = collectibles[i];
    const u = c.userData;
    u.phase += dt;
    c.position.x = roadCenterX(c.position.z) + u.laneX;
    c.position.y = roadY(c.position.z) + 1.2 + Math.sin(u.phase * 3) * 0.15;
    c.rotation.y = u.phase * 2.6;
    if (c.position.z > 5 + last) removeCollectible(i);
  }
}

export function clearCollectibles() {
  for (const c of collectibles) scene.remove(c);
  collectibles.length = 0;
}
