// Painted parts may share their original material with the wheels or interior.
// Clone only the paint slots. Prefer explicit names, then conventional body
// names, then the largest opaque surface outside the wheel assemblies.
export function modelPaint(model, entry) {
  const slots = [];
  const names = [entry.paint].flat();
  model.traverse(mesh => {
    if (!mesh.isMesh || /^wheel\d*$/i.test(mesh.name)) return;
    const materials = [mesh.material].flat();
    materials.forEach((material, index) => {
      if (!material.color) return;
      const labels = [mesh.name, material.name];
      const named = entry.paint ? labels.some(n => names.includes(n))
        : labels.some(n => /^(car|body|paint|carbody|bodypaint|fairing|livery)([_. -]?\d+)?$/i.test(n));
      slots.push({ mesh, index, material, named });
    });
  });
  let targets = slots.filter(slot => slot.named);
  if (!targets.length) {
    const candidates = slots.filter(({ mesh, material }) => !material.transparent &&
      !/wheel|tire|tyre|rim|glass|window|light|seat|rider|helmet/i.test(mesh.name + ' ' + material.name));
    const pool = candidates.length ? candidates : slots;
    if (!pool.length) throw Error('Vehicle has no paintable materials');
    let largest = -1, body;
    for (const { mesh, material } of pool) {
      const { geometry, scale } = mesh;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox;
      const x = (max.x - min.x) * Math.abs(scale.x);
      const y = (max.y - min.y) * Math.abs(scale.y);
      const z = (max.z - min.z) * Math.abs(scale.z);
      const area = x * y + x * z + y * z;
      if (area > largest) {
        largest = area;
        body = material;
      }
    }
    targets = pool.filter(slot => slot.material === body);
  }

  const copies = new Map();
  for (const { mesh, index, material } of targets) {
    if (!copies.has(material)) {
      const copy = material.clone();
      if (entry.paintKey != null) maskPaint(copy, entry.paintKey);
      copies.set(material, copy);
    }
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.slice();
      mesh.material[index] = copies.get(material);
    } else mesh.material = copies.get(material);
  }
  return [...copies.values()];
}

// For liveries with baked paint, replace the original pigment only. Texture
// decals keep their own colors. Vertex-painted trim retains its baked shadows.
// Three.js passes the map, vertex colors and uniforms in linear RGB.
function maskPaint(material, hex) {
  const key = material.color.setHex(hex).clone();
  const finish = [material.roughness, material.metalness];
  material.onBeforeCompile = shader => {
    shader.uniforms.paintKey = { value: key };
    shader.uniforms.originalFinish = { value: finish };
    shader.fragmentShader = `
      uniform vec3 paintKey;
      uniform vec2 originalFinish;
      vec3 chroma(vec3 rgb) {
        return rgb - min(min(rgb.r, rgb.g), rgb.b);
      }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        diffuseColor.rgb = vec3(1.0);
        #include <map_fragment>
        float paintMask;
        #ifdef USE_MAP
          // Filtered edge pixels contain both paint and decal. Subtract
          // only the paint contribution, retaining the neutral component.
          vec3 pigment = chroma(paintKey);
          float strength = dot(pigment, pigment);
          if (strength > 0.04) {
            vec3 sampleChroma = chroma(diffuseColor.rgb);
            float weight = clamp(dot(sampleChroma, pigment) / strength, 0.0, 1.0);
            float error = distance(sampleChroma, weight * pigment);
            paintMask = weight * (1.0 - smoothstep(0.04, 0.22, error));
          } else {
            float delta = distance(diffuseColor.rgb, paintKey) / max(length(paintKey), 0.03);
            paintMask = 1.0 - smoothstep(0.015, 0.22, delta);
          }
          diffuseColor.rgb = clamp(diffuseColor.rgb + paintMask * (diffuse - paintKey), 0.0, 1.0);
        #endif
      `)
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        #ifndef USE_MAP
          float strength = dot(paintKey, paintKey);
          float shade = strength > 0.0 ? clamp(dot(diffuseColor.rgb, paintKey) / strength, 0.34, 1.0) : 1.0;
          float delta = distance(diffuseColor.rgb, shade * paintKey);
          paintMask = 1.0 - smoothstep(0.0035, 0.006, delta);
          diffuseColor.rgb = mix(diffuseColor.rgb, shade * diffuse, paintMask);
        #endif
      `)
      .replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        roughnessFactor = mix(originalFinish.x, roughnessFactor, paintMask);
        metalnessFactor = mix(originalFinish.y, metalnessFactor, paintMask);
      `);
  };
}

// IDs 0–2 used to share one color and finish. Inherit those preferences
// until the player chooses an individual finish for each vehicle.
export function createPaint(id, materials, palette) {
  const original = materials.map(material => material.color.clone());
  const key = 'nrPaint:' + id;
  const legacy = id >= 0 && id <= 2;
  const saved = localStorage.getItem(key);
  const [color, gloss] = saved !== null ? saved.split(',').map(Number) : legacy
    ? [Number(localStorage.getItem('nightRacerCarColor')), Number(localStorage.getItem('nightRacerCarGloss'))]
    : [-1, 0];
  const paint = {
    color: Number.isInteger(color) && color >= -1 && color < palette.length ? color : -1,
    gloss: gloss === 1,
    set(color, gloss) {
      paint.color = color;
      paint.gloss = gloss;
      localStorage.setItem(key, [color, Number(gloss)].join(','));
      apply();
    }
  };
  function apply() {
    materials.forEach((material, i) => {
      if (paint.color === -1) material.color.copy(original[i]);
      else material.color.setHex(palette[paint.color]);
      material.roughness = paint.gloss ? .24 : .55;
      material.metalness = paint.gloss ? .9 : .4;
    });
  }
  apply();
  return paint;
}
