// ============================================================
//  Anas track — the toy track Anas built, as a world
//  Same tiles in the same order as the photos in models/anas_track: puzzle
//  tiles with stickers, the hill, the bridge on pillars, the house-shaped
//  gate, the flowery carpet, and the giant furniture around it.
// ============================================================

import * as THREE from 'three';
import { scene } from './scene.js';
import { roadState, roadCenterX, roadY } from './road.js';
import { addStrip, instanced, hash } from './scenery.js';
import { tint, box, merge } from './geo.js';
import { trackWorld, TILE, TOY_TILES, LAP_TILES, START_TILE, GATE_TILE } from './tracks.js';

const { euclideanModulo } = THREE.MathUtils;
const world = trackWorld('anas');
scene.add(world);

const FLOOR_Y = -1.6; // the carpet; the top of a tile lying on it is at 0
const MAGENTA = 0xd80fae, GREEN = 0x1fb84a, PURPLE = 0x5a1cb4, YELLOW = 0xdccb00, ORANGE = 0xff4f22, LILAC = 0x7a5ad0;
const COLORS = [ORANGE, GREEN, MAGENTA, YELLOW, PURPLE];

// ---------- The tiles, in driving order: [colour, sticker] ----------
// sticker: [big text, picture, label, background]
const SKY = '#a9d8ea', SUN = '#ffb52e', GREY = '#cfd3d6';
const TILES = [
  [GREEN, ['0', '🟨', 'ZERO', SKY]],
  [MAGENTA, ['9', '🍬', '٩', SKY]],
  [PURPLE, ['A', '🐜', 'a', '#7cc46a']],
  [MAGENTA], [MAGENTA],
  [YELLOW, ['P', '🖊️', 'PEN', SKY]],
  [ORANGE, ['ج', '🐫', 'جمل', '#f0cf9a']],
  [GREEN, ['Q', '👸', 'QUEEN', SUN]],
  [ORANGE, ['E', '👂', 'EARS', SUN]],
  [ORANGE, ['U', '☂️', 'UMBRELLA', SKY]],
  [MAGENTA, ['ف', '🦋', 'فراشة', '#bfe3a8']],
  [GREEN],
  [MAGENTA, ['D', '🐶', 'DOG', '#f7e3a0']],
  [GREEN, ['م', '🍌', 'موز', SKY]],
  [PURPLE, ['ز', '🌸', 'زهرة', SKY]],
  [YELLOW, ['ع', '⚽', 'العب', GREY]],
  [MAGENTA],
  [GREEN, ['5', '🍌', '٥', SKY]],
  [LILAC],
  [YELLOW, ['20', '🥐', '٢٠', GREY]],
  [YELLOW, ['−', '', '', SKY]],
  [ORANGE, ['×', '', '', SKY]],
  [PURPLE, ['8', '✏️', '٨', SKY]],
  [ORANGE],
  [MAGENTA, ['+', '', '', SKY]],
  [PURPLE, ['K', '🔑', 'KEY', '#f5dc3c']],
  [GREEN, ['X', '🖐️', 'X-RAY', '#e6b8cf']],
  [MAGENTA],
  [YELLOW, ['و', '📷', 'ومض', SUN]],
  [YELLOW, ['Z', '🦓', 'ZOO', SKY]],
  [MAGENTA],
  [PURPLE],
  [ORANGE],
  [PURPLE, ['=', '', '', SKY]],
  [PURPLE, ['أ', '🦁', 'أسد', '#8ccf6e']],
];

// ---------- Textures ----------
function canvasTexture(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  return tex;
}
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

