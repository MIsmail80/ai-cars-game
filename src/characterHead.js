// ============================================================
//  Character head — sculpted face, eyes, ears and hair
//  Units: the skull is 2 high, centred on the origin, facing +Z.
//  The proportions in characters.js were measured from real faces; no photos
//  are used here: everything is modelled and painted.
// ============================================================

import * as THREE from 'three';
import { tint, merge } from './geo.js';
import { grid, Strands, canvasTexture, seeded } from './sculpt.js';

const { smoothstep, lerp, degToRad: rad, clamp } = THREE.MathUtils;
const bump = (x, s) => Math.exp(-(x * x) / (2 * s * s));

// smooth curve through [x, y] points
function curveAt(points, x) {
  const n = points.length;
  if (x <= points[0][0]) return points[0][1];
  if (x >= points[n - 1][0]) return points[n - 1][1];
  let i = 1;
  while (x > points[i][0]) i++;
  const [x1, y1] = points[i - 1], [x2, y2] = points[i];
  const [x0, y0] = points[i - 2] ?? [2 * x1 - x2, y1], [x3, y3] = points[i + 1] ?? [2 * x2 - x1, y2];
  const t = (x - x1) / (x2 - x1), w = x2 - x1;
  const m1 = (y2 - y0) / (x2 - x0) * w, m2 = (y3 - y1) / (x3 - x1) * w;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y1 + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * y2 + (t3 - t2) * m2;
}

// ---------- Skull and face surface: unit direction → point ----------
// how far the face reaches forward at each height, as a share of the round skull
const DEPTH = [[-1, 1.5], [-0.94, 1.34], [-0.82, 1.06], [-0.62, 0.87], [-0.4, 0.81], [-0.1, 0.78], [0.35, 0.82], [0.7, 0.82], [1, 0.8]];

// height of the features above the smooth face, seen from the front
function relief(f, x, y) {
  const ax = Math.abs(x), { eye, nose, mouth } = f;
  let h = f.forehead * bump(x, 0.3) * bump(y - 0.42, 0.2);
  h -= f.socket * bump(ax - eye.x, 0.105) * bump(y - eye.y - 0.015, 0.075);
  h += f.ridge * bump(ax - 0.27, 0.13) * bump(y - eye.y - 0.17, 0.05);             // brow
  const down = clamp((eye.y + 0.04 - y) / (eye.y + 0.04 - nose.y), 0, 1);       // 0 between the eyes, 1 at the tip
  h += (0.024 + nose.bridge * down) * bump(x, lerp(0.062, 0.085, down)) * smoothstep(y, nose.y - 0.03, nose.y + 0.1) * (1 - smoothstep(y, eye.y + 0.02, eye.y + 0.2));
  h += nose.tip * bump(x, nose.width * 0.6) * bump(y - nose.y + 0.012, y > nose.y - 0.012 ? 0.088 : 0.052);
  h += nose.wings * bump(ax - nose.width * 0.72, nose.width * 0.29) * bump(y - nose.y + 0.006, 0.042);
  h -= 0.007 * bump(ax - nose.width * 1.14, 0.022) * bump(y - nose.y + 0.02, 0.05); // crease beside the wings
  // round smiling cheeks, and the fold that runs down from the nose around them
  h += f.cheeks * bump(ax - 0.34, 0.11) * bump(y - (nose.y + 0.02), 0.115);
  const fold = lerp(nose.width + 0.03, mouth.width + 0.055, clamp((nose.y - y) / (nose.y - mouth.y), 0, 1));
  h -= (mouth.open ? 0.008 : 0.003) * bump(ax - fold, 0.026) * smoothstep(y, mouth.y - 0.05, mouth.y + 0.04) * (1 - smoothstep(y, nose.y - 0.03, nose.y + 0.03));
  // muzzle and lips
  const k = clamp(1 - (ax / mouth.width) ** 2, 0, 1), m = mouthCurves(f, k);
  h += 0.02 * bump(x, 0.2) * bump(y - m.top, 0.1);
  h += mouth.lips * 0.8 * bump(y - (m.lipTop + m.top) / 2, 0.017) * Math.sqrt(k);
  h += mouth.lips * 1.3 * bump(y - (m.lipBottom + m.bottom) / 2, 0.021) * Math.sqrt(k);
  h -= 0.012 * bump(y - (m.top + m.bottom) / 2, 0.022) * k;
  h -= 0.022 * bump(ax - mouth.width - 0.012, 0.022) * bump(y - mouth.y, 0.03);
  h -= 0.02 * bump(x, 0.12) * bump(y - m.lipBottom + 0.035, 0.028);
  h += f.chin * bump(x, 0.12) * bump(y + 0.87 * f.jaw, 0.075);
  return h;
}

// outlines of the smile; k = 0 at the corners, 1 in the middle
function mouthCurves({ mouth: m }, k) {
  const sag = Math.pow(k, 0.8);
  return {
    lipTop: m.y - m.sag * k + 0.034 * Math.pow(k, 0.6),
    top: m.y - m.sag * k,
    bottom: m.y - m.sag * k - m.open * sag,
    lipBottom: m.y - m.sag * k - (m.open + 0.05) * Math.pow(k, 0.7),
  };
}

