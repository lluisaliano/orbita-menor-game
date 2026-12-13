import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { animateExhaust, exhaustTint } from "../src/engine-effects.js";
import { buildShip } from "../src/ship.js";
import { animateAstronaut, buildAstronaut } from "../src/astronaut.js";

test("exhaust ramps smoothly through amber, cyan and violet",()=>{
  const col=new T.Color();
  assert.equal(exhaustTint(0,col).getHexString(),"ffd086");
  assert.equal(exhaustTint(132.6,col).getHexString(),"54e0ef");
  assert.equal(exhaustTint(260,col).getHexString(),"a994ff");
  assert.equal(exhaustTint(999,col).getHexString(),"a994ff");
});

test("thrust lengthens the plume, varies nozzle tint and releases cleanly",()=>{
  const {exhaust:engine}=buildShip(T);
  animateExhaust(engine,30,0,1,.25);assert.equal(engine.flame.visible,false);
  animateExhaust(engine,30,.4,1,.25);
  const low=engine.flame.scale.z,color=engine.engine.color.getHexString();
  animateExhaust(engine,220,1,1,.25);
  assert.ok(engine.flame.scale.z>low && engine.flame.visible && engine.sparks.visible);
  assert.notEqual(engine.engine.color.getHexString(),color);
  assert.ok([...engine.sparks.geometry.attributes.position.array].every(Number.isFinite));
  animateExhaust(engine,220,0,1,.25);assert.equal(engine.flame.visible,false);
});

test("suit and its animated limbs are independent in surface and cave",()=>{
  const a=buildAstronaut(T), b=buildAstronaut(T);
  const ext=new T.Box3().setFromObject(a);
  assert.ok(ext.max.y>2.2 && ext.min.y>-.13 && ext.min.y<.13);
  animateAstronaut(a,.16,1);
  assert.notEqual(a.userData.expeditionRig.legs[0].thigh.rotation.x,b.userData.expeditionRig.legs[0].thigh.rotation.x);
});