const ATLAS = 6; // stickers per row
const stickerMap = canvasTexture(1536, 1536, (g, w) => {
  const s = w / ATLAS;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  TILES.forEach(([, sticker], i) => {
    if (!sticker) return;
    const [big, picture, label, bg] = sticker;
    g.save();
    g.translate((i % ATLAS) * s, Math.floor(i / ATLAS) * s);
    g.fillStyle = bg;
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,0.3)'; // worn paper shine
    g.beginPath();
    g.moveTo(0, s * 0.55); g.lineTo(s * 0.55, 0); g.lineTo(s * 0.8, 0); g.lineTo(0, s * 0.8);
    g.fill();
    g.fillStyle = '#d3202f';
    if (!picture) { // the sums: one big symbol
      g.font = `900 ${s * 0.95}px "Segoe UI", Tahoma, sans-serif`;
      g.fillText(big, s / 2, s * 0.47);
    } else {
      g.font = `900 ${s * (big.length > 1 ? 0.42 : 0.52)}px "Segoe UI", Tahoma, sans-serif`;
      g.fillText(big, s * 0.29, s * 0.36);
      g.font = `${s * 0.4}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      g.fillText(picture, s * 0.7, s * 0.36);
      g.fillStyle = '#2447b8';
      g.beginPath();
      g.roundRect(s * 0.14, s * 0.68, s * 0.72, s * 0.24, s * 0.07);
      g.fill();
      g.fillStyle = '#fff';
      g.font = `800 ${s * 0.18}px "Segoe UI", Tahoma, sans-serif`;
      g.fillText(label, s / 2, s * 0.805, s * 0.64);
    }
    g.restore();
  });
}, false);

// Terrazzo floor: one square slab with grout lines
const terrazzoMap = canvasTexture(1024, 1024, (g, w, h) => {
  g.fillStyle = '#d8d0ba';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 520; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 3 + Math.random() ** 3 * 22;
    g.fillStyle = pick(['#23262b', '#3c4148', '#5b5f63', '#b7a78a', '#c6bba2', '#f0ebdc', '#a08a6c']);
    g.beginPath();
    for (let k = 0, a = Math.random(); k < 5; k++, a += 1.256) {
      g.lineTo(x + Math.cos(a) * r * (0.6 + Math.random() * 0.6), y + Math.sin(a) * r * (0.5 + Math.random() * 0.5));
    }
    g.fill();
  }
  g.strokeStyle = '#8f8774';
  g.lineWidth = 5;
  g.strokeRect(0, 0, w, h);
});

// Carpet: beige pile with branches, leaves, and roses; wavy piped edges
const carpetMap = canvasTexture(1024, 1024, (g, w, h) => {
  const edge = (y, side) => {
    const a = (y / h) * Math.PI * 2;
    const inset = 62 + Math.sin(a * 2 + side) * 30 + Math.sin(a * 5 + side * 2) * 14;
    return side > 0 ? w - inset : inset;
  };
  g.beginPath();
  for (let y = 0; y <= h; y += 8) g.lineTo(edge(y, -1), y);
  for (let y = h; y >= 0; y -= 8) g.lineTo(edge(y, 1), y);
  g.closePath();
  g.save();
  g.clip();
  g.fillStyle = '#b3946c';
  g.fillRect(0, 0, w, h);

  // everything is drawn three times so the pattern repeats without a seam
  const wrap = (draw) => { for (const dy of [-h, 0, h]) { g.save(); g.translate(0, dy); draw(); g.restore(); } };
  const branch = (x, y, bend, width) => wrap(() => {
    for (const [lw, c] of [[width, '#1f1612'], [width * 0.8, '#4f3624'], [width * 0.3, '#7b5a3b']]) {
      g.strokeStyle = c;
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + bend, y + 170, x - bend, y + 340, x + bend * 0.4, y + 520);
      g.stroke();
    }
  });
  const leaf = (x, y, len, rot) => wrap(() => {
    g.translate(x, y);
    g.rotate(rot);
    const blade = (k, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.5, -len * 0.42 * k, len, 0);
      g.quadraticCurveTo(len * 0.5, len * 0.42 * k, 0, 0);
      g.fill();
    };
    blade(1.12, '#1b2216');
    blade(1, '#3a4a28');
    g.strokeStyle = '#c3c0a0';
    g.lineWidth = 4;
    for (let i = 1; i < 8; i++) {
      const p = i / 8, reach = len * 0.17 * Math.sin(p * Math.PI);
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(len * p, 0);
        g.lineTo(len * (p + 0.09), s * reach);
        g.stroke();
      }
    }
  });
  const rose = (x, y, r) => wrap(() => {
    g.translate(x, y);
    for (let i = 0; i < 9; i++) { // outer petals
      const a = (i / 9) * Math.PI * 2;
      g.fillStyle = i % 2 ? '#6e1220' : '#56101b';
      g.beginPath();
      g.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.42, 0, 7);
      g.fill();
    }
    for (let ring = 5; ring > 0; ring--) {
      g.fillStyle = ring % 2 ? '#7f1626' : '#4a0d17';
      g.beginPath();
      g.arc(0, 0, r * ring * 0.145, 0, 7);
      g.fill();
      g.strokeStyle = '#c0787a';
      g.lineWidth = 3;
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.arc(0, 0, r * ring * 0.145, k * 2.1 + ring, k * 2.1 + ring + 1.4);
        g.stroke();
      }
    }
  });

  branch(330, 40, 130, 60);
  branch(720, 420, -150, 70);
  branch(860, 60, 70, 40);
  for (const [x, y, len, rot] of [
    [180, 150, 190, 0.6], [330, 330, 170, -0.7], [150, 520, 200, 1.1], [420, 640, 220, 0.3], [260, 860, 180, -0.5],
    [560, 110, 200, 1.9], [700, 300, 190, 0.4], [860, 480, 200, 2.4], [620, 800, 210, -0.9], [820, 930, 180, 2.9], [480, 940, 150, 1.2],
  ]) leaf(x, y, len, rot);
  rose(230, 380, 120);
  rose(790, 700, 135);
  rose(540, 520, 85);
  rose(850, 190, 90);

  for (let i = 0; i < 42000; i++) { // woollen flecks
    g.fillStyle = pick(['rgba(40,24,14,0.4)', 'rgba(222,198,160,0.4)', 'rgba(110,80,52,0.4)']);
    g.fillRect(Math.random() * w, Math.random() * h, 3, 2);
  }
  g.restore();

  for (const [lw, c] of [[16, '#6b5a47'], [9, '#a8967e']]) { // piping
    g.strokeStyle = c;
    g.lineWidth = lw;
    for (const side of [-1, 1]) {
      g.beginPath();
      for (let y = -8; y <= h + 8; y += 8) g.lineTo(edge(y, side), y);
      g.stroke();
    }
  }
});

// ---------- Floor ----------
const FLOOR_L = 520;
function floorPlane(map, width, period, y, x) {
  map.repeat.set(width / period, FLOOR_L / period);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(width, FLOOR_L).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map, roughness: 0.95, alphaTest: 0.5 })
  );
  m.position.set(x, y, -FLOOR_L / 2 + 70);
  m.receiveShadow = true;
  world.add(m);
  return { map, period };
}
const floors = [
  floorPlane(terrazzoMap, 900, 60, FLOOR_Y - 0.3, 0),
  floorPlane(carpetMap, 124, 124, FLOOR_Y, -4),
];
floors[0].map.repeat.x = 15;

// ---------- Puzzle tile ----------
// Teeth interlock at the front and back; the ones at the sides stick out free.
const tileGeo = (() => {
  const H = TILE / 2, Q = TILE / 4, T = 0.9, G = 0.06, OUT = 1.9; // half, slot, tooth depth, play, side tooth
  const out = H + T - G, dent = H - T - G;
  const half = [ // right side, then the front edge; turned 180° it is the rest
    [H, -H], [H + OUT, -H], [H + OUT, -Q], [H, -Q], [H, 0], [H + OUT, 0], [H + OUT, Q], [H, Q],
    [H, dent], [Q - G, dent], [Q - G, out], [G, out], [G, dent], [-Q - G, dent], [-Q - G, out], [-H, out],
  ];
  const toV = ([x, y]) => new THREE.Vector2(x, y);
  const shape = new THREE.Shape([...half, ...half.map(([x, y]) => [-x, -y])].map(toV));
  const R = 4.1; // recess that holds the sticker
  shape.holes.push(new THREE.Path([[-R, -R], [-R, R], [R, R], [R, -R]].map(toV)));
  const b = 0.14, depth = 1.22;
  const slab = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: 1 });
  slab.rotateX(-Math.PI / 2).translate(0, -depth - b, 0);
  return merge([tint(slab, 0xffffff), tint(box(R * 2 + 0.4, 0.3, R * 2 + 0.4, 0, -0.32, 0), 0xdedede)]);
})();
// upright copy: the face looks toward +X
const panelGeo = tileGeo.clone().rotateY(Math.PI / 2).rotateZ(-Math.PI / 2);

const plastic = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 });

function addInstanced(geo, mat, count) {
  const m = new THREE.InstancedMesh(geo, mat, count);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false;
  m.receiveShadow = true;
  world.add(m);
  return m;
}

// Instance i is always toy tile i, so its colour and sticker never change
const tiles = addInstanced(tileGeo, plastic, TOY_TILES);
tiles.castShadow = true;
const _c = new THREE.Color();
TILES.forEach(([color], i) => tiles.setColorAt(i, _c.set(color)));

const stickers = (() => {
  const geo = new THREE.PlaneGeometry(7.2, 7.2).rotateX(-Math.PI / 2).translate(0, -0.13, 0);
  const cells = TILES.flatMap((_, i) => [i % ATLAS, ATLAS - 1 - Math.floor(i / ATLAS)]);
  geo.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(cells), 2));
  const mat = new THREE.MeshStandardMaterial({ map: stickerMap, roughness: 0.45 });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 cell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (uv + cell) / ${ATLAS}.0;`);
  };
  return addInstanced(geo, mat, TOY_TILES);
})();

