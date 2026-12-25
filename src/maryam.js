import * as THREE from 'three';
import { ROAD_WIDTH } from './config.js';

const straight = 200, circumference = 240, length = straight + circumference;
const radius = circumference / (2 * Math.PI);
const blue = 0x009eed, orange = 0xff6508, black = 0x162033, white = 0xfff8df;

// Keep simulation distances linear. Each turn moves across to the next
// straight so that its entry and exit have separate lanes and supports.
export function loopPoint(distance) {
  const d = distance + 100;
  const section = Math.floor(d / length);
  const s = d - section * length;
  const u = Math.max(0, (s - straight) / circumference);
  const angle = u * Math.PI * 2;
  const side = section % 2 ? -1 : 1;
  return {
    section, angle,
    x: side * (24 * u*u*(3-2*u) - 12),
    y: radius * (1 - Math.cos(angle)),
    z: -section * straight - Math.min(s, straight) - radius * Math.sin(angle)
  };
}

const axis = new THREE.Vector3(1,0,0);
const offset = new THREE.Vector3();
const normal = new THREE.Vector3();
const rotation = new THREE.Quaternion();

// Project only the render matrices into the player's tangent frame.
// Spawning, lane changes and collisions still use distance along the track.
export function renderLoopTraffic(distance, objects, draw) {
  const origin = loopPoint(distance);
  for (const obj of objects) {
    const p = loopPoint(distance - obj.position.z);
    offset.set(obj.position.x, p.y-origin.y, p.z-origin.z).applyAxisAngle(axis,-origin.angle);
    rotation.setFromAxisAngle(axis,p.angle-origin.angle);
    offset.addScaledVector(normal.set(0,1,0).applyQuaternion(rotation),obj.position.y);
    obj.matrixAutoUpdate = false;
    obj.matrix.compose(offset, rotation.multiply(obj.quaternion), obj.scale);
    obj.matrixWorldNeedsUpdate = true;
  }
  try { draw(); }
  finally {
    for (const obj of objects) obj.matrixAutoUpdate = true;
  }
}

// Sweep the plastic deck, raised lips and inset lane markings together.
function ribbon(samples, halfWidth, lanes) {
  const positions = [], colors = [], indices = [];
  const w = halfWidth;
  const profile = [
    [-w,-.65],[-w,.78],[-w+.16,.96],[-w+.48,.96],[-w+.58,.77],[-w+.58,0],
    [w-.58,0],[w-.58,.77],[w-.48,.96],[w-.16,.96],[w,.78],[w,-.65],[-w,-.65]
  ];
  const color = new THREE.Color();
  function strip(a,b,paint) {
    for (let i=0;i<samples.length;i++) {
      const p = samples[i], n = positions.length/3;
      color.set(paint(p,i));
      for (const [x,h] of [a,b]) {
        positions.push(p.x+x, p.y+h*Math.cos(p.angle), p.z+h*Math.sin(p.angle));
        colors.push(color.r,color.g,color.b);
      }
      if (i) indices.push(n-2,n-1,n,n,n-1,n+1);
    }
  }
  for (let j=1;j<profile.length;j++) {
    strip(profile[j-1],profile[j],(p,i) => {
      if (j===3 || j===9) return i%6 < 3 ? white : p.color;
      return p.color;
    });
  }
  if (lanes) {
    for (const side of [-1,1]) {
      const x = side * 2.1;
      strip([x-.085,.025],[x+.085,.025],(p,i) => i%5<3 ? white : p.color);
      strip([side*5.92,.025],[side*6.14,.025],() => black);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    vertexColors:true, side:THREE.DoubleSide, roughness:.3
  }));
  mesh.receiveShadow = true;
  return mesh;
}

