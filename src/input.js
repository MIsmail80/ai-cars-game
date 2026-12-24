// ============================================================
//  Input — keyboard, touch, and lane changes
// ============================================================

import * as THREE from 'three';
import { LANES } from './config.js';
import { state } from './state.js';
import { canvas } from './scene.js';
import { activateNitro } from './hud.js';
import { Sound } from '../sound.js';

export const keys = {};

// Callbacks injected by ui.js to avoid circular imports
let _togglePause = () => {};
export function setTogglePause(fn) { _togglePause = fn; }

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyP' || e.code === 'Escape') _togglePause();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

// Touch: tap left/right half to change lanes; double-tap right half = nitro
// Long-press (> holdThreshold) = jump to farthest lane in that direction
let lastTapTime = 0;
let touchHoldTimer = null;
let touchHoldFired = false;

canvas.addEventListener('pointerdown', (e) => {
  if (!state.running || state.paused) return;
  const isLeft = e.clientX < window.innerWidth / 2;
  const dir = isLeft ? -1 : 1;

  // Immediate lane change on tap
  moveLane(dir);

  // Start hold timer for long-press detection
  touchHoldFired = false;
  if (touchHoldTimer) clearTimeout(touchHoldTimer);
  touchHoldTimer = setTimeout(() => {
    touchHoldFired = true;
    // Jump to farthest lane
    const targetLane = dir > 0 ? LANES.length - 1 : 0;
    if (state.targetLane !== targetLane) {
      state.targetLane = targetLane;
      Sound.laneChange();
    }
  }, state.holdThreshold * 1000);
});

canvas.addEventListener('pointerup', () => {
  if (touchHoldTimer) {
    clearTimeout(touchHoldTimer);
    touchHoldTimer = null;
  }
});

canvas.addEventListener('pointercancel', () => {
  if (touchHoldTimer) {
    clearTimeout(touchHoldTimer);
    touchHoldTimer = null;
  }
});

export function moveLane(dir) {
  const next = THREE.MathUtils.clamp(state.targetLane + dir, 0, LANES.length - 1);
  if (next !== state.targetLane) {
    state.targetLane = next;
    Sound.laneChange();
  }
}