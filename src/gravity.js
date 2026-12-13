export const SUN_MU=165_000;
const TAU=2*Math.PI;
export const orbitalPeriod=(semimajor,mu=SUN_MU)=>TAU*Math.sqrt(semimajor**3/mu);

const groundGravity={
  brasa:1.15,caliza:.89,musgo:.76,escarcha:.67,anillo:.93,marea:.78,umbral:.96,
};
export function planetMu(body){
  return (groundGravity[body.id]??.84)*body.radius**2;
}

// a = μ (bodyCenter - point) / |bodyCenter - point|³. The denominator
// is bounded under the surface, where a collision is handled by the game.
export function gravityAt(point,bodies,out,previous=false){
  let x=0,y=0,z=0;
  for(const body of bodies){
    const c=previous&&body.previousCenter?body.previousCenter:body.center;
    const dx=c.x-point.x,dy=c.y-point.y,dz=c.z-point.z;
    const r2=Math.max(dx*dx+dy*dy+dz*dz,body.minRadius2??1);
    const strength=body.mu/(r2*Math.sqrt(r2));
    x+=dx*strength;
    y+=dy*strength;
    z+=dz*strength;
  }
  return out.set(x,y,z);
}

export function gravityKick(position,velocity,bodies,dt,tmp,previous=false){
  return velocity.addScaledVector(gravityAt(position,bodies,tmp,previous),dt);
}
