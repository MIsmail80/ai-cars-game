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
let lastTapTime = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (!state.running || state.paused) return;
  if (e.clientX < window.innerWidth / 2) {
    moveLane(-1);
  } else {
    const now = performance.now();
    if (now - lastTapTime < 300) {
      activateNitro();
      lastTapTime = 0;
    } else {
      moveLane(1);
      lastTapTime = now;
    }
  }
});

export function moveLane(dir) {
  const next = THREE.MathUtils.clamp(state.targetLane + dir, 0, LANES.length - 1);
  if (next !== state.targetLane) {
    state.targetLane = next;
    Sound.laneChange();
  }
}