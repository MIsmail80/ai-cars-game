// ============================================================
//  Scene — renderer, camera, lights, sky, ground, and backdrop
// ============================================================

import * as THREE from 'three';
import { roadState, roadMat, trimMat, bendPoint } from './road.js';
import { track, trackWorld } from './tracks.js';

// ---------- Renderer ----------
export const canvas = document.getElementById('game');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);

// ---------- Graphics card ----------
// Windows browsers ignore powerPreference on two-GPU laptops, and a page cannot
// switch cards itself: play.bat does it, and the settings panel shows the result.
export const gpuName = (() => {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const raw = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  // "ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU (0x28E1) Direct3D11 ..." → the card alone
  const card = raw.match(/^ANGLE \([^,]+, (.+)$/)?.[1] ?? raw;
  return card.replace(/ \(0x.*| Direct3D.*/, '').replace(/\((R|TM)\)/g, '');
})();
export const integratedGpu = navigator.userAgent.includes('Windows') && /Intel(?!.*Arc)|Radeon.*Graphics/.test(gpuName);

renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

export const scene = new THREE.Scene();
const DEFAULT_FOG = [70, 300];
scene.fog = new THREE.Fog(0x3a0f5c, ...DEFAULT_FOG);

export const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.1, 900);
camera.position.set(4, 2.4, 7);

// ---------- Glow registry ----------
// Neon materials dim during the day; daynight.js drives every registered one.
export const glowMats = [];
export function registerGlow(mat, night, day) {
  glowMats.push({ mat, night, day, base: mat.isMeshBasicMaterial ? mat.color.clone() : null });
  return mat;
}
registerGlow(roadMat, 0.95, 0.12);
registerGlow(trimMat, 2.2, 0.8);

// ---------- Lights ----------
export const ambientLight = new THREE.HemisphereLight(0x5a62a8, 0x2a1040, 1.6);
scene.add(ambientLight);

export const moonLight = new THREE.DirectionalLight(0x8899ff, 1.4);
const LIGHT_FROM = new THREE.Vector3(-26, 50, -18);
moonLight.position.copy(LIGHT_FROM);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(2048, 2048);
moonLight.shadow.bias = -0.0006;
moonLight.shadow.normalBias = 0.03;
Object.assign(moonLight.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 190 });
scene.add(moonLight, moonLight.target);

// ---------- Environment map (car paint reflections) ----------
export const envMap = (() => {
  const env = new THREE.Scene();
  const add = (geo, color, boost, x, y, z) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(boost), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    env.add(m);
  };
  add(new THREE.SphereGeometry(50, 16, 12), 0x1a1438, 1, 0, 0, 0);
  add(new THREE.BoxGeometry(100, 6, 2), 0xff4fb0, 2.2, 0, 4, -40);   // horizon glow
  add(new THREE.BoxGeometry(2, 5, 90), 0x35e8ff, 2, -35, 14, 0);     // side strips
  add(new THREE.BoxGeometry(2, 5, 90), 0xb070ff, 2, 35, 14, 0);
  add(new THREE.BoxGeometry(26, 1, 60), 0xffffff, 3, 0, 38, 0);      // overhead softbox
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.03).texture;
  pmrem.dispose();
  return tex;
})();

// ---------- Sky dome ----------
export const skyUniforms = {
  top: { value: new THREE.Color(0x07021a) },
  horizon: { value: new THREE.Color(0x3a0f5c) },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(600, 24, 16),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 horizon;
      varying vec3 vDir;
      void main() {
        float h = clamp(normalize(vDir).y * 2.4, 0.0, 1.0);
        gl_FragColor = vec4(mix(horizon, top, pow(h, 0.55)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
);
sky.renderOrder = -10;
sky.frustumCulled = false;
scene.add(sky);

// ---------- Ground (neon grid) ----------
const GRID = 13; // world units per grid cell
const GROUND_W = 910, GROUND_L = 910;

function makeGridTexture(lines) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = lines ? '#000' : '#141026';
  g.fillRect(0, 0, 256, 256);
  if (lines) {
    g.strokeStyle = 'rgba(255, 0, 200, 0.8)';
    g.lineWidth = 4;
    g.strokeRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(0, 200, 255, 0.22)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(128, 0); g.lineTo(128, 256);
    g.moveTo(0, 128); g.lineTo(256, 128);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(GROUND_W / GRID, GROUND_L / GRID);
  tex.anisotropy = 16;
  return tex;
}
export const gridTex = makeGridTexture(true);

export const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(GROUND_W, GROUND_L),
  new THREE.MeshStandardMaterial({ color: 0x141026, emissive: 0xffffff, emissiveMap: gridTex, roughness: 0.95 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.z = -GROUND_L / 2 + 100;
ground.receiveShadow = true;
const neonWorld = trackWorld('neon');
neonWorld.add(ground);
scene.add(neonWorld);
registerGlow(ground.material, 0.75, 0.05);

// ---------- Backdrop (sun, stars, mountains) — follows the camera ----------
const backdrop = new THREE.Group();
neonWorld.add(backdrop);

export const sun = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#ffe06a');
  grad.addColorStop(0.5, '#ff6a3d');
  grad.addColorStop(1, '#ff00a8');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(256, 256, 250, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 7; i++) g.fillRect(0, 270 + i * 33, 512, 5 + i * 2.5);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(150, 150),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, depthWrite: false })
  );
})();
sun.material.color.setScalar(1.35);
sun.position.set(0, 52, -520);
backdrop.add(sun);

export const stars = (() => {
  const positions = [];
  for (let i = 0; i < 900; i++) {
    const az = (Math.random() - 0.5) * Math.PI * 2;
    const el = 0.08 + Math.random() * 1.2;
    positions.push(Math.sin(az) * Math.cos(el) * 560, Math.sin(el) * 560, -Math.cos(az) * Math.cos(el) * 560);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xdfe6ff, size: 1.7, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false,
  }));
})();
scene.add(stars); // on every track: in the room they are the glowing ones on the ceiling

export const mountainMat = new THREE.MeshBasicMaterial({ color: 0x12062a, fog: false });
export const ridgeMat = new THREE.LineBasicMaterial({ color: 0xff00c8, fog: false, transparent: true, opacity: 0.5 });
for (let i = 0; i < 22; i++) {
  const side = i % 2 ? 1 : -1;
  const h = 28 + Math.random() * 55;
  const geo = new THREE.ConeGeometry(45 + Math.random() * 55, h, 5, 2);
  const m = new THREE.Mesh(geo, mountainMat);
  m.position.set(side * (95 + Math.random() * 330), h / 2 - 3, -400 - Math.random() * 70);
  m.rotation.y = Math.random() * 3;
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), ridgeMat));
  backdrop.add(m);
}

export function updateBackdrop() {
  backdrop.position.x = stars.position.x = camera.position.x * 0.92; // slight parallax
  sky.position.copy(camera.position);
  [scene.fog.near, scene.fog.far] = track.fog ?? DEFAULT_FOG;
  // on a 3D path the car really travels: the shadows and stars go with it
  if (track.path) stars.position.copy(camera.position);
  else stars.position.y = stars.position.z = 0;
  stars.scale.setScalar(track.path ? 1.5 : 1); // behind the walls of the room
  bendPoint(moonLight.target.position.set(0, 0, 0));
  moonLight.position.copy(moonLight.target.position).add(LIGHT_FROM);
  // plane v grows toward -Z, so a growing offset scrolls the grid toward the camera
  gridTex.offset.y = (roadState.distance / GRID) % 1;
}
