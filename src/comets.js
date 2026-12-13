import { orbitalPeriod } from "./gravity.js";
import { KM_PER_UNIT } from "./solar-scale.js";
/** Two compact, articulated comets for the Órbita Menor scene. */
const tau=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
const cluster=243; // low point-count for the software renderer
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function random(seed) { let s=seed>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296); }

function softPoint(T){
  if(typeof document==="undefined")return null;
  const canvas=document.createElement("canvas");canvas.width=canvas.height=32;
  const c=canvas.getContext("2d");if(!c)return null;
  const g=c.createRadialGradient(16,16,1,16,16,16);
  g.addColorStop(0,"#ffffff");g.addColorStop(.24,"#ffffffe0");g.addColorStop(.69,"#ffffff43");g.addColorStop(1,"#ffffff00");
  c.fillStyle=g;c.fillRect(0,0,32,32);
  return new T.CanvasTexture(canvas);
}
function elliptical(T, config){
  const a=(config.peri+config.aph)*.5/KM_PER_UNIT;
  const e=(config.aph-config.peri)/(config.aph+config.peri);
  const b=a*Math.sqrt(1-e*e), rate=tau/orbitalPeriod(a,1.3271244e11/(KM_PER_UNIT**3));
  const q = new T.Quaternion().setFromEuler(new T.Euler(config.tilt,config.yaw,config.bank,"YXZ"));
  return (time,out) => {
    const m=(config.phase+time*rate)%tau;
    let E=m;
    for(let i=0;i<6;i++)E-=(E-e*Math.sin(E)-m)/(1-e*Math.cos(E));
    return out.set(a*(Math.cos(E)-e),0,b*Math.sin(E)).applyQuaternion(q);
  };
}
function cloud(T,scene,size,n,color,opacity,map){
  const g=new T.BufferGeometry(), positions=new Float32Array(n*3);
  const buffer=new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage);
  g.setAttribute("position",buffer);
  const m=new T.PointsMaterial({color,size,opacity,transparent:true,sizeAttenuation:true,
    depthWrite:false,blending:T.AdditiveBlending,...(map?{map}:{})});
  const points=new T.Points(g,m);points.frustumCulled=false;scene.add(points);
  return {points,positions,buffer,n};
}
function seeds(n,r){
  return Array.from({length:n},(_,i)=>({u:(i+r())/n,roll:r()*tau,jitter:r(),tone:r(),speed:.62+r()*.76}));
}

