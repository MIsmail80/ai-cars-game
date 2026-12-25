// ============================================================
//  Player — car instance, model selection, customization, driving feel
// ============================================================

import * as THREE from 'three';
import { CAR_COLORS, CAR_MODELS, LANES, PLAYER_BOX } from './config.js';
import { buildCar, contactShadow } from './car.js';
import { createRig } from './models.js';
import { scene, envMap } from './scene.js';
import { registerNightLight } from './daynight.js';
import { state } from './state.js';
import { roadCenterX, roadHeading, roadPitch, roadTurn, roadY } from './road.js';
import { keys, updateSteering } from './input.js';

const { damp, clamp } = THREE.MathUtils;

// ---------- Customization state ----------
const savedGloss = Number(localStorage.getItem('nightRacerCarGloss') || 0);
export let carGloss = savedGloss === 1 ? 1 : 0;
export let carModelIdx = Math.max(0, CAR_MODELS.findIndex(m => m.id === localStorage.getItem('nightRacerCarModel')));
export let carColorIdx = savedColor(CAR_MODELS[carModelIdx]);

// Every car remembers its own colour (one shared colour was saved before)
function savedColor({ id, color }) {
  const saved = localStorage.getItem(`nightRacerCarColor_${id}`) ?? (color === undefined ? localStorage.getItem('nightRacerCarColor') : null);
  const idx = Number(saved ?? color ?? 0);
  return idx in CAR_COLORS ? idx : 0;
}

export function setCarColor(idx) {
  carColorIdx = idx;
  localStorage.setItem(`nightRacerCarColor_${CAR_MODELS[carModelIdx].id}`, carColorIdx);
  applyCarCustomization();
}

export function setCarGloss(g) {
  carGloss = g;
  localStorage.setItem('nightRacerCarGloss', carGloss);
  applyCarCustomization();
}

// ---------- Player car ----------
// player → body (sprung mass: rolls/pitches) + wheels (stay on the road)
export const player = new THREE.Group();
export const body = new THREE.Group();
player.add(body);
scene.add(player);

let rig = null; // the loaded model (see models.js)

// Simple car shown until the model arrives (or if it fails to load)
const fallback = buildCar('sports', CAR_COLORS[carColorIdx]);
player.add(fallback);

export function applyCarCustomization() {
  fallback.userData.setColor(CAR_COLORS[carColorIdx]);
  rig?.setPaint(CAR_COLORS[carColorIdx], carGloss);
}

// ---------- Lights ----------
const underGlow = new THREE.PointLight(0x00fff0, 3, 7);
underGlow.position.set(0, 0.35, 0.4);
player.add(underGlow);
registerNightLight(underGlow, 3, 0);

// raised above the car so it lights the road more than the backs of other cars
const headLight = new THREE.SpotLight(0xfff0d0, 420, 90, 0.4, 1, 1.5);
headLight.position.set(0, 7, 2);
headLight.target.position.set(0, 0, -24);
player.add(headLight, headLight.target);
registerNightLight(headLight, 420, 0);

// ---------- Model selection ----------
let modelRequest = 0;
export async function setCarModel(idx) {
  const id = ++modelRequest;
  carModelIdx = idx;
  const def = CAR_MODELS[idx];
  localStorage.setItem('nightRacerCarModel', def.id);
  carColorIdx = savedColor(def);
  state.box = def.box ?? PLAYER_BOX;
  player.userData.shadow?.removeFromParent();
  player.userData.shadow = contactShadow(def.width ?? 1.8, def.length);
  player.add(player.userData.shadow);
  let next = null;
  try {
    next = await createRig(def, envMap);
  } catch (err) {
    console.warn('تعذر تحميل موديل السيارة — استخدام الموديل البسيط', err);
  }
  if (id !== modelRequest) { next?.dispose(); return; } // a newer choice won
  rig?.dispose();
  rig = next;
  fallback.visible = !rig;
  if (!rig) return;
  body.add(rig.chassis);
  player.add(rig.running);
  applyCarCustomization();
}
setCarModel(carModelIdx);

const onBike = () => !!CAR_MODELS[carModelIdx].bike;

// ---------- Placement ----------
let yaw = 0, roll = 0, pitch = 0, spin = 0;

export function resetPlayer() {
  yaw = roll = pitch = spin = 0;
  placePlayer(0, 0);
}

// Put the car on the road and apply the cosmetic body motion
function placePlayer(dt, move) {
  player.position.set(roadCenterX(0) + state.laneX, roadY(0), 0);
  player.rotation.set(roadPitch(0), roadHeading(0) + yaw + spin, 0);
  body.rotation.set(pitch, 0, roll);
  // suspension: fine road buzz that grows with speed
  const t = performance.now() * 0.001;
  const v = state.speed / state.maxSpeed;
  body.position.y = (Math.sin(t * 31) * 0.006 + Math.sin(t * 17.3) * 0.009) * v;
  // a car squats; a bike pivots on one wheel, so the other one lifts off the road
  body.position.y += onBike() ? Math.abs(pitch) * state.box.halfL * 0.7 : -Math.abs(pitch) * 0.4;
  for (const w of rig?.wheels ?? []) w.rotation.x -= move * 0.7;
  const steer = clamp(-state.lateralVel * 0.025 + roadTurn(-12, 0), -0.5, 0.5);
  for (const p of rig?.pivots ?? []) p.rotation.y = damp(p.rotation.y, steer, 14, dt);
  rig?.setBrake(state.braking);
  fallback.userData.setBrake(state.braking);
}

