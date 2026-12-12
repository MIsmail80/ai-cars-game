// ============================================================
//  Collisions — enemies, cones, oil slicks, collectibles, near miss
//  All tests run in road-relative space (laneX), so curves don't skew them.
// ============================================================

import { PLAYER_BOX, COMBO_MAX, COMBO_WINDOW } from './config.js';
import { state } from './state.js';
import { player } from './player.js';
import { enemies } from './enemies.js';
import { obstacles, knockCone } from './obstacles.js';
import { collectibles, removeCollectible } from './collectibles.js';
import { collectBurst } from './effects.js';
import { popup, showCombo } from './hud.js';
import { Sound } from '../sound.js';

const dxTo = o => Math.abs(o.userData.laneX - state.laneX);

// Returns the object that was hit, or null
export function checkCollisions() {
  for (const e of enemies) {
    const u = e.userData;
    if (dxTo(e) < PLAYER_BOX.halfW + u.halfW - 0.1 && Math.abs(e.position.z) < PLAYER_BOX.halfL + u.halfL - 0.3) return e;
  }
  for (const o of obstacles) {
    if (o.userData.obstacleType !== 'cone' || o.userData.knock) continue;
    if (dxTo(o) < 1.8 && Math.abs(o.position.z) < 2.2) {
      knockCone(o, state.speed * 1.2);
      return o;
    }
  }
  return null;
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
    const bolt = c.userData.type === 'lightning';
    if (bolt) raiseCombo();
    else if (state.comboTimer > 0) state.comboTimer = COMBO_WINDOW;
    const points = (bolt ? 50 : 10) * state.combo;
    state.score += points;
    popup(`+${points}`, bolt ? 'bolt' : 'coin');
    collectBurst(player.position.x, 1.1, -1.5, bolt ? 0xffe84a : 0xffa62b);
    removeCollectible(i);
    Sound.collect();
  }
}

// ---------- Near miss ----------
// "Danger" = the car was in the player's path with little time to react.
export function trackNearMiss() {
  for (const e of enemies) {
    const u = e.userData;
    if (e.position.z > 0) continue;
    const closing = Math.max(8, state.speed * state.nitroMul - u.speed);
    const gap = -e.position.z - u.halfL - PLAYER_BOX.halfL;
    if (dxTo(e) < 2.4 && gap < 3 + closing * 0.42) u.danger = state.elapsed;
  }
}

// Called for every overtaken car; true if it counted as a near miss
export function scoreNearMiss(e) {
  const u = e.userData;
  if (u.danger < 0 || state.elapsed - u.danger > 1.6) return false;
  raiseCombo();
  state.nearMissCount++;
  const points = 15 * state.combo;
  state.score += points;
  popup(`مرور قريب! +${points}`, 'near');
  Sound.nearMiss();
  return true;
}
