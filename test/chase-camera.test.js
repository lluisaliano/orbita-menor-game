import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3, PerspectiveCamera } from "three";
import { chaseFrame, followHeading } from "../src/chase-camera.js";

test("the ship stays centered horizontally during turns and terrain corrections",()=>{
  const rig=chaseFrame(),focus=new Vector3(110,-700,50),cam=new PerspectiveCamera(60,1.42,.2,6500);
  for(const [x,y,z] of [[3,5,14],[-4,3,-14],[17,0,.2],[0,16,0],[0,-16,0],[-8,-5,-3]]){
    const from=new Vector3(x,y,z).add(focus);
    rig(cam,focus,from,new Vector3(0,1,0),1.05);cam.updateMatrixWorld();
    const projected=focus.clone().project(cam);
    assert.ok(Math.abs(projected.x)<1e-10);
    assert.ok(Math.abs(projected.y)<.2);
  }
});
test("camera heading turns through 180 degrees without a zero vector",()=>{
  const follow=followHeading(), dir=new Vector3(0,0,1);
  for(let i=0;i<60;i++)assert.ok(Math.abs(follow(dir,.1).length()-1)<1e-10);
  assert.ok(follow(dir,.1).dot(dir)>.99);
});
