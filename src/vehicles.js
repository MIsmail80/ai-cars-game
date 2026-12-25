// Keep ids stable: saved garages refer to these numbers, not the display order.
// Add a GLB under models/ and a row with a new id, make, name and file.
// Defaults: free, nose along +Z, Y up. yaw is in radians. paint names a mesh.
export const vehicles = [
  { id: 0, make: 'Toyota', name: 'AE86', file: 'models/toyota_ae86.glb', paint: 'Car' },
  { id: 3, make: 'Night Racer', name: 'Pop Moto', file: 'models/pop_moto.glb', yaw: 0, motorcycle: true },
  { id: 4, make: 'Night Racer', name: 'Bolt 77', file: 'models/bolt_77.glb', yaw: 0 },
  { id: 5, make: 'Night Racer', name: 'Flash 54', file: 'models/flash_54.glb', yaw: 0 },
  { id: 6, make: 'Night Racer', name: 'Shadow', file: 'models/shadow.glb', yaw: 0 },
  { id: 1, make: 'Night Racer', name: 'Sprint', style: 'sprint', price: 10, acceleration: 2 },
  { id: 2, make: 'Night Racer', name: 'GT', style: 'gt', price: 20, acceleration: 4 },
];
