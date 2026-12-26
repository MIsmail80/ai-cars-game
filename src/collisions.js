// ============================================================
//  Collisions — enemies, cones, oil slicks, collectibles, near miss
//  All tests run in road-relative space (laneX), so curves don't skew them.
// ============================================================

import * as THREE from 'three';
import {
  HITS, GLANCE_WIDTH, HEALTH_MAX, REPAIR_AMOUNT, LANES, COMBO_MAX, COMBO_WINDOW,
} from './config.js';
import { state } from './state.js';
import { player, bumpPlayer } from './player.js';
import { memory } from './world.js';
import { isRace } from './views.js';
import { enemies } from './enemies.js';
import { obstacles, knockCone } from './obstacles.js';
import { collectibles, removeCollectible } from './collectibles.js';
import { cancelSteer } from './input.js';
import { collectBurst, scrapeBurst } from './effects.js';
import { popup, showCombo, flashDamage } from './hud.js';
import { t } from './i18n.js';
import { Sound } from '../sound.js';

const dxTo = o => Math.abs(o.userData.laneX - state.laneX);

const { clamp } = THREE.MathUtils;
const playerSpeed = () => state.speed * state.nitroMul;

// Hits cost health, speed, and steering. Returns the object whose hit emptied
// the health bar (ends the run), or null.
export function checkCollisions() {
  for (const e of enemies) {
    const u = e.userData;
    const width = state.box.halfW + u.halfW - 0.1;
    const length = state.box.halfL + u.halfL - 0.3;
    const dx = dxTo(e);
    const seen = memory(u);
    const wasBeside = seen.prevDx >= width - 0.01; // came together sideways
    seen.prevDx = dx;
    if (dx >= width || Math.abs(e.position.z) >= length) continue;

    if (wasBeside || width - dx < GLANCE_WIDTH) sideSwipe(e, width);
    else if (e.position.z < 0) rearEnd(e, length);
    else { // tapped from behind by a car that couldn't brake in time
      e.position.z = length;
      u.speed = Math.min(u.speed, playerSpeed());
    }
    if (state.health <= 0) return e;
  }
  for (const o of obstacles) {
    if (o.userData.obstacleType !== 'cone' || o.userData.knock) continue;
    if (dxTo(o) < state.box.halfW + 0.95 && Math.abs(o.position.z) < state.box.halfL + 0.2) {
      knockCone(o, state.speed * 1.2);
      takeHit('cone', playerSpeed(), 1, sideOf(o));
      if (state.health <= 0) return o;
    }
  }
  return null;
}

// Which side of `o` the player is on (random when dead centre)
const sideOf = o => Math.sign(state.laneX - o.userData.laneX) || (Math.random() < 0.5 ? -1 : 1);

// Returns false while still stunned: that is the same accident, not charged twice
function takeHit(kind, impact, mass, side) {
  if (state.stunTimer > 0) return false;
  const hit = HITS[kind];
  const force = clamp((impact / hit.ref) * mass, 0.5, 2);
  const damage = Math.round(hit.damage * force);
  bumpPlayer(hit, force, side);
  state.health = Math.max(0, state.health - damage);
  state.shake = Math.max(state.shake, 0.35 + force * 0.25);
  state.combo = 1;
  state.comboTimer = 0;
  showCombo();
  popup(`-${damage}`, 'hurt');
  flashDamage();
  Sound.bump(force);
  return true;
}

// Ran into the back of a car: it is shoved ahead and the player drops behind it
function rearEnd(e, length) {
  const u = e.userData;
  const before = u.speed;
  const closing = Math.max(0, playerSpeed() - before);
  e.position.z = -length;
  memory(u).bumped = true;
  if (takeHit('rear', closing, u.mass, sideOf(e))) {
    u.speed += closing * 0.25 / u.mass;
    scrapeBurst(player.position.x, 0.7, -state.box.halfL);
  }
  state.speed = Math.min(state.speed, before * 0.85);
  state.nitroMul = 1;
}