// Where the eyeball sits, and how far the skin moves to meet the lids around it
const EYE_TURN = 0.12, RIM = 1.02, RIM_STEPS = 48;
const rimX = eye => eye.w * 1.16, rimY = eye => eye.h * 1.5;
function eyeSocket(f) {
  const { eye } = f, r = eye.w * 1.6, at = new THREE.Vector3();
  const faceZ = (x, y) => { // depth of the smooth face at a point seen from the front
    const el = Math.asin(y < 0 ? y / f.jaw : y);
    let az = 0.4;
    for (let i = 0; i < 14; i++) { headPoint(f, toDir(az, el), at); az += (x - at.x) * 1.2; }
    return at.z;
  };
  const s = { r, R: r * 1.045, x: eye.x - r * Math.sin(EYE_TURN), y: eye.y, z: faceZ(eye.x, eye.y) - r + eye.out };
  s.shift = Array.from({ length: RIM_STEPS }, (_, i) => {
    const a = (i / RIM_STEPS) * Math.PI * 2;
    const x = eye.x + Math.cos(a) * rimX(eye) * RIM, y = eye.y + eye.h * 0.12 + Math.sin(a) * rimY(eye) * RIM;
    return lidZ(s, x, y) - faceZ(x, y);
  });
  return s;
}
const lidZ = (s, x, y) => s.z + Math.sqrt(Math.max(s.R ** 2 - (x - s.x) ** 2 - (y - s.y) ** 2, 0)) + 0.003;

// Pull the skin around the eye onto the lids, so they join without a gap
function wrapEye({ eye }, s, x, y, z) {
  const ax = Math.abs(x), px = (ax - eye.x) / rimX(eye), py = (y - eye.y - eye.h * 0.12) / rimY(eye);
  const d = Math.hypot(px, py);
  if (d < RIM) return lidZ(s, ax, y);
  const reach = lerp(1.62, 2.6, smoothstep(px, -0.8, 0.8)); // stop short of the nose bridge
  if (d > reach) return z;
  const turn = (Math.atan2(py, px) / (Math.PI * 2) + 1) % 1 * RIM_STEPS, i = Math.floor(turn);
  const shift = lerp(s.shift[i % RIM_STEPS], s.shift[(i + 1) % RIM_STEPS], turn - i);
  return z + shift * (1 - smoothstep(d, RIM, reach));
}

// sockets: from eyeSocket(); without it the eyes are left as smooth hollows
function headPoint(f, d, out, sockets) {
  const ring = Math.hypot(d.x, d.z) || 1e-6;
  const sin = d.x / ring, cos = d.z / ring;
  let y = d.y < 0 ? d.y * f.jaw : d.y;
  const front = smoothstep(cos, -0.1, 0.55);
  // slightly boxy section: flatter face, rounder back
  const e = lerp(2, 2.25, front);
  const k = Math.pow(Math.pow(Math.abs(sin), e) + Math.pow(Math.abs(cos), e), -1 / e);
  const x = sin * k * ring * curveAt(f.width, y);
  let z = cos * k * ring * (cos > 0 ? curveAt(DEPTH, d.y) : 0.86 + 0.08 * bump(y - 0.2, 0.4));
  if (cos > 0.1) {
    z += relief(f, x, y) * smoothstep(cos, 0.1, 0.5);
    if (sockets) z = wrapEye(f, sockets, x, y, z);
  }
  // the underside climbs from the chin to the neck and the jaw corners
  if (y < -0.42) y += (-0.42 - y) * 0.62 * smoothstep(-cos, -0.5, 0.35);
  return out.set(x, y, z);
}

const dir = new THREE.Vector3();
const toDir = (az, el, out = dir) => out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));

// ---------- Painted face (projected from the front) ----------
const SPAN_X = 0.76, SPAN_Y = 1.1, FACE_W = 1024, FACE_H = 1480;

