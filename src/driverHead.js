import * as THREE from 'three';
import { TAU, material, oval, stroke, surface, spline, paint } from './driverGeometry.js';

// Stylized cross-sections from chin to crown: y, half width, half depth, z offset.
// Keep the forehead and jaw contours independent of the hair and eye sizes.
const anas = {
  profile: [
    [-.656,.001,.001,.335],[-.636,.161,.199,.30],[-.575,.305,.36,.201],
    [-.454,.468,.503,.094],[-.298,.593,.61,.026],[-.135,.644,.675,-.019],
    [.055,.659,.702,-.034],[.26,.651,.693,-.043],[.458,.605,.645,-.051],
    [.644,.495,.556,-.052],[.764,.32,.362,-.053],[.827,.001,.001,-.043],
  ],
  eyeY: -.056, eyeX: .236, eyeWidth: .15, lidHeight: .16, eyeTilt: -.003,
  noseY: -.25, noseTip: .09, noseWidth: .092, nostril: .078,
  mouthY: -.413, mouthWidth: .227, smileLift: .041, smileTilt: .012,
  skin: '#ffe0cb', blush: '#f49489', shadow: '#b97562',
};
const maryam = {
  profile: [
    [-.665,.001,.001,.34],[-.644,.146,.196,.303],[-.583,.287,.36,.204],
    [-.448,.442,.51,.086],[-.29,.579,.612,.019],[-.135,.618,.669,-.016],
    [.06,.629,.695,-.03],[.255,.632,.698,-.048],[.466,.594,.652,-.055],
    [.651,.484,.548,-.055],[.778,.313,.357,-.051],[.835,.001,.001,-.045],
  ],
  eyeY: -.061, eyeX: .242, eyeWidth: .152, lidHeight: .153, eyeTilt: .013,
  noseY: -.261, noseTip: .078, noseWidth: .10, nostril: .084,
  mouthY: -.405, mouthWidth: .24, smileLift: .036, smileTilt: .005,
  skin: '#ffdac3', blush: '#f18b81', shadow: '#b26f60',
};
const bump = (x,y,w,h) => Math.exp(-((x/w)**2 + (y/h)**2));
const clamp = THREE.MathUtils.clamp;

function faceShape(features) {
  const { profile, eyeY, eyeX, noseY, noseTip, noseWidth, nostril, mouthY, mouthWidth, smileLift } = features;
  const section = v => spline(profile,v);
  function relief(x,y) {
    const dx = Math.abs(x);
    const eye = y-eyeY, nose = y-noseY;
    const mouth = y-mouthY;
    return .05*bump(dx-.34,eye+.15,.207,.146)  // cheek
      - .037*bump(dx-eyeX,eye-.02,.163,.115)   // eye socket
      + .016*bump(dx-eyeX,eye-.15,.21,.073)
      + .047*bump(x,nose-.109,.081,.176)       // bridge
      + noseTip*bump(x,nose,noseWidth,.068)
      + .038*bump(dx-nostril-.008,nose+.019,.046,.044) // alar wings
      - .005*bump(dx-nostril,nose+.037,.026,.013)
      - .008*bump(dx-nostril-.055,nose+.016,.015,.043)
      + .008*bump(dx-.031,mouth-.066,.018,.045)
      + .049*bump(x,mouth,.212,.116)
      - .011*bump(dx-mouthWidth,mouth-smileLift,.031,.035)
      + .025*bump(x,y+.551,.158,.086);
  }
  function depth(x,y) {
    let lo = 0, hi = 1;
    for (let i=0; i<16; i++) {
      const mid = (lo+hi)/2;
      if (section(mid)[0] < y) lo = mid;
      else hi = mid;
    }
    const [,w,d,z] = section((lo+hi)/2);
    return z + d*Math.sqrt(Math.max(0,1-(x/w)**2)) + relief(x,y);
  }
  return { section, relief, depth };
}

