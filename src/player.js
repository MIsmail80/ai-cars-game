// ============================================================
//  Player — car instance, GLB model loading, customization, wheels
// ============================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CAR_COLORS, LANES } from './config.js';
import { buildCar } from './car.js';
import { scene } from './scene.js';
import { setUnderGlow } from './daynight.js';
import { state } from './state.js';
import { roadCenterX, roadPitch } from './road.js';
import { keys } from './input.js';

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
export const player = new THREE.Group();
scene.add(player);
export let vehicle = null;

function applyCarCustomization() {
  if (!vehicle?.paint) return;
  const { paint } = vehicle;
  paint.color.setHex(CAR_COLORS[carColorIdx]);
  paint.roughness = carGloss ? .24 : .55;
  paint.metalness = carGloss ? .9 : .4;
}

// ---------- Under glow ----------
const underGlow = new THREE.PointLight(0x00fff0, 1.5, 12);
underGlow.position.set(0, 0.3, 0);
player.add(underGlow);
setUnderGlow(underGlow);
export function setDriverGlow(color) { underGlow.color.set(color); }

// ---------- GLB model loading ----------
const brakeGlow = new THREE.PointLight(0xff1424, 0, 4);
brakeGlow.position.set(0, .6, 2.4);
const exhaust = new THREE.PointLight(0x36bcff, 0, 5);
exhaust.position.set(-.6, .28, 2.4);
const headlights = new THREE.SpotLight(0xfff5dc, 42, 32, .52, .65);
headlights.position.set(0, .85, -2);
headlights.target.position.set(0, 0, -10);
const loader = new GLTFLoader();
player.add(brakeGlow, exhaust, headlights, headlights.target);

function simpleCar(style) {
  const root = buildCar(CAR_COLORS[carColorIdx], true, style);
  if (style) root.scale.set(.96, style === 'gt' ? 1.08 : .8, style === 'gt' ? 1 : .92);
  return { root, shell: root, paint: root.userData.paint, wheels: root.userData.wheels, pivots: [] };
}

async function loadModel(entry) {
  const { scene: model } = await loader.loadAsync(entry.file);
  const root = new THREE.Group();
  const shell = new THREE.Group();
  root.add(shell);
  shell.add(model);
  shell.rotation.y = entry.yaw ?? Math.PI;
  let body;
  const tires = [];
  model.traverse(obj => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    if (obj.name === (entry.paint ?? 'Car')) body = obj;
    else if (/^Wheel\d+$/i.test(obj.name)) tires.push(obj);
  });
  const bounds = new THREE.Box3().setFromObject(shell, true);
  const length = bounds.max.z - bounds.min.z;
  if (!(length > 0)) throw Error('Empty car model');
  // The crouched rider's helmet should be level with a sedan roof (1.55).
  const roadLength = entry.motorcycle ? 1.85 : 4.4;
  shell.scale.setScalar(roadLength / length);
  bounds.setFromObject(shell, true);
  const center = bounds.getCenter(new THREE.Vector3());
  shell.position.set(-center.x, -bounds.min.y, -center.z);
  root.updateMatrixWorld(true);

  let paint;
  if (body?.material.color) {
    paint = body.material.clone();
    body.material = paint;
  }
  // Keep the axles level while the shell leans under steering and braking.
  const wheels = [], pivots = [];
  for (const tire of tires) {
    bounds.setFromObject(tire, true);
    const pivot = new THREE.Group(), axle = new THREE.Group();
    bounds.getCenter(pivot.position);
    axle.userData.radius = Math.max(.1, (bounds.max.y - bounds.min.y) / 2);
    root.add(pivot);
    pivot.add(axle);
    axle.attach(tire);
    wheels.push(axle);
    if (pivot.position.z < 0) pivots.push(pivot);
  }
  return { root, shell, paint, wheels, pivots, roadLength, motorcycle: entry.motorcycle };
}

// Load only browsed models. A slow previous request must never replace a later choice.
const cache = new Map();
let request = 0;
export async function showVehicle(entry) {
  const ticket = ++request;
  if (!cache.has(entry.id)) {
    cache.set(entry.id, entry.file ? loadModel(entry) : simpleCar(entry.style));
  }
  let next;
  try {
    next = await cache.get(entry.id);
  } catch (error) {
    cache.delete(entry.id);
    console.warn('تعذر تحميل السيارة', error);
    next = { ...simpleCar(), fallback: true };
  }
  if (ticket !== request) return;
  vehicle?.root.removeFromParent();
  vehicle = next;
  applyCarCustomization();
  resetPlayer();
  return vehicle;
}

