// ============================================================
//  Obstacles — cones and oil slicks
// ============================================================

import * as THREE from 'three';
import { LANES, DESPAWN_Z } from './config.js';
import { roadState, roadCenterX, roadPitch, roadY } from './road.js';
import { spawnZ } from './spawn.js';
import { track } from './tracks.js';
import { scene } from './scene.js';
import { tint, box, merge } from './geo.js';
import { enemies, makesWall } from './enemies.js';
import { tail } from './world.js';

export const obstacles = [];

// shared geometry/materials: spawning allocates no new GPU resources
let shared = null;
function assets() {
  if (shared) return shared;
  const cone = merge([
    tint(new THREE.ConeGeometry(0.42, 1.2, 16).translate(0, 0.65, 0), 0xff5a00),
    tint(new THREE.CylinderGeometry(0.2, 0.285, 0.24, 16).translate(0, 0.72, 0), 0xffffff),
    tint(box(0.95, 0.08, 0.95, 0, 0.04, 0), 0xd94800),
  ]);
  shared = {
    cone,
    coneMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0xff4400, emissiveIntensity: 0.35 }),
    slick: new THREE.CircleGeometry(1.6, 28).rotateX(-Math.PI / 2),
    slickMat: new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.9 }),
    sheen: new THREE.RingGeometry(1.05, 1.5, 28).rotateX(-Math.PI / 2),
    sheenMat: new THREE.MeshBasicMaterial({ color: 0x9a66ff, transparent: true, opacity: 0.45 }),
  };
  return shared;
}

export function buildCone() {
  const a = assets();
  const group = new THREE.Group();
  // a row of two cones reads as a closed lane from far away
  for (const x of [-0.75, 0.75]) {
    const m = new THREE.Mesh(a.cone, a.coneMat);
    m.position.x = x;
    m.castShadow = true;
    group.add(m);
  }
  return group;
}

export function buildOilSlick() {
  const a = assets();
  const group = new THREE.Group();
  const slick = new THREE.Mesh(a.slick, a.slickMat);
  slick.position.y = 0.05;
  const sheen = new THREE.Mesh(a.sheen, a.sheenMat);
  sheen.position.y = 0.06;
  group.add(slick, sheen);
  group.scale.set(1, 1, 1.35);
  return group;
}

export function spawnObstacle() {
  const z = spawnZ(40);
  if (track.path && !track.path.isFlat(roadState.distance - z)) return; // not in a loop or on a jump
  const type = Math.random() < 0.5 ? 'cone' : 'oil';
  const lanes = LANES.map((_, i) => i).filter(l =>
    !enemies.some(e => (e.userData.lane === l || e.userData.fromLane === l) && Math.abs(e.position.z - z) < 12)
    && !obstacles.some(o => o.userData.lane === l && Math.abs(o.position.z - z) < 12)
    && (type === 'oil' || !makesWall(l, z)));
  if (!lanes.length) return;
  const lane = lanes[Math.floor(Math.random() * lanes.length)];
  const o = type === 'cone' ? buildCone() : buildOilSlick();
  o.position.set(roadCenterX(z) + LANES[lane], roadY(z), z);
  o.userData = { obstacleType: type, lane, laneX: LANES[lane], air: 0, knock: null };
  scene.add(o);
  obstacles.push(o);
}

// Send a cone flying (hit by traffic or by the player)
export function knockCone(o, speed) {
  if (o.userData.knock) return;
  const side = Math.random() < 0.5 ? -1 : 1;
  o.userData.knock = { vx: side * (3 + Math.random() * 4), vy: 6 + Math.random() * 3, vz: -speed * 0.9, spin: side * 9 };
}

export function updateObstacles(dt) {
  const last = tail();
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    const u = o.userData;
    const k = u.knock;
    if (k) {
      k.vy -= 20 * dt;
      u.air = Math.max(0.2, u.air + k.vy * dt); // height above the road
      o.position.z += k.vz * dt;
      u.laneX += k.vx * dt;
      o.rotation.x += k.spin * dt;
      o.rotation.z += k.spin * 0.6 * dt;
      if (u.air <= 0.2) { k.vy *= -0.4; k.vx *= 0.6; k.vz *= 0.7; k.spin *= 0.5; }
    } else if (u.obstacleType === 'cone') {
      for (const e of enemies) {
        if (Math.abs(e.userData.laneX - u.laneX) < 1.8 && Math.abs(e.position.z - o.position.z) < e.userData.halfL) {
          knockCone(o, e.userData.speed);
        }
      }
    }
    o.position.x = roadCenterX(o.position.z) + u.laneX;
    o.position.y = roadY(o.position.z) + u.air;
    if (!k) o.rotation.x = roadPitch(o.position.z);
    if (o.position.z > DESPAWN_Z + last) {
      scene.remove(o);
      obstacles.splice(i, 1);
    }
  }
}

export function clearObstacles() {
  for (const o of obstacles) scene.remove(o);
  obstacles.length = 0;
}
