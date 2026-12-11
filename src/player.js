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
    playerBodyMat.roughness = carGloss === 1 ? 0.12 : 0.55;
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

  for (const w of glbWheels) w.visible = false;

  for (const child of [...player.children]) {
    if (child.isMesh) child.visible = false;
  }
  player.add(wrapper);
  playerModel = wrapper;

  // Re-apply ground alignment
  wrapper.updateMatrixWorld(true);
  const box3 = new THREE.Box3().setFromObject(wrapper);
  wrapper.position.y -= box3.min.y;

  // Procedural wheels on the player group
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.28, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 });
  const wheelPositions = [
    [-0.85, 0.32, -1.3, true],
    [ 0.85, 0.32, -1.3, true],
    [-0.85, 0.32,  1.3, false],
    [ 0.85, 0.32,  1.3, false],
  ];
  player.userData.wheels = [];
  player.userData.wheelPivots = [];
  for (const [x, y, z, steerable] of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.castShadow = true;
    pivot.add(w);
    player.add(pivot);
    player.userData.wheels.push(w);
    if (steerable) player.userData.wheelPivots.push(pivot);
  }

  applyCarCustomization();
}, undefined, (err) => {
  console.warn('تعذر تحميل موديل السيارة — استخدام الموديل البسيط', err);
});

// ---------- Reset player position ----------
export function resetPlayer() {
  player.position.set(0, 0, 0);
  player.rotation.set(0, 0, 0);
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

  const targetX = roadCenterX(player.position.z) + LANES[state.targetLane];
  const dx = targetX - player.position.x;

  // Smooth steering: critically-damped spring toward the target lane.
  const stiffness = slippery ? 25 : 90;
  const damping = 2 * Math.sqrt(stiffness); // critical damping = no overshoot
  state.lateralVel += (dx * stiffness - state.lateralVel * damping) * dt;
  player.position.x += state.lateralVel * dt;
  // snap when very close to avoid endless micro-oscillation
  if (Math.abs(dx) < 0.01 && Math.abs(state.lateralVel) < 0.05) {
    player.position.x = targetX;
    state.lateralVel = 0;
  }

  // car tilt while changing lanes (extra wobble on oil)
  const wobble = slippery ? Math.sin(state.elapsed * 25) * 0.12 : 0;
  player.rotation.z = THREE.MathUtils.lerp(player.rotation.z, -dx * 0.06 + wobble, 0.2);
  player.rotation.y = THREE.MathUtils.lerp(player.rotation.y, -state.lateralVel * 0.02, 0.2);

  // wheels: spin around X (axle) and steer the front pivots around Y
  const move = state.speed * (state.nitroActive ? state.nitroBoost : 1) * dt;
  const steerAngle = THREE.MathUtils.clamp(-state.lateralVel * 0.02, -0.5, 0.5);
  for (const w of player.userData.wheels || []) w.rotation.x -= move * 0.6;
  for (const p of player.userData.wheelPivots || []) p.rotation.y = steerAngle;
}