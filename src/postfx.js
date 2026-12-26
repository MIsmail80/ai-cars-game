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
import { viewRect } from './views.js';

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
  const view = viewRect(0); // the views of a split screen are the same size and take turns
  const ratio = Math.min(window.devicePixelRatio, quality === 'high' ? 1.75 : 1);
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h);
  composer.setPixelRatio(ratio);
  composer.setSize(view.w, view.h);
}

export function setQuality(q) {
  quality = q;
  localStorage.setItem('nightRacerQuality', q);
  moonLight.castShadow = q === 'high';
  resize();
}

// Low quality skips the composer; materials then tone-map directly to screen.
// studio: { scene, camera } of a menu screen, drawn instead of the road
// rect: the part of the window to draw in (see views.js); the whole window if left out
export function renderFrame(studio = null, rect = null) {
  const all = !rect || rect.w === window.innerWidth && rect.h === window.innerHeight;
  if (all) renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
  else {
    const y = window.innerHeight - rect.y - rect.h; // WebGL counts from the bottom
    renderer.setViewport(rect.x, y, rect.w, rect.h);
    renderer.setScissor(rect.x, y, rect.w, rect.h);
  }
  renderer.setScissorTest(!all);
  renderPass.scene = studio?.scene ?? scene;
  renderPass.camera = studio?.camera ?? camera;
  if (quality === 'low') {
    renderer.render(renderPass.scene, renderPass.camera);
    return;
  }
  bloom.strength = studio ? 0.15 : 0.55 - getDayFactor() * 0.4;
  composer.render();
}

// Have the graphics card prepare everything in a scene at once, in the background.
// direct: for drawing straight to the canvas, without the effects
export function prepare({ scene, camera }, direct = quality === 'low') {
  renderer.setRenderTarget(direct ? null : composer.readBuffer);
  const ready = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  return ready;
}

window.addEventListener('resize', resize);
setQuality(quality);
