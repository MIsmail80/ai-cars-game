import { t, onLanguageChange } from './i18n.js';
import * as THREE from 'three';
import {scene, ground, poles, stars, sun, mountainMat} from './scene.js';
import {elevation,roadCenterX,roadState,road} from './road.js';
import { createMaryamWorld } from './maryam.js';
import { createToyWorld } from './toyWorld.js';
import {state} from './state.js';

const dummy = new THREE.Object3D();
function batch(material,capacity=160,geometry=new THREE.BoxGeometry()) {
  const mesh = new THREE.InstancedMesh(geometry,material,capacity);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}
function put(mesh,x,y,z,w,h,d) {
  dummy.position.set(x,y + (mesh===water ? 0 : elevation(z)),z);
  dummy.scale.set(w,h,d);
  dummy.updateMatrix();
  mesh.setMatrixAt(mesh.count++,dummy.matrix);
}
const facade = document.createElement('canvas');
facade.width = 128;
facade.height = 256;
const ctx = facade.getContext('2d');
ctx.fillStyle = '#090e22';
ctx.fillRect(0,0,128,256);
for (let i=0;i<128;i+=12) for(let j=0;j<256;j+=10) {
  ctx.fillStyle = ['#131930','#172044','#2a5277','#65defb','#fa64a3'][Math.floor(Math.random()**2*5)];
  ctx.fillRect(i,j,7,4);
}
const tex = new THREE.CanvasTexture(facade);
tex.colorSpace = THREE.SRGBColorSpace;
const towers = batch(new THREE.MeshBasicMaterial({map:tex}));
const beams = batch(new THREE.MeshBasicMaterial({color:0x58eeff}));
const cliffs = batch(new THREE.MeshStandardMaterial({color:0x32284b,flatShading:true}),80,new THREE.ConeGeometry(1,1,6));
const concrete = batch(new THREE.MeshStandardMaterial({color:0x18223a}), 180);
const water = batch(new THREE.MeshStandardMaterial({color:0x05698c,metalness:.55,roughness:.2}));
const rain = batch(new THREE.MeshBasicMaterial({color:0xb7e4ff,transparent:true,opacity:.5}),360);
const batches = [towers,beams,cliffs,concrete,water,rain];
const names = ['neon', 'coast', 'tunnel', 'mountain', 'downtown'];
const label = document.createElement('small');
document.getElementById('level').after(label);
const region = document.getElementById('region');
names.forEach(name => region.add(new Option(t(name), name)));
onLanguageChange(() => {
  for (const option of region.options) option.textContent = t(option.value);
  if (last === -2) label.textContent = t(activeTrack);
  if (last >= 0) label.textContent = t(names[last]);
});
region.onchange = () => state.region = region.selectedIndex;
let last = -1, activeTrack;
const worlds = {};
const builders = { anas: createToyWorld, maryam: createMaryamWorld };
export function districts() {
  const { track } = roadState;
  if (track !== activeTrack) {
    if (worlds[activeTrack]) worlds[activeTrack].group.visible = false;
    activeTrack = track;
    stars.rotation.x = 0;
    sun.visible = !roadState.path;
    mountainMat.visible = track === 'neon';
    ground.visible = track === 'neon';
    for (const pole of poles) pole.visible = ground.visible;
    if (track !== 'neon') {
      worlds[track] ??= builders[track](scene);
      worlds[track].group.visible = true;
      for (const mesh of batches) mesh.visible = false;
      label.textContent = t(track);
      last = -2;
    }
  }
  if (roadState.path) {
    const p = roadState.path(roadState.distance);
    stars.rotation.x = -p.frameAngle;
  }
  if (worlds[track]) return worlds[track].update(roadState.distance);
  const zone = (state.region + state.level-1)%5;
  if (zone !== last) {
    label.textContent = t(names[zone]);
    beams.material.color.set([0xff419a,0x62ffff,0x9b66ff,0xffad52,0x6af0ff][zone]);
    road.material.roughness = zone === 4 ? .23 : .66;
    last = zone;
  }
  for(const mesh of batches) mesh.count = 0;
  const distance = roadState.distance;
  for(let i=0;i<32;i++) {
    const idx = i + Math.floor(distance/10);
    const z = 20 + distance - idx*10;
    const x = roadCenterX(z);
    for(const side of [-1,1]) {
      const h = 9 + 33 * Math.abs(Math.sin(idx*8.73+side));
      put(concrete,x+side*7.6,.32,z,.32,.64,10.4);
      put(beams,x+side*7.6,.66,z,.35,.06,9.6);
      if(zone === 0 || zone === 4) {
        const center = x + side*(17 + h*.25);
        put(towers,center,h/2,z,9,h,9);
        put(beams,center,h,z,9,.17,9);
      } else if(zone === 2) {
        put(concrete,x+side*11,5,z,2,10,11);
        put(beams,x+side*9.8,4.8,z,.19,9.6,.35);
      } else if(zone === 3 || side === -1) {
        put(cliffs,x+side*32,h*.5,z,18,h,19);
      }
    }
    if(zone === 2) {
      put(concrete,x,10,z,24,1,11);
      put(beams,x,9.4,z,20,.2,.4);
    }
    if(zone === 1) {
      put(water,x+109,.005,z,200,.01,10.2);
      put(beams,x+23,.03,z,12,.02,.14);
    }
  }
  if(zone === 4 || state.nitroActive) {
    for(let i=0;i<320;i++){
      const z = 5 - ((i*17.71 - distance%48 + 48)%48);
      const y = (i*3.37 + 12 - (state.elapsed*17)%12)%12;
      const streak = zone !== 4;
      put(rain,roadCenterX(z)+(streak ? (i%2?1:-1)*(5+i%6) : 11*Math.sin(i*7)),y,z,.018,streak ? .018 : .45,streak?2:.02);
    }
  }
  for(const mesh of batches) {
    mesh.visible = mesh.count > 0;
    if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
  }
}
