// ============================================================
//  UI — overlays, start/game-over/pause flow, customization pickers
// ============================================================

import { state, freshSeat, resetState, saveBest } from './state.js';
import { useSeat } from './seats.js';
import { game, isRace } from './views.js';
import { resetRoad } from './road.js';
import { CAR_MODELS, CAR_COLORS, BLACK_PAINT } from './config.js';
import { TRACKS, track, trackIdx, setTrack } from './tracks.js';
import { cars, loadCar, editCar, resetPlayer, setCarColor, setCarGloss, setCarModel, carColorIdx, carGloss, carModelIdx } from './player.js';
import { editDriver } from './characters.js';
import { race, resetRace, clearRace, standings } from './race.js';
import { listen, invited, backToLobby } from './lobby.js';
import { leaveRoom, room } from './net.js';
import { portrait } from './dressingRoom.js';
import { showCar, setGaragePaint, turnCar, holdCar } from './garage.js';
import { dragToTurn } from './drag.js';
import { openScreen, closeMenu, screenEl } from './menu.js';
import { refreshNames, refreshFaces } from './driverSelect.js';
import { clearEnemies } from './enemies.js';
import { clearCollectibles } from './collectibles.js';
import { clearObstacles } from './obstacles.js';
import { clearEffects } from './effects.js';
import { resetDayTime, getTimeMode, setTimeMode, updateDayNight, updateSceneColors } from './daynight.js';
import { formatTime, toKmh, resetHud, setHudVisible, makeHuds } from './hud.js';
import { setTogglePause, setToggleMute, clearKeys, padOf } from './input.js';
import { getTouchMode, getTouchSwap, setTouchMode, setTouchSwap } from './touch.js';
import { getQuality, setQuality, resize } from './postfx.js';
import { gpuName, integratedGpu } from './scene.js';
import { t, languages, getLang, setLang } from './i18n.js';
import { Sound } from '../sound.js';

const $ = id => document.getElementById(id);
const gameoverEl = $('gameover');
const pauseBtn = $('pauseBtn'), pauseOverlay = $('pauseOverlay');

function setPlayingUI(on) {
  setHudVisible(on);
  pauseBtn.classList.toggle('hidden', !on);
}

function clearTraffic() {
  clearEnemies();
  clearObstacles();
  clearCollectibles();
  clearEffects();
}