function eyes(head, girl, depth, dark, skin, features) {
  const { eyeY, eyeX, eyeWidth, lidHeight, eyeTilt } = features;
  // A convex almond-shaped eye with a warm brown iris and two catchlights.
  const texture = paint(512, 384, c => {
    const white = c.createLinearGradient(0,0,0,384);
    white.addColorStop(0,'#a49092');
    white.addColorStop(.49,'#fffafa');
    white.addColorStop(1,'#dcbaa9');
    c.fillStyle = white;
    c.fillRect(0,0,512,384);
    const circle = (x,y,r,color) => {
      c.fillStyle = color;
      c.beginPath(); c.arc(x,y,r,0,TAU); c.fill();
    };
    const iris = c.createLinearGradient(0,15,0,337);
    iris.addColorStop(0,'#120e1a');
    iris.addColorStop(.53, girl ? '#382226' : '#39221d');
    iris.addColorStop(1, girl ? '#70433a' : '#835034');
    circle(256,175,154,'#21121c');
    circle(256,175,136,iris);
    for (let i=0; i<88; i++) {
      c.save(); c.translate(256,175); c.rotate(i*TAU/88);
      c.fillStyle = '#250b0c45'; c.fillRect(118-15*Math.sin(i*13),0,28,4); c.restore();
    }
    circle(256,167,99,'#100b15');
    circle(201,107,29,'white');
    circle(325,230,12,'#ffeedc');
    circle(177,160,9,'#ffffffcc');
  });
  const eyeMat = new THREE.MeshBasicMaterial({map:texture});
  const crease = material('#ce9685',.84);
  const browHair = material(girl ? '#48302c' : '#3a2724',.87);
  const width = eyeWidth;
  for (const sign of [-1,1]) {
    const cx = eyeX * sign;
    const point = (t, v) => {
      // The inner corner sits lower. The lower lid rises under Maryam's smile.
      const outer = t*sign;
      const arc = Math.max(0,1-t*t);
      const x = cx + width*t;
      const line = eyeY + eyeTilt*outer - .012*(1-outer)**2/4;
      const upper = .581 * arc**.74 * (1-.095*outer);
      const lower = (girl ? .32 : .41) * arc**.85 * (1-.21*outer);
      const y = line + lidHeight * THREE.MathUtils.lerp(-lower,upper,v);
      const z = depth(x,y) + .004 + .035*arc*Math.sin(v*Math.PI);
      return [x,y,z,null, .5 + (y-eyeY)/(width*1.5)];
    };
    surface(head,eyeMat,40,18,(u,v)=>point(2*u-1,v));
    for (const top of [0,1]) {
      const lid = [], fold = [];
      for (let i=0; i<=12; i++) {
        const t = i/6-1;
        const [x,y,z] = point(sign*t,top);
        const r = Math.sin(i*Math.PI/12);
        lid.push([x,y,z+.002,top ? .0015 + (girl ? .011 : .007)*r + i*.00034 : .001+.004*r]);
        if (top) {
          const fy = y+.015+.019*r;
          fold.push([x,fy,depth(x,fy)+.001,.0027*r]);
        }
      }
      stroke(head,top ? dark : skin,lid);
      if (top) stroke(head,crease,fold);
    }
    if (girl) {
      for (let i=0;i<3;i++) {
        const [x,y,z] = point(sign*(.7+i*.105),1);
        stroke(head,dark,[[x,y,z,.009],[x+sign*.021,y+.012,z+.002,.006],[x+sign*.038,y+.031-i*.006,z,.001]]);
      }
    }
    const brow = [];
    for (let i=0; i<=9; i++) {
      const t = i/9, x = sign*(.085+.322*t);
      const y = eyeY + (girl ? .177 : .166) + (girl ? .031 : .046)*Math.sin(t*Math.PI) - (girl ? .012 : .024)*t;
      brow.push([x,y,depth(x,y)+.006,(girl ? .016 : .02)*Math.sin(Math.PI*t)**.48*(1.22-.67*t)+.001]);
    }
    stroke(head,browHair,brow,10);
  }
}