function makeSection(index) {
  const group = new THREE.Group();
  const side = index ? -1 : 1;
  const samples = [];
  for (let s=0;s<=length;s+=2) {
    const p = loopPoint(index*length+s-100);
    p.z += index*straight;
    p.color = s < straight ? blue : index ? blue : orange;
    samples.push(p);
  }
  group.add(ribbon(samples, ROAD_WIDTH/2, true));
  // A contrasting band at the inverted midpoint of each loop.
  const apex = samples[(straight + circumference/2)/2];
  const stripe = new THREE.InstancedMesh(new THREE.BoxGeometry(.8,.04,.8),
    new THREE.MeshStandardMaterial(),32);
  for (let i=0;i<32;i++) {
    const col = i%16, row = Math.floor(i/16);
    stripe.setColorAt(i,new THREE.Color((col+row)%2 ? white : black));
    stripe.setMatrixAt(i,new THREE.Matrix4().makeTranslation(apex.x-6+col*.8,apex.y-.025,apex.z+row*.8));
  }
  group.add(stripe);

  const plastic = new THREE.MeshStandardMaterial({roughness:.38});
  const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(),plastic,300);
  const cones = new THREE.InstancedMesh(new THREE.CylinderGeometry(.12,.82,2.35,16),plastic,24);
  group.add(boxes,cones);
  boxes.count = cones.count = 0;
  const dummy = new THREE.Object3D();
  function put(color,x,y,z,w,h,d,mesh=boxes) {
    dummy.position.set(x,y,z);
    dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    mesh.setColorAt(mesh.count,new THREE.Color(color));
    mesh.setMatrixAt(mesh.count++,dummy.matrix);
  }
  const cx = -12*side;
  for (const sign of [-1,1]) {
    put(black,sign*12,-.92,-200,16,.7,24);
    for (let i=0;i<10;i++) {
      const z = -10-i*20, x = cx+sign*9;
      put(black,x,-1.12,z,2.2,.3,2.2);
      put(orange,x,.19,z,1,1,1,cones);
      put(white,x,.36,z,.96,.3,.96);
      put(orange,cx+sign*7.12,.12,z,.4,1.65,2.6);
    }
    for (const z of [-36,-144]) {
      const x = cx + sign*8.4;
      put(black,x,3,z,.21,8,.21);
      for (let i=0;i<6;i++) for (let j=0;j<4;j++) {
        put((i+j)%2 ? white : black,x+sign*(i+.5)*.68,6.65-j*.68,z,.69,.69,.16);
      }
    }
    // Paired smaller stunt loops on the sides of the main course.
    const ring = [];
    const r = sign===side ? 17 : 21;
    for (let j=0;j<=96;j++) {
      const angle = j*Math.PI/48;
      ring.push({x:0,y:r*(1-Math.cos(angle)),z:-r*Math.sin(angle),angle,
        color:sign===side ? blue : orange});
    }
    const loop = ribbon(ring,3,false);
    loop.position.set(44*sign,0,-188);
    loop.rotation.y = sign*.93;
    group.add(loop);
    put(black,44*sign,-.65,-188,14,1.5,12);
  }
  // Timing gate and checkered stripe.
  for (const sign of [-1,1]) {
    put(blue,cx+sign*7.65,3.3,-132,1.3,9,2);
    put(black,cx+sign*7.65,.1,-132,2,2.6,3);
  }
  put(orange,cx,8,-132,17,2,2);
  for (let i=0;i<16;i++) for (let j=0;j<2;j++) {
    const color = (i+j)%2 ? white : black;
    put(color,cx-6+i*.8,7.6+j*.8,-130.95,.81,.8,.16);
    put(color,cx-6+i*.8,.02,-132+j*.8,.81,.03,.81);
  }
  return group;
}

export function createMaryamWorld(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const sections = [makeSection(0),makeSection(1)];
  const copies = [sections[0],sections[1],sections[0].clone(),sections[1].clone()];
  group.add(...copies);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1000,1000),
    new THREE.MeshStandardMaterial({color:0xe2b786,roughness:.76}));
  floor.rotation.x = -Math.PI/2;
  floor.receiveShadow = true;
  group.add(floor);
  function update(distance) {
    const p = loopPoint(distance);
    group.rotation.x = -p.angle;
    group.position.set(0,-p.y,-p.z).applyAxisAngle(axis,-p.angle);
    floor.position.set(0,-1.25,p.z);
    for (let i=p.section-1;i<=p.section+2;i++) {
      copies[(i+4)%4].position.z = -i*straight;
    }
  }
  return { group, update };
}
