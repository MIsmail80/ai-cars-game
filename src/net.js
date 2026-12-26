// ============================================================
//  Net — the online race: rooms, the players in them, and where their cars are
//  Talks to rooms.js on the server. Every player has traffic of their own; what
//  is shared is the track, the start, and the cars of the others.
// ============================================================

import * as THREE from 'three';
import { CAR_COLORS, CAR_MODELS, ONLINE_URL } from './config.js';
import { CHARACTERS } from './characters.js';
import { state } from './state.js';
import { Car } from './player.js';
import { makeFlames, setFlames } from './effects.js';
import { layOnTrack } from './road.js';

const { damp, clamp } = THREE.MathUtils;

export const me = { name: localStorage.getItem('nightRacerName') ?? '' };
export function setName(name) {
  me.name = name.trim().slice(0, 14);
  localStorage.setItem('nightRacerName', me.name);
}

export const room = { code: null, you: null, host: null, track: 0, racing: false, players: [] };
export const rivals = new Map(); // id → the others in the running race

let socket = null;
let on = () => {}; // (event, data) — room | error | start | finish | closed
export function onNet(fn) { on = fn; }

const send = message => socket?.readyState === WebSocket.OPEN && socket.send(JSON.stringify(message));

// ---------- Connection ----------
function connect() {
  return new Promise((resolve, reject) => {
    const ws = socket = new WebSocket(ONLINE_URL ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    const timer = setTimeout(() => ws.close(), 8000);
    ws.onopen = () => { clearTimeout(timer); resolve(); };
    ws.onmessage = e => ws === socket && receive(JSON.parse(e.data));
    ws.onclose = () => {
      clearTimeout(timer);
      reject(new Error('closed'));
      if (ws !== socket) return; // left on purpose
      socket = null;
      const was = room.code;
      room.code = null;
      if (was) on('closed');
    };
  });
}

// profile: the car and the driver the others will see
export async function enterRoom(code, profile) {
  leaveRoom();
  try {
    await connect();
  } catch {
    on('error', 'offline');
    return;
  }
  send(code ? { type: 'join', code, name: me.name, profile } : { type: 'create', name: me.name, profile });
}

export function leaveRoom() {
  const ws = socket;
  socket = null;
  room.code = null;
  room.players = [];
  ws?.close();
  clearRivals();
}

export const sendTrack = idx => send({ type: 'track', track: idx });
export const sendStart = () => send({ type: 'start' });
export const sendFinish = time => send({ type: 'finish', time });

const round = v => Math.round(v * 100) / 100;
let sentAt = 0;
export function sendPosition() {
  const now = performance.now();
  if (now - sentAt < 60) return;
  sentAt = now;
  send({ type: 's', s: [round(state.distance), round(state.laneX), round(state.speed * state.nitroMul), round(state.lateralVel), +state.nitroActive, +state.braking, +state.crashing] });
}

function receive(m) {
  if (m.type === 's') {
    const r = rivals.get(m.id);
    if (r) Object.assign(r, { last: m.s, age: 0 });
  } else if (m.type === 'room') {
    Object.assign(room, m);
    for (const [id, r] of rivals) if (!room.players.some(p => p.id === id)) { r.gone = true; r.car.group.visible = false; }
    on('room');
  } else if (m.type === 'start') {
    makeRivals();
    on('start', m);
  } else if (m.type === 'finish') {
    const r = rivals.get(m.id);
    if (r) r.time = m.time;
    on('finish');
  } else if (m.type === 'error') {
    leaveRoom();
    on('error', m.reason);
  }
}

// ---------- The others' cars ----------
function nameTag(name) {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 80;
  const g = c.getContext('2d');
  g.font = 'italic 800 46px "Segoe UI", sans-serif';
  const w = Math.min(370, g.measureText(name).width + 56);
  g.fillStyle = 'rgba(8, 9, 12, 0.72)';
  g.beginPath();
  g.moveTo(192 - w / 2 + 14, 4); g.lineTo(192 + w / 2, 4); g.lineTo(192 + w / 2 - 14, 76); g.lineTo(192 - w / 2, 76);
  g.fill();
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name, 192, 42, 330);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  sprite.scale.set(3.6, 0.75, 1);
  sprite.position.y = 2.7;
  return sprite;
}

// Values from the network: anything outside the lists falls back to the first entry
const known = ({ car, color, gloss, driver, outfit } = {}) => {
  const d = CHARACTERS[driver] ? driver : 0;
  return {
    car: CAR_MODELS[car] ? car : 0, color: color in CAR_COLORS ? color : 0, gloss: gloss ? 1 : 0,
    driver: d, outfit: CHARACTERS[d].outfits[outfit] ? outfit : 0,
  };
};
export const profileOf = player => known(player.profile);

function makeRivals() {
  clearRivals();
  for (const p of room.players) {
    if (p.id === room.you) continue;
    const profile = known(p.profile), car = new Car();
    car.setModel(CAR_MODELS[profile.car], CAR_COLORS[profile.color], profile.gloss);
    const tag = nameTag(p.name);
    car.group.add(tag);
    rivals.set(p.id, {
      car, tag, flames: makeFlames(car.body), profile, name: p.name,
      distance: 0, laneX: 0, boost: 0, last: null, age: 0, time: undefined, gone: false,
    });
  }
}

function clearRivals() {
  for (const { car, tag, flames } of rivals.values()) {
    tag.material.map.dispose();
    tag.material.dispose();
    flames[0].children[0].geometry.dispose();
    flames[1].children[0].geometry.dispose();
    car.dispose();
  }
  rivals.clear();
}

// Messages arrive about 15 times a second: carry on at the last known speed in between
export function updateRivals(dt) {
  for (const r of rivals.values()) {
    if (r.gone) continue;
    r.age += dt;
    const [d, x, v, lateral, nitro, braking, crashing] = r.last ?? [0, 0, 0, 0, 0, 0, 0];
    const speed = r.age < 0.8 ? v : 0; // gone quiet: stop guessing
    const target = d + v * Math.min(r.age, 0.8);
    r.distance = Math.abs(target - r.distance) > 40 ? target : damp(r.distance + speed * dt, target, 8, dt);
    r.laneX = damp(r.laneX, x + lateral * Math.min(r.age, 0.1), 14, dt);
    r.car.lean(lateral, 0, 0, dt);
    r.car.spin = crashing ? r.car.spin + 5 * dt : 0;
    r.car.pose({ speed, lateralVel: lateral, braking: !!braking }, dt, speed * dt);
    r.boost = damp(r.boost, nitro, 6, dt);
    setFlames(r.flames, r.car, clamp(r.boost, 0, 1));
    const z = state.distance - r.distance;
    r.car.group.visible = Math.abs(z) < 320;
    if (!r.car.group.visible) continue;
    r.car.place(r.laneX, z);
    layOnTrack(r.car.group);
  }
}