function paintFace(f, seed) {
  const rnd = seeded(seed);
  const { eye, nose, mouth } = f;
  return canvasTexture(FACE_W, FACE_H, (g, W, H) => {
    const X = x => (x / SPAN_X * 0.5 + 0.5) * W;
    const Y = y => (0.5 - y / SPAN_Y * 0.5) * H;
    const S = s => s / SPAN_X * 0.5 * W;
    g.fillStyle = f.skin;
    g.fillRect(0, 0, W, H);
    const soft = (x, y, rx, ry, color, alpha, turn = 0) => {
      g.save();
      g.translate(X(x), Y(y));
      g.rotate(turn);
      g.scale(S(rx), S(ry));
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      const n = parseInt(color.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].join();
      for (const [at, a] of [[0, 1], [0.3, 0.8], [0.6, 0.32], [1, 0]]) grad.addColorStop(at, `rgba(${c},${alpha * a})`);
      g.fillStyle = grad;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    };
    const shadow = f.shadow;
    for (const s of [-1, 1]) {
      soft(s * 0.33, nose.y + 0.03, 0.23, 0.2, f.blush, 0.5);
      soft(s * eye.x, eye.y + 0.01, eye.w * 1.7, eye.h * 2.6, shadow, 0.24);            // around the eye
      soft(s * (eye.x - 0.02), eye.y - eye.h * 1.75, eye.w * 0.9, 0.024, shadow, 0.2);  // under-eye fold
      soft(s * (eye.x - eye.w * 1.02), eye.y + 0.02, 0.05, 0.06, shadow, 0.08);          // beside the bridge
      soft(s * (nose.width * 1.06), nose.y - 0.01, 0.035, 0.055, shadow, 0.42);           // behind the nostril wing
      soft(s * nose.width * 0.42, nose.y - 0.05, 0.036, 0.018, '#6b2f26', 0.8, s * -0.3); // nostril
      soft(s * nose.width * 0.42, nose.y - 0.046, 0.022, 0.011, '#2c0f0c', 0.85, s * -0.3);
      soft(s * (mouth.width + 0.02), mouth.y + 0.003, 0.034, 0.036, shadow, 0.6);         // smile corner
      // fold from the nose to the corner of the smile
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        soft(s * (lerp(nose.width + 0.03, mouth.width + 0.06, t) + 0.018 * Math.sin(t * Math.PI)), lerp(nose.y, mouth.y - 0.01, t), 0.024, 0.024, shadow, (mouth.open ? 0.075 : 0.03) * Math.sin(Math.PI * (0.15 + t * 0.75)));
      }
    }
    soft(0, nose.y + 0.01, nose.width * 0.9, 0.075, f.blush, 0.34);
    soft(0, nose.y - 0.062, nose.width * 0.75, 0.024, shadow, 0.28);  // under the nose
    soft(0, (nose.y + mouth.y) / 2 - 0.02, 0.022, 0.05, shadow, 0.2); // philtrum
    soft(0, mouthCurves(f, 1).lipBottom - 0.035, 0.13, 0.032, shadow, 0.42);
    soft(0, -0.86 * f.jaw, 0.14, 0.09, f.blush, 0.16);

    // ---- mouth ----
    const w = mouth.width;
    const area = (a, b, inset, color) => {
      g.beginPath();
      for (let i = 0; i <= 40; i++) { const x = lerp(-w, w, i / 40) * inset; g.lineTo(X(x), Y(a(1 - (x / w) ** 2, x))); }
      for (let i = 40; i >= 0; i--) { const x = lerp(-w, w, i / 40) * inset; g.lineTo(X(x), Y(b(1 - (x / w) ** 2, x))); }
      g.closePath();
      g.fillStyle = color;
      g.fill();
    };
    const at = (k, key) => mouthCurves(f, Math.max(0, k))[key];
    const bow = x => -0.012 * bump(x, 0.018) + 0.006 * bump(Math.abs(x) - 0.045, 0.02); // cupid's bow
    g.filter = 'blur(3px)';
    area((k, x) => at(k, 'lipTop') + bow(x), k => at(k, 'lipBottom'), 1, f.lip);
    g.filter = 'blur(5px)';
    area(k => at(k, 'bottom') - 0.016 * k, k => at(k, 'lipBottom') + 0.018 * k, 0.6, f.lipLight);
    g.filter = 'blur(1.2px)';
    area(k => at(k, 'top') + 0.003, k => at(k, 'bottom') - 0.002, 0.985, '#54201f');
    if (mouth.open > 0.02) { // otherwise the lips are closed
    g.save();
    g.beginPath();
    for (let i = 0; i <= 40; i++) { const x = lerp(-w, w, i / 40) * 0.94; g.lineTo(X(x), Y(at(1 - (x / w) ** 2, 'top') - 0.003)); }
    for (let i = 40; i >= 0; i--) { const x = lerp(-w, w, i / 40) * 0.94, k = 1 - (x / w) ** 2; g.lineTo(X(x), Y(lerp(at(k, 'top'), at(k, 'bottom'), 0.88))); }
    g.clip();
    // small separate milk teeth, darker toward the corners
    const widths = [0.046, 0.039, 0.036, 0.034, 0.03, 0.03];
    for (const s of [-1, 1]) {
      let x = 0;
      widths.forEach((tw, i) => {
        const cx = s * (x + tw / 2), k = Math.max(0, 1 - (cx / w) ** 2);
        const y0 = at(k, 'top') + 0.02, y1 = lerp(at(k, 'top'), at(k, 'bottom'), [0.8, 0.7, 0.75, 0.68, 0.62, 0.58][i]);
        const v = 0.88 - i * 0.075;
        g.fillStyle = `rgb(${252 * v}, ${246 * v}, ${236 * v})`;
        g.beginPath();
        g.roundRect(X(cx - tw / 2 + 0.0005), Y(y0), S(tw - 0.001), Y(y1) - Y(y0), [0, 0, S(tw * 0.3), S(tw * 0.3)]);
        g.fill();
        x += tw;
      });
    }
    g.restore();
    }
    g.filter = 'blur(1.5px)';
    g.strokeStyle = 'rgba(120, 52, 46, 0.55)'; // line under the upper lip
    g.lineWidth = 3;
    g.beginPath();
    for (let i = 0; i <= 40; i++) { const x = lerp(-w, w, i / 40); g.lineTo(X(x), Y(at(1 - (x / w) ** 2, 'top'))); }
    g.stroke();
    g.filter = 'none';

    // ---- brows: soft base, then single hairs that follow the measured line ----
    g.lineCap = 'round';
    const { line, hairs, soft: browSoft } = f.brow, first = line[0][0], last = line[line.length - 1][0];
    const mid = line.map(([x, y]) => [x, y]), thick = line.map(([x, , t]) => [x, t]);
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 26; i++) {
        const x = lerp(first, last, i / 26);
        soft(s * x, curveAt(mid, x), 0.034, curveAt(thick, x) * 1.5, f.brow.color, browSoft * smoothstep(i, -3, 9));
      }
      g.strokeStyle = f.brow.color;
      for (let i = 0; i < hairs; i++) {
        const t = Math.pow(rnd(), 0.9), x = lerp(first, last, t);
        const off = (rnd() + rnd() - 1) * curveAt(thick, x);
        const slope = (curveAt(mid, x + 0.02) - curveAt(mid, x - 0.02)) / 0.04;
        const lean = Math.atan(slope) + lerp(0.95, 0.05, Math.min(1, t * 1.8)) - off * 9 * t, len = lerp(0.036, 0.05, t);
        g.globalAlpha = (0.22 + rnd() * 0.36) * smoothstep(t, -0.08, 0.3);
        g.lineWidth = 1.6 + rnd() * 1.1;
        const x0 = X(s * x), y0 = Y(curveAt(mid, x) + off);
        g.beginPath();
        g.moveTo(x0, y0);
        g.quadraticCurveTo(x0 + s * S(len * 0.6 * Math.cos(lean)), y0 - S(len * 0.6 * Math.sin(lean)), x0 + s * S(len), y0 - S(len * Math.sin(lean) * 0.75));
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    for (const [x, y, r] of f.moles ?? []) soft(x, y, r, r, '#5a3426', 0.85);

    // open the skin over the eyes: the eyeballs and lids sit just behind it
    g.globalCompositeOperation = 'destination-out';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(X(s * eye.x), Y(eye.y + eye.h * 0.12), S(eye.w * 1.16), S(eye.h * 1.5), -s * eye.tilt, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  });
}

