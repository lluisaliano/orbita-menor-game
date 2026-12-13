import { createBrakeExhaust, brakeNozzles } from "./engine-effects.js";

/** A small, hand-painted procedural expedition craft; -Z points forward. */
function makePaint(T) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(2,2);
  const grad = ctx.createLinearGradient(0,0,512,0);
  grad.addColorStop(0,"#fff9e6");
  grad.addColorStop(.24,"#e8e4d2");
  grad.addColorStop(.50,"#aeb1a4");
  grad.addColorStop(.76,"#e6e5d7");
  grad.addColorStop(1,"#fff9e6");
  ctx.fillStyle = grad;
  ctx.fillRect(0,0,512,512);

  let seed=827;
  const n=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<4700;i++){
    ctx.fillStyle = n()<.52 ? `rgba(57,42,38,${.06+n()*.11})` : `rgba(255,255,255,${.08+n()*.23})`;
    ctx.fillRect(n()*512,n()*512,1+n()*4,.4+n()*1.7);
  }
  ctx.strokeStyle="#62695d9c";ctx.lineWidth=2;
  for(let y of [55,143,232,354,452]) {
    ctx.beginPath();
    for(let x=0;x<=512;x+=8) {
      const curve=y+18*Math.sin(tau*x/512);
      if(!x)ctx.moveTo(x,curve);else ctx.lineTo(x,curve);
    }
    ctx.stroke();
  }
  for(const x of [72,172,250,352,442]) {
    ctx.strokeStyle="#6872687e";
    ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+14,512);ctx.stroke();
    for(let y=21;y<510;y+=17) {
      ctx.fillStyle="#3d4943c5";ctx.fillRect(x+14*y/512+5,y,3,3);
      ctx.fillStyle="#ffffff95";ctx.fillRect(x+14*y/512+5,y,2,1);
    }
  }
  // Wrap the paint at the upper centre seam.
  ctx.fillStyle="#cf5935";
  for(const x of [-23,489])ctx.fillRect(x,27,46,412);
  ctx.fillStyle="#f19553";
  for(const x of [9,502])ctx.fillRect(x,29,5,410);
  ctx.fillStyle="#713c32";
  for(const x of [24,480])for(let i=0;i<4;i++)ctx.fillRect(x,412+i*10,8,2);
  // Soot and scuffing are concentrated on the aft end.
  const soot=ctx.createLinearGradient(0,400,0,512);
  soot.addColorStop(0,"#1f272700");soot.addColorStop(1,"#242b32a0");
  ctx.fillStyle=soot;ctx.fillRect(0,399,512,114);
  for(let i=0;i<135;i++) {
    ctx.fillStyle=n()<.56?"#554e4585":"#fff2d6c5";
    ctx.fillRect(n()*512,20+n()*480,1+n()*2,1+n()*16);
  }
  for(const x of [76,435]){
    ctx.save();ctx.translate(x,300);ctx.rotate(x<240?-.05:.05);
    ctx.font="800 42px sans-serif";ctx.textAlign="center";ctx.fillStyle="#293938";ctx.fillText("07",0,0);ctx.restore();
  }
  // Lapped ceramic panels: each has its own enamel tint, gasket and bare-metal bolt heads.
  for(let col=0;col<6;col++){
    const x=17+col*80;
    for(let row=0;row<5;row++){
      const y=25+row*91+((col%2)*12);
      const w=60+n()*14,h=58+n()*14;
      const recess=ctx.createLinearGradient(x,y,x+w,y+h);
      recess.addColorStop(0,"#fff9e42e");
      recess.addColorStop(.63,"#a4aaa309");
      recess.addColorStop(1,"#303a3e68");
      ctx.fillStyle=recess;ctx.fillRect(x,y,w,h);
      ctx.strokeStyle="#4a535257";ctx.lineWidth=1.2;ctx.strokeRect(x+.5,y+.5,w-1,h-1);
      ctx.strokeStyle="#fff6de73";ctx.lineWidth=.8;ctx.strokeRect(x+1.6,y+1.6,w-3,h-3);
      for(const ix of [x+6,x+w-6])for(const iy of [y+6,y+h-6]){
        ctx.fillStyle="#525957ba";ctx.beginPath();ctx.arc(ix,iy,2.1,0,tau);ctx.fill();
        ctx.fillStyle="#e9e9d8e0";ctx.fillRect(ix-1,iy-1,2.3,.75);
      }
    }
  }
  for(const x of [37,467]) {
    const scorching=ctx.createRadialGradient(x,469,1,x,469,73);
    scorching.addColorStop(0,"#231b26bb");scorching.addColorStop(.38,"#513a35a2");scorching.addColorStop(1,"#56332d00");
    ctx.fillStyle=scorching;ctx.fillRect(Math.max(0,x-77),387,154,125);
  }
  // Fine brushed marks and overlapping inspection decals on the painted panels.
  for(let i=0;i<1700;i++){
    ctx.fillStyle=n()<.51?"#39495535":"#fdf8e560";
    ctx.fillRect(n()*512,n()*512,2+n()*7,.24+n()*.36);
  }
  for(const x of [103,392]){
    ctx.fillStyle="#233842b0";ctx.fillRect(x-18,164,37,19);
    ctx.strokeStyle="#f1ddaea8";ctx.lineWidth=.6;ctx.strokeRect(x-17.5,164.5,36,18);
    ctx.fillStyle="#f7dc9f";ctx.font="700 6px monospace";ctx.textAlign="center";ctx.fillText("NO STEP",x,176);
    ctx.strokeStyle="#a94d36a0";ctx.strokeRect(x-12,263,24,17);
    for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(x-12+i*5,279);ctx.lineTo(x-8+i*5,264);ctx.stroke();}
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}
const tau = Math.PI*2;

