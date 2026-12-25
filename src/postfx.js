// ============================================================
//  Post-processing & quality — bloom + tone mapping pipeline
// ============================================================

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { renderer, scene, camera, moonLight } from './scene.js';
import { getDayFactor } from './daynight.js';

let quality = localStorage.getItem('nightRacerQuality') === 'low' ? 'low' : 'high';
export const getQuality = () => quality;

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.95);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
composer.addPass(bloom);
composer.addPass(new OutputPass());

export function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const ratio = Math.min(window.devicePixelRatio, quality === 'high' ? 1.75 : 1);
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h);
  composer.setPixelRatio(ratio);
  composer.setSize(w, h);
}

export function setQuality(q) {
  quality = q;
  localStorage.setItem('nightRacerQuality', q);
  moonLight.castShadow = q === 'high';
  resize();
}

// Low quality skips the composer; materials then tone-map directly to screen.
// studio: { scene, camera } of a menu screen, drawn instead of the road
export function renderFrame(studio = null) {
  renderPass.scene = studio?.scene ?? scene;
  renderPass.camera = studio?.camera ?? camera;
  if (quality === 'low') {
    renderer.render(renderPass.scene, renderPass.camera);
    return;
  }
  bloom.strength = studio ? 0.15 : 0.55 - getDayFactor() * 0.4;
  composer.render();
}

window.addEventListener('resize', resize);
setQuality(quality);
