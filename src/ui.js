// ============================================================
//  UI — overlays, start/game-over/pause flow, customization pickers
// ============================================================

import { state, resetState, saveBest } from './state.js';
import { resetRoad } from './road.js';
import { resetPlayer, setCarColor, setCarGloss, carColorIdx, carGloss } from './player.js';
import { clearEnemies } from './enemies.js';
import { clearCollectibles } from './collectibles.js';
import { clearObstacles } from './obstacles.js';
import { clearEffects } from './effects.js';
import { resetDayTime, getTimeMode, setTimeMode, updateDayNight, updateSceneColors } from './daynight.js';
import { formatTime, toKmh, resetHud, setHudVisible } from './hud.js';
import { setTogglePause, setToggleMute, clearKeys } from './input.js';
import { getQuality, setQuality } from './postfx.js';
import { Sound } from '../sound.js';

const $ = id => document.getElementById(id);
const overlay = $('overlay'), gameoverEl = $('gameover');
const pauseBtn = $('pauseBtn'), pauseOverlay = $('pauseOverlay'), nitroBtn = $('nitroBtn');

function setPlayingUI(on) {
  setHudVisible(on);
  pauseBtn.classList.toggle('hidden', !on);
  nitroBtn.classList.toggle('hidden', !on);
}

function clearTraffic() {
  clearEnemies();
  clearObstacles();
  clearCollectibles();
  clearEffects();
}

// ---------- Pause ----------
export function togglePause() {
  if (!state.running || state.crashing) return;
  state.paused = !state.paused;
  clearKeys();
  pauseOverlay.classList.toggle('hidden', !state.paused);
  pauseBtn.classList.toggle('hidden', state.paused);
  if (state.paused) {
    Sound.stopEngine();
    Sound.stopMusic();
  } else {
    document.activeElement?.blur();
    Sound.resume();
    Sound.startEngine();
    Sound.startMusic();
  }
}
setTogglePause(togglePause);
$('resumeBtn').addEventListener('click', togglePause);
pauseBtn.addEventListener('click', togglePause);

// ---------- Mute ----------
const muteBtn = $('muteBtn');
function toggleMute() {
  Sound.init();
  muteBtn.textContent = Sound.toggleMute() ? '🔇' : '🔊';
  muteBtn.blur();
}
setToggleMute(toggleMute);
muteBtn.addEventListener('click', toggleMute);

// ---------- Start / Game over ----------
export function startGame() {
  document.activeElement?.blur(); // Space is nitro, not "click the button again"
  clearKeys();
  resetState();
  resetRoad();
  resetPlayer();
  clearTraffic();

  resetDayTime();
  updateSceneColors(1, true);
  updateDayNight(0); // apply the chosen mode immediately

  resetHud();
  setPlayingUI(true);
  pauseOverlay.classList.add('hidden');
  overlay.classList.add('hidden');
  gameoverEl.classList.add('hidden');

  Sound.init();
  Sound.resume();
  Sound.startEngine();
  Sound.startMusic();
}

// Called once the crash sequence has finished
export function gameOver() {
  state.running = false;
  state.crashing = false;
  state.ended = true;
  state.speed = 0;
  Sound.stopMusic();
  setPlayingUI(false);

  const newBest = saveBest(state.score, state.elapsed);
  $('finalScore').textContent = Math.floor(state.score);
  $('statCars').textContent = state.carsPassed;
  $('statDistance').textContent = Math.floor(state.distance);
  $('statTopSpeed').textContent = toKmh(state.topSpeed);
  $('statNear').textContent = state.nearMissCount;
  $('statCombo').textContent = `×${state.bestCombo}`;
  $('statTime').textContent = formatTime(state.elapsed);
  $('newBest').classList.toggle('hidden', !newBest);
  if (newBest) Sound.newBest();
  refreshBest();
  gameoverEl.classList.remove('hidden');
}

function refreshBest() {
  const time = state.bestTime > 0 ? formatTime(state.bestTime) : '--:--';
  for (const el of document.querySelectorAll('[data-best]')) el.textContent = state.best;
  for (const el of document.querySelectorAll('[data-best-time]')) el.textContent = time;
}

$('startBtn').addEventListener('click', startGame);
$('restartBtn').addEventListener('click', startGame);
$('menuBtn').addEventListener('click', () => {
  clearTraffic();
  state.ended = false;
  gameoverEl.classList.add('hidden');
  overlay.classList.remove('hidden');
});

// ---------- Pickers ----------
const colorButtons = [...document.querySelectorAll('.color-swatch')];
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const glossBtn = $('glossToggle'), qualityBtn = $('qualityToggle');

function refreshPickers() {
  colorButtons.forEach((el, i) => el.classList.toggle('selected', i === carColorIdx));
  modeButtons.forEach(el => el.classList.toggle('active', el.dataset.mode === getTimeMode()));
  glossBtn.textContent = carGloss ? '✨ طلاء لامع' : '🎨 طلاء مطفي';
  glossBtn.classList.toggle('active', !!carGloss);
  const high = getQuality() === 'high';
  qualityBtn.textContent = high ? '💎 جودة عالية' : '⚡ جودة منخفضة';
  qualityBtn.classList.toggle('active', high);
}

for (const el of colorButtons) {
  el.addEventListener('click', () => { setCarColor(Number(el.dataset.idx)); refreshPickers(); });
}
for (const el of modeButtons) {
  el.addEventListener('click', () => {
    setTimeMode(el.dataset.mode);
    resetDayTime();
    refreshPickers();
    updateDayNight(0); // preview the chosen mode on the menu scene
  });
}
glossBtn.addEventListener('click', () => { setCarGloss(carGloss ? 0 : 1); refreshPickers(); });
qualityBtn.addEventListener('click', () => { setQuality(getQuality() === 'high' ? 'low' : 'high'); refreshPickers(); });

// ---------- Initial display ----------
refreshBest();
refreshPickers();