// ---------- Eyes ----------
function eyeTexture(f, r) {
  return canvasTexture(1024, 512, (g) => {
    g.fillStyle = '#d8cec8';
    g.fillRect(0, 0, 1024, 512);
    // the front of a sphere's texture is at u = 0.25
    const angle = Math.asin(f.eye.iris / r), ry = angle / Math.PI * 512;
    g.translate(256, 256);
    // pink toward the corners
    for (const s of [-1, 1]) {
      const pink = g.createRadialGradient(s * 170, 0, 0, s * 170, 0, 100);
      pink.addColorStop(0, 'rgba(214, 140, 128, 0.75)');
      pink.addColorStop(1, 'rgba(214, 140, 128, 0)');
      g.fillStyle = pink;
      g.fillRect(-256, -256, 512, 512);
    }
    g.scale(ry, ry);
    const c = new THREE.Color(f.eye.color);
    const grad = g.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    const warm = c.clone().lerp(new THREE.Color('#8a5230'), 0.3);
    grad.addColorStop(0, `#${warm.getHexString()}`);
    grad.addColorStop(0.7, `#${c.getHexString()}`);
    grad.addColorStop(0.88, '#150b08');
    grad.addColorStop(0.95, 'rgba(21, 11, 8, 0.85)');
    grad.addColorStop(1, 'rgba(21, 11, 8, 0)');
    g.fillStyle = grad;
    g.fillRect(-1, -1, 2, 2);
    g.fillStyle = '#040202';
    g.beginPath();
    g.arc(0, 0, 0.46, 0, Math.PI * 2);
    g.fill();
    // shade cast by the upper lid
    g.setTransform(1, 0, 0, 1, 0, 0);
    const lidY = 256 - Math.asin(f.eye.h * 1.1 / r) / Math.PI * 512;
    const cast = g.createLinearGradient(0, lidY, 0, lidY + 46);
    cast.addColorStop(0, 'rgba(50, 24, 18, 0.7)');
    cast.addColorStop(1, 'rgba(50, 24, 18, 0)');
    g.fillStyle = cast;
    g.fillRect(0, 0, 1024, lidY + 46);
  });
}

