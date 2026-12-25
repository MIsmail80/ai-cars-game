import * as THREE from 'three';
import { elevation, roadCenterX, roadPitch } from './road.js';
import { bridgeHeight } from './anasPath.js';
import { getDayFactor } from './daynight.js';
import { state } from './state.js';
import { colors, labelCanvas, printMap } from './tiles.js';
import { makeTargets } from './toyTargets.js';

// A thin, injection-moulded slab. The pair of teeth on each edge nest in
// the opposing pair on the next slab. Pitch .96, front face at +.11.
function puzzlePiece() {
  const shape = new THREE.Shape();
  shape.moveTo(-.4,-.4);
  for (let side=0;side<4;side++) {
    const a = side*Math.PI/2;
    for (const [x,y] of [[-.31,-.4],[-.31,-.54],[-.18,-.54],[-.18,-.4],
      [.015,-.4],[.015,-.54],[.145,-.54],[.145,-.4],[.4,-.4]]) {
      shape.lineTo(Math.cos(a)*x-Math.sin(a)*y, Math.sin(a)*x+Math.cos(a)*y);
    }
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth:.19, bevelThickness:.015, bevelSize:.012, bevelSegments:2
  }).center();
}

// Scalloped borders, leaves, rosettes and flecks of pile inspired by the rug.
function makeRug() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d');
  g.fillStyle = '#bc927d';
  g.fillRect(0,0,1024,1024);
  g.translate(512,512);
  const oval = (x,y,w,h,color) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x,y,w,h,0,0,2*Math.PI);
    g.fill();
  };
  for (let j=0;j<12;j++) {
    g.rotate(Math.PI/6);
    oval(350,0,139,112,'#5a3e46');
    oval(350,0,126,100,'#e4c099');
    oval(371,0,84,48,'#536151');
    oval(380,0,70,29,'#849572');
  }
  for (let i=0;i<5;i++) {
    for (let j=0;j<9;j++) {
      g.rotate(2*Math.PI/9);
      oval(215-i*46,0,99-i*15,94-i*16,['#672c44','#a34350','#ce6464','#742a45','#dc977b'][i]);
    }
    g.rotate(.32);
  }
  for (let i=0;i<95000;i++) {
    g.fillStyle = i%2 ? '#ffeccc38' : '#280f293d';
    g.fillRect(Math.random()*1024-512, Math.random()*1024-512,2,4);
  }
  const map = printMap(g);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(10,10);
  return map;
}

