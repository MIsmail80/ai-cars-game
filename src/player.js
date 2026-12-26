// ============================================================
//  Player — the cars of the players, their customization, driving feel
// ============================================================

import * as THREE from 'three';
import { CAR_COLORS, CAR_MODELS, LANES, PLAYER_BOX } from './config.js';
import { buildCar, contactShadow } from './car.js';
import { createRig } from './models.js';
import { scene, envMap } from './scene.js';
import { registerNightLight } from './daynight.js';
import { state } from './state.js';
import { onSeat, perSeat } from './seats.js';
import { roadCenterX, roadHeading, roadPitch, roadTurn, roadY } from './road.js';
import { controls, updateSteering } from './input.js';

const { damp, clamp } = THREE.MathUtils;

// ---------- A car on the road: of a player here, or of one far away ----------
// group → body (sprung mass: rolls/pitches) + wheels (stay on the road)
export class Car {
  constructor() {
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.fallback = buildCar('sports', 0xffffff); // shown until the model arrives (or if it fails to load)
    this.group.add(this.body, this.fallback);
    this.def = CAR_MODELS[0];
    this.rig = null;
    this.request = 0;
    this.settle();
    scene.add(this.group);
  }

  async setModel(def, hex, gloss) {
    const id = ++this.request;
    this.def = def;
    this.setPaint(hex, gloss);
    this.group.userData.shadow?.removeFromParent();
    this.group.userData.shadow = contactShadow(def.width ?? 1.8, def.length);
    this.group.add(this.group.userData.shadow);
    let next = null;
    try {
      next = await createRig(def, envMap);
    } catch (err) {
      console.warn('تعذر تحميل موديل السيارة — استخدام الموديل البسيط', err);
    }
    if (id !== this.request) { next?.dispose(); return; } // a newer choice won
    this.rig?.dispose();
    this.rig = next;
    this.fallback.visible = !next;
    if (!next) return;
    this.body.add(next.chassis);
    this.group.add(next.running);
    next.setPaint(...this.paint);
  }

  setPaint(hex, gloss) {
    this.paint = [hex, gloss];
    this.fallback.userData.setColor(hex);
    this.rig?.setPaint(hex, gloss);
  }

  get box() { return this.def.box ?? PLAYER_BOX; }

  // back to rest: no lean, no spin
  settle() { this.yaw = this.roll = this.pitch = this.spin = this.spinVel = 0; }

  // Put the car on the road, z units behind the seat in use
  place(laneX, z = 0) {
    this.group.position.set(roadCenterX(z) + laneX, roadY(z), z);
    this.group.rotation.set(roadPitch(z), roadHeading(z) + this.yaw + this.spin, 0);
  }

  // The cosmetic motion of the body and the wheels. m: speed, lateralVel, braking
  pose(m, dt, move) {
    this.body.rotation.set(this.pitch, 0, this.roll);
    // suspension: fine road buzz that grows with speed
    const t = performance.now() * 0.001;
    const v = m.speed / state.maxSpeed;
    this.body.position.y = (Math.sin(t * 31) * 0.006 + Math.sin(t * 17.3) * 0.009) * v;
    // a car squats; a bike pivots on one wheel, so the other one lifts off the road
    this.body.position.y += this.def.bike ? Math.abs(this.pitch) * this.box.halfL * 0.7 : -Math.abs(this.pitch) * 0.4;
    for (const w of this.rig?.wheels ?? []) w.rotation.x -= move * 0.7;
    const steer = clamp(-m.lateralVel * 0.025 + roadTurn(-12, 0), -0.5, 0.5);
    for (const p of this.rig?.pivots ?? []) p.rotation.y = damp(p.rotation.y, steer, 14, dt);
    this.rig?.setBrake(m.braking);
    this.fallback.userData.setBrake(m.braking);
  }

  // The nose points into a lane change; a car's body leans to the outside, a bike to the inside
  lean(lateralVel, curve, wobble, dt) {
    this.yaw = damp(this.yaw, -lateralVel * 0.018 + wobble * 0.09, 14, dt);
    const lean = this.def.bike
      ? clamp(curve * 0.12 - lateralVel * 0.034, -0.55, 0.55)
      : clamp(lateralVel * 0.006 - curve * 0.03, -0.11, 0.11);
    this.roll = damp(this.roll, lean + wobble * (this.def.bike ? 0.1 : 0.03), 9, dt);
  }

  dispose() {
    this.request++;
    this.rig?.dispose();
    this.group.removeFromParent();
  }
}

// ---------- The players' cars ----------
export const cars = perSeat(() => new Car());
export let player = cars(0).group; // of the seat in use
onSeat((i) => { player = cars(i).group; });

// ---------- Lights: one set, on the car whose view is being drawn ----------
const lights = new THREE.Group();
const underGlow = new THREE.PointLight(0x00fff0, 3, 7);
underGlow.position.set(0, 0.35, 0.4);
registerNightLight(underGlow, 3, 0);
// raised above the car so it lights the road more than the backs of other cars
const headLight = new THREE.SpotLight(0xfff0d0, 420, 90, 0.4, 1, 1.5);
headLight.position.set(0, 7, 2);
headLight.target.position.set(0, 0, -24);
registerNightLight(headLight, 420, 0);
lights.add(underGlow, headLight, headLight.target);
lights.matrixAutoUpdate = false;
scene.add(lights);
// They follow the car instead of being part of it: when a car blinks after a wreck, lights
// that come and go would have the graphics card rebuild every shader, and the game stops for that.
export function takeLights() {
  if (player.matrixAutoUpdate) player.updateMatrix();
  lights.matrix.copy(player.matrix);
  lights.matrixWorldNeedsUpdate = true;
}

