// ============================================================
//  Game constants — all tunable values in one place
// ============================================================

export const LANES = [-4.2, 0, 4.2];
export const ROAD_WIDTH = 14;
export const SPAWN_Z = -230;
export const DESPAWN_Z = 22;

export const DAY_NIGHT_PERIOD = 120; // seconds for a full night→day→night cycle

export const CAR_COLORS = [0x00e5ff, 0xff3355, 0xffaa00, 0x9d4dff, 0x33ff88, 0xff66cc, 0xffee00, 0xffffff];

export const ENEMY_COLORS = [0xff3355, 0xffaa00, 0x9d4dff, 0x33ff88, 0xff66cc, 0xffee00];

// speed: absolute world units/s — halfW/halfL: hitbox half extents
export const CAR_TYPES = {
  sedan: { weight: 5, speed: [24, 33], halfW: 0.95, halfL: 2.1 },
  truck: { weight: 3, speed: [18, 25], halfW: 1.15, halfL: 3.5 },
  sports: { weight: 3, speed: [30, 39], halfW: 0.95, halfL: 2.0 },
};
export const PLAYER_BOX = { halfW: 0.85, halfL: 2.0 };

export const COLLECTIBLE_TYPES = ['lightning', 'coin'];

export const COMBO_WINDOW = 4;  // seconds before the combo multiplier resets
export const COMBO_MAX = 5;

// night palette per level: sky top, horizon (= fog), ambient, neon accent
export const LEVEL_THEMES = [
  { sky: 0x07021a, horizon: 0x3a0f5c, ambient: 0x5a62a8, neon: 0xff00c8 },
  { sky: 0x01120f, horizon: 0x0b4a44, ambient: 0x4a8a78, neon: 0x00ff88 },
  { sky: 0x140604, horizon: 0x5c2410, ambient: 0x9a6a50, neon: 0xff8800 },
  { sky: 0x05031f, horizon: 0x1f1a7a, ambient: 0x5a5ac0, neon: 0x8844ff },
  { sky: 0x16020c, horizon: 0x5c0f2c, ambient: 0x9a5068, neon: 0xff0044 },
];
