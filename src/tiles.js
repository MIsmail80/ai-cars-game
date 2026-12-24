import * as THREE from 'three';

export const colors = ['#fb259c', '#ffdf36', '#29c87a', '#9647e0',
  '#ff6a32', '#ef369d', '#31bc80', '#b086ec'];

// One long ramp, a level deck and a matching descent every 300 metres.
export function bridgeHeight(distance) {
  const d = ((distance % 300) + 300) % 300;
  return 6 * (THREE.MathUtils.smoothstep(d, 45, 115) -
    THREE.MathUtils.smoothstep(d, 165, 235));
}

export function makeTileTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 2048;
  const g = canvas.getContext('2d');
  // Road UVs increase towards the camera. Keep the lettering upright.
  g.translate(0, canvas.height);
  g.scale(1, -1);
  for (let i = 0; i < colors.length; i++) {
    g.save();
    g.translate(0, i * 256);
    g.fillStyle = colors[i];
    g.fillRect(0, 0, 256, 256);
    // Raised rim and a printed centre sticker like the photographed pieces.
    g.fillStyle = '#0003';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = colors[i];
    g.beginPath();
    g.roundRect(10, 0, 236, 256, 10);
    g.fill();
    g.fillStyle = '#fff9';
    g.beginPath();
    g.roundRect(98, 98, 60, 60, 7);
    g.fill();
    g.textAlign = 'center';
    g.font = '900 44px Arial';
    g.fillStyle = colors[(i + 3) % colors.length];
    g.fillText(['A', 'N', 'A', 'S', '?', '1', '2', '3'][i], 128, 144);
    for (const x of [87, 164]) {
      g.fillStyle = '#27204266';
      g.fillRect(x - 1, 74, 7, 108);
      g.fillStyle = '#fff';
      g.fillRect(x, 75, 5, 106);
    }
    g.restore();
  }
  for (let i = 0; i <= colors.length; i++) {
    g.save();
    g.translate(0, i * 256);
    g.beginPath();
    g.moveTo(0, 0);
    for (let x = 24; x < 256; x += 64) {
      g.lineTo(x, 0);
      g.lineTo(x, 24);
      g.lineTo(x + 30, 24);
      g.lineTo(x + 30, 0);
    }
    g.lineTo(256, 0);
    g.fillStyle = colors[(i + 7) % 8];
    g.fill();
    g.lineJoin = 'round';
    g.lineWidth = 5;
    g.strokeStyle = '#24113999';
    g.stroke();
    g.translate(0, 3);
    g.lineWidth = 2;
    g.strokeStyle = '#fff9';
    g.stroke();
    g.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.y = 4 / 30;
  texture.anisotropy = 8;
  return texture;
}
