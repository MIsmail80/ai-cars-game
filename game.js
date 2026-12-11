import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Sound } from './sound.js';

// ============================================================
//  Night Racer — Atari-style endless racing, modern synthwave
// ============================================================

const LANES = [-4.2, 0, 4.2];          // 3 lanes
const ROAD_WIDTH = 14;
const SEGMENT_LENGTH = 400;            // recycled ground strip length
const SPAWN_Z = -220;                  // where enemies appear
const DESPAWN_Z = 20;                  // behind the camera

// ---------- Curved road ----------
// The road center is a smooth function of world distance traveled.
// Everything on the road (poles, enemies, collectibles, obstacles) is
// positioned at (roadCenterX(z) + laneOffset, z).
let roadDistance = 0;                  // total distance traveled this run
let curveAmp = 0;                      // current curve amplitude (eased)
let curveTargetAmp = 0;                // where the amplitude is heading
let curvePhase = Math.random() * 100;  // randomizes curve pattern per run

function roadCenterX(z) {
  // z is world z (player near 0, far ahead negative)
  const d = roadDistance - z;
  return curveAmp * (
    Math.sin(d * 0.012 + curvePhase) +
    0.5 * Math.sin(d * 0.005 + curvePhase * 1.7)
  );
}

// ---------- Renderer / Scene ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0220);
scene.fog = new THREE.Fog(0x0a0220, 60, 240);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 500);
camera.position.set(0, 5.2, 11);
camera.lookAt(0, 1.2, -20);

// ---------- Lights ----------
scene.add(new THREE.AmbientLight(0x334466, 1.2));

const moonLight = new THREE.DirectionalLight(0x8899ff, 1.4);
moonLight.position.set(-30, 60, -40);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(1024, 1024);
moonLight.shadow.camera.left = -30;
moonLight.shadow.camera.right = 30;
moonLight.shadow.camera.top = 30;
moonLight.shadow.camera.bottom = -60;
scene.add(moonLight);

const neonPink = new THREE.PointLight(0xff00c8, 2.2, 60);
neonPink.position.set(0, 6, -30);
scene.add(neonPink);

// ---------- Ground (neon grid) ----------
function makeGridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0a0220';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255, 0, 200, 0.55)';
  g.lineWidth = 2;
  g.strokeRect(1, 1, 254, 254);
  g.strokeStyle = 'rgba(0, 255, 240, 0.25)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(128, 0); g.lineTo(128, 256);
  g.moveTo(0, 128); g.lineTo(256, 128);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(40, 60);
  return tex;
}

const gridTex = makeGridTexture();
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(600, SEGMENT_LENGTH * 2),
  new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.9 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.z = -SEGMENT_LENGTH + 80;
ground.receiveShadow = true;
scene.add(ground);

// ---------- Road ----------
function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#12121c';
  g.fillRect(0, 0, 256, 1024);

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
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const roadTex = makeRoadTexture();

// Road built as a ribbon of quads so it can bend with the curves.
const ROAD_ROWS = 120;                 // segments along z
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
const road = new THREE.Mesh(
  roadGeo,
  new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 })
);
road.position.y = 0.01;
road.receiveShadow = true;
road.frustumCulled = false;
scene.add(road);

function updateRoadGeometry() {
  const pos = roadGeo.attributes.position;
  const rowLen = (ROAD_Z_MAX - ROAD_Z_MIN) / ROAD_ROWS;
  for (let i = 0; i <= ROAD_ROWS; i++) {
    const z = ROAD_Z_MIN + i * rowLen;
    const cx = roadCenterX(z);
    pos.setXYZ(i * 2, cx - ROAD_WIDTH / 2, 0, z);
    pos.setXYZ(i * 2 + 1, cx + ROAD_WIDTH / 2, 0, z);
  }
  pos.needsUpdate = true;
  roadGeo.computeVertexNormals();
}
updateRoadGeometry();

// ---------- Sun (synthwave backdrop) ----------
function makeSunTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#ffd75e');
  grad.addColorStop(0.5, '#ff7b3d');
  grad.addColorStop(1, '#ff00c8');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(256, 256, 250, 0, Math.PI * 2);
  g.fill();
  // horizontal cut lines (retro sun)
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 7; i++) {
    const y = 280 + i * 32;
    g.fillRect(0, y, 512, 6 + i * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

const sun = new THREE.Mesh(
  new THREE.PlaneGeometry(90, 90),
  new THREE.MeshBasicMaterial({ map: makeSunTexture(), transparent: true, fog: false })
);
sun.position.set(0, 38, -380);
scene.add(sun);

// ---------- Stars ----------
let stars;
{
  const starGeo = new THREE.BufferGeometry();
  const positions = [];
  for (let i = 0; i < 600; i++) {
    positions.push(
      (Math.random() - 0.5) * 800,
      40 + Math.random() * 200,
      -100 - Math.random() * 350
    );
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xffffff, size: 1.4, sizeAttenuation: true, fog: false, transparent: true, opacity: 1
  }));
  scene.add(stars);
}

// ---------- Mountains (simple silhouettes) ----------
const mountainMat = new THREE.MeshBasicMaterial({ color: 0x1a0b3a, fog: false });
function addMountains() {
  for (let i = 0; i < 14; i++) {
    const h = 25 + Math.random() * 45;
    const w = 40 + Math.random() * 60;
    const m = new THREE.Mesh(new THREE.ConeGeometry(w, h, 4), mountainMat);
    const side = i % 2 === 0 ? -1 : 1;
    m.position.set(side * (90 + Math.random() * 120), h / 2 - 2, -300 - Math.random() * 80);
    m.rotation.y = Math.random();
    scene.add(m);
  }
}
addMountains();

