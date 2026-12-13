import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { SUN_MU,gravityAt,gravityKick,orbitalPeriod } from "../src/gravity.js";
import { planetaryOrbits,sampleOrbit } from "../src/orbits.js";
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);

test("Newtonian gravity is inward and quarters when distance doubles",()=>{
  const bodies=[{center:v(),mu:SUN_MU,minRadius2:10000}];
  const inner=gravityAt(v(200),bodies,v()),outer=gravityAt(v(400),bodies,v());
  assert.ok(inner.x<0&&outer.x<0);
  assert.equal(inner.x,4*outer.x);
  assert.equal(outer.y,0);
  assert.ok(Number.isFinite(gravityAt(v(),bodies,v()).length()));
});

test("orbit periods use the same solar parameter as free-flight gravity",()=>{
  const lanes=planetaryOrbits(Array.from({length:7},(_,i)=>({center:v(2+i,0,3-i)})));
  for(const orbit of lanes){
    assert.equal(orbit.period,orbitalPeriod(orbit.radius));
    const a=sampleOrbit(orbit,0,v());
    assert.ok(a.distanceTo(sampleOrbit(orbit,orbit.period,v()))<1e-8);
  }
  assert.ok(Math.abs(orbitalPeriod(1600)/orbitalPeriod(800)-2**1.5)<1e-12);
});

test("kick-drift-kick keeps an unpowered circular orbit stable for two circuits",()=>{
  const center=v(),r=640;
  const bodies=[{center,mu:SUN_MU,minRadius2:10000}];
  const p=v(r), speed=v(0,0,Math.sqrt(SUN_MU/r)),tmp=v();
  const dt=.20, steps=Math.floor(2*orbitalPeriod(r)/dt);
  for(let i=0;i<steps;i++){
    gravityKick(p,speed,bodies,dt*.5,tmp);
    p.addScaledVector(speed,dt);
    gravityKick(p,speed,bodies,dt*.5,tmp);
    assert.ok(Math.abs(p.length()-r)<.01);
  }
  assert.ok(p.distanceTo(v(r))<4);
});

test("gravity fields superpose: equal bodies cancel between them",()=>{
  const p=v(), bodies=[{center:v(20),mu:1000},{center:v(-20),mu:1000}];
  assert.ok(gravityAt(p,bodies,v()).length()<1e-12);
});
