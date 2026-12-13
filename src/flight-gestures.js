const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function throttleFromSwipe(upward, height) {
  const maxTravel = clamp(height * .15, 58, 112);
  const deadZone = 7;
  return Math.sign(upward) * clamp((Math.abs(upward) - deadZone) / (maxTravel - deadZone), 0, 1);
}

// Assign a side once, on pointerdown. Crossing the middle during a swipe
// must not turn a throttle finger into a steering finger.
export function flightGestures({ turn, onThrottle }) {
  const active = new Map(), owners = new Map();

  function start({ id, type, x, y, width, left = 0 }) {
    const role = type === "touch" && x - left < width / 2 ? "power" : "aim";
    if (owners.has(role) || active.has(id)) return null;
    owners.set(role, id);
    active.set(id, { role, x, y, startY: y, type });
    return role;
  }

  function move({ id, x, y, height }) {
    const tracked = active.get(id);
    if (!tracked) return;
    if (tracked.role === "power") {
      const power = throttleFromSwipe(tracked.startY - y, height);
      onThrottle(power);
    } else {
      const gain = tracked.type === "touch" ? .0072 : .006;
      turn((x - tracked.x) * gain, (y - tracked.y) * gain);
    }
    tracked.x = x;
    tracked.y = y;
  }

  function end(id) {
    const tracked = active.get(id);
    if (!tracked) return;
    owners.delete(tracked.role);
    active.delete(id);
    if (tracked.role === "power") onThrottle(0);
  }

  function reset() {
    active.clear();
    owners.clear();
    onThrottle(0);
  }

  return { start, move, end, reset };
}
