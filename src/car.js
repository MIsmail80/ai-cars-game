// ============================================================
//  Car factory — procedural boxy car builder
// ============================================================

import * as THREE from 'three';

export function buildCar(bodyColor, isPlayer = false, style) {
  const gt = style === 'gt';
  const car = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor, metalness: 0.35, roughness: 0.52
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111122, metalness: 0.4, roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? 0x142234 : 0x66ccff, metalness: 0.55, roughness: 0.32, transparent: !isPlayer, opacity: isPlayer ? 1 : 0.8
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
  if (isPlayer) {
    // Rake the windscreen and narrow the roof for the two showroom cars.
    const points = cabin.geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      if (points.getY(i) < 0) continue;
      points.setX(i, points.getX(i) * .86);
      points.setZ(i, points.getZ(i) * .6 + (gt ? .07 : .18));
    }
    cabin.geometry.computeVertexNormals();
    const detail = (mat, w,h,d, x,y,z) => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
      part.position.set(x,y,z);
      car.add(part);
      return part;
    };
    const stripe = gt ? darkMat : new THREE.MeshStandardMaterial({color: 0xe4edec});
    detail(bodyMat, 1.6,.07,1.37, 0,1.56,gt ? .17 : .28);
    detail(darkMat, 2.24,.1,4.48, 0,.32,0);
    detail(darkMat, 2.22,.1,4.42, 0,.58,0);
    detail(darkMat, 1.08,.2,.08, 0,.46,-2.22);
    detail(darkMat, 2.21,.26,.04, 0,.76,-2.2);
    for (const side of [-1, 1]) {
      detail(bodyMat,.06,.64,.09, side*.84,1.25,.36).rotation.z = side*.21;
      detail(stripe,.16,.014,1.22, side*.16,1,-1.6);
      detail(stripe,.16,.014,1.37, side*.16,1.6,gt ? .17 : .28);
      detail(stripe,.16,.014,1, side*.16,1,1.7);
      if (gt) detail(darkMat,.04,.31,.68, side*1.1,.77,.63).rotation.x = -.18;
      else detail(stripe,.02,.09,4.39, side*1.1,.69,0);
    }
  }
  car.add(cabin);

  // spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.5), darkMat);
  spoiler.position.set(0, 1.35, 2.0);
  if (!isPlayer || gt) car.add(spoiler);
  const spoilerLegL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.4, 0.15), darkMat);
  spoilerLegL.position.set(-0.8, 1.15, 2.0);
  if (!isPlayer || gt) car.add(spoilerLegL);
  const spoilerLegR = spoilerLegL.clone();
  spoilerLegR.position.x = 0.8;
  if (!isPlayer || gt) car.add(spoilerLegR);

  // wheels
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.4, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 });
  const wheelPositions = [
    [-1.15, 0.42, -1.4], [1.15, 0.42, -1.4],
    [-1.15, 0.42, 1.4], [1.15, 0.42, 1.4]
  ];
  const wheels = [];
  let rim;
  if (isPlayer) {
    const alloy = new THREE.MeshStandardMaterial({color: gt ? 0xf0ae52 : 0xcad5e0, metalness: .82, roughness: .28});
    rim = new THREE.Mesh(new THREE.TorusGeometry(.29,.026,6,24), alloy);
    const spoke = new THREE.BoxGeometry(.56,.04,.035);
    const count = gt ? 3 : 5;
    for (let i = 0; i < count; i++) {
      const bar = new THREE.Mesh(spoke, alloy);
      bar.rotation.z = i * Math.PI / count;
      rim.add(bar);
    }
    rim.add(new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,.06,12).rotateX(Math.PI/2), darkMat));
  }
  for (const [x, y, z] of wheelPositions) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(isPlayer ? Math.sign(x) * 1.02 : x, y, z);
    if (rim) {
      const hub = rim.clone();
      hub.rotation.y = Math.sign(x) * Math.PI / 2;
      hub.position.x = Math.sign(x) * .22;
      w.add(hub);
      w.userData.radius = .42;
    }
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