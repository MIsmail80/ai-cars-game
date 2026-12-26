// ============================================================
//  Main — entry point & game loop (wires all modules together)
// ============================================================

import * as THREE from 'three';
import { state } from './state.js';
import { useSeat, seatState } from './seats.js';
import { game, isRace, viewRect } from './views.js';
import { advance, leader } from './world.js';
import { scene, camera, renderer, updateBackdrop } from './scene.js';
import { updateRoad, layOnTrack } from './road.js';
import { updateScenery } from './scenery.js';
import { updateAnasTrack } from './anasTrack.js';
import { updateMaryamTrack, passBoosters } from './maryamTrack.js';
import { TRACKS, trackWorld } from './tracks.js';
import { CAR_MODELS, CAR_TYPES } from './config.js';
import { buildCar } from './car.js';
import { CHARACTERS, driverOf } from './characters.js';
import { cars, Car, firstCar, player, takeLights, updatePlayer, updatePlayerIdle, updatePlayerCrash, startSpin } from './player.js';
import { updateCamera } from './camera.js';
import { enemies, spawnEnemy, updateEnemies, overtaken } from './enemies.js';
import { obstacles, buildCone, buildOilSlick, spawnObstacle, updateObstacles } from './obstacles.js';
import { collectibles, buildCollectible, spawnCollectible, updateCollectibles } from './collectibles.js';
import {
  checkCollisions, checkOilSlicks, checkCollectibles, trackNearMiss, scoreNearMiss, updateCombo,
} from './collisions.js';
import { updateDayNight, updateSceneColors } from './daynight.js';
import { updateEffects, placeEffects, updateSpeedLines, crashBurst } from './effects.js';
import { updateNitro, updateHud, updateRaceHud, banner } from './hud.js';
import { pollPads } from './input.js';
import { renderFrame, prepare } from './postfx.js';
import { garageScene, garageCamera, updateGarage, raiseLights, parkCar, clearGarage } from './garage.js';
import { dressingScene, dressingCamera, updateDressingRoom, showDriver, hideDriver, portrait } from './dressingRoom.js';
import { race, placeGate, recover, bumpEachOther, standings } from './race.js';
import { sendPosition, sendFinish, updateRivals } from './net.js';
import { gameOver, raceOver, firstScreen, carShown } from './ui.js'; // also registers start/restart/pause/mute listeners
import { refreshFaces } from './driverSelect.js';
import { openScreen } from './menu.js';
import { endIntro, loadAll } from './intro.js';
import { t } from './i18n.js';
import { Sound } from '../sound.js';

const clock = new THREE.Clock();
const garage = { scene: garageScene, camera: garageCamera };
const dressingRoom = { scene: dressingScene, camera: dressingCamera };
const CRASH_TIME = 1.5; // real seconds of slow motion before the results screen
const WRECK_TIME = 1.7; // seconds a wreck costs in a race

function eachSeat(fn) {
  for (let i = 0; i < game.seats; i++) {
    useSeat(i);
    fn(i);
  }
  useSeat(0);
}

// ---------- Traffic ----------
function handleSpawning(dt) {
  // enemies — interval shrinks with elapsed time
  state.spawnTimer += dt;
  const interval = Math.max(0.55, state.spawnInterval - state.elapsed * 0.008);
  if (state.spawnTimer >= interval) {
    state.spawnTimer = 0;
    spawnEnemy();
    if (Math.random() < 0.35) spawnEnemy(); // sometimes a second car
  }

  state.obstacleTimer += dt;
  if (state.obstacleTimer >= Math.max(2.2, 5 - state.elapsed * 0.02)) {
    state.obstacleTimer = 0;
    spawnObstacle();
  }

  state.collectibleTimer += dt;
  if (state.collectibleTimer >= state.collectibleInterval) {
    state.collectibleTimer = 0;
    spawnCollectible();
  }
}

function moveTraffic(dt) {
  updateObstacles(dt);
  updateCollectibles(dt);
  updateEnemies(dt);
}

// ---------- Countdown ----------
let lastCount = 0;
function updateCountdown(dt) {
  state.countdown = Math.max(0, state.countdown - dt);
  const n = Math.ceil(state.countdown / 0.6);
  eachSeat(() => {
    if (n === 0) {
      state.speed = 22;
      state.longAccel = 40; // launch squat
      banner(t('go'), 'go');
    } else if (n !== lastCount) banner(String(n), 'count');
    updatePlayerIdle(dt, 0);
    updateHud();
  });
  if (n === 0) Sound.startGame();
  else if (n !== lastCount) Sound.tick();
  lastCount = n;
}

