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
import { roadCenterX } from './road.js';
import { keys, moveLane } from './input.js';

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
export const player = buildCar(CAR_COLORS[carColorIdx], true);
player.position.set(0, 0, 0);
scene.add(player);

let playerModel = null;
let playerBodyMat = null;

export function applyCarCustomization() {
  if (playerModel && playerBodyMat) {
    playerBodyMat.color = new THREE.Color(CAR_COLORS[carColorIdx]);
    playerBodyMat.roughness = carGloss === 1 ? 0.24 : 0.55;
    playerBodyMat.metalness = carGloss === 1 ? 0.9 : 0.4;
    return;
  }
  const bodyMat = player.children.find(c => c.isMesh && c.geometry.type === 'BoxGeometry' && c.geometry.parameters.height === 0.7)?.material;
  if (bodyMat) {
    bodyMat.color = new THREE.Color(CAR_COLORS[carColorIdx]);
    bodyMat.roughness = carGloss === 1 ? 0.12 : 0.55;
    bodyMat.metalness = carGloss === 1 ? 0.9 : 0.4;
  }
}
applyCarCustomization();

// ---------- Under glow ----------
const underGlow = new THREE.PointLight(0x00fff0, 1.5, 12);
underGlow.position.set(0, 0.3, 0);
player.add(underGlow);
setUnderGlow(underGlow);

// ---------- GLB model loading ----------
const brakeGlow = new THREE.PointLight(0xff1424, 0, 4);
brakeGlow.position.set(0, .6, 2.4);
const exhaust = new THREE.PointLight(0x36bcff, 0, 5);
exhaust.position.set(-.6, .28, 2.4);
const headlights = new THREE.SpotLight(0xfff5dc, 42, 32, .52, .65);
headlights.position.set(0, .85, -2);
headlights.target.position.set(0, 0, -10);
const loader = new GLTFLoader();
loader.load('models/toyota_ae86.glb', (gltf) => {
  const model = gltf.scene;

  let bodyMesh = null;
  const glbWheels = [];
  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      if (obj.name === 'Car') bodyMesh = obj;
      else if (/^Wheel\d$/.test(obj.name)) glbWheels.push(obj);
    }
  });
  if (!bodyMesh) return;

  const box = new THREE.Box3().setFromObject(bodyMesh);
  const size = new THREE.Vector3();
  box.getSize(size);
  const targetLength = 4.4;
  const scale = targetLength / size.z;

  const wrapper = new THREE.Group();
  wrapper.add(model);
  wrapper.scale.setScalar(scale);
  wrapper.rotation.y = Math.PI;

  wrapper.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(wrapper);
  const center = new THREE.Vector3();
  box2.getCenter(center);
  wrapper.position.x -= center.x;
  wrapper.position.z -= center.z;
  wrapper.position.y -= box2.min.y;

  if (bodyMesh.material) {
    playerBodyMat = bodyMesh.material.clone();
    bodyMesh.material = playerBodyMat;
  }

  for (const child of [...player.children]) {
    if (!child.isLight && !variants.includes(child)) child.visible = false;
  }
  // Keep wheel meshes in vehicle space while the suspension moves the shell.
  const rig = new THREE.Group();
  rig.add(wrapper);
  player.userData.wheels = [];
  player.userData.wheelPivots = [];
  for (const mesh of glbWheels) {
    const bounds = new THREE.Box3().setFromObject(mesh, true);
    const pivot = new THREE.Group(), axle = new THREE.Group();
    bounds.getCenter(pivot.position);
    axle.userData.radius = Math.max(0.1, (bounds.max.y - bounds.min.y) / 2);
    rig.add(pivot);
    pivot.add(axle);
    axle.attach(mesh);
    player.userData.wheels.push(axle);
    if (pivot.position.z < 0) player.userData.wheelPivots.push(pivot);
  }
  player.add(brakeGlow, exhaust, headlights, headlights.target);
  player.userData.rig = rig;
  player.add(rig);
  playerModel = wrapper;
  applyCarCustomization();
}, undefined, (err) => {
  console.warn('تعذر تحميل موديل السيارة — استخدام الموديل البسيط', err);
});

