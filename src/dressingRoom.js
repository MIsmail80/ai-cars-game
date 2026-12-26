// ============================================================
//  Dressing room — the driver-select studio
//  The chosen driver stands on a lit podium; also takes the portraits
//  shown on the menu, in the HUD and with the results.
// ============================================================

import * as THREE from 'three';
import { renderer } from './scene.js';
import { studioEnv, createFloor } from './garage.js';
import { CHARACTERS, driverIdx, getOutfit } from './characters.js';
import { buildCharacter } from './characterBody.js';

const { damp, clamp, degToRad } = THREE.MathUtils;

export const dressingScene = new THREE.Scene();
dressingScene.background = new THREE.Color(0x000000);
export const dressingCamera = new THREE.PerspectiveCamera(26, 1, 0.1, 40);

// ---------- Lights ----------
// Soft and warm from the front so faces read well, coloured rims behind
function addLights(scene, shadows) {
  const spot = (color, power, x, y, z, angle = 0.5) => {
    const l = new THREE.SpotLight(color, power, 30, angle, 0.9, 1.6);
    l.position.set(x, y, z);
    l.target.position.set(0, 0.95, 0);
    scene.add(l, l.target);
    return l;
  };
  const key = spot(0xfff0e0, 30, -1.9, 3.3, 4.2, 0.42);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.006;
    key.shadow.radius = 5;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 9;
  }
  spot(0xe6eeff, 14, 3, 1.6, 3.8);
  const rims = [spot(0xffffff, 16, -2.6, 2.6, -2.8), spot(0xffffff, 16, 2.8, 2.3, -2.6)];
  scene.add(new THREE.HemisphereLight(0xfff4ec, 0xa08070, 1.0));
  return rims;
}
const rims = addLights(dressingScene, true);

// ---------- Floor and podium ----------
const floor = createFloor();
floor.rotation.x = -Math.PI / 2;
floor.scale.setScalar(0.5);
dressingScene.add(floor);

const PODIUM = 0.09;
const podium = new THREE.Mesh(
  new THREE.CylinderGeometry(0.72, 0.76, PODIUM, 72),
  new THREE.MeshStandardMaterial({ color: 0x17191f, roughness: 0.38, metalness: 0.5, envMap: studioEnv, envMapIntensity: 0.6 })
);
podium.position.y = PODIUM / 2;
podium.receiveShadow = true;
const ringMat = new THREE.MeshBasicMaterial();
const ring = new THREE.Mesh(new THREE.TorusGeometry(0.735, 0.009, 10, 96).rotateX(Math.PI / 2), ringMat);
ring.position.y = PODIUM;
dressingScene.add(podium, ring);

// ---------- Driver on show ----------
const stand = new THREE.Group();
stand.position.y = PODIUM;
dressingScene.add(stand);
const FACING = -0.18; // a little toward the controls
let shown = null, turn = FACING, spin = 0, slide = 0, held = false;

// A replaced model goes only after the next one has been drawn: the graphics card
// then keeps the compiled shaders instead of building them again.
function retire(model) {
  model.root.removeFromParent();
  requestAnimationFrame(() => requestAnimationFrame(() => model.dispose()));
}

// dir: which side a new driver walks in from; 0 = same driver, new outfit (spins)
export function showDriver(dir = 0) {
  const outfit = getOutfit();
  if (shown) retire(shown);
  shown = buildCharacter(CHARACTERS[driverIdx], outfit, studioEnv);
  stand.add(shown.root);
  slide = dir * 1.6;
  spin = dir ? 0 : -Math.PI * 2;
  turn = FACING;
  const glow = outfit.glow ?? outfit.main;
  ringMat.color.set(glow).multiplyScalar(2.2);
  for (const l of rims) l.color.set(glow).lerp(new THREE.Color(0xffffff), 0.55);
}

export function hideDriver() {
  if (shown) retire(shown);
  shown = null;
}

// Drag to look at the outfit from every side
export function turnDriver(dx) { turn += dx * 0.011; spin = 0; }
export function holdDriver(on) { held = on; }

export function updateDressingRoom(dt) {
  photoJobs.shift()?.();
  slide = damp(slide, 0, 6, dt);
  spin = damp(spin, 0, 4.5, dt);
  if (!held) { // back to the front, the short way round
    const rest = FACING + Math.round((turn - FACING) / (Math.PI * 2)) * Math.PI * 2;
    turn = damp(turn, rest, 1.1, dt);
  }
  stand.position.x = slide;
  stand.rotation.y = turn + spin;
  shown?.update(dt);

  // beside the controls (wide) or above them (portrait)
  const w = window.innerWidth, h = window.innerHeight, aspect = w / h, wide = aspect > 1;
  const dist = wide ? 4.95 * Math.max(1, 1.25 / aspect) : 8.4 * clamp(0.5 / aspect, 0.85, 1.4);
  const elevation = degToRad(5);
  dressingCamera.position.set(0, 0.96 + Math.sin(elevation) * dist, Math.cos(elevation) * dist);
  dressingCamera.lookAt(0, 0.96, 0);
  dressingCamera.aspect = aspect;
  dressingCamera.setViewOffset(w, h, wide ? -w * 0.22 : 0, wide ? 0 : h * 0.225, w, h);
  dressingCamera.updateProjectionMatrix();
}

// ---------- Portraits ----------
const photoScene = new THREE.Scene();
addLights(photoScene, false);
const photoCamera = new THREE.PerspectiveCamera(20, 1, 0.1, 20);

const SHOTS = {
  face: { size: [192, 192], y: 1.5, dist: 2.4, turn: -0.16 },
  body: { size: [180, 256], y: 0.9, dist: 5.8, turn: -0.3 },
};
const photos = new Map(); // → image URL
let photoJobs = [];       // waiting for their frame
let lastModel = null;     // kept until the next photo, for its shaders (see retire)

// One job per frame, before the frame itself is drawn, so the photo never shows on screen.
// A new list replaces whatever is left of the previous one.
export function takePhotos(jobs) { photoJobs = jobs; }

export function portrait(driver, outfit, shot) {
  const key = `${driver}/${outfit}/${shot}`;
  if (photos.has(key)) return photos.get(key);
  const { size: [w, h], y, dist, turn: angle } = SHOTS[shot];
  const def = CHARACTERS[driver], look = def.outfits[outfit];
  const model = buildCharacter(def, look, studioEnv);
  model.root.rotation.y = angle;
  photoScene.background = new THREE.Color(look.second).lerp(new THREE.Color(0x0b0d12), 0.88);
  photoScene.add(model.root);
  photoCamera.position.set(0, y + 0.04, dist);
  photoCamera.lookAt(0, y, 0);
  photoCamera.aspect = w / h;
  photoCamera.updateProjectionMatrix();

  // draw in a corner of the game canvas and copy it before the next frame
  const ratio = renderer.getPixelRatio();
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, w / ratio, h / ratio);
  renderer.setScissor(0, 0, w / ratio, h / ratio);
  renderer.render(photoScene, photoCamera);
  const copy = document.createElement('canvas');
  copy.width = w;
  copy.height = h;
  copy.getContext('2d', { willReadFrequently: true }).drawImage(renderer.domElement, 0, renderer.domElement.height - h, w, h, 0, 0, w, h);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
  model.root.removeFromParent();
  lastModel?.dispose();
  lastModel = model;

  const url = copy.toDataURL('image/webp', 0.9);
  photos.set(key, url);
  return url;
}