// ---------- Crash ----------
function startCrash(hit, time) {
  state.crashing = true;
  state.crashTimer = time;
  state.nitroActive = false;
  state.shake = 1;
  const side = Math.sign(state.laneX - hit.userData.laneX) || (Math.random() < 0.5 ? -1 : 1);
  startSpin(-side);
  if (hit.userData.speed !== undefined) {
    hit.userData.speed += state.speed * 0.5;
    hit.userData.hit = side * 2.2;
  }
  crashBurst((player.position.x + hit.position.x) / 2, 0.9, Math.max(-2.4, hit.position.z / 2));
  updateHud();
  Sound.crash();
}

function slide(dt) {
  state.nitroMul = THREE.MathUtils.damp(state.nitroMul, 1, 4, dt);
  const move = state.speed * state.nitroMul * dt;
  updatePlayerCrash(dt, move);
  advance(move);
  updateEffects(dt, move);
}

function updateCrash(realDt) {
  state.crashTimer -= realDt;
  // deep slow motion at impact, easing back toward normal speed
  const dt = realDt * THREE.MathUtils.lerp(0.65, 0.16, Math.max(0, state.crashTimer) / CRASH_TIME);
  slide(dt);
  moveTraffic(dt);
  if (state.crashTimer <= 0) gameOver();
}

// ---------- One gameplay frame of the car in use ----------
// Returns the object that wrecked it, if any
function drive(dt) {
  updateNitro(dt);
  const move = state.speed * state.nitroMul * dt;
  updatePlayer(dt, move);
  advance(move);
  passBoosters(move);
  for (const e of overtaken()) {
    state.score += 10;
    state.carsPassed++;
    if (!scoreNearMiss(e)) Sound.passCar();
  }
  const speed = state.speed * state.nitroMul;
  state.topSpeed = Math.max(state.topSpeed, speed);

  trackNearMiss();
  checkCollectibles();
  checkOilSlicks();
  updateEffects(dt, move);
  if (state.safe > 0) {
    state.safe = Math.max(0, state.safe - dt);
    return null;
  }
  return checkCollisions(); // only a hit that empties the health bar
}

// ---------- The endless run ----------
function updateRun(dt) {
  state.elapsed += dt;
  handleSpawning(dt);
  moveTraffic(dt);
  const wreckedBy = drive(dt);

  const speed = state.speed * state.nitroMul;
  state.score += speed * dt * 0.6;
  updateCombo(dt);

  // level system (every 500 points)
  const level = Math.floor(state.score / 500) + 1;
  if (level > state.level) {
    state.level = level;
    banner(t('levelUp', { n: level }), 'level');
    Sound.levelUp();
    updateSceneColors(level);
  }

  updateHud();
  Sound.updateEngine(speed / (state.maxSpeed * state.nitroBoost), state.nitroActive);
  if (wreckedBy) {
    startCrash(wreckedBy, CRASH_TIME);
    Sound.stopEngine();
  }
}

// ---------- The race ----------
function updateRace(dt) {
  state.elapsed += dt;
  useSeat(leader()); // new traffic appears ahead of whoever is first
  handleSpawning(dt);
  moveTraffic(dt);

  eachSeat((i) => {
    if (state.crashing) {
      state.crashTimer -= dt;
      slide(dt);
      if (state.crashTimer <= 0) recover();
    } else {
      const wreckedBy = drive(dt);
      if (wreckedBy) startCrash(wreckedBy, WRECK_TIME);
    }
    if (state.distance >= race.length && race.times[i] === undefined) {
      race.times[i] = state.elapsed;
      Sound.newBest();
      if (game.mode === 'online') sendFinish(state.elapsed);
      race.endTimer ??= game.mode === 'online' ? 1.2 : 2.5;
    }
  });
  if (game.seats > 1) bumpEachOther();
  if (game.mode === 'online') sendPosition();

  const racers = standings();
  let top = 0, boost = false;
  eachSeat((i) => {
    updateHud();
    updateRaceHud(racers, race.length);
    if (race.times[i] !== undefined && !race.told[i]) {
      race.told[i] = true;
      const place = racers.findIndex(r => r.me && r.seat === i) + 1;
      banner(place === 1 ? t('youWin') : t('finished'), 'go');
    }
    top = Math.max(top, state.speed * state.nitroMul);
    boost ||= state.nitroActive;
  });
  Sound.updateEngine(top / (state.maxSpeed * state.nitroBoost), boost); // one engine sound, of the fastest car

  if (race.endTimer !== null && (race.endTimer -= dt) <= 0) raceOver();
}

