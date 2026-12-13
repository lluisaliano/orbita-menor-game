// Nominal mean radii (km): NASA/JPL Planetary Physical Parameters.
// Rounded orbit axes, periods, inclinations and eccentricities: NASA NSSDC.
// Analogues are fictional planets; initial phases are illustrative, not ephemerides.
export const KM_PER_UNIT=20;
export const LIGHT_KM_S=299_792.458;
export const AU_KM=149_597_870.7;
export const SUN_RADIUS_KM=695_700;

const bodies={
  brasa:[2439.4,57.9e6,88,.206,7,.40,.31],
  caliza:[6051.8,108.2e6,224.7,.007,3.4,.53,-.13],
  musgo:[6371,149.6e6,365.2,.017,0,.81,.24],
  escarcha:[3389.5,228e6,687,.094,1.8,-1.62,-.21],
  anillo:[58232,1432e6,10747,.052,2.5,2.15,.14],
  marea:[25362,2867e6,30589,.047,.8,-2.30,-.30],
  umbral:[24622,4515e6,59800,.01,1.8,-.81,.19],
};
export const scaledRadius=id=>bodies[id][0]/KM_PER_UNIT;
export const kmDistance=units=>units*KM_PER_UNIT;
export const lightMultiplier=value=>Math.max(1,Math.min(10,Math.trunc(Number(value)||1)));
export const cruiseUnitsPerSecond=value=>LIGHT_KM_S*lightMultiplier(value)/KM_PER_UNIT;
export const cruiseETA=(units,value)=>Math.max(0,units)/cruiseUnitsPerSecond(value);

export function realOrbit(id){
  const [,axisKm,days,eccentricity,degrees,phase,axis]=bodies[id];
  return {radius:axisKm/KM_PER_UNIT,period:days*86400,eccentricity,inclination:degrees*Math.PI/180,phase,axis:axis+Math.PI/2};
}

// First intersection of a normalized ray with a safety sphere, within this
// step. Starting inside a buffer is permitted only when heading out of it.
export function safetyStop(position,direction,maxStep,center,radius){
  const x=position.x-center.x,y=position.y-center.y,z=position.z-center.z;
  const offset=x*x+y*y+z*z-radius*radius;
  const dot=x*direction.x+y*direction.y+z*direction.z;
  if(dot>=0)return Infinity;
  if(offset<=0)return 0;
  const d=dot*dot-offset;
  if(d<0)return Infinity;
  const hit=offset/(-dot+Math.sqrt(d));
  return hit<=maxStep?hit:Infinity;
}

export function cruiseStep(distance,remainingUnitsPerSecond,dt,arrivalRadius){
  const remaining=Math.max(0,distance-arrivalRadius);
  const step=Math.min(remaining,remainingUnitsPerSecond*dt);
  return {step,arrived:step>=remaining};
}

// Manual throttle sets acceleration; releasing it keeps the current speed.
// A full-power burn takes this many seconds to reach the selected limit.
export function manualCruiseSpeed(current, limit, throttle, dt){
  return Math.min(limit, current + limit * Math.max(0, Math.min(1,throttle)) * dt / 2.5);
}
