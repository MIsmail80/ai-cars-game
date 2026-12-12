// ============================================================
//  Input — keyboard, touch, and lane changes
// ============================================================

import { LANES } from './config.js';
import { state } from './state.js';
import { canvas } from './scene.js';

import { Sound } from '../sound.js';

export const keys = {};
export function controlCode(e) {
  if (e.key?.startsWith('Arrow')) return e.key;
  if (e.code && e.code !== 'Unidentified') return e.code;
  if (!e.key) return '';
  if (e.key === ' ') return 'Space';
  return e.key.length === 1 ? 'Key' + e.key.toUpperCase() : e.key;
}

// Callbacks injected by ui.js to avoid circular imports
let _togglePause = () => {};
export function setTogglePause(fn) { _togglePause = fn; }

const directions = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const HOLD_MS = 300;
let steering = null;

function targetLane(lane) {
  if (lane === state.targetLane) return;
  state.targetLane = lane;
  Sound.laneChange();
}

function releaseSteering(source) {
  if (!steering || steering.source !== source) return;
  clearTimeout(steering.timer);
  steering = null;
}

export function resetInput() {
  releaseSteering(steering?.source);
  for (const key of Object.keys(keys)) keys[key] = false;
}

function steer(source, direction) {
  // A new press supersedes any pending hold, including a different finger.
  releaseSteering(steering?.source);
  const edge = direction < 0 ? 0 : LANES.length - 1;
  targetLane(Math.max(0, Math.min(LANES.length - 1, state.targetLane + direction)));
  if (state.targetLane === edge) return;
  const timer = setTimeout(() => {
    if (state.running && !state.paused) targetLane(edge);
    steering = null;
  }, HOLD_MS);
  steering = { source, timer };
}

window.addEventListener('keydown', e => {
  if (!state.running) return;
  const code = controlCode(e);
  if (code === 'KeyP' || code === 'Escape') {
    if (!e.repeat) _togglePause();
    return;
  }
  if (state.paused) return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) e.preventDefault();
  if (e.repeat || keys[code]) return;
  keys[code] = true;
  if (code === 'Space') state.boostTap = .55;
  if (directions[code]) steer(code, directions[code]);
});
window.addEventListener('keyup', e => {
  const code = controlCode(e);
  keys[code] = false;
  releaseSteering(code);
});

canvas.addEventListener('pointerdown', e => {
  if (!state.running || state.paused || e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  steer(e.pointerId, e.clientX < innerWidth / 2 ? -1 : 1);
});
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(event, e => releaseSteering(e.pointerId));
}
const boost = document.getElementById('boost');
boost.onpointerdown = e => {
  boost.setPointerCapture(e.pointerId);
  keys.boost = true;
  state.boostTap = .55;
};
boost.onlostpointercapture = () => keys.boost = false;
window.addEventListener('blur', () => {
  resetInput();
  if (state.running && !state.paused) _togglePause();
});
