// ============================================================
//  Enemies — spawn, update, and recycle
// ============================================================

import * as THREE from 'three';
import { LANES, SPAWN_Z, DESPAWN_Z, ENEMY_COLORS, CAR_TYPES } from './config.js';
import { buildCar } from './car.js';
import { roadCenterX, elevation, roadPitch } from './road.js';
import { obstacles } from './obstacles.js';
import { scene, retire } from './scene.js';

export const enemies = [];

export function spawnEnemy() {
  const z = enemies.length ? SPAWN_Z - Math.random() * 40 : -125;
  const nearby = [...enemies,...obstacles].filter(e => Math.abs(e.position.z-z)<32);
  if (nearby.length >= 2) return;
  const free = LANES.filter(l => !nearby.some(e => e.userData.laneOffset === l));
  const lane = free[Math.floor(Math.random()*free.length)];
  const color = ENEMY_COLORS[Math.floor(Math.random() * ENEMY_COLORS.length)];
  const type = CAR_TYPES[Math.floor(Math.random() * CAR_TYPES.length)];
  const enemy = buildCar(color);

  enemy.scale.setScalar(type.scale);
  const [minSpeed, maxSpeed] = type.speedFactor;
  enemy.userData.speedFactor = minSpeed + Math.random() * (maxSpeed - minSpeed);

  const data = enemy.userData;
  data.cruise = data.speedFactor * 43;
  data.speed = data.cruise;
  data.intent = lane;
  data.next = 2 + Math.random()*6;
  data.signal = new THREE.Mesh(new THREE.BoxGeometry(.36,.16,.06),new THREE.MeshBasicMaterial({color:0xffa000}));
  data.signal.visible = false;
  enemy.add(data.signal);
  if (type.name === 'truck') {
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.2,1.95,2.8),new THREE.MeshStandardMaterial({color:0xbcc4d2}));
    cargo.position.set(0,1.85,.68);
    enemy.add(cargo);
  }
  if (type.name === 'sports') enemy.scale.y *= .78;
  enemy.position.set(roadCenterX(z) + lane, 0, z);
  enemy.userData.laneOffset = lane;
  enemy.userData.type = type.name;
  scene.add(enemy);
  enemies.push(enemy);
}

export function updateEnemies(move, dt) {
  let passed = 0;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const d = e.userData;
    const z = e.position.z;
    const traffic = [...enemies,...obstacles].filter(other => other !== e && Math.abs(other.position.z-z)<34);
    const clear = lane => !traffic.some(other =>
      Math.abs(other.userData.laneOffset-lane)<3 || other.userData.intent === lane);
    const blocked = traffic.some(other => other.position.z < z &&
      Math.abs(other.userData.laneOffset-d.laneOffset)<2.6);
    // Let the gap open after a bumper hit before returning to cruise.
    const recovering = d.recoilTime > 0;
    if (recovering) d.recoilTime -= dt;
    d.speed = THREE.MathUtils.damp(d.speed, blocked ? 0 : d.cruise, recovering && !blocked ? 1 : 4, dt);
    d.next -= dt;
    if (d.next <= 0 && z < -95 && traffic.length < 2 && d.intent === d.laneOffset) {
      const choices = LANES.filter(l => Math.abs(l-d.laneOffset) === 4.2 && clear(l));
      if (choices.length) {
        d.intent = choices[Math.floor(Math.random()*choices.length)];
        d.delay = .85;
        d.signal.position.set(Math.sign(d.intent-d.laneOffset)*.94,.85,2.25);
      }
      d.next = 4 + Math.random()*7;
    }
    const previous = d.laneOffset;
    if (d.intent !== previous) {
      d.delay -= dt;
      d.signal.visible = Math.sin(d.delay*18)>0;
      if (d.delay <= 0) {
        if (LANES.includes(previous) && (!clear(d.intent) || z > -70)) d.intent = previous;
        d.laneOffset += THREE.MathUtils.clamp(d.intent-previous,-4*dt,4*dt);
      }
    }
    if (d.intent === d.laneOffset) d.signal.visible = false;
    d.previousZ = z;
    d.previousLaneOffset = previous;
    e.position.z += move - d.speed*dt;
    e.rotation.x = roadPitch(e.position.z);
    e.position.y = elevation(e.position.z);
    e.position.x = roadCenterX(e.position.z) + d.laneOffset;
    const drift = (d.laneOffset - previous) / dt;
    const heading = Math.atan2(roadCenterX(z)-roadCenterX(z-5),5);
    e.rotation.y = THREE.MathUtils.damp(e.rotation.y,heading - drift*.028,8,dt);
    for (const w of d.wheels) w.rotation.x -= d.speed*dt/(.42*e.scale.x);
    if (e.position.z < -330) {
      retire(e);
      enemies.splice(i,1);
      continue;
    }
    if (e.position.z > DESPAWN_Z) {
      retire(e);
      enemies.splice(i, 1);
      passed++;
    }
  }
  return passed;
}

export function clearEnemies() {
  for (const e of enemies) retire(e);
  enemies.length = 0;
}