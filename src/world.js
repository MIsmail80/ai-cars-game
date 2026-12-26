// ============================================================
//  World — keeps the road and everything on it in the frame of the seat in use
//  z = 0 is always where that seat's car is; things ahead have a negative z.
// ============================================================

import { game } from './views.js';
import { state } from './state.js';
import { seat, onSeat, seatState } from './seats.js';
import { roadState } from './road.js';
import { enemies } from './enemies.js';
import { obstacles } from './obstacles.js';
import { collectibles } from './collectibles.js';

// The car in use drives on: the world comes toward it
export function advance(move) {
  state.distance += move;
  shift(move);
}

function shift(move) {
  roadState.distance += move;
  for (const list of [enemies, obstacles, collectibles]) for (const o of list) o.position.z += move;
}

onSeat(() => shift(state.distance - roadState.distance));

// Every player on this device, as traffic sees them
export function drivers() {
  return Array.from({ length: game.seats }, (_, i) => {
    const s = seatState(i);
    return { z: state.distance - s.distance, laneX: s.laneX, halfL: s.box.halfL, speed: s.speed * s.nitroMul, crashing: s.crashing };
  });
}

export function leader() {
  let best = 0;
  for (let i = 1; i < game.seats; i++) if (seatState(i).distance > seatState(best).distance) best = i;
  return best;
}

// How far behind the seat in use the last player is: the road there is still needed
export const tail = () => Math.max(0, ...drivers().map(d => d.z));

// What a seat remembers about one traffic car
export const memory = u => u.seen[seat] ??= { passed: false, danger: -1, prevDx: Infinity, bumped: false };