// ---------- Day / Night cycle ----------
// The world smoothly cycles between night and day over DAY_NIGHT_PERIOD seconds.
// dayFactor: 0 = full night, 1 = full day.
const DAY_NIGHT_PERIOD = 120; // seconds for a full night→day→night cycle
let dayTime = 0;              // seconds into the current cycle
let dayFactor = 0;            // eased 0..1 (starts at night)
// Time mode: 'night' = fixed night, 'day' = fixed day, 'cycle' = full day/night cycle
let timeMode = localStorage.getItem('nightRacerTimeMode') || 'cycle';
if (timeMode !== 'night' && timeMode !== 'day') timeMode = 'cycle';

// Palette endpoints (night / day)
const NIGHT = {
  bg: new THREE.Color(0x0a0220),
  ambient: new THREE.Color(0x334466),
  sun: new THREE.Color(0x8899ff),      // moonlight
  mountain: new THREE.Color(0x1a0b3a),
  grid: new THREE.Color(0x0a0220),
};
const DAY = {
  bg: new THREE.Color(0x7ec8ff),
  ambient: new THREE.Color(0xbfd9ff),
  sun: new THREE.Color(0xfff2cc),      // sunlight
  mountain: new THREE.Color(0x5a7aa8),
  grid: new THREE.Color(0x2a4a3a),
};

const _tmpColor = new THREE.Color();
const GROUND_NIGHT = new THREE.Color(0xffffff);
const GROUND_DAY = new THREE.Color(0x8899aa);

function updateDayNight(dt) {
  if (timeMode === 'night') {
    dayTime = 0;
    dayFactor = 0;
  } else if (timeMode === 'day') {
    dayTime = DAY_NIGHT_PERIOD / 2;
    dayFactor = 1;
  } else {
    dayTime = (dayTime + dt) % DAY_NIGHT_PERIOD;
    // smooth 0..1..0 triangle wave with soft ends
    const phase = dayTime / DAY_NIGHT_PERIOD; // 0..1
    const raw = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2); // 0→1→0
    dayFactor = THREE.MathUtils.smoothstep(raw, 0.15, 0.85);
  }

  // sky & fog
  _tmpColor.copy(NIGHT.bg).lerp(DAY.bg, dayFactor);
  scene.background = _tmpColor;
  scene.fog.color.copy(_tmpColor);

  // lights
  scene.traverse((child) => {
    if (child instanceof THREE.AmbientLight) {
      child.color.copy(NIGHT.ambient).lerp(DAY.ambient, dayFactor);
      child.intensity = 1.2 + dayFactor * 0.6;
    }
  });
  moonLight.color.copy(NIGHT.sun).lerp(DAY.sun, dayFactor);
  moonLight.intensity = 1.4 + dayFactor * 1.2;

  // neon accents fade during the day
  neonPink.intensity = 2.2 * (1 - dayFactor * 0.85);
  underGlow.intensity = 1.5 * (1 - dayFactor * 0.7);

  // stars fade out in daylight
  stars.material.opacity = 1 - dayFactor;
  stars.visible = dayFactor < 0.98;

  // retro sun sinks below the horizon at day, moon-ish glow at night
  sun.position.y = 38 - dayFactor * 70;
  sun.material.opacity = 1 - dayFactor * 0.9;

  // mountains & grid tint
  mountainMat.color.copy(NIGHT.mountain).lerp(DAY.mountain, dayFactor);
  ground.material.color.copy(GROUND_NIGHT).lerp(GROUND_DAY, dayFactor);
}

// ---------- Roadside neon poles ----------
const poles = [];
const POLE_SPACING = 30;
function addPoles() {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x222233, emissive: 0x00fff0, emissiveIntensity: 0.6 });
  for (let z = 0; z > -SEGMENT_LENGTH; z -= POLE_SPACING) {
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 0.3), poleMat);
      pole.position.set(side * (ROAD_WIDTH / 2 + 2.5), 3, z);
      scene.add(pole);
      poles.push(pole);
    }
  }
}
addPoles();

// Reposition poles along the current curve after they recycle
function layoutPoles() {
  for (const pole of poles) {
    const side = Math.sign(pole.position.x - roadCenterX(pole.position.z));
    pole.position.x = roadCenterX(pole.position.z) + side * (ROAD_WIDTH / 2 + 2.5);
  }
}

// ---------- Car factory ----------
function buildCar(bodyColor, isPlayer = false) {
  const car = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor, metalness: 0.6, roughness: 0.35
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111122, metalness: 0.4, roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x66ccff, metalness: 0.9, roughness: 0.1, transparent: true, opacity: 0.8
  });

  // main body
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 4.4), bodyMat);
  body.position.y = 0.65;
  body.castShadow = true;
  car.add(body);

  // cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 2.2), glassMat);
  cabin.position.set(0, 1.25, 0.1);
  cabin.castShadow = true;
  car.add(cabin);

  // spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.5), darkMat);
  spoiler.position.set(0, 1.35, 2.0);
  car.add(spoiler);
  const spoilerLegL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.4, 0.15), darkMat);
  spoilerLegL.position.set(-0.8, 1.15, 2.0);
  car.add(spoilerLegL);
  const spoilerLegR = spoilerLegL.clone();
  spoilerLegR.position.x = 0.8;
  car.add(spoilerLegR);

  // wheels
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.4, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 });
  const wheelPositions = [
    [-1.15, 0.42, -1.4], [1.15, 0.42, -1.4],
    [-1.15, 0.42, 1.4], [1.15, 0.42, 1.4]
  ];
  const wheels = [];
  for (const [x, y, z] of wheelPositions) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(x, y, z);
    w.castShadow = true;
    car.add(w);
    wheels.push(w);
  }

  // lights
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffcc, emissiveIntensity: 2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 2 });
  for (const side of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.1), headMat);
    head.position.set(side * 0.7, 0.75, -2.21);
    car.add(head);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.1), tailMat);
    tail.position.set(side * 0.7, 0.75, 2.21);
    car.add(tail);
  }

  car.userData.wheels = wheels;
  car.userData.isPlayer = isPlayer;
  return car;
}

