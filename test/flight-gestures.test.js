import { test } from "node:test";
import assert from "node:assert/strict";
import { flightGestures, throttleFromSwipe } from "../src/flight-gestures.js";

test("left swipe has dead zone, signed power and bounded response", () => {
  assert.equal(throttleFromSwipe(6,800),0);
  assert.ok(throttleFromSwipe(35,800)>0);
  assert.ok(throttleFromSwipe(-35,800)<0);
  assert.equal(throttleFromSwipe(300,800),1);
  assert.equal(throttleFromSwipe(-300,800),-1);
});

test("power and steering work simultaneously; crossing sides doesn't switch roles", () => {
  const turns=[], power=[];
  const gestures=flightGestures({turn:(...xy)=>turns.push(xy),onThrottle:n=>power.push(n)});
  const size={width:400,height:800};
  assert.equal(gestures.start({id:1,type:"touch",x:90,y:450,...size}),"power");
  assert.equal(gestures.start({id:2,type:"touch",x:290,y:400,...size}),"aim");
  gestures.move({id:1,x:250,y:310,...size});
  gestures.move({id:2,x:160,y:420,...size});
  assert.equal(power[0],1);
  assert.ok(turns[0][0]<0 && turns[0][1]>0);
  gestures.move({id:1,x:250,y:590,...size});
  assert.equal(power[1],-1);
  gestures.end(1);
  assert.equal(power[2],0);
  gestures.move({id:2,x:130,y:411,...size});
  assert.equal(turns.length,2);
  assert.equal(gestures.start({id:3,type:"touch",x:280,y:400,...size}),null);
  gestures.reset();
  assert.equal(gestures.start({id:3,type:"touch",x:280,y:400,...size}),"aim");
});

test("mouse can steer starting from either half", () => {
  let aimed=false;
  const g=flightGestures({turn:()=>aimed=true,onThrottle:()=>assert.fail()});
  assert.equal(g.start({id:4,type:"mouse",x:20,y:80,width:400}),"aim");
  g.move({id:4,x:70,y:80,height:800});
  assert.equal(aimed,true);
});
