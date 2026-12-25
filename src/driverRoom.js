import { displayDriver, resetPreview } from './driverStage.js';
import { drivers, loadDriver, selectedSuit } from './drivers.js';
import { t, onLanguageChange } from './i18n.js';

const openButton = document.getElementById('driversBtn');
const room = document.getElementById('driverRoom');
const driverList = document.getElementById('driverList');
const suitList = document.getElementById('suitList');
const preview = document.getElementById('driverPreview');
let profile = loadDriver();
let draft;

export function activeSuit() {
  return selectedSuit(profile);
}

function portrait(element, suit) {
  element.style.setProperty('--portrait', 'url("' + suit.image + '")');
  element.style.setProperty('--accent', suit.color);
}

function refreshBadges() {
  const name = t(drivers.find(d => d.id === profile.driver).name);
  const suit = activeSuit();
  const label = name + ' · ' + t(suit.id);
  portrait(openButton, suit);
  openButton.setAttribute('aria-label', t('chooseDriver') + ' · ' + label);
  for (const badge of document.querySelectorAll('.driver-badge')) {
    portrait(badge, suit);
    badge.textContent = badge.id === 'raceDriver' ? name : label;
    badge.title = label;
  }
}

function choice(list, select) {
  const button = document.createElement('button');
  button.type = 'button';
  button.onclick = select;
  list.append(button);
  return button;
}

function refreshPreview() {
  const driver = drivers.find(d => d.id === draft.driver);
  const current = selectedSuit(draft);
  drivers.forEach((d, i) => {
    const button = driverList.children[i];
    button.textContent = t(d.name);
    portrait(button, selectedSuit(draft, d.id));
    button.setAttribute('aria-pressed', d === driver);
  });
  driver.suits.forEach((suit, i) => {
    const button = suitList.children[i];
    button.textContent = t(suit.id);
    portrait(button, suit);
    button.setAttribute('aria-pressed', suit === current);
  });
  room.style.setProperty('--accent', current.color);
  preview.setAttribute('aria-label', t(driver.name) + ' · ' + t(current.id));
  displayDriver(driver, current);
}

function showSuits(driver) {
  suitList.replaceChildren();
  for (const suit of driver.suits) {
    choice(suitList, () => {
      draft.outfits[driver.id] = suit.id;
      refreshPreview();
    });
  }
  refreshPreview();
}

for (const driver of drivers) {
  choice(driverList, () => {
    draft.driver = driver.id;
    showSuits(driver);
  });
}

openButton.onclick = () => {
  draft = { driver: profile.driver, outfits: { ...profile.outfits } };
  resetPreview();
  showSuits(drivers.find(d => d.id === draft.driver));
  room.showModal();
  driverList.querySelector('[aria-pressed="true"]').focus();
};
document.getElementById('closeDrivers').onclick = () => room.close();
document.getElementById('saveDriver').onclick = () => {
  profile = draft;
  localStorage.setItem('nrDriver', JSON.stringify(profile));
  refreshBadges();
  room.close();
};

room.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const horizontal = ['ArrowLeft', 'ArrowRight'].includes(event.key);
  if (!horizontal && !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  const list = horizontal ? driverList : suitList;
  const selected = list.querySelector('[aria-pressed="true"]');
  const next = event.key === 'ArrowRight' || event.key === 'ArrowDown';
  const button = next ? selected.nextElementSibling || list.firstElementChild
                      : selected.previousElementSibling || list.lastElementChild;
  button.click();
  button.focus();
});

onLanguageChange(refreshBadges);
refreshBadges();
