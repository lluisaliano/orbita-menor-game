import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { planetaryOrbits,sampleOrbit } from "../src/orbits.js";
const pos=()=>new Vector3();
const example={radius:1000,eccentricity:.12,axis:.3,inclination:.13,period:800,phase:0};
test("planets orbit one solar focus, reaching the expected minimum and maximum radius",()=>{
  assert.ok(Math.abs(sampleOrbit(example,0,pos()).length()-880)<1e-10);
  assert.ok(Math.abs(sampleOrbit(example,400,pos()).length()-1120)<1e-10);
  assert.ok(sampleOrbit(example,800,pos()).distanceTo(sampleOrbit(example,0,pos()))<1e-10);
});
test("matching the planet's orbital velocity avoids drift to first order",()=>{
  const delta=1/120,v=pos(),p=sampleOrbit(example,234,pos(),v);
  const projected=p.addScaledVector(v,delta),actual=sampleOrbit(example,234+delta,pos());
  assert.ok(projected.distanceTo(actual)<1e-4);
  assert.ok(v.length()>5&&v.length()<12);
});
test("sampled orbital lanes do not overlap at planet surface scale",()=>{
  const lanes=planetaryOrbits(Array.from({length:7},(_,i)=>({center:new Vector3(3+i,0,3-i)})));
  for(let i=1;i<lanes.length;i++){
    const prev=lanes[i-1],next=lanes[i];
    assert.ok(next.radius*(1-next.eccentricity)-prev.radius*(1+prev.eccentricity)>120);
  }
  assert.ok(lanes.at(-1).radius>2100);
});