// ---------- Player ----------
const CAR_COLORS = [0x00e5ff, 0xff3355, 0xffaa00, 0x9d4dff, 0x33ff88, 0xff66cc, 0xffee00, 0xffffff];
const savedColorIdx = Number(localStorage.getItem('nightRacerCarColor') || 0);
const savedGloss = Number(localStorage.getItem('nightRacerCarGloss') || 0);
let carColorIdx = Number.isInteger(savedColorIdx) && savedColorIdx >= 0 && savedColorIdx < CAR_COLORS.length ? savedColorIdx : 0;
let carGloss = savedGloss === 1 ? 1 : 0; // 0 = matte, 1 = glossy

// Realistic player car: Toyota AE86 GLB (IvOfficial / Poly Pizza, CC-BY 3.0).
// Falls back to the procedural boxy car if the model fails to load.
const player = buildCar(CAR_COLORS[carColorIdx], true);
player.position.set(0, 0, 0);
scene.add(player);

let playerModel = null;      // loaded GLB scene (null until loaded)
let playerBodyMat = null;    // body material for tinting
let playerWheels = [];       // wheel nodes for spin animation

function applyCarCustomization() {
  if (playerModel && playerBodyMat) {
    playerBodyMat.color = new THREE.Color(CAR_COLORS[carColorIdx]);
    playerBodyMat.roughness = carGloss === 1 ? 0.12 : 0.55;
    playerBodyMat.metalness = carGloss === 1 ? 0.9 : 0.4;
    return;
  }
  const bodyMat = player.children.find(c => c.isMesh && c.geometry.type === 'BoxGeometry' && c.geometry.parameters.height === 0.7)?.material;
  if (bodyMat) {
    bodyMat.color = new THREE.Color(CAR_COLORS[carColorIdx]);
    bodyMat.roughness = carGloss === 1 ? 0.12 : 0.55;
    bodyMat.metalness = carGloss === 1 ? 0.9 : 0.4;
  }
}
applyCarCustomization();

// headlight glow under player car
const underGlow = new THREE.PointLight(0x00fff0, 1.5, 12);
underGlow.position.set(0, 0.3, 0);
player.add(underGlow);

// Load the realistic AE86 model and swap it in for the boxy placeholder.
// The GLB's internal Car-node transform already puts the car upright:
//   world X = width, world Y = height, world Z = length (hood at +Z).
// We flip 180° around Y so it faces -Z, scale to length=4.4, and replace
// the GLB's tiny internal wheels with visible procedural cylinder wheels.
const loader = new GLTFLoader();
loader.load('models/toyota_ae86.glb', (gltf) => {
  const model = gltf.scene;

  // Find the car body mesh and wheel nodes by name
  let bodyMesh = null;
  const glbWheels = [];
  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      if (obj.name === 'Car') bodyMesh = obj;
      else if (/^Wheel\d$/.test(obj.name)) glbWheels.push(obj);
    }
  });
  if (!bodyMesh) return; // unexpected structure — keep placeholder

  // Compute the body's world bounding box after the GLB's internal transforms.
  const box = new THREE.Box3().setFromObject(bodyMesh);
  const size = new THREE.Vector3();
  box.getSize(size);
  const targetLength = 4.4;
  const scale = targetLength / size.z;

  // Wrap in a group so we control orientation/scale independently
  const wrapper = new THREE.Group();
  wrapper.add(model);
  wrapper.scale.setScalar(scale);
  // The model's hood faces +Z; flip 180° around Y so it faces -Z (forward).
  wrapper.rotation.y = Math.PI;

  // Center and ground-align using world-space bounding box measurements.
  wrapper.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(wrapper);
  const center = new THREE.Vector3();
  box2.getCenter(center);
  wrapper.position.x -= center.x;
  wrapper.position.z -= center.z;
  wrapper.position.y -= box2.min.y;

  // Tintable body material (clone so we don't share with anything else)
  if (bodyMesh.material) {
    playerBodyMat = bodyMesh.material.clone();
    bodyMesh.material = playerBodyMat;
  }

  // Hide the GLB's internal wheels (they're too small / inside the body)
  for (const w of glbWheels) w.visible = false;

  // Swap: hide placeholder meshes, show model
  for (const child of [...player.children]) {
    if (child.isMesh) child.visible = false;
  }
  player.add(wrapper);
  playerModel = wrapper;

  // Re-apply ground alignment after hiding GLB wheels
  wrapper.updateMatrixWorld(true);
  const box3 = new THREE.Box3().setFromObject(wrapper);
  wrapper.position.y -= box3.min.y;

  // Add procedural cylinder wheels to the PLAYER group (not wrapper) so they
  // aren't affected by the wrapper's scale factor. Positions are in player/world space.
  // Car body after all transforms: width ~1.92 (X: ±0.96), length ~4.4, height ~1.21.
  // Wheels tucked under the body: X=±0.85 (mostly inside body width), radius 0.32.
  // Each wheel sits in a pivot group: the pivot handles steering (rotation.y),
  // and the mesh spins around its own X axis (axle along X after rotateZ).
  // Spinning the mesh directly on Y would make it wobble instead of rolling.
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.28, 16);
  wheelGeo.rotateZ(Math.PI / 2); // axle along X
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 });
  const wheelPositions = [
    [-0.85, 0.32, -1.3, true],  // front-left (steerable)
    [ 0.85, 0.32, -1.3, true],  // front-right (steerable)
    [-0.85, 0.32,  1.3, false], // rear-left
    [ 0.85, 0.32,  1.3, false], // rear-right
  ];
  player.userData.wheels = [];
  player.userData.wheelPivots = [];
  for (const [x, y, z, steerable] of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.castShadow = true;
    pivot.add(w);
    player.add(pivot);
    player.userData.wheels.push(w);
    if (steerable) player.userData.wheelPivots.push(pivot);
  }

  applyCarCustomization();
}, undefined, (err) => {
  console.warn('تعذر تحميل موديل السيارة — استخدام الموديل البسيط', err);
});

