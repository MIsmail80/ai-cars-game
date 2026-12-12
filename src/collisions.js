import { award } from './garage.js';
// ============================================================
//  Collisions — enemies, cones, oil slicks, collectibles, near miss
// ============================================================

import { state } from './state.js';
import { player } from './player.js';
import { enemies } from './enemies.js';
import { obstacles } from './obstacles.js';
import { collectibles } from './collectibles.js';
import { retire } from './scene.js';
import { nearMissEl } from './hud.js';
import { Sound } from '../sound.js';

export function checkCollisions() {
  const px = player.position.x;
  const pz = player.position.z;
  for (const e of enemies) {
    const dx = Math.abs(e.position.x - px);
    const dz = Math.abs(e.position.z - pz);
    if (dx < 1.9 && dz < 3.6) return true;
  }
  // cones are solid obstacles
  for (const o of obstacles) {
    if (o.userData.obstacleType !== 'cone') continue;
    const dx = Math.abs(o.position.x - px);
    const dz = Math.abs(o.position.z - pz);
    if (dx < 1.4 && dz < 2.2) return true;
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
    if (dx < 1.6 && dz < 1.8 && state.oilTimer <= 0) {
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
      const points = c.userData.type === 'lightning' ? 50 : 25;
      state.score += points;
      award('+' + points, c.userData.type === 'coin' ? 1 : 0);
      retire(c);
      collectibles.splice(i, 1);
      Sound.collect();
      return true;
    }
  }
  return false;
}

export function checkNearMiss() {
  const px = player.position.x;
  const pz = player.position.z;
  for (const e of enemies) {
    const dx = Math.abs(e.position.x - px);
    const dz = Math.abs(e.position.z - pz);
    if (e.position.z > 3.6 && !e.userData.perfect && e.userData.nearMissChecked) {
      e.userData.perfect = true;
      state.score += 25;
      award('تجاوز متقن +25');
    }
    if (dx < 2.8 && dx > 1.9 && dz < 3.0) {
      if (!e.userData.nearMissChecked) {
        e.userData.nearMissChecked = true;
        state.nearMissCount++;
        state.combo = state.comboTime > state.elapsed ? Math.min(5,state.combo+1) : 1;
        state.comboTime = state.elapsed + 5;
        state.score += 15 * state.combo;
        award('مرور قريب ×' + state.combo + '  +' + 15 * state.combo);
        Sound.nearMiss();
        nearMissEl.textContent = state.nearMissCount;
      }
    }
  }
}