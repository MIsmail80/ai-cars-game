// ============================================================
//  Driver select — the screen for choosing a driver and an outfit
// ============================================================

import { state } from './state.js';
import { CHARACTERS, driverIdx, driverOf, getDriver, getOutfitIdx, setDriver, setOutfit } from './characters.js';
import { showDriver, hideDriver, turnDriver, holdDriver, portrait, takePhotos } from './dressingRoom.js';
import { dragToTurn } from './drag.js';
import { screenEl, onScreen } from './menu.js';
import { t, onLangChange } from './i18n.js';

const $ = id => document.getElementById(id);
const list = $('outfits');
const isOpen = () => state.menu === 'driver';

// ---------- Texts and pictures ----------
// The chosen driver's name on the main menu
export function refreshNames() {
  for (const el of document.querySelectorAll('[data-driver-name]')) el.textContent = t(`driver_${getDriver().id}`);
}
// The players' faces in the HUD and with the results; data-driver-face: which player
export function refreshFaces() {
  for (const el of document.querySelectorAll('[data-driver-face]')) {
    const { driver, outfit } = driverOf(Number(el.dataset.driverFace));
    el.src = portrait(driver.index, outfit, 'face');
    el.alt = t(`driver_${driver.id}`);
  }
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
  takePhotos([...list.querySelectorAll('img')].map((img, i) => () => { img.src = portrait(driver, i, 'body'); }));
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
onScreen('driver', () => {
  showDriver(1);
  buildOutfitCards();
  refreshTexts();
}, () => {
  hideDriver();
  refreshNames();
});

$('prevDriver').addEventListener('click', () => cycleDriver(-1));
$('nextDriver').addEventListener('click', () => cycleDriver(1));

window.addEventListener('keydown', (e) => {
  if (!isOpen() || e.repeat) return;
  if (e.code === 'ArrowLeft') cycleDriver(-1);
  else if (e.code === 'ArrowRight') cycleDriver(1);
  else if (e.code === 'ArrowUp') cycleOutfit(-1);
  else if (e.code === 'ArrowDown') cycleOutfit(1);
});

// ---------- Drag to turn ----------
dragToTurn(screenEl('driver'), turnDriver, holdDriver);

onLangChange(() => { refreshNames(); if (isOpen()) refreshTexts(); });
refreshNames();
