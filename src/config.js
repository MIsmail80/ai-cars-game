// ============================================================
//  Game constants — all tunable values in one place
// ============================================================

export const LANES = [-4.2, 0, 4.2];
export const ROAD_WIDTH = 14;
export const SPAWN_Z = -230;
export const DESPAWN_Z = 22;

export const DAY_NIGHT_PERIOD = 120; // seconds for a full night→day→night cycle

// seconds a steering key/finger must be held before the car goes all the way
// to the edge lane — anything shorter is a tap and moves exactly one lane
export const STEER_HOLD_TIME = 0.28;

// Cars offered in the garage. To add one, drop its .glb in models/ (or write a builder
// and list it in BUILDERS in models.js) and add an entry:
//   id, brand, name   unique id + texts shown in the garage
//   file | build      path of the .glb, or the name of a builder
//   length            length in world units (traffic cars are about 4.4)
//   showroom          (optional) enlarges it in the garage only, so a small one still fills the stage
//   rotationY         turns the model so its nose faces -Z
//   paint             (optional) regex of mesh or material names the colour picker tints
//   hide              (optional) regex of mesh names to hide
//   wheels            (optional) procedural spinning wheels; leave out to keep the model's own (static)
//                     rim colour + spokes + tread: toy wheels instead of the traffic ones
//   tail              (optional) pair of brake lights; brakeOnly: hidden until the brakes are on
//   color             (optional) index in CAR_COLORS it starts with
//   width             (optional) width of its shadow
//   box               (optional) hitbox half extents, PLAYER_BOX if left out
//   exhaust           (optional) where the nitro flames come out (mirrored to both sides)
//   plastic           (optional) shiny plastic instead of metallic paint
//   bike              (optional) leans into turns and lifts a wheel instead of rolling like a car
//   tall              (optional) taller than a car: shown from further away on a phone
//   credit            (optional) attribution shown in the garage
export const CAR_MODELS = [
  {
    id: 'ae86',
    brand: 'TOYOTA',
    name: 'SPRINTER TRUENO AE86',
    file: 'models/toyota_ae86.glb',
    length: 4.4,
    rotationY: Math.PI,
    paint: /^Car$/,
    hide: /^Wheel\d$/,
    wheels: { radius: 0.33, width: 0.24, x: 0.78, front: -1.3, rear: 1.3 },
    tail: { x: 0.56, y: 0.78, z: 2.1, w: 0.36, h: 0.1 },
    credit: { author: 'IvOfficial', authorUrl: 'https://www.ivanrazza.com/home', source: 'Poly Pizza', sourceUrl: 'https://poly.pizza/m/ZEFWmOPSgh', license: 'CC-BY 3.0' },
  },
  {
    id: 'gecko',
    brand: 'GECKO',
    name: 'TURBO RIDER',
    build: 'motorcycle',
    length: 2.0, // a real motorcycle beside 4.5-long traffic; the rider ends up just above a sedan's roof
    showroom: 1.45,
    paint: /^Paint$/,
    tail: { x: 0.117, y: 0.69, z: 0.993, w: 0.138, h: 0.048, brakeOnly: true },
    color: 8,
    width: 0.76,
    box: { halfW: 0.35, halfL: 0.97 },
    exhaust: { x: 0.228, y: 0.724, z: 0.98, scale: 0.5 },
    plastic: true,
    bike: true,
    tall: true,
  },
  {
    id: 'wasp',
    brand: 'WASP',
    name: 'THUNDER 77',
    build: 'stockCar',
    length: 4.4,
    paint: /^Paint$/,
    wheels: { radius: 0.35, width: 0.26, x: 0.79, front: -1.32, rear: 1.32, rim: 0xc3c8d2, spokes: 5 },
    tail: { x: 0.62, y: 0.815, z: 2.15, w: 0.34, h: 0.06, brakeOnly: true },
    color: 9,
    exhaust: { x: 0.3, y: 0.2, z: 2.32, scale: 0.9 },
    plastic: true,
  },
  {
    id: 'scorpion',
    brand: 'SCORPION',
    name: 'CRAZY 54',
    build: 'wedge',
    length: 4.4,
    paint: /^Paint$/,
    wheels: { radius: 0.35, width: 0.28, x: 0.82, front: -1.36, rear: 1.42, rim: 0x8b909c, spokes: 9 },
    tail: { x: 0.62, y: 0.73, z: 2.13, w: 0.4, h: 0.05, brakeOnly: true },
    color: 6,
    width: 1.9,
    exhaust: { x: 0.14, y: 0.31, z: 2.24, scale: 0.9 },
    plastic: true,
  },
  {
    id: 'panther',
    brand: 'PANTHER',
    name: 'MIDNIGHT',
    build: 'coupe',
    length: 3.9, // short and tall, like the toy
    paint: /^Paint$/,
    wheels: { radius: 0.38, width: 0.28, x: 0.88, front: -1.1, rear: 1.05, rim: 0x4a4d57, spokes: 6, tread: true },
    tail: { x: 0.58, y: 0.585, z: 1.84, w: 0.28, h: 0.08, brakeOnly: true },
    color: 10,
    box: { halfW: 0.85, halfL: 1.8 },
    exhaust: { x: 0.4, y: 0.24, z: 1.96, scale: 0.9 },
    plastic: true,
  },
  {
    id: 'phoenix',
    brand: 'PHOENIX',
    name: 'RESCUE 180', // 180: the number of the fire brigade in Egypt
    build: 'fireTruck',
    length: 4.1,
    paint: /^Paint$/,
    wheels: { radius: 0.36, width: 0.26, x: 0.87, front: -1.138, rear: 0.99, rim: 0x2b2d34, spokes: 6, tread: true },
    tail: { x: 0.6, y: 1.05, z: 1.775, w: 0.24, h: 0.1, brakeOnly: true },
    color: 11,
    width: 2.0,
    box: { halfW: 0.95, halfL: 1.95 },
    exhaust: { x: 0.45, y: 0.42, z: 2.07, scale: 0.9 },
    plastic: true,
    tall: true,
  },
  {
    id: 'shark',
    brand: 'SHARK',
    name: 'RIPTIDE 07',
    build: 'fastback',
    length: 3.9,
    paint: /^Paint$/,
    wheels: { radius: 0.36, width: 0.27, x: 0.86, front: -1.06, rear: 1.0, rim: 0x2b2d34, spokes: 6, tread: true },
    tail: { x: 0.62, y: 0.78, z: 1.915, w: 0.24, h: 0.12, brakeOnly: true },
    color: 8,
    box: { halfW: 0.88, halfL: 1.85 },
    exhaust: { x: 0.42, y: 0.25, z: 2.02, scale: 0.9 },
    plastic: true,
  },
];

