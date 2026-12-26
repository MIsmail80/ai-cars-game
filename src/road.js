// ============================================================
//  Road — track curve, ribbon geometry (asphalt, rails, neon trims)
// ============================================================

import * as THREE from 'three';
import { ROAD_WIDTH } from './config.js';
import { track, trackWorld } from './tracks.js';

// The track is a pure function of travelled distance, so every point on it is
// fixed in the world and everything on the road scrolls consistently.
export const roadState = {
  distance: 0,
  curvePhase: Math.random() * 100, // randomizes curve pattern per run
};

export function roadCenterX(z) {
  return track.centerX(roadState.distance - z, roadState.curvePhase);
}

export function roadY(z) {
  return track.height(roadState.distance - z);
}

// Yaw (rotation.y) that points a -Z-facing object along the road at z
export function roadHeading(z) {
  return -Math.atan((roadCenterX(z - 2) - roadCenterX(z + 2)) / 4);
}

// Pitch (rotation.x) that lays a -Z-facing object on the slope at z
export function roadPitch(z) {
  return Math.atan((roadY(z - 2) - roadY(z + 2)) / 4);
}

// Turn of the road between two points (radians, + left), felt by the car and the camera
export function roadTurn(zFar, zNear) {
  if (!track.path) return roadHeading(zFar) - roadHeading(zNear);
  return track.path.yaw(roadState.distance - zFar) - track.path.yaw(roadState.distance - zNear);
}

// ---------- Tracks with a 3D path ----------
// Everything on the road keeps its position on a straight road along -Z, which is
// all that the driving, traffic, and collisions know about. These bend the result
// along the path just before drawing; on the other tracks they change nothing.
const _frame = new THREE.Matrix4(), _local = new THREE.Matrix4(), _p = new THREE.Vector3();

export function layOnTrack(object) {
  const { path } = track;
  const { shadow } = object.userData;
  object.matrixAutoUpdate = !path;
  if (shadow) shadow.visible = !path?.inAir(roadState.distance - object.position.z);
  if (!path) return;
  _local.compose(_p.set(object.position.x, object.position.y, 0), object.quaternion, object.scale);
  object.matrix.multiplyMatrices(path.frame(roadState.distance - object.position.z, _frame), _local);
  object.matrixWorldNeedsUpdate = true;
}

// Straight-road point → world. `rigid` keeps it in the player's frame instead of following the bends
export function bendPoint(v, rigid = false) {
  if (!track.path) return v;
  const z = rigid ? 0 : v.z;
  v.z -= z;
  return v.applyMatrix4(track.path.frame(roadState.distance - z, _frame));
}

// Direction away from the road surface at z
export function roadUp(z, out) {
  if (!track.path) return out.set(0, 1, 0);
  return out.setFromMatrixColumn(track.path.frame(roadState.distance - z, _frame), 1);
}

// phase: the shape of the bends; players of one race share it
export function resetRoad(phase = Math.random() * 100) {
  roadState.distance = 0;
  roadState.curvePhase = phase;
  updateRoad();
}

// ---------- Textures ----------
const TEX_LEN = 28; // world units covered by one texture repeat (two lane dashes)
const PX = 512 / ROAD_WIDTH;

function makeCanvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d', { willReadFrequently: true }), w, h); // drawn by the processor: thousands of tiny dots are slow on the graphics card
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  return tex;
}

function drawMarkings(g, w, h, edge, dash) {
  g.fillStyle = edge;
  for (const x of [-6.5, 6.5]) g.fillRect(w / 2 + x * PX - 4, 0, 8, h);
  g.fillStyle = dash;
  const dashPx = (5 / TEX_LEN) * h;
  for (const x of [-2.1, 2.1]) {
    for (let i = 0; i < 2; i++) g.fillRect(w / 2 + x * PX - 3, i * h / 2 + 40, 6, dashPx);
  }
}

const roadMap = makeCanvasTexture(512, 1024, (g, w, h) => {
  g.fillStyle = '#2b2b36';
  g.fillRect(0, 0, w, h);
  // asphalt grain
  for (let i = 0; i < 26000; i++) {
    const v = Math.random();
    g.fillStyle = v > 0.5 ? `rgba(255,255,255,${v * 0.07})` : `rgba(0,0,0,${0.22 - v * 0.2})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  // darker tyre tracks in each lane
  for (const lane of [-4.2, 0, 4.2]) {
    for (const t of [-0.8, 0.8]) {
      const x = w / 2 + (lane + t) * PX;
      const grad = g.createLinearGradient(x - 14, 0, x + 14, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.28)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(x - 14, 0, 28, h);
    }
  }
  drawMarkings(g, w, h, '#b8fffa', '#e8e8f0');
});

const roadGlowMap = makeCanvasTexture(512, 1024, (g, w, h) => {
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  drawMarkings(g, w, h, '#00fff0', '#55556a');
});

// ---------- Ribbons that follow the curve ----------
const ROWS = 130;
const Z_MIN = -320;
const Z_MAX = 70;
const rowZ = i => Z_MIN + (i / ROWS) * (Z_MAX - Z_MIN);
const ribbons = [];

// a/b: the two edges of the strip as [offset from road centre, height]
function makeRibbon(a, b, material) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array((ROWS + 1) * 6);
  const normals = new Float32Array((ROWS + 1) * 6);
  const uvs = new Float32Array((ROWS + 1) * 4);
  const indices = [];
  const flat = a[1] === b[1];
  for (let i = 0; i <= ROWS; i++) {
    const v = rowZ(i) / TEX_LEN;
    uvs.set([0, v, 1, v], i * 4);
    for (const k of [0, 3]) normals.set(flat ? [0, 1, 0] : [-Math.sign(a[0]), 0, 0], i * 6 + k);
    if (i < ROWS) {
      const n = i * 2;
      indices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  ribbons.push({ a, b, attr: geo.attributes.position });
  return mesh;
}

export const roadMat = new THREE.MeshStandardMaterial({
  map: roadMap, emissiveMap: roadGlowMap, emissive: 0xffffff, roughness: 0.7, metalness: 0.1,
});
export const railMat = new THREE.MeshStandardMaterial({
  color: 0x6a6a88, metalness: 0.15, roughness: 0.6, side: THREE.DoubleSide,
});
export const trimMat = new THREE.MeshBasicMaterial({ color: 0xff00c8, side: THREE.DoubleSide });

const roadGroup = trackWorld('neon');
const half = ROAD_WIDTH / 2;
const asphalt = makeRibbon([-half, 0.02], [half, 0.02], roadMat);
asphalt.receiveShadow = true;
roadGroup.add(asphalt);
for (const s of [-1, 1]) {
  roadGroup.add(makeRibbon([s * (half + 0.25), 0.28], [s * (half + 0.25), 0.78], railMat));
  roadGroup.add(makeRibbon([s * (half + 0.24), 0.8], [s * (half + 0.24), 0.92], trimMat));
}

// ---------- Per-frame: the ribbons at the current distance ----------
export function updateRoad() {
  if (!roadGroup.visible) return;
  roadMap.offset.y = roadGlowMap.offset.y = -(roadState.distance / TEX_LEN) % 1;

  for (let i = 0; i <= ROWS; i++) {
    const z = rowZ(i);
    const cx = roadCenterX(z);
    for (const { a, b, attr } of ribbons) {
      attr.setXYZ(i * 2, cx + a[0], a[1], z);
      attr.setXYZ(i * 2 + 1, cx + b[0], b[1], z);
    }
  }
  for (const r of ribbons) r.attr.needsUpdate = true;
}

updateRoad();
