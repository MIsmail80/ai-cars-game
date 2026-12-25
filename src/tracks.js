// ============================================================
//  Tracks — the list of tracks, the selected one, and its layout
//  To add a track: add an entry to TRACKS, a `track_<id>` name in i18n.js,
//  and build its world in trackWorld('<id>') (see anasTrack.js).
// ============================================================

import * as THREE from 'three';
import { LEVEL_THEMES } from './config.js';
import { buildPath } from './path.js';

const { smoothstep, lerp, euclideanModulo } = THREE.MathUtils;

// ---------- Anas track: a lap laid out like the real toy track ----------
// The toy is a loop of 35 puzzle tiles (see TILES in anasTrack.js). Each one is
// driven as STRETCH game tiles, so hills and bends have room at racing speed.
export const TILE = 14;            // game tile length = road width
export const TOY_TILES = 35;
const STRETCH = 5;
export const LAP_TILES = TOY_TILES * STRETCH;
export const START_TILE = 156;     // the race starts just before the gate
export const GATE_TILE = 161;
const HILL = 10, BRIDGE = 17;

// [position on the toy (in toy tiles), value], eased between points
const BENDS = [ // sideways: four left-hand corners, drifting back on the straights
  [1.2, -18], [4, 8], [6.4, 10], [9, -10], [12.6, 14], [14.6, 16], [17.2, -10], [18, -10],
  [20.6, -30], [23.4, -4], [26, -12], [30, 20], [31.9, 6], [33.6, 6], [36.2, -18],
];
const HILLS = [ // height: the pointed hill, then the bridge on its pillars
  [0, 0], [2, 0], [4, HILL], [6, 0], [6.3, 0], [9.2, BRIDGE], [13, BRIDGE], [16, 0], [35, 0],
];

function ease(points, p) {
  if (p < points[0][0]) p += TOY_TILES;
  let i = 1;
  while (i < points.length - 1 && p > points[i][0]) i++;
  const [p0, v0] = points[i - 1], [p1, v1] = points[i];
  return lerp(v0, v1, smoothstep(p, p0, p1));
}
const toyPos = d => euclideanModulo(d / TILE + START_TILE, LAP_TILES) / STRETCH;

// ---------- Maryam track: the orange and blue loop set, as a closed circuit ----------
// Same order as the toy in models/Maryam_track: the gate, the booster, the four
// loops side by side, two orange curves with a booster between them, and the jump.
const maryamPath = buildPath([
  { type: 'straight', length: 150, gate: 62 },
  { type: 'straight', length: 70, booster: 30 },
  { type: 'loop', radius: 21, shift: 19, color: 'orange' },
  { type: 'straight', length: 14, base: true },
  { type: 'loop', radius: 32, shift: 19 },
  { type: 'straight', length: 14, base: true },
  { type: 'loop', radius: 38, shift: 19, color: 'orange' },
  { type: 'straight', length: 14, base: true },
  { type: 'loop', radius: 23, shift: 19 },
  { type: 'straight', length: 110 },
  { type: 'turn', degrees: 90, radius: 58, color: 'orange' },
  { type: 'straight', length: 0, fit: true, booster: 95 },
  { type: 'turn', degrees: 90, radius: 58, color: 'orange' },
  { type: 'straight', length: 70 },
  { type: 'jump', ramp: 46, gap: 66, rise: 9 },
  { type: 'straight', length: 60 },
  { type: 'turn', degrees: -40, radius: 64, color: 'orange' },
  { type: 'turn', degrees: 80, radius: 64, color: 'orange' },
  { type: 'turn', degrees: -40, radius: 64, color: 'orange' },
  { type: 'straight', length: 0, fit: true },
  { type: 'turn', degrees: 90, radius: 58, color: 'orange' },
  { type: 'wave', length: 120, rise: 5, count: 2 },
  { type: 'turn', degrees: 90, radius: 58, color: 'orange' },
]);

// ---------- Track list ----------
//   centerX(d, phase)  sideways position of the road at distance d
//   height(d)          height of the road at distance d
//   day                colours of the day palette that differ from the default (daynight.js)
//   themes             night palette per level
//   startInDay         the day/night cycle starts by day
//   car77              the yellow toy car number 77 joins the traffic
//   path               closed 3D circuit the road is bent along (path.js)
//   fog                [near, far] when it differs from the default
//   trafficColors      paint of the traffic when it differs from ENEMY_COLORS
export const TRACKS = [
  {
    id: 'neon',
    centerX(d, p) {
      const envelope = smoothstep(d, 60, 380) * (6 + 5 * Math.sin(d * 0.0023 + p * 1.3));
      return envelope * (Math.sin(d * 0.013 + p) + 0.45 * Math.sin(d * 0.0057 + p * 1.7));
    },
    height: () => 0,
    day: {},
    themes: LEVEL_THEMES,
  },
  {
    id: 'anas',
    centerX: d => ease(BENDS, toyPos(d)),
    // straight between tile joints, so the rigid tiles and the road always match
    height(d) {
      const i = Math.floor(d / TILE);
      return lerp(ease(HILLS, toyPos(i * TILE)), ease(HILLS, toyPos((i + 1) * TILE)), d / TILE - i);
    },
    day: { sky: 0xf2e2c4, horizon: 0xcdb596, ambient: 0xcfc2b2, light: 0xf2dfc4, lower: 0x9c8468 },
    themes: [
      { sky: 0x070b26, horizon: 0x232a5e, ambient: 0xa79cc4, neon: 0xff00c8 },
      { sky: 0x150a2c, horizon: 0x472a66, ambient: 0xa184d8, neon: 0x8844ff },
      { sky: 0x04161c, horizon: 0x174a56, ambient: 0x6db0bc, neon: 0x00ff88 },
    ],
    startInDay: true,
    car77: true,
  },
  {
    id: 'maryam',
    centerX: () => 0,
    height: () => 0,
    path: maryamPath,
    fog: [130, 520],
    day: { sky: 0xfaf4ea, horizon: 0xe9dccb, ambient: 0xe6e2dc, light: 0xfff1da, lower: 0xd8bd9c },
    themes: [
      { sky: 0x0a0d2c, horizon: 0x1c2558, ambient: 0x8f97cc, neon: 0xff7a1a },
      { sky: 0x1a0a2a, horizon: 0x46225e, ambient: 0xa184cc, neon: 0xff4fb8 },
      { sky: 0x04161c, horizon: 0x174a56, ambient: 0x74b0bc, neon: 0x2ad4ff },
    ],
    startInDay: true,
    trafficColors: [0xffd21a, 0xe21f26, 0x1590e8, 0x18b13c, 0xf4f4f4],
  },
];

// ---------- Selection ----------
const STORAGE_KEY = 'nightRacerTrack';
export let trackIdx = Math.max(0, TRACKS.findIndex(t => t.id === localStorage.getItem(STORAGE_KEY)));
export let track = TRACKS[trackIdx];

// Everything that exists on one track only goes in its world group
const worlds = new Map();
export function trackWorld(id) {
  if (!worlds.has(id)) {
    const group = new THREE.Group();
    group.visible = id === track.id;
    worlds.set(id, group);
  }
  return worlds.get(id);
}

export function setTrack(idx) {
  trackIdx = idx;
  track = TRACKS[idx];
  localStorage.setItem(STORAGE_KEY, track.id);
  for (const [id, group] of worlds) group.visible = id === track.id;
}
