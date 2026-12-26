// ============================================================
//  Camera — menu orbit, chase cam, speed FOV, crash shake
// ============================================================

import * as THREE from 'three';
import { camera } from './scene.js';
import { roadCenterX, roadTurn, roadY, bendPoint, roadUp } from './road.js';
import { player } from './player.js';
import { state } from './state.js';
import { perSeat, seat } from './seats.js';
import { viewRect } from './views.js';
import { track } from './tracks.js';

const { damp, lerp, clamp, smoothstep } = THREE.MathUtils;

// chase: 0 = orbit around the car, 1 = behind it
const views = perSeat(() => ({ chase: 0, orbitAngle: 0.75, laneFollow: 0, fov: 60, roll: 0, pull: 0 }));
const orbitPos = new THREE.Vector3(), orbitLook = new THREE.Vector3();
const chasePos = new THREE.Vector3(), chaseLook = new THREE.Vector3();
const look = new THREE.Vector3(), up = new THREE.Vector3(), level = new THREE.Vector3();
// how much of a climb in the road the view ignores, to keep the car in frame
const LEVEL_LOOK = 0.85, LEVEL_POS = 0.7;

// Road height averaged over a stretch, so tile joints don't jolt the view
const smoothY = z => (roadY(z - 12) + roadY(z - 4) + roadY(z + 4) + roadY(z + 12)) / 4;

// Bend a point along a 3D path, but let it climb only part of the way with the road
function followRoad(v, share) {
  if (!track.path) return;
  bendPoint(level.copy(v), true);
  bendPoint(v);
  v.addScaledVector(camera.up, level.sub(v).dot(camera.up) * share);
}

export function updateCamera(dt) {
  const view = views();
  const { w, h } = viewRect(seat);
  const aspect = w / h;
  const portrait = clamp((1.25 - aspect) / 0.75, 0, 1);
  const speed = state.speed * state.nitroMul;
  const boost = (state.nitroMul - 1) / (state.nitroBoost - 1);

  // ---------- Orbit around the car (menu / game over) ----------
  view.orbitAngle += dt * 0.22;
  const r = 6.4 + portrait * 4.6;
  orbitPos.set(
    player.position.x + Math.sin(view.orbitAngle) * r,
    player.position.y + 2.1 + Math.sin(view.orbitAngle * 0.7) * 0.5,
    Math.cos(view.orbitAngle) * r
  );
  orbitLook.set(player.position.x, player.position.y + 0.7, 0);

  // ---------- Chase cam: rigid to the road, soft across lanes ----------
  const laneFollow = view.laneFollow = damp(view.laneFollow, state.laneX, 7, dt);
  view.pull = damp(view.pull, boost * 1.6 + clamp(state.longAccel * 0.015, -0.9, 0.5), 4, dt);
  const center = roadCenterX(0);
  const ahead = roadCenterX(-26);
  const height = smoothY(0), heightAhead = smoothY(-20);
  const slope = heightAhead - height;
  // uphill: rise a little to see over the crest; downhill: look down the slope
  const rise = Math.max(0, slope) * 0.4, dip = Math.min(0, slope) * 0.6;
  chasePos.set(
    center + laneFollow * 0.62 - (ahead - center) * 0.12,
    height + rise + 3.9 + portrait * 1.9,
    8.6 + portrait * 3.4 + view.pull
  );
  chaseLook.set(lerp(center, ahead, 0.75) + laneFollow * 0.42, height + dip + 1.1, -20);

  // ---------- On a 3D path: bent along it, so the view goes round the loops too ----------
  bendPoint(orbitPos, true);
  bendPoint(orbitLook, true);
  roadUp(2, camera.up);
  followRoad(chasePos, LEVEL_POS);
  followRoad(chaseLook, LEVEL_LOOK);

  // ---------- Blend ----------
  const target = state.running ? 1 : 0;
  view.chase = clamp(view.chase + (target * 2 - 1) * dt / 1.4, 0, 1);
  const k = smoothstep(view.chase, 0, 1);

  camera.position.lerpVectors(orbitPos, chasePos, k);
  camera.position.addScaledVector(up.copy(camera.up), Math.sin(k * Math.PI) * 2); // arc over the car, not through it
  look.lerpVectors(orbitLook, chaseLook, k);

  // road buzz grows with speed
  if (state.running) {
    const t = performance.now() * 0.001;
    const buzz = Math.pow(clamp(speed / 127, 0, 1), 2) * 0.035;
    camera.position.x += Math.sin(t * 37) * buzz;
    camera.position.y += Math.sin(t * 43 + 1) * buzz;
  }
  // crash shake is an offset on top of the final position, so nothing erases it
  if (state.shake > 0) {
    const s = state.shake * state.shake;
    camera.position.x += (Math.random() - 0.5) * s * 1.1;
    camera.position.y += (Math.random() - 0.5) * s * 0.8;
    state.shake = Math.max(0, state.shake - dt * 1.3);
  }
  camera.lookAt(look);

  // lean into curves and lane changes
  const lean = roadTurn(-14, 6) * 0.5 - state.lateralVel * 0.0022;
  view.roll = damp(view.roll, lean, 5, dt);
  camera.rotateZ(view.roll * k);

  // FOV widens with speed and punches out on nitro
  const chaseFov = 58 + clamp((speed - 30) / 70, 0, 1) * 13 + boost * 8 + portrait * 14;
  view.fov = damp(view.fov, lerp(48, chaseFov, k), 5, dt);
  camera.fov = view.fov;
  camera.aspect = aspect;

  // on the menu, frame the car beside (or above) the panel
  if (k < 1) {
    const wide = aspect > 1;
    camera.setViewOffset(w, h, (wide ? w * 0.2 : 0) * (1 - k), (wide ? 0 : h * 0.3) * (1 - k), w, h);
  } else if (camera.view) {
    camera.clearViewOffset();
  }
  camera.updateProjectionMatrix();
}
