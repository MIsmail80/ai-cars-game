import { player } from './player.js';
import * as THREE from 'three';
import {scene, camera, renderer, adaptResolution} from './scene.js';
import {state} from './state.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';

let composer, blur, composerRatio;
const quality = document.getElementById('quality');
function setup() {
  composer = new EffectComposer(renderer);
  composerRatio = renderer.getPixelRatio();
  composer.addPass(new RenderPass(scene,camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight), .23, .21, .93));
  blur = new ShaderPass({
    uniforms:{tDiffuse:{value:null}, amount:{value:0}},
    vertexShader: 'varying vec2 uv0; void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse;
      uniform float amount;
      varying vec2 uv0;
      void main(){
        vec2 dir = uv0 - vec2(.5,.56);
        vec2 shift = dir * amount * smoothstep(.25,.64,length(dir));
        gl_FragColor = (texture2D(tDiffuse,uv0)+texture2D(tDiffuse,uv0-shift)+texture2D(tDiffuse,uv0-2.*shift))/3.;
      }`
  });
  composer.addPass(blur);
  composer.addPass(new OutputPass());
  window.addEventListener('resize',()=>composer.setSize(innerWidth,innerHeight));
}
const sparks = new THREE.BufferGeometry();
const vertices = new Float32Array(180);
sparks.setAttribute('position',new THREE.BufferAttribute(vertices,3));
const burst = new THREE.Points(sparks,new THREE.PointsMaterial({color:0xffb444,size:.075}));
burst.frustumCulled = false;
scene.add(burst);
export function renderFrame(dt) {
  if (state.running && !state.paused) adaptResolution(dt);
  burst.visible = state.shake > 0;
  if (burst.visible) {
    const t = (1-state.shake)*.5;
    for (let i=0;i<60;i++) {
      vertices.set([player.position.x+Math.sin(i*17)*t*10, .6+t*(i%9)-10*t*t, player.position.z-1+t*(i%15)],i*3);
    }
    sparks.attributes.position.needsUpdate = true;
  }
  if (quality.selectedIndex !== 2) return renderer.render(scene,camera);
  if (!composer) setup();
  if (composerRatio !== renderer.getPixelRatio()) {
    composerRatio = renderer.getPixelRatio();
    composer.setPixelRatio(composerRatio);
  }
  blur.enabled = state.nitroActive;
  blur.uniforms.amount.value = .015;
  composer.render(dt);
}