function buildEyes(f, sockets, skinMat, own) {
  const { eye } = f;
  const group = new THREE.Group();
  const lids = [], balls = [];
  const { r, R, x: ex, z: ez } = sockets;
  const ballGeo = own(new THREE.SphereGeometry(r, 48, 32));
  const ballMat = own(new THREE.MeshPhysicalMaterial({
    map: own(eyeTexture(f, r)), roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.4,
  }));
  const glint = own(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const glintGeo = own(new THREE.SphereGeometry(1, 12, 10));
  const lashMat = own(new THREE.MeshStandardMaterial({ color: 0x140c0a, roughness: 0.8 }));
  const skin = new THREE.Color(f.skin), rim = new THREE.Color(f.shadow).lerp(skin, 0.3);

  for (const s of [-1, 1]) {
    const node = new THREE.Group();
    node.position.set(ex * s, eye.y, ez);
    node.rotation.y = s * EYE_TURN;
    const ball = new THREE.Mesh(ballGeo, ballMat);
    ball.rotation.y = -s * 0.03; // the gaze is nearly parallel
    ball.receiveShadow = true;
    balls.push(ball);
    node.add(ball);
    for (const [x, y, size] of [[-0.3, 0.38, 0.2], [0.34, -0.36, 0.09]]) { // catch lights, in iris radii
      const gx = x * eye.iris, gy = y * eye.iris, m = new THREE.Mesh(glintGeo, glint);
      m.position.set(gx, gy, Math.sqrt(r * r - gx * gx - gy * gy));
      m.scale.setScalar(size * eye.iris);
      m.scale.z *= 0.3;
      node.add(m);
    }

    // lids: shells over the eyeball whose edges meet in the corners (almond shape)
    const corner = Math.asin(eye.w / R);
    const upperPeak = Math.asin(eye.h * 1.12 / R), lowerPeak = Math.asin(eye.h * 0.88 / R);
    const edge = (a, top) => {
      const t = clamp(a * s / corner, -1, 1); // -1 = nose side, 1 = temple side
      const lean = top ? -0.12 : 0.16, c = 1 - ((t - lean * (1 - t * t)) ** 2);
      const open = 1 - eye.taper * smoothstep(t, -0.1, 1);
      return eye.tilt * t + open * (top ? upperPeak * Math.pow(Math.max(0, c), 0.72) : -lowerPeak * Math.pow(Math.max(0, c), 0.9));
    };
    const lid = (top) => {
      const nu = 52, nv = 18, color = [];
      const c = new THREE.Color();
      const geo = grid(nu, nv, (u, v, out) => {
        const a = (u - 0.5) * rad(190), e = edge(a, top);
        const d = top ? 1 - v : v;                       // 0 at the rim
        const elv = lerp(e, top ? rad(95) : -rad(95), d * d * 0.35 + d * 0.65);
        toDir(a, elv, out).multiplyScalar(R + 0.004 * smoothstep(d, 0, 0.1));
        c.copy(rim).lerp(skin, smoothstep(d, 0, top ? 0.3 : 0.22));
        color.push(c.r, c.g, c.b);
      });
      geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      const mesh = new THREE.Mesh(own(geo), skinMat);
      node.add(mesh);
      return mesh;
    };
    const upper = lid(true);
    lid(false);
    lids.push(upper);

    // lash line along the rim, heavier toward the temple
    const lashes = new Strands(), ink = new THREE.Color(0x140c0a);
    const rimPoint = (a, out, lift = 0) => toDir(a, edge(a, true) + lift, out).multiplyScalar(R + 0.004);
    lashes.add((t, out) => rimPoint(s * lerp(-corner, corner * 1.04, t), out), t => eye.line * (0.35 + 0.65 * Math.pow(t, 0.7)) * Math.min(1, (1 - t) * 9 + 0.15), ink, { steps: 32, flat: 0.8 });
    const count = eye.lashes > 0.5 ? 22 : 16, root = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const k = i / (count - 1), len = 0.055 * eye.lashes * lerp(0.55, 1, k);
      const base = rimPoint(s * lerp(-corner * 0.75, corner * 0.98, k), root).clone();
      lashes.add((t, out) => {
        out.copy(base);
        out.x += s * len * t * lerp(-0.25, 0.85, k);
        out.y += len * (t * t * 0.75 - t * 0.12);
        out.z += len * t * 0.8;
      }, t => 0.0034 * (1 - t * 0.85), ink, { steps: 5, sides: 4, flat: 1 });
    }
    upper.add(new THREE.Mesh(own(lashes.build()), lashMat));
    group.add(node);
  }
  return { group, lids, balls };
}

// ---------- Ears ----------
function earGeometry(f, side) {
  const skin = new THREE.Color(f.skin), warm = new THREE.Color(f.blush);
  const geo = grid(36, 24, (u, v, out) => {
    const a = u * Math.PI * 2, el = (0.5 - v) * Math.PI;
    let x = Math.cos(el) * Math.sin(a), y = Math.sin(el), z = Math.cos(el) * Math.cos(a);
    const r = Math.hypot(y, z);                      // distance from the middle of the ear
    const outer = x > 0 ? 1 : 0;
    const bowl = outer * (0.1 * bump(r - 0.82, 0.14) - 0.12 * bump(r - 0.35, 0.28));
    const wide = 1 - 0.3 * smoothstep(-y, -0.1, 1);  // narrower toward the lobe
    out.set(x * 0.05 + bowl * 0.5, y * 0.235, z * 0.14 * wide);
  }, { closed: true });
  const p = geo.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) {
    const c = skin.clone().lerp(warm, 0.22 + 0.35 * bump(Math.hypot(p.getY(i) / 0.2, p.getZ(i) / 0.13) - 0.3, 0.3));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.scale(f.ears.size, f.ears.size, f.ears.size);
  geo.rotateY(-f.ears.out); // the back edge stands off the head
  geo.rotateZ(-0.14);
  geo.translate(f.ears.x, -0.2, -0.06);
  if (side < 0) {
    geo.scale(-1, 1, 1);
    const ix = geo.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    geo.computeVertexNormals();
  }
  return geo;
}

