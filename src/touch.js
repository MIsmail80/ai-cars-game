// ============================================================
//  Touch — the driving controls of phones and tablets
//  pedals: arrows under one thumb, gas / brake / nitro under the other
//  auto:   the same without the gas pedal, the car accelerates by itself
//  swipe:  no buttons: swipe sideways to change lanes, up for nitro, down to brake
//  The buttons are only pictures. Fingers are read from the canvas and matched to
//  the nearest button, so a near miss still counts and a thumb can slide between them.
// ============================================================

import { canvas } from './scene.js';
import { game, seatAt, viewRect } from './views.js';

export const TOUCH_MODES = ['pedals', 'auto', 'swipe'];
const HOLD_TIME = 0.36;  // seconds before a held arrow goes to the edge: thumbs are slower than keys
const REACH = 48;        // px around a pedal that still count as the pedal
const SWIPE_X = 32, SWIPE_Y = 42; // px a finger travels to change lanes / to brake or boost

// ---------- Settings ----------
let mode = localStorage.getItem('nightRacerTouch');
if (!TOUCH_MODES.includes(mode)) mode = 'pedals';
let swapped = localStorage.getItem('nightRacerTouchSwap') === '1';
export const getTouchMode = () => mode;
export const getTouchSwap = () => swapped;
export function setTouchMode(m) {
  mode = m;
  localStorage.setItem('nightRacerTouch', m);
  layoutPads();
}
export function setTouchSwap(on) {
  swapped = on;
  localStorage.setItem('nightRacerTouchSwap', on ? 1 : 0);
  layoutPads();
}
// Half a screen has no room for three pedals
const modeInUse = () => (game.seats > 1 && mode === 'pedals' ? 'auto' : mode);

// ---------- Is this a touch device? ----------
const root = document.documentElement;
const isTouch = () => root.classList.contains('touch');
root.classList.toggle('touch', matchMedia('(pointer: coarse)').matches);
// a laptop with a touch screen: from the first touch on
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || isTouch()) return;
  root.classList.add('touch');
  layoutPads();
}, true);

// ---------- Buttons, one set in each player's HUD ----------
const pads = []; // per seat: { el, buttons: { left, right, gas, brake, nitro } }
let hooks = null; // { press, release, step, live, hasPad } from input.js
export function listenTouch(h) { hooks = h; }

export function addPads(i, hud) {
  const el = hud.querySelector('.pads');
  pads[i] = { el, buttons: Object.fromEntries([...el.querySelectorAll('[data-act]')].map(b => [b.dataset.act, b])) };
}

export function layoutPads() {
  clearTouch();
  pads.forEach(({ el }, i) => {
    const { w, h } = viewRect(i);
    el.dataset.touch = modeInUse();
    el.classList.toggle('swap', swapped);
    el.classList.toggle('hidden', !!hooks?.hasPad(i));
    const size = game.seats > 1 ? Math.min(w * 0.17, h * 0.165) : Math.min(w * 0.2, h * 0.23); // on half a screen: clear of the car
    el.style.setProperty('--pad', `${Math.round(Math.min(92, Math.max(54, size)))}px`);
  });
}
for (const type of ['gamepadconnected', 'gamepaddisconnected']) window.addEventListener(type, layoutPads);

export function showNitro(i, share) { pads[i]?.buttons.nitro.style.setProperty('--fill', `${Math.round(share * 100)}%`); }

// ---------- Fingers ----------
const fingers = new Map(); // pointerId → { seat, act, zone, x, y }

export function clearTouch() {
  for (const id of fingers.keys()) hooks?.release(id);
  fingers.clear();
  paint();
}

// What a player's fingers are asking for
export function touchControls(i) {
  if (!isTouch() || hooks.hasPad(i)) return {};
  const on = act => [...fingers.values()].some(f => f.seat === i && f.act === act);
  const brake = on('brake'), nitro = on('nitro') && !brake;
  return { brake, nitro, gas: !brake && (nitro || on('gas') || modeInUse() !== 'pedals') };
}

function paint() {
  pads.forEach(({ buttons }, i) => {
    for (const [act, b] of Object.entries(buttons)) {
      b.classList.toggle('on', [...fingers.values()].some(f => f.seat === i && f.act === act));
    }
  });
}

const middle = (a, b) => (a.getBoundingClientRect().right + b.getBoundingClientRect().left) / 2;

function pedalAt(buttons, x, y) {
  let best = null, near = REACH;
  for (const act of ['gas', 'brake', 'nitro']) {
    const r = buttons[act].getBoundingClientRect();
    if (!r.width) continue; // not in this mode
    const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    if (d < near) { near = d; best = act; }
  }
  return best;
}

function setAct(f, id, act) {
  if (act === f.act) return;
  f.act = act;
  if (f.zone === 'steer') {
    hooks.release(id);
    hooks.press(f.seat, act === 'left' ? -1 : 1, id, HOLD_TIME);
  }
  if (act) navigator.vibrate?.(8);
  paint();
}

function follow(f, id, x, y) {
  const { buttons } = pads[f.seat];
  if (f.zone === 'steer') setAct(f, id, x < middle(buttons.left, buttons.right) ? 'left' : 'right');
  else if (f.zone === 'feet') setAct(f, id, pedalAt(buttons, x, y) ?? f.act); // a thumb that drifts off keeps its pedal
  else {
    const dx = x - f.x, dy = y - f.y;
    if (Math.abs(dx) >= SWIPE_X && Math.abs(dx) > Math.abs(dy)) {
      hooks.step(f.seat, Math.sign(dx));
      navigator.vibrate?.(8);
    } else if (Math.abs(dy) >= SWIPE_Y && Math.abs(dy) > Math.abs(dx)) {
      const want = dy < 0 ? 'nitro' : 'brake';
      setAct(f, id, f.act && f.act !== want ? null : want); // back from one of them: neither
    } else return;
    f.x = x; // the next lane is counted from here
    f.y = y;
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (!hooks.live()) return;
  const { clientX: x, clientY: y, pointerId: id } = e;
  const i = seatAt(x, y), r = viewRect(i);
  const leftHalf = x < r.x + r.w / 2;
  if (!isTouch()) { hooks.press(i, leftHalf ? -1 : 1, id); return; } // a mouse steers by the side it clicks
  if (hooks.hasPad(i)) return;
  const f = { seat: i, act: null, x, y, zone: modeInUse() === 'swipe' ? 'swipe' : leftHalf !== swapped ? 'steer' : 'feet' };
  fingers.set(id, f);
  follow(f, id, x, y);
});
window.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId);
  if (f) follow(f, e.pointerId, e.clientX, e.clientY);
});
for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, (e) => {
    hooks.release(e.pointerId);
    if (fingers.delete(e.pointerId)) paint();
  });
}
// Phones read a swipe from the edge as "go back", and a long press as "select"
canvas.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