// Raised white dashes between the lanes, on the solid part of each tile
const dashes = addInstanced(
  merge([-2.1, 2.1].flatMap(x => [-5.1, 5.1].map(z => tint(box(0.24, 0.12, 1.7, x, 0.02, z), 0xffffff)))),
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.25 }),
  TOY_TILES
);

// ---------- Pillars under the bridge: stacked upright tiles, as Anas made them ----------
const PILLAR_EVERY = 3;
const pillars = addInstanced(panelGeo, plastic, Math.ceil(TOY_TILES / PILLAR_EVERY) * 4 + 4);
pillars.castShadow = true;
pillars.setColorAt(0, _c);

const matrix = new THREE.Matrix4(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);

function updatePillars(slot, x, y, z, n) {
  const height = y - 1.5 - FLOOR_Y;
  if (height < 4) return n;
  const levels = Math.max(1, Math.round(height / 6));
  const sy = height / levels / TILE;
  const tile = euclideanModulo(slot + START_TILE, LAP_TILES);
  for (const side of [-1, 1]) {
    for (let k = 0; k < levels; k++) {
      matrix.makeScale(side * 0.5, sy, side * 0.5); // both signs flipped = turned around
      matrix.setPosition(x + side * 5.4, FLOOR_Y + (k + 0.5) * sy * TILE, z);
      pillars.setMatrixAt(n, matrix);
      pillars.setColorAt(n, _c.set(COLORS[(tile + k * 2 + (side > 0 ? 1 : 0)) % COLORS.length]));
      n++;
    }
  }
  return n;
}

