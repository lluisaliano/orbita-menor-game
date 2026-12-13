import { Color } from "three";

const MOTIONLESS = new Color("#ffd086");
const CRUISE = new Color("#54e0ef");
const FAST = new Color("#a994ff");
const WHITE = new Color("#fff9e6");
const clamp = (x,lo=0,hi=1) => Math.min(hi,Math.max(lo,x));

export function exhaustTint(speed, color) {
  const ratio=clamp(speed/260);
  return ratio<.51
    ? color.copy(MOTIONLESS).lerp(CRUISE,ratio/.51)
    : color.copy(CRUISE).lerp(FAST,(ratio-.51)/.49);
}

export function animateExhaust(exhaust,speed,power,dt,time,brake=0) {
  animateBrake(exhaust.braking,speed,brake,dt,time);
  const {flame,outer,core,engine,halo,sparks}=exhaust;
  const target=clamp(power);
  exhaust.level+=(target-exhaust.level)*(1-Math.exp(-dt*(target>exhaust.level?16:21)));
  const load=exhaust.level, pace=clamp(speed/260);
  const wave=Math.sin(time*38)*.06+Math.sin(time*59)*.045;
  exhaustTint(speed,outer.color);
  core.color.copy(outer.color).lerp(WHITE,.7);
  halo.color.copy(outer.color);
  engine.color.copy(outer.color).lerp(WHITE,.25+(1-load)*.1);
  outer.opacity=clamp(load*(.57+wave));
  core.opacity=clamp(load*1.35);
  halo.opacity=load*(.11+pace*.18);
  flame.visible=load>.018;
  flame.scale.set(.74+load*.34,.74+load*.34,(.37+1.12*load+pace*.62)*(1+wave*.3));
  const attr=sparks.geometry.attributes.position;
  sparks.visible=load>.14;
  sparks.material.color.copy(outer.color).lerp(WHITE,.22);
  sparks.material.opacity=load*(.27+pace*.45);
  if(sparks.visible){
    for(let i=0;i<attr.count;i++){
      const sign=i%2 ? -1 : 1;
      const t=(time*(1.9+pace*1.7)+i*.381966)%1;
      const turn=i*1.78+t*3.1, spread=.07+.27*t;
      attr.setXYZ(i,sign*1.23+Math.sin(turn)*spread,-.24+Math.cos(turn)*spread,2+t*(2.5+load*2.7+pace*3.2));
    }
    attr.needsUpdate=true;
  }
}

// Gas expelled along the nose gives the braking impulse. In vacuum this
// diffuses into pinpricks quickly; there is no smoke ribbon or air resistance.
export const brakeNozzles = Object.freeze([-1,1].map(sign => Object.freeze({
  sign,x:sign*1.91,y:-.09,z:-1.005,
})));

export function createBrakeExhaust(T,ship){
  const plumes=new T.Group();plumes.name="Chorros de retropropulsión";ship.add(plumes);
  const frost=new T.MeshBasicMaterial({color:"#83c7f5",transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
  const coreMat=new T.MeshBasicMaterial({color:"#e6fbff",transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
  const fringe=new T.MeshBasicMaterial({color:"#b2aef7",transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
  const inner=new T.ConeGeometry(.143,1,9), outer=new T.ConeGeometry(.33,1,10);
  const glow=new T.IcosahedronGeometry(.25,0);
  const jets=[];
  const plumeAt=(mat,geo)=>{const m=new T.Mesh(geo,mat);plumes.add(m);return m;};
  for(const o of brakeNozzles){
    const vector=new T.Vector3(o.sign*.17,.018,-1).normalize();
    const origin=new T.Vector3(o.x,o.y,o.z-.045);
    const core=plumeAt(coreMat,inner), surround=plumeAt(frost,outer), mouth=plumeAt(fringe,glow);
    mouth.position.copy(origin).addScaledVector(vector,.13);
    const y=new T.Vector3(0,1,0);
    core.quaternion.setFromUnitVectors(y,vector);
    surround.quaternion.copy(core.quaternion);
    jets.push({vector,origin,core,surround,mouth});
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.BufferAttribute(new Float32Array(54*3),3).setUsage(T.DynamicDrawUsage));
  const particles=new T.Points(geo,new T.PointsMaterial({color:"#9cd9f3",transparent:true,opacity:0,size:.26,
    depthWrite:false,blending:T.AdditiveBlending}));
  particles.frustumCulled=false;plumes.add(particles);plumes.visible=false;
  return {plumes,jets,frost,coreMat,fringe,particles,level:0};
}

function animateBrake(b,speed,request,dt,time){
  if(!b)return;
  // A brief ramp with faster shutdown remains legible but is tied to actual intent.
  const goal=clamp(request);
  b.level+=(goal-b.level)*(1-Math.exp(-dt*(goal>b.level?20:27)));
  const load=b.level, pace=clamp(speed/260);
  b.plumes.visible=load>.018;
  if(!b.plumes.visible)return;
  const beat=Math.sin(time*49)*.06+Math.sin(time*39+1)*.067;
  const length=(1.34+load*2.00+pace*.57)*(1+beat*.24);
  b.frost.opacity=clamp(load*(.62+beat*.5));
  b.coreMat.opacity=clamp(load*(.93+beat*.45));
  b.fringe.opacity=clamp(load*(.23+beat*.32));
  for (const {origin,vector,core,surround,mouth} of b.jets) {
    core.position.copy(origin).addScaledVector(vector,length*.245);
    surround.position.copy(origin).addScaledVector(vector,length*.50);
    core.scale.set(.85+load*.1,length*.50,.85+load*.1);
    surround.scale.set(.65+load*.28,length, .65+load*.28);
    mouth.scale.setScalar(.81+load*.34+beat*.42);
  }
  b.particles.material.opacity=load*(.52+pace*.21);
  const a=b.particles.geometry.attributes.position;
  for(let i=0;i<a.count;i++){
    const {origin,vector}=b.jets[i%2];
    const p=(time*(1.67+pace*.72)+(i+1)*.61803398875)%1;
    const theta=i*2.39996323+time*.9;
    const dist=(length+1.6+load*3.1)*p;
    const spread=.06+p*p*(.61+load*.49);
    a.setXYZ(i,origin.x+vector.x*dist+Math.cos(theta)*spread,
      origin.y+vector.y*dist+Math.sin(theta)*spread,origin.z+vector.z*dist);
  }
  a.needsUpdate=true;
}
