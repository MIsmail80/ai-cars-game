// ============================================================
//  Outfit art — paints the cloth of every outfit on canvases
//  Torso canvas: middle = front, left/right edges = back, top = neck.
//  Sleeve / leg canvas: middle = outer side, top = shoulder / hip.
// ============================================================

import { canvasTexture, seeded } from './sculpt.js';

export const TORSO_TOP = 1.235, TORSO_BOTTOM = 0.635;
const FONT = '"Arial Black", "Segoe UI Black", Impact, sans-serif';

function text(g, str, x, y, size, color, { outline, italic = true, max, spacing = 0, scaleX = 1 } = {}) {
  g.save();
  g.translate(x, y);
  g.scale(scaleX, 1);
  g.font = `${italic ? 'italic ' : ''}900 ${size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`;
  if (outline) {
    g.strokeStyle = outline;
    g.lineWidth = size * 0.16;
    g.lineJoin = 'round';
    g.strokeText(str, 0, 0, max);
  }
  g.fillStyle = color;
  g.fillText(str, 0, 0, max);
  g.restore();
}

function poly(g, points, color) {
  g.fillStyle = color;
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
}

const star = (g, x, y, r, color, turn = 0) => poly(g, Array.from({ length: 10 }, (_, i) => {
  const k = i % 2 ? r * 0.45 : r, a = i / 10 * Math.PI * 2 - Math.PI / 2 + turn;
  return [x + Math.cos(a) * k, y + Math.sin(a) * k];
}), color);

const bolt = (g, x, y, s, color) => poly(g, [[0.15, -1], [-0.55, 0.12], [-0.05, 0.12], [-0.25, 1], [0.55, -0.2], [0.05, -0.2], [0.4, -1]].map(([a, b]) => [x + a * s, y + b * s]), color);

function heart(g, x, y, s, color) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y + s * 0.85);
  g.bezierCurveTo(x - s * 1.5, y - s * 0.2, x - s * 0.7, y - s * 1.15, x, y - s * 0.35);
  g.bezierCurveTo(x + s * 0.7, y - s * 1.15, x + s * 1.5, y - s * 0.2, x, y + s * 0.85);
  g.fill();
}

function checker(g, x, y, w, h, n, a, b) {
  const c = w / n, rows = Math.max(1, Math.round(h / c));
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < n; i++) {
      g.fillStyle = (i + j) % 2 ? a : b;
      g.fillRect(x + i * c, y + j * h / rows, c + 1, h / rows + 1);
    }
  }
}

// row of stitches along a path
function stitch(g, points, color = 'rgba(0, 0, 0, 0.35)', width = 3, dash = [9, 6]) {
  g.save();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.setLineDash(dash);
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
  g.restore();
}

function patch(g, x, y, w, h, bg, str, color) {
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(x - w / 2, y - h / 2, w, h, h * 0.18);
  g.fill();
  stitch(g, [[x - w / 2 + 5, y - h / 2 + 5], [x + w / 2 - 5, y - h / 2 + 5], [x + w / 2 - 5, y + h / 2 - 5], [x - w / 2 + 5, y + h / 2 - 5], [x - w / 2 + 5, y - h / 2 + 5]], color, 2, [5, 4]);
  text(g, str, x, y + 2, h * 0.52, color, { max: w * 0.84 });
}

function zip(g, x, y0, y1, dark = '#1b1c20') {
  g.fillStyle = 'rgba(0, 0, 0, 0.28)';
  g.fillRect(x - 13, y0, 26, y1 - y0);
  g.fillStyle = dark;
  g.fillRect(x - 5, y0, 10, y1 - y0);
  g.fillStyle = '#c9ccd4';
  for (let y = y0; y < y1; y += 9) g.fillRect(x - (y % 18 < 9 ? 5 : 0), y, 5, 5);
  g.fillRect(x - 6, y0 + 26, 12, 34);
}