// ---------- Drawing ----------
// Everything on the road, seen from the car in use
function drawView(dt, rect) {
  updateRoad();
  for (let i = 0; i < game.seats; i++) {
    const s = seatState(i), car = cars(i);
    car.place(s.laneX, state.distance - s.distance);
    car.group.visible = !(s.safe > 0 && Math.sin(s.safe * 30) > 0.3); // blinks after a wreck
    layOnTrack(car.group);
  }
  takeLights();
  updateScenery();
  updateAnasTrack();
  updateMaryamTrack();
  for (const list of [enemies, obstacles, collectibles]) for (const o of list) layOnTrack(o);
  if (isRace()) {
    placeGate();
    updateRivals(dt);
  }
  placeEffects(renderer.domElement.height);
  updateSpeedLines(dt);
  updateCamera(dt);
  updateBackdrop();
  renderFrame(null, rect);
}

// ---------- Game loop ----------
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  pollPads();

  // menu: a studio (cars or drivers) replaces the road
  if (!state.running && !state.ended) {
    if (state.menu === 'driver') updateDressingRoom(dt);
    else updateGarage(dt);
    renderFrame(state.menu === 'driver' ? dressingRoom : garage);
    return;
  }

  const step = state.paused ? 0 : dt;
  if (step) {
    if (state.ended) { // results: the scene rests
      eachSeat(() => {
        updatePlayerIdle(dt, 0);
        updateEffects(dt, 0);
      });
    } else if (state.countdown > 0) updateCountdown(dt);
    else if (isRace()) updateRace(dt);
    else if (state.crashing) updateCrash(dt);
    else updateRun(dt);
    if (!state.running && !state.ended) return; // that frame ended the race and opened a menu
    updateDayNight(dt);
  }
  eachSeat(i => drawView(step, viewRect(i)));
}

// ---------- Loading ----------
// Everything is fetched, built and drawn once behind the intro, so nothing is left to stall the game later

// Copies that stay out of sight keep the shaders of everything that appears on the road alive
const spares = new THREE.Group();
scene.add(spares);
function addTraffic() {
  for (const type in CAR_TYPES) {
    const car = buildCar(type, 0xffffff);
    car.userData.set77?.(true);
    spares.add(car);
  }
  spares.add(buildCone(), buildOilSlick(), ...['lightning', 'coin', 'repair'].map(buildCollectible));
}
async function addCar(def) {
  const car = new Car();
  spares.add(car.group);
  await Promise.all([car.setModel(def, 0xffffff, 0), parkCar(def)]);
}

const road = { scene, camera };
const prepared = [];

function drawRoad() {
  updateDayNight(0);
  const active = TRACKS.map(({ id }) => trackWorld(id).visible);
  const culled = []; // what the camera would skip has textures to prepare too
  for (const { id } of TRACKS) trackWorld(id).visible = true;
  scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
  updatePlayerIdle(0, 0);
  drawView(0, null);
  for (const o of culled) o.frustumCulled = true;
  TRACKS.forEach(({ id }, i) => { trackWorld(id).visible = active[i]; });
  spares.visible = false;
}
function drawGarage() {
  updateGarage(0.016);
  renderFrame(garage);
  clearGarage();
}
function drawDressingRoom() {
  updateDressingRoom(0.016);
  renderFrame(dressingRoom);
  hideDriver();
}

const image = src => () => Object.assign(new Image(), { src }).decode();
const jobs = [
  () => Promise.all(TRACKS.map(({ id }) => image(`assets/tracks/${id}.jpg`)())),
  () => firstCar,
  () => carShown,
  ...CAR_MODELS.map(def => () => addCar(def)),
  addTraffic,
  () => {
    showDriver();
    prepared.push(prepare(road), prepare(garage), prepare(dressingRoom));
  },
  ...[0, 1, 2].map(i => () => prepared[i]),
  drawRoad,
  drawGarage,
  drawDressingRoom,
  ...CHARACTERS.flatMap((c, i) => c.outfits.map((_, k) => () => portrait(i, k, 'body'))),
  refreshFaces,
  () => { // the second player of a split screen
    const { driver, outfit } = driverOf(1);
    portrait(driver.index, outfit, 'face');
  },
  () => document.fonts.ready,
];
await loadAll(jobs);

endIntro(() => {
  raiseLights();
  clock.getDelta();
  animate();
  openScreen(firstScreen());
});
