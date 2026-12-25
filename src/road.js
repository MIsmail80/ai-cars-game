// ============================================================
//  Road — curved road geometry, center function, and mesh
// ============================================================

import { candyPoint } from './candyPath.js';
import { makeTileTexture, colors } from './tiles.js';
import { anasCenter, bridgeHeight } from './anasPath.js';
import * as THREE from 'three';
import { ROAD_WIDTH, SEGMENT_LENGTH } from './config.js';
import { gridTex, poles, layoutPoles } from './scene.js';

// ---------- Curved road state ----------
// Mutable state lives in a single object so other modules can update it
// without needing ES-module live-binding reassignment.
export const roadState = {
  track: 'neon',
  path: null,                // 3D stunt tracks project the linear simulation at draw time
  distance: 0,               // total distance traveled this run
  curveAmp: 0,               // current curve amplitude (eased)
  curveTargetAmp: 0,         // where the amplitude is heading
  curvePhase: Math.random() * 100, // randomizes curve pattern per run
};

export function roadCenterX(z) {
  const d = roadState.distance - z;
  if (roadState.path) return roadState.path(d).x;
  if (roadState.track === 'anas') return anasCenter(d);
  return roadState.curveAmp * (
    Math.sin(d * 0.012 + roadState.curvePhase) +
    0.5 * Math.sin(d * 0.005 + roadState.curvePhase * 1.7)
  );
}

const tileRepeat = ROAD_WIDTH * colors.length;
let tileTexture;
export function resetRoad(track = 'neon') {
  roadState.track = track;
  roadState.path = track === 'maryam' ? candyPoint : null;
  road.visible = !roadState.path;
  const toy = track === 'anas';
  if (toy && !tileTexture) {
    tileTexture = makeTileTexture();
    tileTexture.repeat.y = SEGMENT_LENGTH / (30 * tileRepeat);
  }
  road.material.map = toy ? tileTexture : roadTex;
  road.material.map.offset.y = 0;
  road.material.emissiveMap = toy ? tileTexture : null;
  road.material.emissive.set(toy ? 0x444444 : 0);
  road.material.envMapIntensity = toy ? .42 : .18;
  road.material.roughness = toy ? .32 : .66;
  road.material.needsUpdate = true;
  roadState.distance = 0;
  roadState.curvePhase = Math.random() * 100;
  roadState.curveAmp = 0;
  roadState.curveTargetAmp = 0;
}