export function createComets(T,scene) {
  const v=()=>new T.Vector3(), map=softPoint(T);
  const specs=[
    {name:"Lluïssor",peri:65e6,aph:2.35e9,phase:.40,tilt:.28,yaw:.52,bank:.21,seed:123,ion:0x61d8ff,hot:0xc2f8ff,dust:0xf0d4ad},
    {name:"Sibil·la",peri:85e6,aph:2.64e9,phase:-.71,tilt:-.39,yaw:-2.26,bank:-.11,seed:442,ion:0x6ab6ea,hot:0xb8edff,dust:0xe9c5b2},
  ];
  const comets=specs.map(spec=>{
    const seed=random(spec.seed), group=new T.Group();group.name=spec.name;
    const stone=new T.IcosahedronGeometry(5.1,1);
    const a=stone.attributes.position;
    for(let i=0;i<a.count;i++){
      const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
      const n=.91+.105*Math.sin(x*2.7+z*2.1)*Math.cos(y+z*.3);
      a.setXYZ(i,x*n,y*n,z*n);
    }
    stone.computeVertexNormals();
    const core=new T.Mesh(stone,new T.MeshStandardMaterial({color:"#4e6378",flatShading:true,roughness:.92,emissive:0x636c80,emissiveIntensity:.42}));
    core.scale.set(1.13,.77,.91);
    group.add(core);
    // Faint 3D shells read as a coma in both the GPU and Canvas renderers.
    const shells = [];
    for(const [radius,color,opacity] of [[6.2,spec.hot,.62],[10.4,spec.ion,.13],[15.2,spec.ion,.052]]){
      const o=new T.Mesh(new T.IcosahedronGeometry(radius,1),new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
      o.renderOrder=3;group.add(o);shells.push(o);
    }
    const throat=cloud(T,scene,8,44,spec.hot,.89,map);
    const ions=cloud(T,scene,6.6,Math.round(cluster*.61),spec.ion,.63,map);
    const dust=cloud(T,scene,7.2,Math.round(cluster*.42),spec.dust,.45,map);
    scene.add(group);
    return {
      spec,group,core,shells,head:v(),tangent:v(),out:v(),side:v(),cap:v(),p:v(),past:v(),dustVector:v(),
      orbit:elliptical(T,spec), throat, ions, dust,
      throatSeeds:seeds(throat.n,seed), ionSeeds:seeds(ions.n,seed), dustSeeds:seeds(dust.n,seed),
    };
  });

  function particles(those,i,p,o){const a=those.positions, j=i*3;a[j]=p.x-o.x;a[j+1]=p.y-o.y;a[j+2]=p.z;}

  const zero=v();
  function update(time,_dt,origin=zero){
    if(!Number.isFinite(time))return;
    for(const c of comets){
      const {orbit,head,tangent,out,side,cap,p,past,dustVector,group,core,spec}=c;
      orbit(time,head);orbit(time+.045,tangent);tangent.sub(head).normalize();
      group.position.copy(head).sub(origin);
      core.rotation.set(time*.35,time*.49+spec.phase,time*.23);
      out.copy(head).normalize();
      side.crossVectors(out,tangent).normalize();
      cap.crossVectors(out,side).normalize();
      // Near the Sun sublimation and radiation pressure increase the glow and tail.
      const distance=head.length();
      const flux=clamp(3e6/distance,.26,1.3);
      const tail=mix(170,465,clamp(flux,0,1.16));
      c.shells[1].scale.setScalar(.78+flux*.23+Math.sin(time*8)*.033);
      c.shells[2].scale.setScalar(.73+flux*.30);
      c.shells[0].material.opacity=.51+flux*.083;
      c.shells[1].material.opacity=.10+flux*.05;
      c.shells[2].material.opacity=.028+flux*.026;
      for(let i=0;i<c.throat.n;i++){
        const s=c.throatSeeds[i], u=(s.u+time*.29*s.speed)%1;
        const arc=s.roll+time*.24;
        const spread=2+Math.sqrt(u)*14;
        p.copy(head).addScaledVector(out,Math.pow(u,1.43)*60).addScaledVector(side,Math.cos(arc)*spread*s.jitter).addScaledVector(cap,Math.sin(arc)*spread*s.jitter);
        particles(c.throat,i,p,origin);
      }
      for(let i=0;i<c.ions.n;i++){
        const s=c.ionSeeds[i],u=(s.u+time*.133*s.speed)%1;
        const arc=s.roll+u*5.2-time*.08;
        const length=tail*u*(.70+s.tone*.31);
        const width=mix(2,20,Math.pow(u,.74))*s.jitter;
        p.copy(head).addScaledVector(out,length)
          .addScaledVector(side,Math.cos(arc)*width)
          .addScaledVector(cap,Math.sin(arc)*width - u*u*14);
        particles(c.ions,i,p,origin);
      }
      for(let i=0;i<c.dust.n;i++){
        const s=c.dustSeeds[i],u=(s.u+time*.075*s.speed)%1;
        orbit(time - (8.9+5.0*flux)*u,past);
        dustVector.copy(past).normalize();
        const dustLen=(126+80*flux)*u*u*(.68+s.tone*.62);
        const spread=(3+u*29)*s.jitter;
        p.copy(past).addScaledVector(dustVector,dustLen)
          .addScaledVector(side,Math.cos(s.roll)*spread)
          .addScaledVector(cap,Math.sin(s.roll)*spread);
        particles(c.dust,i,p,origin);
      }
      c.throat.buffer.needsUpdate=c.ions.buffer.needsUpdate=c.dust.buffer.needsUpdate=true;
    }
  }
  update(0,0);
  return {update,comets};
}
