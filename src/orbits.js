import { orbitalPeriod } from "./gravity.js";
export const PLANET_SCALE=2;
export const planetRadius=baseRadius=>baseRadius*PLANET_SCALE;
const TAU=2*Math.PI;
const wrap=x=>((x+Math.PI)%TAU+TAU)%TAU-Math.PI;

// Solve Kepler's equation for an ellipse with the Sun at one focus. Time is
// game time, not wall time; these orbits are compressed for a playable system.
export function sampleOrbit(orbit,time,position,velocity){
  const {radius,eccentricity:e,period,phase,inclination:tilt,axis}=orbit;
  const rate=TAU/period,b=Math.sqrt(1-e*e);
  const mean=wrap(phase+time*rate);
  let angle=mean;
  for(let i=0;i<5;i++)angle-=(angle-e*Math.sin(angle)-mean)/(1-e*Math.cos(angle));
  const sin=Math.sin(angle),cos=Math.cos(angle),speed=rate/(1-e*cos);
  const si=Math.sin(tilt),ci=Math.cos(tilt),sa=Math.sin(axis),ca=Math.cos(axis);
  const u=radius*(cos-e),v=radius*b*sin;
  const du=-radius*sin*speed,dv=radius*b*cos*speed;
  position.set(u*ca-v*ci*sa,v*si,u*sa+v*ci*ca);
  if(velocity)velocity.set(du*ca-dv*ci*sa,dv*si,du*sa+dv*ci*ca);
  return position;
}

export function planetaryOrbits(planets){
  // Separate lanes to avoid the surfaces sweeping through each other.
  const layout=[
    [640,.024,.31,.06],
    [890,.04,-.13,-.04],
    [1150,.043,.24,.05],
    [1410,.045,-.21,.1],
    [1670,.039,.14,-.07],
    [1920,.027,-.3,.09],
    [2180,.029,.19,-.085],
  ];
  return planets.map((planet,i)=>{
    const [baseRadius,eccentricity,axis,inclination]=layout[i];
    const radius=baseRadius*PLANET_SCALE;
    const period=orbitalPeriod(radius);
    return {radius,eccentricity,period,axis,inclination,phase:Math.atan2(planet.center.z,planet.center.x)-axis};
  });
}
