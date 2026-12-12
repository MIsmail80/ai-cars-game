// ============================================================
//  Input — keyboard, touch, and lane changes
// ============================================================

import * as THREE from 'three';
import { LANES } from './config.js';
import { state } from './state.js';
import { canvas } from './scene.js';

import { Sound } from '../sound.js';

export const keys = {};
function controlCode(e) {
  if (e.code && e.code !== 'Unidentified') return e.code;
  if (e.key === ' ') return 'Space';
  return e.key.length === 1 ? 'Key' + e.key.toUpperCase() : e.key;
}

// Callbacks injected by ui.js to avoid circular imports
let _togglePause = () => {};
export function setTogglePause(fn) { _togglePause = fn; }

window.addEventListener('keydown', (e) => {
  if (!state.running && e.target instanceof HTMLSelectElement) return;
  const code = controlCode(e);
  keys[code] = true;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) e.preventDefault();
  if (e.repeat) return;
  if (code === 'KeyP' || code === 'Escape') _togglePause();
  if (!state.running || state.paused) return;
  if (code === 'Space') state.boostTap = .55;
  if (['ArrowLeft','KeyA'].includes(code)) {
    moveLane(-1);
    state._leftHeld = true;
    state._leftHoldTime = 0;
  }
  if (['ArrowRight','KeyD'].includes(code)) {
    moveLane(1);
    state._rightHeld = true;
    state._rightHoldTime = 0;
  }
});
window.addEventListener('keyup', (e) => { keys[controlCode(e)] = false; });

canvas.addEventListener('pointerdown', e => {
  if (state.running && !state.paused) moveLane(e.clientX < innerWidth / 2 ? -1 : 1);
});
const boost = document.getElementById('boost');
boost.onpointerdown = e => {
  boost.setPointerCapture(e.pointerId);
  keys.boost = true;
  state.boostTap = .55;
};
boost.onlostpointercapture = () => keys.boost = false;
window.addEventListener('blur', () => {
  for (const key of Object.keys(keys)) keys[key] = false;
  if (state.running && !state.paused) _togglePause();
});

export function moveLane(dir) {
  const next = THREE.MathUtils.clamp(state.targetLane + dir, 0, LANES.length - 1);
  if (next !== state.targetLane) {
    state.targetLane = next;
    Sound.laneChange();
  }
}