import * as THREE from 'three';

// Magenta, lemon, emerald, violet and tangerine plastic from models/Anas_track.
export const colors = ['#ec168e', '#ffdc24', '#20be70', '#853ac9',
  '#ff6433', '#d71380', '#23ae63', '#a975e3'];

function surface(width, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

export function printMap(g) {
  const map = new THREE.CanvasTexture(g.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function box(g, color, x,y,w,h,r) {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x,y,w,h,r);
  g.fill();
}

// Reusable picture labels. Draw at print resolution once, including the paper
// border, a fine dotted keyline and a little gloss across the laminate.
function sticker(i) {
  const g = surface(256);
  const ink = '#29224d';
  const circle = (x,y,r,color) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x,y,r,0,Math.PI*2);
    g.fill();
  };
  box(g,'#fff9dd',0,0,256,256,17);
  box(g,['#95e8fb','#ffe1ad','#b5f2df','#ffc0d8'][i%4],9,9,238,238,13);
  g.strokeStyle = '#59478380';
  g.lineWidth = 2;
  g.setLineDash([4,5]);
  g.stroke();
  g.setLineDash([]);
  const [glyph,name] = [
    ['A','APPLE'],['9','FISH'],['S','SUN'],['2','CHICKS'],
    ['N','NIGHT'],['1','CAR'],['B','BEE'],['0','MOON']
  ][i];
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.font = '900 29px Arial';
  g.fillText(name,128,220);
  g.font = '1000 114px Arial';
  g.lineWidth = 15;
  g.lineJoin = 'round';
  g.strokeStyle = 'white';
  g.strokeText(glyph,64,145,88);
  g.fillStyle = ['#e93d38','#2c68c1','#8430ae','#ed3574'][i%4];
  g.fillText(glyph,64,145,88);
  const gold = '#ffbe13';
  const smile = (x,y) => {
    for (const s of [-1,1]) circle(x+s*17,y-4,5,ink);
    g.beginPath();
    g.arc(x,y+2,10,.2,Math.PI-.2);
    g.strokeStyle = ink;
    g.lineWidth = 4;
    g.stroke();
  };
  if (i===0) {
    box(g,'#885024',163,41,9,52,4);
    circle(184,53,15,'#29ab56');
    for (const x of [151,185]) circle(x,119,39,'#fd4038');
    circle(145,101,8,'#ffaea0');
    smile(169,122);
  } else if (i===1) {
    g.fillStyle = '#ff5737';
    g.fill(new Path2D('M175 112L230 76V148Z'));
    circle(157,111,40,gold);
    box(g,'#ef4837',159,74,12,75,5);
    circle(141,105,12,'white');
    circle(140,105,6,ink);
  } else if (i===2) {
    for(let k=0;k<12;k++) circle(170+48*Math.cos(k*Math.PI/6),105+48*Math.sin(k*Math.PI/6),7,'#ff841b');
    circle(170,105,40,gold);
    smile(170,106);
  } else if (i===3) {
    for (const [x,y] of [[145,87],[196,133]]) {
      circle(x,y,35,gold);
      circle(x-9,y-4,5,ink);
      circle(x+9,y-4,5,ink);
      circle(x,y+7,7,'#fc602e');
    }
  } else if (i===5) {
    box(g,'#246ac5',137,70,68,60,20);
    box(g,'#c3faff',147,78,48,36,10);
    box(g,'#ff4545',112,104,118,42,15);
    for (const x of [139,202]) { circle(x,146,15,ink); circle(x,146,6,'white'); }
  } else if (i===6) {
    for (const x of [149,192]) circle(x,77,24,'white');
    circle(171,124,45,gold);
    box(g,ink,182,82,12,84,6);
    circle(146,117,6,ink);
    circle(158,125,5,'#ff7952');
  } else {
    circle(172,105,60,'#414492');
    circle(165,101,42,'#fff56b');
    circle(184,86,38,'#414492');
    for (const [x,y] of [[172,67],[207,108],[191,94]]) circle(x,y,5,'white');
  }
  const shine = g.createLinearGradient(0,0,90,250);
  shine.addColorStop(0,'#ffffff55');
  shine.addColorStop(.48,'#ffffff12');
  shine.addColorStop(.49,'#ffffff00');
  box(g,shine,0,0,256,256,17);
  return g.canvas;
}

const labels = [];
export function labelCanvas(i) {
  return labels[i] ??= sticker(i);
}

export function makeTileTexture() {
  const g = surface(512,4096);
  // The road UV runs toward the car. Invert the canvas to keep text upright.
  g.translate(0,4096);
  g.scale(1,-1);
  for (let i=0; i<8; i++) {
    const y = i*512;
    g.fillStyle = colors[i];
    g.fillRect(0,y,512,512);
    const rim = g.createLinearGradient(0,0,512,0);
    for (const [f,c] of [[0,'#160c4699'],[.015,'#ffffff80'],[.03,'#13093233'],
      [.08,'#ffffff08'],[.7,'#fff1'],[.96,'#21154220'],[.985,'#fff9'],[1,'#281435aa']]) rim.addColorStop(f,c);
    g.fillStyle = rim;
    g.fillRect(0,y,512,512);
    box(g,'#180b4250',179,y+181,154,154,14);
    g.drawImage(labelCanvas(i),182,y+182,148,148);
    // Raised lane paint leaves the lettering and joints clear.
    for (const x of [179,333]) for (const dy of [95,353]) {
      box(g,'#34204f99',x-5,y+dy,10,72,5);
      box(g,'#fffdf4',x-4,y+dy,8,68,4);
    }
    for (const x of [32,480]) for (const dy of [151,361]) {
      box(g,'#260f513d',x-8,y+dy,16,16,8);
      box(g,'#ffffff88',x-7,y+dy+2,14,14,7);
      box(g,colors[i],x-5,y+dy+2,10,10,5);
    }
  }
  // The two teeth and two sockets share one bevelled seam across each joint.
  for (let i=0; i<=8; i++) {
    g.save();
    g.translate(0,i*512);
    const seam = new Path2D('M0 0H64V54H129V0H151V-54H216V0H296V54H361V0H383V-54H448V0H512');
    g.fillStyle = colors[(i+7)%8];
    for (const x of [64,296]) g.fillRect(x,0,65,54);
    g.fillStyle = colors[i%8];
    for (const x of [151,383]) g.fillRect(x,-54,65,54);
    g.lineJoin = 'round';
    for (const [dy,w,color] of [[3,12,'#220d4036'],[3,7,'#ffffffa0'],[0,5,'#301834cf'],[-3,2,'#28143260']]) {
      g.save();
      g.translate(0,dy);
      g.strokeStyle = color;
      g.lineWidth = w;
      g.stroke(seam);
      g.restore();
    }
    g.restore();
  }
  const map = printMap(g);
  map.wrapT = THREE.RepeatWrapping;
  return map;
}
