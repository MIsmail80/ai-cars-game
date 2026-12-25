import { t, onLanguageChange } from './i18n.js';
// ============================================================
//  UI — overlays, start/game-over/pause flow, customization pickers
// ============================================================

import { state, resetState, saveBest } from './state.js';
import { resetRoad, roadState } from './road.js';
import { activeSuit } from './driverRoom.js';
import { resetPlayer, setDriverGlow, setCarColor, setCarGloss, carColorIdx, carGloss } from './player.js';
import { clearEnemies } from './enemies.js';
import { clearCollectibles } from './collectibles.js';
import { clearObstacles } from './obstacles.js';
import { updateSceneColors, resetDayTime, getTimeMode, setTimeMode, updateDayNight } from './daynight.js';
import { formatTime, finalScoreEl, newBestEl, bestEl, bestTimeEl, refreshBestDisplay } from './hud.js';
import { resetInput, setTogglePause } from './input.js';
import { Sound } from '../sound.js';

const overlay = document.getElementById('overlay');
const gameoverEl = document.getElementById('gameover');
const pauseBtn = document.getElementById('pauseBtn');
const pauseOverlay = document.getElementById('pauseOverlay');

const tracks = document.querySelectorAll('[data-track]');
function selectTrack(id) {
  for (const button of tracks) {
    button.setAttribute('aria-pressed', String(button.dataset.track === id));
  }
  document.getElementById('region').disabled = id !== 'neon';
}
for (const button of tracks) {
  button.onclick = () => {
    localStorage.setItem('nrTrack', button.dataset.track);
    selectTrack(button.dataset.track);
  };
}
let savedTrack = localStorage.getItem('nrTrack');
if (savedTrack === 'candy') {
  savedTrack = 'maryam';
  localStorage.setItem('nrTrack', savedTrack);
}
selectTrack([...tracks].some(b => b.dataset.track === savedTrack) ? savedTrack : 'neon');

// ---------- Pause ----------
export function togglePause() {
  if (!state.running) return;
  state.paused = !state.paused;
  pauseOverlay.classList.toggle('hidden', !state.paused);
  pauseBtn.classList.toggle('hidden', state.paused);
  if (state.paused) {
    resetInput();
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
function refreshMuteLabel() {
  muteBtn.title = t(muteBtn.getAttribute('aria-pressed') === 'true' ? 'unmute' : 'mute');
  muteBtn.setAttribute('aria-label', muteBtn.title);
}
muteBtn.addEventListener('click', () => {
  Sound.init();
  const muted = Sound.toggleMute();
  muteBtn.setAttribute('aria-pressed', String(muted));
  refreshMuteLabel();
});

// ---------- Start / Game over ----------
export function startGame() {
  document.body.className = 'playing';
  for (const animation of document.getElementById('reward').getAnimations()) animation.cancel();
  document.getElementById('reward').textContent = '';
  document.getElementById('level').textContent = '1';
  document.getElementById('nearMiss').textContent = '0';
  resetInput();
  state.showroom = false;
  resetState();
  setDriverGlow(activeSuit().color);
  resetRoad(document.querySelector('[data-track][aria-pressed="true"]').dataset.track);
  resetPlayer();
  clearEnemies();
  clearCollectibles();
  clearObstacles();

  updateSceneColors(1 + state.region);
  resetDayTime();
  updateDayNight(0); // apply the chosen mode immediately

  pauseOverlay.classList.add('hidden');
  pauseBtn.classList.remove('hidden');

  Sound.init();
  Sound.resume();
  Sound.startGame();
  Sound.startEngine();

  overlay.classList.add('hidden');
  gameoverEl.classList.add('hidden');
}

export function gameOver() {
  document.body.className = '';
  resetInput();
  state.running = false;
  state.paused = false;
  pauseOverlay.classList.add('hidden');
  pauseBtn.classList.add('hidden');
  state.shake = 1;
  state.nitroActive = false;
  Sound.stopEngine();
  Sound.crash();
  finalScoreEl.textContent = Math.floor(state.score);

  // stats
  document.getElementById('treasureStat').hidden = roadState.track !== 'anas';
  document.getElementById('statTreasures').textContent = state.treasures;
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
  document.getElementById('records').textContent = t('best') + ' ' + state.best + '  ·  ' + t('bestTime') + ' ' + formatTime(state.bestTime);
  refreshBestDisplay();

  setTimeout(() => gameoverEl.classList.remove('hidden'), 600);
}

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('restartBtn').addEventListener('click', startGame);

// ---------- Car customization UI ----------
const colorPickerEl = document.getElementById('colorPicker');
const glossToggleEl = document.getElementById('glossToggle');

function refreshCustomizationUI() {
  colorPickerEl.querySelectorAll('.color-swatch').forEach((el, i) => {
    el.classList.toggle('selected', i === carColorIdx);
    el.setAttribute('aria-pressed', String(i === carColorIdx));
  });
  glossToggleEl.textContent = t(carGloss ? 'gloss' : 'matte');
  glossToggleEl.setAttribute('aria-pressed', String(!!carGloss));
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
  timeModePickerEl.querySelectorAll('[data-mode]').forEach((el) => {
    el.classList.toggle('active', el.dataset.mode === getTimeMode());
  });
}

timeModePickerEl.querySelectorAll('[data-mode]').forEach((el) => {
  el.addEventListener('click', () => {
    setTimeMode(el.dataset.mode);
    refreshTimeModeUI();
    updateDayNight(0);
  });
});

document.getElementById('optionsBtn').onclick = () => document.getElementById('options').showModal();

// ---------- Initial display ----------
refreshBestDisplay();
refreshTimeModeUI();
function refreshLabels() {
  refreshMuteLabel();
  refreshCustomizationUI();
}
onLanguageChange(refreshLabels);
refreshLabels();
document.getElementById('home').onclick = () => {
  gameoverEl.classList.add('hidden');
  state.showroom = true;
  overlay.classList.remove('hidden');
  state.offset = state.speed = state.lateralVel = 0;
  state.level = 1;
  state.elapsed = 0;
  updateSceneColors(1 + state.region);
  resetRoad();
  resetPlayer();
  clearEnemies();
  clearObstacles();
  clearCollectibles();
};
