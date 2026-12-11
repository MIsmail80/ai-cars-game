// ============================================================
//  Camera — follow, bob, crash shake, and resize handling
// ============================================================

import * as THREE from 'three';
import { camera, renderer } from './scene.js';
import { roadCenterX } from './road.js';
import { player } from './player.js';
import { state } from './state.js';

export function updateCamera() {
  camera.position.x = THREE.MathUtils.lerp(
    camera.position.x,
    roadCenterX(0) + player.position.x * 0.55,
    0.1
  );
  camera.position.y = 5.2 + Math.sin(state.elapsed * 8) * 0.03 * (state.speed / state.maxSpeed);
}

export function updateCrashShake(dt) {
  if (state.shake > 0) {
    state.shake -= dt * 2;
    camera.position.x += (Math.random() - 0.5) * state.shake * 0.8;
    camera.position.y += (Math.random() - 0.5) * state.shake * 0.5;
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});