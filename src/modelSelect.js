// ============================================================
//  Model select screen — car model picker with VRC Racing style
//  Fullscreen black background with 3D car preview + reflection
// ============================================================

import * as THREE from 'three';
import { CAR_MODELS, getSelectedModelId, setSelectedModelId, getModelById } from './carModels.js';
import { loadPlayerModel } from './player.js';
import { state } from './state.js';

let currentModelIndex = 0;
let modelSelectEl = null;
let modelNameEl = null;
let prevBtn = null;
let nextBtn = null;
let raceBtn = null;
let settingsBtn = null;
let timeModeBtn = null;
let settingsPopover = null;
let timeModePopover = null;

// Preview scene (separate from game scene)
let previewScene = null;
let previewCamera = null;
let previewRenderer = null;
let previewCar = null;
let previewReflection = null;
let previewAnimationId = null;

export function initModelSelect() {
  modelSelectEl = document.getElementById('modelSelect');
  modelNameEl = document.getElementById('modelName');
  prevBtn = document.getElementById('modelPrev');
  nextBtn = document.getElementById('modelNext');
  raceBtn = document.getElementById('raceBtn');
  settingsBtn = document.getElementById('settingsBtn');
  timeModeBtn = document.getElementById('timeModeBtn');
  settingsPopover = document.getElementById('settingsPopover');
  timeModePopover = document.getElementById('timeModePopover');

  // Initialize with selected model
  const selectedId = getSelectedModelId();
  currentModelIndex = CAR_MODELS.findIndex(m => m.id === selectedId);
  if (currentModelIndex === -1) currentModelIndex = 0;

  updateModelDisplay();
  initPreviewScene();

  // Navigation
  prevBtn.addEventListener('click', () => navigateModel(-1));
  nextBtn.addEventListener('click', () => navigateModel(1));

  // Race button
  raceBtn.addEventListener('click', () => {
    hideModelSelect();
    // Trigger game start (will be wired in ui.js)
    if (window.startGame) window.startGame();
  });

  // Settings popover
  settingsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    settingsPopover.classList.toggle('hidden');
    timeModePopover.classList.add('hidden');
  });

  // Time mode popover
  timeModeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    timeModePopover.classList.toggle('hidden');
    settingsPopover.classList.add('hidden');
  });

  // Close popovers when clicking outside
  document.addEventListener('click', () => {
    settingsPopover.classList.add('hidden');
    timeModePopover.classList.add('hidden');
  });

  // Prevent popover clicks from closing
  settingsPopover.addEventListener('click', (e) => e.stopPropagation());
  timeModePopover.addEventListener('click', (e) => e.stopPropagation());

  // Keyboard navigation
  window.addEventListener('keydown', (e) => {
    if (modelSelectEl.classList.contains('hidden')) return;
    if (e.code === 'ArrowLeft') navigateModel(-1);
    if (e.code === 'ArrowRight') navigateModel(1);
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      raceBtn.click();
    }
  });
}

function initPreviewScene() {
  // Create separate renderer for preview
  const canvas = document.createElement('canvas');
  canvas.id = 'previewCanvas';
  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.zIndex = '1';
  modelSelectEl.insertBefore(canvas, modelSelectEl.firstChild);

  previewRenderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  previewRenderer.setSize(window.innerWidth, window.innerHeight);
  previewRenderer.shadowMap.enabled = true;
  previewRenderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // Scene
  previewScene = new THREE.Scene();
  previewScene.background = new THREE.Color(0x000000);

  // Camera — positioned to show car from side angle like the reference image
  previewCamera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
  previewCamera.position.set(8, 3, 8);
  previewCamera.lookAt(0, 1, 0);

  // Lights
  const ambientLight = new THREE.AmbientLight(0x404040, 1.5);
  previewScene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2);
  keyLight.position.set(5, 10, 5);
  keyLight.castShadow = true;
  previewScene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0x00ffff, 0.5);
  fillLight.position.set(-5, 3, -5);
  previewScene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xff00ff, 0.8);
  rimLight.position.set(0, 5, -10);
  previewScene.add(rimLight);

  // Ground plane for reflection
  const groundGeo = new THREE.PlaneGeometry(50, 50);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x000000,
    metalness: 0.9,
    roughness: 0.1,
    envMapIntensity: 1
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  previewScene.add(ground);

  // Load initial car
  loadPreviewCar(getSelectedModelId());

  // Start animation loop
  animatePreview();

  // Handle resize
  window.addEventListener('resize', () => {
    if (!previewRenderer) return;
    previewCamera.aspect = window.innerWidth / window.innerHeight;
    previewCamera.updateProjectionMatrix();
    previewRenderer.setSize(window.innerWidth, window.innerHeight);
  });
}

function loadPreviewCar(modelId) {
  // Remove old car
  if (previewCar) {
    previewScene.remove(previewCar);
    previewCar = null;
  }
  if (previewReflection) {
    previewScene.remove(previewReflection);
    previewReflection = null;
  }

  const modelDef = getModelById(modelId);
  import('./carModels.js').then(({ buildModel, addProceduralWheels }) => {
    buildModel(modelDef).then(({ group, bodyMesh }) => {
      // Add procedural wheels for GLB models
      if (modelDef.type === 'glb') {
        addProceduralWheels(group);
      }

      // Position car in center
      group.position.set(0, 0, 0);
      group.rotation.y = Math.PI / 4; // Angle like the reference image
      previewScene.add(group);
      previewCar = group;

      // Create reflection (mirrored car below ground)
      const reflection = group.clone(true);
      reflection.scale.y = -1;
      reflection.position.y = -0.02;
      reflection.traverse((obj) => {
        if (obj.isMesh) {
          obj.material = obj.material.clone();
          obj.material.transparent = true;
          obj.material.opacity = 0.3;
        }
      });
      previewScene.add(reflection);
      previewReflection = reflection;
    }).catch((err) => {
      console.warn('تعذر تحميل موديل المعاينة', err);
    });
  });
}

function animatePreview() {
  previewAnimationId = requestAnimationFrame(animatePreview);
  
  // Slow rotation like the reference image
  if (previewCar) {
    previewCar.rotation.y += 0.005;
  }
  if (previewReflection) {
    previewReflection.rotation.y += 0.005;
  }

  previewRenderer.render(previewScene, previewCamera);
}

function navigateModel(direction) {
  currentModelIndex = (currentModelIndex + direction + CAR_MODELS.length) % CAR_MODELS.length;
  const model = CAR_MODELS[currentModelIndex];
  setSelectedModelId(model.id);
  updateModelDisplay();
  loadPreviewCar(model.id);
  // Also load in game scene for when race starts
  loadPlayerModel(model.id).catch((err) => {
    console.warn('تعذر تحميل الموديل', err);
  });
}

function updateModelDisplay() {
  const model = CAR_MODELS[currentModelIndex];
  modelNameEl.textContent = model.name;
}

export function showModelSelect() {
  modelSelectEl.classList.remove('hidden');
  // Sync current index with selected model
  const selectedId = getSelectedModelId();
  const idx = CAR_MODELS.findIndex(m => m.id === selectedId);
  if (idx !== -1) {
    currentModelIndex = idx;
    updateModelDisplay();
    loadPreviewCar(selectedId);
  }
  // Start preview animation if not running
  if (!previewAnimationId) {
    animatePreview();
  }
}

export function hideModelSelect() {
  modelSelectEl.classList.add('hidden');
  // Stop preview animation to save resources
  if (previewAnimationId) {
    cancelAnimationFrame(previewAnimationId);
    previewAnimationId = null;
  }
}