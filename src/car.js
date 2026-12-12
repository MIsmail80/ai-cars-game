// ============================================================
//  Car factory — procedural boxy car builder
// ============================================================

import * as THREE from 'three';

export function buildCar(bodyColor, isPlayer = false) {
  const car = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor, metalness: 0.35, roughness: 0.52
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111122, metalness: 0.4, roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x66ccff, metalness: 0.55, roughness: 0.32, transparent: true, opacity: 0.8
  });

  // main body
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 4.4), bodyMat);
  body.position.y = 0.65;
  body.castShadow = true;
  car.add(body);
  car.userData.paint = bodyMat;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(.55,.18,.05),new THREE.MeshStandardMaterial({color:0xd1dbec}));
  plate.position.set(0,.62,2.22);
  car.add(plate);
  for(const side of [-1,1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(.25,.15,.28),darkMat);
    mirror.position.set(1.13*side,1.08,-.9);
    car.add(mirror);
  }

  // cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 2.2), glassMat);
  cabin.position.set(0, 1.25, 0.1);
  cabin.castShadow = true;
  car.add(cabin);

  // spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.5), darkMat);
  spoiler.position.set(0, 1.35, 2.0);
  car.add(spoiler);
  const spoilerLegL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.4, 0.15), darkMat);
  spoilerLegL.position.set(-0.8, 1.15, 2.0);
  car.add(spoilerLegL);
  const spoilerLegR = spoilerLegL.clone();
  spoilerLegR.position.x = 0.8;
  car.add(spoilerLegR);

  // wheels
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.4, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 });
  const wheelPositions = [
    [-1.15, 0.42, -1.4], [1.15, 0.42, -1.4],
    [-1.15, 0.42, 1.4], [1.15, 0.42, 1.4]
  ];
  const wheels = [];
  for (const [x, y, z] of wheelPositions) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(x, y, z);
    w.castShadow = true;
    car.add(w);
    wheels.push(w);
  }

  // lights
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffcc, emissiveIntensity: 2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 2 });
  for (const side of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.1), headMat);
    head.position.set(side * 0.7, 0.75, -2.21);
    car.add(head);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.1), tailMat);
    tail.position.set(side * 0.7, 0.75, 2.21);
    car.add(tail);
  }

  car.userData.wheels = wheels;
  car.userData.isPlayer = isPlayer;
  return car;
}