// ============================================================
//  Views — the game mode, and the part of the window each seat is drawn in
// ============================================================

// solo: one endless run — local: two players race on a split screen — online: a race over the network
export const game = { mode: 'solo', seats: 1 };
export const isRace = () => game.mode !== 'solo';

// Beside each other on a wide window, one above the other on a tall one
export function viewRect(i) {
  const w = window.innerWidth, h = window.innerHeight;
  if (game.seats === 1) return { x: 0, y: 0, w, h };
  return w > h
    ? { x: i * Math.ceil(w / 2), y: 0, w: Math.floor(w / 2), h }
    : { x: 0, y: i * Math.ceil(h / 2), w, h: Math.floor(h / 2) };
}

export function seatAt(x, y) {
  if (game.seats === 1) return 0;
  const r = viewRect(1);
  return x >= r.x && y >= r.y ? 1 : 0;
}