// ---------- Hair ----------
function hairKit(f, hair) {
  const base = new THREE.Color(hair.color), shine = new THREE.Color(hair.shine);
  const rnd = seeded(11);
  return {
    rnd, base,
    color: () => base.clone().lerp(shine, rnd() ** 2 * 0.75),
    // point above the scalp, `lift` out from the surface
    scalp(d, lift, out) { return headPoint(f, d, out).multiplyScalar(1 + lift); },
    // solid layer under the strands, down to the hairline el = edge(az)
    cap(edge, lift, paint) {
      const geo = grid(144, 40, (u, v, out) => {
        const az = (u - 0.5) * Math.PI * 2;
        toDir(az, lerp(Math.PI / 2, edge(az), v));
        this.scalp(dir, lift(az, v), out);
      }, { closed: true });
      const col = [];
      for (let j = 0; j <= 40; j++) {
        for (let i = 0; i <= 144; i++) {
          const c = paint?.((i / 144 - 0.5) * Math.PI * 2, j / 40) ?? base;
          col.push(c.r, c.g, c.b);
        }
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return geo;
    },
  };
}

const deg = THREE.MathUtils.radToDeg;
// piecewise-linear lookup in degrees
function table(points, x) {
  let i = 1;
  while (i < points.length - 1 && x > points[i][0]) i++;
  const [x0, y0] = points[i - 1], [x1, y1] = points[i];
  return lerp(y0, y1, smoothstep(x, x0, x1));
}

// Straight, thick hair: many fine locks from the crown, the fringe swept across the forehead
function fringeHair(f, hair) {
  const kit = hairKit(f, hair), { rnd } = kit;
  const PART = 24; // degrees toward his left
  const edge = az => rad(table([[-180, -32], [-134, -24], [-112, 6], [-84, 0], [-70, 20], [-40, 34], [PART, 38], [58, 24], [84, 0], [112, 6], [134, -24], [180, -32]], deg(az)));
  const parts = [kit.cap(edge, (az, v) => 0.015 + 0.1 * Math.pow(1 - v, 0.5))];
  const strands = new Strands();
  const from = new THREE.Vector3(), to = new THREE.Vector3(), d = new THREE.Vector3();

  const lock = (azS, elS, azE, elE, lift, width, tipLift = 0.05) => {
    toDir(rad(azS), rad(elS), from);
    toDir(rad(azE), rad(elE), to);
    const a = from.clone(), b = to.clone(), wave = (rnd() - 0.5) * 0.07;
    strands.add((s, out) => {
      d.copy(a).lerp(b, s).normalize();
      d.x += Math.sin(s * Math.PI) * wave;
      const up = lerp(0.1, tipLift, s) + lift * Math.pow(Math.sin(Math.PI * Math.min(1, s * 0.86 + 0.1)), 0.8);
      kit.scalp(d.normalize(), up, out);
    }, s => width * Math.pow(Math.sin(Math.PI * (0.14 + s * 0.85)), 0.6), kit.color(), { steps: 12, sides: 5, flat: 0.32 });
  };

  // back and sides, in layers from the nape up to the crown
  const low = [[-180, -38], [-134, -34], [-112, -14], [-88, -7], [-70, -2], [-58, 6], [58, 6], [70, -2], [88, -7], [112, -14], [134, -34], [180, -38]];
  for (let layer = 0; layer < 5; layer++) {
    for (let az = 58; az < 302; az += 3.4) {
      const a = az + rnd() * 3.4, w = a > 180 ? a - 360 : a;
      lock(a + (180 - a) * 0.5 + rnd() * 10, 85 - rnd() * 16, w + (rnd() - 0.5) * 6, table(low, w) + layer * 9 + rnd() * 7, 0.06 + layer * 0.03, 0.036 + rnd() * 0.02, 0.035 + layer * 0.026);
    }
  }
  // the full fringe: falls forward from the crown, nearly down to the brows
  for (let layer = 0; layer < 4; layer++) {
    for (let i = 0; i < 68; i++) {
      const k = (i + rnd()) / 68;
      const azE = lerp(18, -72, k);
      const elE = -2 + table([[-72, 0], [-56, 7], [-34, 9], [-8, 12], [8, 18], [18, 27]], azE) + layer * 5 + rnd() * 4.5;
      lock(lerp(PART, PART - 50, k) + rnd() * 8, lerp(58, 82, k) + layer * 2, azE, elE, 0.07 + layer * 0.035, 0.024 + rnd() * 0.016, 0.045 + layer * 0.024);
    }
    // the other side of the parting
    for (let i = 0; i < 24; i++) {
      const k = (i + rnd()) / 24;
      const azE = lerp(PART + 6, 76, k);
      lock(PART + rnd() * 6 + k * 30, lerp(58, 80, k) + layer * 2, azE, table([[30, 30], [44, 17], [58, 8], [76, 0]], azE) + layer * 6 + rnd() * 5, 0.06 + layer * 0.033, 0.032 + rnd() * 0.016, 0.045 + layer * 0.022);
    }
  }
  // thin stray hairs over the forehead and at the crown
  for (let i = 0; i < 14; i++) lock(PART - rnd() * 20, 60 + rnd() * 15, lerp(-20, 26, rnd()), 14 + rnd() * 10, 0.1, 0.007, 0.06);
  for (let i = 0; i < 12; i++) lock(130 + rnd() * 100, 84, rnd() * 360, 60 + rnd() * 14, 0.12, 0.008, 0.2);
  parts.push(strands.build());
  return { parts, extras: [] };
}

// Curly hair: sections combed into little twists with bands, a soft curly bob behind
function curlyHair(f, hair) {
  const kit = hairKit(f, hair), { rnd } = kit;
  const scalpColor = new THREE.Color(f.skin).lerp(new THREE.Color(hair.color), 0.25);
  const hairline = [[-180, -30], [-130, -28], [-108, 2], [-88, 0], [-72, 8], [-52, 20], [-25, 29], [0, 31.5], [25, 29], [52, 20], [72, 8], [88, 0], [108, 2], [130, -28], [180, -30]];
  const edge = az => rad(table(hairline, deg(az)));
  const twists = [-58, -19, 19, 58];
  const parting = [-38, 0, 38];
  const cap = kit.cap(edge, (az, v) => 0.012 + 0.035 * Math.pow(1 - v, 0.4), (az, v) => {
    const near = Math.min(...parting.map(p => Math.abs(deg(az) - p)));
    return v > 0.4 && near < 1.3 ? scalpColor : kit.base;
  });
  const strands = new Strands(), extras = [];
  const d = new THREE.Vector3(), up = new THREE.Vector3(), root = new THREE.Vector3();
  const line = (azS, elS, azE, elE, lift, width) => {
    const a = toDir(rad(azS), rad(elS), new THREE.Vector3()), b = toDir(rad(azE), rad(elE), new THREE.Vector3());
    strands.add((s, out) => {
      d.copy(a).lerp(b, s).normalize();
      kit.scalp(d, 0.016 + lift * Math.sin(Math.PI * Math.min(1, 0.12 + s * 0.8)), out);
    }, s => width * (0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, s * 0.9 + 0.1))), kit.color(), { steps: 8, sides: 5, flat: 0.5 });
  };

  const BUN = 63;
  twists.forEach((az, n) => {
    const azB = az * 0.95;
    for (let i = 0; i < 44; i++) { // hair pulled from the hairline into the twist
      const a = az + (i / 43 - 0.5) * 35.5;
      line(a, table(hairline, a) - 1.5 + rnd() * 3, azB + (rnd() - 0.5) * 7, BUN - 1, 0.034 + rnd() * 0.02, 0.011 + rnd() * 0.005);
    }
    // the twist: a folded coil that flops to its side, held by a band
    toDir(rad(azB), rad(BUN), up);
    kit.scalp(up, 0.05, root);
    const o = root.clone(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up.clone().lerp(new THREE.Vector3(0, 1, 0), 0.35).normalize());
    const flop = (n < 2 ? -1 : 1) * 0.07, tall = [0.2, 0.25, 0.23, 0.21][n];
    for (let k = 0; k < 9; k++) {
      const phase = k / 9 * Math.PI * 2, wide = 0.05 + (k % 3) * 0.012;
      strands.add((s, out) => {
        const a = phase + s * 5.5, rr = wide * Math.sin(Math.PI * (0.16 + s * 0.78)) + 0.01;
        out.set(Math.cos(a) * rr + flop * s * s, 0.02 + tall * Math.sin(s * Math.PI * 0.62), Math.sin(a) * rr - 0.03 * s).applyQuaternion(q).add(o);
      }, s => 0.026 * Math.sin(Math.PI * (0.2 + s * 0.72)), kit.color(), { steps: 20, sides: 6, flat: 0.8, center: o });
    }
    const nrm = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const band = new THREE.TorusGeometry(0.043, 0.026, 10, 22).rotateX(Math.PI / 2);
    band.applyQuaternion(q).translate(o.x + nrm.x * 0.022, o.y + nrm.y * 0.022, o.z + nrm.z * 0.022);
    extras.push(tint(band, hair.bands));
  });
  // star clip
  const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.032 : 0.075, a = i / 10 * Math.PI * 2 + Math.PI / 2;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  }));
  const clip = new THREE.ExtrudeGeometry(star, { depth: 0.01, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 2 });
  toDir(rad(-44), rad(54), up);
  clip.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), up));
  kit.scalp(up, 0.075, root);
  extras.push(tint(clip.translate(root.x, root.y, root.z), hair.clip));

  // sides combed back over the ears
  for (const s of [-1, 1]) {
    for (let i = 0; i < 60; i++) {
      const k = i / 59;
      line(s * lerp(72, 90, k), lerp(25, 7, k) + rnd() * 3, s * (118 + rnd() * 16), lerp(54, 12, k), 0.035 + rnd() * 0.025, 0.013);
      line(s * lerp(60, 78, k), lerp(58, 24, k) + rnd() * 5, s * (125 + rnd() * 24), lerp(68, 24, k), 0.04 + rnd() * 0.03, 0.014);
    }
  }
  // dark, soft volume inside the bob, so the curls never look thin
  const bob = grid(56, 26, (u, v, out) => {
    const az = lerp(99, 261, u), up2 = Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1));
    const reach = 0.68 + 0.25 * up2 - 0.25 * smoothstep(v, 0.75, 1);
    const wave = 1 + 0.05 * Math.sin(u * 40 + v * 9) + 0.04 * Math.sin(u * 23 - v * 17);
    out.set(Math.sin(rad(az)) * reach * 0.93 * wave, lerp(0.5, -0.72, v), Math.cos(rad(az)) * reach * wave - 0.02);
  });
  const dark = kit.base.clone().multiplyScalar(0.55), bobColor = [];
  for (let i = 0; i < bob.attributes.position.count; i++) bobColor.push(dark.r, dark.g, dark.b);
  bob.setAttribute('color', new THREE.Float32BufferAttribute(bobColor, 3));

  // loose waves: out from the scalp, then down to the jaw, ending in ringlets
  for (let i = 0; i < 620; i++) {
    const side = i % 2 ? 1 : -1, crown = i % 5 === 0;
    const az = side * lerp(crown ? 145 : 103, 180, rnd()), el = crown ? lerp(45, 86, rnd()) : lerp(-20, 78, Math.pow(rnd(), 0.8));
    toDir(rad(az), rad(el), up);
    kit.scalp(up, 0.02, root);
    const o = root.clone(), azOut = az - side * rnd() * 9;
    const flat = new THREE.Vector3(Math.sin(rad(azOut)), 0, Math.cos(rad(azOut)));
    const tangent = new THREE.Vector3(-flat.z, 0, flat.x);
    const tipY = lerp(-0.88, -0.55, rnd()), away = lerp(0.1, 0.32, rnd());
    const turns = lerp(2.2, 4.4, rnd()) * (rnd() < 0.5 ? 1 : -1), phase = rnd() * 6.3, r0 = lerp(0.03, 0.062, rnd());
    strands.add((s, out) => {
      const a = phase + s * turns * Math.PI * 2, r = r0 * smoothstep(s, 0, 0.3) * (0.8 + 0.6 * s);
      const reach = away * Math.sin(Math.min(1, s * 1.5) * Math.PI / 2) + lerp(0.2, 0.42, smoothstep(Math.abs(az), 110, 150)) * Math.sin(Math.PI * s) * Math.max(0, Math.sin(rad(el)));
      out.copy(o).addScaledVector(flat, reach + Math.cos(a) * r).addScaledVector(tangent, Math.sin(a) * r);
      out.y = lerp(o.y, Math.min(tipY, o.y - 0.25), Math.pow(s, 1.25)) + 0.05 * Math.sin(Math.PI * s) + Math.sin(a) * r * 0.3;
    }, s => 0.026 * Math.pow(Math.sin(Math.PI * (0.18 + s * 0.8)), 0.6), kit.color(), { steps: 28, sides: 4, flat: 0.75, center: o });
  }
  // two loose locks that frame the face
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const path = [[7, 33], [24, 25], [44, 15], [57, -2], [61, -20]].map(([az, el]) => toDir(rad(s * (az + rnd() * 4)), rad(el + rnd() * 2), new THREE.Vector3()));
      const curve = new THREE.CatmullRomCurve3(path), short = lerp(0.75, 1, rnd()), lift = 0.02 + rnd() * 0.02;
      strands.add((t, out) => kit.scalp(curve.getPoint(t * short, d).normalize(), 0.012 + lift * Math.sin(Math.PI * t * 0.9), out), t => 0.009 * (1 - t * 0.8), kit.color(), { steps: 18, sides: 4, flat: 0.7 });
    }
  }
  // baby hairs along the forehead
  for (let i = 0; i < 70; i++) {
    const a = lerp(-80, 80, rnd()), e = table(hairline, a);
    line(a, e + 2, a + (rnd() - 0.5) * 16, e - 2 - rnd() * 4, 0.006, 0.0028);
  }
  return { parts: [cap, strands.build(), bob], extras };
}

