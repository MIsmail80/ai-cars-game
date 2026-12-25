// ============================================================
//  Driver select — the screen for choosing a driver and an outfit
// ============================================================

import { state } from './state.js';
import { CHARACTERS, driverIdx, getDriver, getOutfitIdx, setDriver, setOutfit } from './characters.js';
import { showDriver, hideDriver, turnDriver, holdDriver, portrait } from './dressingRoom.js';
import { t, onLangChange } from './i18n.js';

const $ = id => document.getElementById(id);
const screen = $('driverScreen'), menu = $('overlay'), list = $('outfits');
const isOpen = () => state.menu === 'driver';

// ---------- Texts and pictures ----------
// The driver's face and name on the menu, in the HUD and with the results
function refreshNames() {
  const name = t(`driver_${getDriver().id}`);
  for (const el of document.querySelectorAll('[data-driver-face]')) el.alt = name;
  for (const el of document.querySelectorAll('[data-driver-name]')) el.textContent = name;
}
function refreshFaces() {
  const url = portrait(driverIdx, getOutfitIdx(), 'face');
  for (const el of document.querySelectorAll('[data-driver-face]')) el.src = url;
}

function refreshTexts() {
  const { id, outfits } = getDriver();
  $('driverName').textContent = t(`driver_${id}`);
  $('driverCount').textContent = `${driverIdx + 1} / ${CHARACTERS.length}`;
  [...list.children].forEach((el, i) => {
    el.classList.toggle('selected', i === getOutfitIdx());
    el.setAttribute('aria-pressed', i === getOutfitIdx());
    el.lastElementChild.textContent = t(`outfit_${outfits[i].id}`);
  });
}

function buildOutfitCards() {
  const driver = driverIdx;
  list.replaceChildren(...getDriver().outfits.map((outfit, i) => {
    const card = document.createElement('button');
    card.className = 'outfit';
    card.style.setProperty('--c', outfit.main);
    card.append(Object.assign(new Image(), { alt: '' }), document.createElement('span'));
    card.addEventListener('click', () => chooseOutfit(i));
    return card;
  }));
  // one picture per frame, so the screen opens without a hitch
  const images = [...list.querySelectorAll('img')];
  const next = (i) => {
    if (i === images.length || driver !== driverIdx || !isOpen()) return;
    images[i].src = portrait(driver, i, 'body');
    requestAnimationFrame(() => next(i + 1));
  };
  requestAnimationFrame(() => next(0));
}

// ---------- Choices ----------
function chooseOutfit(i) {
  if (i === getOutfitIdx()) return;
  setOutfit(i);
  showDriver();
  refreshTexts();
}

function cycleDriver(dir) {
  setDriver((driverIdx + dir + CHARACTERS.length) % CHARACTERS.length);
  showDriver(dir);
  buildOutfitCards();
  refreshTexts();
}
const cycleOutfit = (dir) => {
  const n = getDriver().outfits.length;
  chooseOutfit((getOutfitIdx() + dir + n) % n);
};

// ---------- Open / close ----------
function open() {
  state.menu = 'driver';
  menu.classList.add('hidden');
  screen.classList.remove('hidden');
  showDriver(1);
  buildOutfitCards();
  refreshTexts();
  $('driverDone').focus({ preventScroll: true, focusVisible: false });
}

function close() {
  state.menu = 'car';
  screen.classList.add('hidden');
  menu.classList.remove('hidden');
  hideDriver();
  refreshNames();
  refreshFaces();
}

$('driverBtn').addEventListener('click', open);
$('driverBack').addEventListener('click', close);
$('driverDone').addEventListener('click', close);
$('prevDriver').addEventListener('click', () => cycleDriver(-1));
$('nextDriver').addEventListener('click', () => cycleDriver(1));

window.addEventListener('keydown', (e) => {
  if (!isOpen() || e.repeat) return;
  if (e.code === 'Escape') close();
  else if (e.code === 'ArrowLeft') cycleDriver(-1);
  else if (e.code === 'ArrowRight') cycleDriver(1);
  else if (e.code === 'ArrowUp') cycleOutfit(-1);
  else if (e.code === 'ArrowDown') cycleOutfit(1);
});

// ---------- Drag to turn ----------
let lastX = null;
screen.addEventListener('pointerdown', (e) => {
  if (e.target !== screen) return;
  lastX = e.clientX;
  screen.setPointerCapture(e.pointerId);
  holdDriver(true);
});
screen.addEventListener('pointermove', (e) => {
  if (lastX === null) return;
  turnDriver(e.clientX - lastX);
  lastX = e.clientX;
});
for (const type of ['pointerup', 'pointercancel']) {
  screen.addEventListener(type, () => { lastX = null; holdDriver(false); });
}

onLangChange(() => { refreshNames(); if (isOpen()) refreshTexts(); });
refreshNames();
requestAnimationFrame(() => requestAnimationFrame(refreshFaces)); // the menu appears first