export function resetPlayer() {
  player.position.set(0, 0, 0);
  player.rotation.set(0, 0, 0);
  if (vehicle) {
    if (!state.showroom) player.add(vehicle.root);
    vehicle.root.rotation.z = 0;
    brakeGlow.position.z = vehicle.motorcycle ? vehicle.roadLength / 2 + .1 : 2.4;
    headlights.position.z = vehicle.motorcycle ? -vehicle.roadLength / 2 : -2;
    exhaust.position.set(vehicle.motorcycle ? 0 : -.6, .28, brakeGlow.position.z);
    vehicle.shell.rotation.x = vehicle.shell.rotation.z = 0;
    for (const pivot of vehicle.pivots) pivot.rotation.y = 0;
    for (const wheel of vehicle.wheels) wheel.rotation.x = 0;
  }
  brakeGlow.intensity = .45;
  exhaust.intensity = 0;
}

// ---------- Per-frame player update ----------
// Speed control, smooth (oil-aware) steering, tilt, wheels.
// The caller is responsible for nitro state, world scroll, and score.
export function updatePlayer(dt) {
  // --- speed control ---
  const accelerating = keys['ArrowUp'] || keys['KeyW'];
  const braking = keys['ArrowDown'] || keys['KeyS'];
  if (accelerating) state.speed += state.accel * dt;
  else if (braking) state.speed -= state.brake * dt;
  else {
    // drift toward cruise speed
    state.speed += Math.sign(state.baseCruise - state.speed) * state.drag * dt;
    if (Math.abs(state.speed - state.baseCruise) < state.drag * dt) state.speed = state.baseCruise;
  }
  state.speed = THREE.MathUtils.clamp(state.speed, 15, state.maxSpeed);

  // cruise speed slowly rises over time (difficulty)
  state.baseCruise = 45 + Math.min(30, state.elapsed * 0.35);

  // --- steering ---
  // oil slick: steering becomes slippery and slow to respond
  if (state.oilTimer > 0) state.oilTimer -= dt;
  const slippery = state.oilTimer > 0;

  const target = LANES[state.targetLane];
  // Steering stays responsive and gradually returns to full strength after a hit.
  state.impactTimer = Math.max(0, state.impactTimer - dt);
  const omega = slippery ? 5 : state.handling * (1 - .5 * state.impactTimer);
  const error = state.offset - target;
  const decay = Math.exp(-omega * dt);
  const impulse = state.lateralVel + omega * error;
  state.offset = target + (error + impulse * dt) * decay;
  state.lateralVel = (state.lateralVel - omega * impulse * dt) * decay;
  player.position.x = roadCenterX(0) + state.offset;
  const turn = Math.atan2(roadCenterX(-5) - roadCenterX(0), 5);
  const steer = THREE.MathUtils.clamp(state.lateralVel * .013, -.23, .23);
  const damp = THREE.MathUtils.damp;
  player.rotation.x = roadPitch(0);
  player.rotation.y = damp(player.rotation.y, -turn - steer, 14, dt);
  const { root, shell, wheels, pivots, motorcycle } = vehicle;
  // Bank the rider, frame and both axles together toward the new lane.
  const leaning = motorcycle ? root : shell;
  leaning.rotation.z = damp(leaning.rotation.z, steer * (motorcycle ? -1.65 : .32) +
    (slippery ? Math.sin(state.elapsed * 14) * .065 : 0), 10, dt);
  shell.rotation.x = damp(shell.rotation.x, braking ? -.038 :
    state.nitroActive ? .035 : accelerating ? .018 : 0, 8, dt);
  brakeGlow.intensity = braking ? 6 : .45;
  exhaust.intensity = state.nitroActive ? 8 : 0;

  // wheels: spin around X (axle) and steer the front pivots around Y
  const move = state.speed * (state.nitroActive ? state.nitroBoost : 1) * dt;
  const steerAngle = THREE.MathUtils.clamp(-state.lateralVel * 0.02, -0.5, 0.5);
  for (const w of wheels) w.rotation.x -= move / (w.userData.radius || .32);
  for (const p of pivots) p.rotation.y = motorcycle ? steerAngle * .25 : steerAngle;
}
