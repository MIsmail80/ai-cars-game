// ============================================================
//  Game state — single source of truth + persistence helpers
// ============================================================

import { HEALTH_MAX, PLAYER_BOX } from './config.js';

export const state = {
  menu: 'car',         // menu screen on show while not running: 'car' | 'driver'
  running: false,
  paused: false,
  countdown: 0,        // seconds left before the race goes live
  crashing: false,     // slow-motion crash sequence in progress
  crashTimer: 0,
  ended: false,        // a run just finished (game-over screen)

  // speed (world units/s)
  speed: 0,
  maxSpeed: 85,
  accel: 22,
  brake: 55,
  drag: 8,
  baseCruise: 45,
  longAccel: 0,        // smoothed acceleration, drives body pitch
  braking: false,

  // steering — laneX is the offset from the road centre
  targetLane: 1,
  laneX: 0,
  lateralVel: 0,
  box: PLAYER_BOX,     // hitbox of the chosen car

  score: 0,
  best: Number(localStorage.getItem('nightRacerBest') || 0),
  bestTime: Number(localStorage.getItem('nightRacerBestTime') || 0),
  elapsed: 0,
  shake: 0,
  level: 1,

  // spawning
  spawnTimer: 0,
  spawnInterval: 1.4,
  collectibleTimer: 0,
  collectibleInterval: 3.5,
  obstacleTimer: 0,

  // nitro
  nitro: 100,
  nitroActive: false,
  nitroMul: 1,         // eased speed multiplier
  nitroTouch: 0,       // seconds of nitro left from a double tap
  nitroMax: 100,
  nitroDrain: 35,
  nitroRegen: 12,
  nitroBoost: 1.5,

  // stats
  nearMissCount: 0,
  carsPassed: 0,
  distance: 0,
  topSpeed: 0,
  combo: 1,
  comboTimer: 0,
  bestCombo: 1,

  // oil slick effect
  oilTimer: 0,

  health: HEALTH_MAX,  // the run ends at 0
  // seconds left of the slowdown after a hit
  stunTimer: 0,
};

export function resetState() {
  Object.assign(state, {
    running: true, paused: false, countdown: 1.8, crashing: false, crashTimer: 0, ended: false,
    speed: 0, baseCruise: 45, longAccel: 0, braking: false,
    targetLane: 1, laneX: 0, lateralVel: 0,
    score: 0, elapsed: 0, shake: 0, level: 1,
    spawnTimer: 0, collectibleTimer: 0, obstacleTimer: 0,
    nitro: state.nitroMax, nitroActive: false, nitroMul: 1, nitroTouch: 0,
    nearMissCount: 0, carsPassed: 0, distance: 0, topSpeed: 0,
    combo: 1, comboTimer: 0, bestCombo: 1, oilTimer: 0, stunTimer: 0, health: HEALTH_MAX,
  });
}

// True while the player is actually driving (not counting down or crashing)
export function isDriving() {
  return state.running && !state.paused && !state.crashing && state.countdown <= 0;
}

// Saves whichever records were beaten; returns true for a new best score.
export function saveBest(score, time) {
  if (time > state.bestTime) {
    state.bestTime = time;
    localStorage.setItem('nightRacerBestTime', state.bestTime);
  }
  if (Math.floor(score) > state.best) {
    state.best = Math.floor(score);
    localStorage.setItem('nightRacerBest', state.best);
    return true;
  }
  return false;
}
