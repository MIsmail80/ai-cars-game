// ============================================================
//  Traffic — pooled cars with lane keeping, lane changes, and braking
// ============================================================

import * as THREE from 'three';
import { LANES, SPAWN_Z, DESPAWN_Z, ENEMY_COLORS, CAR_TYPES, PLAYER_BOX } from './config.js';
import { buildCar } from './car.js';
import { roadCenterX, roadHeading, roadPitch, roadY } from './road.js';
import { spawnZ } from './spawn.js';
import { track } from './tracks.js';
import { scene } from './scene.js';
import { state } from './state.js';
import { obstacles } from './obstacles.js';

const { damp, clamp } = THREE.MathUtils;

export const enemies = [];
const pools = { sedan: [], truck: [], sports: [] };
const typeBag = Object.entries(CAR_TYPES).flatMap(([name, t]) => Array(t.weight).fill(name));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

const SIGNAL_TIME = 0.9;  // seconds of blinking before a lane change
const CHANGE_TIME = 1.0;

// Solid things ahead: traffic plus cones
function solids() {
  const list = enemies.map(e => ({ z: e.position.z, lane: e.userData.lane, from: e.userData.fromLane, car: e }));
  for (const o of obstacles) {
    if (o.userData.obstacleType === 'cone' && !o.userData.knock) {
      list.push({ z: o.position.z, lane: o.userData.lane, from: o.userData.lane, car: null });
    }
  }
  return list;
}

// Distance the player needs between blocked rows to weave through
export function wallWindow() {
  return clamp(15 + state.speed * state.nitroMul * 0.14, 18, 30);
}

// Would something in `lane` at `z` leave no open lane around it?
export function makesWall(lane, z, ignore = null) {
  const blocked = new Set([lane]);
  for (const s of solids()) {
    if (s.car && s.car === ignore) continue;
    if (Math.abs(s.z - z) < wallWindow()) { blocked.add(s.lane); blocked.add(s.from); }
  }
  return blocked.size >= LANES.length;
}

function laneClear(lane, z, gap, ignore = null) {
  return solids().every(s => s.car === ignore && ignore || (s.lane !== lane && s.from !== lane) || Math.abs(s.z - z) > gap);
}

const MAX_ON_PATH = 24; // a circuit keeps cars that are far ahead, so it needs a limit

export function spawnEnemy() {
  if (track.path && enemies.length >= MAX_ON_PATH) return;
  const z = spawnZ(40);
  const lanes = LANES.map((_, i) => i).filter(l => laneClear(l, z, 26) && !makesWall(l, z));
  if (!lanes.length) return;

  const name = pick(typeBag);
  const type = CAR_TYPES[name];
  const is77 = track.car77 && name === 'sports';
  const color = is77 ? 0xffa800 : pick(track.trafficColors ?? ENEMY_COLORS);
  const e = pools[name].pop() || buildCar(name, color);
  const u = e.userData;
  u.setColor(color);
  u.setBrake(false);
  u.set77?.(is77);
  u.signals.forEach(s => { s.visible = false; });
  const lane = pick(lanes);
  Object.assign(u, {
    lane, fromLane: lane, laneX: LANES[lane],
    cruise: type.speed[0] + Math.random() * (type.speed[1] - type.speed[0]),
    mass: type.mass, halfW: type.halfW, halfL: type.halfL,
    phase: 'keep', timer: 1 + Math.random() * 5,
    passed: false, danger: -1, hit: 0,
    bumped: false, shove: 0, prevDx: Infinity,
  });
  u.speed = u.cruise;
  e.rotation.set(0, 0, 0);
  u.body.rotation.set(0, 0, 0);
  e.position.set(roadCenterX(z) + u.laneX, roadY(z), z);
  scene.add(e);
  enemies.push(e);
}

function release(i) {
  const e = enemies[i];
  scene.remove(e);
  enemies.splice(i, 1);
  pools[e.userData.type].push(e);
}

// Split up any three-lane wall before it reaches the player
function wallAdjust(e, list) {
  const z = e.position.z;
  const win = wallWindow();
  const near = list.filter(s => Math.abs(s.z - z) < win);
  if (new Set(near.flatMap(s => [s.lane, s.from])).size < LANES.length) return 0;
  const ahead = near.every(s => s.car === e || s.z >= z);
  const behind = near.every(s => s.car === e || s.z <= z);
  return ahead ? 14 : behind ? -9 : 0;
}