// A fading horizon behind the toy skyline keeps the high decks readable.
function makeSky(group) {
  const horizon = new THREE.Color(), zenith = new THREE.Color();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(460,40,24), new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false,
    uniforms:{horizon:{value:horizon},zenith:{value:zenith}},
    vertexShader:`
      varying float height;
      void main(){
        height=position.y/460.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float height;
      uniform vec3 horizon,zenith;
      void main(){
        gl_FragColor=vec4(mix(horizon,zenith,smoothstep(-.08,.42,height)),1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder = -10;
  group.add(sky);
  const day = new THREE.Color(0xffedcd), blue = new THREE.Color(0x46b6ff);
  return fog => {
    horizon.set(0x573766).lerp(day,getDayFactor());
    zenith.set(0x100b39).lerp(blue,getDayFactor());
    fog.color.copy(horizon);
  };
}

function contactShadow(group) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  const shade = g.createRadialGradient(64,64,12,64,64,64);
  shade.addColorStop(0,'#14081cef');
  shade.addColorStop(.54,'#14081cc0');
  shade.addColorStop(1,'#14081c00');
  g.fillStyle = shade;
  g.fillRect(0,0,128,128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.15,5.65),
    new THREE.MeshBasicMaterial({map:printMap(g),transparent:true,opacity:.72,depthWrite:false}));
  group.add(shadow);
  return shadow;
}

const gates = new Set([2,17,42,54,67,69,71,73,75,92,103,139,153,167,174,181,192]);

export function createToyWorld(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const sky = makeSky(group);
  const shadow = contactShadow(group);
  const batches = [];
  function batch(geometry,material,count,shadow=false) {
    const mesh = new THREE.InstancedMesh(geometry,material,count);
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batches.push(mesh);
    group.add(mesh);
    return mesh;
  }
  const palette = colors.map(hex => new THREE.Color(hex));
  const plastic = new THREE.MeshStandardMaterial({roughness:.28, envMapIntensity:.6});
  const geometry = puzzlePiece();
  const pieces = batch(geometry,plastic,180,true);
  const blocks = batch(new THREE.BoxGeometry(),plastic,300);
  const prints = colors.map((_,i) => batch(new THREE.PlaneGeometry(),
    new THREE.MeshStandardMaterial({map:printMap(labelCanvas(i).getContext('2d')),roughness:.43,alphaTest:.5}),50));
  const lamps = batch(new THREE.SphereGeometry(1,10,8),
    new THREE.MeshStandardMaterial({emissive:0xffad42,emissiveIntensity:1.35}),120);
  const targets = makeTargets(group,geometry);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(700,700),
    new THREE.MeshStandardMaterial({map:makeRug(),roughness:1,envMapIntensity:.28}));
  floor.rotation.x = -Math.PI/2;
  floor.receiveShadow = true;
  group.add(floor);

  const dummy = new THREE.Object3D();
  function place(mesh,color,x,y,z,w,h,d,angle=0,tilt=0) {
    dummy.position.set(x,y,z);
    dummy.scale.set(w,h,d);
    dummy.rotation.set(tilt,0,angle,'ZXY');
    dummy.updateMatrix();
    if (color !== null) mesh.setColorAt(mesh.count,palette[color & 7]);
    mesh.setMatrixAt(mesh.count++,dummy.matrix);
  }
  function tile(color,x,y,z,size,angle=0,tilt=0) {
    place(pieces,color,x,y,z,size,size,size,angle,tilt);
    if (tilt === 0) place(prints[color & 7],null,x,y,z+.112*size,size*.52,size*.52,1,angle);
  }
  function lamp(x,y,z,r=.25) {
    place(lamps,1,x,y,z,r,r,r);
  }
  function edge(color,side,z,length,offset,width,height,top) {
    const x = roadCenterX(z), y = elevation(z);
    const dx = roadCenterX(z-length)-x, dy = elevation(z-length)-y;
    place(blocks,color,x+side*offset+dx/2,y+top-height/2+dy/2,z-length/2,width,height,length+.014);
    dummy.matrix.elements[8] = -dx;
    dummy.matrix.elements[9] = -dy;
    blocks.setMatrixAt(blocks.count-1,dummy.matrix);
  }
  function update(distance) {
    sky(scene.fog);
    shadow.position.set(roadCenterX(0)+state.offset,.062,0);
    shadow.rotation.set(-Math.PI/2+roadPitch(0),0,-Math.atan2(roadCenterX(-5)-roadCenterX(0),5));
    const base = floor.position.y = -1.15-bridgeHeight(distance);
    floor.material.map.offset.y = (distance%70)/70;
    for (const mesh of batches) mesh.count = 0;
    const first = Math.floor(distance/14)-2;
    for (let i=first;i<first+21;i++) {
      const z = distance-i*14;
      const x = roadCenterX(z), y = elevation(z);
      const k = (i%200+200)%200;
      const zone = Math.floor(k/50);
      for (const side of [-1,1]) {
        // Each tile has two solid tabs on each side, even on a sloping deck.
        for (let j=0;j<3;j++) edge(-i-1,side,z-j*14/3,14/3,6.94,.28,1.12,.12);
        for (const offset of [2,8.3]) edge(-i-1,side,z-offset,3.4,7.76,1.52,1.06,0);
        if (y-base>2 && k%2===0) {
          const height = y-base-.52;
          const count = Math.ceil(height/5);
          const size = height/(count*.96);
          for (let j=0;j<count;j++) tile(k+j,x+side*6,base+(j+.5)*size*.96,z,size);
          place(blocks,k+1,x+side*7.3,y+.52,z,.35,1.05,.35);
          lamp(x+side*7.3,y+1.12,z);
        }

        // The start house, a covered gallery, a row of pinwheels and a
        // string of lighted gateways give the four bridges different profiles.
        if (gates.has(k)) {
          const center = x+side*10.2;
          if (y-base>1.2) place(blocks,k,center,(base+y)/2,z,3.4,y-base,2.5);
          for (let j=0;j<2;j++) tile(4+j*2+zone,center,y+1.65+j*4.8,z,5);
          const pitch = zone===1 ? .1 : .48;
          const half = 5.1/Math.cos(pitch);
          for (let j=0;j<2;j++) {
            const px = x+side*(7.65-5.1*j);
            const py = y+8.7+(2.55+5.1*j)*Math.tan(pitch);
            tile((j ? 0 : 2)+zone,px,py,z,half/.96,-side*pitch,-Math.PI/2);
            for (const dx of [-1.45,0,1.45]) {
              lamp(px+dx,py-.42-side*dx*Math.tan(pitch),z+half*.51,.19);
            }
          }
          if (side===1) lamp(x,y+8.7+10.2*Math.tan(pitch),z,.68);
        }
        if (k%3===0) {
          const n = 2+(k+side+6)%4;
          const size = 5.3;
          const px = x+side*(19+(k%5)*2);
          for (let j=0;j<n;j++) tile(k+side+j,px,base+size*(.48+.96*j),z,size);
          const py = base+size*n*.96;
          if (zone===2 || (k+side)%5===0) {
            const spin = side*state.elapsed*1.7+k;
            for (let j=0;j<4;j++) {
              const a = spin+j*Math.PI/2;
              tile(j+1,px+4*Math.cos(a),py+4*Math.sin(a),z+1.7,4.3,a+.3);
            }
            lamp(px,py,z+2.3,1.8);
          } else lamp(px,py,z,.82);
        }
      }
    }
    // A pair of gold sprays marks the fourth letter. Use the race clock so
    // the confetti also freezes on pause.
    const age = state.elapsed-state.treasureAt;
    if (age < .88) {
      for (let j=0;j<24;j++) {
        const side = j%2 ? 1 : -1;
        const z = age*(j%7)-4;
        const y = 1 + (7+j%6)*age - 10*age*age;
        place(blocks,1,roadCenterX(z)+state.offset+side*(1+age*(3+j%5)),y,z,
          .13,.32,.08,j+age*6,age*9);
      }
    }
    for (const mesh of batches) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    targets(distance);
  }
  return {group,update};
}
