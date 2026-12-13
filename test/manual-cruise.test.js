import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { cruiseUnitsPerSecond, KM_PER_UNIT, manualCruiseSpeed, safetyStop, SUN_RADIUS_KM } from "../src/solar-scale.js";

test("manual cruise waits for gas, ramps to the limit, and coasts on release", () => {
  const max=cruiseUnitsPerSecond(10);
  assert.equal(manualCruiseSpeed(0,max,0,1),0);
  assert.equal(manualCruiseSpeed(0,max,1,1.25),max/2);
  assert.equal(manualCruiseSpeed(max/2,max,0,5),max/2);
  assert.equal(manualCruiseSpeed(max/2,max,1,9),max);
  assert.equal(manualCruiseSpeed(max,cruiseUnitsPerSecond(2),0,1),cruiseUnitsPerSecond(2));
});

test("a manual sweep can reach the solar surface but cannot tunnel through", () => {
  const radius=SUN_RADIUS_KM/KM_PER_UNIT+12;
  const sun=new Vector3(), at=new Vector3(radius+800,0,0), inward=new Vector3(-1,0,0);
  const step=cruiseUnitsPerSecond(10)/120;
  assert.ok(step>800);
  assert.ok(Math.abs(safetyStop(at,inward,step,sun,radius)-800)<1e-8);
  assert.equal(safetyStop(at,inward.clone().negate(),step,sun,radius),Infinity);
});

test("the starting side of Brasa leaves a clear initial heading towards the Sun", async () => {
  const { realOrbit, scaledRadius } = await import("../src/solar-scale.js");
  const { sampleOrbit } = await import("../src/orbits.js");
  const center=sampleOrbit(realOrbit("brasa"),0,new Vector3());
  const radius=scaledRadius("brasa");
  const spawn=center.clone().addScaledVector(new Vector3(.23,.36,.91), radius+91);
  const towardsSun=spawn.clone().normalize().negate();
  assert.equal(safetyStop(spawn,towardsSun,spawn.length(),center,radius*1.2),Infinity);
});