function updateLaneChange(e, dt) {
  const u = e.userData;
  u.timer -= dt;
  const closing = Math.max(10, state.speed * state.nitroMul - u.speed);

  if (u.phase === 'keep') {
    if (u.timer > 0) return;
    u.timer = 2 + Math.random() * 5;
    // only start a change that finishes well before the player arrives
    const doneBy = -40 - closing * (SIGNAL_TIME + CHANGE_TIME);
    if (e.position.z > doneBy || Math.random() > 0.45) return;
    const next = u.lane + (Math.random() < 0.5 ? -1 : 1);
    if (next < 0 || next >= LANES.length) return;
    if (!laneClear(next, e.position.z, 24, e) || makesWall(next, e.position.z, e)) return;
    u.fromLane = u.lane;
    u.lane = next; // reserve the lane right away
    u.phase = 'signal';
    u.timer = SIGNAL_TIME;
  } else if (u.phase === 'signal') {
    if (u.timer <= 0) { u.phase = 'change'; u.timer = CHANGE_TIME; }
  } else {
    const t = 1 - Math.max(0, u.timer) / CHANGE_TIME;
    u.laneX = THREE.MathUtils.lerp(LANES[u.fromLane], LANES[u.lane], t * t * (3 - 2 * t));
    if (u.timer <= 0) {
      u.fromLane = u.lane;
      u.phase = 'keep';
      u.timer = 3 + Math.random() * 5;
    }
  }
  const blink = u.phase !== 'keep' && Math.sin(state.elapsed * 20) > -0.2;
  const dir = u.lane - u.fromLane;
  u.signals[0].visible = blink && dir < 0;
  u.signals[1].visible = blink && dir > 0;
}

// Returns the cars the player overtook this frame
export function updateEnemies(move, dt) {
  const passed = [];
  const farthest = SPAWN_Z - (track.path ? 1400 : 110);
  const list = solids();
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const u = e.userData;
    const prevX = u.laneX;

    if (u.hit) {
      // knocked by the player: shoved forward and sliding to a stop
      u.speed = damp(u.speed, 0, 1.2, dt);
      e.rotation.y += u.hit * dt;
      u.hit = damp(u.hit, 0.0001, 1.5, dt);
    } else {
      updateLaneChange(e, dt);
      // swiped by the player: pushed aside, then settles back into its lane
      if (u.phase !== 'change') {
        u.shove = damp(u.shove, 0, 5, dt);
        u.laneX = damp(u.laneX + u.shove * dt, LANES[u.phase === 'signal' ? u.fromLane : u.lane], 3, dt);
      }

      // keep a safe gap to whatever is ahead in the same lane
      let target = u.cruise + wallAdjust(e, list);
      for (const s of list) {
        if (s.car === e || !s.car || (s.lane !== u.lane && s.lane !== u.fromLane)) continue;
        const gap = e.position.z - s.z - u.halfL - s.car.userData.halfL;
        if (gap > -2 && gap < 13) target = Math.min(target, s.car.userData.speed - (gap < 6 ? 6 : 0));
      }
      // traffic behind brakes for the player, so a slowdown isn't punished twice
      if (e.position.z > 0 && Math.abs(u.laneX - state.laneX) < 2.2) {
        const gap = e.position.z - u.halfL - PLAYER_BOX.halfL;
        if (gap > -1 && gap < 13) target = Math.min(target, state.speed * state.nitroMul - (gap < 6 ? 6 : 0));
      }
      target = Math.max(8, target);
      u.setBrake(target < u.speed - 1.5);
      u.speed = damp(u.speed, target, 2.2, dt);
    }

    e.position.z += move - u.speed * dt;
    e.position.x = roadCenterX(e.position.z) + u.laneX;
    e.position.y = roadY(e.position.z);
    e.rotation.x = roadPitch(e.position.z);
    const slide = dt > 0 ? (u.laneX - prevX) / dt : 0;
    if (!u.hit) e.rotation.y = roadHeading(e.position.z) - slide * 0.03;
    u.body.rotation.z = damp(u.body.rotation.z, slide * 0.012, 8, dt);
    for (const w of u.wheels) w.rotation.x -= u.speed * dt * 0.7;

    if (!u.passed && e.position.z > 3.5 && !state.crashing) {
      u.passed = true;
      passed.push(e);
    }
    // gone behind the camera, or outran a braking player
    if (e.position.z > DESPAWN_Z || e.position.z < farthest) release(i);
  }
  return passed;
}

export function clearEnemies() {
  for (let i = enemies.length - 1; i >= 0; i--) release(i);
}
