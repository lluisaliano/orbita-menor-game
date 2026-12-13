import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Vector3 } from "three";
import { createFlightPhysics, loadFlightPhysics } from "../src/flight-physics.js";
import { gravityAt, gravityKick, SUN_MU } from "../src/gravity.js";

const compiled = await WebAssembly.compile(await readFile(new URL("../dist/flight.wasm", import.meta.url)));

const v = (...values) => new Vector3(...values);
const near = (a, b, tol = 1e-10) => assert.ok(a.distanceTo(b) < tol, `${a.toArray()} did not match ${b.toArray()}`);
const solarSystem = () => [
  { center: v(410, 20, -40), previousCenter: v(411, 20, -38), mu: 4000, minRadius2: 100 },
  { center: v(-180, 39, 130), previousCenter: v(-179, 38, 130), mu: 2230, minRadius2: 90 },
  { center: v(), mu: SUN_MU, minRadius2: 105 ** 2 },
];

test("Wasm uses previous and current moving body centers, bounded under the surface", async () => {
  const bodies = solarSystem();
  const api = createFlightPhysics(bodies, v(), (await WebAssembly.instantiate(compiled)).exports);
  assert.equal(api.mode, "wasm");
  api.prepare();
  for (const point of [v(), bodies[0].center, v(409, 19, -40), v(-840, 240, 450)]) {
    near(api.gravityAt(point, v()), gravityAt(point, bodies, v()));
    near(api.gravityAt(point, v(), true), gravityAt(point, bodies, v(), true));
  }
  assert.ok(api.gravityAt(v(440, 20, -40), v()).distanceTo(api.gravityAt(v(440, 20, -40), v(), true)) > 1e-5);
});

test("old Wasm and fetch failure use the same numerical fallback", async () => {
  const bodies = solarSystem();
  const missingExports = createFlightPhysics(bodies, v(), { step() {} });
  const missingFetch = await loadFlightPhysics(bodies, v(), "data:application/wasm;base64,ZmFrZQ==");
  assert.equal(missingExports.mode, "js");
  assert.equal(missingFetch.mode, "js");
  for (const api of [missingExports, missingFetch]) {
    api.prepare();
    near(api.gravityAt(v(30, 7, 90), v()), gravityAt(v(30, 7, 90), bodies, v()));
  }
});

test("Wasm agrees with JS and original flight math through braking, thrust and moving frames", async () => {
  const bodies = solarSystem();
  const scratch = v();
  const js = createFlightPhysics(bodies, v());
  const wasm = createFlightPhysics(bodies, v(), (await WebAssembly.instantiate(compiled)).exports);
  const a = { p: v(349, 34, 45), velocity: v(70, 50, -40) };
  const b = { p: a.p.clone(), velocity: a.velocity.clone() };
  const original = { p: a.p.clone(), velocity: a.velocity.clone() };
  const dt = 1 / 120;
  for (let i = 0; i < 1800; ++i) {
    for (const body of bodies.slice(0, 2)) {
      body.previousCenter.copy(body.center);
      body.center.addScaledVector(v(.13, -.025, .09), i % 2 ? 1 : -2);
    }
    const accel = i % 6 < 3 ? v(23, 12, 45) : v();
    const relative = i % 7 < 5 ? v(8, -7, 4) : undefined;
    const damp = i % 5 < 3 ? 1 : Math.exp(-3.7 * dt);
    const cap = i % 10 < 7 ? 35 : 650;
    wasm.prepare();
    js.integrate(a.p, a.velocity, accel, dt, damp, cap, relative);
    wasm.integrate(b.p, b.velocity, accel, dt, damp, cap, relative);

    gravityKick(original.p, original.velocity, bodies, dt * .5, scratch, true);
    if (relative) original.velocity.sub(relative);
    original.velocity.addScaledVector(accel, dt).multiplyScalar(damp).clampLength(0, cap);
    original.p.addScaledVector(original.velocity, dt);
    if (relative) {
      original.velocity.add(relative);
      original.p.addScaledVector(relative, dt);
    }
    gravityKick(original.p, original.velocity, bodies, dt * .5, scratch);
    near(b.p, a.p);
    near(b.velocity, a.velocity);
    near(b.p, original.p);
    near(b.velocity, original.velocity);
  }
});

test("memory is enlarged for a future larger system and views remain in sync", async () => {
  const bodies = Array.from({ length: 1040 }, (_, i) => ({ center: v(i + 1, 0, 0), mu: .25 }));
  const { exports } = await WebAssembly.instantiate(compiled);
  const initialBytes = exports.memory.buffer.byteLength;
  const api = createFlightPhysics(bodies, v(), exports);
  assert.equal(api.mode, "wasm");
  assert.ok(exports.memory.buffer.byteLength > initialBytes);
  api.prepare();
  near(api.gravityAt(v(-20, 1, 0), v()), gravityAt(v(-20, 1, 0), bodies, v()));
});

test("C++ module exports its heap offset and requires no runtime imports", async () => {
  assert.deepEqual(WebAssembly.Module.imports(compiled), []);
  const { exports } = await WebAssembly.instantiate(compiled);
  assert.ok(exports.__heap_base.value > 0 && exports.__heap_base.value % 8 === 0);
});
