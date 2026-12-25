// ============================================================
//  Spawn — where new things appear on the road, out of the player's sight
// ============================================================

import * as THREE from 'three';
import { SPAWN_Z } from './config.js';
import { camera } from './scene.js';
import { roadState } from './road.js';
import { track } from './tracks.js';

const FAR = 230; // far enough to appear in plain view
const view = new THREE.Frustum(), projection = new THREE.Matrix4();
const spot = new THREE.Sphere(new THREE.Vector3(), 10), here = new THREE.Vector3();

// On a circuit a long stretch of road can be close by (the loops), so the usual
// distance is moved on until the spot is far away or outside the view.
export function spawnZ(spread) {
  const z = SPAWN_Z - Math.random() * spread;
  if (!track.path) return z;
  view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  track.path.point(roadState.distance, here);
  for (let ahead = 0; ahead < 1300; ahead += 25) {
    track.path.point(roadState.distance - z + ahead, spot.center);
    if (spot.center.distanceTo(here) > FAR || !view.intersectsSphere(spot)) return z - ahead;
  }
  return z;
}
