// ============================================================
//  HUD — DOM references, formatting, nitro bar, score display
// ============================================================

import { state } from './state.js';
import { roadState } from './road.js';
import { nextEvent, lapLength } from './anasPath.js';
import { t } from './i18n.js';
import { keys } from './input.js';
import { Sound } from '../sound.js';

export const scoreEl = document.getElementById('score');
export const speedEl = document.getElementById('speed');
export const finalScoreEl = document.getElementById('finalScore');
export const newBestEl = document.getElementById('newBest');
export const timerEl = document.getElementById('timer');
export const levelEl = document.getElementById('level');
export const nearMissEl = document.getElementById('nearMiss');
const healthMeter = document.getElementById('healthMeter');
const healthFill = document.getElementById('healthFill');
const healthEl = document.getElementById('health');
export const nitroFillEl = document.getElementById('nitroFill');
export const bestEl = document.getElementById('best');
export const bestTimeEl = document.getElementById('bestTime');

export function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function refreshBestDisplay() {
  bestEl.textContent = state.best;
  bestTimeEl.textContent = state.bestTime > 0 ? formatTime(state.bestTime) : '--:--';
}

// ---------- Nitro ----------
export function activateNitro() {
  if (state.nitro > 10 && !state.nitroActive) {
    state.nitroActive = true;
    Sound.nitro();
  }
}

export function updateNitro(dt) {
  state.boostTap = Math.max(0,state.boostTap - dt);
  const wantNitro = state.boostTap > 0 || keys.boost || keys['Space'] || keys['ShiftLeft'] || keys['ShiftRight'];
  if (state.nitroActive) {
    if (!wantNitro || state.nitro <= 0) {
      state.nitroActive = false;
    } else {
      state.nitro -= state.nitroDrain * dt;
      if (state.nitro <= 0) {
        state.nitro = 0;
        state.nitroActive = false;
      }
    }
  } else if (wantNitro) {
    activateNitro();
  }
  if (!state.nitroActive) {
    state.nitro = Math.min(state.nitroMax, state.nitro + state.nitroRegen * dt);
  }
  nitroFillEl.style.width = state.nitro + '%';
  nitroFillEl.classList.toggle('nitro-active', state.nitroActive);
}

const hunt = document.getElementById('hunt');
const letters = document.getElementById('word').children;
const lanes = document.getElementById('laneHint').children;
const hint = document.getElementById('huntHint');
const progress = document.getElementById('lapProgress');
let lastHint;

function updateHunt() {
  hunt.hidden = roadState.track !== 'anas';
  if (hunt.hidden) return;
  progress.style.width = (state.distance % lapLength) / lapLength * 100 + '%';
  const {type, lane, position} = nextEvent(state.distance + 2);
  const key = position + '/' + state.letters + '/' + document.documentElement.lang;
  if (lastHint === key) return;
  lastHint = key;
  for (let i=0; i<letters.length; i++) {
    letters[i].className = i < state.letters ? 'found' : i === state.letters ? 'next' : '';
  }
  hint.textContent = t(type + 'Hint');
  for (let i=0; i<lanes.length; i++) {
    lanes[i].className = i === lane ? type : '';
    lanes[i].textContent = i !== lane ? '' : type === 'ball' ? '!' : type === 'boost' ? '↑' : '★';
  }
}

// ---------- Per-frame HUD text ----------
export function updateHud(nitroMul) {
  updateHunt();
  document.body.classList.toggle('boosting', state.nitroActive);
  if (healthEl.textContent !== String(state.health)) {
    healthEl.textContent = state.health;
    healthMeter.setAttribute('aria-valuenow', state.health);
    healthFill.style.width = state.health + '%';
    healthMeter.classList.toggle('low', state.health <= 30);
    healthMeter.classList.toggle('warning', state.health > 30 && state.health <= 60);
  }
  scoreEl.textContent = Math.floor(state.score);
  speedEl.textContent = Math.floor(state.speed * nitroMul * 2.4); // fake km/h
  timerEl.textContent = formatTime(state.elapsed);
}