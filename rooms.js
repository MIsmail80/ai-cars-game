// Night Racer — online rooms: who races whom
// Knows nothing about sockets: server.js hands over clients with a send(object) method.
// Players keep their own traffic, so the server only passes positions on and keeps the results.
const crypto = require('crypto');

const MAX_PLAYERS = 4;
const MAX_ROOMS = 500;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O: they read as 1 and 0
const FINISH_LIMIT = 60000; // ms the others have left once somebody has won

const rooms = new Map(); // code → { code, host, track, racing, players: Map(id → { client, name, profile, racing }) }

function newCode() {
  for (;;) {
    const code = Array.from({ length: 4 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
    if (!rooms.has(code)) return code;
  }
}

const small = v => (Number.isInteger(v) && v >= 0 && v < 100 ? v : 0);
const cleanProfile = (p = {}) => ({ car: small(p?.car), color: small(p?.color), gloss: small(p?.gloss), driver: small(p?.driver), outfit: small(p?.outfit) });
const cleanName = name => (typeof name === 'string' ? name.replace(/[\p{C}]/gu, '').trim().slice(0, 14) : '') || 'Racer';

function tellAll(room, message, except) {
  for (const [id, p] of room.players) if (id !== except) p.client.send(message);
}

function tellRoom(room) {
  const players = [...room.players].map(([id, p]) => ({ id, name: p.name, profile: p.profile }));
  for (const [id, p] of room.players) {
    p.client.send({ type: 'room', code: room.code, you: id, host: room.host, track: room.track, racing: room.racing, players });
  }
}

function endRace(room) {
  clearTimeout(room.timer);
  room.timer = null;
  room.racing = false;
  for (const p of room.players.values()) p.racing = false;
  tellRoom(room);
}

function enter(client, room, { name, profile }) {
  room.players.set(client.id, { client, name: cleanName(name), profile: cleanProfile(profile), racing: false });
  client.room = room;
  tellRoom(room);
}

function leave(client) {
  const room = client.room;
  if (!room) return;
  client.room = null;
  room.players.delete(client.id);
  if (!room.players.size) {
    clearTimeout(room.timer);
    rooms.delete(room.code);
    return;
  }
  if (room.host === client.id) room.host = room.players.keys().next().value;
  if (room.racing && ![...room.players.values()].some(p => p.racing)) endRace(room);
  else tellRoom(room);
}

const actions = {
  create(client, m) {
    if (client.room) return;
    if (rooms.size >= MAX_ROOMS) return client.send({ type: 'error', reason: 'busy' });
    const room = { code: newCode(), host: client.id, track: 0, racing: false, timer: null, players: new Map() };
    rooms.set(room.code, room);
    enter(client, room, m);
  },
  join(client, m) {
    if (client.room) return;
    const room = rooms.get(String(m.code).toUpperCase());
    if (!room) return client.send({ type: 'error', reason: 'noRoom' });
    if (room.players.size >= MAX_PLAYERS) return client.send({ type: 'error', reason: 'full' });
    enter(client, room, m);
  },
  track({ id, room }, m) {
    if (!room || room.host !== id || room.racing) return;
    room.track = small(m.track);
    tellRoom(room);
  },
  start({ id, room }) {
    if (!room || room.host !== id || room.racing || room.players.size < 2) return;
    room.racing = true;
    for (const p of room.players.values()) p.racing = true;
    tellRoom(room);
    tellAll(room, { type: 'start', track: room.track, seed: Math.random() * 100 });
  },
  // position in the race, passed on as it is
  s({ id, room }, m) {
    if (!room?.players.get(id).racing) return;
    if (!Array.isArray(m.s) || m.s.length !== 7 || !m.s.every(Number.isFinite)) return;
    tellAll(room, { type: 's', id, s: m.s }, id);
  },
  finish({ id, room }, m) {
    const player = room?.players.get(id);
    if (!player?.racing || !Number.isFinite(m.time)) return;
    player.racing = false;
    tellAll(room, { type: 'finish', id, time: m.time }, id);
    if (![...room.players.values()].some(p => p.racing)) endRace(room);
    else room.timer ??= setTimeout(endRace, FINISH_LIMIT, room);
  },
};

function receive(client, text) {
  let message;
  try { message = JSON.parse(text); } catch { return; }
  if (message && Object.hasOwn(actions, message.type)) actions[message.type](client, message);
}

module.exports = { receive, leave };
