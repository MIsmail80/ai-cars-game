// ============================================================
//  Characters — the drivers, their outfits, and the saved choice
//  To add a driver: an entry in CHARACTERS + `driver_<id>` in i18n.js.
//  To add an outfit: an entry in the driver's `outfits` + `outfit_<id>` in i18n.js.
// ============================================================

// build   width of the body (1 = as modelled in characterBody.js)
// face    skin colours and proportions measured from photos — see characterHead.js
//         units: half a head, from the middle of the head (x sideways, y up)
//         eye     tilt lifts the outer corner, taper narrows the eye toward it
//         size    head size on the body (world units)
//         jaw     height of the lower half of the head (1 = same as the upper half), ridge: brow bone
//         width   [height, half width] outline — brow.line   [x, y, half thickness]
// hair    'fringe' (straight, swept to one side) or 'curls' (little twists in front, curly bob)
// outfit  cut     'suit' | 'crew' | 'jacket' | 'overall' | 'skirt' — see characterBody.js
//         main / second / accent   cloth colours, pants / shoes   where they differ
//         art     pattern painted on the cloth — see outfitArt.js
//         headset, helmet   extras
//         glow    podium light, where `main` is too dark or too pale for it
export const CHARACTERS = [
  {
    id: 'anas',
    label: 'ANAS',
    number: '77',
    build: 0.94,
    face: {
      skin: '#f4c0a2', blush: '#ee9682', shadow: '#b9745e', lip: '#d98b7e', lipLight: '#efb2a5',
      // a little boy's skull: as hers, with a slightly longer and squarer jaw
      size: 0.238, jaw: 0.89, ridge: 0.002,
      width: [[-0.89, 0.53], [-0.81, 0.6], [-0.69, 0.645], [-0.53, 0.65], [-0.33, 0.64], [-0.06, 0.635], [0.25, 0.655], [0.6, 0.7], [1, 0.71]],
      forehead: 0.04, socket: 0.03, cheeks: 0.055, chin: 0.03,
      eye: { x: 0.268, y: -0.075, w: 0.139, h: 0.055, iris: 0.075, tilt: 0.11, taper: 0.36, out: 0.02, line: 0.009, lashes: 0.25, color: '#2a1710' },
      brow: {
        color: '#523a30', hairs: 480, soft: 0.15,
        line: [[0.12, 0.066, 0.015], [0.19, 0.076, 0.024], [0.29, 0.083, 0.025], [0.38, 0.068, 0.019], [0.46, 0.03, 0.008]],
      },
      nose: { y: -0.36, width: 0.136, bridge: 0.004, tip: 0.07, wings: 0.07 },
      mouth: { y: -0.53, width: 0.205, sag: 0.034, open: 0.042, lips: 0.026 },
      ears: { x: 0.615, size: 0.94, out: 0.58 },
      moles: [[-0.43, -0.07, 0.011]],
    },
    hair: { style: 'fringe', color: '#1f1613', shine: '#3f2d26' },
    outfits: [
      { id: 'champion', cut: 'suit', art: 'stripes', main: '#d8141f', second: '#f6f6f4', accent: '#15161b', shoes: '#15161b', helmet: true },
      { id: 'lightning', cut: 'suit', art: 'bolts', main: '#14171f', second: '#00b9e8', accent: '#e9f23a', shoes: '#e8edf2', helmet: true, glow: '#00b9e8' },
      { id: 'pit', cut: 'crew', art: 'team', main: '#1746b8', second: '#ff7a1a', accent: '#ffffff', pants: '#20242e', shoes: '#ff7a1a', headset: true },
      { id: 'street', cut: 'jacket', art: 'street', main: '#3c4232', second: '#14150f', accent: '#f1f0e8', pants: '#4f7199', shoes: '#f3f1ec', glow: '#ffa23a' },
    ],
  },
  {
    id: 'maryam',
    label: 'MARYAM',
    number: '11',
    build: 0.9,
    face: {
      skin: '#f4bfa1', blush: '#f0907f', shadow: '#b9745e', lip: '#dc7f7c', lipLight: '#f2ada6',
      // a little girl's skull: short lower face, round forehead, full cheeks, small chin
      size: 0.226, jaw: 0.87, ridge: 0,
      width: [[-0.87, 0.5], [-0.79, 0.56], [-0.68, 0.605], [-0.52, 0.625], [-0.33, 0.63], [-0.06, 0.63], [0.25, 0.66], [0.6, 0.71], [1, 0.72]],
      forehead: 0.055, socket: 0.026, cheeks: 0.05, chin: 0.03,
      eye: { x: 0.272, y: -0.075, w: 0.138, h: 0.054, iris: 0.072, tilt: 0.13, taper: 0.36, out: 0.02, line: 0.0115, lashes: 0.75, color: '#23120c' },
      brow: {
        color: '#553b2f', hairs: 520, soft: 0.15,
        line: [[0.12, 0.072, 0.014], [0.19, 0.087, 0.022], [0.29, 0.101, 0.023], [0.38, 0.087, 0.017], [0.46, 0.046, 0.007]],
      },
      nose: { y: -0.35, width: 0.138, bridge: 0.002, tip: 0.066, wings: 0.07 },
      mouth: { y: -0.53, width: 0.178, sag: 0.014, open: 0, lips: 0.03 },
      ears: { x: 0.61, size: 0.84, out: 0.42 },
    },
    hair: { style: 'curls', color: '#1f1411', shine: '#432b22', bands: '#45d08a', clip: '#ff6fae' },
    outfits: [
      { id: 'rose', cut: 'suit', art: 'hearts', main: '#f0468c', second: '#fff4f8', accent: '#7a1f58', shoes: '#fff4f8', helmet: true },
      { id: 'galaxy', cut: 'suit', art: 'stars', main: '#4b2aa8', second: '#22d0c3', accent: '#ffd75e', shoes: '#22d0c3', helmet: true },
      { id: 'mechanic', cut: 'overall', art: 'patches', main: '#5f7a5c', second: '#fdfcf6', accent: '#ff7d9c', shoes: '#fdfcf6', headset: true, glow: '#7fe08a' },
      { id: 'paddock', cut: 'skirt', art: 'varsity', main: '#fbf6fa', second: '#e8357e', accent: '#2a2f6b', pants: '#23264f', shoes: '#fbf6fa', glow: '#e8357e' },
    ],
  },
];

