import { t } from './i18n.js';
import { LANES } from './config.js';
import { award } from './garage.js';
// ============================================================
//  Collisions — enemies, cones, oil slicks, collectibles, near miss
// ============================================================

import { state } from './state.js';
import { player, vehicle } from './player.js';
import { enemies } from './enemies.js';
import { obstacles } from './obstacles.js';
import { collectibles } from './collectibles.js';
import { retire } from './scene.js';
import { nearMissEl } from './hud.js';
import { Sound } from '../sound.js';

// Combined clearance from the player's center to traffic and road hazards.
const car = { width: 1.9, length: 3.6, rear: 1.3, cone: 1.4, coneLength: 2.2, oil: 1.6 };
const bike = { width: 1.3, length: 2.55, rear: .95, cone: .8, coneLength: 1.15, oil: 1.2 };
const clearance = () => vehicle.motorcycle ? bike : car;

// Minimum and maximum effects, interpolated by impact speed.
const impacts = {
  ballHit: { damage: [5, 14], loss: [.12, .28], kick: 5, recovery: .35 },
  coneHit: { damage: [4, 10], loss: [.09, .22], kick: 4, recovery: .32 },
  sideHit: { damage: [8, 20], loss: [.18, .38], kick: 8, recovery: .55 },
  hitFromBehind: { damage: [10, 24], loss: [.15, .34], kick: 7, recovery: .6 },
  rearHit: { damage: [16, 40], loss: [.28, .58], kick: 11, recovery: .9 },
};

export function hitBall() {
  applyImpact('ballHit', state.speed * (state.nitroActive ? state.nitroBoost : 1), 0);
}

function applyImpact(kind, impactSpeed, dx) {
  const profile = impacts[kind];
  const severity = Math.min(1, impactSpeed / 75);
  const scale = ([min, max]) => min + (max - min) * severity;
  const damage = Math.min(state.health, Math.round(scale(profile.damage)));
  state.health -= damage;
  state.speed = Math.max(15, state.speed * (1 - scale(profile.loss)));
  const recovery = profile.recovery * (.55 + .45 * severity);
  state.impactTimer = Math.max(state.impactTimer, recovery);
  state.shake = Math.max(state.shake, .18 + recovery * .6);

  // A centered impact nudges the car inward. Never kick past the outside lane.
  let side = Math.sign(dx) || -Math.sign(state.offset) || 1;
  if (side * state.offset >= LANES.at(-1) - .1) side *= -1;
  state.lateralVel = side * profile.kick * (.5 + .5 * severity);
  if (state.health > 0) {
    Sound.noise(.1 + recovery * .35, .12 + recovery * .3, 1200);
    award(t(kind, { damage }));
  }
}

function contactKind(d, z, dx, previousOffset) {
  const { length, rear } = clearance();
  // Interpolate the lateral gap when either bumper crossed the contact plane.
  if (Math.abs(d.previousZ) >= length) {
    const plane = Math.sign(d.previousZ) * length;
    const fraction = (plane - d.previousZ) / (z - d.previousZ);
    const before = previousOffset - d.previousLaneOffset;
    if (Math.abs(before + (dx - before) * fraction) < rear) {
      return plane < 0 ? 'rearHit' : 'hitFromBehind';
    }
  }
  return 'sideHit';
}

export function checkCollisions(previousOffset) {
  const { width, length, cone, coneLength } = clearance();
  const speed = state.speed * (state.nitroActive ? state.nitroBoost : 1);
  const lateralSpeed = Math.abs(state.lateralVel);
  for (const e of enemies) {
    const d = e.userData;
    const dx = state.offset - d.laneOffset;
    const z = e.position.z;
    if (Math.abs(dx) >= width || Math.abs(z) >= length) {
      d.touching = false;
      continue;
    }
    if (d.touching) continue;
    d.touching = d.scraped = true;
    const kind = contactKind(d, z, dx, previousOffset);
    const closingSpeed = Math.abs(speed - d.speed);
    const force = kind === 'sideHit' ? lateralSpeed * 2 + closingSpeed * .45 : closingSpeed;
    if (kind === 'rearHit') {
      // Push traffic ahead so the cars separate even on a straight, centered hit.
      d.speed = Math.max(d.speed, speed) + 12;
      d.recoilTime = 1;
    } else if (kind === 'hitFromBehind') {
      d.speed = Math.min(d.speed, speed * .4);
      d.recoilTime = 1;
    } else if (kind === 'sideHit') {
      const lane = dx < 0
        ? LANES.findLastIndex(x => x <= d.laneOffset - width)
        : LANES.findIndex(x => x >= d.laneOffset + width);
      if (lane >= 0) state.targetLane = lane;
    }
    // Ignore rapid re-contact with the same car while the impact settles.
    if (state.elapsed < d.nextImpactAt) continue;
    d.nextImpactAt = state.elapsed + 2;
    applyImpact(kind, force * (d.type === 'truck' ? 1.25 : 1), dx);
    if (state.health === 0) return true;
  }
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    if (o.userData.obstacleType !== 'cone') continue;
    if (Math.abs(o.userData.laneOffset - state.offset) < cone && Math.abs(o.position.z) < coneLength) {
      applyImpact('coneHit', speed, state.offset - o.userData.laneOffset);
      retire(o);
      obstacles.splice(i, 1);
      if (state.health === 0) return true;
    }
  }
  return false;
}

export function checkOilSlicks() {
  const px = player.position.x;
  const pz = player.position.z;
  for (const o of obstacles) {
    if (o.userData.obstacleType !== 'oil') continue;
    const dx = Math.abs(o.position.x - px);
    const dz = Math.abs(o.position.z - pz);
    if (dx < clearance().oil && dz < 1.8 && state.oilTimer <= 0) {
      state.oilTimer = 1.6; // slippery for a moment
      Sound.oil();
    }
  }
}

export function checkCollectibles() {
  const px = player.position.x;
  const pz = player.position.z;
  for (let i = collectibles.length - 1; i >= 0; i--) {
    const c = collectibles[i];
    const dx = Math.abs(c.position.x - px);
    const dz = Math.abs(c.position.z - pz);
    if (dx < 1.5 && dz < 2.5) {
      if (c.userData.type === 'repair') {
        const restored = Math.min(25, 100 - state.health);
        state.health += restored;
        award(restored ? t('repaired', { restored }) : t('fullHealth'));
      } else {
        const points = c.userData.type === 'lightning' ? 50 : 25;
        state.score += points;
        award('+' + points, c.userData.type === 'coin' ? 1 : 0);
      }
      retire(c);
      collectibles.splice(i, 1);
      Sound.collect();
      return true;
    }
  }
  return false;
}

export function checkNearMiss() {
  const { width, length } = clearance();
  for (const e of enemies) {
    const d = e.userData;
    if (d.scraped || d.nearMissChecked) continue;
    const dx = Math.abs(d.laneOffset - state.offset);
    if (dx < width + .9 && dx > width && Math.abs(e.position.z) < 3) d.closePass = true;
    // Wait for clearance so a last-second sideswipe never earns a clean pass.
    if (!d.closePass || e.position.z <= length) continue;
    d.nearMissChecked = true;
    state.nearMissCount++;
    state.combo = state.comboTime > state.elapsed ? Math.min(5, state.combo + 1) : 1;
    state.comboTime = state.elapsed + 5;
    const points = 15 * state.combo + 25;
    state.score += points;
    award(t('combo', { combo: state.combo, points }));
    Sound.nearMiss();
    nearMissEl.textContent = state.nearMissCount;
  }
}
