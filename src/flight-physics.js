import { gravityAt, gravityKick } from "./gravity.js";

const STATE_VALUES = 6;
const BODY_START = 9;
const BODY_WIDTH = 8;
const PAGE_BYTES = 65536;

export function integrateFlightJs(position, velocity, accel, bodies, dt, damp, cap, reference, scratch) {
  gravityKick(position, velocity, bodies, dt * .5, scratch, true);
  if (reference) velocity.sub(reference);
  const vx = damp * (velocity.x + accel.x * dt);
  const vy = damp * (velocity.y + accel.y * dt);
  const vz = damp * (velocity.z + accel.z * dt);
  const factor = Math.min(1, cap / Math.max(.0001, Math.sqrt(vx * vx + (vy * vy + vz * vz))));
  velocity.set(vx * factor, vy * factor, vz * factor);
  position.addScaledVector(velocity, dt);
  if (reference) {
    velocity.add(reference);
    position.addScaledVector(reference, dt);
  }
  gravityKick(position, velocity, bodies, dt * .5, scratch);
}

export function createFlightPhysics(bodies, scratch, exports) {
  let view, step, field, offset;
  if (exports && typeof exports.flight === "function" && typeof exports.gravity_at === "function" &&
      typeof WebAssembly !== "undefined" && exports.memory instanceof WebAssembly.Memory &&
      exports.__heap_base instanceof WebAssembly.Global) {
    offset = exports.__heap_base.value;
    const slots = BODY_START + BODY_WIDTH * bodies.length;
    const bytes = offset + 8 * slots;
    try {
      if (bytes > exports.memory.buffer.byteLength) {
        exports.memory.grow(Math.ceil((bytes - exports.memory.buffer.byteLength) / PAGE_BYTES));
      }
      view = new Float64Array(exports.memory.buffer, offset, slots);
      step = exports.flight;
      field = exports.gravity_at;
    } catch { /* The numerical fallback needs no WebAssembly memory. */ }
  }

  return {
    mode: view ? "wasm" : "js",
    // Call once after orbits advance; reuse both positions for autoland and both kicks.
    prepare() {
      if (!view) return;
      let i = BODY_START;
      for (const body of bodies) {
        const c = body.center;
        const p = body.previousCenter ?? c;
        view[i++] = p.x;
        view[i++] = p.y;
        view[i++] = p.z;
        view[i++] = c.x;
        view[i++] = c.y;
        view[i++] = c.z;
        view[i++] = body.mu;
        view[i++] = body.minRadius2 ?? 1;
      }
    },
    gravityAt(position, target, previous = false) {
      if (!field) return gravityAt(position, bodies, target, previous);
      field(offset, position.x, position.y, position.z, bodies.length, Number(previous));
      return target.fromArray(view, STATE_VALUES);
    },
    integrate(position, velocity, accel, dt, damp, cap, reference) {
      if (!step) return integrateFlightJs(position, velocity, accel, bodies, dt, damp, cap, reference, scratch);
      position.toArray(view);
      velocity.toArray(view, 3);
      step(offset, dt, accel.x, accel.y, accel.z, damp, cap, bodies.length, Number(Boolean(reference)),
        reference?.x ?? 0, reference?.y ?? 0, reference?.z ?? 0);
      position.fromArray(view);
      velocity.fromArray(view, 3);
    },
  };
}

export async function loadFlightPhysics(bodies, scratch, url = "./flight.wasm") {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Missing Wasm");
    const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
    return createFlightPhysics(bodies, scratch, instance.exports);
  } catch {
    return createFlightPhysics(bodies, scratch);
  }
}