function smile(head, girl, depth, features) {
  const { mouthWidth, mouthY, smileLift, smileTilt } = features;
  // Follow the cheeks around the corners. The two lips meet at the outer dimples.
  const seam = t => mouthY + smileLift*t*t + smileTilt*t
    - .0015*bump(t,0,.17,1) + .001*bump(Math.abs(t)-.25,0,.19,1);
  const lower = t => seam(t) - (girl ? .074 : .012)*(1-t*t)**.65;
  const upperLip = t => seam(t) + (.014 + .007*bump(Math.abs(t)-.21,0,.185,1))*(1-t*t);
  const lowerLip = t => lower(t) - (girl ? .021 : .025)*(1-t*t)**.8;
  function band(mat, bottom, top, offset, fullness = 0) {
    surface(head,mat,80,10,(u,v)=>{
      const t=2*u-1, x=t*mouthWidth, y=THREE.MathUtils.lerp(bottom(t),top(t),v);
      return [x,y,depth(x,y)+offset+fullness*Math.sin(Math.PI*v)*(1-t*t)];
    });
  }
  band(material('#622c33'),lower,seam,.003);
  if (girl) {
    // Small rounded incisors with the sides fading into the corners of the smile.
    const enamel = paint(512,96,c=>{
      const light = c.createLinearGradient(0,0,512,0);
      light.addColorStop(0,'#965c58');
      light.addColorStop(.34,'#fff8ed');
      light.addColorStop(.66,'#fff8ed');
      light.addColorStop(1,'#965c58');
      c.fillStyle='#9f6b60';
      c.fillRect(0,0,512,96);
      const edges=[0,77,127,188,256,324,385,435,512];
      c.fillStyle=light;
      for(let i=1;i<edges.length;i++) {
        c.beginPath();
        const height = i===4 || i===5 ? 111 : 107;
        c.roundRect(edges[i-1]+1,-15,edges[i]-edges[i-1]-2,height,22);
        c.fill();
      }
    });
    band(new THREE.MeshBasicMaterial({map:enamel}),t=>seam(t)-.048*(1-t*t)**.49,t=>seam(t)-.004*(1-t*t),.005);
    band(material('#cc6a70'),lower,t=>lower(t)+.014*(1-t*t),.005);
  }
  band(material(girl ? '#da8e82' : '#e59d90'),seam,upperLip,.002,.002);
  band(material(girl ? '#f39794' : '#efa69c',.53),lowerLip,lower,.002,.003);
}

