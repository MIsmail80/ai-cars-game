// ============================================================
//  Game constants — all tunable values in one place
// ============================================================

export const LANES = [-4.2, 0, 4.2];
export const ROAD_WIDTH = 14;
export const SEGMENT_LENGTH = 400;
export const SPAWN_Z = -220;
export const DESPAWN_Z = 20;

export const POLE_SPACING = 30;

export const DAY_NIGHT_PERIOD = 120; // seconds for a full night→day→night cycle

export const CAR_COLORS = [0x00e5ff, 0xff3355, 0xffaa00, 0x9d4dff, 0x33ff88, 0xff66cc, 0xffee00, 0xffffff];

export const ENEMY_COLORS = [0xff3355, 0xffaa00, 0x9d4dff, 0x33ff88, 0xff66cc, 0xffee00];

export const CAR_TYPES = [
  { name: 'sedan', scale: 1.0, speedFactor: [0.55, 0.80] },
  { name: 'truck', scale: 1.3, speedFactor: [0.40, 0.60] },
  { name: 'sports', scale: 0.9, speedFactor: [0.70, 0.95] },
];

export const COLLECTIBLE_TYPES = ['lightning', 'coin'];

export const LEVEL_THEMES = [
  { bg: 0x0a0220, fog: 0x0a0220, ambient: 0x334466, neon: 0xff00c8 },
  { bg: 0x021a0a, fog: 0x021a0a, ambient: 0x446633, neon: 0x00ff88 },
  { bg: 0x1a0a02, fog: 0x1a0a02, ambient: 0x664433, neon: 0xff8800 },
  { bg: 0x0a021a, fog: 0x0a021a, ambient: 0x443366, neon: 0x8800ff },
  { bg: 0x1a020a, fog: 0x1a020a, ambient: 0x663344, neon: 0xff0044 },
];