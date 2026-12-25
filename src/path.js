// ============================================================
//  Path — a closed 3D circuit: turns, loops, and jumps
//  The game itself always runs on a straight flat road (see road.js). A track
//  with a path bends that road through space: frame(d) is the place and
//  direction of the road at distance d.
// ============================================================

import * as THREE from 'three';

const { lerp, euclideanModulo, degToRad, smoothstep } = THREE.MathUtils;

const STEP = 0.1;       // integration step
const EASE = 0.2;       // share of a turn or loop spent easing in, and again out
const BANK = 0.16;      // lean of the road in turns (radians)
const HALF_ROAD = 7.6;

// Curvature along a bend: 0 → 1 → 0, so nothing on the road jerks
const trapezoid = u => Math.min(1, u / EASE, (1 - u) / EASE);
// The integral of trapezoid(), scaled to end at 1
const bendLength = (angle, radius) => (Math.abs(angle) * radius) / (1 - EASE);

// ---------- Pieces ----------
//   straight  length — `fit` ones are stretched until the circuit closes
//   turn      degrees (+ left), radius
//   loop      radius, shift: how far to the right it comes out
//   jump      ramp, gap, rise — the road is missing over the gap
//   wave      length, rise, count of humps
function pieceLength(p) {
  if (p.type === 'turn') return bendLength(degToRad(p.degrees), p.radius);
  if (p.type === 'loop') return bendLength(Math.PI * 2, p.radius);
  if (p.type === 'jump') return p.ramp * 2 + p.gap;
  return p.length;
}

// Height over a jump: ramp, flight arc, and the mirrored ramp, with no kinks
function jumpHeight(p, s) {
  s = Math.min(s, p.ramp * 2 + p.gap - s);
  if (s < p.ramp) return p.rise * (s / p.ramp) ** 2;
  const x = s - p.ramp, slope = (2 * p.rise) / p.ramp;
  return p.rise + slope * x * (1 - x / p.gap);
}

function heightAt(p, s) {
  if (p.type === 'jump') return jumpHeight(p, s);
  if (p.type === 'wave') return p.rise * (0.5 - 0.5 * Math.cos((s / p.length) * Math.PI * 2 * p.count));
  return 0;
}

// Walk along the pieces; visit(point) is called at every integration step
function walk(pieces, visit) {
  let x = 0, z = 0, yaw = 0;
  for (const p of pieces) {
    const length = pieceLength(p);
    const n = Math.max(1, Math.round(length / STEP));
    const ds = length / n;
    const yaw0 = yaw;
    let pitch = 0, y = 0;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      let bank = 0;
      if (p.type === 'turn') {
        const k = trapezoid(u);
        bank = Math.sign(p.degrees) * smoothstep(k, 0, 1) * BANK;
        visit?.({ p, u: i / n, x, y: y + Math.abs(Math.sin(bank)) * HALF_ROAD, z, yaw, pitch, bank, bend: k });
        yaw += (Math.sign(p.degrees) * k * ds) / p.radius;
      } else {
        if (p.type === 'jump' || p.type === 'wave') {
          y = heightAt(p, (i / n) * length);
          pitch = Math.atan((heightAt(p, u * length) - y) / (ds / 2));
        }
        visit?.({ p, u: i / n, x, y, z, yaw, pitch, bank, bend: 0 });
        if (p.type === 'loop') pitch += (trapezoid(u) * ds) / p.radius;
      }
      const forward = p.type === 'jump' || p.type === 'wave' ? ds : Math.cos(pitch) * ds;
      const side = p.type === 'loop' ? p.shift * (smoothstep((i + 1) / n, 0, 1) - smoothstep(i / n, 0, 1)) : 0;
      x += -Math.sin(yaw) * forward + Math.cos(yaw) * side;
      z += -Math.cos(yaw) * forward - Math.sin(yaw) * side;
      if (p.type === 'loop') y += Math.sin(pitch) * ds;
    }
    if (p.type === 'turn') yaw = yaw0 + degToRad(p.degrees); // no drift from rounding
  }
  return { x, z };
}

