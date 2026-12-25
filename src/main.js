import { t } from './i18n.js';
import { districts } from './districts.js';
import { renderShowroom } from './showroom.js';
import { award } from './garage.js';
// ============================================================
//  Main — entry point & game loop (wires all modules together)
// ============================================================

import * as THREE from 'three';
import { state } from './state.js';
import { LANES } from './config.js';
import { crossTarget } from './anasPath.js';
import { renderFrame } from './effects.js';
import { renderLoopTraffic } from './maryam.js';
import { roadState, updateRoadGeometry, updateRoad, updateScenery } from './road.js';
import { player, updatePlayer } from './player.js';
import { updateCamera, updateCrashShake } from './camera.js';
import { enemies, spawnEnemy, updateEnemies } from './enemies.js';
import { obstacles, spawnObstacle, updateObstacles } from './obstacles.js';
import { collectibles, spawnCollectible, spawnRepair, updateCollectibles } from './collectibles.js';
import { checkCollisions, checkOilSlicks, checkCollectibles, checkNearMiss, hitBall } from './collisions.js';
import { updateDayNight, updateSceneColors } from './daynight.js';
import { updateNitro, updateHud, levelEl } from './hud.js';
import { gameOver } from './ui.js'; // also registers start/restart/pause/mute listeners
import { Sound } from '../sound.js';

const clock = new THREE.Clock();

// ---------- Spawning ----------
function handleSpawning(dt, move) {
  // enemies — interval shrinks with elapsed time
  state.spawnTimer += dt;
  const toy = roadState.track === 'anas';
  const interval = toy ? 2.3 : Math.max(0.55, state.spawnInterval - state.elapsed * 0.008);
  if (state.spawnTimer >= interval) {
    state.spawnTimer = 0;
    spawnEnemy();
    // occasionally spawn a second car in another lane
    if (!toy && Math.random() < 0.35) spawnEnemy();
  }

  // obstacles
  state.obstacleTimer += dt;
  const obstacleInterval = Math.max(2.2, 5 - state.elapsed * 0.02);
  if (state.obstacleTimer >= obstacleInterval) {
    state.obstacleTimer = 0;
    if (!toy) spawnObstacle(enemies, move);
  }

  // collectibles
  state.collectibleTimer += dt;
  if (state.collectibleTimer >= state.collectibleInterval) {
    state.collectibleTimer = 0;
    spawnCollectible();
  }

  // Repairs do not replace coins or lightning. Start offering them after damage.
  if (state.health === 100) state.repairTimer = 1.5;
  else {
    state.repairTimer -= dt;
    if (state.repairTimer <= 0) {
      state.repairTimer = spawnRepair(enemies, obstacles) ? 8 : .5;
    }
  }
}

// ---------- One gameplay frame ----------
function update(dt) {
  state.elapsed += dt;

  // nitro (drain/regen + HUD bar)
  updateNitro(dt);
  const nitroMul = state.nitroActive ? state.nitroBoost : 1;

  // player: speed, steering, wheels
  const previousOffset = state.offset;
  updatePlayer(dt);

  // world scroll (road geometry, texture, poles)
  const move = state.speed * nitroMul * dt;
  const previousDistance = state.distance;
  state.distance += move;
  updateRoad(move, dt);

  // spawning + entity updates
  handleSpawning(dt, move);
  const passed = updateEnemies(move, dt);
  for (let n = 0; n < passed; n++) {
    // an enemy passed the player
    state.score += 10;
    state.carsPassed++;
    if (state.carsPassed === 5) award(t('completed'), 5);
    Sound.passCar();
  }
  updateObstacles(move);
  updateCollectibles(move, dt);

  if (roadState.track === 'anas') {
    const result = crossTarget(state, previousDistance, LANES);
    if (result === 'ball') {
      hitBall();
      if (!state.health) return gameOver();
    } else if (result) {
      award(t(result), result === 'treasure' ? 5 : 0);
      if (result === 'boost') Sound.nitro();
      else Sound.collect();
    }
  }

  // score & top speed
  state.score += move * 0.6;
  if (state.speed * nitroMul > state.topSpeed) state.topSpeed = state.speed * nitroMul;

  // level system (every 500 points)
  const newLevel = Math.floor(state.score / 500) + 1;
  if (newLevel > state.level) {
    state.level = newLevel;
    levelEl.textContent = state.level;
    Sound.levelUp();
    updateSceneColors(state.level + state.region);
  }



  // day/night cycle
  updateDayNight(dt);

  // collisions & pickups
  if (checkCollisions(previousOffset)) {
    gameOver();
    return;
  }
  checkCollectibles();
  checkNearMiss();
  checkOilSlicks();
}

// ---------- Game loop ----------
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);

  if (state.showroom) return renderShowroom();
  if (state.running && !state.paused) {
    const steps = Math.ceil(dt * 90);
    for (let i = 0; i < steps && state.running; i++) update(dt / steps);
    const multiplier = state.nitroActive ? state.nitroBoost : 1;
    updateHud(multiplier);
    Sound.updateEngine((state.speed * multiplier - 15) / (state.maxSpeed * state.nitroBoost - 15));
  } else if (!state.paused) {
    // idle scene drift on the game-over screen
    if (state.shake > 0) {
      const creep = dt * state.speed * .1 * state.shake;
      updateRoad(creep, dt*.1);
      updateEnemies(creep,dt*.1*state.shake);
      updateObstacles(creep);
      updateCollectibles(creep,dt*.1);
    } else updateScenery(dt);
    updateDayNight(dt);

  }

  if (!state.paused) updateRoadGeometry();
  districts();
  updateCamera(dt);
  updateCrashShake(dt);
  if (roadState.path) {
    renderLoopTraffic(roadState.distance, [player, ...enemies, ...obstacles, ...collectibles], () => renderFrame(dt));
  } else renderFrame(dt);
}

animate();
