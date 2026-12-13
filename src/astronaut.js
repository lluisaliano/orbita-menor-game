/** A small expedition suit. Local +Y is up, -Z is forward, boots at y=0. */
function clothMap(T){
  if(typeof document==="undefined")return null;
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=256;
  const c=canvas.getContext("2d");
  if(!c)return null;
  c.fillStyle="#eee7d6";c.fillRect(0,0,256,256);
  let seed=13;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<2400;i++){
    c.fillStyle=i%3?"#4a584b20":"#ffffff75";
    c.fillRect(rand()*256,rand()*256,1+rand()*2,1);
  }
  c.strokeStyle="#4a584ba0";c.lineWidth=2;
  for(let y of [26,132,221]){
    c.beginPath();c.moveTo(0,y);c.lineTo(256,y);c.stroke();
    c.strokeStyle="#534d4385";c.setLineDash([2,4]);c.beginPath();c.moveTo(0,y+5);c.lineTo(256,y+5);c.stroke();c.setLineDash([]);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;return map;
}
// Batch same-material pieces within each rigid limb, while retaining its pivot.
function batchSuit(T,group){
  const bundles=new Map(),normal=new T.Matrix3(),point=new T.Vector3(),dir=new T.Vector3();
  for(const part of [...group.children]){
    if(part.isGroup){batchSuit(T,part);continue;}
    if(!part.isMesh)continue;
    if(!bundles.has(part.material))bundles.set(part.material,[]);
    bundles.get(part.material).push(part);
  }
  for(const [material,parts] of bundles){
    if(parts.length<2)continue;
    const pos=[],nrm=[],uv=[];
    for(const part of parts){
      part.updateMatrix();
      normal.getNormalMatrix(part.matrix);
      const geo=part.geometry, p=geo.attributes.position, n=geo.attributes.normal, t=geo.attributes.uv;
      const index=geo.index;
      for(let i=0;i<(index?.count??p.count);i++){
        const j=index?index.getX(i):i;
        point.fromBufferAttribute(p,j).applyMatrix4(part.matrix);
        dir.fromBufferAttribute(n,j).applyNormalMatrix(normal);
        pos.push(point.x,point.y,point.z);nrm.push(dir.x,dir.y,dir.z);uv.push(t?.getX(j)??0,t?.getY(j)??0);
      }
      group.remove(part);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    geo.setAttribute("normal",new T.Float32BufferAttribute(nrm,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    group.add(new T.Mesh(geo,material));
  }
}
export function buildAstronaut(T){
  const actor=new T.Group();actor.name="Explorador 07";
  const mat=(color,rest={})=>new T.MeshStandardMaterial({color,roughness:.79,flatShading:true,...rest});
  const ivory=mat("#e6dec1"), orange=mat("#cb7248"), dark=mat("#263d46"), joint=mat("#513d39");
  const visor=mat("#176472",{emissive:"#173945",emissiveIntensity:.42,roughness:.29,metalness:.18});
  const glint=mat("#78bcc0",{emissive:"#315965",emissiveIntensity:.25,roughness:.29});
  const hard=mat("#89766c"), edge=mat("#f3ac69");
  const suit=ivory.clone(), cloth=clothMap(T);
  if(cloth){suit.map=cloth;suit.needsUpdate=true;}
  const paleLight=new T.MeshBasicMaterial({color:"#ffddb2"}), cyan=new T.MeshBasicMaterial({color:"#a1eddf"});
  const unitSphere=new T.SphereGeometry(1,11,7), ball=new T.IcosahedronGeometry(1,0), box=new T.BoxGeometry(1,1,1);
  const cy=new T.CylinderGeometry(.50,.45,1,8), cone=new T.CylinderGeometry(.43,.50,1,8);
  const tor=new T.TorusGeometry(.36,.07,5,12);
  const add=(parent,g,m,x,y,z,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0)=>{
    const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(rx,ry,rz);parent.add(o);return o;
  };
  const makePivot=(x,y,z,parent=actor)=>{const a=new T.Group();a.position.set(x,y,z);parent.add(a);return a;};
  const rev=Math.PI/2;
  // Tapered layered chest, hip and collar.
  add(actor,cy,suit,0,1.43,0,.91,.67,.67);
  add(actor,box,orange,0,1.62,-.302,.74,.27,.12,0,0,.035);
  add(actor,ball,suit,0,1.25,0,.40,.25,.30);
  add(actor,cy,joint,0,1.14,0,.79,.146,.62);
  add(actor,box,hard,0,1.135,-.313,.22,.11,.08);
  add(actor,tor,dark,0,1.805,0,.73,.68,1,rev);
  add(actor,cy,ivory,0,1.71,0,.70,.105,.69);
  for(const s of [-1,1]) {
    add(actor,box,dark,s*.19,1.58,-.35,.105,.48,.055,.11,0,s*.13);
    add(actor,box,edge,s*.17,1.55,-.39,.082,.155,.035,.11,0,s*.13);
  }
  add(actor,box,dark,0,1.49,-.369,.24,.14,.06,.12);
  add(actor,box,cyan,-.034,1.514,-.403,.073,.028,.018,.12);

  // The aft pack is deliberately distinctive from the chase view.
  add(actor,box,dark,0,1.46,.344,.67,.69,.32);
  add(actor,box,ivory,0,1.46,.504,.55,.57,.10);
  add(actor,box,orange,0,1.56,.566,.44,.28,.05);
  add(actor,box,hard,0,1.30,.566,.43,.075,.05);
  add(actor,box,cyan,-.144,1.606,.600,.10,.045,.02);
  add(actor,box,paleLight,.075,1.606,.600,.16,.045,.02);
  for(const s of [-1,1]){
    add(actor,cy,hard,s*.348,1.49,.407,.25,.53,.27);
    add(actor,cy,edge,s*.348,1.728,.406,.31,.082,.30);
    add(actor,box,dark,s*.249,1.46,.585,.074,.41,.026);
  }
  add(actor,tor,hard,.304,1.62,.527,.45,.46,.70,0,.2,-.55);

  const head=makePivot(0,1.84,0);
  add(head,unitSphere,ivory,0,.21,0,.389,.362,.377);
  add(head,unitSphere,dark,0,.216,-.172,.349,.273,.28);
  add(head,unitSphere,visor,0,.220,-.214,.303,.233,.247);
  add(head,unitSphere,glint,-.113,.269,-.375,.119,.122,.079,0,0,-.18);
  add(head,box,orange,0,.358,.321,.29,.12,.064,.24);
  for(const s of [-1,1]){
    add(head,cy,dark,s*.372,.204,.014,.225,.106,.22,0,0,rev);
    add(head,cy,edge,s*.413,.204,.014,.158,.061,.16,0,0,rev);
  }

  const legs=[],arms=[];
  for(const s of [-1,1]){
    const thigh=makePivot(s*.207,1.083,0);
    add(thigh,cone,suit,0,-.194,-.011,.385,.43,.403,-.12);
    add(thigh,ball,orange,0,-.378,-.082,.159,.119,.113);
    const shin=makePivot(0,-.428,-.03,thigh);
    add(shin,cy,orange,0,-.162,.031,.315,.35,.33,.13);
    add(shin,box,hard,0,-.155,-.109,.213,.16,.088,.10);
    add(shin,box,dark,0,-.525,-.034,.354,.24,.505,.027);
    add(shin,box,joint,0,-.611,-.075,.373,.083,.542);
    add(shin,box,ivory,0,-.574,-.277,.305,.115,.104);
    add(shin,box,edge,s*.116,-.472,-.196,.08,.134,.20,.06,0,s*.19);
    legs.push({thigh,shin});

    const arm=makePivot(s*.472,1.655,.01);
    arm.rotation.z=s*.16;
    add(arm,ball,orange,s*.036,-.02,0,.21,.177,.195);
    add(arm,cy,suit,s*.020,-.191,0,.283,.37,.31);
    const fore=makePivot(s*.014,-.357,0,arm);
    fore.rotation.x=.37;
    add(fore,ball,joint,0,0,0,.121,.113,.124);
    add(fore,cone,orange,0,-.136,0,.278,.27,.30);
    add(fore,cy,hard,0,-.248,0,.311,.068,.297);
    add(fore,ball,dark,0,-.306,-.026,.144,.139,.129);
    add(fore,ball,dark,s*-.081,-.285,-.091,.084,.085,.077);
    if(s===-1){
      add(fore,box,dark,0,-.143,.134,.146,.092,.057);
      add(fore,box,cyan,0,-.143,.171,.089,.059,.02);
    }
    arms.push({arm,fore,sign:s});
  }
  batchSuit(T,actor);
  actor.userData.expeditionRig={legs,arms,head};
  return actor;
}

export function animateAstronaut(actor,time,effort=0){
  const rig=actor?.userData?.expeditionRig;
  if(!rig)return;
  const s=Math.max(0,Math.min(1,effort));
  const A=time*10.6;
  for(let i=0;i<2;i++){
    const cycle=A+i*Math.PI, w=Math.sin(cycle)*s;
    const {thigh,shin}=rig.legs[i], {arm,fore,sign}=rig.arms[i];
    thigh.rotation.x=w*.49;
    shin.rotation.x=-.06-Math.max(0,-w)*.56;
    arm.rotation.x=.01-w*.37;
    arm.rotation.z=sign*(.16+.065*s);
    fore.rotation.x=.36+.14*Math.max(0,w)+.055*Math.sin(A*.42);
  }
  rig.head.rotation.z=Math.sin(A*.5)*.043*s;
}
