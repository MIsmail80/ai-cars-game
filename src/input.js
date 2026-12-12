// ============================================================
//  Input — keyboard, touch, and lane changes
// ============================================================

import * as THREE from 'three';
import { LANES } from './config.js';
import { state, isDriving } from './state.js';
import { canvas } from './scene.js';
import { Sound } from '../sound.js';

export const keys = {};

// Callbacks injected by ui.js to avoid circular imports
let _togglePause = () => {};
export function setTogglePause(fn) { _togglePause = fn; }
let _toggleMute = () => {};
export function setToggleMute(fn) { _toggleMute = fn; }

window.addEventListener('keydown', (e) => {
  // Space must still activate focused buttons while a menu is open
  if (state.running && !state.paused
    && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Escape') _togglePause();
  if (e.code === 'KeyM') _toggleMute();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

export function clearKeys() {
  for (const k in keys) keys[k] = false;
}

// Losing focus swallows keyup events: release everything and pause
window.addEventListener('blur', clearKeys);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.running && !state.paused) _togglePause();
});

// Touch: tap left/right half to change lanes; double-tap right half = nitro burst
let lastTapTime = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (!isDriving()) return;
  if (e.clientX < window.innerWidth / 2) {
    moveLane(-1);
    return;
  }
  const now = performance.now();
  if (now - lastTapTime < 300) {
    state.nitroTouch = 1.5;
    lastTapTime = 0;
  } else {
    moveLane(1);
    lastTapTime = now;
  }
});

// On-screen nitro button: hold to boost
const nitroBtn = document.getElementById('nitroBtn');
nitroBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); keys.TouchNitro = true; });
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
  nitroBtn.addEventListener(type, () => { keys.TouchNitro = false; });
}

export function moveLane(dir) {
  const next = THREE.MathUtils.clamp(state.targetLane + dir, 0, LANES.length - 1);
  if (next !== state.targetLane) {
    state.targetLane = next;
    Sound.laneChange();
  }
}
