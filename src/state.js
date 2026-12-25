// ============================================================
//  Game state — single source of truth + persistence helpers
// ============================================================

export const state = {
  running: false,
  region: 0,
  showroom: true,
  combo: 0,
  comboTime: 0,
  health: 100,
  repairTimer: 1.5,
  impactTimer: 0,
  speed: 0,
  maxSpeed: 85,
  accel: 22,
  brake: 55,
  drag: 8,
  baseCruise: 45,
  targetLane: 1,
  offset: 0,
  lateralVel: 0,
  score: 0,
  letters: 0,
  treasures: 0,
  treasureAt: -1,
  ballHitAt: -1,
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
  boostTap: 0,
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
  obstacleTimer: 0,
};

export function resetState() {
  state.running = true;
  state.offset = state.shake = state.combo = state.comboTime = 0;
  state.baseCruise = 45;
  state.health = 100;
  state.repairTimer = 1.5;
  state.impactTimer = 0;
  state.speed = state.baseCruise;
  state.score = 0;
  state.letters = state.treasures = 0;
  state.treasureAt = state.ballHitAt = -1;
  state.targetLane = 1;
  state.lateralVel = 0;
  state.spawnTimer = -1.2;
  state.spawnInterval = 1.4;
  state.collectibleTimer = 0;
  state.elapsed = 0;
  state.level = 1;
  state.nearMissCount = 0;
  state.boostTap = 0;
  state.nitro = state.nitroMax;
  state.nitroActive = false;
  state.oilTimer = 0;
  state.carsPassed = 0;
  state.distance = 0;
  state.topSpeed = 0;
  state.paused = false;
  state.obstacleTimer = 0;
}

export function saveBest(score, time) {
  score = Math.floor(score);
  const record = score > state.best;
  if (record) {
    state.best = Math.floor(score);
    localStorage.setItem('nightRacerBest', state.best);

  }
  if (time > state.bestTime) {
    state.bestTime = time;
    localStorage.setItem('nightRacerBestTime', state.bestTime);
  }
  return record;
}
