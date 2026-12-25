// ============================================================
//  Sculpt — smooth-surface helpers for the characters:
//  parametric grids, lofted limbs, and hair strands
// ============================================================

import * as THREE from 'three';

// Repeatable random numbers, so a character looks the same on every load
export function seeded(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Surface from fn(u, v, out). u runs toward the viewer's right, v from top to bottom.
//   closed   u = 0 and u = 1 meet, so their normals are joined
export function grid(nu, nv, fn, { closed = false, uv } = {}) {
  const pos = [], uvs = [], index = [];
  const p = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv;
      fn(u, v, p);
      pos.push(p.x, p.y, p.z);
      uvs.push(...(uv ? uv(p, u, v) : [u, 1 - v]));
    }
  }
  const w = nu + 1;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  if (closed) {
    const n = geo.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let j = 0; j <= nv; j++) {
      const l = j * w, r = l + nu;
      a.fromBufferAttribute(n, l).add(b.fromBufferAttribute(n, r)).normalize();
      n.setXYZ(l, a.x, a.y, a.z);
      n.setXYZ(r, a.x, a.y, a.z);
    }
  }
  return geo;
}

// Tube through evenly spaced keys [x, y, z, radiusX, radiusZ], listed top to bottom.
//   turn     radians: which way the middle of the texture faces (0 = front, PI/2 = +X)
//   square   superellipse exponent: 2 = round, higher = boxier
//   fold     (u, v) → outward displacement, for creases in the cloth
const FRONT = new THREE.Vector3(0, 0, 1);
export function loft(keys, { nu = 40, nv = 40, turn = 0, square = 2, fold } = {}) {
  const path = new THREE.CatmullRomCurve3(keys.map(k => new THREE.Vector3(k[0], k[1], k[2])), false, 'catmullrom');
  const radii = new THREE.CatmullRomCurve3(keys.map(k => new THREE.Vector3(k[3], k[4], 0)), false, 'catmullrom');
  const c = new THREE.Vector3(), r = new THREE.Vector3(), t = new THREE.Vector3();
  const f = new THREE.Vector3(), s = new THREE.Vector3();
  return grid(nu, nv, (u, v, out) => {
    path.getPoint(v, c);
    radii.getPoint(v, r);
    path.getTangent(v, t);
    f.copy(FRONT).addScaledVector(t, -t.dot(FRONT)).normalize();
    s.crossVectors(f, t);
    const a = (u - 0.5) * Math.PI * 2 + turn;
    const sin = Math.sin(a), cos = Math.cos(a);
    const k = Math.pow(Math.pow(Math.abs(sin), square) + Math.pow(Math.abs(cos), square), -1 / square);
    const d = fold ? fold(u, v) : 0;
    out.copy(c).addScaledVector(s, sin * k * (r.x + d)).addScaledVector(f, cos * k * (r.y + d));
  }, { closed: true });
}

// Many tapered strands collected into one mesh
export class Strands {
  constructor() { this.pos = []; this.col = []; this.index = []; }

  // path(s, out): centre line — width(s): half width — flat: thickness / width
  add(path, width, color, { steps = 12, sides = 6, flat = 0.4, center } = {}) {
    const first = this.pos.length / 3;
    const p = new THREE.Vector3(), q = new THREE.Vector3(), t = new THREE.Vector3();
    const n = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const s = i / steps;
      path(s, p);
      path(Math.min(1, s + 0.01), q);
      path(Math.max(0, s - 0.01), t);
      t.subVectors(q, t).normalize();
      n.copy(p);
      if (center) n.sub(center);
      n.addScaledVector(t, -n.dot(t)).normalize();
      b.crossVectors(t, n);
      const w = width(s);
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        q.copy(p).addScaledVector(b, Math.cos(a) * w).addScaledVector(n, Math.sin(a) * w * flat);
        this.pos.push(q.x, q.y, q.z);
        this.col.push(color.r, color.g, color.b);
      }
      if (i === steps) break;
      for (let k = 0; k < sides; k++) {
        const a0 = first + i * sides + k, a1 = first + i * sides + (k + 1) % sides;
        this.index.push(a0, a1, a0 + sides, a1, a1 + sides, a0 + sides);
      }
    }
  }

  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.index);
    geo.computeVertexNormals();
    return geo;
  }
}

export function canvasTexture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