// ---------- The gate: two walls and a pitched roof ----------
const GATE_ARCHES = 3;
const gate = (() => {
  const wallX = 9.6, wallTop = FLOOR_Y + TILE + 1;
  const angle = Math.acos(wallX / TILE);
  const parts = [];
  for (let i = 0; i < GATE_ARCHES; i++) {
    const z = (i - (GATE_ARCHES - 1) / 2) * TILE;
    for (const side of [-1, 1]) {
      const wall = panelGeo.clone();
      if (side < 0) wall.rotateY(Math.PI);
      parts.push(tint(wall.translate(side * (wallX + 0.7), wallTop - TILE / 2, z), side < 0 ? ORANGE : 0x12803a));
      const roof = tileGeo.clone().rotateY(Math.PI / 2).rotateZ(-side * angle);
      parts.push(tint(roof.translate(side * wallX / 2, wallTop + Math.sin(angle) * TILE / 2 + 0.6, z), side < 0 ? GREEN : MAGENTA));
    }
  }
  const group = new THREE.Group();
  const shell = new THREE.Mesh(merge(parts), plastic);
  shell.castShadow = shell.receiveShadow = true;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 4.4),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(1024, 322, (g, w, h) => {
        g.fillStyle = '#ffd21f';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#15151a';
        g.fillRect(16, 16, w - 32, h - 32);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#ffd21f';
        g.font = '900 150px "Segoe UI", Tahoma, sans-serif';
        g.fillText('تراك أنس', w / 2, h * 0.36, w - 120);
        g.fillStyle = '#fff';
        g.font = 'italic 900 78px "Segoe UI Black", "Arial Black", sans-serif';
        g.fillText('ANAS TRACK', w / 2, h * 0.77, w - 120);
      }, false),
      roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.35,
    })
  );
  sign.material.emissiveMap = sign.material.map;
  sign.position.set(0, wallTop + 1.6, GATE_ARCHES * TILE / 2 + 1.2);
  group.add(shell, sign);
  world.add(group);
  return group;
})();

