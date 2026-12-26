// ============================================================
//  Race — first to the finish line: two players here, or friends online
// ============================================================

import * as THREE from 'three';
import { LANES, RACE_LENGTH, HEALTH_MAX } from './config.js';
import { scene } from './scene.js';
import { state } from './state.js';
import { useSeat, seatState } from './seats.js';
import { game } from './views.js';
import { track } from './tracks.js';
import { roadCenterX, roadHeading, roadPitch, roadY, layOnTrack } from './road.js';
import { cars, carChoice } from './player.js';
import { cancelSteer } from './input.js';
import { driverOf } from './characters.js';
import { rivals, me } from './net.js';
import { Sound } from '../sound.js';
import { t } from './i18n.js';

export const race = {
  length: RACE_LENGTH,
  times: [],      // finishing time of each seat
  told: [],       // seats that have seen how they did
  endTimer: null, // seconds until the results, once somebody has won
};

export function resetRace() {
  race.times = [];
  race.told = [];
  race.endTimer = null;
  race.length = RACE_LENGTH;
  // on a circuit the line stands on the next straight
  while (track.path && track.path.piece(race.length).type !== 'straight') race.length += 5;
  gate.visible = true;
}
export function clearRace() { gate.visible = false; }

// ---------- Finish line ----------
const gate = (() => {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 128;
  const g = c.getContext('2d');
  for (let x = 0; x < 32; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#0c0d12' : '#f4f5f6'; g.fillRect(x * 32, y * 32, 32, 32); }
  const ground = new THREE.CanvasTexture(c);
  const d = document.createElement('canvas');
  d.width = 1024; d.height = 128;
  const s = d.getContext('2d');
  s.drawImage(c, 0, 0);
  s.fillStyle = '#0c0d12';
  s.fillRect(300, 0, 424, 128);
  s.fillStyle = '#fff';
  s.font = 'italic 900 104px "Arial Black", sans-serif';
  s.textAlign = 'center';
  s.textBaseline = 'middle';
  s.fillText('FINISH', 512, 70);
  const sign = new THREE.CanvasTexture(d);
  for (const tex of [ground, sign]) { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; }

  const group = new THREE.Group();
  const line = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ground }));
  line.position.y = 0.07;
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(16, 2), new THREE.MeshBasicMaterial({ map: sign, side: THREE.DoubleSide }));
  banner.position.y = 7;
  group.add(line, banner);
  const post = new THREE.MeshStandardMaterial({ color: 0xd8dbe2, roughness: 0.4 });
  for (const x of [-8, 8]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 8, 12), post);
    m.position.set(x, 4, 0);
    group.add(m);
  }
  group.visible = false;
  scene.add(group);
  return group;
})();

export function placeGate() {
  const z = state.distance - race.length;
  gate.position.set(roadCenterX(z), roadY(z), z);
  gate.rotation.set(roadPitch(z), roadHeading(z), 0);
  layOnTrack(gate);
}

// ---------- Standings ----------
// Everybody in the race, best first
export function standings() {
  const list = Array.from({ length: game.seats }, (_, i) => {
    const s = seatState(i), choice = carChoice(i), { driver, outfit } = driverOf(i);
    const name = t(`driver_${driver.id}`);
    return {
      seat: i, me: true, distance: s.distance, time: race.times[i], color: choice.color, driver: driver.index, outfit,
      name: game.mode === 'local' ? `${t('playerN', { n: i + 1 })} · ${name}` : me.name || name,
    };
  });
  for (const r of rivals.values()) {
    list.push({ me: false, distance: r.distance, time: r.time, gone: r.gone, color: r.profile.color, driver: r.profile.driver, outfit: r.profile.outfit, name: r.name });
  }
  return list.sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity) || b.distance - a.distance);
}

// ---------- A wreck costs time, not the race ----------
export function recover() {
  const car = cars();
  car.spin = car.spinVel = 0;
  Object.assign(state, { crashing: false, health: HEALTH_MAX, speed: 22, stunTimer: 0, lateralVel: 0, safe: 2 });
  const near = LANES.map(x => Math.abs(x - state.laneX));
  state.targetLane = near.indexOf(Math.min(...near));
}

// ---------- The two cars here touch ----------
export function bumpEachOther() {
  const a = seatState(0), b = seatState(1);
  if (a.crashing || b.crashing || a.safe > 0 || b.safe > 0) return;
  const gap = a.distance - b.distance, dx = a.laneX - b.laneX;
  const width = a.box.halfW + b.box.halfW, length = a.box.halfL + b.box.halfL;
  const overX = width - Math.abs(dx), overZ = length - Math.abs(gap);
  if (overX <= 0 || overZ <= 0) return;

  if (overX < overZ) { // side by side: both bounce off, whoever steered into the other gives way
    const side = Math.sign(dx) || 1;
    const impact = Math.abs(a.lateralVel - b.lateralVel);
    a.laneX += side * overX / 2;
    b.laneX -= side * overX / 2;
    const steering = s => Math.abs(LANES[s.targetLane] - s.laneX);
    const mover = steering(a) >= steering(b) ? 0 : 1;
    const s = seatState(mover), other = seatState(1 - mover), away = mover ? -side : side;
    const free = LANES.map((_, i) => i).filter(i => (LANES[i] - other.laneX) * away >= width);
    if (free.length && !free.includes(s.targetLane)) s.targetLane = away > 0 ? free[0] : free[free.length - 1];
    cancelSteer(mover);
    a.lateralVel = side * 6;
    b.lateralVel = -side * 6;
    if (impact > 3) Sound.bump(0.5);
    return;
  }
  // nose to tail: the one in front gets a push
  const front = gap > 0 ? 0 : 1, f = seatState(front), r = seatState(1 - front);
  const closing = r.speed * r.nitroMul - f.speed * f.nitroMul;
  if (closing > 4) Sound.bump(0.6);
  f.speed = Math.min(state.maxSpeed, f.speed + Math.max(0, closing) * 0.4);
  r.speed = Math.min(r.speed, f.speed * 0.95);
  r.nitroMul = Math.min(r.nitroMul, f.nitroMul);
  useSeat(front); // the world must not be in the frame of the car that is moved
  r.distance = f.distance - length;
}
