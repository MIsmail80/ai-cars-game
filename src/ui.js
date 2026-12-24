// ============================================================
//  UI — overlays, start/game-over/pause flow, customization pickers
// ============================================================

import { state, resetState, saveBest } from './state.js';
import { resetRoad } from './road.js';
import { resetPlayer, setCarColor, setCarGloss, applyCarCustomization, carColorIdx, carGloss } from './player.js';
import { clearEnemies } from './enemies.js';
import { clearCollectibles } from './collectibles.js';
import { clearObstacles } from './obstacles.js';
import { resetDayTime, getTimeMode, setTimeMode, updateDayNight } from './daynight.js';
import { formatTime, finalScoreEl, newBestEl, bestEl, bestTimeEl, refreshBestDisplay } from './hud.js';
import { setTogglePause } from './input.js';
import { initModelSelect, showModelSelect, hideModelSelect } from './modelSelect.js';
import { Sound } from '../sound.js';

const gameoverEl = document.getElementById('gameover');
const pauseBtn = document.getElementById('pauseBtn');
const pauseOverlay = document.getElementById('pauseOverlay');

// ---------- Pause ----------
export function togglePause() {
  if (!state.running) return;
  state.paused = !state.paused;
  pauseOverlay.classList.toggle('hidden', !state.paused);
  pauseBtn.classList.toggle('hidden', state.paused);
  if (state.paused) {
    Sound.stopEngine();
  } else {
    Sound.resume();
    Sound.startEngine();
  }
}
setTogglePause(togglePause);

document.getElementById('resumeBtn').addEventListener('click', togglePause);
pauseBtn.addEventListener('click', togglePause);

// ---------- Mute ----------
const muteBtn = document.getElementById('muteBtn');
muteBtn.addEventListener('click', () => {
  Sound.init();
  const muted = Sound.toggleMute();
  muteBtn.textContent = muted ? '🔇' : '🔊';
});

// ---------- Start / Game over ----------
export function startGame() {
  resetState();
  resetRoad();
  resetPlayer();
  clearEnemies();
  clearCollectibles();
  clearObstacles();

  resetDayTime();
  updateDayNight(0); // apply the chosen mode immediately

  pauseOverlay.classList.add('hidden');
  pauseBtn.classList.remove('hidden');

  Sound.init();
  Sound.resume();
  Sound.startGame();
  Sound.startEngine();

  hideModelSelect();
  gameoverEl.classList.add('hidden');
}

// Expose startGame globally for modelSelect.js
window.startGame = startGame;

export function gameOver() {
  state.running = false;
  state.paused = false;
  pauseOverlay.classList.add('hidden');
  pauseBtn.classList.add('hidden');
  state.shake = 1;
  Sound.stopEngine();
  Sound.crash();
  finalScoreEl.textContent = Math.floor(state.score);

  // stats
  document.getElementById('statCars').textContent = state.carsPassed;
  document.getElementById('statDistance').textContent = Math.floor(state.distance);
  document.getElementById('statTopSpeed').textContent = Math.floor(state.topSpeed * 2.4);

  // best score / time
  const newBest = saveBest(state.score, state.elapsed);
  if (newBest) {
    bestEl.textContent = state.best;
    newBestEl.classList.remove('hidden');
    setTimeout(() => Sound.newBest(), 700);
  } else {
    newBestEl.classList.add('hidden');
  }
  if (state.elapsed > state.bestTime) {
    bestTimeEl.textContent = formatTime(state.bestTime);
  }

  setTimeout(() => gameoverEl.classList.remove('hidden'), 600);
}

document.getElementById('restartBtn').addEventListener('click', startGame);

// ---------- Car customization UI ----------
const colorPickerEl = document.getElementById('colorPicker');
const glossToggleEl = document.getElementById('glossToggle');

function refreshCustomizationUI() {
  colorPickerEl.querySelectorAll('.color-swatch').forEach((el, i) => {
    el.classList.toggle('selected', i === carColorIdx);
  });
  glossToggleEl.textContent = carGloss === 1 ? '✨ تلميع: مفعّل' : '🎨 تلميع: مطفي';
}

colorPickerEl.querySelectorAll('.color-swatch').forEach((el) => {
  el.addEventListener('click', () => {
    setCarColor(Number(el.dataset.idx));
    refreshCustomizationUI();
  });
});

glossToggleEl.addEventListener('click', () => {
  setCarGloss(carGloss === 1 ? 0 : 1);
  refreshCustomizationUI();
});

// ---------- Time-of-day mode picker ----------
const timeModePickerEl = document.getElementById('timeModePicker');

function refreshTimeModeUI() {
  timeModePickerEl.querySelectorAll('.time-mode-btn').forEach((el) => {
    el.classList.toggle('active', el.dataset.mode === getTimeMode());
  });
}

timeModePickerEl.querySelectorAll('.time-mode-btn').forEach((el) => {
  el.addEventListener('click', () => {
    setTimeMode(el.dataset.mode);
    refreshTimeModeUI();
    updateDayNight(0); // preview the chosen mode on the menu scene
  });
});

// ---------- Initial display ----------
refreshBestDisplay();
refreshTimeModeUI();
refreshCustomizationUI();
initModelSelect();
// Show model select screen on startup (game scene renders behind it)
showModelSelect();