function updateGate() {
  // the first gate that is not yet well behind the camera
  const at = (GATE_TILE - START_TILE + 0.5) * TILE, lap = LAP_TILES * TILE;
  const n = Math.max(0, Math.ceil((roadState.distance - 70 - at) / lap));
  const z = roadState.distance - at - n * lap;
  gate.position.set(roadCenterX(z), 0, z);
  gate.visible = z > -420;
}

// ---------- Giant furniture along the walls ----------
const furnitureMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
const sheetMat = new THREE.MeshStandardMaterial({
  roughness: 0.95,
  map: canvasTexture(256, 256, (g) => { // checked bed sheet
    g.fillStyle = '#c9c7c4';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 256; i += 16) { g.fillRect(i, 0, 6, 256); g.fillRect(0, i, 256, 6); }
    g.fillStyle = 'rgba(52,56,68,0.7)';
    for (const p of [96, 114, 122]) { g.fillRect(p, 0, 5, 256); g.fillRect(0, p, 256, 5); }
  }),
});
const patchMat = new THREE.MeshStandardMaterial({
  roughness: 0.95,
  map: canvasTexture(512, 512, (g) => { // patchwork cushions
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * 128, y = Math.floor(i / 4) * 128;
      const [bg, fg] = [['#23232b', '#e8e2d4'], ['#8d8a8c', '#23232b'], ['#d8a878', '#7a3d2a'], ['#b06a8c', '#f0d8e0'], ['#e8e2d4', '#23232b']][(i * 7 + (i >> 2)) % 5];
      g.fillStyle = bg;
      g.fillRect(x, y, 128, 128);
      g.strokeStyle = g.fillStyle = fg;
      g.lineWidth = 7;
      if (i % 3 === 0) for (let r = 14; r < 60; r += 16) { g.beginPath(); g.arc(x + 64, y + 64, r, 0, 7); g.stroke(); }
      else if (i % 3 === 1) for (let k = 0; k < 16; k++) { g.beginPath(); g.arc(x + 16 + (k % 4) * 32, y + 16 + (k >> 2) * 32, 8, 0, 7); g.fill(); }
      else for (let k = 0; k < 5; k++) g.fillRect(x + 8, y + 10 + k * 24, 112, 9);
    }
  }),
});

