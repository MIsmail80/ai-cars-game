import * as THREE from 'three';
import { ROAD_WIDTH } from './config.js';
import { candyPoint, runs, ramp, period } from './candyPath.js';

const pink = 0xff2879, mint = 0x11e7bb, grape = 0x883af5, lemon = 0xffd626;
const cream = 0xfff6dc, plum = 0x381564;
const paint = [pink, mint, grape, lemon];
const axis = new THREE.Vector3(1,0,0);

const white = 0xfff8df;
const offset = new THREE.Vector3();
const normal = new THREE.Vector3();
const rotation = new THREE.Quaternion();

// Project only the render matrices into the player's tangent frame.
// Spawning, lane changes and collisions still use distance along the track.
export function renderLoopTraffic(distance, objects, draw) {
  const { y, z, frameAngle } = candyPoint(distance);
  for (const obj of objects) {
    const p = candyPoint(distance - obj.position.z);
    offset.set(obj.position.x, p.y-y, p.z-z).applyAxisAngle(axis,-frameAngle);
    rotation.setFromAxisAngle(axis,p.angle-frameAngle);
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
function ribbon(samples) {
  const positions = [], colors = [], indices = [];
  const w = ROAD_WIDTH/2;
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
      if (j===3 || j===9) return i%6 < 3 ? white : p.rail;
      return j===6 ? p.color : p.rail;
    });
  }
  for (const side of [-1,1]) {
    const x = side * 2.1;
    strip([x-.085,.025],[x+.085,.025],(p,i) => i%5<3 ? (p.line ?? white) : p.color);
    strip([side*5.92,.025],[side*6.14,.025],() => cream);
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

function shapes() {
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = i*Math.PI/5, r = i%2 ? .53 : 1;
    star[i ? 'lineTo' : 'moveTo'](r*Math.sin(a), r*Math.cos(a));
  }
  const spiral = [];
  for (let i = 0; i <= 72; i++) {
    const a = i*Math.PI/16;
    spiral.push(new THREE.Vector3(i/84*Math.cos(a), i/84*Math.sin(a), .23));
  }
  return {
    ball: new THREE.SphereGeometry(1,16,10),
    stud: new THREE.SphereGeometry(1,8,5),
    box: new THREE.BoxGeometry(),
    stick: new THREE.CylinderGeometry(1,1,1,16),
    hoop: new THREE.TorusGeometry(1,.045,8,56),
    swirl: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiral),80,.1,6,false),
    star: new THREE.ExtrudeGeometry(star,{depth:.23,bevelSegments:2,bevelSize:.08,bevelThickness:.08})
  };
}