// ---------- Pause ----------
export function togglePause() {
  if (!state.running || (state.crashing && !isRace())) return;
  const open = pauseOverlay.classList.contains('hidden');
  pauseOverlay.classList.toggle('hidden', !open);
  pauseBtn.classList.toggle('hidden', open);
  if (open) $('resumeBtn').focus({ focusVisible: false });
  else document.activeElement?.blur();
  if (game.mode === 'online') return; // the others drive on, and so does this car
  state.paused = open;
  clearKeys();
  if (state.paused) {
    Sound.stopEngine();
    Sound.stopMusic();
  } else {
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
// online: { track, seed, lane } from the server, so that everybody gets the same race
function startGame(online = null) {
  document.activeElement?.blur(); // Space is nitro, not "click the button again"
  clearKeys();
  clearTraffic();
  if (online) setTrack(TRACKS[online.track] ? online.track : 0);
  game.seats = game.mode === 'local' ? 2 : 1;
  resize();
  makeHuds();
  refreshFaces();
  resetState();
  const phase = online?.seed ?? Math.random() * 100;
  for (let i = game.seats - 1; i >= 0; i--) { // ends with the first player in use
    useSeat(i);
    Object.assign(state, freshSeat());
    resetRoad(phase);
    resetPlayer(isRace() ? [0, 2][i + (online?.lane ?? 0) % 2] : 1);
    resetHud();
  }
  if (isRace()) resetRace();
  else clearRace();

  resetDayTime();
  updateSceneColors(1, true);
  updateDayNight(0); // apply the chosen mode immediately

  pauseOverlay.classList.add('hidden');
  gameoverEl.classList.add('hidden');
  closeMenu();
  setPlayingUI(true);
  fadeIn();

  Sound.init();
  Sound.resume();
  Sound.startEngine();
  Sound.startMusic();
}

// Mashed nitro buttons must not press "Play again" by accident
function focusResults() {
  setTimeout(() => { if (state.ended) $('restartBtn').focus({ focusVisible: false }); }, 900);
}

// ---------- Race results ----------
export function raceOver() {
  Object.assign(state, { running: false, ended: true, speed: 0 });
  pauseOverlay.classList.add('hidden');
  Sound.stopEngine();
  Sound.stopMusic();
  setPlayingUI(false);
  gameoverEl.classList.add('race');
  refreshStandings();
  gameoverEl.classList.remove('hidden');
  focusResults();
}

function refreshStandings() {
  if (!state.ended || !isRace()) return;
  const list = standings();
  $('raceTitle').textContent = t('wins', { name: list[0].name });
  $('standings').replaceChildren(...list.map((r, i) => {
    const row = document.createElement('li');
    const cell = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
    const name = cell('b', r.name);
    name.dir = 'auto';
    const result = r.time !== undefined ? r.time.toFixed(2) + 's'
      : r.gone ? t('left') : r.me ? `${Math.min(99, Math.floor(r.distance / race.length * 100))}%` : t('onTrack');
    row.append(cell('i', i + 1), Object.assign(new Image(), { src: portrait(r.driver, r.outfit, 'face'), alt: '' }), name, cell('span', result));
    row.classList.toggle('me', game.mode === 'online' && r.me);
    return row;
  }));
}
listen({
  start: ({ track: idx, seed }) => startGame({ track: idx, seed, lane: Math.max(0, room.players.findIndex(p => p.id === room.you)) }),
  finish: refreshStandings,
});

// Called once the crash sequence has finished
export function gameOver() {
  state.running = false;
  state.crashing = false;
  state.ended = true;
  state.speed = 0;
  gameoverEl.classList.remove('race');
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
  focusResults();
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

// From the results, or from a paused race that is abandoned
function leaveRace(next) {
  clearTraffic();
  clearRace();
  Object.assign(state, { running: false, paused: false, ended: false });
  setPlayingUI(false);
  if (game.seats > 1) cars(1).group.visible = false;
  game.seats = 1;
  resize();
  Sound.stopEngine();
  Sound.stopMusic();
  pauseOverlay.classList.add('hidden');
  gameoverEl.classList.add('hidden');
  refreshTrack(); // the host of an online race chose it
  next();
}
for (const el of document.querySelectorAll('[data-to-menu]')) {
  el.addEventListener('click', () => leaveRace(() => { leaveRoom(); openScreen('home'); }));
}
$('startBtn').addEventListener('click', () => (game.mode === 'online' ? openScreen('online') : startGame()));
$('restartBtn').addEventListener('click', () => {
  if (game.mode !== 'online') startGame();
  else leaveRace(room.code ? backToLobby : () => openScreen('online'));
});

// ---------- Game mode ----------
const tabs = [...document.querySelectorAll('[data-player]')];
let editing = 0;

function setMode(mode) {
  game.mode = mode;
  $('players').classList.toggle('hidden', mode !== 'local');
  if (mode === 'local') loadCar(1);
  refreshMode();
  if (editing) editPlayer(0);
}
function refreshMode() {
  $('modeName').textContent = t(`mode_${game.mode}`);
  $('startBtn').firstElementChild.textContent = t(game.mode === 'online' ? 'findRace' : 'play');
  $('homeBest').classList.toggle('hidden', isRace());
  refreshTabs();
}
function refreshTabs() {
  tabs.forEach((el, i) => {
    el.classList.toggle('active', i === editing);
    el.setAttribute('aria-pressed', i === editing);
    el.lastElementChild.textContent = t(padOf(i) ? 'controller' : matchMedia('(pointer: coarse)').matches ? 'touchSide' : `keys${i + 1}`);
  });
}
for (const type of ['gamepadconnected', 'gamepaddisconnected']) window.addEventListener(type, refreshTabs);

// Both players choose on the same screen, in turns
function editPlayer(i) {
  const dir = Math.sign(i - editing);
  editing = i;
  editCar(i);
  editDriver(i);
  showCar(carModelIdx, dir);
  refreshTabs();
  refreshCar();
  refreshPickers();
  refreshNames();
}
tabs.forEach((el, i) => el.addEventListener('click', () => { if (i !== editing) editPlayer(i); }));

for (const el of document.querySelectorAll('[data-play]')) {
  el.addEventListener('click', () => { setMode(el.dataset.play); openScreen('home'); });
}
// Where the game opens: the modes, or straight in the lobby with a friend's link
export function firstScreen() {
  if (!invited) return 'modes';
  setMode('online');
  return 'online';
}

// ---------- Car select ----------
function refreshCar() {
  const { brand, name, credit, paint } = CAR_MODELS[carModelIdx];
  $('carBrand').textContent = brand;
  $('carName').textContent = name;
  $('carCount').textContent = `${carModelIdx + 1} / ${CAR_MODELS.length}`;
  $('carPaint').classList.toggle('hidden', !paint);

  const line = $('carCredit');
  line.replaceChildren();
  if (!credit) return;
  const link = (text, href) => Object.assign(document.createElement('a'), { textContent: text, href, target: '_blank', rel: 'noopener' });
  line.append(`${t('modelBy')} `, link(credit.author, credit.authorUrl), ' — ', link(credit.source, credit.sourceUrl), ` (${credit.license})`);
}

function cycleCar(dir) {
  const n = CAR_MODELS.length;
  setCarModel((carModelIdx + dir + n) % n);
  showCar(carModelIdx, dir);
  refreshCar();
  refreshPickers(); // each car has its own colour
}
$('prevCar').addEventListener('click', () => cycleCar(-1));
$('nextCar').addEventListener('click', () => cycleCar(1));
for (const name of ['home', 'tracks', 'settings', 'online']) dragToTurn(screenEl(name), turnCar, holdCar);

// ---------- Track select ----------
const trackCards = TRACKS.map(({ id }, i) => {
  const card = Object.assign(document.createElement('button'), { className: 'track-card' });
  card.append(Object.assign(new Image(), { src: `assets/tracks/${id}.jpg`, alt: '' }), document.createElement('b'), document.createElement('span'));
  card.addEventListener('click', () => chooseTrack(i));
  return card;
});
$('trackList').append(...trackCards);

function refreshTrack() {
  $('homeTrack').textContent = t(`track_${track.id}`);
  trackCards.forEach((card, i) => {
    card.classList.toggle('selected', i === trackIdx);
    card.setAttribute('aria-pressed', i === trackIdx);
    card.children[1].textContent = t(`track_${TRACKS[i].id}`);
    card.children[2].textContent = t(`trackInfo_${TRACKS[i].id}`);
  });
}

function chooseTrack(i) {
  setTrack((i + TRACKS.length) % TRACKS.length);
  refreshTrack();
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (state.menu === 'home') {
    if (e.code === 'ArrowLeft') cycleCar(-1);
    else if (e.code === 'ArrowRight') cycleCar(1);
  } else if (state.menu === 'tracks') {
    if (e.code === 'ArrowUp') chooseTrack(trackIdx - 1);
    else if (e.code === 'ArrowDown') chooseTrack(trackIdx + 1);
  }
});

// ---------- Pickers ----------
const colorButtons = [...document.querySelectorAll('.color-swatch')];
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const langButtons = languages.map(({ id, label, dir }) => {
  const el = Object.assign(document.createElement('button'), { className: 'chip', textContent: label, lang: id, dir });
  el.addEventListener('click', () => { setLang(id); refreshPickers(); refreshCar(); refreshTrack(); refreshMode(); });
  return el;
});
$('langPicker').append(...langButtons);
const touchButtons = [...document.querySelectorAll('.chip[data-touch]')];
const swapBtn = $('touchSwap');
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
  touchButtons.forEach(el => {
    el.classList.toggle('active', el.dataset.touch === getTouchMode());
    el.setAttribute('aria-pressed', el.dataset.touch === getTouchMode());
  });
  for (const el of document.querySelectorAll('[data-touch-info]')) el.textContent = t(`touchInfo_${getTouchMode()}`);
  swapBtn.classList.toggle('active', getTouchSwap());
  swapBtn.setAttribute('aria-pressed', getTouchSwap());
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
for (const el of touchButtons) {
  el.addEventListener('click', () => { setTouchMode(el.dataset.touch); refreshPickers(); });
}
swapBtn.addEventListener('click', () => { setTouchSwap(!getTouchSwap()); refreshPickers(); });
glossBtn.addEventListener('click', () => { setCarGloss(carGloss ? 0 : 1); refreshPickers(); });
qualityBtn.addEventListener('click', () => { setQuality(getQuality() === 'high' ? 'low' : 'high'); refreshPickers(); });

// ---------- Initial display ----------
$('gpuName').textContent = gpuName;
$('gpuHint').classList.toggle('hidden', !integratedGpu);
refreshBest();
refreshPickers();
refreshCar();
refreshTrack();
refreshMode();
export const carShown = showCar(carModelIdx); // main.js ends the intro after this
