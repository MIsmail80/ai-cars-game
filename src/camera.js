// ============================================================
//  Camera — follow, bob, crash shake, and resize handling
// ============================================================

import * as THREE from 'three';
import { camera, renderer } from './scene.js';
import { roadCenterX } from './road.js';
import { player } from './player.js';
import { state } from './state.js';

let mode = 0, follow = 0, roll = 0;
document.getElementById('view').onclick = () => mode = (mode + 1) % 3;
window.addEventListener('keydown', e => {
  if (!e.repeat && e.code === 'KeyC') mode = (mode + 1) % 3;
});

export function updateCamera(dt) {
  if (state.paused) return;
  const damp = THREE.MathUtils.damp;
  if (state.preview) {
    const angle = performance.now() * .00045;
    camera.position.set(5 * Math.sin(angle), 2, 5 * Math.cos(angle));
    camera.lookAt(0,.8,0);
    if (innerWidth > 690) camera.rotateY(-.37);
    else camera.rotateX(-.38);
    return;
  }
  const hood = mode === 2;
  const speed = THREE.MathUtils.clamp((state.speed - 15) / 70, 0, 1);
  follow = damp(follow, state.offset * .66, 7, dt);
  const center = roadCenterX(0);
  camera.position.set(hood ? player.position.x : center + follow,
    [3.35, 4.9, 1.45][mode], [7.6, 10, -.85][mode]);
  camera.position.y += Math.sin(state.elapsed * 13) * speed * .014;
  camera.lookAt(roadCenterX(-19) + (hood ? state.offset : follow * .4), .72, -19);
  roll = damp(roll, -.0016 * state.lateralVel, 7, dt);
  camera.rotateZ(roll);
  camera.fov = damp(camera.fov, state.nitroActive ? 84 : 60 + 16 * speed, 5, dt);
  camera.updateProjectionMatrix();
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