// ---------- Customization: each player's own car, and every car's own colour ----------
const suffix = who => (who ? '_p2' : '');
const DEFAULT_MODEL = ['ae86', 'wasp'];
const modelIndex = id => CAR_MODELS.findIndex(m => m.id === id);

function savedColor({ id, color }, who) {
  const legacy = who === 0 && color === undefined ? localStorage.getItem('nightRacerCarColor') : null; // one shared colour was saved before
  const idx = Number(localStorage.getItem(`nightRacerCarColor_${id}${suffix(who)}`) ?? legacy ?? color ?? 0);
  return idx in CAR_COLORS ? idx : 0;
}

function savedChoice(who) {
  const saved = modelIndex(localStorage.getItem(`nightRacerCarModel${suffix(who)}`));
  const model = saved < 0 ? modelIndex(DEFAULT_MODEL[who]) : saved;
  return {
    model,
    color: savedColor(CAR_MODELS[model], who),
    gloss: localStorage.getItem(`nightRacerCarGloss${suffix(who)}`) === '1' ? 1 : 0,
  };
}
const choices = perSeat(savedChoice);
export const carChoice = who => choices(who);

// The player whose car the menu is changing
let editing = 0;
export let { model: carModelIdx, color: carColorIdx, gloss: carGloss } = choices(0);
function refresh() { ({ model: carModelIdx, color: carColorIdx, gloss: carGloss } = choices(editing)); }
export function editCar(who) { editing = who; refresh(); }

export function setCarColor(idx) {
  choices(editing).color = idx;
  localStorage.setItem(`nightRacerCarColor_${CAR_MODELS[carModelIdx].id}${suffix(editing)}`, idx);
  refresh();
  cars(editing).setPaint(CAR_COLORS[idx], carGloss);
}

export function setCarGloss(g) {
  choices(editing).gloss = g;
  localStorage.setItem(`nightRacerCarGloss${suffix(editing)}`, g);
  refresh();
  cars(editing).setPaint(CAR_COLORS[carColorIdx], g);
}

export function setCarModel(idx) {
  const choice = choices(editing);
  choice.model = idx;
  choice.color = savedColor(CAR_MODELS[idx], editing);
  localStorage.setItem(`nightRacerCarModel${suffix(editing)}`, CAR_MODELS[idx].id);
  refresh();
  loadCar(editing);
}

export function loadCar(who) {
  const { model, color, gloss } = choices(who);
  return cars(who).setModel(CAR_MODELS[model], CAR_COLORS[color], gloss);
}
export const firstCar = loadCar(0);

// ---------- Placement ----------
export function resetPlayer(lane = 1) {
  const car = cars();
  car.settle();
  car.group.visible = true;
  state.box = car.box;
  state.targetLane = lane;
  state.laneX = LANES[lane];
  finish(0, 0);
}

function finish(dt, move) {
  cars().place(state.laneX);
  cars().pose(state, dt, move);
}

// Before the start / results: the car rests
export function updatePlayerIdle(dt, move) {
  const car = cars();
  state.braking = state.ended;
  car.roll = damp(car.roll, 0, 4, dt);
  car.pitch = damp(car.pitch, 0, 4, dt);
  finish(dt, move);
}

// ---------- Crash: the car spins out ----------
export function startSpin(dir) { cars().spinVel = dir * 5.5; }

export function updatePlayerCrash(dt, move) {
  const car = cars();
  state.speed = damp(state.speed, 0, 2.2, dt);
  car.spinVel = damp(car.spinVel, 0, 1.6, dt);
  car.spin += car.spinVel * dt;
  state.laneX = clamp(state.laneX + car.spinVel * 0.5 * dt, -6, 6);
  car.pitch = damp(car.pitch, 0.05, 6, dt);
  car.roll = damp(car.roll, -car.spinVel * 0.03, 6, dt);
  state.braking = true;
  finish(dt, move);
}

// ---------- Hit: costs speed and throws the car off line, the race goes on ----------
// hit: an entry of HITS — force: 0.5–2 — side: direction the car is thrown (-1 / 1)
export function bumpPlayer(hit, force, side) {
  const car = cars();
  const k = 0.6 + 0.4 * force;
  state.speed *= state.nitroMul * Math.pow(hit.speedKept, force);
  state.nitroMul = 1;
  state.nitroActive = false;
  state.nitroTouch = 0;
  state.stunTimer = hit.stun * k;
  state.lateralVel = side * hit.push * k;
  state.longAccel = -45 * k; // nose dives
  car.yaw += side * hit.yaw * k;
  car.roll += side * hit.yaw * 0.5 * k;
}

// ---------- Per-frame player update ----------
// Speed control, smooth (oil-aware) steering, body motion.
export function updatePlayer(dt, move) {
  // --- speed control ---
  const prevSpeed = state.speed * state.nitroMul;
  const { gas, brake } = controls();
  state.braking = brake;
  state.stunTimer = Math.max(0, state.stunTimer - dt);
  const stunned = state.stunTimer > 0; // just hit something: brakes only, no power
  if (gas && !stunned) state.speed += state.accel * dt;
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
  const car = cars();
  const longAccel = dt > 0 ? (state.speed * state.nitroMul - prevSpeed) / dt : 0;
  state.longAccel = damp(state.longAccel, longAccel, 8, dt);
  const curve = roadTurn(-8, 8) * state.speed * state.nitroMul; // centripetal load
  const wobble = loose ? Math.sin(state.elapsed * 22) * (slippery ? 1 : Math.min(1, state.stunTimer)) : 0;
  car.lean(state.lateralVel, curve, wobble, dt);
  car.pitch = damp(car.pitch, clamp(state.longAccel * 0.0011, -0.055, 0.045), 9, dt);
  finish(dt, move);
}