// Push the two cars apart and send the player back to the free side
function sideSwipe(e, width) {
  const u = e.userData;
  const side = sideOf(e);
  const overlap = width - dxTo(e);
  const impact = Math.abs(state.lateralVel) + Math.abs(playerSpeed() - u.speed) * 0.2;
  state.laneX += side * overlap / 2;
  u.laneX -= side * overlap / 2;
  memory(u).prevDx = width;
  state.lateralVel = side * HITS.side.push; // always bounces off, even when already stunned
  cancelSteer();

  // nearest lane on this side of the other car
  const free = LANES.map((_, i) => i).filter(i => (LANES[i] - u.laneX) * side >= width);
  if (free.length && !free.includes(state.targetLane)) {
    state.targetLane = side > 0 ? free[0] : free[free.length - 1];
  }

  memory(u).bumped = true;
  u.shove = -side * 3;
  if (!takeHit('side', impact, u.mass, side)) return;
  scrapeBurst(player.position.x - side * state.box.halfW, 0.7, clamp(e.position.z / 2, -1.8, 1.8));
}

export function checkOilSlicks() {
  if (state.oilTimer > 0) return;
  for (const o of obstacles) {
    if (o.userData.obstacleType === 'oil' && dxTo(o) < 1.7 && Math.abs(o.position.z) < 2.2) {
      state.oilTimer = 1.6; // slippery for a moment
      Sound.oil();
      return;
    }
  }
}

// ---------- Combo ----------
function raiseCombo() {
  state.combo = state.comboTimer > 0 ? Math.min(COMBO_MAX, state.combo + 1) : 1;
  state.comboTimer = COMBO_WINDOW;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  showCombo();
}

export function updateCombo(dt) {
  if (state.comboTimer <= 0) return;
  state.comboTimer -= dt;
  if (state.comboTimer <= 0) state.combo = 1;
  showCombo();
}

export function checkCollectibles() {
  for (let i = collectibles.length - 1; i >= 0; i--) {
    const c = collectibles[i];
    if (dxTo(c) > 1.6 || Math.abs(c.position.z) > 2.5) continue;
    if (c.userData.type === 'repair' && state.health < HEALTH_MAX) {
      const healed = Math.min(REPAIR_AMOUNT, HEALTH_MAX - state.health);
      state.health += healed;
      popup(`+${healed}`, 'heal');
      collectBurst(player.position.x, 1.1, -1.5, 0x3dff9a);
      removeCollectible(i);
      Sound.repair();
      continue;
    }
    const bolt = c.userData.type === 'lightning';
    if (isRace()) {
      addNitro(bolt ? 45 : 12);
      takeCollectible(i, bolt);
      continue;
    }
    if (bolt) raiseCombo();
    else if (state.comboTimer > 0) state.comboTimer = COMBO_WINDOW;
    const points = (bolt ? 50 : 10) * state.combo;
    state.score += points;
    popup(`+${points}`, bolt ? 'bolt' : 'coin');
    takeCollectible(i, bolt);
  }
}

function takeCollectible(i, bolt) {
  collectBurst(player.position.x, 1.1, -1.5, bolt ? 0xffe84a : 0xffa62b);
  removeCollectible(i);
  Sound.collect();
}

function addNitro(amount) {
  state.nitro = Math.min(state.nitroMax, state.nitro + amount);
  popup(`+${amount} N₂O`, 'near');
}

// ---------- Near miss ----------
// "Danger" = the car was in the player's path with little time to react.
export function trackNearMiss() {
  for (const e of enemies) {
    const u = e.userData;
    if (e.position.z > 0) continue;
    const closing = Math.max(8, state.speed * state.nitroMul - u.speed);
    const gap = -e.position.z - u.halfL - state.box.halfL;
    if (dxTo(e) < 2.4 && gap < 3 + closing * 0.42) memory(u).danger = state.elapsed;
  }
}

// Called for every overtaken car; true if it counted as a near miss
export function scoreNearMiss(e) {
  const seen = memory(e.userData);
  if (seen.bumped || seen.danger < 0 || state.elapsed - seen.danger > 1.6) return false;
  if (isRace()) { // points win nothing in a race: nitro does
    addNitro(12);
    Sound.nearMiss();
    return true;
  }
  raiseCombo();
  state.nearMissCount++;
  const points = 15 * state.combo;
  state.score += points;
  popup(t('nearMiss', { n: points }), 'near');
  Sound.nearMiss();
  return true;
}
