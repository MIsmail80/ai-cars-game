import * as THREE from 'three';
import { loft, material, mesh, oval, paint, stroke } from './driverGeometry.js';

const fabrics = {
  bolt:    ['#142957','#02bdec','#f7feff','#081431'],
  flame:   ['#cf1125','#ff6a0a','#ffce33','#211625'],
  checker: ['#f3f2ed','#ffba00','#ffffff','#141929'],
  star:    ['#532389','#c155ea','#ff84ce','#2a1251'],
  wave:    ['#0ac7bf','#f8ffff','#162c5f','#092148'],
  wings:   ['#d50957','#ffb534','#fff4e5','#86123e'],
};

function suitPrint(id, limb) {
  const [base,trim,ink,dark] = fabrics[id];
  return paint(1024,512,c=>{
    function path(d,fill,outline,width=3) {
      const shape=new Path2D(d);
      c.fillStyle=fill; c.fill(shape);
      if(outline) { c.strokeStyle=outline; c.lineWidth=width; c.stroke(shape); }
    }
    function stripe(x,w,color) {
      c.fillStyle=color;
      c.fillRect(x,0,w,512);
    }
    function checks(x,y,cols,rows,size) {
      for(let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
        c.fillStyle=(i+j)%2?dark:'#fff';
        c.fillRect(x+i*size,y+j*size,size,size);
      }
    }
    function star(x,y,r) {
      let d='';
      for(let i=0;i<10;i++) {
        const a=i*Math.PI/5, radius=i%2?r*.49:r;
        d+=(i?'L':'M')+(x+Math.sin(a)*radius)+' '+(y-Math.cos(a)*radius);
      }
      path(d+'Z',ink,'white',3);
    }
    stripe(0,1024,base);
    for(const s of [1,-1]) {
      c.save();
      if(s===-1) {c.translate(1024,0);c.scale(-1,1);}
      stripe(150,190,dark);
      stripe(172,127,trim);
      stripe(317,8,ink);
      if (id==='checker'||id==='wave') checks(155,0,5,14,38);
      if (!limb) {
        path('M150 0H491L410 105 303 158H162Z',id==='flame'?dark:trim,ink,6);
        path('M303 128L396 101 323 303 373 447H150V324Z',dark,trim,7);
        path('M160 157L252 115 309 153 277 201Z',ink);
      } else {
        path('M120 115L370 200 464 167 367 232 120 160Z',ink);
        path('M133 169L361 249 404 233 361 266 133 197Z',trim);
        c.fillStyle=dark;c.fillRect(0,406,512,50);
        c.fillStyle=trim;c.fillRect(0,419,512,8);
        c.fillStyle=ink;c.fillRect(0,437,512,4);
      }
      c.restore();
    }

    if(!limb) {
      // Rear racing number straddles the UV seam.
      for(const x of [0,1024]) {
        c.save();c.translate(x,0);
        c.textAlign='center';
        c.font='italic 900 40px Arial';
        c.fillStyle=id==='checker'?dark:'white';
        c.fillText(['star','wave','wings'].includes(id)?'MARYAM':'ANAS',0,151);
        c.font='italic 900 186px Arial';
        c.lineWidth=13;c.strokeStyle=dark;
        const number=['star','wave','wings'].includes(id)?'02':'01';
        c.strokeText(number,0,318);
        c.fillStyle=trim;c.fillText(number,0,318);
        c.restore();
      }
    }
    c.save();
    if(limb) {c.translate(218,122);c.scale(.58,.62);}
    if(id==='bolt') {
      path('M653 99L380 227 498 220 386 369 636 186 526 193Z',ink);
      path('M606 251L490 341 570 313Z',trim);
    } else if(id==='flame') {
      path('M389 385C359 248 495 250 463 112Q527 169 477 253C574 208 518 109 604 74C558 179 694 202 554 367Q628 178 504 293L444 386Z',trim);
      path('M410 386Q374 334 476 277Q422 333 460 382ZM512 274Q582 214 569 145Q624 219 512 274',ink);
    } else if(id==='star') {
      path('M370 338Q401 191 596 150Q447 208 370 338M402 355Q439 244 548 213Q456 256 402 355',ink);
      star(587,157,62);star(545,269,32);star(481,328,21);
    } else if(id==='wings') {
      path('M391 352C427 156 580 243 653 86Q648 201 487 246Q557 244 625 195Q601 266 469 281L560 278Q492 322 449 312L403 381Z',ink,trim,9);
      path('M390 358Q390 209 487 193Q419 263 464 245Z',trim);
    } else if(id==='wave') {
      checks(340,91,4,7,33);
      path('M396 399L661 114 602 227ZM446 406L665 225 634 283Z',ink);
    } else {
      checks(357,91,4,8,35);
      stripe(516,37,trim);stripe(562,10,dark);
      path('M525 382L657 196 614 339Z',trim);
    }
    c.restore();
    if (!limb) {
      stripe(507,10,'#06091688');
      c.setLineDash([2,2]);c.strokeStyle='#ffffff9c';c.lineWidth=3;
      c.beginPath();c.moveTo(512,0);c.lineTo(512,512);c.stroke();
    }
  });
}

