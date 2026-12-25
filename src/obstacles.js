// ============================================================
//  Obstacles — cones and oil slicks
// ============================================================

import * as THREE from 'three';
import { LANES, SPAWN_Z, DESPAWN_Z } from './config.js';
import { roadCenterX, elevation, roadState } from './road.js';
import { scene, retire } from './scene.js';

export const obstacles = [];

function buildCone() {
  const group = new THREE.Group();
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff6600, emissive: 0xff3300, emissiveIntensity: 0.4 });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 12), coneMat);
  cone.position.y = 0.6;
  cone.castShadow = true;
  group.add(cone);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.9), coneMat);
  base.position.y = 0.04;
  group.add(base);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.5 }));
  stripe.position.y = 0.75;
  group.add(stripe);
  group.userData.obstacleType = 'cone';
  return group;
}

function buildOilSlick() {
  const group = new THREE.Group();
  const slick = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 24),
    new THREE.MeshStandardMaterial({ color: 0x0a0a12, roughness: 0.15, metalness: 0.9, transparent: true, opacity: 0.85 })
  );
  slick.rotation.x = -Math.PI / 2;
  slick.position.y = 0.03;
  group.add(slick);
  const sheen = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.5, 24),
    new THREE.MeshBasicMaterial({ color: 0x6644aa, transparent: true, opacity: 0.35 })
  );
  sheen.rotation.x = -Math.PI / 2;
  sheen.position.y = 0.04;
  group.add(sheen);
  group.userData.obstacleType = 'oil';
  return group;
}

export function spawnObstacle(traffic = [], move = 0) {
  const z = SPAWN_Z - Math.random() * 40;
  // The road has already advanced. The new obstacle will move this step too.
  if (roadState.path?.(roadState.distance-z-move).launchZone) return;
  const nearby = traffic.filter(e => Math.abs(e.position.z-z) < 38);
  if (nearby.length >= 2) return;
  const lane = LANES[Math.floor(Math.random() * LANES.length)];
  const type = Math.random() < 0.5 ? 'cone' : 'oil';
  const obstacle = type === 'cone' ? buildCone() : buildOilSlick();
  obstacle.position.set(roadCenterX(z) + lane, 0, z);
  obstacle.userData.laneOffset = lane;
  scene.add(obstacle);
  obstacles.push(obstacle);
}

export function updateObstacles(move) {
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.position.z += move;
    o.position.y = elevation(o.position.z);
    o.position.x = roadCenterX(o.position.z) + o.userData.laneOffset;
    if (o.position.z > DESPAWN_Z) {
      retire(o);
      obstacles.splice(i, 1);
    }
  }
}

export function clearObstacles() {
  for (const o of obstacles) retire(o);
  obstacles.length = 0;
}
