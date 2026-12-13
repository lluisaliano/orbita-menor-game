import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { animateExhaust, brakeNozzles } from "../src/engine-effects.js";
import { buildShip } from "../src/ship.js";

test("braking generates twin front jets and finite dissipating particles, separate from aft thrust",()=>{
  const {exhaust}=buildShip(T), b=exhaust.braking;
  animateExhaust(exhaust,170,0,1,.42,.76);
  assert.equal(exhaust.flame.visible,false);
  assert.ok(b.plumes.visible && b.level>.72);
  for(const [i,jet] of b.jets.entries()){
    assert.equal(jet.origin.x,brakeNozzles[i].x);
    assert.ok(jet.vector.z<-.94);
    assert.ok(jet.surround.position.z<jet.origin.z);
  }
  const pos=b.particles.geometry.attributes.position;
  assert.ok(pos.array.every(Number.isFinite));
  for(let i=0;i<pos.count;i++)assert.ok(pos.getZ(i)<brakeNozzles[i%2].z);
  animateExhaust(exhaust,160,.8,1,.5);
  assert.equal(b.plumes.visible,false);
  assert.ok(exhaust.flame.visible);
});
test("painted hull retains compact pre-existing controls and falls back without a Canvas",()=>{
  const {ship,exhaust}=buildShip(T);
  ship.remove(exhaust.flame,exhaust.sparks,exhaust.braking.plumes);
  const a=new T.Box3().setFromObject(ship);
  assert.ok(a.min.z<-2.8 && a.min.z>-3 && a.max.z<2.6);
  assert.ok(a.min.x>-3 && a.max.x<3);
  assert.equal(ship.children[0].material.map,null);
  let faces=0;
  ship.traverse(o=>{if(o.isMesh)faces+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
  assert.ok(faces<3600);
});