export function makeHead(girl) {
  const head = new THREE.Group();
  const features = girl ? maryam : anas;
  const base = new THREE.Color(features.skin);
  const blush = new THREE.Color(features.blush);
  const shade = new THREE.Color(features.shadow);
  const nostrilShade = new THREE.Color('#632f2b');
  // A little diffuse fill softens the shadow side of the skin under the rim lights.
  const fill = {emissive:base, emissiveIntensity:.072};
  const skin = material(base,.8,fill);
  const dark = material('#281619',.76);
  const {section,relief,depth} = faceShape(features);
  const face = material('white',.83,{...fill,vertexColors:true});
  surface(head,face,224,132,(u,v)=>{
    const [y,w,d,z] = section(v);
    const angle = TAU*(u-.5), front = Math.cos(angle);
    const x = w*Math.sin(angle), dx = Math.abs(x);
    const color = base.clone();
    if (front>0) {
      color.lerp(blush, .40*bump(dx-.36,y+.222,.16,.118)+.21*bump(dx,y-features.noseY,.1,.079));
      const wing = dx-features.nostril;
      const underNose = y-features.noseY+.037+.22*wing;
      color.lerp(shade,.40*bump(wing,underNose,.035,.022));
      color.lerp(nostrilShade,.58*bump(wing,underNose,.027,.009));
      const underEye = y-features.eyeY+.109-.027*((dx-features.eyeX)/.14)**2;
      color.lerp(shade,.12*bump(dx-features.eyeX,underEye,.113,.027));
      color.lerp(shade,.25*bump(dx-features.eyeX,y-features.eyeY-.064,.186,.092)
        + .22*bump(dx-features.mouthWidth,y-features.mouthY-features.smileLift,.027,.032));
    }
    color.multiplyScalar(.82+.18*clamp(1+front,0,1));
    return [x,y,z+d*front+relief(x,y)*clamp(front*4,0,1),color];
  },true);
  for (const sign of [-1,1]) {
    const x = sign*(girl ? .606 : .632);
    oval(head,skin,x,-.17,-.025,.102,.157,.097);
    oval(head,material(shade.clone().lerp(base,.32)),x+sign*.029,-.164,.05,.047,.087,.028);
    if (girl) oval(head,material('#ffca53',.25),x+sign*.02,-.29,.06,.041,.04,.032);
  }
  const nostril = material('#96564b',.89);
  for (const sign of [-1,1]) {
    surface(head,nostril,24,5,(u,v)=>{
      const t = 2*u-1, x = features.nostril*sign + .024*t;
      const y = features.noseY-.038 - .004*t*sign + (.002+.009*(v-.5))*(1-t*t);
      return [x,y,depth(x,y)+.001];
    });
  }
  eyes(head,girl,depth,dark,skin,features);
  smile(head,girl,depth,features);
  const style = new THREE.Group();
  hair(style,girl);
  style.scale.set(1.012, girl ? 1.067 : 1.055, 1.045);
  head.add(style);
  // Counter the head tilt at the collar so the neck stays centered.
  const neck = oval(head,material(base.clone().lerp(shade,.15),.8,fill),0,-.709,-.02,.18,.348,.18);
  head.scale.x = girl ? .931 : .936;
  head.position.set(0,4.205,.025);
  head.rotation.z = girl ? -.124 : -.071;
  neck.position.applyAxisAngle(new THREE.Vector3(0,0,1), -head.rotation.z);
  neck.rotation.z = -head.rotation.z;
  return head;
}

function hair(head, girl) {
  const locks = ['#20151a','#29191a','#342120','#251719'].map(c=>material(c,.55));
  const cap = material('#201519',.65);
  // The hairline rises at the temples and dips down at the nape.
  surface(head,cap,120,28,(u,v)=>{
    const a=TAU*(u-.5), front=Math.cos(a);
    const edge=.52*front-.074+.035*Math.sin(5*a)*front;
    const b=edge+v*(Math.PI/2-edge);
    const fade = Math.min(1, v * 11);
    const radius = (girl ? .705 : .724)+.009*Math.cos(24*a+2*b)-.084*(1-fade);
    return [radius*Math.sin(a)*Math.cos(b), .068+.832*Math.sin(b), -.056+(.763-.092*(1-fade))*Math.cos(a)*Math.cos(b)];
  },true);
  if (girl) curls(head,locks);
  else fringe(head,locks);
}