// Stretch the two `fit` straights (at right angles) so the end meets the start
function closeCircuit(pieces) {
  const end = walk(pieces);
  let yaw = 0;
  for (const p of pieces) {
    if (p.fit) {
      const missing = Math.sin(yaw) * end.x + Math.cos(yaw) * end.z;
      p.length += missing;
      if (p.length < 5) throw new Error(`Circuit does not close: a fit straight would be ${p.length.toFixed(0)} long`);
    }
    if (p.type === 'turn') yaw += degToRad(p.degrees);
  }
}

// ---------- Path ----------
const _right = new THREE.Vector3(), _up = new THREE.Vector3(), _ahead = new THREE.Vector3(), _pos = new THREE.Vector3();

export function buildPath(layout) {
  const pieces = layout.map(p => ({ ...p }));
  closeCircuit(pieces);

  // dense points → samples one unit apart along the real length of the road
  const points = [];
  walk(pieces, pt => points.push(pt));
  points.push({ ...points[0], yaw: Math.round(points.at(-1).yaw / (Math.PI * 2)) * Math.PI * 2, u: 1, p: pieces.at(-1) });
  const at = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    at.push(at[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
    if (b.p !== a.p || i === points.length - 1) { a.p.end = at[i]; if (b.p !== a.p) b.p.start = at[i]; }
  }
  pieces[0].start = 0;
  const lap = at.at(-1);
  const count = Math.round(lap), unit = lap / count;

  const pos = [], up = [], yaws = [], bends = [];
  for (let i = 0, j = 0; i <= count; i++) {
    const d = Math.min(i * unit, lap);
    while (j < points.length - 2 && at[j + 1] < d) j++;
    const a = points[j], b = points[j + 1];
    const k = THREE.MathUtils.clamp((d - at[j]) / (at[j + 1] - at[j]), 0, 1);
    pos.push(new THREE.Vector3(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k)));
    // up of a road that is level sideways, then banked
    const { yaw, pitch, bank } = a;
    _ahead.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    up.push(new THREE.Vector3(Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch))
      .applyAxisAngle(_ahead, -bank));
    yaws.push(yaw);
    bends.push(a.bend);
  }
  const total = yaws[count] - yaws[0];

  // where the road stops and starts again at each jump
  for (const p of pieces) {
    if (p.type !== 'jump') continue;
    let ramp = 0;
    for (let i = 0; i < 100; i++) {
      const a = (i / 100) * p.ramp, b = a + p.ramp / 100;
      ramp += Math.hypot(b - a, jumpHeight(p, b) - jumpHeight(p, a));
    }
    p.gapFrom = p.start + ramp;
    p.gapTo = p.end - ramp;
  }

  const wrap = d => euclideanModulo(d, lap);
  const read = (list, d) => {
    const f = wrap(d) / unit, i = Math.min(count - 1, Math.floor(f));
    return [list[i], list[i + 1], f - i];
  };

  const path = {
    pieces, lap,

    // Matrix of the road at distance d: x to the right, y off the surface, -z ahead
    frame(d, out) {
      path.point(d, _pos);
      const [a, b, k] = read(up, d);
      _up.lerpVectors(a, b, k);
      const [p, q] = read(pos, d);
      const [r, s, m] = read(pos, d + unit);
      _ahead.subVectors(q, p).lerp(_right.subVectors(s, r), m).normalize();
      _right.crossVectors(_ahead, _up).normalize();
      _up.crossVectors(_right, _ahead);
      return out.makeBasis(_right, _up, _ahead.negate()).setPosition(_pos);
    },
    point(d, out) {
      const [a, b, k] = read(pos, d);
      return out.lerpVectors(a, b, k);
    },
    // Direction seen from above; keeps growing from lap to lap
    yaw(d) {
      const [a, b, k] = read(yaws, d);
      return lerp(a, b, k) + Math.floor(d / lap) * total;
    },
    // 0 on the straight → 1 deep in a turn
    bend(d) {
      const [a, b, k] = read(bends, d);
      return lerp(a, b, k);
    },
    piece(d) {
      const w = wrap(d);
      return pieces.find(p => w < p.end) ?? pieces.at(-1);
    },
    // Over the gap of a jump: there is no road
    inAir(d) {
      const p = path.piece(d), w = wrap(d);
      return p.type === 'jump' && w > p.gapFrom && w < p.gapTo;
    },
    // Flat enough for cones and oil
    isFlat: d => ['straight', 'turn'].includes(path.piece(d).type),
  };
  return path;
}
