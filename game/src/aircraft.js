// aircraft.js — the four Aurora Airways aircraft and the flight model.
// Stats are honest: every number on the hangar card drives the simulation.

export const AIRCRAFT = [
  {
    id: "sparrow", name: "Sparrow STOL", role: "Bush trainer · short-field",
    unlockStars: 0, cruise: 52, maxSpeed: 74, stall: 21, climb: 9.5,
    turn: 1.0, fuel: 100, burn: 0.55, gear: "taildragger", wings: "high",
    body: "#e8eef2", accent: "#e4572e", canopy: "#274b63",
    blurb: "Forgiving, lands on a postage stamp. Where every career starts.",
  },
  {
    id: "albatross", name: "Albatross Seaplane", role: "Sea rescue · water ops",
    unlockStars: 6, cruise: 64, maxSpeed: 92, stall: 26, climb: 11,
    turn: 0.88, fuel: 130, burn: 0.7, gear: "floats", wings: "high",
    body: "#f2f6f8", accent: "#1b7f8e", canopy: "#1d3a4d",
    blurb: "Twin floats, big doors, a winch. Built for harbour rescues.",
  },
  {
    id: "kestrel", name: "Kestrel Racer", role: "Ring racer · aerobatic",
    unlockStars: 14, cruise: 88, maxSpeed: 128, stall: 30, climb: 17,
    turn: 1.35, fuel: 85, burn: 1.05, gear: "retract", wings: "low",
    body: "#20242c", accent: "#f5b301", canopy: "#0f2a3d",
    blurb: "A carbon dart. Rolls like a drill, stalls like a brick.",
  },
  {
    id: "condor", name: "Condor Freighter", role: "Cargo · storm hauler",
    unlockStars: 24, cruise: 76, maxSpeed: 104, stall: 28, climb: 12.5,
    turn: 0.72, fuel: 190, burn: 0.9, gear: "retract", wings: "high",
    body: "#dfe7ec", accent: "#3556a8", canopy: "#22384f",
    blurb: "Twin turboprops and a belly full of mail, medicine and mercy.",
  },
];

export const LIVERIES = [
  { name: "Aurora Dawn", accent: null },        // aircraft default
  { name: "Harbour Teal", accent: "#0e7c86" },
  { name: "Ember Sunset", accent: "#d64533" },
  { name: "Midnight Gold", accent: "#c9920e" },
  { name: "Glacier White", accent: "#7fb3d5" },
  { name: "Juniper Green", accent: "#2e7d4f" },
];

// Fresh flight state for an aircraft, parked or airborne.
export function newFlight(plane, spawn) {
  return {
    plane,
    x: spawn.x, y: spawn.y, z: spawn.z,
    heading: spawn.heading || 0,   // degrees, 0 = north
    pitch: 0, roll: 0,             // degrees
    speed: spawn.speed || 0,       // m/s
    vy: 0, throttle: spawn.throttle ?? 0,
    flaps: 0, gearDown: true, brakes: false,
    fuel: plane.fuel, damage: 0,
    onGround: !!spawn.onGround, stalled: false,
    propAngle: 0, gustPhase: Math.random() * 10,
    touchdown: null, // { vspeed, grade } filled on landing
  };
}

const D2R = Math.PI / 180;
export function headingVector(headingDeg) {
  const r = headingDeg * D2R;
  return { x: Math.sin(r), z: Math.cos(r) };
}