function fringe(head,locks) {
  // Long side-swept forelock with a shorter return on the other side of the part.
  for (let i=0;i<8;i++) {
    const t=i/7;
    stroke(head,locks[i%4],[
      [.30,.665,-.21,.055],[.20,.79,-.02,.113],
      [-.09-t*.20,.824-.113*t,.20,.116],
      [-.38-t*.18,.685-.21*t,.383-.117*t,.132],
      [-.586-.067*t,.403-.18*t,.323-.141*t,.098],
      [-.644-.02*t,.058-.162*t,.178-.09*t,.001]
    ],14);
  }
  for (let i=0;i<6;i++) {
    const t=i/5;
    stroke(head,locks[(i+1)%4],[
      [.26,.689,.169,.058],[.156,.732-.077*t,.403,.092],
      [-.058-.25*t,.644+.033*t,.543-.077*t,.098],
      [-.134-.334*t,.412+.107*t,.66-.244*t,.081],
      [-.30-.285*t,.176+.107*t+.054*Math.sin(i*2),.597-.271*t,.003]
    ],14);
  }
  for (let i=0;i<6;i++) {
    const t=i/5;
    stroke(head,locks[i%4],[
      [.18,.687,.254-.22*t,.051],[.34,.722,.32-.22*t,.109],
      [.517+.052*t,.599,.35-.245*t,.126],[.626+.04*t,.342,.282-.259*t,.109],
      [.66,.013-.124*t,.12-.14*t,.006]
    ],14);
  }
  for (let i=0; i<15;i++) {
    const a=1.57+i*Math.PI/14;
    const lock=[];
    for(let j=0;j<=6;j++) {
      const t=j/6, b=1.35-t*(1.55-.58*Math.cos(a));
      const r=(.696-.128*t**6)*Math.cos(b);
      lock.push([r*Math.sin(a),.049+.814*Math.sin(b),-.045+r*Math.cos(a)*1.09,j===6?.003:.092]);
    }
    stroke(head,locks[i%4],lock,10);
  }
}

function curls(head,locks) {
  const tie = material('#46e2ca',.38);
  for (const s of [-1,1]) {
    for (let i=0;i<7;i++) {
      const a=.11+i*.235;
      stroke(head,locks[i%4],[
        [.603*s*Math.sin(a),.136+.352*Math.cos(a),.55*Math.cos(a),.004],
        [s*(.139+.089*i),.551-.057*i,.51-.058*i,.063],
        [s*(.25+.045*i),.729-.021*i,.27-.056*i,.079],
        [.407*s,.811,-.054,.024]
      ],10);
    }
    const bun = new THREE.Group();
    bun.position.set(.445*s,.802,-.057);
    bun.rotation.z=-.52*s;
    head.add(bun);
    oval(bun,tie,0,0,0,.172,.083,.19);
    oval(bun,locks[0],0,.191,0,.246,.232,.247);
    for (let i=0;i<9;i++) {
      const a=TAU*i/9;
      const loop=[];
      for(let j=0;j<=7;j++) {
        const t=j/7, b=t*2.73-.95;
        const r=.202*Math.cos(b);
        loop.push([r*Math.sin(a+t),.20+.19*Math.sin(b),r*Math.cos(a+t),.071]);
      }
      stroke(bun,locks[i%4],loop,9);
    }
  }
  // Cascading ringlets over the back of the head.
  for(let i=0;i<21;i++) {
    const a=1.65+i*(TAU-3.30)/20;
    const path=[];
    for(let j=0;j<=15;j++) {
      const t=j/15, phase=t*13+i*1.1+Math.sin(i*7);
      const b=a+.092*Math.sin(phase);
      const r=.483+.20*t+.043*Math.cos(phase);
      path.push([r*Math.sin(b),.38-t*(.936+.064*Math.cos(9*i)),r*Math.cos(b)-.132,j===15 ? .019 : .114+.025*Math.sin(t*3)]);
    }
    stroke(head,locks[i%4],path,9);
  }
  for (const s of [-1,1]) {
    stroke(head,locks[1],[[s*.529,.385,.271,.031],[s*.638,.166,.183,.057],
      [s*.632,-.008,.146,.041],[s*.676,-.121,.15,.018],[s*.66,-.17,.162,.001]]);
  }
  const clip = material('#ff74b7',.35);
  const points=[];
  for(let i=0;i<=10;i++) {
    const r=i%2?.046:.091, a=i*Math.PI/5;
    points.push([-.425+r*Math.sin(a),.427+r*Math.cos(a),.483+r*(.6*Math.sin(a)-.66*Math.cos(a)),.013]);
  }
  stroke(head,clip,points);
}
