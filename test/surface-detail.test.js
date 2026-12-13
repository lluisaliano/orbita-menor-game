import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as T from "three";
import { makeGroundGeometry } from "../src/surface-detail.js";

test("visual ground uses the same radius as the landing physics",()=>{
  const ro={radius:76,color:"#bf7853",radiusAt:(v)=>76+3*v.y+4*v.z*v.x};
  for(const gpu of [false,true]){
    const g=makeGroundGeometry(T,ro,gpu);
    const p=new T.Vector3(),a=g.getAttribute("position"),n=g.getAttribute("normal");
    for(let i=0;i<a.count;i+=8){
      p.fromBufferAttribute(a,i);const r=p.length();p.normalize();
      assert.ok(Math.abs(r-ro.radiusAt(p))<.00002);
      assert.ok(Number.isFinite(n.getX(i)+n.getY(i)+n.getZ(i)));
    }
  }
});
test("all planetary albedo, bump textures and the star panorama ship with the game",async()=>{
  for(const name of ["brasa","caliza","musgo","escarcha","anillo","marea","umbral"]){
    for(const suffix of [".jpg","-grano.jpg"]){
      const f=await readFile(new URL("../dist/art/"+name+suffix,import.meta.url));
      assert.equal(f.readUInt16BE(0),0xffd8);
    }
  }
  const sky=await readFile(new URL("../dist/art/cielo.jpg",import.meta.url));
  assert.equal(sky.readUInt16BE(0),0xffd8);
});

test("software renderer clips across the near plane rather than dropping the ground",async()=>{
  const {clipNear}=await import("../src/software-renderer.js");
  const vertices=[[90,75,2],[6,9,-.6],[26,130,6]];
  const result=clipNear(vertices,.25);
  assert.equal(result.length,4);
  assert.ok(result.every(v=>Number.isFinite(v[0]+v[1])&&v[2]>=.25));
  assert.equal(result.filter(v=>v[2]===.25).length,2);
  assert.deepEqual(clipNear([[0,1,-1],[2,5,-2],[4,7,-9]],.25),[]);
});