function boot(parent,side,m) {
  const foot = new THREE.Group();
  foot.position.set(side*.346,0,.03);
  foot.rotation.y=side*.162;
  parent.add(foot);
  loft(foot,m.dark,[[0,.001,.001,0,.111],[.009,.165,.291,0,.111],
    [.05,.182,.314,0,.111],[.091,.178,.309,0,.111]]);
  loft(foot,m.trim,[[.065,.18,.31,0,.111],[.093,.18,.309,0,.111],[.108,.174,.305,0,.111]]);
  loft(foot,m.base,[[.093,.177,.306,0,.111],[.163,.174,.294,0,.111],
    [.216,.165,.26,0,.097],[.278,.159,.193,0,.024],[.418,.16,.163,0,0],[.47,.14,.155,0,0]]);
  loft(foot,m.dark,[[.338,.163,.18],[.405,.171,.177],[.438,.167,.173]]);
  for(let i=0;i<3;i++) {
    const y=.247+.036*i,z=.306-.047*i;
    stroke(foot,m.ink,[[-.104,y-.013,z-.044,.012],[0,y,z,.014],[.104,y-.013,z-.044,.012]]);
  }
  for (const s of [-1,1]) {
    stroke(foot,m.trim,[[s*.133,.237,-.082,.009],[s*.163,.213,.061,.029],[s*.162,.15,.215,.006]]);
  }
}

function glove(parent,s,m) {
  const g = new THREE.Group();
  g.position.set(s*.769,2.081,.133);
  g.rotation.z=s*.09;
  g.rotation.y=-s*.55;
  parent.add(g);
  oval(g,m.dark,0,-.082,0,.135,.19,.102);
  oval(g,m.base,0,-.085,.043,.126,.137,.075);
  for(let j=0;j<4;j++) {
    const x=s*(j-1.5)*.056;
    oval(g,m.dark,x,-.226+.012*j,.021,.036,.1-.009*j,.068);
    oval(g,m.trim,x,-.162,.088,.025,.043,.015);
  }
  oval(g,m.dark,-s*.098,-.083,-.044,.06,.116,.071).rotation.z=-s*.43;
  stroke(g,m.ink,[[-.082,-.099,.096,.004],[0,-.066,.119,.014],[.082,-.031,.089,.006]]);
}

export function makeSuit(id) {
  const suit = new THREE.Group();
  const [base,trim,ink,dark] = fabrics[id].map(c=>material(c,.57));
  const metal=material('#a1adbe',.31);
  const m={base,trim,ink,dark};
  const jersey=material('white',.78,{map:suitPrint(id,false)});
  const limb=material('white',.74,{map:suitPrint(id,true)});
  loft(suit,jersey,[
    [1.91,.06,.099],[1.968,.391,.273],[2.08,.462,.312],[2.28,.445,.307],
    [2.395,.438,.303],[2.458,.461,.318],[2.54,.449,.312],
    [2.89,.494,.331],[3.145,.542,.317],[3.259,.474,.284],[3.36,.247,.207],[3.374,.174,.194]
  ],72);
  // Standing collar, zipper pull and double-stitched belt.
  loft(suit,dark,[[3.28,.282,.236],[3.42,.262,.228],[3.484,.237,.21],[3.487,.164,.168]]);
  loft(suit,base,[[3.316,.287,.241],[3.417,.282,.23],[3.465,.249,.218]]);
  loft(suit,trim,[[3.424,.28,.231],[3.446,.268,.226]]);
  mesh(suit,new THREE.BoxGeometry(.043,.115,.025),metal,0,3.224,.306).rotation.x=-.35;
  loft(suit,dark,[[2.246,.468,.322],[2.284,.476,.329],[2.389,.473,.328],[2.418,.455,.316]]);
  for(const y of [2.264,2.391]) loft(suit,trim,[[y,.477,.331],[y+.012,.477,.331]]);
  mesh(suit,new THREE.BoxGeometry(.29,.154,.055),metal,0,2.334,.325);
  mesh(suit,new THREE.BoxGeometry(.255,.113,.06),dark,0,2.334,.33);
  for(let i=-1;i<=1;i++) mesh(suit,new THREE.BoxGeometry(.026,.066,.01),trim,i*.052,2.333,.363).rotation.z=-.33;

  for (const s of [-1,1]) {
    loft(suit,limb,[
      [.40,.15,.148,.345*s,.034],[.474,.173,.188,.345*s,.026],[.55,.208,.215,.345*s,.017],
      [.612,.185,.2,.34*s,.016],[.702,.198,.212,.334*s,.015],
      [1,.186,.195,.327*s,.039],[1.089,.197,.222,.318*s,.048],[1.145,.19,.21,.314*s,.04],
      [1.25,.203,.222,.304*s,.041],[1.62,.212,.243,.28*s,.007],[1.89,.245,.27,.239*s,0],
      [2.07,.237,.269,.22*s,0],[2.19,.18,.217,.215*s,0]
    ]);
    loft(suit,limb,[
      [2.09,.116,.127,s*.763,.128],[2.219,.148,.153,s*.758,.09],
      [2.311,.162,.169,s*.737,.046],[2.527,.145,.157,s*.708,-.008],
      [2.592,.16,.165,s*.698,-.02],[2.673,.15,.161,s*.685,-.024],
      [2.981,.169,.184,s*.607,-.014],[3.107,.179,.186,s*.552,0],
      [3.218,.148,.153,s*.504,.005],[3.27,.08,.082,s*.459,0],[3.291,.005,.005,s*.439,0]
    ]);
    loft(suit,dark,[[2.039,.134,.146,s*.767,.13],[2.185,.149,.158,s*.76,.108]]);
    loft(suit,trim,[[2.065,.139,.151,s*.768,.13],[2.096,.143,.155,s*.765,.128]]);
    stroke(suit,trim,[[.263*s,3.34,.06,.009],[.467*s,3.262,.094,.033],[.607*s,3.205,.104,.028],[.72*s,3.106,.037,.006]]);
    boot(suit,s,m);
    glove(suit,s,m);
  }
  return suit;
}