// scattered shapes that thin out along the canvas
function scatter(g, art, o, x, y, w, h, n, size, seed) {
  const rnd = seeded(seed);
  const colors = [o.second, o.accent, '#ffffff'];
  for (let i = 0; i < n; i++) {
    const px = x + rnd() * w, py = y + rnd() * h, s = size * (0.4 + rnd() * 0.8), c = colors[Math.floor(rnd() * 3)];
    if (art === 'stars') star(g, px, py, s, c, rnd() * 2);
    else if (art === 'hearts') heart(g, px, py, s * 0.8, c);
    else if (art === 'bolts') bolt(g, px, py, s * 1.2, c);
  }
}

// ---------- Torso ----------
function suitTorso(g, W, H, o, who, Y) {
  const m = W / 2;
  // shoulder yoke
  g.fillStyle = o.second;
  g.fillRect(0, 0, W, Y(1.135));
  g.fillStyle = o.accent;
  g.fillRect(0, Y(1.135), W, 16);
  // side panels that curve in at the waist
  for (const side of [0.25, 0.75]) {
    const x = W * side;
    poly(g, [[x - 150, Y(1.13)], [x + 150, Y(1.13)], [x + 70, Y(0.9)], [x + 130, H], [x - 130, H], [x - 70, Y(0.9)]], o.accent);
    poly(g, [[x - 118, Y(1.13)], [x + 118, Y(1.13)], [x + 44, Y(0.9)], [x + 100, H], [x - 100, H], [x - 44, Y(0.9)]], o.second);
    if (o.art === 'stripes') checker(g, x - 44, Y(1.02), 88, Y(0.8) - Y(1.02), 4, '#ffffff', '#15161b');
    else scatter(g, o.art, { ...o, second: o.main }, x - 60, Y(1.1), 120, H - Y(1.1), 26, 30, 7);
  }
  g.fillStyle = o.main; // the legs carry the side stripe on from the hips
  g.fillRect(0, Y(0.775), W, H);
  if (o.art !== 'stripes') scatter(g, o.art, o, m - 290, Y(0.86), 580, H - Y(0.86), 12, 30, 3);
  zip(g, m, 0, Y(0.70));
  // chest: name between two bars
  g.fillStyle = o.second;
  g.fillRect(m - 330, Y(1.098), 660, Y(1.02) - Y(1.098));
  g.fillStyle = o.accent;
  g.fillRect(m - 330, Y(1.098) - 8, 660, 8);
  g.fillRect(m - 330, Y(1.02), 660, 8);
  text(g, who.label, m, Y(1.058), 116, o.art === 'bolts' ? '#0c1016' : o.main, { max: 600, spacing: 4 });
  patch(g, m - 175, Y(0.975), 210, 62, o.accent, 'NIGHT RACER', o.art === 'hearts' ? '#ffffff' : o.second);
  text(g, who.number, m + 180, Y(0.965), 118, o.second, { outline: o.accent });
  // belt
  g.fillStyle = o.accent;
  g.fillRect(0, Y(0.915), W, Y(0.868) - Y(0.915));
  g.fillStyle = 'rgba(255, 255, 255, 0.14)';
  g.fillRect(0, Y(0.915), W, 6);
  g.fillStyle = '#cfd3da';
  g.fillRect(m - 58, Y(0.918), 116, Y(0.865) - Y(0.918));
  g.fillStyle = o.accent;
  g.fillRect(m - 40, Y(0.905), 80, Y(0.878) - Y(0.905));
  // back: name over the number (the seam is the middle of the back)
  for (const x of [0, W]) {
    text(g, who.label, x, Y(1.075), 96, o.main, { max: 460, outline: o.second });
    text(g, who.number, x, Y(0.985), 200, o.second, { outline: o.accent });
  }
}