// ---------- Road texture ----------
function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#12121c';
  g.fillRect(0, 0, 256, 1024);

  for (let i = 0; i < 46000; i++) {
    g.fillStyle = Math.random() < .5 ? '#00000044' : '#929bb012';
    g.fillRect(Math.random()*256, Math.random()*1024, 1, 2);
  }
  for (const x of [8, 248]) {
    const wash = g.createLinearGradient(x-26, 0, x+26, 0);
    wash.addColorStop(0, 'transparent');
    wash.addColorStop(.5, '#00bfff44');
    wash.addColorStop(1, 'transparent');
    g.fillStyle = wash;
    g.fillRect(x-26, 0, 52, 1024);
  }
  // edge neon lines
  g.fillStyle = '#00fff0';
  g.fillRect(6, 0, 6, 1024);
  g.fillRect(244, 0, 6, 1024);

  // dashed lane dividers
  g.fillStyle = 'rgba(255, 255, 255, 0.75)';
  for (let y = 0; y < 1024; y += 128) {
    g.fillRect(85, y, 5, 64);
    g.fillRect(166, y, 5, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export const roadTex = makeRoadTexture();

// ---------- Road ribbon geometry ----------
const ROAD_ROWS = 120;
const ROAD_Z_MIN = -SEGMENT_LENGTH + 80;
const ROAD_Z_MAX = 80;

const roadGeo = new THREE.BufferGeometry();
{
  const positions = new Float32Array((ROAD_ROWS + 1) * 2 * 3);
  const uvs = new Float32Array((ROAD_ROWS + 1) * 2 * 2);
  const indices = [];
  for (let i = 0; i < ROAD_ROWS; i++) {
    const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
    indices.push(a, c, b, b, c, d);
  }
  for (let i = 0; i <= ROAD_ROWS; i++) {
    const v = i / ROAD_ROWS;
    uvs[i * 4] = 0; uvs[i * 4 + 1] = v * 30;
    uvs[i * 4 + 2] = 1; uvs[i * 4 + 3] = v * 30;
  }
  roadGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  roadGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  roadGeo.setIndex(indices);
}

export const road = new THREE.Mesh(
  roadGeo,
  new THREE.MeshStandardMaterial({ map: roadTex, envMapIntensity: .18, roughness: 0.66 })
);
road.position.y = 0.01;
road.receiveShadow = true;
road.frustumCulled = false;

// Keep the contact patch flat near the player and lift the distant road.
export function roadPitch(z) {
  return roadState.track === 'anas' ? Math.atan((elevation(z-2) - elevation(z+2)) / 4) : 0;
}

export function elevation(z) {
  if (roadState.path) return 0;
  if (roadState.track === 'anas') {
    return bridgeHeight(roadState.distance - z) - bridgeHeight(roadState.distance);
  }
  const t = THREE.MathUtils.smoothstep(-z, 12, 96);
  return t * (2.7 + 2.5 * Math.sin((roadState.distance-z)*.029));
}

export function updateRoadGeometry() {
  if (!road.visible) return;
  const pos = roadGeo.attributes.position;
  const rowLen = (ROAD_Z_MAX - ROAD_Z_MIN) / ROAD_ROWS;
  for (let i = 0; i <= ROAD_ROWS; i++) {
    const z = ROAD_Z_MIN + i * rowLen;
    const cx = roadCenterX(z);
    pos.setXYZ(i * 2, cx - ROAD_WIDTH / 2, elevation(z), z);
    pos.setXYZ(i * 2 + 1, cx + ROAD_WIDTH / 2, elevation(z), z);
  }
  pos.needsUpdate = true;
  roadGeo.computeVertexNormals();
}

// Initialize geometry
updateRoadGeometry();

// ---------- Per-frame world scroll ----------
// Advances the road distance, eases the curve amplitude, scrolls textures,
// rebuilds the road geometry, and recycles the roadside poles.
export function updateRoad(move, dt) {
  roadState.distance += move;
  if (roadState.path) return;
  if (roadState.track === 'anas') {
    // Align seams with the 14 m interlocking edge tabs.
    tileTexture.offset.y = (ROAD_Z_MIN - roadState.distance % tileRepeat) / tileRepeat;
    return;
  }
  gridTex.offset.y -= move / (SEGMENT_LENGTH * 2 / 60);
  // scroll the road texture with the world (uv v maps to world z)
  roadTex.offset.y = -roadState.distance * 30 / SEGMENT_LENGTH;

  // curve amplitude eases in/out over time for varied road shapes
  if (Math.abs(roadState.curveAmp - roadState.curveTargetAmp) < 0.05) {
    roadState.curveTargetAmp = Math.random() < 0.5 ? 0 : 3 + Math.random() * 5;
  }
  roadState.curveAmp = THREE.MathUtils.lerp(roadState.curveAmp, roadState.curveTargetAmp, dt * 0.15);

  // poles recycle
  for (const pole of poles) {
    pole.position.z += move;
    if (pole.position.z > 20) pole.position.z -= SEGMENT_LENGTH;
  }
  layoutPoles();
}

// Slow idle drift used on the menu / game-over screens
export function updateScenery(dt) {
  gridTex.offset.y -= dt * 0.075;
  for (const pole of poles) {
    pole.position.z += dt * 12;
    if (pole.position.z > 20) pole.position.z -= SEGMENT_LENGTH;
  }
  layoutPoles();
}

export { ROAD_Z_MIN, ROAD_Z_MAX };