// ---------- Collectibles (lightning bolts) ----------
const collectibles = [];
const COLLECTIBLE_TYPES = ['lightning', 'coin'];

function spawnCollectible() {
  const lane = LANES[Math.floor(Math.random() * LANES.length)];
  const type = COLLECTIBLE_TYPES[Math.floor(Math.random() * COLLECTIBLE_TYPES.length)];
  const collectible = buildCollectible(type);
  const z = SPAWN_Z - Math.random() * 60;
  collectible.position.set(roadCenterX(z) + lane, 1.5, z);
  collectible.userData.type = type;
  collectible.userData.laneOffset = lane;
  scene.add(collectible);
  collectibles.push(collectible);
}

function buildCollectible(type) {
  const group = new THREE.Group();
  
  if (type === 'lightning') {
    // Lightning bolt shape
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.3, 0.8);
    shape.lineTo(0.1, 0.8);
    shape.lineTo(0.4, 1.6);
    shape.lineTo(0.15, 1.6);
    shape.lineTo(0.45, 2.4);
    shape.lineTo(-0.15, 1.4);
    shape.lineTo(0.1, 1.4);
    shape.lineTo(-0.2, 0.6);
    shape.lineTo(0.05, 0.6);
    shape.lineTo(0, 0);
    
    const extrudeSettings = { depth: 0.2, bevelEnabled: false };
    const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffff00,
      emissive: 0xffff00,
      emissiveIntensity: 1.5,
      metalness: 0.8,
      roughness: 0.2
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = -1.2;
    group.add(mesh);
  } else {
    // Coin (cylinder)
    const geometry = new THREE.CylinderGeometry(0.5, 0.5, 0.15, 16);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffd700,
      emissive: 0xffd700,
      emissiveIntensity: 0.8,
      metalness: 0.9,
      roughness: 0.1
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = Math.PI / 2;
    group.add(mesh);
  }
  
  group.userData.isCollectible = true;
  return group;
}

// ---------- Enemies ----------
const ENEMY_COLORS = [0xff3355, 0xffaa00, 0x9d4dff, 0x33ff88, 0xff66cc, 0xffee00];
const enemies = [];

const CAR_TYPES = [
  { name: 'sedan', scale: 1.0, speedFactor: [0.55, 0.80] },
  { name: 'truck', scale: 1.3, speedFactor: [0.40, 0.60] },
  { name: 'sports', scale: 0.9, speedFactor: [0.70, 0.95] },
];

function spawnEnemy() {
  const lane = LANES[Math.floor(Math.random() * LANES.length)];
  const color = ENEMY_COLORS[Math.floor(Math.random() * ENEMY_COLORS.length)];
  const type = CAR_TYPES[Math.floor(Math.random() * CAR_TYPES.length)];
  const enemy = buildCar(color);
  
  // Apply type-specific scaling and speed
  enemy.scale.setScalar(type.scale);
  const [minSpeed, maxSpeed] = type.speedFactor;
  enemy.userData.speedFactor = minSpeed + Math.random() * (maxSpeed - minSpeed);
  
  enemy.rotation.y = Math.PI; // facing the player
  const z = SPAWN_Z - Math.random() * 40;
  enemy.position.set(roadCenterX(z) + lane, 0, z);
  enemy.userData.laneOffset = lane;
  enemy.userData.type = type.name;
  scene.add(enemy);
  enemies.push(enemy);
}

// ---------- Obstacles (cones & oil slicks) ----------
const obstacles = [];

function buildCone() {
  const group = new THREE.Group();
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff6600, emissive: 0xff3300, emissiveIntensity: 0.4 });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 12), coneMat);
  cone.position.y = 0.6;
  cone.castShadow = true;
  group.add(cone);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.9), coneMat);
  base.position.y = 0.04;
  group.add(base);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.5 }));
  stripe.position.y = 0.75;
  group.add(stripe);
  group.userData.obstacleType = 'cone';
  return group;
}

