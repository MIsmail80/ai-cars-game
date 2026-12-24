// ============================================================
//  Car models registry — extensible list of player car models
//  Adding a new model = one entry here + a GLB file in models/
// ============================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildCar } from './car.js';

// ---------- Registry ----------
// type: 'glb' → loads a GLB file from src; 'procedural' → builds with buildCar()
export const CAR_MODELS = [
  { id: 'ae86', name: 'Toyota AE86', type: 'glb', src: 'models/toyota_ae86.glb' },
  { id: 'boxy', name: 'سيارة الصندوق', type: 'procedural' },
];

const STORAGE_KEY = 'nightRacerCarModel';

export function getSelectedModelId() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (CAR_MODELS.some(m => m.id === saved)) return saved;
  return CAR_MODELS[0].id;
}

export function setSelectedModelId(id) {
  localStorage.setItem(STORAGE_KEY, id);
}

export function getModelById(id) {
  return CAR_MODELS.find(m => m.id === id) || CAR_MODELS[0];
}

// ---------- Model building ----------
// Returns a THREE.Group ready to be added to the player group.
// For GLB models: loads, centers, scales to 4.4 length, hides GLB wheels,
// and adds procedural wheels with front steering pivots.
// For procedural models: returns buildCar() output with wheels already set.

const loader = new GLTFLoader();

function buildProceduralModel() {
  const car = buildCar(0x00e5ff, true);
  // wheels are already in car.userData.wheels from buildCar
  return Promise.resolve(car);
}

function buildGLBModel(src) {
  return new Promise((resolve, reject) => {
    loader.load(src, (gltf) => {
      const model = gltf.scene;

      let bodyMesh = null;
      const glbWheels = [];
      model.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          if (obj.name === 'Car') bodyMesh = obj;
          else if (/^Wheel\d$/.test(obj.name)) glbWheels.push(obj);
        }
      });
      if (!bodyMesh) {
        reject(new Error('GLB model has no "Car" mesh'));
        return;
      }

      // Scale to target length (4.4 units along Z)
      const box = new THREE.Box3().setFromObject(bodyMesh);
      const size = new THREE.Vector3();
      box.getSize(size);
      const targetLength = 4.4;
      const scale = targetLength / size.z;

      const wrapper = new THREE.Group();
      wrapper.add(model);
      wrapper.scale.setScalar(scale);
      wrapper.rotation.y = Math.PI; // face -Z (forward)

      // Center and ground-align
      wrapper.updateMatrixWorld(true);
      const box2 = new THREE.Box3().setFromObject(wrapper);
      const center = new THREE.Vector3();
      box2.getCenter(center);
      wrapper.position.x -= center.x;
      wrapper.position.z -= center.z;
      wrapper.position.y -= box2.min.y;

      // Clone body material for customization
      if (bodyMesh.material) {
        bodyMesh.material = bodyMesh.material.clone();
      }

      // Hide GLB wheels (we'll add procedural ones)
      for (const w of glbWheels) w.visible = false;

      // Re-check ground alignment after scaling
      wrapper.updateMatrixWorld(true);
      const box3 = new THREE.Box3().setFromObject(wrapper);
      wrapper.position.y -= box3.min.y;

      // Store reference to body mesh for customization
      wrapper.userData.bodyMesh = bodyMesh;

      resolve(wrapper);
    }, undefined, reject);
  });
}

// ---------- Public API ----------
// Builds a model and returns { group, bodyMesh } where bodyMesh is the mesh
// whose material should be customized (null for procedural models).
export function buildModel(modelDef) {
  if (modelDef.type === 'glb') {
    return buildGLBModel(modelDef.src).then((wrapper) => {
      return { group: wrapper, bodyMesh: wrapper.userData.bodyMesh || null };
    });
  }
  // procedural
  const car = buildCar(0x00e5ff, true);
  // Find the body mesh (the main box with height 0.7)
  const bodyMesh = car.children.find(c =>
    c.isMesh && c.geometry.type === 'BoxGeometry' && c.geometry.parameters.height === 0.7
  ) || null;
  return Promise.resolve({ group: car, bodyMesh });
}

// Adds procedural wheels to a model group (for GLB models that need them)
export function addProceduralWheels(group) {
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.28, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 });
  const wheelPositions = [
    [-0.85, 0.32, -1.3, true],  // front-left (steerable)
    [ 0.85, 0.32, -1.3, true],  // front-right (steerable)
    [-0.85, 0.32,  1.3, false], // rear-left
    [ 0.85, 0.32,  1.3, false], // rear-right
  ];
  const wheels = [];
  const wheelPivots = [];
  for (const [x, y, z, steerable] of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.castShadow = true;
    pivot.add(w);
    group.add(pivot);
    wheels.push(w);
    if (steerable) wheelPivots.push(pivot);
  }
  group.userData.wheels = wheels;
  group.userData.wheelPivots = wheelPivots;
}