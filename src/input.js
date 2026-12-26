// ============================================================
//  Input — keyboard, touch, controllers, and lane changes, for one or two players
// ============================================================

import * as THREE from 'three';
import { LANES, STEER_HOLD_TIME } from './config.js';
import { state } from './state.js';
import { seat, seatState } from './seats.js';
import { game, seatAt, viewRect } from './views.js';
import { canvas } from './scene.js';
import { Sound } from '../sound.js';

// Callbacks injected by ui.js to avoid circular imports
let _togglePause = () => {};
export function setTogglePause(fn) { _togglePause = fn; }
let _toggleMute = () => {};
export function setToggleMute(fn) { _toggleMute = fn; }

// ---------- Keyboard ----------
const SOLO = [
  { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], gas: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'], nitro: ['Space', 'ShiftLeft', 'ShiftRight'] },
];
const SHARED = [ // two players on one keyboard: the left side and the arrows
  { left: ['KeyA'], right: ['KeyD'], gas: ['KeyW'], brake: ['KeyS'], nitro: ['Space', 'ShiftLeft'] },
  { left: ['ArrowLeft'], right: ['ArrowRight'], gas: ['ArrowUp'], brake: ['ArrowDown'], nitro: ['Enter', 'NumpadEnter', 'ShiftRight'] },
];
const layout = () => (game.seats === 2 ? SHARED : SOLO);
const keys = {};

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return; // typing
  // Space and Enter must still activate focused buttons while a menu is open
  if (state.running && !state.paused
    && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter', 'NumpadEnter'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  layout().forEach(({ left, right }, i) => {
    const dir = right.includes(e.code) - left.includes(e.code);
    if (dir) pressSteer(i, dir, e.code);
  });
  if (e.code === 'KeyP' || e.code === 'Escape') _togglePause();
  if (e.code === 'KeyM') _toggleMute();
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  releaseSteer(e.code);
});

export function clearKeys() {
  for (const k in keys) keys[k] = false;
  holds.length = 0;
}

// Losing focus swallows keyup events: release everything and pause
window.addEventListener('blur', clearKeys);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.running && !state.paused && game.mode !== 'online') _togglePause();
});

// ---------- Controllers (standard mapping) ----------
// Steer: stick or d-pad — accelerate: right trigger — brake: left trigger — nitro: A or X — pause: Start
const PAD = { a: 0, b: 1, x: 2, lt: 6, rt: 7, start: 9, up: 12, down: 13, left: 14, right: 15 };
const pads = [{}, {}]; // what each player's controller is doing
const MENU_KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', b: 'Escape' };

const connected = () => [...navigator.getGamepads()].filter(p => p?.connected);
// With a single controller, the second player holds it and the first one has the keyboard
export function padOf(i) {
  const list = connected();
  if (game.mode !== 'local') return i === 0 ? list[0] : undefined;
  return list.length > 1 ? list[i] : i === 1 ? list[0] : undefined;
}

function readPad(pad) {
  if (!pad) return {};
  const on = name => !!pad.buttons[PAD[name]]?.pressed || pad.buttons[PAD[name]]?.value > 0.3;
  const [x = 0, y = 0] = pad.axes;
  return {
    left: on('left') || x < -0.5, right: on('right') || x > 0.5, up: on('up') || y < -0.6, down: on('down') || y > 0.6,
    gas: on('rt'), brake: on('lt'), a: on('a'), b: on('b'), nitro: on('a') || on('x'), start: on('start'),
  };
}

export function pollPads() {
  const driving = state.running && !state.paused;
  for (let i = 0; i < 2; i++) {
    const was = pads[i], now = pads[i] = readPad(padOf(i));
    const pressed = name => now[name] && !was[name];
    if (pressed('start')) _togglePause();
    if (driving) {
      const dir = !!now.right - !!now.left;
      if (dir !== !!was.right - !!was.left) {
        if (dir) pressSteer(i, dir, `pad${i}`);
        else releaseSteer(`pad${i}`);
      }
      continue;
    }
    // menus answer to the same keys as the keyboard
    for (const [name, code] of Object.entries(MENU_KEYS)) {
      if (pressed(name)) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
    }
    if (pressed('a') && document.activeElement?.tagName === 'BUTTON') document.activeElement.click();
  }
}

// ---------- What a player is asking for ----------
export function controls(i = seat) {
  const k = layout()[i], pad = pads[i];
  const on = list => list.some(code => keys[code]);
  return {
    gas: on(k.gas) || !!pad.gas,
    brake: on(k.brake) || !!pad.brake,
    nitro: on(k.nitro) || !!pad.nitro || (i === 0 && !!keys.TouchNitro),
  };
}

// ---------- Touch ----------
// Tap the left/right half of your view to move one lane, hold to reach the edge; double-tap the right half = nitro burst
const lastTap = [0, 0];
canvas.addEventListener('pointerdown', (e) => {
  const i = seatAt(e.clientX, e.clientY), r = viewRect(i);
  if (!isDriving(i)) return;
  if (e.clientX < r.x + r.w / 2) {
    pressSteer(i, -1, e.pointerId);
    return;
  }
  const now = performance.now();
  if (now - lastTap[i] < 300) {
    seatState(i).nitroTouch = 1.5;
    lastTap[i] = 0;
  } else {
    pressSteer(i, 1, e.pointerId);
    lastTap[i] = now;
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
const holds = []; // per player: { dir, source, time, moved } — the newest press wins

// True while the player is actually driving (not counting down or crashing)
const isDriving = i => state.running && !state.paused && state.countdown <= 0 && !seatState(i).crashing;

function pressSteer(i, dir, source) {
  if (!state.running || state.paused || seatState(i).crashing) return;
  holds[i] = { dir, source, time: 0, moved: isDriving(i) };
  if (holds[i].moved) moveLane(i, dir);
}

function releaseSteer(source) {
  holds.forEach((h, i) => { if (h?.source === source) holds[i] = null; });
}

export function cancelSteer(i = seat) { holds[i] = null; }

export function updateSteering(dt) {
  const hold = holds[seat];
  if (!hold) return;
  if (!hold.moved) { // pressed during the countdown and still held
    hold.moved = true;
    moveLane(seat, hold.dir);
  }
  hold.time += dt;
  if (hold.time >= STEER_HOLD_TIME) {
    moveLane(seat, hold.dir * LANES.length); // clamped to the edge lane
    holds[seat] = null;
  }
}

function moveLane(i, lanes) {
  const s = seatState(i);
  const next = THREE.MathUtils.clamp(s.targetLane + lanes, 0, LANES.length - 1);
  if (next !== s.targetLane) {
    s.targetLane = next;
    Sound.laneChange();
  }
}
