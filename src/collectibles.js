// ============================================================
//  Collectibles — lightning bolts, coins and repairs
// ============================================================

import * as THREE from 'three';
import { LANES, SPAWN_Z, DESPAWN_Z, COLLECTIBLE_TYPES } from './config.js';
import { nextEvent } from './anasPath.js';
import { roadCenterX, elevation, roadState } from './road.js';
import { scene, retire } from './scene.js';

export const collectibles = [];

function buildCollectible(type) {
  const group = new THREE.Group();

  if (type === 'repair') {
    // A bright, forward-facing first-aid marker stays legible against sky and road.
    const green = new THREE.MeshBasicMaterial({ color: 0x40ff9d });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(.83, 32),
      new THREE.MeshBasicMaterial({ color: 0x05372f }));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.82, .06, 8, 32), green);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(1.16, .34, .12), green);
    cross.position.z = .08;
    const upright = cross.clone();
    upright.rotation.z = Math.PI / 2;
    group.add(disc, rim, cross, upright);
  } else if (type === 'lightning') {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.3, 0.8);
    shape.lineTo(0.1, 0.8);
    shape.lineTo(0.4, 1.6);
    shape.lineTo(0.15, 1.6);
    shape.lineTo(0.45, 2.4);
    shape.lineTo(-0.15, 1.4);
    shape.lineTo(0.1, 1.4);
    shape.lineTo(-0.2, 0.6);
    shape.lineTo(0.05, 0.6);
    shape.lineTo(0, 0);

    const extrudeSettings = { depth: 0.2, bevelEnabled: false };
    const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffff00,
      emissive: 0xffff00,
      emissiveIntensity: 1.5,
      metalness: 0.8,
      roughness: 0.2
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = -1.2;
    group.add(mesh);
  } else {
    const geometry = new THREE.CylinderGeometry(0.5, 0.5, 0.15, 16);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffd700,
      emissive: 0xffd700,
      emissiveIntensity: 0.8,
      metalness: 0.9,
      roughness: 0.1
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = Math.PI / 2;
    group.add(mesh);
  }

  group.userData.isCollectible = true;
  return group;
}

export function spawnCollectible() {
  const lane = LANES[Math.floor(Math.random() * LANES.length)];
  const type = COLLECTIBLE_TYPES[Math.floor(Math.random() * COLLECTIBLE_TYPES.length)];
  const z = SPAWN_Z - Math.random() * 60;
  if (roadState.track === 'anas') {
    // Keep ordinary pickups clear of the three approach markings.
    const target = nextEvent(roadState.distance-z-6);
    if (target.ahead < 28 && LANES[target.lane] === lane) return;
  }
  addCollectible(type, lane, z);
}

export function spawnRepair(enemies, obstacles) {
  const z = -110;
  const nearby = [...enemies, ...obstacles, ...collectibles].filter(o => Math.abs(o.position.z - z) < 18);
  const free = LANES.filter(lane => !nearby.some(o => Math.abs(o.userData.laneOffset - lane) < 2));
  if (!free.length) return false;
  // Avoid hiding the marker directly behind a nearby vehicle.
  const visible = free.filter(lane => !enemies.some(e => e.position.z > z && e.position.z < 0 &&
    Math.abs(e.userData.laneOffset - lane) < 2));
  const lanes = visible.length ? visible : free;
  addCollectible('repair', lanes[Math.floor(Math.random() * lanes.length)], z);
  return true;
}

function addCollectible(type, lane, z) {
  const collectible = buildCollectible(type);
  collectible.position.set(roadCenterX(z) + lane, 1.5, z);
  collectible.userData.type = type;
  collectible.userData.laneOffset = lane;
  scene.add(collectible);
  collectibles.push(collectible);
}

export function updateCollectibles(move, dt) {
  for (let i = collectibles.length - 1; i >= 0; i--) {
    const c = collectibles[i];
    c.position.z += move;
    c.position.y = 1.5 + elevation(c.position.z);
    c.position.x = roadCenterX(c.position.z) + c.userData.laneOffset;
    if (c.userData.type === 'repair') {
      c.userData.age = (c.userData.age || 0) + dt;
      c.position.y += .15 * Math.sin(c.userData.age * 4);
    } else c.rotation.y += dt * 2;
    if (c.position.z > DESPAWN_Z) {
      retire(c);
      collectibles.splice(i, 1);
    }
  }
}

export function clearCollectibles() {
  for (const c of collectibles) retire(c);
  collectibles.length = 0;
}