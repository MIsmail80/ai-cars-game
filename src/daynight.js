// ============================================================
//  Day/Night cycle — palettes, time mode, and scene color updates
// ============================================================

import * as THREE from 'three';
import { DAY_NIGHT_PERIOD, LEVEL_THEMES } from './config.js';
import { scene, moonLight, neonPink, stars, sun, mountainMat, ground, ambientLight } from './scene.js';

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
  dayTime = timeMode === 'day' ? DAY_NIGHT_PERIOD / 2 : 0;
}

// ---------- Palettes ----------
const NIGHT = {
  bg: new THREE.Color(0x0a0220),
  ambient: new THREE.Color(0x334466),
  sun: new THREE.Color(0x8899ff),
  mountain: new THREE.Color(0x1a0b3a),
  grid: new THREE.Color(0x0a0220),
};
const DAY = {
  bg: new THREE.Color(0x7ec8ff),
  ambient: new THREE.Color(0xbfd9ff),
  sun: new THREE.Color(0xfff2cc),
  mountain: new THREE.Color(0x5a7aa8),
  grid: new THREE.Color(0x2a4a3a),
};

const _tmpColor = new THREE.Color();
const GROUND_NIGHT = new THREE.Color(0xffffff);
const GROUND_DAY = new THREE.Color(0x8899aa);

// Reference to underGlow (set by player module)
let _underGlow = null;
export function setUnderGlow(light) { _underGlow = light; }

// ---------- Update ----------
export function updateDayNight(dt) {
  if (timeMode === 'night') {
    dayTime = 0;
    dayFactor = 0;
  } else if (timeMode === 'day') {
    dayTime = DAY_NIGHT_PERIOD / 2;
    dayFactor = 1;
  } else {
    dayTime = (dayTime + dt) % DAY_NIGHT_PERIOD;
    const phase = dayTime / DAY_NIGHT_PERIOD;
    const raw = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
    dayFactor = THREE.MathUtils.smoothstep(raw, 0.15, 0.85);
  }

  // sky & fog
  _tmpColor.copy(NIGHT.bg).lerp(DAY.bg, dayFactor);
  scene.background = _tmpColor;
  scene.fog.color.copy(_tmpColor);

  // lights
  ambientLight.color.copy(NIGHT.ambient).lerp(DAY.ambient, dayFactor);
  ambientLight.intensity = 1.2 + dayFactor * 0.6;

  moonLight.color.copy(NIGHT.sun).lerp(DAY.sun, dayFactor);
  moonLight.intensity = 1.4 + dayFactor * 1.2;

  // neon accents fade during the day
  neonPink.intensity = 2.2 * (1 - dayFactor * 0.85);
  if (_underGlow) _underGlow.intensity = 1.5 * (1 - dayFactor * 0.7);

  // stars fade out in daylight
  stars.material.opacity = 1 - dayFactor;
  stars.visible = dayFactor < 0.98;

  // retro sun sinks below the horizon at day
  sun.position.y = 38 - dayFactor * 70;
  sun.material.opacity = 1 - dayFactor * 0.9;

  // mountains & grid tint
  mountainMat.color.copy(NIGHT.mountain).lerp(DAY.mountain, dayFactor);
  ground.material.color.copy(GROUND_NIGHT).lerp(GROUND_DAY, dayFactor);
}

// ---------- Level themes ----------
export function updateSceneColors(level) {
  const theme = LEVEL_THEMES[(level - 1) % LEVEL_THEMES.length];
  NIGHT.bg.set(theme.bg);
  NIGHT.ambient.set(theme.ambient);
  neonPink.color = new THREE.Color(theme.neon);
}