// ============================================================
//  HUD — formatting, gauge, combo, popups, banner
// ============================================================

import * as THREE from 'three';
import { COMBO_WINDOW, HEALTH_MAX } from './config.js';
import { state } from './state.js';
import { keys } from './input.js';
import { camera } from './scene.js';
import { player } from './player.js';
import { Sound } from '../sound.js';

const $ = id => document.getElementById(id);
const hudEl = $('hud'), scoreEl = $('score'), speedEl = $('speed'), timerEl = $('timer'), levelEl = $('level');
const speedArc = $('speedArc'), nitroArc = $('nitroArc'), gaugeEl = $('gauge');
const comboEl = $('combo'), comboMul = $('comboMul'), comboBar = $('comboBar');
const healthEl = $('health'), healthBar = $('healthBar'), healthValue = $('healthValue');
const popupsEl = $('popups'), bannerEl = $('banner'), vignetteEl = $('vignette');

const KMH = 2.4; // world units/s → displayed km/h
const MAX_KMH = 310;
export const toKmh = v => Math.floor(v * KMH);

export function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function setHudVisible(v) {
  hudEl.classList.toggle('hidden', !v);
  if (!v) vignetteEl.classList.remove('boost');
}

// ---------- Nitro ----------
export function updateNitro(dt) {
  state.nitroTouch = Math.max(0, state.nitroTouch - dt);
  const want = state.stunTimer <= 0
    && (keys.Space || keys.ShiftLeft || keys.ShiftRight || keys.TouchNitro || state.nitroTouch > 0);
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
  const kmh = toKmh(state.speed * state.nitroMul);
  setText(scoreEl, Math.floor(state.score));
  setText(speedEl, kmh);
  setText(timerEl, formatTime(state.elapsed));
  setText(levelEl, state.level);
  const health = state.health / HEALTH_MAX;
  setText(healthValue, Math.ceil(state.health));
  healthBar.style.transform = `scaleX(${health})`;
  healthEl.classList.toggle('mid', health <= 0.6 && health > 0.3);
  healthEl.classList.toggle('low', health <= 0.3);
  speedArc.style.strokeDasharray = `${Math.min(100, (kmh / MAX_KMH) * 100)} 200`;
  nitroArc.style.strokeDasharray = `${state.nitro} 200`;
  gaugeEl.classList.toggle('boost', state.nitroActive);
  vignetteEl.classList.toggle('boost', state.nitroActive);
}

// ---------- Damage: the screen edges flash red ----------
export function flashDamage() {
  vignetteEl.classList.remove('hurt');
  void vignetteEl.offsetWidth; // restart the CSS animation
  vignetteEl.classList.add('hurt');
}

// ---------- Combo ----------
export function showCombo() {
  const on = state.comboTimer > 0 && state.combo > 1;
  comboEl.classList.toggle('on', on);
  if (!on) return;
  setText(comboMul, `×${state.combo}`);
  comboBar.style.transform = `scaleX(${state.comboTimer / COMBO_WINDOW})`;
}

// ---------- Floating score popups above the car ----------
const _v = new THREE.Vector3();
let popupSide = 1;
export function popup(text, kind) {
  _v.set(player.position.x, player.position.y + 2.2, 0).project(camera);
  const el = document.createElement('div');
  el.className = `popup ${kind}`;
  el.textContent = text;
  popupSide = -popupSide;
  el.style.left = `${(_v.x * 0.5 + 0.5) * window.innerWidth + popupSide * 46}px`;
  el.style.top = `${(-_v.y * 0.5 + 0.5) * window.innerHeight}px`;
  el.addEventListener('animationend', () => el.remove());
  popupsEl.append(el);
  while (popupsEl.children.length > 8) popupsEl.firstChild.remove();
}

// ---------- Centre banner (countdown, level up) ----------
export function banner(text, kind = '') {
  bannerEl.textContent = text;
  bannerEl.className = kind;
  void bannerEl.offsetWidth; // restart the CSS animation
  bannerEl.classList.add('show');
}

export function resetHud() {
  popupsEl.replaceChildren();
  bannerEl.className = '';
  vignetteEl.classList.remove('hurt');
  showCombo();
  updateHud();
}