function buildOilSlick() {
  const group = new THREE.Group();
  const slick = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 24),
    new THREE.MeshStandardMaterial({ color: 0x0a0a12, roughness: 0.15, metalness: 0.9, transparent: true, opacity: 0.85 })
  );
  slick.rotation.x = -Math.PI / 2;
  slick.position.y = 0.03;
  group.add(slick);
  // rainbow sheen ring
  const sheen = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.5, 24),
    new THREE.MeshBasicMaterial({ color: 0x6644aa, transparent: true, opacity: 0.35 })
  );
  sheen.rotation.x = -Math.PI / 2;
  sheen.position.y = 0.04;
  group.add(sheen);
  group.userData.obstacleType = 'oil';
  return group;
}

function spawnObstacle() {
  const lane = LANES[Math.floor(Math.random() * LANES.length)];
  const type = Math.random() < 0.5 ? 'cone' : 'oil';
  const obstacle = type === 'cone' ? buildCone() : buildOilSlick();
  const z = SPAWN_Z - Math.random() * 40;
  obstacle.position.set(roadCenterX(z) + lane, 0, z);
  obstacle.userData.laneOffset = lane;
  scene.add(obstacle);
  obstacles.push(obstacle);
}

// ---------- Game state ----------
const state = {
  running: false,
  speed: 0,            // current world speed (units/sec)
  maxSpeed: 85,
  accel: 22,
  brake: 55,
  drag: 8,
  baseCruise: 45,
  targetLane: 1,       // index into LANES
  lateralSpeed: 14,
  lateralVel: 0,       // current lateral velocity (smooth steering)
  laneRepeatDelay: 0.18, // seconds between lane changes while holding a key
  score: 0,
  best: Number(localStorage.getItem('nightRacerBest') || 0),
  bestTime: Number(localStorage.getItem('nightRacerBestTime') || 0),
  spawnTimer: 0,
  spawnInterval: 1.4,
  collectibleTimer: 0,
  collectibleInterval: 3.5,
  elapsed: 0,
  shake: 0,
  level: 1,
  nearMissCount: 0,
  // nitro
  nitro: 100,              // energy 0..100
  nitroActive: false,
  nitroMax: 100,
  nitroDrain: 35,          // per second while active
  nitroRegen: 12,          // per second while inactive
  nitroBoost: 1.5,         // speed multiplier
  // stats
  carsPassed: 0,
  distance: 0,             // meters traveled this run
  topSpeed: 0,
  // oil slick effect
  oilTimer: 0,             // seconds of slippery steering left
  paused: false            // temporary pause (P / Esc / pause button)
};

document.getElementById('best').textContent = state.best;
document.getElementById('bestTime').textContent = state.bestTime > 0 ? formatTime(state.bestTime) : '--:--';

// ---------- Input ----------
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

// Touch: tap left/right half to change lanes; double-tap right half = nitro
let lastTapTime = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (!state.running || state.paused) return;
  if (e.clientX < window.innerWidth / 2) {
    moveLane(-1);
  } else {
    const now = performance.now();
    if (now - lastTapTime < 300) {
      activateNitro();
      lastTapTime = 0;
    } else {
      moveLane(1);
      lastTapTime = now;
    }
  }
});

function moveLane(dir) {
  const next = THREE.MathUtils.clamp(state.targetLane + dir, 0, LANES.length - 1);
  if (next !== state.targetLane) {
    state.targetLane = next;
    Sound.laneChange();
  }
}

// ---------- UI ----------
const overlay = document.getElementById('overlay');
const gameoverEl = document.getElementById('gameover');
const scoreEl = document.getElementById('score');
const speedEl = document.getElementById('speed');
const finalScoreEl = document.getElementById('finalScore');
const newBestEl = document.getElementById('newBest');
const timerEl = document.getElementById('timer');
const levelEl = document.getElementById('level');
const nearMissEl = document.getElementById('nearMiss');
const nitroFillEl = document.getElementById('nitroFill');

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('restartBtn').addEventListener('click', startGame);

// ---------- Pause ----------
const pauseBtn = document.getElementById('pauseBtn');
const pauseOverlay = document.getElementById('pauseOverlay');
document.getElementById('resumeBtn').addEventListener('click', togglePause);

function togglePause() {
  if (!state.running) return;
  state.paused = !state.paused;
  pauseOverlay.classList.toggle('hidden', !state.paused);
  pauseBtn.classList.toggle('hidden', state.paused);
  if (state.paused) {
    Sound.stopEngine();
  } else {
    Sound.resume();
    Sound.startEngine();
  }
}

pauseBtn.addEventListener('click', togglePause);

const muteBtn = document.getElementById('muteBtn');
muteBtn.addEventListener('click', () => {
  Sound.init();
  const muted = Sound.toggleMute();
  muteBtn.textContent = muted ? '🔇' : '🔊';
});

function startGame() {
  // reset
  state.running = true;
  state.speed = state.baseCruise;
  state.score = 0;
  state.targetLane = 1;
  state.lateralVel = 0;
  state.spawnTimer = -1.2; // brief grace period before the first enemy
  state.spawnInterval = 1.4;
  state.collectibleTimer = 0;
  state.elapsed = 0;
  state.level = 1;
  state.nearMissCount = 0;
  state.nitro = state.nitroMax;
  state.nitroActive = false;
  state.oilTimer = 0;
  state.carsPassed = 0;
  state.distance = 0;
  state.topSpeed = 0;
  state.paused = false;
  pauseOverlay.classList.add('hidden');
  pauseBtn.classList.remove('hidden');
  dayTime = timeMode === 'day' ? DAY_NIGHT_PERIOD / 2 : 0; // start per selected time mode
  updateDayNight(0); // apply the chosen mode immediately
  roadDistance = 0;
  curvePhase = Math.random() * 100;
  curveAmp = 0;
  curveTargetAmp = 0;
  player.position.set(0, 0, 0);
  player.rotation.set(0, 0, 0);
  for (const e of enemies) scene.remove(e);
  enemies.length = 0;
  for (const c of collectibles) scene.remove(c);
  collectibles.length = 0;
  for (const o of obstacles) scene.remove(o);
  obstacles.length = 0;

  Sound.init();
  Sound.resume();
  Sound.startGame();
  Sound.startEngine();

  overlay.classList.add('hidden');
  gameoverEl.classList.add('hidden');
}