// A box whose texture keeps the same scale on every face
function fabricBox(w, h, d, x, y, z, scale) {
  const g = box(w, h, d, x, y, z);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4); // +x -x +y -y +z -z
    uv.setXY(i, uv.getX(i) * (face < 2 ? d : w) / scale, uv.getY(i) * (face === 2 || face === 3 ? d : h) / scale);
  }
  return g;
}
const leg = (x, z) => tint(new THREE.CylinderGeometry(1.6, 2.6, 7, 14).translate(x, 3.5, z), 0xb8bcc4);

// `s` points from the piece toward the road
const sofa = () => [
  [merge([
    tint(box(40, 24, 110, 0, 19, 0), 0x4b2a66),
    tint(box(41, 1, 111, 0, 13, 0), 0x3a2050),
    leg(-15, -46), leg(15, -46), leg(-15, 46), leg(15, 46),
  ]), furnitureMat],
  [fabricBox(44, 12, 108, 0, 37, 0, 34), patchMat],
];
const bed = () => [
  [merge([tint(box(44, 34, 124, 0, 17, 0), 0x4a3024), tint(box(46, 36, 6, 0, 18, 62), 0x7a4a26)]), furnitureMat],
  [fabricBox(47, 18, 116, 0, 34, -2, 30), sheetMat],
];
const cabinet = (s) => {
  const wood = 0x7a3216, dark = 0x4a1c0c, light = 0x96441f, x = s * 15;
  const parts = [tint(box(30, 96, 120, 0, 48, 0), wood), tint(box(33, 7, 124, 0, 3.5, 0), dark)];
  for (const door of [-1, 1]) {
    parts.push(tint(box(1, 80, 50, x, 50, door * 29), dark), tint(box(2, 74, 44, x, 50, door * 29), wood));
    for (let row = 0; row < 5; row++) { // carved bricks climbing toward the outer edge
      for (let b = 0; b < 5 - row; b++) {
        parts.push(tint(box(1.4, 5, 7.4, x + s, 18 + row * 6, door * (46 - b * 8.4)), light));
      }
    }
  }
  return [[merge(parts), furnitureMat]];
};
const fridge = (s) => [[merge([
  tint(box(44, 74, 56, 0, 49, 0), 0xd9e0e4),
  tint(box(45, 1.4, 57, 0, 13, 0), 0xf4f7f8),
  tint(box(40, 11, 52, 0, 6.5, 0), 0x9aa39f),
  ...[-1, 0, 1].map(i => tint(box(1, 4, 13, s * 20.4, 7, i * 16), 0x6b736f)),
  tint(box(2, 30, 2, s * 23, 58, 20), 0x9aa3a8),
]), furnitureMat]];

const FURNITURE_SPACING = 165;
for (const [side, pieces] of [[-1, [sofa(), cabinet(1)]], [1, [fridge(-1), bed()]]]) {
  pieces.forEach((parts, k) => {
    addStrip({
      world, range: 400, spacing: FURNITURE_SPACING,
      meshes: parts.map(([geo, mat]) => instanced(geo, mat, FURNITURE_SPACING, 400)),
      // room walls are straight: placed from the carpet, not from the road
      place: slot => (euclideanModulo(slot, 2) === k ? { x: side * 92 - 4, y: FLOOR_Y - 0.3 } : null),
    });
  });
}

