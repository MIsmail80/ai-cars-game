// ============================================================
//  Player — car instance, GLB model loading, customization, driving feel
// ============================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CAR_COLORS, LANES } from './config.js';
import { buildCar, contactShadow, wheelGeometry, wheelMat, tailMat, brakeMat } from './car.js';
import { scene, envMap } from './scene.js';
import { registerNightLight } from './daynight.js';
import { state } from './state.js';
import { roadCenterX, roadHeading } from './road.js';
import { keys, moveLane } from './input.js';

const { damp, clamp } = THREE.MathUtils;

// ---------- Customization state ----------
const savedColorIdx = Number(localStorage.getItem('nightRacerCarColor') || 0);
const savedGloss = Number(localStorage.getItem('nightRacerCarGloss') || 0);
export let carColorIdx = Number.isInteger(savedColorIdx) && savedColorIdx >= 0 && savedColorIdx < CAR_COLORS.length ? savedColorIdx : 0;
export let carGloss = savedGloss === 1 ? 1 : 0;

export function setCarColor(idx) {
  carColorIdx = idx;
  localStorage.setItem('nightRacerCarColor', carColorIdx);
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
player.add(body, contactShadow(1.8, 4.4));
scene.add(player);

let wheels = [];
let wheelPivots = [];
let paintMat = null;
let brakeLights = [];

// Simple car shown until the GLB arrives (or if it fails to load)
const fallback = buildCar('sports', CAR_COLORS[carColorIdx]);
player.add(fallback);

export function applyCarCustomization() {
  fallback.userData.setColor(CAR_COLORS[carColorIdx]);
  if (!paintMat) return;
  paintMat.color.set(CAR_COLORS[carColorIdx]);
  paintMat.roughness = carGloss ? 0.1 : 0.5;
  paintMat.metalness = carGloss ? 0.75 : 0.2;
  paintMat.envMapIntensity = carGloss ? 1.6 : 0.6;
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

// ---------- GLB model loading ----------
new GLTFLoader().load('models/toyota_ae86.glb', (gltf) => {
  const model = gltf.scene;
  let bodyMesh = null;
  model.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    if (obj.name === 'Car') bodyMesh = obj;
    else if (/^Wheel\d$/.test(obj.name)) obj.visible = false;
  });
  if (!bodyMesh) return;

  // scale to 4.4 units long, face -Z, centre on the origin, rest on the ground
  const size = new THREE.Box3().setFromObject(bodyMesh).getSize(new THREE.Vector3());
  const wrapper = new THREE.Group();
  wrapper.add(model);
  wrapper.scale.setScalar(4.4 / size.z);
  wrapper.rotation.y = Math.PI;
  wrapper.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(wrapper);
  const center = bounds.getCenter(new THREE.Vector3());
  wrapper.position.set(-center.x, -bounds.min.y, -center.z);

  paintMat = bodyMesh.material.clone();
  paintMat.envMap = envMap;
  bodyMesh.material = paintMat;

  fallback.visible = false;
  body.add(wrapper);

  // tail lights light up under braking
  for (const x of [-0.56, 0.56]) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.04), tailMat);
    light.position.set(x, 0.78, 2.1);
    body.add(light);
    brakeLights.push(light);
  }

  // Procedural wheels on the player group (the body moves over them)
  const wheelGeo = wheelGeometry(0.33, 0.24);
  for (const [x, z, steerable] of [[-0.78, -1.3, true], [0.78, -1.3, true], [-0.78, 1.3, false], [0.78, 1.3, false]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.33, z);
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.castShadow = true;
    pivot.add(w);
    player.add(pivot);
    wheels.push(w);
    if (steerable) wheelPivots.push(pivot);
  }
  applyCarCustomization();
}, undefined, (err) => {
  console.warn('تعذر تحميل موديل السيارة — استخدام الموديل البسيط', err);
});

// ---------- Placement ----------
let yaw = 0, roll = 0, pitch = 0, spin = 0;

