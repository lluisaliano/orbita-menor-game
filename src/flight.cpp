// Standalone wasm32 flight kernel. JS owns a packed buffer in linear memory:
// position xyz, velocity xyz, gravity output xyz, then eight doubles per body
// (previous xyz, current xyz, gravitational parameter, minimum radius²).
namespace {
struct Vec3 {
    double x, y, z;

    Vec3& operator+=(Vec3 v) { x += v.x; y += v.y; z += v.z; return *this; }
    Vec3 operator-(Vec3 v) const { return {x - v.x, y - v.y, z - v.z}; }
    Vec3 operator*(double k) const { return {x * k, y * k, z * k}; }
};

Vec3 read(const double* p) { return {p[0], p[1], p[2]}; }
void write(double* p, Vec3 v) { p[0] = v.x; p[1] = v.y; p[2] = v.z; }

Vec3 gravity(Vec3 position, const double* body, unsigned count, bool previous) {
    Vec3 sum{};
    for (unsigned i = 0; i < count; ++i, body += 8) {
        const auto d = read(body + (previous ? 0 : 3)) - position;
        const double squared = (d.x*d.x + d.y*d.y) + d.z*d.z;
        const double r2 = squared < body[7] ? body[7] : squared;
        sum += d * (body[6] / (r2 * __builtin_sqrt(r2)));
    }
    return sum;
}
}

extern "C" void gravity_at(double* data, double x, double y, double z,
                           unsigned count, unsigned previous) {
    write(data + 6, gravity({x, y, z}, data + 9, count, previous != 0));
}

extern "C" void flight(double* data, double dt, double ax, double ay, double az,
                       double damp, double cap, unsigned count, unsigned relative,
                       double rx, double ry, double rz) {
    auto p = read(data);
    auto v = read(data + 3);
    const auto* bodies = data + 9;
    const Vec3 reference{rx, ry, rz};
    // Kick–drift–kick uses body positions at the start and end of the step.
    v += gravity(p, bodies, count, true) * (dt * .5);
    if (relative) v = v - reference;
    v += Vec3{ax, ay, az} * dt;
    v = v * damp;
    const double speed = __builtin_sqrt(v.x*v.x + (v.y*v.y + v.z*v.z));
    const double limit = cap / (speed < .0001 ? .0001 : speed);
    if (limit < 1) v = v * limit;
    p += v * dt;
    if (relative) {
        v += reference;
        p += reference * dt;
    }
    v += gravity(p, bodies, count, false) * (dt * .5);
    write(data, p);
    write(data + 3, v);
}
