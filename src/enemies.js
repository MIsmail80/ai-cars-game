// ============================================================
//  Enemies — spawn, update, and recycle
// ============================================================

import * as THREE from 'three';
import { LANES, SPAWN_Z, DESPAWN_Z, ENEMY_COLORS, CAR_TYPES } from './config.js';
import { buildCar } from './car.js';
import { roadCenterX } from './road.js';
import { scene } from './scene.js';

export const enemies = [];

export function spawnEnemy() {
  const lane = LANES[Math.floor(Math.random() * LANES.length)];
  const color = ENEMY_COLORS[Math.floor(Math.random() * ENEMY_COLORS.length)];
  const type = CAR_TYPES[Math.floor(Math.random() * CAR_TYPES.length)];
  const enemy = buildCar(color);

  enemy.scale.setScalar(type.scale);
  const [minSpeed, maxSpeed] = type.speedFactor;
  enemy.userData.speedFactor = minSpeed + Math.random() * (maxSpeed - minSpeed);

  enemy.rotation.y = Math.PI;
  const z = SPAWN_Z - Math.random() * 40;
  enemy.position.set(roadCenterX(z) + lane, 0, z);
  enemy.userData.laneOffset = lane;
  enemy.userData.type = type.name;
  scene.add(enemy);
  enemies.push(enemy);
}

export function updateEnemies(move, dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.position.z += move * (1 - e.userData.speedFactor);
    e.position.x = roadCenterX(e.position.z) + e.userData.laneOffset;
    for (const w of e.userData.wheels) w.rotation.x -= move * 0.5;
    if (e.position.z > DESPAWN_Z) {
      scene.remove(e);
      enemies.splice(i, 1);
      return true; // passed a car (score +10)
    }
  }
  return false;
}

export function clearEnemies() {
  for (const e of enemies) scene.remove(e);
  enemies.length = 0;
}