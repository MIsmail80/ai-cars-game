import * as THREE from 'three';
import { LANES } from './config.js';
import { nextEvent, word } from './anasPath.js';
import { roadCenterX, elevation, roadPitch } from './road.js';
import { state } from './state.js';
import { printMap } from './tiles.js';

function signMap(symbol, face, text) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  g.fillStyle = face;
  g.beginPath();
  g.roundRect(6,6,244,244,40);
  g.fill();
  g.lineWidth = 10;
  g.strokeStyle = 'white';
  g.stroke();
  g.font = '900 200px Arial';
  g.textAlign = 'center';
  g.fillStyle = text;
  g.fillText(symbol,128,199);
  return printMap(g);
}

function ballMap() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  for (let i=0; i<8; i++) {
    g.fillStyle = ['#ff2135','#fff6dc','#2565da','#ffd426'][i%4];
    g.fillRect(i*64,0,64,256);
    g.fillStyle = '#27153d44';
    g.fillRect(i*64,0,2,256);
  }
  g.fillStyle = '#ee1133';
  g.fillRect(0,0,512,24);
  g.fillRect(0,232,512,24);
  return printMap(g);
}

export function makeTargets(group, piece) {
  function add(geometry, material) {
    const mesh = new THREE.Mesh(geometry,material);
    group.add(mesh);
    return mesh;
  }
  const prints = Array.from(word, l => signMap(l,'#fff6bb','#542161'));
  const tile = add(piece, new THREE.MeshStandardMaterial({
    color:0xffb400, emissive:0xff8800, emissiveIntensity:.38, roughness:.21, metalness:.32
  }));
  tile.scale.setScalar(3.15);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(.68,.68),
    new THREE.MeshBasicMaterial({map:prints[0], alphaTest:.5}));
  face.position.z = .12;
  tile.add(face);
  const halo = add(new THREE.TorusGeometry(2.35,.065,8,48),
    new THREE.MeshBasicMaterial({color:0xffeb69}));
  const ball = add(new THREE.SphereGeometry(1.55,32,20),
    new THREE.MeshStandardMaterial({map:ballMap(),roughness:.27}));
  ball.castShadow = tile.castShadow = true;
  const warning = add(new THREE.PlaneGeometry(1.55,1.55),
    new THREE.MeshBasicMaterial({map:signMap('!','#e21734','white'),alphaTest:.5}));
  const arrows = add(new THREE.PlaneGeometry(2.7,2.7),
    new THREE.MeshBasicMaterial({map:signMap('❯','#00d897','#12234b'),alphaTest:.5}));
  arrows.rotation.z = Math.PI/2;
  const markers = ['letter','boost','ball'].map((type,i) => {
    const color = ['#ffd630','#00d897','#ff123c'][i];
    const map = signMap(['★','❯','!'][i],color,i === 2 ? 'white' : '#12234b');
    const material = new THREE.MeshBasicMaterial({map,alphaTest:.5});
    const stamps = [];
    for (let j=0;j<3;j++) stamps.push(add(new THREE.PlaneGeometry(3.2,3.2),material));
    return {type,stamps};
  });

  return distance => {
    // Keep the ball visible as it passes the car. Consume letters immediately.
    const recent = nextEvent(distance-10);
    const event = recent.type === 'ball' ? recent : nextEvent(distance+2);
    const ahead = event.position-distance;
    const {type,lane} = event;
    const z = -ahead;
    const x = roadCenterX(z)+LANES[lane], y = elevation(z);
    tile.visible = halo.visible = type === 'letter';
    ball.visible = warning.visible = type === 'ball';
    arrows.visible = type === 'boost';
    if (arrows.visible) arrows.position.set(x,y+1.9+.25*Math.sin(state.elapsed*6),z);
    if (tile.visible) {
      face.material.map = prints[state.letters];
      tile.position.set(x,y+2.5+.18*Math.sin(state.elapsed*4),z);
      tile.rotation.y = .32*Math.sin(state.elapsed*3);
      halo.position.copy(tile.position);
    }
    if (ball.visible) {
      // Roll from the opposite shoulder and settle in the marked lane before
      // contact. The travel is distance-based, so braking never changes lanes.
      const side = lane === 0 ? 1 : -1;
      const shift = (side*5.2-LANES[lane])*THREE.MathUtils.smoothstep(ahead,14,105);
      const hit = state.ballHitAt === event.position;
      const bounce = hit ? Math.max(0,2-ahead) : 0;
      ball.position.set(x+shift-side*bounce,y+1.55+bounce*.8,z-1.25-bounce);
      ball.rotation.set(.45+bounce*.5,0,-shift/1.55);
      warning.visible = ahead > 2;
      warning.position.set(x,y+3.95,z-1.25);
    }
    for (const {type:kind,stamps} of markers) {
      stamps.forEach((stamp,j) => {
        stamp.visible = kind === type;
        if (!stamp.visible) return;
        const at = z+5+j*5;
        stamp.position.set(roadCenterX(at)+LANES[lane],elevation(at)+.095,at);
        stamp.rotation.set(-Math.PI/2+roadPitch(at),0,type === 'boost' ? Math.PI/2 : 0);
      });
    }
  };
}
