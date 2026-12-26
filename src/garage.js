// ============================================================
//  Garage — the car-select studio: spotlit car on a mirror floor
//  Its own scene and camera; postfx.js renders it while the menu is open.
//  The dressing room (dressingRoom.js) shares its reflections and floor.
// ============================================================

import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { CAR_MODELS } from './config.js';
import { renderer } from './scene.js';
import { contactShadow } from './car.js';
import { createRig } from './models.js';

const { damp, clamp, degToRad } = THREE.MathUtils;

export const garageScene = new THREE.Scene();
garageScene.background = new THREE.Color(0x000000);
export const garageCamera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

// ---------- Neutral studio reflections ----------
export const studioEnv = (() => {
  const env = new THREE.Scene();
  const panel = (w, h, d, power, x, y, z) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(power) })
    );
    m.position.set(x, y, z);
    env.add(m);
  };
  env.background = new THREE.Color(0x07080a);
  panel(16, 1, 5, 7, 0, 18, 4);       // overhead softbox
  panel(1, 5, 16, 2.5, 20, 7, 0);     // side strips
  panel(1, 3, 16, 1.6, -20, 8, 0);
  panel(18, 2, 1, 1.4, 0, 9, -20);    // rim behind the car
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.02).texture;
  pmrem.dispose();
  return tex;
})();

// ---------- Lights ----------
const lights = [];
function spot(color, power, x, y, z, angle) {
  const l = new THREE.SpotLight(color, power, 40, angle, 0.8, 1.6);
  l.position.set(x, y, z);
  l.target.position.set(0, 0.4, 0);
  garageScene.add(l, l.target);
  lights.push({ l, power });
}
spot(0xffffff, 62, 1.5, 8, 4.5, 0.5);    // key
spot(0xdfe8ff, 70, -6, 5, -5, 0.5);      // rims
spot(0xffffff, 45, 7, 4, -3, 0.5);
spot(0xffffff, 14, 3, 1.8, 9, 0.5);       // low front fill
garageScene.add(new THREE.HemisphereLight(0xffffff, 0x0a0a0c, 0.35));

// ---------- Mirror floor: pool of light + reflection that fades out ----------
export const createFloor = () => new Reflector(new THREE.PlaneGeometry(40, 40), {
  textureWidth: 1024,
  textureHeight: 1024,
  shader: {
    name: 'GarageFloor',
    uniforms: {
      color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
      power: { value: 1 },
    },
    vertexShader: `
      uniform mat4 textureMatrix;
      varying vec4 vMirror;
      varying vec2 vFloor;
      void main() {
        vMirror = textureMatrix * vec4(position, 1.0);
        vFloor = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float power;
      varying vec4 vMirror;
      varying vec2 vFloor;
      void main() {
        float r = length(vFloor);
        vec2 uv = vMirror.xy / vMirror.w;
        vec3 mirror = vec3(0.0);
        for (int x = -2; x <= 2; x++)
          for (int y = -2; y <= 2; y++)
            mirror += min(texture2D(tDiffuse, uv + vec2(x, y) * 0.0016).rgb, vec3(2.0));
        mirror /= 25.0;
        vec3 col = mirror * 0.24 * smoothstep(6.5, 1.5, r);
        col += vec3(0.05, 0.052, 0.056) * pow(smoothstep(4.6, 0.0, r), 1.4) * power;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  },
});
const floor = createFloor();
floor.rotation.x = -Math.PI / 2;
garageScene.add(floor);

// ---------- Car on display ----------
const HERO_ANGLE = -2.3; // nose toward the camera's lower right
const stand = new THREE.Group();
garageScene.add(stand);
const rigs = new Map(); // model id → Promise<rig>
let rig = null, shadow = null;
let paint = [0xffffff, 0];
let request = 0;
let time = 0, power = 0, slide = 0;

// Drag to look at the car from every side; it stays there a moment before turning back
const REST_DELAY = 2.5; // seconds
let turn = 0, held = false, rest = 0;
export function turnCar(dx) { turn += dx * 0.011; }
export function holdCar(on) { held = on; rest = REST_DELAY; }

export function setGaragePaint(hex, gloss) {
  paint = [hex, gloss];
  rig?.setPaint(hex, gloss);
}

// Cars stay loaded once built (and their shaders with them), so switching is instant
function loadRig(def) {
  if (!rigs.has(def.id)) {
    const promise = createRig(def, studioEnv);
    promise.catch(() => rigs.delete(def.id)); // allow a retry later
    rigs.set(def.id, promise);
  }
  return rigs.get(def.id);
}

// While loading: every car stands in the garage until it has been drawn once behind the intro
export async function parkCar(def) {
  const { chassis, running } = await loadRig(def);
  stand.add(chassis, running);
}
export function clearGarage() {
  for (const o of [...stand.children]) if (![rig?.chassis, rig?.running, shadow].includes(o)) stand.remove(o);
}

// dir: which side the new car rolls in from (-1 / 0 / 1)
export async function showCar(idx, dir = 0) {
  const id = ++request;
  const def = CAR_MODELS[idx];
  let next;
  try {
    next = await loadRig(def);
  } catch (err) {
    console.warn(`تعذر تحميل موديل السيارة ${def.id}`, err);
  }
  if (id !== request) return; // a newer choice won
  if (rig) stand.remove(rig.chassis, rig.running);
  shadow?.removeFromParent();
  rig = next ?? null;
  power = 0; // the lights come up on every new car
  slide = dir * 2.5;
  turn = 0;
  if (!rig) return;
  rig.setPaint(...paint);
  stand.scale.setScalar(def.showroom ?? 1);
  shadow = contactShadow(def.width ?? 1.8, def.length);
  stand.add(rig.chassis, rig.running, shadow);
}

// Turn the lights on again, for the moment the intro ends
export function raiseLights() { power = 0; }

export function updateGarage(dt) {
  time += dt;
  if (rig) power = damp(power, 1, 3.5, dt);
  const prev = slide;
  slide = damp(slide, 0, 5, dt);
  stand.position.x = slide;
  if (!held) rest = Math.max(0, rest - dt);
  if (!held && rest === 0) { // back to the best side, the short way round
    turn = damp(turn, Math.round(turn / (Math.PI * 2)) * Math.PI * 2, 1.1, dt);
  }
  stand.rotation.y = HERO_ANGLE + Math.sin(time * 0.35) * 0.28 + turn;
  if (rig) {
    for (const w of rig.wheels) w.rotation.x -= Math.abs(prev - slide) * 2;
    for (const p of rig.pivots) p.rotation.y = -0.3;
  }
  for (const { l, power: full } of lights) l.intensity = full * power;
  floor.material.uniforms.power.value = power;

  // frame the car beside the controls (wide) or above them (portrait)
  const w = window.innerWidth, h = window.innerHeight;
  const aspect = w / h;
  const wide = aspect > 1;
  let dist = 9.2 * clamp((wide ? 1.7 : 0.98) / aspect, 1, 2.6);
  if (!wide && rig?.def.bike) dist *= 1.2; // a rider is taller than a car: keep clear of the title
  const elevation = degToRad(17);
  garageCamera.position.set(0, 0.5 + Math.sin(elevation) * dist, Math.cos(elevation) * dist);
  garageCamera.lookAt(0, 0.5, 0);
  garageCamera.aspect = aspect;
  garageCamera.setViewOffset(w, h, wide ? -w * 0.22 : 0, wide ? -h * 0.06 : h * 0.2, w, h);
  garageCamera.updateProjectionMatrix();
}