// ---------- Toys left on the carpet ----------
const brick = (x, y, z, color, rot = 0) => {
  const parts = [box(8, 3, 4, 0, 1.5, 0)];
  for (let i = 0; i < 8; i++) parts.push(new THREE.CylinderGeometry(0.62, 0.62, 0.6, 10).translate(-3 + (i % 4) * 2, 3.3, i < 4 ? -1 : 1));
  return parts.map(g => tint(g.rotateY(rot).translate(x, y, z), color));
};
const crayon = (z, color) => [
  tint(new THREE.CylinderGeometry(0.9, 0.9, 11, 14).rotateX(Math.PI / 2).translate(0, 0.9, 0), color),
  tint(new THREE.CylinderGeometry(0.93, 0.93, 7, 14).rotateX(Math.PI / 2).translate(0, 0.9, 1), 0xf3ead8),
  tint(new THREE.CylinderGeometry(0.96, 0.96, 5.4, 14).rotateX(Math.PI / 2).translate(0, 0.9, 1), color),
  tint(new THREE.ConeGeometry(0.75, 2, 14).rotateX(-Math.PI / 2).translate(0, 0.9, -6.5), color),
].map(g => g.translate(z, 0, 0));
const TOYS = [
  merge([...brick(0, 0, 0, 0xd8202a), ...brick(1, 3, 0.5, 0xf6c915, 0.5), ...brick(0, 6, 0, 0x1b62c9, -0.2), ...brick(8, 0, 5, 0x1f9d49, 1.1)]),
  merge([...crayon(0, 0x1b62c9), ...crayon(2.6, 0xff7a1a), ...crayon(-2.6, 0x9a2fc0)]),
  merge([0xe2202c, 0xffffff, 0x1b62c9, 0xffffff, 0xf6c915, 0xffffff].map((c, i) =>
    tint(new THREE.SphereGeometry(3.6, 4, 14, i * Math.PI / 3, Math.PI / 3).rotateZ(0.5).translate(0, 3.6, 0), c))),
  // a little puzzle house, like the gate
  merge([[-3.1, 0, ORANGE], [3.1, 0, PURPLE]].flatMap(([x, z, c]) => [tint(panelGeo.clone().scale(0.4, 0.4, 0.4).translate(x, 2.8, z), c)])
    .concat([[-1, GREEN], [1, YELLOW]].map(([s, c]) =>
      tint(tileGeo.clone().rotateY(Math.PI / 2).rotateZ(-s * 0.95).scale(0.4, 0.4, 0.4).translate(s * 1.6, 8, 0), c)))),
];
const TOY_SPACING = 26;
for (const side of [-1, 1]) {
  TOYS.forEach((geo, k) => {
    const mesh = instanced(geo, plastic, TOY_SPACING, 300);
    mesh.castShadow = true;
    addStrip({
      world, range: 300, spacing: TOY_SPACING, meshes: [mesh],
      place: (slot) => {
        if (Math.floor(hash(slot, side + 11) * 5.5) !== k) return null; // some slots stay empty
        return {
          offset: side * (17 + hash(slot, side + 31) * 17), y: FLOOR_Y,
          scale: 0.8 + hash(slot, side + 41) * 0.5, rot: hash(slot, side + 61) * 6.28,
        };
      },
    });
  });
}

// ---------- Per-frame ----------
export function updateAnasTrack() {
  if (!world.visible) return;
  const d = roadState.distance;
  const first = Math.floor(d / TILE) - 3;
  let n = 0;
  for (let s = first; s < first + TOY_TILES; s++) {
    // Sheared rather than turned, so neighbours always share a whole edge
    const zNear = d - s * TILE, zFar = zNear - TILE;
    const xNear = roadCenterX(zNear), xFar = roadCenterX(zFar);
    const yNear = roadY(zNear), yFar = roadY(zFar);
    const x = (xNear + xFar) / 2, y = (yNear + yFar) / 2, z = (zNear + zFar) / 2;
    matrix.set(
      1, 0, (xNear - xFar) / TILE, x,
      0, 1, (yNear - yFar) / TILE, y,
      0, 0, 1, z,
      0, 0, 0, 1
    );
    const i = euclideanModulo(s + START_TILE, TOY_TILES);
    tiles.setMatrixAt(i, matrix);
    dashes.setMatrixAt(i, matrix);
    stickers.setMatrixAt(i, TILES[i][1] ? matrix : hidden);
    if (euclideanModulo(s + START_TILE, LAP_TILES) % PILLAR_EVERY === 0) n = updatePillars(s, x, y, z, n);
  }
  pillars.count = n;
  for (const m of [tiles, dashes, stickers, pillars]) m.instanceMatrix.needsUpdate = true;
  pillars.instanceColor.needsUpdate = true;
  updateGate();
  for (const { map, period } of floors) map.offset.y = (d / period) % 1;
}

updateAnasTrack();
