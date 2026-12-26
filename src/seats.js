// ============================================================
//  Seats — the players on this device (one, or two on a split screen)
//  All the driving code works on `state`, which always belongs to the seat in
//  use. useSeat(i) swaps the values, and moves the world to that seat's place.
// ============================================================

import { state, freshSeat } from './state.js';

export let seat = 0;
const KEYS = Object.keys(freshSeat());
const parked = []; // values of the seats not in use
const hooks = [];
export const onSeat = fn => hooks.push(fn);

export function useSeat(i) {
  if (i === seat) return;
  parked[seat] = Object.fromEntries(KEYS.map(k => [k, state[k]]));
  seat = i;
  Object.assign(state, parked[i] ?? freshSeat());
  for (const fn of hooks) fn(i);
}

// The values of any seat, for reading or changing without switching to it
export const seatState = i => (i === seat ? state : parked[i] ??= freshSeat());

// Module variables that every seat has its own copy of: const mine = perSeat(() => ({ ... }))
export function perSeat(make) {
  const list = [];
  return (i = seat) => list[i] ??= make(i);
}