export const BLACK_PAINT = 0x141418;
export const CAR_COLORS = [0x00e5ff, 0xff3355, 0xffaa00, 0x9d4dff, 0x33ff88, 0xff66cc, 0xffee00, 0xffffff, 0x1e9bff, 0xffc400, BLACK_PAINT, 0xe01208];

export const ENEMY_COLORS = [0xff3355, 0xffaa00, 0x9d4dff, 0x33ff88, 0xff66cc, 0xffee00];

// speed: absolute world units/s — halfW/halfL: hitbox half extents
// mass: how hard hitting it feels (see HITS)
export const CAR_TYPES = {
  sedan: { weight: 5, mass: 1, speed: [24, 33], halfW: 0.95, halfL: 2.1 },
  truck: { weight: 3, mass: 1.5, speed: [18, 25], halfW: 1.15, halfL: 3.5 },
  sports: { weight: 3, mass: 0.85, speed: [30, 39], halfW: 0.95, halfL: 2.0 },
};
// hitbox of a player car that has no `box` of its own (the one in use is state.box)
export const PLAYER_BOX = { halfW: 0.85, halfL: 2.0 };

// Car health and what each kind of hit does to the player. Every value is for a
// hit of force 1; the real force (0.5–2) is impact speed / ref × the other car's mass.
//   damage     health lost
//   speedKept  share of the speed left
//   stun       seconds without acceleration or nitro, with loose steering
//   push       sideways bounce (units/s)
//   yaw        how far the nose is knocked off line (radians)
//   ref        impact speed (units/s) that counts as force 1
export const HEALTH_MAX = 100;
export const HITS = {
  rear: { damage: 24, speedKept: 0.45, stun: 1.1, push: 5, yaw: 0.3, ref: 40 },
  side: { damage: 10, speedKept: 0.6, stun: 0.7, push: 7, yaw: 0.16, ref: 14 },
  cone: { damage: 6, speedKept: 0.78, stun: 0.45, push: 2.5, yaw: 0.1, ref: 50 },
};
// contact narrower than this on a car's rear corner counts as a side swipe
export const GLANCE_WIDTH = 0.5;

export const REPAIR_AMOUNT = 25;
// chance that a pickup is a repair: from slight damage to a nearly dead car
export const REPAIR_CHANCE = [0.15, 0.5];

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

// ---------- Races ----------
export const RACE_LENGTH = 5000; // about a minute at racing speed
// Server of the online mode, e.g. 'wss://play.example.com/ws'; null = the one the page came from
export const ONLINE_URL = null;