const HAIR = { fringe: fringeHair, curls: curlyHair };

// ---------- Assembly ----------
// own(x) registers something to dispose with the character
export function buildHead(def, envMap, own) {
  const f = def.face;
  const head = new THREE.Group();
  const mesh = (geo, mat) => {
    const m = new THREE.Mesh(own(geo), mat);
    m.castShadow = m.receiveShadow = true;
    head.add(m);
    return m;
  };
  const skin = { roughness: 0.52, metalness: 0, envMap, envMapIntensity: 0.35 };
  const skinMat = own(new THREE.MeshStandardMaterial({ ...skin, vertexColors: true, side: THREE.DoubleSide }));
  const faceMap = own(paintFace(f, 5));
  const faceMat = own(new THREE.MeshStandardMaterial({ ...skin, map: faceMap, alphaTest: 0.5 }));

  const sockets = eyeSocket(f);
  mesh(grid(190, 210, (u, v, out) => {
    const t = u * 2 - 1; // columns are packed together around the features
    headPoint(f, toDir((0.4 * t + 0.6 * t ** 3) * Math.PI, (0.5 - v) * Math.PI), out, sockets);
  }, {
    closed: true,
    // behind the ears everything maps to the plain skin at the bottom corners
    uv: p => (p.z > 0 ? [clamp(p.x / SPAN_X * 0.5 + 0.5, 0, 1), p.y / SPAN_Y * 0.5 + 0.5] : [p.x > 0 ? 0.996 : 0.004, 0.002]),
  }), faceMat);
  for (const s of [-1, 1]) mesh(earGeometry(f, s), skinMat);

  const eyes = buildEyes(f, sockets, skinMat, own);
  head.add(eyes.group);

  const { parts, extras } = HAIR[def.hair.style](f, def.hair);
  const hairMat = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, envMap, envMapIntensity: 0.45, side: THREE.DoubleSide }));
  const [cap, strands, volume] = parts;
  const underMat = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  mesh(cap, underMat);
  if (volume) mesh(volume, underMat);
  mesh(strands, hairMat);
  if (extras.length) mesh(merge(extras), own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, envMap, envMapIntensity: 0.5 })));

  if (def.hair.style === 'curls') { // small gold earrings
    const studs = [-1, 1].map(s => new THREE.SphereGeometry(0.03, 14, 10).translate(s * (f.ears.x + 0.03), -0.2 - 0.19 * f.ears.size, 0.03));
    mesh(merge(studs), own(new THREE.MeshStandardMaterial({ color: 0xf2b84a, metalness: 1, roughness: 0.22, envMap, envMapIntensity: 1.4 })));
  }
  return { head, lids: eyes.lids, balls: eyes.balls, skinMat };
}
