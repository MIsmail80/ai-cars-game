import * as THREE from 'three';
import { elevation, roadCenterX, roadState } from './road.js';
import { bridgeHeight, colors } from './tiles.js';

// A square with two tabs on each side. Reuse it for towers, gates and roofs.
function puzzlePiece() {
  const shape = new THREE.Shape();
  shape.moveTo(-.5, -.5);
  for (let side = 0; side < 4; side++) {
    const angle = side * Math.PI / 2;
    const c = Math.cos(angle), s = Math.sin(angle);
    for (const [x,y] of [[-.31,-.5],[-.31,-.68],[-.1,-.68],[-.1,-.5],
      [.1,-.5],[.1,-.68],[.31,-.68],[.31,-.5],[.5,-.5]]) {
      shape.lineTo(c*x - s*y, s*x + c*y);
    }
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1, bevelThickness: .04, bevelSize: .022, bevelSegments: 2
  });
  return geo.center();
}

function makeRug() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  g.fillStyle = '#67445a';
  g.fillRect(0, 0, 256, 256);
  g.translate(128, 128);
  g.rotate(Math.PI / 4);
  for (const [size, color] of [[178, '#a47571'], [160, '#533c54'], [105, '#966564'], [80, '#70405a']]) {
    g.fillStyle = color;
    g.fillRect(-size/2, -size/2, size, size);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(30, 30);
  map.anisotropy = 4;
  return map;
}

export function createToyWorld(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const palette = colors.map(hex => new THREE.Color(hex));
  const material = new THREE.MeshStandardMaterial({roughness: .36, envMapIntensity: .8});
  const pieces = new THREE.InstancedMesh(puzzlePiece(), material, 160);
  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, 240);
  for (const mesh of [pieces, rails]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600),
    new THREE.MeshStandardMaterial({map: makeRug(), roughness: 1}));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  const dummy = new THREE.Object3D();
  function place(mesh, color, x,y,z, w,h,d, angle = 0) {
    dummy.position.set(x,y,z);
    dummy.scale.set(w,h,d);
    dummy.rotation.z = angle;
    dummy.updateMatrix();
    mesh.setColorAt(mesh.count, palette[(color % 8 + 8) % 8]);
    mesh.setMatrixAt(mesh.count++, dummy.matrix);
  }

  function update() {
    const distance = roadState.distance;
    const base = floor.position.y = -1 - bridgeHeight(distance);
    floor.material.map.offset.y = (distance % 20) / 20;
    pieces.count = rails.count = 0;
    // Keep the side walls continuous around bends and on the sloping deck.
    const first = Math.floor(distance / 5) - 4;
    for (let i = first; i < first + 56; i++) {
      const z = distance - i * 5;
      const x = roadCenterX(z), y = elevation(z);
      const dx = roadCenterX(z-5) - x, dy = elevation(z-5) - y;
      for (const side of [-1, 1]) {
        const edge = x + side * 7.22;
        place(rails, i, edge + dx/2, y + dy/2 - .35, z-2.5, .54, 1.38, 5.06);
        // Shear a unit box along its local Z axis.
        dummy.matrix.elements[8] = -dx;
        dummy.matrix.elements[9] = -dy;
        rails.setMatrixAt(rails.count-1, dummy.matrix);
        if (i % 2 === 0 && y - base > 2) {
          place(rails, i+1, edge, (base+y)/2, z, 1.1, y-base, 2);
          place(pieces, i+3, edge + side*1.6, (base+y)/2, z, 3, (y-base)*.74, 1);
        }
        if ((i-6) % 30 === 0) {
          if (y - base > 1) {
            place(rails, 3, x+side*10, (base+y)/2, z, 3, y-base, 1.5);
          }
          // Twin stacks and the green/pink pitched roof in Anas's photos.
          place(pieces, 4, x+side*10, y+1.8, z, 4, 4, 1.6);
          place(pieces, 2, x+side*10, y+6.5, z, 4, 4, 1.6);
          for (let j = 0; j < 2; j++) {
            place(pieces, j ? 5 : 2, x+side*(8-j*5.4), y+9.8+j*2.65,
              z, 5.95, 1.4, 3, -side*Math.atan(.5));
          }
        } else if (i % 4 === 0) {
          const height = 1 + Math.abs((i/4 + side) % 4);
          for (let j = 0; j < height; j++) {
            place(pieces, i/4+j+side, x+side*(19+height), base+3+j*6, z, 5, 5, 4);
          }
        }
      }
    }
    for (const mesh of [pieces, rails]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }
  return {group, update};
}
