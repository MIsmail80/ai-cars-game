// ============================================================
//  Scene — renderer, camera, lights, ground, sun, stars, mountains, poles
// ============================================================

import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as THREE from 'three';
import { ROAD_WIDTH, SEGMENT_LENGTH, POLE_SPACING } from './config.js';
import { road, roadCenterX, elevation } from './road.js';

// ---------- Renderer ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext();
const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
const gpu = debugInfo && gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
if (gpu) {
  const label = document.getElementById('gpuName');
  label.title = gpu;
  label.textContent = gpu.replace(/^ANGLE [(][^,]+, /, '').split(/ [(]0x| Direct3D|, D3D/)[0];
}
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// ---------- Scene ----------
const scene = new THREE.Scene();
const studio = new RoomEnvironment();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(studio, .05).texture;
pmrem.dispose();
studio.dispose();
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const quality = document.getElementById('quality');
quality.selectedIndex = Number(localStorage.getItem('nrQuality') ?? 3);
let scale = 1, elapsed = 0, frames = 0;
function applyQuality() {
  const i = quality.selectedIndex;
  renderer.shadowMap.enabled = i > 0;
  const autoRatio = Math.min(devicePixelRatio, 2, Math.sqrt(3700000 / (innerWidth * innerHeight)));
  renderer.setPixelRatio(i === 3 ? autoRatio * scale : Math.min(devicePixelRatio,[1,1.5,2][i]));
}
quality.onchange = () => {
  localStorage.setItem('nrQuality', quality.selectedIndex);
  scale = 1;
  elapsed = frames = 0;
  applyQuality();
};
applyQuality();
window.addEventListener('resize', applyQuality);

// Allow headroom between thresholds so the resolution stays stable near 60 fps.
export function adaptResolution(dt) {
  if (quality.selectedIndex !== 3 || document.hidden) return;
  elapsed += dt;
  frames++;
  if (elapsed < 2) return;
  const fps = frames / elapsed;
  elapsed = frames = 0;
  const next = THREE.MathUtils.clamp(scale + (fps < 49 ? -.1 : fps > 58 ? .05 : 0), .7, 1);
  if (Math.abs(next-scale) > .001) {
    scale = next;
    applyQuality();
  }
}
scene.background = new THREE.Color(0x0a0220);
scene.fog = new THREE.Fog(0x0a0220, 60, 240);

// ---------- Camera ----------
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 500);
camera.position.set(0, 5.2, 11);
camera.lookAt(0, 1.2, -20);

// ---------- Lights ----------
const ambientLight = new THREE.AmbientLight(0x334466, 1.2);
scene.add(ambientLight);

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

export const gridTex = makeGridTexture();

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(600, SEGMENT_LENGTH * 2),
  new THREE.MeshStandardMaterial({ map: gridTex, envMapIntensity: .12, roughness: 0.9 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.z = -SEGMENT_LENGTH + 80;
ground.receiveShadow = true;
scene.add(ground);

// Add road to scene
scene.add(road);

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

export const sun = new THREE.Mesh(
  new THREE.PlaneGeometry(90, 90),
  new THREE.MeshBasicMaterial({ map: makeSunTexture(), transparent: true, fog: false })
);
sun.position.set(0, 38, -380);
scene.add(sun);

// ---------- Stars ----------
export const stars = (() => {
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
  const pts = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xffffff, size: 1.4, sizeAttenuation: true, fog: false, transparent: true, opacity: 1
  }));
  scene.add(pts);
  return pts;
})();

// ---------- Mountains ----------
export const mountainMat = new THREE.MeshBasicMaterial({ color: 0x1a0b3a, fog: false });
(function addMountains() {
  for (let i = 0; i < 14; i++) {
    const h = 25 + Math.random() * 45;
    const w = 40 + Math.random() * 60;
    const m = new THREE.Mesh(new THREE.ConeGeometry(w, h, 4), mountainMat);
    const side = i % 2 === 0 ? -1 : 1;
    m.position.set(side * (90 + Math.random() * 120), h / 2 - 2, -300 - Math.random() * 80);
    m.rotation.y = Math.random();
    scene.add(m);
  }
})();

// ---------- Roadside neon poles ----------
export const poles = [];
(function addPoles() {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x222233, emissive: 0x00fff0, emissiveIntensity: 0.6 });
  for (let z = 0; z > -SEGMENT_LENGTH; z -= POLE_SPACING) {
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 0.3), poleMat);
      pole.position.set(side * (ROAD_WIDTH / 2 + 2.5), 3, z);
      pole.userData.side = side;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.8,.12,.2),poleMat);
      arm.position.set(-side*1.3,3,0);
      arm.rotation.z = -side*.15;
      pole.add(arm);
      scene.add(pole);
      poles.push(pole);
    }
  }
})();

export function layoutPoles() {
  for (const pole of poles) {
    const side = pole.userData.side;
    pole.position.y = 3 + elevation(pole.position.z);
    pole.position.x = roadCenterX(pole.position.z) + side * (ROAD_WIDTH / 2 + 2.5);
  }
}

// ---------- Exports ----------
export { canvas, renderer, scene, camera, ambientLight, moonLight, neonPink, ground };
// Spawned objects own their meshes, with some materials shared within one object.
export function retire(group) {
  scene.remove(group);
  const resources = new Set();
  group.traverse(node => {
    if (node.isMesh) {
      resources.add(node.geometry);
      resources.add(node.material);
    }
  });
  resources.forEach(item => item.dispose());
}
