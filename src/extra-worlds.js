/** Additive four-world scenery pack for Órbita Menor. */
const tau = Math.PI * 2;
const clip=(x,l=0,h=1)=>Math.max(l,Math.min(x,h));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=(t)=>{t=clip(t);return t*t*(3-2*t);};
function makeRandom(s){return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);}
function signal({x,y,z}){
  return Math.sin(x*5.7+y*3.1)*Math.cos(z*5.1-y*3.9) + .40*Math.cos(x*13.9-z*10.4+y*7.7) + .19*Math.sin(y*18.6+z*13.9-x*15.3);
}
const styles = {
  ice:{seed:811,palette:["#517fa8","#b6e4eb","#e9f4f6"],r:.048},
  ring:{seed:297,palette:["#884f3a","#dc9465","#ffd694"],r:.047},
  tide:{seed:594,palette:["#184e70","#237d95","#a5cf9f"],r:.065},
  basalt:{seed:132,palette:["#292d4d","#657093","#ba8fa8"],r:.041},
};
export function buildExtraPlanet(T, def) {
  const {kind,radius:r}=def;
  const cfg=styles[kind];
  if(!cfg)throw new Error(`Unknown planet kind: ${kind}`);
  const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),up=v(0,1,0);
  const pivot=def.landmark?.isVector3?def.landmark.clone():Array.isArray(def.landmark)?v(...def.landmark):v(.31,.78,.51);
  if(pivot.lengthSq()<.001)pivot.set(.31,.78,.51);
  const landmark=pivot.normalize();
  const group=new T.Group();group.name=def.name||kind;
  const axis=v(.33,.86,-.38).normalize();
  const rand=makeRandom(cfg.seed);
  const hash=()=>rand()*tau;
  const a=new T.Color(),b=new T.Color(),c=new T.Color();
  const ground=(u)=>{
    const n=signal(u);
    const safe=ease((u.dot(landmark)-.971)/.027);
    const lat=u.dot(axis);
    let delta=n*cfg.r;
    let mark=.5;
    if(kind==="ice"){
      mark=Math.abs(Math.sin(u.x*15+u.z*9+2.6*n));
      delta += Math.pow(mark,9)*.055;
    }else if(kind==="ring"){
      mark=Math.sin(30*lat+1.6*n);
      delta=delta*.72 + mark*.023;
    }else if(kind==="tide"){
      mark=n+.48*Math.sin(10*lat);
      delta=mark*.103-.044;
    }else {
      mark=Math.abs(Math.cos(16*lat+2.1*n));
      delta=delta*.77+Math.pow(mark,18)*.019;
    }
    const raw=mix(delta,kind==="tide"?.069:.022,safe);
    return {n,mark,safe,raw,h:kind==="tide"?Math.max(-.002,raw):raw};
  };
  const radiusAt=u=>r*(1+ground(u).h);
  const original=new T.IcosahedronGeometry(1,13);
  const surface=original.index?original.toNonIndexed():original;
  if(surface!==original)original.dispose();
  const p=surface.attributes.position, t=v(), face=v(), color=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i+=3){
    face.set(0,0,0);
    for(let j=0;j<3;j++)face.add(t.fromBufferAttribute(p,i+j));
    face.normalize();
    const d=ground(face);
    const jitter=rand()*.092;
    a.set(cfg.palette[0]);b.set(cfg.palette[1]);c.set(cfg.palette[2]);
    if(kind==="tide"){
      if(d.raw<-.002) {
        a.lerp(b,clip(.48+d.raw*3+jitter));
        if(d.raw>-.026)a.lerp(c,.13);
      }else if(d.raw<.017) {
        a.set("#d1cf9d").lerp(c,jitter*3);
      } else {
        a.set("#3f827a").lerp(c,clip(.25+d.raw*4+d.safe*.15+jitter));
      }
    }else if(kind==="ice"){
      a.lerp(b,clip(.40+d.n*.29+jitter)).lerp(c,clip(Math.pow(d.mark,5)*.49+d.safe*.13));
    }else if(kind==="ring"){
      a.lerp(b,clip(.49+d.n*.23+d.mark*.14+jitter)).lerp(c,clip(Math.max(0,d.mark)*.21+d.safe*.08));
    }else {
      a.lerp(b,clip(.27+d.n*.35+jitter)).lerp(c,clip(Math.pow(d.mark,11)*.23+d.safe*.1));
    }
    for(let j=0;j<3;j++){
      t.fromBufferAttribute(p,i+j).normalize();
      t.multiplyScalar(radiusAt(t));p.setXYZ(i+j,t.x,t.y,t.z);
      color.set([a.r,a.g,a.b],(i+j)*3);
    }
  }
  surface.setAttribute("color",new T.BufferAttribute(color,3));surface.computeVertexNormals();
  const std=(color,rest={})=>new T.MeshStandardMaterial({color,roughness:.89,flatShading:true,...rest});
  const body=new T.Mesh(surface,std(0xffffff,{vertexColors:true}));group.add(body);
  const rock=new T.IcosahedronGeometry(1,0), cone=new T.ConeGeometry(1,2,5);
  const crystal=new T.OctahedronGeometry(1,0), column=new T.CylinderGeometry(.63,1,2,6);
  const slot = (geo,max,emissive=0x000000,intensity=0) => {
    const m=new T.InstancedMesh(geo,std(0xffffff,{emissive,emissiveIntensity:intensity}),max);
    m.count=0;group.add(m);return m;
  };
  const rubble=slot(rock,70),formation=slot(kind==="ice"||kind==="tide"?crystal:column,62,
    kind==="ice"?0x438ab1:kind==="basalt"?0xa14ea2:0x000000,kind==="ice"?.15:kind==="basalt"?.20:0);
  const accents=slot(kind==="basalt"?crystal:cone,44,kind==="basalt"?0xd95999:kind==="tide"?0xf47571:0x000000,kind==="basalt"?.52:kind==="tide"?.13:0);
  const pivot3=new T.Object3D();
  const paint=new T.Color();
  const inst=(m,u,y,sx,sy,sz,tint)=>{
    if(m.count>=m.instanceMatrix.count)return;
    pivot3.position.copy(u).multiplyScalar(radiusAt(u)+y);
    pivot3.quaternion.setFromUnitVectors(up,u);
    pivot3.rotateY(hash());
    pivot3.scale.set(sx,sy,sz);pivot3.updateMatrix();
    m.setMatrixAt(m.count,pivot3.matrix);m.setColorAt(m.count,paint.set(tint));
    m.count++;
  };
  for(let i=0;i<115;i++){
    const y=2*rand()-1,theta=hash(),slice=Math.sqrt(1-y*y);
    t.set(slice*Math.sin(theta),y,slice*Math.cos(theta));
    const d=ground(t);
    if(d.safe>.015)continue;
    const sc=r*(.008+rand()*.022);
    if(kind==="ice"&&i%3===0) {
      inst(formation,t,sc*.42,sc*.67,sc*2.7,sc*.50,i%2?"#b6f3f6":"#75c6ed");
      if(i%2===0)inst(accents,t,sc*.47,sc*.43,sc*1.28,sc*.43,"#dcfcff");
    }else if(kind==="ring"&&i%4===0) {
      inst(formation,t,sc*.56,sc*.69,sc*1.78,sc*.64,"#b67052");
    }else if(kind==="tide"&&d.raw<-.012) {
      if(i%3===1){
        inst(formation,t,sc*1.34,sc*1.95,sc*.53,sc*1.29,"#6b9989");
        inst(accents,t,sc*2.04,sc*.28,sc*.53,sc*.29,i%2?"#e6ab8e":"#dd89ad");
      }
    }else if(kind==="basalt"&&i%4===0) {
      inst(formation,t,sc*.82,sc*.64,sc*1.72,sc*.71,i%2?"#434765":"#606487");
      if(i%8===0)inst(accents,t,sc*2.65,sc*.43,sc*.59,sc*.45,"#db87d0");
    } else{
      const k=kind==="ice"?"#83b1c8":kind==="ring"?"#d39b72":kind==="tide"?"#87af82":"#4d4c70";
      inst(rubble,t,sc*.14,sc,sc*.62,sc*.82,k);
    }
  }
  // An unoccupied landing area, with the landmark built offset on its far side.
  const second=landmark.clone().applyAxisAngle(v(.43,.11,-.54).normalize(),.24);
  if(second.distanceTo(landmark)<.105)second.applyAxisAngle(v(1,0,0),.24);
  const local=new T.Group();local.position.copy(second).multiplyScalar(radiusAt(second));
  local.quaternion.setFromUnitVectors(up,second);group.add(local);
  const add=(g,m,x,y,z,sx,sy,sz,rz=0)=>{
    const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.z=rz;local.add(o);return o;
  };
  const q=r*.039;
  if(kind==="ice"){
    const pale=std("#ace9f4",{emissive:"#4281c3",emissiveIntensity:.23});
    const dim=std("#627ba8");
    add(rock,dim,0,q*.18,0,q*2.48,q*.36,q*1.3);
    add(crystal,pale,-q*.95,q*.87,0,q*.61,q*1.45,q*.58,.22);
    add(crystal,pale,q*.50,q*1.32,-q*.23,q*.83,q*2.28,q*.71,-.22);
    add(crystal,pale,q*1.52,q*.71,q*.22,q*.45,q*1.09,q*.55,-.33);
  }else if(kind==="ring"){
    const sandstone=std("#da9971");
    const cap=std("#f4bd87");
    add(column,sandstone,-q*1.16,q*.82,0,q*.61,q*1.04,q*.57,.12);
    add(column,sandstone,q*1.15,q*.76,0,q*.56,q*1.04,q*.55,-.14);
    add(rock,cap,0,q*1.82,0,q*2.04,q*.47,q*.62,.04);
    // Decorative inner and outer arcs: narrow, readable, and non-colliding.
    const ringGroup=new T.Group();ringGroup.rotation.set(1.13,.29,.12);group.add(ringGroup);
    for(const [inner,outer,tint] of [[1.14,1.20,"#875771"],[1.21,1.28,"#b17f79"],[1.29,1.32,"#eab489"]]){
      const ring=new T.Mesh(new T.RingGeometry(r*inner,r*outer,72,1,.13,Math.PI*1.77),
        new T.MeshBasicMaterial({color:tint,side:T.DoubleSide,transparent:true,opacity:.67,depthWrite:false}));
      ringGroup.add(ring);
    }
  }else if(kind==="tide"){
    const reef=std("#61bcaf");
    const light=std("#f9b293",{emissive:"#bd5475",emissiveIntensity:.27});
    add(rock,reef,0,q*.11,0,q*2.15,q*.44,q*1.35);
    add(rock,reef,-q*.81,q*1.64,0,q*1.12,q*.47,q*.72,.12);
    add(rock,reef,q*1.16,q*2.14,-q*.3,q*.74,q*.31,q*.63,-.25);
    add(crystal,light,-q*.97,q*2.16,-q*.05,q*.32,q*.59,q*.32,.24);
    add(crystal,light,q*1.24,q*2.55,-q*.3,q*.27,q*.49,q*.27,-.23);
  }else{
    const stone=std("#525773");
    const glow=std("#f297c8",{emissive:"#bf599d",emissiveIntensity:.62});
    add(column,stone,-q,q*1.12,0,q*.57,q*1.28,q*.65,.18);
    add(column,stone,0,q*1.43,0,q*.67,q*1.67,q*.65,-.04);
    add(column,stone,q*.95,q*.88,0,q*.62,q*.99,q*.62,-.13);
    add(crystal,glow,q*.09,q*3.24,0,q*.43,q*.73,q*.42,-.22);
    add(crystal,glow,-q*.63,q*1.86,q*.57,q*.25,q*.35,q*.26,.39);
  }
  return {group,radiusAt,landmark,cave:null};
}
