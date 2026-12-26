// ============================================================
//  HUD — formatting, gauge, combo, popups, banner; one HUD per player
// ============================================================

import * as THREE from 'three';
import { COMBO_WINDOW, HEALTH_MAX, CAR_COLORS } from './config.js';
import { state } from './state.js';
import { perSeat, seat } from './seats.js';
import { game, isRace, viewRect } from './views.js';
import { controls } from './input.js';
import { addPads, layoutPads, showNitro } from './touch.js';
import { camera } from './scene.js';
import { player } from './player.js';
import { t } from './i18n.js';
import { Sound } from '../sound.js';

const KMH = 2.4; // world units/s → displayed km/h
const MAX_KMH = 310;
export const toKmh = v => Math.floor(v * KMH);

export function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

// ---------- One HUD per player: the second is a copy of the one in index.html ----------
const first = document.querySelector('.hud');
const blank = first.cloneNode(true);
const PARTS = [
  'score', 'speed', 'timer', 'hud-level', 'speed-arc', 'nitro-arc', 'gauge', 'combo', 'combo-mul', 'combo-bar',
  'health', 'health-bar', 'health-value', 'popups', 'banner', 'flash', 'progress', 'left',
];
const huds = perSeat((i) => {
  let root = first;
  if (i > 0) {
    root = blank.cloneNode(true);
    root.querySelector('[data-driver-face]').dataset.driverFace = i;
    for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    first.after(root);
  }
  const parts = Object.fromEntries(PARTS.map(name => [name.replace(/-(\w)/g, (_, c) => c.toUpperCase()), root.querySelector(`.${name}`)]));
  addPads(i, root);
  return { root, ...parts, dots: [], side: 1 };
});
export const makeHuds = () => { for (let i = 0; i < game.seats; i++) huds(i); };

export function setHudVisible(v) {
  for (let i = 0; i < game.seats; i++) {
    const { root, flash } = huds(i);
    root.classList.toggle('hidden', !v);
    root.classList.toggle('split', game.seats > 1);
    root.classList.toggle('race', isRace());
    if (!v) flash.classList.remove('boost');
  }
  layoutHuds();
}

function layoutHuds() {
  for (let i = 0; i < game.seats; i++) {
    const { x, y, w, h } = viewRect(i);
    Object.assign(huds(i).root.style, { inset: 'auto', left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
  }
  layoutPads();
}
window.addEventListener('resize', layoutHuds);

// ---------- Nitro ----------
export function updateNitro(dt) {
  state.nitroTouch = Math.max(0, state.nitroTouch - dt);
  const want = state.stunTimer <= 0 && (controls().nitro || state.nitroTouch > 0);
  if (!state.nitroActive && want && state.nitro > 10) {
    state.nitroActive = true;
    Sound.nitro();
  } else if (state.nitroActive && (!want || state.nitro <= 0)) {
    state.nitroActive = false;
    state.nitroTouch = 0;
  }
  const rate = state.nitroActive ? -state.nitroDrain : state.nitroRegen;
  state.nitro = THREE.MathUtils.clamp(state.nitro + rate * dt, 0, state.nitroMax);
}

// ---------- Per-frame HUD ----------
// Only touch the DOM when a displayed value actually changed.
const shown = new Map();
function setText(el, value) {
  if (shown.get(el) === value) return;
  shown.set(el, value);
  el.textContent = value;
}

export function updateHud() {
  const hud = huds();
  const kmh = toKmh(state.speed * state.nitroMul);
  if (!isRace()) setText(hud.score, Math.floor(state.score));
  setText(hud.speed, kmh);
  setText(hud.timer, formatTime(state.elapsed));
  setText(hud.hudLevel, state.level);
  const health = state.health / HEALTH_MAX;
  setText(hud.healthValue, Math.ceil(state.health));
  hud.healthBar.style.transform = `scaleX(${health})`;
  hud.health.classList.toggle('mid', health <= 0.6 && health > 0.3);
  hud.health.classList.toggle('low', health <= 0.3);
  hud.speedArc.style.strokeDasharray = `${Math.min(100, (kmh / MAX_KMH) * 100)} 200`;
  hud.nitroArc.style.strokeDasharray = `${state.nitro} 200`;
  showNitro(seat, state.nitro / state.nitroMax);
  hud.gauge.classList.toggle('boost', state.nitroActive);
  hud.flash.classList.toggle('boost', state.nitroActive);
}

// Place in the race, and everybody on the way to the finish line. racers: standings() of race.js
export function updateRaceHud(racers, length) {
  const hud = huds();
  const mine = r => r.me && r.seat === seat;
  setText(hud.score, `${racers.findIndex(mine) + 1}/${racers.length}`);
  setText(hud.left, `${Math.max(0, Math.ceil(length - state.distance))} m`);
  while (hud.dots.length < racers.length) {
    const dot = document.createElement('i');
    hud.progress.append(dot);
    hud.dots.push(dot);
  }
  hud.dots.forEach((dot, i) => {
    const r = racers[i];
    dot.hidden = !r;
    if (!r) return;
    dot.classList.toggle('me', mine(r));
    dot.style.background = `#${CAR_COLORS[r.color].toString(16).padStart(6, '0')}`;
    dot.style.left = `${Math.min(1, r.distance / length) * 100}%`;
  });
}

// ---------- Damage: the screen edges flash red ----------
export function flashDamage() {
  const { flash } = huds();
  flash.classList.remove('hurt');
  void flash.offsetWidth; // restart the CSS animation
  flash.classList.add('hurt');
}

// ---------- Combo ----------
export function showCombo() {
  const hud = huds();
  const on = state.comboTimer > 0 && state.combo > 1;
  hud.combo.classList.toggle('on', on);
  if (!on) return;
  setText(hud.comboMul, `×${state.combo}`);
  hud.comboBar.style.transform = `scaleX(${state.comboTimer / COMBO_WINDOW})`;
}

// ---------- Floating score popups above the car ----------
const _v = new THREE.Vector3();
export function popup(text, kind) {
  const hud = huds();
  const { w, h } = viewRect(seat);
  if (game.seats > 1) _v.set(0, -0.2, 0); // the camera is on the other player at this moment; the car is always about here
  else _v.set(0, 2.2, 0).applyMatrix4(player.matrixWorld).project(camera);
  const el = document.createElement('div');
  el.className = `popup ${kind}`;
  el.textContent = text;
  hud.side = -hud.side;
  el.style.left = `${(_v.x * 0.5 + 0.5) * w + hud.side * 46}px`;
  el.style.top = `${(-_v.y * 0.5 + 0.5) * h}px`;
  el.addEventListener('animationend', () => el.remove());
  hud.popups.append(el);
  while (hud.popups.children.length > 8) hud.popups.firstChild.remove();
}

// ---------- Centre banner (countdown, level up) ----------
export function banner(text, kind = '') {
  const { banner: el } = huds();
  el.textContent = text;
  el.className = `banner ${kind}`;
  void el.offsetWidth; // restart the CSS animation
  el.classList.add('show');
}

export function resetHud() {
  const { popups, banner: el, flash } = huds();
  popups.replaceChildren();
  el.className = 'banner';
  flash.classList.remove('hurt');
  showCombo();
  updateHud();
}