function gameOver() {
  state.running = false;
  state.paused = false;
  pauseOverlay.classList.add('hidden');
  pauseBtn.classList.add('hidden');
  state.shake = 1;
  Sound.stopEngine();
  Sound.crash();
  finalScoreEl.textContent = Math.floor(state.score);

  // stats
  document.getElementById('statCars').textContent = state.carsPassed;
  document.getElementById('statDistance').textContent = Math.floor(state.distance);
  document.getElementById('statTopSpeed').textContent = Math.floor(state.topSpeed * 2.4);
  
  // Check for new best score
  if (state.score > state.best) {
    state.best = Math.floor(state.score);
    localStorage.setItem('nightRacerBest', state.best);
    document.getElementById('best').textContent = state.best;
    newBestEl.classList.remove('hidden');
    setTimeout(() => Sound.newBest(), 700);
  } else {
    newBestEl.classList.add('hidden');
  }
  
  // Check for new best time
  const finalTime = state.elapsed;
  if (finalTime > state.bestTime) {
    state.bestTime = finalTime;
    localStorage.setItem('nightRacerBestTime', state.bestTime);
    document.getElementById('bestTime').textContent = formatTime(state.bestTime);
  }
  
  setTimeout(() => gameoverEl.classList.remove('hidden'), 600);
}

// ---------- Nitro ----------
function activateNitro() {
  if (state.nitro > 10 && !state.nitroActive) {
    state.nitroActive = true;
    Sound.nitro();
  }
}

function updateNitro(dt) {
  const wantNitro = keys['Space'] || keys['ShiftLeft'] || keys['ShiftRight'];
  if (state.nitroActive) {
    if (!wantNitro || state.nitro <= 0) {
      state.nitroActive = false;
    } else {
      state.nitro -= state.nitroDrain * dt;
      if (state.nitro <= 0) {
        state.nitro = 0;
        state.nitroActive = false;
      }
    }
  } else if (wantNitro) {
    activateNitro();
  }
  if (!state.nitroActive) {
    state.nitro = Math.min(state.nitroMax, state.nitro + state.nitroRegen * dt);
  }
  nitroFillEl.style.width = state.nitro + '%';
  nitroFillEl.classList.toggle('nitro-active', state.nitroActive);
}

// ---------- Collision ----------
function checkCollisions() {
  const px = player.position.x;
  const pz = player.position.z;
  for (const e of enemies) {
    const dx = Math.abs(e.position.x - px);
    const dz = Math.abs(e.position.z - pz);
    if (dx < 1.9 && dz < 3.6) return true;
  }
  // cones are solid obstacles
  for (const o of obstacles) {
    if (o.userData.obstacleType !== 'cone') continue;
    const dx = Math.abs(o.position.x - px);
    const dz = Math.abs(o.position.z - pz);
    if (dx < 1.4 && dz < 2.2) return true;
  }
  return false;
}

function checkOilSlicks() {
  const px = player.position.x;
  const pz = player.position.z;
  for (const o of obstacles) {
    if (o.userData.obstacleType !== 'oil') continue;
    const dx = Math.abs(o.position.x - px);
    const dz = Math.abs(o.position.z - pz);
    if (dx < 1.6 && dz < 1.8 && state.oilTimer <= 0) {
      state.oilTimer = 1.6; // slippery for a moment
      Sound.oil();
    }
  }
}

function checkCollectibles() {
  const px = player.position.x;
  const pz = player.position.z;
  for (let i = collectibles.length - 1; i >= 0; i--) {
    const c = collectibles[i];
    const dx = Math.abs(c.position.x - px);
    const dz = Math.abs(c.position.z - pz);
    if (dx < 1.5 && dz < 2.5) {
      // Collect it!
      const points = c.userData.type === 'lightning' ? 50 : 25;
      state.score += points;
      scene.remove(c);
      collectibles.splice(i, 1);
      Sound.collect();
      return true;
    }
  }
  return false;
}

function checkNearMiss() {
  const px = player.position.x;
  const pz = player.position.z;
  for (const e of enemies) {
    const dx = Math.abs(e.position.x - px);
    const dz = Math.abs(e.position.z - pz);
    // Near miss: close laterally but not colliding
    if (dx < 2.8 && dx > 1.9 && dz < 3.0 && dz > -3.0) {
      if (!e.userData.nearMissChecked) {
        e.userData.nearMissChecked = true;
        state.nearMissCount++;
        state.score += 15;
        Sound.nearMiss();
        nearMissEl.textContent = state.nearMissCount;
      }
    }
  }
}

// ---------- Main loop ----------
const clock = new THREE.Clock();