export function resetPlayer() {
  yaw = roll = pitch = spin = 0;
  placePlayer(0, 0);
}

// Put the car on the road and apply the cosmetic body motion
function placePlayer(dt, move) {
  player.position.set(roadCenterX(0) + state.laneX, 0, 0);
  player.rotation.y = roadHeading(0) + yaw + spin;
  body.rotation.set(pitch, 0, roll);
  // suspension: fine road buzz that grows with speed
  const t = performance.now() * 0.001;
  const v = state.speed / state.maxSpeed;
  body.position.y = (Math.sin(t * 31) * 0.006 + Math.sin(t * 17.3) * 0.009) * v - Math.abs(pitch) * 0.4;
  for (const w of wheels) w.rotation.x -= move * 0.7;
  const steer = clamp(-state.lateralVel * 0.025 + roadHeading(-12) - roadHeading(0), -0.5, 0.5);
  for (const p of wheelPivots) p.rotation.y = damp(p.rotation.y, steer, 14, dt);
  for (const l of brakeLights) l.material = state.braking ? brakeMat : tailMat;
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

function holdSteer(codes, dir, held, time, dt) {
  if (!codes.some(c => keys[c])) {
    state[held] = false;
    state[time] = 0;
    return;
  }
  state[time] += dt;
  if (!state[held] || state[time] > state.laneRepeatDelay) {
    moveLane(dir);
    state[held] = true;
    state[time] = 0;
  }
}

// ---------- Per-frame player update ----------
// Speed control, lane key-repeat, smooth (oil-aware) steering, body motion.
export function updatePlayer(dt, move) {
  // --- speed control ---
  const prevSpeed = state.speed * state.nitroMul;
  const accelerating = keys.ArrowUp || keys.KeyW;
  state.braking = !!(keys.ArrowDown || keys.KeyS);
  if (accelerating) state.speed += state.accel * dt;
  else if (state.braking) state.speed -= state.brake * dt;
  else {
    const rate = state.speed < state.baseCruise ? 16 : state.drag;
    const diff = state.baseCruise - state.speed;
    state.speed += clamp(diff, -rate * dt, rate * dt);
  }
  state.speed = clamp(state.speed, 15, state.maxSpeed);
  state.nitroMul = damp(state.nitroMul, state.nitroActive ? state.nitroBoost : 1, state.nitroActive ? 5 : 2.5, dt);

  // cruise speed slowly rises over time (difficulty)
  state.baseCruise = 45 + Math.min(30, state.elapsed * 0.35);

  // --- steering: press changes lane at once, holding keeps advancing ---
  holdSteer(['ArrowLeft', 'KeyA'], -1, '_leftHeld', '_leftHoldTime', dt);
  holdSteer(['ArrowRight', 'KeyD'], 1, '_rightHeld', '_rightHoldTime', dt);

  // oil slick: steering becomes slow to respond
  if (state.oilTimer > 0) state.oilTimer -= dt;
  const slippery = state.oilTimer > 0;

  // Critically damped spring toward the lane, solved exactly so the motion is
  // identical at any frame rate. Works in road-relative space, so the car
  // never lags behind its lane in curves.
  const omega = slippery ? 5 : 9.5;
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
  const curve = (roadHeading(-8) - roadHeading(8)) * state.speed * state.nitroMul; // centripetal load
  const wobble = slippery ? Math.sin(state.elapsed * 22) : 0;

  // nose points into the lane change; body leans to the outside
  yaw = damp(yaw, -state.lateralVel * 0.018 + wobble * 0.09, 14, dt);
  roll = damp(roll, clamp(state.lateralVel * 0.006 - curve * 0.03, -0.11, 0.11) + wobble * 0.03, 9, dt);
  pitch = damp(pitch, clamp(state.longAccel * 0.0011, -0.055, 0.045), 9, dt);
  placePlayer(dt, move);
}
