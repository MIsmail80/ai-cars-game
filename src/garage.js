import { t, onLanguageChange } from './i18n.js';
import { state } from './state.js';
import { showVehicle } from './player.js';
import { controlCode } from './input.js';
import { vehicles } from './vehicles.js';

const profile = JSON.parse(localStorage.getItem('nrGarage') || '{"coins":0,"car":0,"owned":[0],"levels":[0,0,0,0]}');
const names = ['engine', 'brakes', 'steering', 'nitro'];
const shop = document.querySelector('#shop');
const race = document.querySelector('#startBtn');
const buy = document.querySelector('#buyBtn');
const status = document.querySelector('#vehicleStatus');
const previous = document.querySelector('#previous');
const next = document.querySelector('#next');
const number = n => String(n).padStart(2, '0');
let index = Math.max(0, vehicles.findIndex(car => car.id === profile.car));
document.querySelector('#total').textContent = number(vehicles.length);
previous.disabled = next.disabled = vehicles.length === 1;

function refreshBalance() {
  document.querySelector('#coins').textContent = profile.coins;
  document.querySelector('#wallet').textContent = t('wallet', { coins: profile.coins });
}

function save() {
  refreshBalance();
  localStorage.setItem('nrGarage', JSON.stringify(profile));
}
export function award(message, coins = 0) {
  if (coins) {
    profile.coins += coins;
    save();
  }
  const el = document.querySelector('#reward');
  el.textContent = message;
  el.animate([{opacity:1,top:'20%'},{opacity:1,offset:.7},{opacity:0,top:'12%'}],{duration:1400,fill:'forwards'});
}
function setupCar() {
  const [engine, brakes, steering, boost] = profile.levels;
  state.accel = 22 + engine * 3 + (vehicles[index].acceleration ?? 0);
  state.brake = 55 + brakes * 6;
  state.handling = 11 + steering;
  state.nitroDrain = 35 - boost * 3;
}

function owned(entry) {
  return !entry.price || profile.owned.includes(entry.id);
}

const swatches = document.querySelectorAll('#colorPicker .color-swatch');
const glossToggle = document.querySelector('#glossToggle');
let paint;

function refreshPaint() {
  for (const el of swatches) {
    const selected = Number(el.dataset.idx) === paint?.color;
    el.classList.toggle('selected', selected);
    el.setAttribute('aria-pressed', String(selected));
    el.disabled = !paint;
  }
  glossToggle.disabled = !paint;
  glossToggle.textContent = t(paint?.gloss ? 'gloss' : 'matte');
  glossToggle.setAttribute('aria-pressed', String(!!paint?.gloss));
}

for (const el of swatches) {
  el.onclick = () => {
    paint.set(Number(el.dataset.idx), paint.gloss);
    refreshPaint();
  };
}
glossToggle.onclick = () => {
  paint.set(paint.color, !paint.gloss);
  refreshPaint();
};

let modelStatus = 'loading';
function refreshVehicleText() {
  const entry = vehicles[index];
  const unlocked = owned(entry);
  if (!unlocked) buy.firstElementChild.textContent = t('buy', { coins: entry.price });
  const coins = entry.price - profile.coins;
  if (modelStatus === 'loading') status.textContent = t('loading');
  else if (modelStatus === 'failed') status.textContent = t(unlocked ? 'fallback' : 'failed');
  else if (!unlocked && coins > 0) status.textContent = t(coins === 1 ? 'oneMissing' : 'missing', { coins });
  else status.textContent = '';
}

async function browse(step) {
  index = (index + step + vehicles.length) % vehicles.length;
  const entry = vehicles[index];
  const unlocked = owned(entry);
  document.querySelector('#make').textContent = entry.make;
  const name = document.querySelector('#modelName');
  name.textContent = entry.name;
  name.style.setProperty('--fit', (122 / entry.name.length) + 'cqw');
  document.querySelector('#current').textContent = number(index + 1);
  race.hidden = !unlocked;
  buy.hidden = unlocked;
  buy.disabled = race.disabled = true;
  modelStatus = 'loading';
  paint = null;
  refreshPaint();
  refreshVehicleText();
  const model = await showVehicle(entry);
  if (!model) return;
  modelStatus = model.fallback ? 'failed' : 'ready';
  refreshVehicleText();
  paint = model.paint;
  refreshPaint();
  if (unlocked) {
    if (profile.car !== entry.id) {
      profile.car = entry.id;
      save();
    }
    setupCar();
    race.disabled = false;
  } else {
    const missing = entry.price - profile.coins;
    buy.disabled = missing > 0 || !!model.fallback;
  }
}

previous.onclick = () => browse(-1);
next.onclick = () => browse(1);
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'SELECT' || !state.showroom || document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey) return;
  const code = controlCode(e);
  if (code !== 'ArrowLeft' && code !== 'ArrowRight') return;
  e.preventDefault();
  if (!e.repeat && vehicles.length > 1) browse(code === 'ArrowLeft' ? -1 : 1);
});
buy.onclick = () => {
  const entry = vehicles[index];
  if (owned(entry) || profile.coins < entry.price) return;
  profile.coins -= entry.price;
  profile.owned.push(entry.id);
  save();
  browse(0);
};

function renderShop() {
  shop.replaceChildren();
  names.forEach((name,i) => {
    const level = profile.levels[i];
    const cost = 3 * (level + 1);
    const btn = document.createElement('button');
    btn.textContent = t(name) + ' ' + level + '/3' + (level < 3 ? ' · ' + t('cost', { coins: cost }) : '');
    btn.disabled = level >= 3 || profile.coins < cost;
    btn.onclick = () => {
      profile.coins -= cost;
      profile.levels[i]++;
      save();
      setupCar();
      renderShop();
      const entry = vehicles[index];
      if (!owned(entry) && profile.coins < entry.price) {
        buy.disabled = true;
        refreshVehicleText();
      }
    };
    shop.append(btn);
  });
}
document.querySelector('#garage').onclick = () => {
  renderShop();
  document.querySelector('#workshop').showModal();
};
onLanguageChange(() => {
  refreshPaint();
  refreshBalance();
  refreshVehicleText();
});
refreshBalance();
browse(0);
