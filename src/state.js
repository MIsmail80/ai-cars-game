// ============================================================
//  Game state — single source of truth + persistence helpers
// ============================================================

export const state = {
  running: false,
  speed: 0,
  maxSpeed: 85,
  accel: 22,
  brake: 55,
  drag: 8,
  baseCruise: 45,
  targetLane: 1,
  lateralSpeed: 14,
  lateralVel: 0,
  holdThreshold: 0.2, // seconds to hold for "jump to farthest lane"
  score: 0,
  best: Number(localStorage.getItem('nightRacerBest') || 0),
  bestTime: Number(localStorage.getItem('nightRacerBestTime') || 0),
  spawnTimer: 0,
  spawnInterval: 1.4,
  collectibleTimer: 0,
  collectibleInterval: 3.5,
  elapsed: 0,
  shake: 0,
  level: 1,
  nearMissCount: 0,
  // nitro
  nitro: 100,
  nitroActive: false,
  nitroMax: 100,
  nitroDrain: 35,
  nitroRegen: 12,
  nitroBoost: 1.5,
  // stats
  carsPassed: 0,
  distance: 0,
  topSpeed: 0,
  // oil slick effect
  oilTimer: 0,
  paused: false,
  // internal hold tracking for lane jump
  _leftHoldStart: 0,
  _rightHoldStart: 0,
  _leftJumped: false,
  _rightJumped: false,
  obstacleTimer: 0,
};

export function resetState() {
  state.running = true;
  state.speed = state.baseCruise;
  state.score = 0;
  state.targetLane = 1;
  state.lateralVel = 0;
  state.spawnTimer = -1.2;
  state.spawnInterval = 1.4;
  state.collectibleTimer = 0;
  state.elapsed = 0;
  state.level = 1;
  state.nearMissCount = 0;
  state.nitro = state.nitroMax;
  state.nitroActive = false;
  state.oilTimer = 0;
  state.carsPassed = 0;
  state.distance = 0;
  state.topSpeed = 0;
  state.paused = false;
  state._leftHoldStart = 0;
  state._rightHoldStart = 0;
  state._leftJumped = false;
  state._rightJumped = false;
  state.obstacleTimer = 0;
}

export function saveBest(score, time) {
  if (score > state.best) {
    state.best = Math.floor(score);
    localStorage.setItem('nightRacerBest', state.best);
    return true; // new best
  }
  if (time > state.bestTime) {
    state.bestTime = time;
    localStorage.setItem('nightRacerBestTime', state.bestTime);
  }
  return false;
}