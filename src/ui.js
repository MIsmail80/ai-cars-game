// ============================================================
//  UI — overlays, start/game-over/pause flow, customization pickers
// ============================================================

import { state, resetState, saveBest } from './state.js';
import { resetRoad } from './road.js';
import { CAR_MODELS, CAR_COLORS, BLACK_PAINT } from './config.js';
import { TRACKS, track, trackIdx, setTrack } from './tracks.js';
import { resetPlayer, setCarColor, setCarGloss, setCarModel, carColorIdx, carGloss, carModelIdx } from './player.js';
import { showCar, setGaragePaint, turnCar, holdCar } from './garage.js';
import { dragToTurn } from './drag.js';
import './driverSelect.js'; // the driver screen and portraits wire themselves up
import { clearEnemies } from './enemies.js';
import { clearCollectibles } from './collectibles.js';
import { clearObstacles } from './obstacles.js';
import { clearEffects } from './effects.js';
import { resetDayTime, getTimeMode, setTimeMode, updateDayNight, updateSceneColors } from './daynight.js';
import { formatTime, toKmh, resetHud, setHudVisible } from './hud.js';
import { setTogglePause, setToggleMute, clearKeys } from './input.js';
import { getQuality, setQuality } from './postfx.js';
import { gpuName, integratedGpu } from './scene.js';
import { t, languages, getLang, setLang } from './i18n.js';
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
  muteBtn.classList.toggle('muted', Sound.toggleMute());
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
  toggleSettings(false);
  fadeIn();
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

// Cut from the garage to the road through black
function fadeIn() {
  const fade = $('fade');
  fade.classList.remove('run');
  void fade.offsetWidth; // restart the animation
  fade.classList.add('run');
}

$('startBtn').addEventListener('click', startGame);
$('restartBtn').addEventListener('click', startGame);
$('menuBtn').addEventListener('click', () => {
  clearTraffic();
  state.ended = false;
  gameoverEl.classList.add('hidden');
  overlay.classList.remove('hidden');
});

// ---------- Car select ----------
const prevBtn = $('prevCar'), nextBtn = $('nextCar');

function refreshCar() {
  const { brand, name, credit, paint } = CAR_MODELS[carModelIdx];
  $('carBrand').textContent = brand;
  $('carName').textContent = name;
  $('carCount').textContent = `${carModelIdx + 1} / ${CAR_MODELS.length}`;
  $('carPaint').classList.toggle('hidden', !paint);
  prevBtn.disabled = nextBtn.disabled = CAR_MODELS.length < 2;

  const line = $('carCredit');
  line.replaceChildren();
  if (!credit) return;
  const link = (text, href) => Object.assign(document.createElement('a'), { textContent: text, href, target: '_blank', rel: 'noopener' });
  line.append(`${t('modelBy')} `, link(credit.author, credit.authorUrl), ' — ', link(credit.source, credit.sourceUrl), ` (${credit.license})`);
}

function cycleCar(dir) {
  const n = CAR_MODELS.length;
  if (n < 2) return;
  setCarModel((carModelIdx + dir + n) % n);
  showCar(carModelIdx, dir);
  refreshCar();
  refreshPickers(); // each car has its own colour
}
prevBtn.addEventListener('click', () => cycleCar(-1));
nextBtn.addEventListener('click', () => cycleCar(1));
dragToTurn(overlay, turnCar, holdCar);

// ---------- Track select ----------
const thumbs = TRACKS.map(({ id }) => Object.assign(new Image(), { src: `assets/tracks/${id}.jpg` })); // preloaded

function refreshTrack() {
  $('trackThumb').src = thumbs[trackIdx].src;
  $('trackName').textContent = t(`track_${track.id}`);
  $('trackCount').textContent = `${trackIdx + 1} / ${TRACKS.length}`;
}

function cycleTrack(dir) {
  setTrack((trackIdx + dir + TRACKS.length) % TRACKS.length);
  refreshTrack();
}
$('prevTrack').addEventListener('click', () => cycleTrack(-1));
$('nextTrack').addEventListener('click', () => cycleTrack(1));

// ---------- Settings panel ----------
const settingsBtn = $('settingsBtn');
function toggleSettings(open) {
  $('settings').classList.toggle('hidden', !open);
  settingsBtn.setAttribute('aria-expanded', open);
}
settingsBtn.addEventListener('click', () => toggleSettings($('settings').classList.contains('hidden')));

window.addEventListener('keydown', (e) => {
  if (overlay.classList.contains('hidden')) return;
  if (e.code === 'Escape') toggleSettings(false);
  else if (e.code === 'ArrowLeft' && !e.repeat) cycleCar(-1);
  else if (e.code === 'ArrowRight' && !e.repeat) cycleCar(1);
  else if (e.code === 'ArrowUp' && !e.repeat) cycleTrack(-1);
  else if (e.code === 'ArrowDown' && !e.repeat) cycleTrack(1);
  else if (e.code === 'Enter' && !e.repeat && !e.target.closest?.('button, a, summary')) startGame();
});

// ---------- Pickers ----------
const colorButtons = [...document.querySelectorAll('.color-swatch')];
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const langButtons = languages.map(({ id, label, dir }) => {
  const el = Object.assign(document.createElement('button'), { className: 'chip', textContent: label, lang: id, dir });
  el.addEventListener('click', () => { setLang(id); refreshPickers(); refreshCar(); refreshTrack(); });
  return el;
});
$('langPicker').append(...langButtons);
const glossBtn = $('glossToggle'), qualityBtn = $('qualityToggle');

function refreshPickers() {
  const color = CAR_COLORS[carColorIdx];
  const accent = color === BLACK_PAINT ? 0xc4cad6 : color; // black would vanish on the dark menu
  document.documentElement.style.setProperty('--accent', `#${accent.toString(16).padStart(6, '0')}`);
  setGaragePaint(color, carGloss);
  colorButtons.forEach((el, i) => el.classList.toggle('selected', i === carColorIdx));
  modeButtons.forEach(el => el.classList.toggle('active', el.dataset.mode === getTimeMode()));
  langButtons.forEach(el => {
    el.classList.toggle('active', el.lang === getLang());
    el.setAttribute('aria-pressed', el.lang === getLang());
  });
  glossBtn.textContent = t(carGloss ? 'glossy' : 'matte');
  glossBtn.classList.toggle('active', !!carGloss);
  const high = getQuality() === 'high';
  qualityBtn.textContent = t(high ? 'highQuality' : 'lowQuality');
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
  });
}
glossBtn.addEventListener('click', () => { setCarGloss(carGloss ? 0 : 1); refreshPickers(); });
qualityBtn.addEventListener('click', () => { setQuality(getQuality() === 'high' ? 'low' : 'high'); refreshPickers(); });

// ---------- Initial display ----------
$('gpuName').textContent = gpuName;
$('gpuHint').classList.toggle('hidden', !integratedGpu);
refreshBest();
refreshPickers();
refreshCar();
refreshTrack();
showCar(carModelIdx);