function update(dt) {
  state.elapsed += dt;

  // --- speed control ---
  const accelerating = keys['ArrowUp'] || keys['KeyW'];
  const braking = keys['ArrowDown'] || keys['KeyS'];
  if (accelerating) state.speed += state.accel * dt;
  else if (braking) state.speed -= state.brake * dt;
  else {
    // drift toward cruise speed
    state.speed += Math.sign(state.baseCruise - state.speed) * state.drag * dt;
    if (Math.abs(state.speed - state.baseCruise) < state.drag * dt) state.speed = state.baseCruise;
  }
  state.speed = THREE.MathUtils.clamp(state.speed, 15, state.maxSpeed);

  // cruise speed slowly rises over time (difficulty)
  state.baseCruise = 45 + Math.min(30, state.elapsed * 0.35);

  // --- nitro ---
  updateNitro(dt);
  const nitroMul = state.nitroActive ? state.nitroBoost : 1;

  // --- steering ---
  // Holding the key changes lane immediately, then keeps advancing lanes
  // every laneRepeatDelay seconds (after an initial repeat delay).
  if (keys['ArrowLeft'] || keys['KeyA']) {
    state._leftHoldTime += dt;
    if (!state._leftHeld || state._leftHoldTime > state.laneRepeatDelay) {
      moveLane(-1);
      state._leftHeld = true;
      state._leftHoldTime = 0;
    }
  } else { state._leftHeld = false; state._leftHoldTime = 0; }
  if (keys['ArrowRight'] || keys['KeyD']) {
    state._rightHoldTime += dt;
    if (!state._rightHeld || state._rightHoldTime > state.laneRepeatDelay) {
      moveLane(1);
      state._rightHeld = true;
      state._rightHoldTime = 0;
    }
  } else { state._rightHeld = false; state._rightHoldTime = 0; }

  // oil slick: steering becomes slippery and slow to respond
  if (state.oilTimer > 0) state.oilTimer -= dt;
  const slippery = state.oilTimer > 0;

  const targetX = roadCenterX(player.position.z) + LANES[state.targetLane];
  const dx = targetX - player.position.x;

  // Smooth steering: critically-damped spring toward the target lane.
  // Velocity ramps in/out instead of moving at a constant speed, so lane
  // changes feel fluid rather than robotic. On oil the response is softer.
  const stiffness = slippery ? 25 : 90;
  const damping = 2 * Math.sqrt(stiffness); // critical damping = no overshoot
  state.lateralVel += (dx * stiffness - state.lateralVel * damping) * dt;
  player.position.x += state.lateralVel * dt;
  // snap when very close to avoid endless micro-oscillation
  if (Math.abs(dx) < 0.01 && Math.abs(state.lateralVel) < 0.05) {
    player.position.x = targetX;
    state.lateralVel = 0;
  }

  // car tilt while changing lanes (extra wobble on oil)
  const wobble = slippery ? Math.sin(state.elapsed * 25) * 0.12 : 0;
  player.rotation.z = THREE.MathUtils.lerp(player.rotation.z, -dx * 0.06 + wobble, 0.2);
  player.rotation.y = THREE.MathUtils.lerp(player.rotation.y, -state.lateralVel * 0.02, 0.2);

  // --- world scroll ---
  const move = state.speed * nitroMul * dt;
  roadDistance += move;
  state.distance += move;
  gridTex.offset.y -= move / (SEGMENT_LENGTH * 2 / 60);
  // scroll the road texture with the world (uv v maps to world z)
  roadTex.offset.y = -(roadDistance / (ROAD_Z_MAX - ROAD_Z_MIN)) * 30;

  // curve amplitude eases in/out over time for varied road shapes
  if (Math.abs(curveAmp - curveTargetAmp) < 0.05) {
    curveTargetAmp = Math.random() < 0.5 ? 0 : 3 + Math.random() * 5;
  }
  curveAmp = THREE.MathUtils.lerp(curveAmp, curveTargetAmp, dt * 0.15);
  updateRoadGeometry();

  // poles recycle
  for (const pole of poles) {
    pole.position.z += move;
    if (pole.position.z > 20) pole.position.z -= SEGMENT_LENGTH;
  }
  layoutPoles();

  // --- enemies ---
  state.spawnTimer += dt;
  // spawn interval shrinks with difficulty
  const interval = Math.max(0.55, state.spawnInterval - state.elapsed * 0.008);
  if (state.spawnTimer >= interval) {
    state.spawnTimer = 0;
    spawnEnemy();
    // occasionally spawn a second car in another lane
    if (Math.random() < 0.35) spawnEnemy();
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.position.z += move * (1 - e.userData.speedFactor);
    // keep enemy on its lane of the curved road
    e.position.x = roadCenterX(e.position.z) + e.userData.laneOffset;
    // spin wheels
    for (const w of e.userData.wheels) w.rotation.x -= move * 0.5;
    if (e.position.z > DESPAWN_Z) {
      scene.remove(e);
      enemies.splice(i, 1);
      state.score += 10; // passed a car
      state.carsPassed++;
      Sound.passCar();
    }
  }

  // --- obstacles ---
  state.obstacleTimer = (state.obstacleTimer || 0) + dt;
  const obstacleInterval = Math.max(2.2, 5 - state.elapsed * 0.02);
  if (state.obstacleTimer >= obstacleInterval) {
    state.obstacleTimer = 0;
    spawnObstacle();
  }
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.position.z += move;
    o.position.x = roadCenterX(o.position.z) + o.userData.laneOffset;
    if (o.position.z > DESPAWN_Z) {
      scene.remove(o);
      obstacles.splice(i, 1);
    }
  }

  // --- collectibles ---
  state.collectibleTimer += dt;
  if (state.collectibleTimer >= state.collectibleInterval) {
    state.collectibleTimer = 0;
    spawnCollectible();
  }

  for (let i = collectibles.length - 1; i >= 0; i--) {
    const c = collectibles[i];
    c.position.z += move;
    c.position.x = roadCenterX(c.position.z) + c.userData.laneOffset;
    c.rotation.y += dt * 2; // spin
    if (c.position.z > DESPAWN_Z) {
      scene.remove(c);
      collectibles.splice(i, 1);
    }
  }

  // player wheels: spin around X (axle direction) so they roll straight,
  // and steer the front wheels around Y to match the lane-change direction
  const steerAngle = THREE.MathUtils.clamp(-state.lateralVel * 0.02, -0.5, 0.5);
  for (const w of player.userData.wheels) w.rotation.x -= move * 0.6;
  for (const p of player.userData.wheelPivots) p.rotation.y = steerAngle;

  // --- score ---
  state.score += state.speed * nitroMul * dt * 0.6;
  if (state.speed * nitroMul > state.topSpeed) state.topSpeed = state.speed * nitroMul;

  // --- level system (every 500 points) ---
  const newLevel = Math.floor(state.score / 500) + 1;
  if (newLevel > state.level) {
    state.level = newLevel;
    levelEl.textContent = state.level;
    Sound.levelUp();
    // Change scene colors based on level
    updateSceneColors(state.level);
  }

  // --- HUD ---
  scoreEl.textContent = Math.floor(state.score);
  speedEl.textContent = Math.floor(state.speed * nitroMul * 2.4); // fake km/h
  timerEl.textContent = formatTime(state.elapsed);
  Sound.updateEngine((state.speed * nitroMul - 15) / (state.maxSpeed * state.nitroBoost - 15));

  // --- day/night cycle ---
  updateDayNight(dt);

  // --- camera follow ---
  camera.position.x = THREE.MathUtils.lerp(camera.position.x, roadCenterX(0) + player.position.x * 0.55, 0.1);
  camera.position.y = 5.2 + Math.sin(state.elapsed * 8) * 0.03 * (state.speed / state.maxSpeed);

  // --- collision & collectibles ---
  if (checkCollisions()) gameOver();
  checkCollectibles();
  checkNearMiss();
  checkOilSlicks();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.running && !state.paused) {
    update(dt);
  } else {
    // idle scene animation on menus
    updateDayNight(dt);
    gridTex.offset.y -= dt * 0.075;
    for (const pole of poles) {
      pole.position.z += dt * 12;
      if (pole.position.z > 20) pole.position.z -= SEGMENT_LENGTH;
    }
    layoutPoles();
    // crash shake
    if (state.shake > 0) {
      state.shake -= dt * 2;
      camera.position.x += (Math.random() - 0.5) * state.shake * 0.8;
      camera.position.y += (Math.random() - 0.5) * state.shake * 0.5;
    }
  }

  renderer.render(scene, camera);
}
animate();