function bulkheads(T, sections, front=-2.75, back=2.15){
  const pos=[],uv=[];
  const point=([z,w,top,belly],i)=>{
    const coords=[[0,top],[.66*w,.84*top],[w,.21*top],[.73*w,-.66*belly],[0,-belly],[-.73*w,-.66*belly],[-w,.21*top],[-.66*w,.84*top]];
    return [...coords[i%8],z];
  };
  const emit=(p,u)=>{pos.push(...p);uv.push(u,1-(p[2]-front)/(back-front));};
  const tri=(a,b,c,u,v,w)=>{emit(a,u);emit(b,v);emit(c,w);};
  for(let s=1;s<sections.length;s++){
    for(let i=0;i<8;i++){
      const u=i/8,v=(i+1)/8;
      const a=point(sections[s-1],i),b=point(sections[s],i),
        c=point(sections[s],i+1),d=point(sections[s-1],i+1);
      tri(a,b,c,u,u,v);tri(a,c,d,u,v,v);
    }
  }
  const a=sections[0],b=sections.at(-1);
  for(let i=0;i<8;i++){
    tri([0,0,a[0]],point(a,i),point(a,i+1),.5,i/8,(i+1)/8);
    tri([0,0,b[0]],point(b,i+1),point(b,i),.5,(i+1)/8,i/8);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  return geo;
}

function pack(T, parent){
  const parts=new Map(), dummy=new T.Object3D();
  const add=(g,m,x,y,z,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>{
    if(!parts.has(m))parts.set(m,[]);
    const obj=parts.get(m);
    dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();
    obj.push([g,dummy.matrix.clone()]);
  };
  function flush() {
    const n=new T.Vector3(),p=new T.Vector3(),nm=new T.Matrix3();
    for(const [m,pieces] of parts){
      const ps=[],ns=[],uvs=[];
      for(const [g,mat] of pieces){
        const index=g.index, a=g.attributes.position,b=g.attributes.normal,t=g.attributes.uv;
        nm.getNormalMatrix(mat);
        for(let i=0;i<(index?.count??a.count);i++){
          const j=index?index.getX(i):i;
          p.fromBufferAttribute(a,j).applyMatrix4(mat);
          n.fromBufferAttribute(b,j).applyNormalMatrix(nm);
          ps.push(p.x,p.y,p.z);ns.push(n.x,n.y,n.z);uvs.push(t?.getX(j)??0,t?.getY(j)??0);
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute("position",new T.Float32BufferAttribute(ps,3));
      g.setAttribute("normal",new T.Float32BufferAttribute(ns,3));
      g.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));
      parent.add(new T.Mesh(g,m));
    }
  }
  return {add,flush};
}

export function buildShip(T){
  const ship=new T.Group();
  ship.name="Nave de exploración 07";
  const std=(color,rest={})=>new T.MeshStandardMaterial({color,roughness:.72,flatShading:true,...rest});
  const lit=(color)=>new T.MeshBasicMaterial({color});
  const hull=std("#f1e7c7",{metalness:.43,roughness:.48});
  const stripe=std("#e17c45");
  const dark=std("#173643",{emissive:"#143340",emissiveIntensity:.18,roughness:.22,metalness:.23});
  const navy=std("#283e43");
  const silver=std("#7f8476",{metalness:.64,roughness:.41});
  const sunPanel=std("#fabb66",{emissive:"#48230e",emissiveIntensity:.16});
  const highlight=std("#518b8f",{roughness:.38});
  const caution=std("#fee6b2");
  const red=lit("#ff6f54");
  const green=lit("#a1ead0");
  const lens=lit("#fff0b0");
  const blue=lit("#78e9fd");
  const aftWarning=std("#f08644",{metalness:.18,roughness:.48});
  const painted=hull.clone();
  painted.envMapIntensity=.70;
  const map=makePaint(T);
  if(map){map.wrapS=T.RepeatWrapping;painted.map=map;painted.bumpMap=map;painted.bumpScale=.032;painted.needsUpdate=true;}
  const shell=bulkheads(T,[
    [-2.88,.22,.11,.21],[-2.64,.52,.245,.37],[-2.20,.79,.43,.50],[-1.64,1.14,.62,.62],
    [-1.17,1.33,.68,.64],[-.41,1.42,.70,.70],[.23,1.39,.66,.68],[.83,1.31,.59,.61],
    [1.31,1.22,.50,.53],[1.72,1.00,.40,.45],[2.14,.83,.30,.36],
  ],-2.88,2.14);
  ship.add(new T.Mesh(shell,painted));

  const batch=pack(T,ship),add=batch.add;
  const box=new T.BoxGeometry(1,1,1);
  const ball=new T.IcosahedronGeometry(1,0);
  const sphere=new T.SphereGeometry(1,14,9);
  const round=new T.CylinderGeometry(.50,.59,1,10);
  const inset=new T.CylinderGeometry(.49,.49,1,10);
  const torus=new T.TorusGeometry(.36,.085,6,12);
  const rev=Math.PI/2;
  // A low panoramic canopy seats into the forward fuselage, with metal
  // mullions, tinted glazing and separate side-quarter windows.
  add(sphere,navy,0,.53,-1.20,0,0,0,.93,.60,1.42);
  add(sphere,dark,0,.65,-1.25,0,0,0,.815,.545,1.36);
  add(sphere,highlight,-.24,.854,-1.63,.023,-.15,-.34,.384,.277,.82);
  add(box,silver,0,1.121,-1.49,.12,0,0,.055,.061,1.23);
  add(box,navy,0,1.114,-.82,-.14,0,0,.83,.075,.09);
  for (const sign of [-1,1]) {
    add(box,dark,sign*.77,.702,-.72,-.16,sign*.18,sign*.55,.17,.115,.50);
    add(box,navy,sign*.65,.89,-.81,-.12,sign*.13,sign*.41,.083,.061,.55);
  }

  // Visible rescue markings sit aft of the canopy, right in the chase view.
  add(box,stripe,0,.608,.66,.047,0,0,.57,.11,1.27);
  add(box,caution,0,.634,1.29,.047,0,0,.556,.08,.105);
  add(box,navy,0,.616,1.42,.09,0,0,.40,.083,.167);
  for(const sign of [-1,1]){
    // Tapered wing root + outward skid, individually readable against atmosphere.
    const wing=bulkheads(T,[[-.55,.33,.06,.10],[.02,.52,.11,.14],[.94,.76,.14,.14],[1.29,.45,.08,.12]],-.55,1.29);
    add(wing,hull,sign*1.68,-.15,0,0,sign*.15,sign*.091);
    add(box,stripe,sign*2.15,-.027,.60,0,sign*.20,sign*.11,.25,.13,.86);
    add(box,caution,sign*2.28,-.055,.61,0,sign*.20,sign*.11,.10,.118,.63);
    add(box,navy,sign*2.36,-.16,.60,0,sign*.20,sign*.11,.15,.23,.81);
    add(ball,sign===-1?red:green,sign*2.41,-.052,.32,0,0,0,.155,.13,.19);

    const mount=brakeNozzles.find(q=>q.sign===sign);
    const collar=new T.TorusGeometry(.164,.052,6,12);
    add(round,painted,mount.x,mount.y,mount.z+.40,rev,0,0,.58,.77,.58);
    add(inset,navy,mount.x,mount.y,mount.z+.041,rev,0,0,.52,.15,.52);
    add(collar,aftWarning,mount.x,mount.y,mount.z,0,0,0,1,1,1);
    add(inset,dark,mount.x,mount.y,mount.z-.016,rev,0,0,.19,.075,.19);
    add(box,navy,sign*1.52,-.52,-.55,.14,0,sign*.11,.24,.14,1.42);
    add(box,silver,sign*1.54,-.48,-.30,.06,0,sign*.12,.07,.07,1.09);
    // Riveted airframe strakes and an enamel-tagged lower service panel.
    add(box,hull,sign*.96,.428,.21,0,0,sign*-.50,.20,.10,1.21);
    add(box,navy,sign*.96,.447,.42,0,0,sign*-.50,.083,.12,.57);
    for(let i=0;i<4;i++)add(box,silver,sign*.956,.495,.21+i*.13,0,0,sign*-.50,.095,.044,.035);
    add(box,painted,sign*.69,-.531,-.78,-.10,.09,sign*-.28,.54,.092,.89);
    add(box,aftWarning,sign*.73,-.595,-.825,-.10,.09,sign*-.28,.15,.036,.65);

    // Gimballed aft engines with dark throat, copper rims and central blue core.
    add(round,hull,sign*1.23,-.24,.963,rev,0,0,1.19,1.67,1.19);
    add(inset,navy,sign*1.23,-.24,1.69,rev,0,0,1.1,.41,1.1);
    add(torus,sunPanel,sign*1.23,-.24,1.92,0,0,0,1.11,1.11,.94);
    add(torus,silver,sign*1.23,-.24,1.781,0,0,0,1.54,1.54,1.04);
    add(torus,aftWarning,sign*1.23,-.24,1.57,0,0,0,1.62,1.62,.84);
    add(inset,dark,sign*1.23,-.24,1.94,rev,0,0,.55,.09,.55);
    add(inset,blue,sign*1.23,-.24,2.01,rev,0,0,.27,.09,.27);
    add(box,navy,sign*1.235,.323,.96,0,0,0,.39,.07,.63);
    for(let i=0;i<3;i++)add(box,silver,sign*1.235,.373,.77+i*.18,0,0,0,.32,.052,.044);
    for(let i=0;i<3;i++)add(box,aftWarning,sign*(1.69+i*.09),.02,1.08+i*.018,0,sign*.08,sign*.12,.028,.052,.24);

    // Headlights, hardpoints and dark rubber pads beneath the body.
    add(ball,lens,sign*.54,-.205,-2.36,0,0,0,.19,.18,.18);
    add(box,silver,sign*.94,-.66,1.13,.14,0,sign*.19,.16,.66,.24);
    add(box,silver,sign*.77,-.59,-1.44,-.16,0,sign*.15,.15,.57,.24);
    add(box,navy,sign*.90,-.96,1.15,0,0,0,.43,.17,.55);
    add(box,navy,sign*.74,-.85,-1.43,0,0,0,.34,.16,.43);
    add(ball,caution,sign*.58,.573,.91,0,0,0,.081,.075,.08);
    add(ball,caution,sign*.60,.606,.57,0,0,0,.081,.075,.08);
  }
  add(box,sunPanel,0,.475,1.74,0,0,0,.13,.39,.24);
  add(ball,red,0,.690,1.75,0,0,0,.11,.11,.11);
  batch.flush();

  const flame=new T.Group();
  flame.position.set(0,-.24,2.0);
  ship.add(flame);
  const jets=pack(T,flame),jet=jets.add;
  const outer=new T.MeshBasicMaterial({color:"#61c6e8",transparent:true,opacity:.62,depthWrite:false,blending:T.AdditiveBlending});
  const core=new T.MeshBasicMaterial({color:"#fff7cf",transparent:true,opacity:1,depthWrite:false});
  const halo=new T.MeshBasicMaterial({color:"#f97050",transparent:true,opacity:.2,depthWrite:false,blending:T.AdditiveBlending});
  const long=new T.ConeGeometry(.38,2.53,12), short=new T.ConeGeometry(.22,1.47,12);
  for(const sign of [-1,1]){
    jet(long,outer,sign*1.23,0,1.26,rev);
    jet(short,core,sign*1.23,0,.73,rev);
    jet(new T.SphereGeometry(.48,10,7),halo,sign*1.23,0,.19,0,0,0,1,1,1.32);
  }
  jets.flush();flame.visible=false;
  const sparkGeometry=new T.BufferGeometry();
  sparkGeometry.setAttribute("position",new T.BufferAttribute(new Float32Array(36*3),3).setUsage(T.DynamicDrawUsage));
  const sparks=new T.Points(sparkGeometry,new T.PointsMaterial({color:"#fdd09d",transparent:true,opacity:.35,size:.13,depthWrite:false,blending:T.AdditiveBlending}));
  sparks.frustumCulled=false;sparks.visible=false;ship.add(sparks);
  const exhaust={flame,outer,core,engine:blue,halo,sparks,level:0,braking:createBrakeExhaust(T,ship)};
  return {ship,flame,hull,stripe,dark,exhaust};
}
