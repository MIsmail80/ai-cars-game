// ============================================================
//  Camera — follow, bob, crash shake, and resize handling
// ============================================================

import * as THREE from 'three';
import { camera, renderer } from './scene.js';
import { roadState, roadCenterX, roadPitch } from './road.js';
import { player, vehicle } from './player.js';
import { state } from './state.js';

let mode = 0, follow = 0, roll = 0;
document.getElementById('view').onclick = () => mode = (mode + 1) % 3;
window.addEventListener('keydown', e => {
  if (!e.repeat && e.code === 'KeyC') mode = (mode + 1) % 3;
});

export function updateCamera(dt) {
  if (state.paused) return;
  const damp = THREE.MathUtils.damp;
  const hood = mode === 2;
  const speed = THREE.MathUtils.clamp((state.speed - 15) / 70, 0, 1);
  // Tight bends can push a car in the outer lane off a portrait screen.
  const toy = roadState.track === 'anas';
  const portrait = roadState.path || toy ? 1 - THREE.MathUtils.smoothstep(camera.aspect, .55, 1) : 0;
  follow = damp(follow, state.offset * .66, 7, dt);
  const center = roadCenterX(0);
  camera.position.set(hood ? player.position.x : THREE.MathUtils.lerp(center + follow, player.position.x, portrait),
    [3.35, 4.9, vehicle.motorcycle ? 1.36 : 1.45][mode], [7.6, 10, vehicle.motorcycle ? -.42 : -.85][mode]);
  camera.position.y += Math.sin(state.elapsed * 13) * speed * .014;
  const slope = Math.tan(roadPitch(0));
  camera.position.y -= camera.position.z * slope;
  if (toy) {
    camera.position.x -= camera.position.z * (roadCenterX(-10)-center) / 10;
    if (!hood) camera.position.y += .55;
  }
  let lift = 0;
  if (roadState.path) {
    const { path, distance } = roadState;
    const p = path(distance), ahead = path(distance+22);
    const a = p.frameAngle;
    const b = ahead.frameAngle;
    lift = 2.4 * Math.min(1, ((b-a+Math.PI*2) % (Math.PI*2)) * 2);
    // Follow the vertical loops but leave the horizon level over the jumps.
    const grade = Math.tan(p.angle-a);
    camera.position.y -= camera.position.z * grade * .75;
    camera.position.x -= camera.position.z * (roadCenterX(-10)-center) / 10;
    lift += grade * 10;
  }
  const aim = hood ? state.offset : THREE.MathUtils.lerp(follow * .4, state.offset, portrait);
  camera.lookAt(roadCenterX(-19) + aim, .72 + 19 * slope + lift, -19);
  roll = damp(roll, -.0016 * state.lateralVel, 7, dt);
  camera.rotateZ(roll);
  camera.fov = damp(camera.fov, state.nitroActive ? 84 : Math.max(60 + 16 * speed, 60 + 16 * portrait), 5, dt);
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
