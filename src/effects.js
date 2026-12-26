// ============================================================
//  Effects — fixed-size particle pools, nitro flames, speed lines (a set per player)
// ============================================================

import * as THREE from 'three';
import { scene } from './scene.js';
import { cars, player } from './player.js';
import { state } from './state.js';
import { seat, perSeat, seatState } from './seats.js';
import { game, viewRect } from './views.js';
import { HEALTH_MAX } from './config.js';
import { roadState, layOnTrack } from './road.js';
import { track } from './tracks.js';

const { clamp, smoothstep } = THREE.MathUtils;
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- Particle pool ----------
class Particles {
  constructor(max, blending) {
    this.max = max;
    this.next = 0;
    this.p = Array.from({ length: max }, () => ({ life: 0 }));
    this.geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(max * 4), 4);
    this.size = new THREE.BufferAttribute(new Float32Array(max), 1);
    this.geo.setAttribute('position', this.pos);
    this.geo.setAttribute('pColor', this.col);
    this.geo.setAttribute('pSize', this.size);
    this.height = { value: 720 };
    const points = new THREE.Points(this.geo, new THREE.ShaderMaterial({
      uniforms: { height: this.height },
      transparent: true, depthWrite: false, blending,
      vertexShader: `
        attribute vec4 pColor; attribute float pSize;
        uniform float height;
        varying vec4 vColor;
        void main() {
          vColor = pColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = pSize * height * 0.5 * projectionMatrix[1][1] / max(0.1, -mv.z);
        }`,
      fragmentShader: `
        varying vec4 vColor;
        void main() {
          float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
          gl_FragColor = vec4(vColor.rgb, vColor.a * a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    points.frustumCulled = false;
    points.renderOrder = 5;
    this.points = points;
    scene.add(points);
  }

  emit(o) {
    const p = this.p[this.next];
    this.next = (this.next + 1) % this.max;
    Object.assign(p, { grow: 0, drag: 0, gravity: 0, alpha: 1 }, o);
    p.maxLife = p.life;
  }

  // `move` scrolls particles with the world
  update(dt, move) {
    for (let i = 0; i < this.max; i++) {
      const p = this.p[i];
      if (p.life > 0) {
        p.life -= dt;
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vy = p.vy * k - p.gravity * dt;
        p.vz *= k;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt + move;
        if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.35; }
        p.size += p.grow * dt;
      }
      this.size.array[i] = p.life > 0 ? p.size : 0;
      if (p.life > 0) {
        this.pos.setXYZ(i, p.x, p.y, p.z);
        this.col.setXYZW(i, p.r, p.g, p.b, p.alpha * clamp(p.life / p.maxLife, 0, 1));
      }
    }
    this.pos.needsUpdate = this.col.needsUpdate = this.size.needsUpdate = true;
  }

  clear() { for (const p of this.p) p.life = 0; }
}

// Each player's particles live in the frame of their own car
const sets = perSeat((i) => ({
  glow: new Particles(420, THREE.AdditiveBlending),
  smoke: new Particles(160, THREE.NormalBlending),
  flames: makeFlames(cars(i).body),
  emitAcc: 0,
}));

const _c = new THREE.Color();
function burst(kind, n, x, y, z, hex, boost, opts) {
  const pool = sets()[kind];
  _c.set(hex).multiplyScalar(boost);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = rand(...opts.speed);
    pool.emit({
      x: x + rand(-0.3, 0.3), y: y + rand(-0.2, 0.2), z: z + rand(-0.3, 0.3),
      vx: Math.cos(a) * s, vy: rand(...opts.up), vz: Math.sin(a) * s + (opts.forward || 0),
      r: _c.r, g: _c.g, b: _c.b,
      size: rand(...opts.size), life: rand(...opts.life),
      drag: opts.drag || 0, gravity: opts.gravity || 0, grow: opts.grow || 0, alpha: opts.alpha || 1,
    });
  }
}

// ---------- One-shot effects ----------
export function crashBurst(x, y, z) {
  burst('glow', 110, x, y, z, 0xffb347, 3, { speed: [3, 16], up: [2, 11], size: [0.08, 0.24], life: [0.4, 1.1], gravity: 18, forward: -state.speed * 0.8 });
  burst('glow', 14, x, y, z, 0xff5a1e, 2, { speed: [1, 5], up: [1, 4], size: [0.8, 1.8], life: [0.2, 0.4], grow: 4, forward: -state.speed, alpha: 0.6 });
  burst('smoke', 22, x, y, z, 0x6a6a78, 1, { speed: [2, 9], up: [1, 6], size: [0.6, 1.4], life: [0.5, 1.2], grow: 2.2, drag: 1.5, forward: -state.speed, alpha: 0.16 });
}

// Sparks where two cars touch
export function scrapeBurst(x, y, z) {
  burst('glow', 46, x, y, z, 0xffc46b, 3, { speed: [2, 10], up: [1, 6], size: [0.05, 0.16], life: [0.25, 0.7], gravity: 16, forward: -state.speed * 0.5 });
}

export function collectBurst(x, y, z, hex) {
  burst('glow', 18, x, y, z, hex, 1.3, { speed: [4, 9], up: [1, 8], size: [0.07, 0.2], life: [0.3, 0.65], gravity: 8, forward: -state.speed * 0.8 });
}

// ---------- Nitro flames ----------
const flameMat = new THREE.MeshBasicMaterial({
  color: new THREE.Color(0x39b8ff).multiplyScalar(2.6), transparent: true, opacity: 0.85,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const coreMat = flameMat.clone();
coreMat.color.set(0xffffff).multiplyScalar(2.4);
const EXHAUST = { x: 0.42, y: 0.34, z: 2.2, scale: 1 };
export const exhaustOf = car => car.def.exhaust ?? EXHAUST;
export const makeFlames = body => [-1, 1].map((side) => {
  const g = new THREE.Group();
  const geo = new THREE.ConeGeometry(0.17, 1.7, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.85);
  const core = new THREE.Mesh(geo, coreMat);
  core.scale.set(0.5, 0.5, 0.55);
  g.add(new THREE.Mesh(geo, flameMat), core);
  g.userData.side = side;
  g.visible = false;
  body.add(g);
  return g;
});

export function setFlames(flames, car, boost) {
  const { x, y, z, scale } = exhaustOf(car);
  for (const f of flames) {
    f.position.set(x * f.userData.side, y, z);
    f.visible = boost > 0.04;
    f.scale.set(0.8 + boost * 0.5, 0.8 + boost * 0.5, boost * rand(0.75, 1.25) + 0.01).multiplyScalar(scale);
  }
}

// ---------- Speed lines ----------
const LINES = 90;
const linePos = new Float32Array(LINES * 6);
const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3).setUsage(THREE.DynamicDrawUsage));
const lineMat = new THREE.LineBasicMaterial({
  color: 0xa8e8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
});
const lines = new THREE.LineSegments(lineGeo, lineMat);
lines.frustumCulled = false;
scene.add(lines);
const streaks = Array.from({ length: LINES }, () => {
  const a = rand(-0.1, Math.PI + 0.1), r = rand(8.5, 20);
  return { x: Math.cos(a) * r, y: 0.8 + Math.abs(Math.sin(a)) * r * 0.75, z: rand(-140, 10), len: rand(3, 8) };
});

export function updateSpeedLines(dt) {
  const driving = state.running && state.countdown <= 0 && !state.crashing;
  const speed = driving ? state.speed * state.nitroMul : 0, move = speed * dt;
  lineMat.opacity = smoothstep(speed, 68, 125) * 0.5;
  lines.visible = lineMat.opacity > 0.01;
  if (track.path && track.path.piece(roadState.distance).type !== 'straight') lines.visible = false; // straight lines only fit a straight road
  if (!lines.visible) return;
  streaks.forEach((s, i) => {
    s.z += move * 1.5;
    if (s.z > 12) s.z -= 150;
    const x = player.position.x * 0.6 + s.x;
    linePos.set([x, s.y, s.z, x, s.y, s.z - s.len * (0.6 + speed / 90)], i * 6);
  });
  lineGeo.attributes.position.needsUpdate = true;
  lines.position.y = player.position.y;
  layOnTrack(lines);
}

// ---------- Continuous effects ----------
const STEP = 1 / 60; // emission rate is independent of the frame rate

function emitContinuous(speed, { glow, smoke }) {
  const px = player.position.x;
  if (state.nitroActive) {
    const { x: ex, y, z, scale } = exhaustOf(cars());
    for (const x of [-ex, ex]) {
      glow.emit({
        x: px + x + rand(-0.08, 0.08), y: y + 0.02, z: z + 0.8 * scale, vx: rand(-0.6, 0.6), vy: rand(0, 0.8), vz: 6 - speed * 0.75,
        r: 0.5, g: 1.2, b: 3, size: rand(0.12, 0.3) * scale, life: rand(0.05, 0.14), alpha: 0.7,
      });
    }
  }
  // a badly damaged car trails smoke from the bonnet
  if (state.health <= HEALTH_MAX * 0.3 && Math.random() < 0.4) {
    smoke.emit({
      x: px + rand(-0.47, 0.47) * state.box.halfW, y: 0.95, z: -0.65 * state.box.halfL, vx: rand(-0.5, 0.5), vy: rand(1.2, 2.4), vz: -speed * 0.75,
      r: 0.2, g: 0.2, b: 0.23, size: rand(0.4, 0.7), grow: 1.6, life: rand(0.4, 0.8), alpha: 0.3,
    });
  }
  const skidding = state.braking && state.speed > 24;
  if (!skidding && state.oilTimer <= 0 && !(state.crashing && state.speed > 6)) return;
  const tyre = state.box.halfW - 0.05;
  for (const x of [-tyre, tyre]) {
    if (Math.random() < 0.45) continue;
    smoke.emit({
      x: px + x, y: 0.25, z: 0.75 * state.box.halfL, vx: rand(-1, 1), vy: rand(0.4, 1.4), vz: -speed * 0.55,
      r: 0.42, g: 0.42, b: 0.5, size: rand(0.5, 0.9), grow: 2.4, life: rand(0.35, 0.8), alpha: 0.22,
    });
  }
}

export function updateEffects(dt, move) {
  const set = sets();
  const speed = state.speed * state.nitroMul;
  const driving = state.running && state.countdown <= 0;
  setFlames(set.flames, cars(), driving ? clamp((state.nitroMul - 1) / (state.nitroBoost - 1), 0, 1) : 0);

  set.emitAcc += dt;
  while (set.emitAcc > STEP) {
    set.emitAcc -= STEP;
    if (driving) emitContinuous(speed, set);
  }
  set.glow.update(dt, move);
  set.smoke.update(dt, move);
}

// Put every player's particles where their car is in the view being drawn
export function placeEffects(height) {
  for (let i = 0; i < game.seats; i++) {
    const { glow, smoke } = sets(i);
    for (const { points, height: h } of [glow, smoke]) {
      h.value = height * viewRect(seat).h / window.innerHeight;
      // heights are relative to the road under the car
      points.position.set(0, cars(i).group.position.y, state.distance - seatState(i).distance);
      layOnTrack(points);
    }
  }
}

export function clearEffects() {
  for (let i = 0; i < game.seats; i++) {
    sets(i).glow.clear();
    sets(i).smoke.clear();
  }
}