// ---------- Scene color themes per level ----------
const LEVEL_THEMES = [
  { bg: 0x0a0220, fog: 0x0a0220, ambient: 0x334466, neon: 0xff00c8 },
  { bg: 0x021a0a, fog: 0x021a0a, ambient: 0x446633, neon: 0x00ff88 },
  { bg: 0x1a0a02, fog: 0x1a0a02, ambient: 0x664433, neon: 0xff8800 },
  { bg: 0x0a021a, fog: 0x0a021a, ambient: 0x443366, neon: 0x8800ff },
  { bg: 0x1a020a, fog: 0x1a020a, ambient: 0x663344, neon: 0xff0044 },
];

function updateSceneColors(level) {
  const theme = LEVEL_THEMES[(level - 1) % LEVEL_THEMES.length];
  // Level themes tint the night palette; the day/night cycle lerps toward DAY.
  NIGHT.bg.set(theme.bg);
  NIGHT.ambient.set(theme.ambient);
  neonPink.color = new THREE.Color(theme.neon);
}

// ---------- Resize ----------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Car customization UI ----------
const colorPickerEl = document.getElementById('colorPicker');
const glossToggleEl = document.getElementById('glossToggle');

function refreshCustomizationUI() {
  colorPickerEl.querySelectorAll('.color-swatch').forEach((el, i) => {
    el.classList.toggle('selected', i === carColorIdx);
  });
  glossToggleEl.textContent = carGloss === 1 ? '✨ تلميع: مفعّل' : '🎨 تلميع: مطفي';
}

colorPickerEl.querySelectorAll('.color-swatch').forEach((el) => {
  el.addEventListener('click', () => {
    carColorIdx = Number(el.dataset.idx);
    localStorage.setItem('nightRacerCarColor', carColorIdx);
    applyCarCustomization();
    refreshCustomizationUI();
  });
});

glossToggleEl.addEventListener('click', () => {
  carGloss = carGloss === 1 ? 0 : 1;
  localStorage.setItem('nightRacerCarGloss', carGloss);
  applyCarCustomization();
  refreshCustomizationUI();
});

// ---------- Time-of-day mode picker ----------
const timeModePickerEl = document.getElementById('timeModePicker');

function refreshTimeModeUI() {
  timeModePickerEl.querySelectorAll('.time-mode-btn').forEach((el) => {
    el.classList.toggle('active', el.dataset.mode === timeMode);
  });
}

timeModePickerEl.querySelectorAll('.time-mode-btn').forEach((el) => {
  el.addEventListener('click', () => {
    timeMode = el.dataset.mode;
    localStorage.setItem('nightRacerTimeMode', timeMode);
    refreshTimeModeUI();
    updateDayNight(0); // preview the chosen mode on the menu scene
  });
});

refreshTimeModeUI();
refreshCustomizationUI();