// ============================================================
//  Game state — single source of truth + persistence helpers
// ============================================================

import { HEALTH_MAX, PLAYER_BOX } from './config.js';

// What each player has their own copy of (see seats.js)
export const freshSeat = () => ({
  // speed (world units/s)
  speed: 0,
  baseCruise: 45,
  longAccel: 0,        // smoothed acceleration, drives body pitch
  braking: false,
  distance: 0,         // how far along the road

  // steering — laneX is the offset from the road centre
  targetLane: 1,
  laneX: 0,
  lateralVel: 0,
  box: PLAYER_BOX,     // hitbox of the chosen car

  crashing: false,     // spinning out
  crashTimer: 0,
  safe: 0,             // race: seconds left without collisions after a wreck
  shake: 0,
  oilTimer: 0,         // seconds left of slippery steering
  health: HEALTH_MAX,  // at 0: the run ends, or a race costs time
  stunTimer: 0,        // seconds left of the slowdown after a hit

  // nitro
  nitro: 100,
  nitroActive: false,
  nitroMul: 1,         // eased speed multiplier
  nitroTouch: 0,       // seconds of nitro left from a booster on the road

  // stats
  score: 0,
  nearMissCount: 0,
  carsPassed: 0,
  topSpeed: 0,
  combo: 1,
  comboTimer: 0,
  bestCombo: 1,
});

export const state = {
  ...freshSeat(),

  menu: null,          // open menu screen (see menu.js); null during the intro and the race
  running: false,
  paused: false,
  countdown: 0,        // seconds left before the race goes live
  ended: false,        // a run just finished (results on screen)
  elapsed: 0,
  level: 1,

  best: Number(localStorage.getItem('nightRacerBest') || 0),
  bestTime: Number(localStorage.getItem('nightRacerBestTime') || 0),

  // the same for every car
  maxSpeed: 85,
  accel: 22,
  brake: 55,
  drag: 8,
  nitroMax: 100,
  nitroDrain: 35,
  nitroRegen: 12,
  nitroBoost: 1.5,

  // spawning
  spawnTimer: 0,
  spawnInterval: 1.4,
  collectibleTimer: 0,
  collectibleInterval: 3.5,
  obstacleTimer: 0,
};

export function resetState() {
  Object.assign(state, {
    running: true, paused: false, countdown: 1.8, ended: false,
    elapsed: 0, level: 1, spawnTimer: 0, collectibleTimer: 0, obstacleTimer: 0,
  });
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
