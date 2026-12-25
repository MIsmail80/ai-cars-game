// Keep ids stable: saved garages refer to these numbers, not the display order.
// Add a GLB under models/ and a row with a new id, make, name and file.
// Defaults: free, nose along +Z, Y up. yaw is in radians. paint names a mesh.
export const vehicles = [
  { id: 0, make: 'Toyota', name: 'AE86', file: 'models/toyota_ae86.glb', paint: 'Car' },
  { id: 3, make: 'Night Racer', name: 'Pop Moto', file: 'models/pop_moto.glb', yaw: 0, motorcycle: true },
  { id: 1, make: 'Night Racer', name: 'Sprint', style: 'sprint', price: 10, acceleration: 2 },
  { id: 2, make: 'Night Racer', name: 'GT', style: 'gt', price: 20, acceleration: 4 },
];