function crewTorso(g, W, H, o, who, Y) {
  const m = W / 2;
  // two broad diagonal bands
  poly(g, [[m - 420, Y(0.86)], [m + 420, Y(1.1)], [m + 420, Y(1.045)], [m - 420, Y(0.805)]], o.second);
  poly(g, [[m - 420, Y(0.875)], [m + 420, Y(1.115)], [m + 420, Y(1.103)], [m - 420, Y(0.863)]], o.accent);
  text(g, who.label, m, Y(1.065), 128, o.accent, { outline: '#0d1c4e', max: 560 });
  text(g, 'RACING TEAM', m, Y(1.005), 50, o.accent, { max: 480, outline: '#0d1c4e' });
  text(g, who.number, m + 130, Y(0.885), 175, o.accent, { outline: '#0d1c4e' });
  for (const x of [0, W]) {
    text(g, 'PIT CREW', x, Y(1.07), 92, o.accent, { max: 520 });
    text(g, who.number, x, Y(0.96), 210, o.second, { outline: o.accent });
  }
  pants(g, W, H, o, Y, 0.795);
}

function pants(g, W, H, o, Y, from) {
  g.fillStyle = o.pants;
  g.fillRect(0, Y(from), W, H);
  const m = W / 2;
  stitch(g, [[m, Y(from)], [m, H]], 'rgba(0, 0, 0, 0.5)', 4, [100, 0]);
  for (const s of [-1, 1]) stitch(g, [[m + s * 190, Y(from)], [m + s * 330, Y(from) + 90]], 'rgba(255, 255, 255, 0.35)', 4, [12, 7]);
}

function jacketTorso(g, W, H, o, who, Y) {
  const m = W / 2, girl = o.cut === 'skirt';
  if (girl) { // coloured yoke like a varsity jacket
    g.fillStyle = o.second;
    g.fillRect(0, 0, W, Y(1.125));
    g.fillStyle = o.accent;
    g.fillRect(0, Y(1.125), W, 14);
    g.fillRect(0, Y(1.125) + 24, W, 8);
  } else { // quilted panels
    for (let y = 1.13; y > 0.86; y -= 0.055) {
      g.fillStyle = 'rgba(0, 0, 0, 0.35)';
      g.fillRect(0, Y(y), W, 7);
      g.fillStyle = 'rgba(255, 255, 255, 0.07)';
      g.fillRect(0, Y(y) + 7, W, 10);
    }
  }
  zip(g, m, 0, Y(0.8));
  if (girl) {
    text(g, who.number, m - 185, Y(1.04), 170, o.second, { outline: o.accent });
    heart(g, m + 180, Y(1.045), 62, o.second);
    star(g, m + 180, Y(1.045), 30, '#ffd75e');
    text(g, who.label, m, Y(0.945), 84, o.accent, { max: 520 });
    checker(g, m - 330, Y(0.895), 660, 50, 26, o.accent, '#ffffff');
  } else {
    text(g, 'MY', m + 175, Y(1.07), 74, o.accent, { italic: false });
    text(g, 'TRACK', m + 185, Y(1.035), 62, o.accent, { italic: false, max: 210 });
    patch(g, m - 190, Y(1.05), 190, 74, '#c8372d', who.label, '#ffffff');
    text(g, who.number, m - 190, Y(0.985), 104, o.accent);
    for (const s of [-1, 1]) { // piped pockets
      g.strokeStyle = o.accent;
      g.lineWidth = 7;
      g.strokeRect(m + s * 205 - 100, Y(0.94), 200, Y(0.855) - Y(0.94));
    }
  }
  for (const x of [0, W]) {
    text(g, who.label, x, Y(1.06), 110, girl ? '#ffffff' : o.accent, { max: 500, outline: girl ? o.accent : undefined });
    text(g, who.number, x, Y(0.955), 210, girl ? o.second : o.accent, { outline: girl ? o.accent : o.second });
  }
  // ribbed hem, then the trousers or leggings below it
  g.fillStyle = o.second;
  g.fillRect(0, Y(0.835), W, H);
  g.fillStyle = 'rgba(255, 255, 255, 0.1)';
  for (let x = 0; x < W; x += 16) g.fillRect(x, Y(0.835), 6, Y(0.795) - Y(0.835));
  pants(g, W, H, o, Y, 0.795);
}

