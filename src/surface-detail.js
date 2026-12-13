const TAU=Math.PI*2;
const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));

export function makeGroundGeometry(T,planet,quality) {
  const geo=new T.SphereGeometry(1,quality?112:76,quality?64:44);
  const a=geo.attributes.position,p=new T.Vector3(), color=new T.Color(),base=new T.Color(planet.color), tones=[];
  for(let i=0;i<a.count;i++){
    p.fromBufferAttribute(a,i).normalize();
    const r=planet.radiusAt(p);
    const mood=.29*Math.sin(16*p.x+7*p.y)*Math.cos(14*p.z-5*p.y)+.11*Math.sin(51*p.z+28*p.x);
    const height=clamp(3.2*(r/planet.radius-1),-.25,.32);
    color.copy(base).multiplyScalar(.69+mood+height).offsetHSL(.01*Math.sin(p.x*11-p.z*7),-.06,.04*Math.sin(p.y*24));
    tones.push(color.r,color.g,color.b);
    p.multiplyScalar(r);
    a.setXYZ(i,p.x,p.y,p.z);
  }
  geo.setAttribute("color",new T.Float32BufferAttribute(tones,3));
  geo.computeVertexNormals();
  // Weld the normals along the duplicated UV seam without moving the UVs.
  const norm=geo.attributes.normal,w=geo.parameters.widthSegments+1;
  for(let i=0;i<norm.count;i+=w){
    const j=i+w-1;
    p.set(norm.getX(i)+norm.getX(j),norm.getY(i)+norm.getY(j),norm.getZ(i)+norm.getZ(j)).normalize();
    norm.setXYZ(i,p.x,p.y,p.z);norm.setXYZ(j,p.x,p.y,p.z);
  }
  return geo;
}

function readSmallImage(image,w,h){
  const c=document.createElement("canvas");c.width=w;c.height=h;
  const g=c.getContext("2d",{willReadFrequently:true});
  if(!g)return null;
  try{
    g.drawImage(image,0,0,w,h);
    return {image:g.getImageData(0,0,w,h).data,w,h,source:image};
  }catch{return null;}
}

export function detailPlanet(T,planet,gpu,loader,maxAnisotropy=4) {
  const old=planet.group.children[0];
  const material=new T.MeshStandardMaterial({color:"#ffffff",vertexColors:true,roughness:.88,metalness:.09});
  const mesh=new T.Mesh(makeGroundGeometry(T,planet,gpu),material);
  mesh.name="Superficie mineral: "+planet.name;
  planet.group.remove(old);
  old.geometry?.dispose();old.material?.dispose();
  planet.group.add(mesh);
  const filename="./art/"+planet.id;
  loader.load(filename+".jpg",texture=>{
    if(gpu){
      texture.colorSpace=T.SRGBColorSpace;
      texture.anisotropy=maxAnisotropy;
      texture.wrapS=T.RepeatWrapping;
      material.map=texture;
    }else{
      mesh.userData.colorMap=readSmallImage(texture.image,256,128);
      texture.dispose();
    }
    material.vertexColors=!gpu&&!mesh.userData.colorMap;
    material.needsUpdate=true;
  },undefined,()=>{});
  if(gpu){
    material.bumpMap=loader.load(filename+"-grano.jpg",undefined,undefined,()=>{});
    material.bumpMap.anisotropy=maxAnisotropy;
    material.bumpMap.wrapS=T.RepeatWrapping;
    material.bumpScale=planet.id==="marea"?.092:.19;
    if(planet.id==="marea"){
      material.roughness=.56;
      material.metalness=.16;
    }
  }
  return mesh;
}

export function immersiveSky(T,scene,gpu,loader){
  loader.load("./art/cielo.jpg",texture=>{
    if(gpu){
      texture.colorSpace=T.SRGBColorSpace;
      texture.mapping=T.EquirectangularReflectionMapping;
      scene.background=texture;
      scene.environment=texture;
      scene.environmentIntensity=.52;
      scene.backgroundIntensity=1;
    }else{
      scene.userData.panorama=texture.image;
    }
  },undefined,()=>{});
}

export function solarProminences(T,scene){
  const group=new T.Group();
  const mat=new T.MeshBasicMaterial({color:"#ffab69",transparent:true,opacity:.43,depthWrite:false,blending:T.AdditiveBlending});
  for(let i=0;i<8;i++){
    const az=i*2.399963, el=(i*.333333%1-.5)*2.1;
    const radial=new T.Vector3(Math.cos(az)*Math.cos(el),Math.sin(el),Math.sin(az)*Math.cos(el));
    const tangent=new T.Vector3().crossVectors(radial,new T.Vector3(0,1,0)).normalize();
    const up=new T.Vector3().crossVectors(tangent,radial);
    const points=[];
    for(let j=0;j<=16;j++){
      const t=j/16, bow=Math.sin(t*Math.PI)*(6+i%3*3);
      points.push(radial.clone().multiplyScalar(103+bow)
        .addScaledVector(tangent,(t-.5)*(28+i%3*7))
        .addScaledVector(up,Math.sin(t*TAU)*(3+i%2)));
    }
    const arc=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),16,.36+i%3*.13,3,false),mat);
    group.add(arc);
  }
  scene.add(group);
  return t=>{group.rotation.y=t*.025;mat.opacity=.42+.10*Math.sin(t*.6);};
}

export function makeContactShadow(T,scene){
  const textureCanvas=document.createElement("canvas");
  textureCanvas.width=textureCanvas.height=128;
  const ctx=textureCanvas.getContext("2d");
  const g=ctx.createRadialGradient(64,64,3,64,64,64);
  g.addColorStop(0,"#160d24ed");g.addColorStop(.28,"#171025a3");g.addColorStop(1,"#14132300");
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(textureCanvas);
  const material=new T.MeshBasicMaterial({map,transparent:true,opacity:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3});
  const shadow=new T.Mesh(new T.PlaneGeometry(10,10),material);
  shadow.visible=false;shadow.renderOrder=3;scene.add(shadow);
  const normal=new T.Vector3(),axis=new T.Vector3(0,0,1);
  return (position,planet,player)=>{
    shadow.visible=!!planet;
    if(!planet)return;
    const d=normal.subVectors(position,planet.center).length();
    if(d===0){shadow.visible=false;return;}
    normal.multiplyScalar(1/d);
    const surface=planet.radiusAt(normal),alt=d-surface;
    shadow.visible=alt<24;
    if(!shadow.visible)return;
    shadow.position.copy(planet.center).addScaledVector(normal,surface+.22);
    shadow.quaternion.setFromUnitVectors(axis,normal);
    material.opacity=(player?.69:.64)*clamp(1-alt/24);
    shadow.scale.setScalar((player?.36:1)+Math.max(0,alt)*.022);
  };
}