// ---------- Selection: each player on this device has a driver, and an outfit for every driver ----------
const suffix = who => (who ? '_p2' : '');
const driverKey = who => `nightRacerDriver${suffix(who)}`;
const outfitKey = (id, who) => `nightRacerOutfit_${id}${suffix(who)}`;
const find = (list, id, fallback = 0) => { const i = list.findIndex(x => x.id === id); return i < 0 ? fallback : i; };

const chosen = [0, 1].map(who => ({
  driver: find(CHARACTERS, localStorage.getItem(driverKey(who)), who), // the second player starts as Maryam
  outfits: CHARACTERS.map(c => find(c.outfits, localStorage.getItem(outfitKey(c.id, who)))),
}));

let editing = 0; // the player whose driver the menu is changing
export let driverIdx = chosen[0].driver;
export function editDriver(who) {
  editing = who;
  driverIdx = chosen[who].driver;
}

export function driverOf(who) {
  const { driver, outfits } = chosen[who];
  return { driver: { id: CHARACTERS[driver].id, index: driver }, outfit: outfits[driver] };
}

export const getDriver = () => CHARACTERS[driverIdx];
export const getOutfitIdx = (driver = driverIdx) => chosen[editing].outfits[driver];
export const getOutfit = (driver = driverIdx) => CHARACTERS[driver].outfits[getOutfitIdx(driver)];

export function setDriver(idx) {
  driverIdx = chosen[editing].driver = idx;
  localStorage.setItem(driverKey(editing), CHARACTERS[idx].id);
}

// Each driver remembers their own outfit
export function setOutfit(idx) {
  chosen[editing].outfits[driverIdx] = idx;
  localStorage.setItem(outfitKey(getDriver().id, editing), getOutfit().id);
}
