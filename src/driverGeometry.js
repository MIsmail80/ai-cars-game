import * as THREE from 'three';

export const TAU = 2 * Math.PI;
export const material = (color, roughness = .66, options = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...options });

export function mesh(parent, geometry, mat, x = 0, y = 0, z = 0) {
  const part = new THREE.Mesh(geometry, mat);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

export function oval(parent, mat, x, y, z, width, height, depth) {
  const part = mesh(parent, new THREE.SphereGeometry(1, 24, 16), mat, x, y, z);
  part.scale.set(width, height, depth);
  return part;
}

// Parametric patches, with an optional continuous seam around the y axis.
export function surface(parent, mat, columns, rows, sample, wrap = false) {
  const positions = [], uvs = [], indices = [], colors = [];
  const stride = columns + 1;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const u = i / columns, v = j / rows;
      const [x, y, z, color, texV = v] = sample(u, v);
      positions.push(x, y, z);
      uvs.push(u, texV);
      if (color) colors.push(color.r, color.g, color.b);
      if (i && j) {
        const k = j * stride + i;
        indices.push(k - stride - 1, k - stride, k, k, k - 1, k - stride - 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (colors.length) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  if (wrap) {
    const normals = geometry.attributes.normal;
    for (let k = 0; k < normals.count; k += stride) {
      const n = new THREE.Vector3().fromBufferAttribute(normals, k)
        .add(new THREE.Vector3().fromBufferAttribute(normals, k + columns)).normalize();
      normals.setXYZ(k, n.x, n.y, n.z);
      normals.setXYZ(k + columns, n.x, n.y, n.z);
    }
  }
  return mesh(parent, geometry, mat);
}

// Interpolate a series of cross-sections, including the offsets for elbows and knees.
export function spline(points, t) {
  const last = points.length - 1;
  const k = Math.min(last - 1, Math.floor(t * last));
  const f = t * last - k;
  const a = points[Math.max(0, k - 1)], b = points[k], c = points[k + 1], d = points[Math.min(last, k + 2)];
  return b.map((p, i) => p + .5 * f * (
    c[i] - a[i] + f * (2*a[i] - 5*p + 4*c[i] - d[i] + f * (3*(p - c[i]) + d[i] - a[i]))
  ));
}

export function loft(parent, mat, rings, segments = 40) {
  const bottom = rings[0][0], height = rings.at(-1)[0] - bottom;
  return surface(parent, mat, segments, (rings.length - 1) * 3, (u, v) => {
    const [y, w, depth, x = 0, z = 0] = spline(rings, v);
    const a = (u - .5) * TAU;
    return [x + w * Math.sin(a), y, z + depth * Math.cos(a), null, (y - bottom) / height];
  }, true);
}

// Curved, tapered locks, seams and facial details. Last coordinate is the local radius.
export function stroke(parent, mat, points, sides = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'catmullrom');
  const count = (points.length - 1) * 5;
  const geometry = new THREE.TubeGeometry(curve, count, 1, sides, false);
  const position = geometry.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i <= count; i++) {
    const center = curve.getPointAt(i / count);
    const radius = Math.max(.0001, spline(points, curve.getUtoTmapping(i / count))[3]);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      p.fromBufferAttribute(position, k).sub(center).multiplyScalar(radius).add(center);
      position.setXYZ(k, p.x, p.y, p.z);
    }
  }
  geometry.computeVertexNormals();
  return mesh(parent, geometry, mat);
}

export function paint(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