function makeRun(run, index, geometry, plastic) {
  const group = new THREE.Group();
  const base = paint[index], accent = paint[(index+1)%4];
  const point = s => {
    const p = candyPoint(run.start+s);
    p.z += run.depth;
    return p;
  };

  // Build only the solid portions. Each cut ends with a striped bumper.
  const last = run.length + run.loop;
  const ranges = run.gap ? [[0,run.gap[0]],[run.gap[1],last]] : [[0,last]];
  for (const [from,to] of ranges) {
    const samples = [];
    for (let s = from; s <= to; s += 2) {
      const p = point(s);
      p.color = s >= run.length ? accent : base;
      p.rail = s >= run.length ? base : accent;
      if (p.launchZone) p.color = grape;
      if (p.color === mint || p.color === lemon) p.line = plum;
      samples.push(p);
    }
    group.add(ribbon(samples));
  }

  // Group decorations by shape so that hundreds of pieces cost a few draws.
  const pieces = new Map();
  const dummy = new THREE.Object3D();
  function put(type, color, x,y,z, w,h,d, pitch=0, yaw=0, roll=0) {
    dummy.position.set(x,y,z);
    dummy.rotation.set(pitch,yaw,roll);
    dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    if (!pieces.has(type)) pieces.set(type, []);
    pieces.get(type).push([dummy.matrix.clone(),new THREE.Color(color)]);
  }
  function rocket(x,y,z,color) {
    put('ball',cream,x,y+4,z,1.65,3.6,1.65);
    put('ball',color,x,y+6,z,1.47,2.4,1.47);
    put('ball',lemon,x,y+4,z+1.54,.88,.88,.24);
    put('ball',plum,x,y+4,z+1.7,.66,.66,.2);
    put('ball',cream,x-.19,y+4.22,z+1.9,.17,.17,.06);
    for (const side of [-1,1]) {
      put('ball',color,x+side*1.48,y+1.7,z,.6,1.9,.6,0,0,side*.46);
    }
    put('ball',lemon,x,y-.5,z,.86,1.8,.86);
  }

  // A rainbow gateway with a star medal and a checkered start line.
  const gate = point(index ? 28 : 80);
  for (let i=0; i<4; i++) {
    const r = 8.1+i*.7;
    put('hoop',paint[i],gate.x,gate.y,gate.z,r,r,r);
  }
  put('star',lemon,gate.x,gate.y+9.3,gate.z+.5,2,2,2);
  for (let col=0; col<16; col++) {
    for (let row=0; row<2; row++) {
      const p = point((index ? 28 : 80)+row*.82);
      put('box',(col+row)%2 ? cream : plum,p.x-6.15+col*.82,p.y+.04,p.z,.83,.06,.84,p.angle);
    }
  }

  // Bright studs on the rails continue around the inverted part of the loop.
  for (let s=4; s<last; s+=10) {
    const p = point(s);
    if (p.airborne) continue;
    for (const side of [-1,1]) {
      put('stud',lemon,p.x+side*6.69,p.y+Math.cos(p.angle),p.z+Math.sin(p.angle),.28,.28,.28);
    }
  }
  if (run.gap) {
    const [start,end] = run.gap;
    for (const s of run.gap) {
      const p = point(s);
      for (let i=0; i<14; i++) {
        put('box',i%2 ? lemon : plum,p.x+i-6.5,p.y-.32,p.z,1,.7,.5,p.angle);
      }
    }
    for (const side of [-1,1]) {
      const p = point(start);
      rocket(p.x+side*10,p.y,p.z,side<0 ? pink : mint);
      for (let s=start-ramp+4; s<start; s+=6) {
        const q = point(s);
        for (const lane of [-4.2,0,4.2]) {
          put('box',lemon,q.x+lane+side*.78,q.y+.075,q.z,2,.07,.68,q.angle,-side*.56);
        }
      }
    }
    for (let i=1; i<=3; i++) {
      const p = point(start+(end-start)*i/4);
      put('hoop',paint[i],p.x,p.y+1.5,p.z,8,8,8,p.angle);
      put('star',lemon,p.x,p.y+9.5,p.z,1.3,1.3,1.3);
    }
  }

  for (const side of [-1,1]) {
    if (!index) rocket(gate.x+side*11.6,gate.y,gate.z+3,side<0 ? mint : pink);
    for (let s=22, i=0; s<run.length-18; s+=44, i++) {
      const p = point(s);
      const color = paint[(index+i+side+4)%4];
      const x = p.x+side*(16+4*(i%3)), y = 6+5*(i%2);
      put('stick',cream,x,y/2-9,p.z,.34,y+18,.34);
      put('stick',color,x,y,p.z,4,1.85,4,Math.PI/2);
      put('swirl',cream,x,y,p.z,4,4,4);
      put('star',lemon,x+side*8,y+9,p.z-9,1.8,1.8,1.8,0,0,side*.27);
    }
    // Clusters of cotton candy below the track and outside the loops.
    for (let i=0; i<run.length/32; i++) {
      const z = -32*i;
      const x = side*(42+13*Math.sin(i*4+index));
      const y = -14+Math.cos(i*7)*3;
      put('ball',0xffc0df,x,y,z,22,12,18);
      put('ball',cream,x-side*18,y-2,z+7,16,10,13);
      put('ball',0xb69aff,x+side*19,y+4,z-8,15,17,16);
      put('ball',cream,x+side*38,y+15,z,21,27,18);
    }
  }
  for (const [type, entries] of pieces) {
    const batch = new THREE.InstancedMesh(geometry[type],plastic,entries.length);
    entries.forEach(([matrix,color],i) => {
      batch.setMatrixAt(i,matrix);
      batch.setColorAt(i,color);
    });
    group.add(batch);
  }
  return group;
}

export function createMaryamWorld(scene) {
  const group = new THREE.Group();
  const geometry = shapes();
  const plastic = new THREE.MeshStandardMaterial({roughness:.34});
  const sections = runs.map((run,i) => makeRun(run,i,geometry,plastic));
  group.add(...sections);
  scene.add(group);
  function update(distance) {
    const p = candyPoint(distance);
    group.rotation.x = -p.frameAngle;
    group.position.set(0,-p.y,-p.z).applyAxisAngle(axis,-p.frameAngle);
    // Move the section behind the previous loop to the far end, beyond the fog.
    for (let i=p.section-1; i<=p.section+2; i++) {
      const index = (i+runs.length)%runs.length;
      const run = runs[index];
      const startZ = candyPoint(run.start+Math.floor(i/runs.length)*period).z;
      sections[index].position.z = startZ;
      // Allow for the loop radius and chase camera beyond the end of a run.
      const margin = scene.fog.far + run.loop/(2*Math.PI) + 16;
      sections[index].visible = p.z <= startZ+margin && p.z >= startZ-run.length-margin;
    }
  }
  return {group,update};
}
