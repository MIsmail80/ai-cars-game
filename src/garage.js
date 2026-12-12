import { state } from './state.js';

const profile = JSON.parse(localStorage.getItem('nrGarage') || '{"coins":0,"car":0,"owned":[0],"levels":[0,0,0,0]}');
const names = ['المحرك','الفرامل','التوجيه','النيترو'];
const cars = ['AE86','Sprint','GT'];
const garage = document.querySelector('#garage');
const shop = document.createElement('div');
shop.id = 'shop';
garage.parentElement.after(shop);
function save() {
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
export function setupCar() {
  const [engine, brakes, steering, boost] = profile.levels;
  state.accel = 22 + engine * 3 + profile.car * 2;
  state.brake = 55 + brakes * 6;
  state.handling = 11 + steering;
  state.nitroDrain = 35 - boost * 3;
  state.car = profile.car;
}
setupCar();
function render() {
  shop.replaceChildren();
  garage.textContent = 'رجوع';
  shop.textContent = 'رصيدك ' + profile.coins + ' عملة · تحدي الجولة ٥ تجاوزات مقابل ٥ عملات';
  function option(text, cost, buy, locked) {
    const btn = document.createElement('button');
    btn.textContent = text + (cost ? ' · ' + cost + ' عملات' : '');
    btn.disabled = locked || profile.coins < cost;
    btn.onclick = () => {
      profile.coins -= cost;
      buy();
      save();
      setupCar();
      render();
    };
    shop.append(btn);
  }
  cars.forEach((name,i) => {
    const owned = profile.owned.includes(i);
    option(name + (profile.car === i ? ' ✓' : ''), owned ? 0 : i * 10, () => {
      if (!owned) profile.owned.push(i);
      profile.car = i;
    }, profile.car === i);
  });
  names.forEach((name,i) => {
    const level = profile.levels[i];
    option(name + ' ' + level + '/3',level === 3 ? 0 : 3 * (level+1), () => profile.levels[i]++,level === 3);
  });
}
garage.onclick = () => {
  state.preview = !state.preview;
  document.body.classList.toggle('preview',state.preview);
  if (state.preview) render();
  else {
    shop.replaceChildren();
    garage.textContent = 'الجراج';
  }
};