// Menu / game-over: the car cruises gently (or sits still after a crash)
export function updatePlayerIdle(dt, move) {
  state.braking = state.ended;
  if (!state.ended) {
    state.laneX = damp(state.laneX, 0, 4, dt);
    state.lateralVel = 0;
    yaw = damp(yaw, 0, 4, dt);
    spin = damp(spin, 0, 4, dt);
  }
  roll = damp(roll, 0, 4, dt);
  pitch = damp(pitch, 0, 4, dt);
  placePlayer(dt, move);
}

// ---------- Crash: the car spins out while the world slows down ----------
let spinVel = 0;
export function startSpin(dir) { spinVel = dir * 5.5; }

export function updatePlayerCrash(dt, move) {
  state.speed = damp(state.speed, 0, 2.2, dt);
  spinVel = damp(spinVel, 0, 1.6, dt);
  spin += spinVel * dt;
  state.laneX = clamp(state.laneX + spinVel * 0.5 * dt, -6, 6);
  pitch = damp(pitch, 0.05, 6, dt);
  roll = damp(roll, -spinVel * 0.03, 6, dt);
  state.braking = true;
  placePlayer(dt, move);
}

// ---------- Hit: costs speed and throws the car off line, the race goes on ----------
// hit: an entry of HITS — force: 0.5–2 — side: direction the car is thrown (-1 / 1)
export function bumpPlayer(hit, force, side) {
  const k = 0.6 + 0.4 * force;
  state.speed *= state.nitroMul * Math.pow(hit.speedKept, force);
  state.nitroMul = 1;
  state.nitroActive = false;
  state.nitroTouch = 0;
  state.stunTimer = hit.stun * k;
  state.lateralVel = side * hit.push * k;
  state.longAccel = -45 * k; // nose dives
  yaw += side * hit.yaw * k;
  roll += side * hit.yaw * 0.5 * k;
}

// ---------- Per-frame player update ----------
// Speed control, smooth (oil-aware) steering, body motion.
export function updatePlayer(dt, move) {
  // --- speed control ---
  const prevSpeed = state.speed * state.nitroMul;
  const accelerating = keys.ArrowUp || keys.KeyW;
  state.braking = !!(keys.ArrowDown || keys.KeyS);
  state.stunTimer = Math.max(0, state.stunTimer - dt);
  const stunned = state.stunTimer > 0; // just hit something: brakes only, no power
  if (accelerating && !stunned) state.speed += state.accel * dt;
  else if (state.braking) state.speed -= state.brake * dt;
  else if (!stunned) {
    const rate = state.speed < state.baseCruise ? 16 : state.drag;
    const diff = state.baseCruise - state.speed;
    state.speed += clamp(diff, -rate * dt, rate * dt);
  }
  state.speed = clamp(state.speed, 15, state.maxSpeed);
  state.nitroMul = damp(state.nitroMul, state.nitroActive ? state.nitroBoost : 1, state.nitroActive ? 5 : 2.5, dt);

  // cruise speed slowly rises over time (difficulty)
  state.baseCruise = 45 + Math.min(30, state.elapsed * 0.35);

  // --- steering: a tap moves one lane, holding goes to the edge lane ---
  updateSteering(dt);

  // oil slick: steering becomes slow to respond
  if (state.oilTimer > 0) state.oilTimer -= dt;
  const slippery = state.oilTimer > 0;
  const loose = slippery || stunned;

  // Critically damped spring toward the lane, solved exactly so the motion is
  // identical at any frame rate. Works in road-relative space, so the car
  // never lags behind its lane in curves.
  const omega = loose ? 5 : 9.5;
  const target = LANES[state.targetLane];
  const d = state.laneX - target;
  const tmp = (state.lateralVel + omega * d) * dt;
  const decay = Math.exp(-omega * dt);
  const prevLat = state.lateralVel;
  state.laneX = target + (d + tmp) * decay;
  state.lateralVel = (prevLat - omega * tmp) * decay;

  // --- body motion ---
  const longAccel = dt > 0 ? (state.speed * state.nitroMul - prevSpeed) / dt : 0;
  state.longAccel = damp(state.longAccel, longAccel, 8, dt);
  const curve = roadTurn(-8, 8) * state.speed * state.nitroMul; // centripetal load
  const wobble = loose ? Math.sin(state.elapsed * 22) * (slippery ? 1 : Math.min(1, state.stunTimer)) : 0;

  // nose points into the lane change; a car's body leans to the outside, a bike to the inside
  yaw = damp(yaw, -state.lateralVel * 0.018 + wobble * 0.09, 14, dt);
  const lean = onBike()
    ? clamp(curve * 0.12 - state.lateralVel * 0.034, -0.55, 0.55)
    : clamp(state.lateralVel * 0.006 - curve * 0.03, -0.11, 0.11);
  roll = damp(roll, lean + wobble * (onBike() ? 0.1 : 0.03), 9, dt);
  pitch = damp(pitch, clamp(state.longAccel * 0.0011, -0.055, 0.045), 9, dt);
  placePlayer(dt, move);
}
