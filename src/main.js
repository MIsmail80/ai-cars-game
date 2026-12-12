// ============================================================
//  Main — entry point & game loop (wires all modules together)
// ============================================================

import * as THREE from 'three';
import { state } from './state.js';
import { renderer, scene, camera } from './scene.js';
import { updateRoad, updateScenery } from './road.js';
import { updatePlayer } from './player.js';
import { updateCamera, updateCrashShake } from './camera.js';
import { spawnEnemy, updateEnemies } from './enemies.js';
import { spawnObstacle, updateObstacles } from './obstacles.js';
import { spawnCollectible, updateCollectibles } from './collectibles.js';
import { checkCollisions, checkOilSlicks, checkCollectibles, checkNearMiss } from './collisions.js';
import { updateDayNight, updateSceneColors } from './daynight.js';
import { updateNitro, updateHud, levelEl } from './hud.js';
import { gameOver } from './ui.js'; // also registers start/restart/pause/mute listeners
import { Sound } from '../sound.js';

const clock = new THREE.Clock();

// ---------- Spawning ----------
function handleSpawning(dt) {
  // enemies — interval shrinks with elapsed time
  state.spawnTimer += dt;
  const interval = Math.max(0.55, state.spawnInterval - state.elapsed * 0.008);
  if (state.spawnTimer >= interval) {
    state.spawnTimer = 0;
    spawnEnemy();
    // occasionally spawn a second car in another lane
    if (Math.random() < 0.35) spawnEnemy();
  }

  // obstacles
  state.obstacleTimer += dt;
  const obstacleInterval = Math.max(2.2, 5 - state.elapsed * 0.02);
  if (state.obstacleTimer >= obstacleInterval) {
    state.obstacleTimer = 0;
    spawnObstacle();
  }

  // collectibles
  state.collectibleTimer += dt;
  if (state.collectibleTimer >= state.collectibleInterval) {
    state.collectibleTimer = 0;
    spawnCollectible();
  }
}

// ---------- One gameplay frame ----------
function update(dt) {
  state.elapsed += dt;

  // nitro (drain/regen + HUD bar)
  updateNitro(dt);
  const nitroMul = state.nitroActive ? state.nitroBoost : 1;

  // player: speed, steering, wheels
  updatePlayer(dt);

  // world scroll (road geometry, texture, poles)
  const move = state.speed * nitroMul * dt;
  state.distance += move;
  updateRoad(move, dt);

  // spawning + entity updates
  handleSpawning(dt);
  if (updateEnemies(move, dt)) {
    // an enemy passed the player
    state.score += 10;
    state.carsPassed++;
    Sound.passCar();
  }
  updateObstacles(move);
  updateCollectibles(move, dt);

  // score & top speed
  state.score += state.speed * nitroMul * dt * 0.6;
  if (state.speed * nitroMul > state.topSpeed) state.topSpeed = state.speed * nitroMul;

  // level system (every 500 points)
  const newLevel = Math.floor(state.score / 500) + 1;
  if (newLevel > state.level) {
    state.level = newLevel;
    levelEl.textContent = state.level;
    Sound.levelUp();
    updateSceneColors(state.level);
  }

  // HUD + engine sound
  updateHud(nitroMul);
  Sound.updateEngine((state.speed * nitroMul - 15) / (state.maxSpeed * state.nitroBoost - 15));

  // day/night cycle
  updateDayNight(dt);

  // collisions & pickups
  if (checkCollisions()) {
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
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.running && !state.paused) {
    update(dt);
  } else {
    // idle scene drift on the menu / game-over screen
    updateScenery(dt);
    updateDayNight(dt);
    updateCrashShake(dt);
  }

  updateCamera();
  renderer.render(scene, camera);
}

animate();