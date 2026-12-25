// ============================================================
//  Main — entry point & game loop (wires all modules together)
// ============================================================

import * as THREE from 'three';
import { state } from './state.js';
import { renderer, updateBackdrop } from './scene.js';
import { updateRoad, layOnTrack } from './road.js';
import { updateScenery } from './scenery.js';
import { updateAnasTrack } from './anasTrack.js';
import { updateMaryamTrack, passBoosters } from './maryamTrack.js';
import { TRACKS, trackWorld } from './tracks.js';
import { player, updatePlayer, updatePlayerIdle, updatePlayerCrash, startSpin } from './player.js';
import { updateCamera } from './camera.js';
import { enemies, spawnEnemy, updateEnemies } from './enemies.js';
import { obstacles, spawnObstacle, updateObstacles } from './obstacles.js';
import { collectibles, spawnCollectible, updateCollectibles } from './collectibles.js';
import {
  checkCollisions, checkOilSlicks, checkCollectibles, trackNearMiss, scoreNearMiss, updateCombo,
} from './collisions.js';
import { updateDayNight, updateSceneColors } from './daynight.js';
import { updateEffects, crashBurst } from './effects.js';
import { updateNitro, updateHud, banner } from './hud.js';
import { renderFrame } from './postfx.js';
import { garageScene, garageCamera, updateGarage } from './garage.js';
import { dressingScene, dressingCamera, updateDressingRoom } from './dressingRoom.js';
import { gameOver } from './ui.js'; // also registers start/restart/pause/mute listeners
import { t } from './i18n.js';
import { Sound } from '../sound.js';

const clock = new THREE.Clock();
const garage = { scene: garageScene, camera: garageCamera };
const dressingRoom = { scene: dressingScene, camera: dressingCamera };
const CRASH_TIME = 1.5; // real seconds of slow motion before the results screen

// ---------- Spawning ----------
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

// Scroll the world and everything on it; returns the cars overtaken
function moveWorld(move, dt) {
  updateRoad(move);
  updateObstacles(move, dt);
  updateCollectibles(move, dt);
  return updateEnemies(move, dt);
}

// ---------- Countdown ----------
let lastCount = 0;
function updateCountdown(dt) {
  state.countdown = Math.max(0, state.countdown - dt);
  const n = Math.ceil(state.countdown / 0.6);
  if (n === 0) {
    state.speed = 22;
    state.longAccel = 40; // launch squat
    banner(t('go'), 'go');
    Sound.startGame();
  } else if (n !== lastCount) {
    banner(String(n), 'count');
    Sound.tick();
  }
  lastCount = n;
  updatePlayerIdle(dt, 0);
  updateHud();
}

// ---------- Crash ----------
function startCrash(hit) {
  state.crashing = true;
  state.crashTimer = CRASH_TIME;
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
  Sound.stopEngine();
  Sound.crash();
}

function updateCrash(realDt) {
  state.crashTimer -= realDt;
  // deep slow motion at impact, easing back toward normal speed
  const dt = realDt * THREE.MathUtils.lerp(0.65, 0.16, Math.max(0, state.crashTimer) / CRASH_TIME);
  state.nitroMul = THREE.MathUtils.damp(state.nitroMul, 1, 4, dt);
  const move = state.speed * state.nitroMul * dt;
  updatePlayerCrash(dt, move);
  moveWorld(move, dt);
  updateEffects(dt, move, renderer.domElement.height);
  if (state.crashTimer <= 0) gameOver();
}

// ---------- One gameplay frame ----------
function update(dt) {
  state.elapsed += dt;
  updateNitro(dt);

  const move = state.speed * state.nitroMul * dt;
  updatePlayer(dt, move);
  state.distance += move;
  handleSpawning(dt);

  for (const e of moveWorld(move, dt)) {
    state.score += 10;
    state.carsPassed++;
    if (!scoreNearMiss(e)) Sound.passCar();
  }

  passBoosters(move);

  const speed = state.speed * state.nitroMul;
  state.score += speed * dt * 0.6;
  state.topSpeed = Math.max(state.topSpeed, speed);

  updateCombo(dt);
  trackNearMiss();
  checkCollectibles();
  checkOilSlicks();

  // level system (every 500 points)
  const level = Math.floor(state.score / 500) + 1;
  if (level > state.level) {
    state.level = level;
    banner(t('levelUp', { n: level }), 'level');
    Sound.levelUp();
    updateSceneColors(level);
  }

  updateEffects(dt, move, renderer.domElement.height);
  updateHud();
  Sound.updateEngine(speed / (state.maxSpeed * state.nitroBoost), state.nitroActive);

  const wreckedBy = checkCollisions(); // only a hit that empties the health bar
  if (wreckedBy) startCrash(wreckedBy);
}

// ---------- Game loop ----------
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (state.paused) {
    renderFrame();
    return;
  }

  // main menu: a studio (cars or drivers) replaces the road
  if (!state.running && !state.ended) {
    if (state.menu === 'driver') updateDressingRoom(dt);
    else updateGarage(dt);
    renderFrame(state.menu === 'driver' ? dressingRoom : garage);
    return;
  }

  if (state.ended) { // results: the scene rests
    updatePlayerIdle(dt, 0);
    updateEffects(dt, 0, renderer.domElement.height);
  } else if (state.crashing) updateCrash(dt);
  else if (state.countdown > 0) updateCountdown(dt);
  else update(dt);

  updateDayNight(dt);
  updateScenery();
  updateAnasTrack();
  updateMaryamTrack();
  for (const o of [player, ...enemies, ...obstacles, ...collectibles]) layOnTrack(o);
  updateCamera(dt);
  updateBackdrop();
  renderFrame();
}

// Draw every track once behind the menu so its shaders are ready when a race starts
updateDayNight(0);
updateRoad(0);
updatePlayerIdle(0, 0);
updateScenery();
updateCamera(0);
const active = TRACKS.map(({ id }) => trackWorld(id).visible);
const culled = []; // what the camera would skip has shaders to prepare too
for (const { id } of TRACKS) {
  trackWorld(id).visible = true;
  trackWorld(id).traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
}
renderFrame();
for (const o of culled) o.frustumCulled = true;
TRACKS.forEach(({ id }, i) => { trackWorld(id).visible = active[i]; });

animate();
