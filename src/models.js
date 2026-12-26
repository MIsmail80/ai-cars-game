// ============================================================
//  Car models — loads (or builds) the models listed in CAR_MODELS and makes "rigs"
//  A rig is one drivable copy: chassis + wheels + paint + brake lights.
//  The player and the garage each build their own from the same file.
// ============================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wheelGeometry, wheelMat, tailMat, brakeMat } from './car.js';
import { buildFireTruck } from './fireTruck.js';
import { buildMotorcycle } from './motorcycle.js';
import { buildCoupe, buildFastback, buildStockCar, buildWedge, toyWheel } from './toyCars.js';

const BUILDERS = { motorcycle: buildMotorcycle, stockCar: buildStockCar, wedge: buildWedge, coupe: buildCoupe, fastback: buildFastback, fireTruck: buildFireTruck }; // models made in code

const loader = new GLTFLoader();
const templates = new Map(); // model id → Promise<template>

// Load once, then normalize: def.length units long, facing -Z, centred, on the ground
// (a builder that already works in world units sets userData.ready)
function loadTemplate(def) {
  if (!templates.has(def.id)) {
    const source = def.build ? Promise.resolve().then(BUILDERS[def.build]) : loader.loadAsync(def.file).then(gltf => gltf.scene);
    const promise = source.then((model) => {
      const wrapper = new THREE.Group();
      wrapper.add(model);
      wrapper.rotation.y = def.rotationY ?? 0;
      if (!model.userData.ready) {
        const size = new THREE.Box3().setFromObject(wrapper).getSize(new THREE.Vector3());
        wrapper.scale.setScalar(def.length / size.z);
        const bounds = new THREE.Box3().setFromObject(wrapper);
        const center = bounds.getCenter(new THREE.Vector3());
        wrapper.position.set(-center.x, -bounds.min.y, -center.z);
      }
      model.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        if (def.hide?.test(obj.name)) obj.visible = false;
      });
      return wrapper;
    });
    promise.catch(() => templates.delete(def.id)); // allow a retry later
    templates.set(def.id, promise);
  }
  return templates.get(def.id);
}

export async function createRig(def, envMap) {
  const template = await loadTemplate(def);
  const chassis = new THREE.Group();
  const running = new THREE.Group(); // wheels stay on the road while the chassis moves
  const wheels = [], pivots = [], brakeLights = [], owned = [];

  // materials are cloned per rig so paint and reflections stay independent
  const model = template.clone();
  const clones = new Map(), paints = new Set();
  model.traverse((obj) => {
    if (!obj.isMesh) return;
    if (obj.name.startsWith('Spin')) wheels.push(obj); // the model's own wheels
    const own = (mat) => {
      if (!clones.has(mat)) {
        const copy = mat.clone();
        copy.onBeforeCompile = mat.onBeforeCompile; // clone() leaves it out
        copy.envMap = envMap;
        clones.set(mat, copy);
        owned.push(copy);
      }
      const copy = clones.get(mat);
      if (def.paint?.test(obj.name) || def.paint?.test(mat.name)) paints.add(copy);
      return copy;
    };
    obj.material = Array.isArray(obj.material) ? obj.material.map(own) : own(obj.material);
  });
  chassis.add(model);

  if (def.tail) {
    const { x, y, z, w, h } = def.tail;
    const geo = new THREE.BoxGeometry(w, h, 0.04);
    owned.push(geo);
    for (const side of [-1, 1]) {
      const light = new THREE.Mesh(geo, tailMat);
      light.position.set(x * side, y, z);
      light.visible = !def.tail.brakeOnly;
      chassis.add(light);
      brakeLights.push(light);
    }
  }

  if (def.wheels) {
    const { radius, width, x, front, rear, rim } = def.wheels;
    const geo = rim === undefined ? wheelGeometry(radius, width) : toyWheel(radius, width, def.wheels);
    owned.push(geo);
    for (const [px, pz] of [[-x, front], [x, front], [-x, rear], [x, rear]]) {
      const pivot = new THREE.Group();
      pivot.position.set(px, radius, pz);
      const w = new THREE.Mesh(geo, wheelMat);
      w.castShadow = true;
      pivot.add(w);
      running.add(pivot);
      wheels.push(w);
      if (pz === front) pivots.push(pivot);
    }
  }

  return {
    def, chassis, running, wheels, pivots,
    setPaint(hex, gloss) {
      for (const p of paints) {
        p.color.set(hex);
        if (def.plastic) { // a toy, not car paint
          p.roughness = gloss ? 0.12 : 0.38;
          p.envMapIntensity = gloss ? 1.2 : 0.7;
          continue;
        }
        p.roughness = gloss ? 0.1 : 0.5;
        p.metalness = gloss ? 0.75 : 0.2;
        p.envMapIntensity = gloss ? 1.6 : 0.6;
      }
    },
    setBrake(on) {
      for (const l of brakeLights) {
        l.material = on ? brakeMat : tailMat;
        l.visible = on || !def.tail.brakeOnly;
      }
    },
    dispose() {
      chassis.removeFromParent();
      running.removeFromParent();
      for (const o of owned) o.dispose();
    },
  };
}
