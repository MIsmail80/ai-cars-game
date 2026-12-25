import * as THREE from 'three';
import { renderer, scene } from './scene.js';
import { vehicle } from './player.js';

const room = new THREE.Scene();
room.environment = scene.environment;
room.background = new THREE.Color(0x000000);
const camera = new THREE.PerspectiveCamera(25, 1, .1, 80);
const stage = document.getElementById('stage');

function softbox(x, y, z, color, intensity) {
  const light = new THREE.DirectionalLight(color, intensity);
  light.position.set(x, y, z);
  room.add(light);
}
softbox(-3, 6, -4, 0xf4fbff, 1.25);
softbox(1, 3, 4, 0xb5fff4, 1.75);
room.add(new THREE.HemisphereLight(0xd6edff, 0x303138, .5));

// Mirror the parked car below a mostly opaque floor. A soft pool of light
// around the contact shadow fades into the black backdrop.
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShaderMaterial({
  transparent: true,
  vertexShader: `
    varying vec2 ground;
    void main() {
      ground = position.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    varying vec2 ground;
    void main() {
      float pool = exp(-dot(ground, ground) * .14);
      float shadow = smoothstep(.75, 1.5, length(ground / vec2(1.12, 2.44)));
      vec3 tint = vec3(.103, .132, .132) * pool * shadow;
      gl_FragColor = vec4(tint, 1. - .21 * pool);
    }`
}));
floor.rotation.x = -Math.PI / 2;
room.add(floor);

const mirror = new THREE.Group();
mirror.scale.y = -1;
room.add(mirror);
let displayed = null, lastColor, lastGloss, dirty = true;
const parkedAngle = () => vehicle?.motorcycle ? 1.41 : .84;
let angle = .84;
let drag;
stage.onpointerdown = e => {
  if (e.button !== 0) return;
  stage.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, angle };
};
stage.onpointermove = e => {
  if (drag?.id !== e.pointerId) return;
  angle = drag.angle + (e.clientX - drag.x) * 5 / stage.clientWidth;
  dirty = true;
};
stage.onlostpointercapture = () => drag = null;
stage.ondblclick = () => { angle = parkedAngle(); dirty = true; };
window.addEventListener('resize', () => dirty = true);
document.getElementById('quality').addEventListener('change', () => dirty = true);

function park() {
  displayed = vehicle;
  angle = parkedAngle();
  room.add(vehicle.root);
  vehicle.root.updateMatrixWorld(true);
  mirror.clear();
  vehicle.root.traverse(obj => {
    if (!obj.isMesh) return;
    const copy = new THREE.Mesh(obj.geometry, obj.material);
    copy.matrixAutoUpdate = false;
    copy.matrix.copy(obj.matrixWorld);
    mirror.add(copy);
  });
}

// Render on change only. Frame the model inside the responsive CSS stage
// while using the same full-window WebGL canvas as the race.
export function renderShowroom() {
  if (!vehicle) return;
  if (displayed !== vehicle || vehicle.root.parent !== room) {
    park();
    dirty = true;
  }
  const { color, gloss } = vehicle.paint;
  if (!dirty && lastColor === color && lastGloss === gloss) return;
  dirty = false;
  lastColor = color;
  lastGloss = gloss;
  const box = stage.getBoundingClientRect();
  // Frame the bike independently of its size on the road.
  const centerY = vehicle.motorcycle ? vehicle.roadLength * .4 : .72;
  const frameWidth = vehicle.motorcycle ? vehicle.roadLength * 1.28 : 4.95;
  const frameHeight = vehicle.motorcycle ? vehicle.roadLength * 1.14 : 3.15;
  const height = Math.max(frameWidth * innerHeight / box.width, frameHeight * innerHeight / box.height);
  const distance = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  camera.position.set(Math.sin(angle), vehicle.motorcycle ? .135 : .41, -Math.cos(angle)).normalize().multiplyScalar(distance);
  camera.position.y += centerY;
  camera.lookAt(0, centerY, 0);
  camera.setViewOffset(innerWidth, innerHeight,
    (innerWidth - box.width) / 2 - box.left, (innerHeight - box.height) / 2 - box.top,
    innerWidth, innerHeight);
  const exposure = renderer.toneMappingExposure;
  renderer.toneMappingExposure = .78;
  renderer.render(room, camera);
  renderer.toneMappingExposure = exposure;
}
