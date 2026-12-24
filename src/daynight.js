// ============================================================
//  Day/Night cycle — palettes, time mode, and scene color updates
// ============================================================

import * as THREE from 'three';
import { DAY_NIGHT_PERIOD } from './config.js';
import { TRACKS, track } from './tracks.js';
import {
  scene, moonLight, stars, sun, mountainMat, ridgeMat, ground, ambientLight, skyUniforms, glowMats,
} from './scene.js';
import { trimMat } from './road.js';
import { facadeMat } from './scenery.js';

// ---------- Time mode ----------
let timeMode = localStorage.getItem('nightRacerTimeMode') || 'cycle';
if (timeMode !== 'night' && timeMode !== 'day') timeMode = 'cycle';

export function getTimeMode() { return timeMode; }
export function setTimeMode(mode) {
  timeMode = mode;
  localStorage.setItem('nightRacerTimeMode', timeMode);
}

// ---------- Cycle state ----------
let dayTime = 0;
let dayFactor = 0;

export function getDayFactor() { return dayFactor; }

export function resetDayTime() {
  dayTime = timeMode === 'day' || track.startInDay ? DAY_NIGHT_PERIOD / 2 : 0;
}

// ---------- Palettes ----------
const C = hex => new THREE.Color(hex);
const DEFAULT_DAY = {
  sky: C(0x2f86e0), horizon: C(0xbfe2f7), ambient: C(0xd5e6ff),
  light: C(0xfff0d0), mountain: C(0x5f7fa8), ground: C(0x4b6b58), lower: C(0x6b7a68),
};
const DUSK = C(0xff6a3a);
const MOON = C(0x8f9dff);
const GROUND_NIGHT = C(0x141026);
const MOUNTAIN_NIGHT = C(0x12062a);
const FACADE_NIGHT = C(0x4a4a5c);
const FACADE_DAY = C(0xffffff);

const toColors = o => Object.fromEntries(Object.entries(o).map(([k, hex]) => [k, C(hex)]));
const palettes = new Map(TRACKS.map(t => [t, {
  day: { ...DEFAULT_DAY, ...toColors(t.day) },
  themes: t.themes.map(toColors),
}]));
// the current night palette eases toward the active level's theme
let theme = palettes.get(track).themes[0];
const night = { sky: C(0), horizon: C(0), ambient: C(0), neon: C(0) };
for (const k in night) night[k].copy(theme[k]);

// `instant` skips the fade (used when a new run starts)
export function updateSceneColors(level, instant = false) {
  const { themes } = palettes.get(track);
  theme = themes[(level - 1) % themes.length];
  if (instant) for (const k in night) night[k].copy(theme[k]);
}

// Lights that only make sense in the dark (player head lights, under glow)
const nightLights = [];
export function registerNightLight(light, nightI, dayI) {
  nightLights.push({ light, nightI, dayI });
}

// ---------- Update ----------
export function updateDayNight(dt) {
  if (timeMode === 'night') dayFactor = 0;
  else if (timeMode === 'day') dayFactor = 1;
  else {
    dayTime = (dayTime + dt) % DAY_NIGHT_PERIOD;
    const raw = 0.5 - 0.5 * Math.cos((dayTime / DAY_NIGHT_PERIOD) * Math.PI * 2);
    dayFactor = THREE.MathUtils.smoothstep(raw, 0.15, 0.85);
  }
  const f = dayFactor;
  const DAY = palettes.get(track).day;
  const dusk = 4 * f * (1 - f); // peaks halfway through the transition

  const k = 1 - Math.exp(-dt * 1.5);
  for (const key in night) night[key].lerp(theme[key], k);

  // sky & fog share the horizon colour so the road melts into it
  skyUniforms.top.value.copy(night.sky).lerp(DAY.sky, f);
  const horizon = skyUniforms.horizon.value.copy(night.horizon).lerp(DAY.horizon, f).lerp(DUSK, dusk * 0.45);
  scene.fog.color.copy(horizon);

  ambientLight.color.copy(night.ambient).lerp(DAY.ambient, f);
  ambientLight.groundColor.copy(night.horizon).lerp(DAY.lower, f);
  ambientLight.intensity = 1.5 + f * 0.6;

  moonLight.color.copy(MOON).lerp(DAY.light, f).lerp(DUSK, dusk * 0.4);
  moonLight.intensity = 1.5 + f * 1.7;

  for (const { light, nightI, dayI } of nightLights) {
    light.intensity = THREE.MathUtils.lerp(nightI, dayI, f);
  }
  for (const g of glowMats) {
    const v = THREE.MathUtils.lerp(g.night, g.day, f);
    if (g.mat === trimMat) g.mat.color.copy(night.neon).multiplyScalar(v);
    else if (g.base) g.mat.color.copy(g.base).multiplyScalar(v);
    else g.mat.emissiveIntensity = v;
  }

  stars.material.opacity = 1 - f;
  stars.visible = f < 0.98;

  // retro sun sinks below the horizon by day
  sun.position.y = 52 - f * 135;
  sun.visible = f < 0.98;

  mountainMat.color.copy(MOUNTAIN_NIGHT).lerp(DAY.mountain, f);
  ridgeMat.color.copy(night.neon);
  ridgeMat.opacity = 0.55 * (1 - f);
  facadeMat.color.copy(FACADE_NIGHT).lerp(FACADE_DAY, f);
  ground.material.color.copy(GROUND_NIGHT).lerp(DAY.ground, f);
}
