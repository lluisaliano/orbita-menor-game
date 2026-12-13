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

export function animateExhaust(exhaust,speed,power,dt,time) {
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
