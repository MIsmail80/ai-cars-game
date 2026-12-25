import * as THREE from 'three';
import { makeHead } from './driverHead.js';
import { makeSuit } from './driverSuit.js';
import { TAU } from './driverGeometry.js';

const canvas = document.getElementById('driverPreview');
const zoom = document.getElementById('driverZoom');
const room = document.getElementById('driverRoom');
const stage = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1,1,1,-1,.1,40);
const model = new THREE.Group();
stage.add(model);
stage.add(new THREE.HemisphereLight(0xfff7f6,0xcabacb,1.48));

function softbox(x,y,z,color,intensity) {
  const lamp = new THREE.DirectionalLight(color,intensity);
  lamp.position.set(x,y,z);
  stage.add(lamp);
  return lamp;
}
softbox(-3,5,5,0xfff1dd,2.14);
softbox(4,1,3,0xe2eeff,.87);
softbox(-1,4,-3,0xc6e4ff,2.4);
const rim = softbox(4,1,-3,0xffffff,2.2);

let renderer, pending, drag, body, head;
const heads = new Map();

function render() {
  pending = null;
  if (!room.open || !body) return;
  const { clientWidth:w, clientHeight:h } = canvas;
  if (!w || !h) return;
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true });
    renderer.setClearColor(0,0);
  }
  const scale = Math.min(2, 1400 / Math.max(w,h));
  if (canvas.width !== Math.floor(w*scale) || canvas.height !== Math.floor(h*scale)) {
    renderer.setSize(w*scale,h*scale,false);
  }
  const close = zoom.getAttribute('aria-pressed') === 'true';
  // Keep the soles on the podium in full view and frame both hairstyles in close-up.
  const height = head.name === 'maryam' ? 5.56 : 5.23;
  const span = close ? Math.max(2.59,1.97*h/w) : Math.max(height/.857,2.15*h/w);
  const center = close ? height + .095 - span*.5 : span*.398;
  camera.top = span/2;
  camera.bottom = -camera.top;
  camera.right = span*w/(2*h);
  camera.left = -camera.right;
  camera.position.set(0,center+(close ? .18 : 1.13),14);
  camera.lookAt(0,center,0);
  camera.updateProjectionMatrix();
  renderer.render(stage,camera);
}

function schedule() {
  if (!pending) pending = requestAnimationFrame(render);
}

export function displayDriver(driver,suit) {
  if (!heads.has(driver.id)) {
    const girl = driver.id === 'maryam';
    const part = makeHead(girl);
    part.name = driver.id;
    heads.set(driver.id,part);
  }
  if (head !== heads.get(driver.id)) {
    head?.removeFromParent();
    head = heads.get(driver.id);
    model.add(head);
  }
  if (body?.name !== suit.id) {
    if (body) {
      body.removeFromParent();
      const resources = new Set();
      body.traverse(part=>{
        if (!part.isMesh) return;
        resources.add(part.geometry);
        resources.add(part.material);
        if (part.material.map) resources.add(part.material.map);
      });
      resources.forEach(resource=>resource.dispose());
    }
    body = makeSuit(suit.id);
    body.name = suit.id;
    model.add(body);
    rim.color.set(suit.color);
  }
  schedule();
}

function rotate(angle) {
  model.rotation.y = angle % TAU;
  schedule();
}

export function resetPreview() {
  drag = null;
  zoom.setAttribute('aria-pressed','false');
  rotate(0);
}

function toggleZoom() {
  zoom.setAttribute('aria-pressed', zoom.getAttribute('aria-pressed') !== 'true');
  schedule();
}

zoom.onclick = toggleZoom;
canvas.onpointerdown = event => {
  if (event.button !== 0 || drag) return;
  canvas.setPointerCapture(event.pointerId);
  drag = { id:event.pointerId, x:event.clientX, y:event.clientY, angle:model.rotation.y, moved:false };
};
canvas.onpointermove = event => {
  if (drag?.id !== event.pointerId) return;
  const dx = event.clientX-drag.x;
  if (Math.hypot(dx,event.clientY-drag.y)>4) drag.moved = true;
  if (drag.moved) rotate(drag.angle + dx*TAU / Math.min(canvas.clientWidth,460));
};
canvas.onpointerup = event => {
  if (drag?.id !== event.pointerId) return;
  if (!drag.moved) toggleZoom();
  drag = null;
};
canvas.onlostpointercapture = canvas.onpointercancel = event => {
  if (drag?.id === event.pointerId) drag = null;
};
canvas.addEventListener('webglcontextrestored', schedule);
canvas.onkeydown = event => {
  if (!['ArrowLeft','ArrowRight','Home','Enter',' '].includes(event.key)) return;
  event.stopPropagation();
  event.preventDefault();
  if (event.key === 'Home') rotate(0);
  else if (event.key.startsWith('Arrow')) rotate(model.rotation.y + (event.key==='ArrowRight'?1:-1)*TAU/24);
  else if (!event.repeat) toggleZoom();
};
new ResizeObserver(schedule).observe(canvas);