// One physics step. `env` = { windDir, windSpeed, gust, groundH, onRunway }
// `ctl` = { pitch:-1..1, roll:-1..1, yaw:-1..1, throttleDelta, brake }
export function stepFlight(f, ctl, env, dt) {
  const p = f.plane;
  f.throttle = clamp(f.throttle + ctl.throttleDelta * dt * 0.55, 0, 1);
  f.brakes = !!ctl.brake;
  f.propAngle += dt * (4 + f.throttle * 46);

  const airspeed = Math.max(0, f.speed);
  const authority = clamp(airspeed / (p.stall * 1.7), 0, 1.15);

  // Attitude: direct but damped, with a gentle return to wings-level.
  const targetRoll = ctl.roll * 62 * authority;
  f.roll += (targetRoll - f.roll) * Math.min(1, dt * 3.2);
  if (!ctl.roll) f.roll *= Math.max(0, 1 - dt * 0.55);
  const pitchRate = ctl.pitch * 34 * authority;
  f.pitch = clamp(f.pitch + pitchRate * dt, -38, 34);
  if (!ctl.pitch && !f.onGround) f.pitch *= Math.max(0, 1 - dt * 0.35);

  // Coordinated turn from bank, plus rudder yaw (strong on the ground).
  const turnRate = Math.tan(f.roll * D2R) * 9.81 / Math.max(18, airspeed) / D2R;
  f.heading = norm360(f.heading + (turnRate * p.turn + ctl.yaw * (f.onGround ? 26 : 7)) * dt);

  // Thrust / drag / gravity along the flight path.
  const flapDrag = f.flaps * 0.16, gearDrag = f.gearDown ? 0.07 : 0;
  const thrust = f.throttle * (p.maxSpeed * 0.30) * (f.fuel > 0 ? 1 : 0);
  const drag = (0.0062 + flapDrag * 0.02 + gearDrag * 0.02) * airspeed * airspeed * 0.14
             + airspeed * 0.028;
  const gravity = Math.sin(f.pitch * D2R) * 9.81;
  let accel = thrust - drag - gravity;
  if (f.onGround) {
    accel -= f.brakes ? 7.5 : 0.55;                 // rolling resistance / brakes
    if (f.throttle < 0.08 && airspeed < 0.4) accel = Math.max(accel, -airspeed / dt);
  }
  f.speed = clamp(f.speed + accel * dt, 0, p.maxSpeed * 1.22);

  // Stall: below stall speed (flaps lower it) the nose drops and lift fades.
  const stallSpeed = p.stall * (1 - f.flaps * 0.13);
  f.stalled = !f.onGround && airspeed < stallSpeed && airspeed > 2;
  if (f.stalled) f.pitch = Math.max(-26, f.pitch - dt * 22);

  // Vertical speed from pitch and lift, capped by the climb stat.
  let climb = Math.sin(f.pitch * D2R) * airspeed;
  climb = clamp(climb, -34, p.climb * (0.35 + f.throttle * 0.85));
  if (f.stalled) climb -= (stallSpeed - airspeed) * 0.55;
  if (f.onGround) climb = 0;
  f.vy += (climb - f.vy) * Math.min(1, dt * 2.4);

  // Gusts shove the airframe around; storms make it honest work.
  f.gustPhase += dt;
  const gust = env.gust * Math.sin(f.gustPhase * 1.7) * Math.sin(f.gustPhase * 0.63);
  if (!f.onGround) {
    f.roll += gust * dt * 7;
    f.vy += gust * dt * 3.2;
  }

  // Integrate position, with wind drift.
  const hv = headingVector(f.heading);
  const wv = headingVector(env.windDir);
  f.x += (hv.x * f.speed + wv.x * env.windSpeed) * dt;
  f.z += (hv.z * f.speed + wv.z * env.windSpeed) * dt;
  f.y += f.vy * dt;

  // Fuel burn scales with throttle.
  if (f.throttle > 0.02 && f.fuel > 0) f.fuel = Math.max(0, f.fuel - p.burn * f.throttle * dt);

  // Ground contact: landing, rolling, or a very bad day.
  const groundH = env.groundH;
  const gearH = f.gearDown || p.gear === "floats" ? 2.2 : 0.8;
  if (f.y <= groundH + gearH) {
    const wasAirborne = !f.onGround;
    const sink = -f.vy;
    f.y = groundH + gearH;
    if (wasAirborne && f.speed > 4) {
      f.touchdown = gradeTouchdown(sink, f.roll, env.onRunway, f.gearDown);
      if (f.touchdown.grade === "CRASH") f.damage = Math.min(100, f.damage + 65);
      else if (f.touchdown.grade === "HARD") f.damage = Math.min(100, f.damage + 22);
      else if (f.touchdown.grade === "FIRM") f.damage = Math.min(100, f.damage + 6);
    }
    f.onGround = true;
    f.vy = 0;
    f.pitch *= Math.max(0, 1 - dt * 6);
    f.roll *= Math.max(0, 1 - dt * 6);
    // Rough ground (not a runway, not water for floats) chews the airframe.
    if (f.speed > 16 && !env.onRunway && !(p.gear === "floats" && groundH <= 0.5)) {
      f.damage = Math.min(100, f.damage + dt * 9);
    }
  } else if (f.y > groundH + gearH + 1.5) {
    f.onGround = false;
  }
  return f;
}

// Touchdown grading shared by the HUD banner and mission scoring.
export function gradeTouchdown(sink, roll, onRunway, gearDown) {
  if (!gearDown && sink > 2.5) return { grade: "CRASH", points: 0, sink };
  if (sink > 7.5 || Math.abs(roll) > 24) return { grade: "CRASH", points: 0, sink };
  if (sink > 4.2) return { grade: "HARD", points: 25, sink };
  if (sink > 2.4) return { grade: "FIRM", points: 55, sink };
  if (sink > 1.1) return { grade: onRunway ? "SMOOTH" : "FIRM", points: onRunway ? 85 : 55, sink };
  return { grade: onRunway ? "GREASED" : "SMOOTH", points: onRunway ? 100 : 80, sink };
}

// Knots for display: the sim works in m/s, pilots think in knots.
export function knots(ms) { return ms * 1.944; }

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function norm360(d) { return ((d % 360) + 360) % 360; }
export function angleDiff(a, b) {
  let d = norm360(a - b);
  return d > 180 ? d - 360 : d;
}