// ---------- Reset player position ----------
export function resetPlayer() {
  player.position.set(0, 0, 0);
  player.rotation.set(0, 0, 0);
  for (const model of [playerModel,...variants]) {
    if (model) model.rotation.x = model.rotation.z = 0;
  }
  brakeGlow.intensity = .45;
  exhaust.intensity = 0;
}

// ---------- Per-frame player update ----------
// Speed control, lane key-repeat, smooth (oil-aware) steering, tilt, wheels.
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
  // Holding the key changes lane immediately, then keeps advancing lanes
  // every laneRepeatDelay seconds.
  if (keys['ArrowLeft'] || keys['KeyA']) {
    state._leftHoldTime += dt;
    if (!state._leftHeld || state._leftHoldTime > state.laneRepeatDelay) {
      moveLane(-1);
      state._leftHeld = true;
      state._leftHoldTime = 0;
    }
  } else { state._leftHeld = false; state._leftHoldTime = 0; }
  if (keys['ArrowRight'] || keys['KeyD']) {
    state._rightHoldTime += dt;
    if (!state._rightHeld || state._rightHoldTime > state.laneRepeatDelay) {
      moveLane(1);
      state._rightHeld = true;
      state._rightHoldTime = 0;
    }
  } else { state._rightHeld = false; state._rightHoldTime = 0; }

  // oil slick: steering becomes slippery and slow to respond
  if (state.oilTimer > 0) state.oilTimer -= dt;
  const slippery = state.oilTimer > 0;

  const target = LANES[state.targetLane];
  const omega = slippery ? 5 : state.handling;
  const error = state.offset - target;
  const decay = Math.exp(-omega * dt);
  const impulse = state.lateralVel + omega * error;
  state.offset = target + (error + impulse * dt) * decay;
  state.lateralVel = (state.lateralVel - omega * impulse * dt) * decay;
  player.position.x = roadCenterX(0) + state.offset;
  const turn = Math.atan2(roadCenterX(-5) - roadCenterX(0), 5);
  const steer = THREE.MathUtils.clamp(state.lateralVel * .013, -.23, .23);
  const damp = THREE.MathUtils.damp;
  player.rotation.y = damp(player.rotation.y, -turn - steer, 14, dt);
  const shell = variants[state.car] || playerModel || player;
  shell.rotation.z = damp(shell.rotation.z, steer * .32 +
    (slippery ? Math.sin(state.elapsed * 14) * .065 : 0), 10, dt);
  shell.rotation.x = damp(shell.rotation.x, braking ? -.038 :
    state.nitroActive ? .035 : accelerating ? .018 : 0, 8, dt);
  brakeGlow.intensity = braking ? 6 : .45;
  exhaust.intensity = state.nitroActive ? 8 : 0;

  // wheels: spin around X (axle) and steer the front pivots around Y
  const move = state.speed * (state.nitroActive ? state.nitroBoost : 1) * dt;
  const steerAngle = THREE.MathUtils.clamp(-state.lateralVel * 0.02, -0.5, 0.5);
  for (const w of (variants[state.car] || player).userData.wheels || []) w.rotation.x -= move / (w.userData.radius || .32);
  for (const p of player.userData.wheelPivots || []) p.rotation.y = steerAngle;
}
const variants = [null, buildCar(0xff7421), buildCar(0x80e4ff)];
variants.slice(1).forEach((car,i) => {
  car.visible = false;
  car.scale.set(.96, i ? 1.08 : .8, i ? 1 : .92);
  if (i) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.2,.1,.42),new THREE.MeshStandardMaterial({color:0x172132}));
    wing.position.set(0,1.55,1.9);
    car.add(wing);
  }
  player.add(car);
});
export function showVehicle() {
  if (!playerModel) return;
  player.userData.rig.visible = !state.car;
  variants.slice(1).forEach((car,i) => {
    car.visible = state.car === i+1;
    if (car.visible) {
      car.userData.paint.color.setHex(CAR_COLORS[carColorIdx]);
      car.userData.paint.roughness = carGloss ? .28 : .55;
    }
  });
}