function overallTorso(g, W, H, o, who, Y) {
  const m = W / 2;
  g.fillStyle = o.second;
  g.fillRect(0, 0, W, H);
  // small print on the shirt
  for (const s of [-1, 1]) star(g, m + s * 270, Y(1.1), 26, o.accent);
  // bib, straps and the lower half
  g.fillStyle = o.main;
  g.fillRect(0, Y(0.93), W, H);
  poly(g, [[m - 200, Y(1.075)], [m + 200, Y(1.075)], [m + 255, Y(0.925)], [m - 255, Y(0.925)]], o.main);
  poly(g, [[-200, Y(1.04)], [200, Y(1.04)], [260, Y(0.92)], [-260, Y(0.92)]], o.main);
  poly(g, [[W - 200, Y(1.04)], [W + 200, Y(1.04)], [W + 260, Y(0.92)], [W - 260, Y(0.92)]], o.main);
  for (const s of [-1, 1]) {
    poly(g, [[m + s * 145, Y(1.075) + 10], [m + s * 200, Y(1.075) + 10], [m + s * 290, 0], [m + s * 215, 0]], o.main);
    const b = s < 0 ? 0 : W;
    poly(g, [[b - s * 120, Y(1.04) + 10], [b - s * 180, Y(1.04) + 10], [b - s * 290, 0], [b - s * 215, 0]], o.main);
    g.fillStyle = '#d9b45c'; // buckles
    g.beginPath();
    g.arc(m + s * 172, Y(1.062), 21, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(80, 50, 10, 0.5)';
    g.beginPath();
    g.arc(m + s * 172, Y(1.062), 9, 0, Math.PI * 2);
    g.fill();
  }
  const line = 'rgba(255, 255, 255, 0.55)';
  stitch(g, [[m - 236, Y(0.94)], [m - 186, Y(1.067)], [m + 186, Y(1.067)], [m + 236, Y(0.94)]], line, 4);
  g.fillStyle = 'rgba(0, 0, 0, 0.16)';
  g.fillRect(m - 125, Y(1.03), 250, Y(0.955) - Y(1.03));
  stitch(g, [[m - 118, Y(1.026)], [m - 118, Y(0.96)], [m + 118, Y(0.96)], [m + 118, Y(1.026)], [m - 118, Y(1.026)]], line, 4);
  patch(g, m, Y(0.993), 200, 84, o.accent, who.label, '#ffffff');
  g.fillStyle = 'rgba(0, 0, 0, 0.22)';
  g.fillRect(0, Y(0.925), W, 8);
  g.fillRect(0, Y(0.885), W, 6);
  text(g, who.number, m - 210, Y(0.83), 120, '#ffd75e', { outline: '#33452f' });
  checker(g, m + 130, Y(0.85), 150, 76, 6, '#ffffff', '#1c1f1c');
  for (const x of [0, W]) text(g, 'RACING', x, Y(0.985), 78, '#ffffff', { max: 360 });
}

const TORSO = { suit: suitTorso, crew: crewTorso, jacket: jacketTorso, skirt: jacketTorso, overall: overallTorso };

// soft shading that suggests folds, shared by every part
function shade(g, W, H, seed, strength = 0.05) {
  const rnd = seeded(seed);
  g.save();
  g.filter = 'blur(9px)';
  for (let i = 0; i < 46; i++) {
    const x = rnd() * W, y = rnd() * H, len = W * (0.05 + rnd() * 0.12);
    g.strokeStyle = rnd() < 0.55 ? `rgba(0, 0, 0, ${strength * 1.6})` : `rgba(255, 255, 255, ${strength})`;
    g.lineWidth = 9 + rnd() * 12;
    g.beginPath();
    g.moveTo(x - len, y);
    g.quadraticCurveTo(x, y + (rnd() - 0.5) * 60, x + len, y + (rnd() - 0.5) * 70);
    g.stroke();
  }
  g.restore();
}

export const torsoTexture = (o, who) => canvasTexture(2048, 1024, (g, W, H) => {
  g.fillStyle = o.main;
  g.fillRect(0, 0, W, H);
  TORSO[o.cut](g, W, H, o, who, y => (TORSO_TOP - y) / (TORSO_TOP - TORSO_BOTTOM) * H);
  shade(g, W, H, 21);
});

// ---------- Sleeves ----------
export const sleeveTexture = (o, who) => canvasTexture(512, 1024, (g, W, H) => {
  const m = W / 2;
  g.fillStyle = o.main;
  g.fillRect(0, 0, W, H);
  if (o.cut === 'suit') {
    g.fillStyle = o.second;
    g.fillRect(0, 0, W, 270);
    poly(g, [[m - 70, 250], [m + 70, 250], [m + 44, H], [m - 44, H]], o.accent);
    poly(g, [[m - 54, 250], [m + 54, 250], [m + 30, H], [m - 30, H]], o.second);
    g.fillStyle = o.accent;
    g.fillRect(0, 262, W, 14);
    text(g, who.number, m, 185, 88, o.main, { outline: o.second });
    if (o.art === 'stripes') checker(g, 0, 640, W, 72, 14, '#ffffff', '#15161b');
    else scatter(g, o.art, { ...o, second: o.main }, m - 34, 320, 68, 600, 12, 24, 5);
    if (o.art !== 'stripes') scatter(g, o.art, o, 0, 640, W, 330, 14, 26, 9);
    g.fillStyle = o.accent;
    g.fillRect(0, H - 60, W, 60);
  } else if (o.cut === 'jacket') {
    for (let y = 120; y < H - 60; y += 92) {
      g.fillStyle = 'rgba(0, 0, 0, 0.35)';
      g.fillRect(0, y, W, 6);
      g.fillStyle = 'rgba(255, 255, 255, 0.07)';
      g.fillRect(0, y + 6, W, 10);
    }
    // lettered tape down the arm
    g.fillStyle = o.second;
    g.fillRect(m - 32, 0, 64, H);
    g.save();
    g.translate(m, H / 2 + 60);
    g.rotate(Math.PI / 2);
    text(g, `NIGHT RACER · ${who.number} · NIGHT RACER`, 0, 3, 44, o.accent, { italic: false, max: 860 });
    g.restore();
    g.fillStyle = o.second;
    g.fillRect(0, H - 80, W, 80);
  } else if (o.cut === 'skirt') {
    g.fillStyle = o.second;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffffff';
    g.fillRect(m - 52, 0, 18, H);
    g.fillRect(m + 34, 0, 18, H);
    star(g, m, 330, 60, '#ffd75e');
    g.fillStyle = o.accent;
    g.fillRect(0, H - 84, W, 84);
    g.fillStyle = '#ffffff';
    g.fillRect(0, H - 60, W, 12);
  } else { // short sleeves
    g.fillStyle = o.cut === 'overall' ? o.second : o.main;
    g.fillRect(0, 0, W, H);
    g.fillStyle = o.cut === 'overall' ? o.accent : o.second;
    g.fillRect(0, H - 150, W, 150);
    g.fillStyle = o.cut === 'overall' ? '#ffffff' : o.accent;
    g.fillRect(0, H - 170, W, 26);
    text(g, who.number, m, H - 420, 230, o.cut === 'overall' ? o.main : o.accent, {});
  }
  shade(g, W, H, 33);
});

// ---------- Legs ----------
export const legTexture = (o, who) => canvasTexture(512, 1024, (g, W, H) => {
  const m = W / 2;
  g.fillStyle = o.pants ?? o.main;
  g.fillRect(0, 0, W, H);
  if (o.cut === 'suit') {
    poly(g, [[m - 84, 0], [m + 84, 0], [m + 48, H], [m - 48, H]], o.accent);
    poly(g, [[m - 66, 0], [m + 66, 0], [m + 34, H], [m - 34, H]], o.second);
    if (o.art !== 'stripes') scatter(g, o.art, { ...o, second: o.main }, m - 40, 30, 80, 900, 18, 26, 13);
    else checker(g, m - 40, 430, 80, 210, 4, '#ffffff', '#15161b');
    // knee pads sit on the front, a quarter turn from the middle, on both legs
    for (const x of [W * 0.25, W * 0.75]) {
      g.fillStyle = 'rgba(0, 0, 0, 0.22)';
      g.beginPath();
      g.roundRect(x - 58, 450, 116, 150, 26);
      g.fill();
      for (let y = 480; y < 590; y += 26) stitch(g, [[x - 46, y], [x + 46, y]], 'rgba(255, 255, 255, 0.3)', 3, [7, 5]);
    }
  } else if (o.cut === 'jacket') { // faded jeans
    g.filter = 'blur(26px)';
    for (const x of [W * 0.25, W * 0.75]) {
      g.fillStyle = 'rgba(214, 228, 240, 0.5)';
      g.fillRect(x - 40, 120, 80, 520);
    }
    g.filter = 'none';
    const rnd = seeded(4);
    g.lineWidth = 1.4;
    for (let i = 0; i < 1500; i++) {
      g.strokeStyle = rnd() < 0.5 ? 'rgba(255, 255, 255, 0.09)' : 'rgba(10, 20, 45, 0.11)';
      const x = rnd() * W, y = rnd() * H;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 3, y + 18);
      g.stroke();
    }
    stitch(g, [[m, 0], [m, H]], '#d9a25a', 4, [10, 6]);
    g.fillStyle = 'rgba(210, 226, 240, 0.35)';
    g.fillRect(0, H - 60, W, 60);
  } else if (o.cut === 'crew') {
    g.fillStyle = o.second;
    g.fillRect(m - 20, 0, 40, H);
    g.fillStyle = 'rgba(0, 0, 0, 0.3)';
    g.fillRect(m - 92, 300, 184, 210);
    g.fillStyle = o.pants;
    g.fillRect(m - 86, 306, 172, 198);
    stitch(g, [[m - 78, 360], [m + 78, 360]], 'rgba(255, 255, 255, 0.4)');
    text(g, who.number, m, 435, 88, o.second);
  } else if (o.cut === 'overall') {
    stitch(g, [[m - 12, 0], [m - 12, H]], 'rgba(255, 255, 255, 0.4)');
    patch(g, W * 0.25, 500, 116, 116, o.accent, '★', '#ffffff');
    patch(g, W * 0.75, 500, 116, 116, '#ffd75e', '★', '#33452f');
    g.fillStyle = 'rgba(255, 255, 255, 0.32)';
    g.fillRect(0, H - 90, W, 90);
  } else { // leggings
    g.fillStyle = o.second;
    g.fillRect(m - 26, 0, 52, H);
    g.fillStyle = '#ffffff';
    g.fillRect(m - 6, 0, 12, H);
  }
  shade(g, W, H, 45);
});

export const skirtTexture = o => canvasTexture(1024, 256, (g, W, H) => {
  g.fillStyle = o.second;
  g.fillRect(0, 0, W, H);
  checker(g, 0, H - 74, W, 44, 64, '#ffffff', o.accent);
  g.fillStyle = 'rgba(0, 0, 0, 0.2)';
  g.fillRect(0, 0, W, 26);
});

export const helmetTexture = (o, who) => canvasTexture(1024, 512, (g, W, H) => {
  const m = W / 2;
  g.fillStyle = o.main;
  g.fillRect(0, 0, W, H);
  g.fillStyle = o.second;
  g.fillRect(0, H * 0.6, W, H);
  g.fillStyle = o.accent;
  g.fillRect(0, H * 0.58, W, 12);
  for (const x of [m, 0, W]) {
    g.fillStyle = o.second;
    g.fillRect(x - 44, 0, 88, H * 0.58);
  }
  if (o.art !== 'stripes') scatter(g, o.art, o, 0, 90, W, 200, 26, 26, 17);
  for (const x of [W * 0.25, W * 0.75]) text(g, who.number, x, H * 0.44, 120, '#ffffff', { outline: o.accent });
});
