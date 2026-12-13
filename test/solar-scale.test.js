import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { sampleOrbit } from "../src/orbits.js";
import {
  AU_KM,KM_PER_UNIT,LIGHT_KM_S,SUN_RADIUS_KM,realOrbit,scaledRadius,
  kmDistance,lightMultiplier,cruiseUnitsPerSecond,cruiseETA,safetyStop,cruiseStep,
} from "../src/solar-scale.js";

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);

test("geometry shares a single real scale for planet sizes and orbital axes",()=>{
  assert.equal(kmDistance(scaledRadius("musgo")),6371);
  assert.equal(kmDistance(scaledRadius("anillo")),58232);
  assert.equal(SUN_RADIUS_KM/KM_PER_UNIT,34785);
  assert.ok(Math.abs(kmDistance(realOrbit("musgo").radius)/AU_KM-1)<.0001);
  assert.equal(kmDistance(realOrbit("umbral").radius),4515e6);
  assert.equal(realOrbit("brasa").period,88*86400);
  const a=sampleOrbit(realOrbit("brasa"),0,v()),b=sampleOrbit(realOrbit("caliza"),0,v());
  assert.ok(kmDistance(a.distanceTo(b))>60e6);
});

test("distance travelled is the selected light multiple, not a HUD-only value",()=>{
  for(let factor=1;factor<=10;factor++){
    const c=cruiseUnitsPerSecond(factor);
    const dt=1/120;
    let distance=0;
    for(let i=0;i<120;i++)distance+=cruiseStep(1e9,c,dt,100).step;
    assert.ok(Math.abs(kmDistance(distance)-LIGHT_KM_S*factor)<1e-7);
  }
  assert.equal(lightMultiplier("100"),10);
  assert.equal(lightMultiplier("-1"),1);
  assert.equal(lightMultiplier("x"),1);
});

test("safe cruise arrival does not overshoot and can be timed from distance",()=>{
  const speed=cruiseUnitsPerSecond(10);
  assert.deepEqual(cruiseStep(130,speed,1/120,100),{step:30,arrived:true});
  assert.equal(cruiseETA(speed*12,10),12);
  assert.equal(cruiseETA(speed*12,1),120);
});

test("a high-speed segment cannot tunnel through a planet or the star",()=>{
  assert.equal(safetyStop(v(-220,0,0),v(1,0,0),1000,v(),45),175);
  assert.equal(safetyStop(v(-220,46,0),v(1,0,0),1000,v(),45),Infinity);
  assert.equal(safetyStop(v(-220,0,0),v(1,0,0),100,v(),45),Infinity);
  assert.equal(safetyStop(v(-25,0,0),v(1,0,0),1000,v(),45),0);
  assert.equal(safetyStop(v(-25,0,0),v(-1,0,0),1000,v(),45),Infinity);
});
