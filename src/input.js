// ============================================================
//  Input — keyboard, touch, and lane changes
// ============================================================

import * as THREE from 'three';
import { LANES, STEER_HOLD_TIME } from './config.js';
import { state, isDriving } from './state.js';
import { canvas } from './scene.js';
import { Sound } from '../sound.js';

export const keys = {};

// Callbacks injected by ui.js to avoid circular imports
let _togglePause = () => {};
export function setTogglePause(fn) { _togglePause = fn; }
let _toggleMute = () => {};
export function setToggleMute(fn) { _toggleMute = fn; }

const STEER_KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };

window.addEventListener('keydown', (e) => {
  // Space must still activate focused buttons while a menu is open
  if (state.running && !state.paused
    && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  if (STEER_KEYS[e.code]) pressSteer(STEER_KEYS[e.code], e.code);
  if (e.code === 'KeyP' || e.code === 'Escape') _togglePause();
  if (e.code === 'KeyM') _toggleMute();
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  releaseSteer(e.code);
});

export function clearKeys() {
  for (const k in keys) keys[k] = false;
  hold = null;
}

// Losing focus swallows keyup events: release everything and pause
window.addEventListener('blur', clearKeys);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.running && !state.paused) _togglePause();
});

// Touch: tap left/right half to move one lane, hold to reach the edge; double-tap right half = nitro burst
let lastTapTime = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (!isDriving()) return;
  if (e.clientX < window.innerWidth / 2) {
    pressSteer(-1, e.pointerId);
    return;
  }
  const now = performance.now();
  if (now - lastTapTime < 300) {
    state.nitroTouch = 1.5;
    lastTapTime = 0;
  } else {
    pressSteer(1, e.pointerId);
    lastTapTime = now;
  }
});

for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, (e) => releaseSteer(e.pointerId));
}

// On-screen nitro button: hold to boost
const nitroBtn = document.getElementById('nitroBtn');
nitroBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); keys.TouchNitro = true; });
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
  nitroBtn.addEventListener(type, () => { keys.TouchNitro = false; });
}

// ---------- Steering: tap = one lane, hold = all the way to the edge ----------
// Driven by press events, so even a tap shorter than one frame counts.
let hold = null; // { dir, source, time, moved } — the newest press wins

function pressSteer(dir, source) {
  if (!state.running || state.paused || state.crashing) return;
  hold = { dir, source, time: 0, moved: isDriving() };
  if (hold.moved) moveLane(dir);
}

function releaseSteer(source) {
  if (hold?.source === source) hold = null;
}

export function cancelSteer() { hold = null; }

export function updateSteering(dt) {
  if (!hold) return;
  if (!hold.moved) { // pressed during the countdown and still held
    hold.moved = true;
    moveLane(hold.dir);
  }
  hold.time += dt;
  if (hold.time >= STEER_HOLD_TIME) {
    moveLane(hold.dir * LANES.length); // clamped to the edge lane
    hold = null;
  }
}

function moveLane(lanes) {
  const next = THREE.MathUtils.clamp(state.targetLane + lanes, 0, LANES.length - 1);
  if (next !== state.targetLane) {
    state.targetLane = next;
    Sound.laneChange();
  }
}
