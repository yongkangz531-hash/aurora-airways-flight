// main.js — AURORA AIRWAYS game loop and state machine.
// 14 missions · 12 islands · 4 aircraft · cockpit+chase · career, logbook
// and 24 achievements. Demo scenes for screenshots: ?demo=cover|cockpit|
// career|night (deterministic, autopilot-flown, never saved to career).

import { ISLANDS, buildDecor, terrainHeight, onRunway, nearestIsland } from "./world.js";
import { AIRCRAFT, LIVERIES, newFlight, stepFlight, clamp, norm360, angleDiff } from "./aircraft.js";
import { MISSIONS, buildObjectives, starGrade, ACHIEVEMENTS } from "./missions.js";
import { loadCareer, saveCareer, recordMission, visitIsland } from "./career.js";
import { Camera, SKIES, drawSky, drawTerrain, drawRunways, drawDecor, drawObjective,
         drawChasePlane, drawTrafficPlane, drawRain, drawVignette } from "./render.js";
import { drawCockpit, drawPlacard } from "./cockpit.js";
import { drawHud, drawHome, drawCareer, drawBriefing, drawResults, drawHelp, drawPause } from "./hud.js";
import { initInput, readControls, consumePressed, consumeClick, keys } from "./input.js";
import { initAudio, updateAudio, chime, click, shutter, thump, fanfare, warning } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
initInput(canvas);
canvas.addEventListener("mousedown", () => initAudio());
window.addEventListener("keydown", () => initAudio(), { once: true });

const params = new URLSearchParams(location.search);
const demo = params.get("demo");

const g = {
  state: "home", // home | career | briefing | flying | paused | results
  help: false,
  t: 0,
  career: loadCareer(),
  decor: buildDecor(),
  camera: new Camera(),
  cameraMode: "chase",
  mission: null, objectives: [], objIndex: 0, objective: null,
  flight: null, score: 0, missionTime: 0, ringsHit: 0, dropsHit: 0,
  formationHold: 0, leader: null, particles: [],
  windDir: 240, windSpeed: 3, gust: 0.15, timeOfDay: "day", rain: 0,
  message: "", messageT: 0, result: null, freeFlight: false,
  ui: { missionIndex: 0, missionCards: [], planeCards: [], buttons: [] },
  selectedPlane() {
    return AIRCRAFT.find((p) => p.id === this.career.aircraft) || AIRCRAFT[0];
  },
  liveryAccent(plane) {
    return LIVERIES[this.career.livery].accent || plane.accent;
  },
};

// ------------------------------------------------------------ mission setup
function startMission(mission, opts = {}) {
  g.mission = mission;
  g.freeFlight = !mission;
  g.objectives = mission ? buildObjectives(mission) : [];
  g.objIndex = 0;
  g.objective = g.objectives[0] || null;
  g.score = 0; g.missionTime = 0; g.ringsHit = 0; g.dropsHit = 0;
  g.formationHold = 0; g.particles = [];
  g.timeOfDay = opts.timeOfDay || (mission ? mission.time : "day");
  g.windSpeed = mission ? mission.wind : 3;
  g.gust = mission ? mission.gust : 0.15;
  g.windDir = norm360(230 + (mission ? MISSIONS.indexOf(mission) * 17 : 0));
  g.rain = mission && mission.id === "m12" ? 0.9 : 0;

  const plane = g.selectedPlane();
  const from = ISLANDS[mission ? mission.from : 0];
  const target = g.objective || { x: from.x + 1500, z: from.z + 1500 };
  // Spawn airborne, upwind of home, already pointing at the first objective.
  const spawnAlt = Math.max(300, from.peak + 190);
  const heading = norm360(Math.atan2(target.x - from.x, target.z - from.z) * 57.2958);
  const back = 1500;
  const sx = from.x - Math.sin(heading * Math.PI / 180) * back;
  const sz = from.z - Math.cos(heading * Math.PI / 180) * back;
  g.flight = newFlight(plane, {
    x: sx, y: spawnAlt, z: sz, heading,
    speed: plane.cruise * 0.92, throttle: 0.72,
  });
  g.flight.gearDown = false;
  if (mission && mission.type === "formation") {
    g.leader = { angle: 0, cx: from.x, cz: from.z, r: 1500, alt: 340, speed: 0.028 };
  } else g.leader = null;
  g.cameraMode = opts.camera || "chase";
  g.state = "flying";
  g.message = mission ? `${mission.name} — ${g.objective.label}` : "Free flight — T changes time of day";
  g.messageT = 4;
  visitIsland(g.career, from.id);
}

function finishMission(success, reason) {
  const m = g.mission;
  const maxScore = Math.max(1, g.objectives.length * 100 + 200);
  let frac = clamp(g.score / maxScore, 0, 1);
  if (success && m) {
    const timeBonus = clamp(1 - g.missionTime / (m.par * 1.6), 0, 1);
    frac = clamp(frac * 0.82 + timeBonus * 0.28, 0, 1);
  }
  if (!success) frac = Math.min(frac, 0.3);
  const { grade, stars } = starGrade(frac);
  let newAchievements = [];
  if (m && !demo) {
    const before = new Set(ACHIEVEMENTS.filter(([, , t]) => t(g.career)).map(([n]) => n));
    recordMission(g.career, m, grade, stars, g.score);
    newAchievements = ACHIEVEMENTS
      .filter(([n, , t]) => t(g.career) && !before.has(n)).map(([n]) => n);
  }
  g.result = {
    title: success ? "MISSION COMPLETE" : "MISSION FAILED",
    grade, stars,
    lines: [
      reason,
      `Score ${g.score} · Time ${Math.floor(g.missionTime / 60)}:${String(Math.floor(g.missionTime % 60)).padStart(2, "0")}` +
        (m ? ` · Par ${Math.floor(m.par / 60)}:${String(m.par % 60).padStart(2, "0")}` : ""),
      `Career ★ ${g.career.totalStars}/42 · Islands ${g.career.visited.length}/12`,
    ],
    newAchievements,
  };
  g.state = "results";
  fanfare(grade);
}

// ------------------------------------------------------------- objective logic
function completeObjective(points, message) {
  g.score += points;
  g.message = message;
  g.messageT = 3.4;
  chime();
  g.objIndex += 1;
  g.objective = g.objectives[g.objIndex] || null;
  if (!g.objective) finishMission(true, "Every objective complete. The archipelago salutes you.");
  else g.message += `  →  ${g.objective.label}`;
}

function updateObjectives(dt, actionPressed) {
  const f = g.flight, obj = g.objective;
  if (!obj || g.state !== "flying") return;
  const dx = obj.x - f.x, dz = obj.z - f.z;
  const dist2d = Math.hypot(dx, dz);
  const dist3d = Math.hypot(dx, dz, (obj.y || 0) - f.y);

  if (obj.kind === "ring") {
    if (dist3d < (obj.r || 62)) {
      // Centre bonus: dead-centre passes pay double.
      const centre = 1 - dist3d / (obj.r || 62);
      const pts = 60 + Math.round(centre * 60);
      g.ringsHit += 1;
      if (!demo) { g.career.rings += 1; saveCareer(g.career); }
      burst(f.x, f.y, f.z, "#f5b301", 26);
      completeObjective(pts, centre > 0.72 ? `🎯 Dead centre! +${pts}` : `◎ Ring! +${pts}`);
    }
  } else if (obj.kind === "photo") {
    if (actionPressed) {
      shutter();
      if (dist2d < (obj.r || 420) && f.y < 620) {
        burst(f.x, f.y - 4, f.z, "#ffffff", 12);
        completeObjective(100, "📸 Perfect frame! +100");
      } else {
        g.message = "📸 Too far from the subject — get closer";
        g.messageT = 2.4;
      }
    }
  } else if (obj.kind === "drop" || obj.kind === "fire") {
    if (actionPressed) {
      dropPayload(obj);
      if (dist2d < (obj.r || 150)) {
        g.dropsHit += 1;
        if (!demo) { g.career.drops += 1; saveCareer(g.career); }
        completeObjective(110, obj.kind === "fire" ? "💧 Direct hit on the fireline! +110" : "📦 Crate on target! +110");
      } else {
        g.score = Math.max(0, g.score - 15);
        g.message = "Missed the drop zone (−15) — line up and try again";
        g.messageT = 2.6;
        warning();
      }
    }
  } else if (obj.kind === "rescue") {
    if (dist2d < (obj.r || 170) && f.y < 95 && f.speed < 46) {
      burst(obj.x, 8, obj.z, "#ff7b1c", 30);
      completeObjective(130, "🛟 Survivors aboard! Now bring them home gently.");
    } else if (dist2d < 420 && f.y >= 95) {
      g.message = "Get lower — below 300 ft over the raft";
      g.messageT = 0.6;
    }
  } else if (obj.kind === "formation" && g.leader) {
    const lp = leaderPos();
    const d = Math.hypot(lp.x - f.x, lp.z - f.z, lp.y - f.y);
    if (d < (obj.r || 130)) {
      g.formationHold += dt;
      g.score += Math.round(dt * 4);
      if (g.formationHold >= (g.mission.hold || 45)) {
        completeObjective(120, "🛩 Formation held like a parade! +120");
      }
    } else {
      g.formationHold = Math.max(0, g.formationHold - dt * 0.5);
    }
    obj.x = lp.x; obj.z = lp.z; obj.y = lp.y;
  } else if (obj.kind === "land") {
    if (f.touchdown && f.onGround) {
      const td = f.touchdown;
      f.touchdown = null;
      const targetIsl = ISLANDS[obj.isl];
      const strip = onRunway(f.x, f.z);
      if (td.grade === "CRASH") {
        thump(true);
        finishMission(false, "The airframe did not survive that arrival.");
        return;
      }
      if (strip && strip.isl.id === targetIsl.id) {
        if (!demo) {
          g.career.landings += 1;
          if (td.grade === "GREASED") g.career.greased += 1;
          visitIsland(g.career, targetIsl.id);
          saveCareer(g.career);
        }
        thump(td.grade === "HARD");
        completeObjective(td.points + 40,
          `🛬 ${td.grade} touchdown at ${targetIsl.name}! +${td.points + 40}`);
      } else {
        g.message = `Down safely, but that is not ${targetIsl.name}'s runway — take off again`;
        g.messageT = 3.4;
        thump(false);
      }
    }
  }
  // Visiting islands by overflight fills the logbook.
  const near = nearestIsland(f.x, f.z);
  if (Math.hypot(f.x - near.x, f.z - near.z) < near.radius && !demo) {
    if (visitIsland(g.career, near.id)) {
      g.message = `🗺 Logbook: ${near.name} visited (${g.career.visited.length}/12)`;
      g.messageT = 3;
    }
  }
}

function leaderPos() {
  const L = g.leader;
  return {
    x: L.cx + Math.cos(L.angle) * L.r,
    z: L.cz + Math.sin(L.angle) * L.r,
    y: L.alt + Math.sin(L.angle * 3) * 26,
    heading: norm360(Math.atan2(-Math.sin(L.angle), Math.cos(L.angle)) * 57.2958 + 90),
  };
}

function burst(x, y, z, color, n) {
  for (let i = 0; i < n; i++) {
    g.particles.push({
      x, y, z, color, life: 0.9 + Math.random() * 0.6,
      vx: (Math.random() - 0.5) * 34, vy: (Math.random() - 0.3) * 26, vz: (Math.random() - 0.5) * 34,
    });
  }
}
function dropPayload(obj) {
  for (let i = 0; i < 16; i++) {
    g.particles.push({
      x: g.flight.x, y: g.flight.y - 3, z: g.flight.z,
      color: obj.kind === "fire" ? "#7fd4ff" : "#d9a679",
      life: 2.2, vx: (Math.random() - 0.5) * 6, vy: -4 - i * 0.7, vz: (Math.random() - 0.5) * 6,
      gravity: 9.8,
    });
  }
}

// ------------------------------------------------------------------ autopilot
// Gentle demo autopilot: banks toward the objective, holds altitude.
// Used only by ?demo= scenes so screenshots show real flight.
function autopilotControls(dt) {
  const f = g.flight;
  const obj = g.objective || { x: f.x + 2000, z: f.z, y: 340 };
  const bearing = norm360(Math.atan2(obj.x - f.x, obj.z - f.z) * 57.2958);
  const err = angleDiff(bearing, f.heading);
  const targetAlt = obj.kind === "land" ? 190 : (obj.y || 340);
  return {
    pitch: clamp((targetAlt - f.y) / 90, -0.55, 0.55),
    roll: clamp(err / 38, -0.85, 0.85),
    yaw: 0,
    throttleDelta: f.speed < f.plane.cruise ? 0.6 : -0.2,
    brake: false,
  };
}

// --------------------------------------------------------------------- update
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  g.t += dt;
  if (g.messageT > 0) g.messageT -= dt;

  const pressed = consumePressed();
  const clickPos = consumeClick();
  handleUi(pressed, clickPos);

  if (g.state === "flying" && !g.help && demo) {
    // Demo scenes hold a composed pose; only the clock (beams, strobes,
    // rain, ring dashes) animates, so screenshots are deterministic.
    g.flight.propAngle += dt * 30;
  } else if (g.state === "flying" && !g.help) {
    const f = g.flight;
    const ctl = readControls();
    if (!demo) {
      if (pressed.has("g")) { f.gearDown = !f.gearDown; click(); }
      if (pressed.has("f")) { f.flaps = (f.flaps + 0.5) % 1.5; if (f.flaps > 1) f.flaps = 0; click(); }
      if (pressed.has("c")) { g.cameraMode = g.cameraMode === "chase" ? "cockpit" : "chase"; click(); }
      if (pressed.has("t") && g.freeFlight) {
        const order = ["day", "dusk", "night"];
        g.timeOfDay = order[(order.indexOf(g.timeOfDay) + 1) % 3];
      }
      if (pressed.has("r") && g.mission) startMission(g.mission);
    }
    const groundH = Math.max(0, terrainHeight(f.x, f.z));
    const strip = onRunway(f.x, f.z);
    const wasGround = f.onGround;
    stepFlight(f, ctl, {
      windDir: g.windDir, windSpeed: g.windSpeed, gust: g.gust,
      groundH, onRunway: !!strip,
    }, dt);
    if (f.onGround && !wasGround && f.touchdown && (!g.objective || g.objective.kind !== "land")) {
      thump(f.touchdown.grade === "HARD" || f.touchdown.grade === "CRASH");
      if (!demo && f.touchdown.grade !== "CRASH") { g.career.landings += 1; saveCareer(g.career); }
      if (f.touchdown.grade === "CRASH" && g.mission) {
        finishMission(false, "That arrival bent more than the undercarriage.");
      }
      f.touchdown = null;
    }
    g.missionTime += dt;
    if (!demo) g.career.flightSeconds += dt;
    if (g.leader) g.leader.angle += g.leader.speed * dt;
    updateObjectives(dt, pressed.has(" "));
    // Particles.
    for (const pt of g.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.z += pt.vz * dt;
      pt.y += pt.vy * dt;
      if (pt.gravity) pt.vy -= pt.gravity * dt;
    }
    g.particles = g.particles.filter((pt) => pt.life > 0);
    updateAudio(f.throttle, f.speed, f.stalled, true);
  } else {
    updateAudio(0, 0, false, false);
  }
  draw();
}

function handleUi(pressed, clickPos) {
  if (pressed.has("h")) g.help = !g.help;
  if (g.help) { if (pressed.has("escape")) g.help = false; return; }

  const hit = (list) => clickPos && list.find((b) =>
    clickPos.x >= b.x && clickPos.x <= b.x + b.w && clickPos.y >= b.y && clickPos.y <= b.y + b.h);

  if (g.state === "home") {
    if (pressed.has("arrowdown") || pressed.has("s")) g.ui.missionIndex = (g.ui.missionIndex + 2) % 14;
    if (pressed.has("arrowup") || pressed.has("w")) g.ui.missionIndex = (g.ui.missionIndex + 12) % 14;
    if (pressed.has("arrowright") || pressed.has("d")) g.ui.missionIndex = (g.ui.missionIndex + 1) % 14;
    if (pressed.has("arrowleft") || pressed.has("a")) g.ui.missionIndex = (g.ui.missionIndex + 13) % 14;
    if (pressed.has("l")) {
      g.career.livery = (g.career.livery + 1) % LIVERIES.length;
      saveCareer(g.career); click();
    }
    if (pressed.has("enter")) openBriefing(g.ui.missionIndex);
    const mc = hit(g.ui.missionCards);
    if (mc) { g.ui.missionIndex = mc.index; openBriefing(mc.index); }
    const pc = hit(g.ui.planeCards);
    if (pc) {
      const p = AIRCRAFT[pc.index];
      if (g.career.totalStars >= p.unlockStars) {
        g.career.aircraft = p.id; saveCareer(g.career); click();
      } else { g.message = `${p.name} unlocks at ${p.unlockStars}★`; g.messageT = 2.5; warning(); }
    }
    const btn = hit(g.ui.buttons);
    if (btn) doAction(btn.action);
  } else if (g.state === "career") {
    if (pressed.has("escape") || pressed.has("enter") || clickPos) g.state = "home";
  } else if (g.state === "briefing") {
    if (pressed.has("escape")) g.state = "home";
    if (pressed.has("enter")) startMission(g.mission);
    const btn = hit(g.ui.buttons);
    if (btn) doAction(btn.action);
  } else if (g.state === "flying") {
    if (pressed.has("p") || pressed.has("escape")) g.state = "paused";
  } else if (g.state === "paused") {
    if (pressed.has("p") || pressed.has("escape")) g.state = "flying";
    const btn = hit(g.ui.buttons);
    if (btn) doAction(btn.action);
  } else if (g.state === "results") {
    if (pressed.has("enter")) doAction("again");
    if (pressed.has("escape")) doAction("home");
    const btn = hit(g.ui.buttons);
    if (btn) doAction(btn.action);
  }
}

function openBriefing(index) {
  g.mission = MISSIONS[index];
  g.objectives = buildObjectives(g.mission);
  click();
  g.state = "briefing";
}

function doAction(action) {
  click();
  if (action === "fly") openBriefing(g.ui.missionIndex);
  else if (action === "free") startMission(null);
  else if (action === "career") g.state = "career";
  else if (action === "launch") startMission(g.mission);
  else if (action === "resume") g.state = "flying";
  else if (action === "quit" || action === "home") { g.state = "home"; g.mission = null; }
  else if (action === "again") startMission(g.mission);
}

// ----------------------------------------------------------------------- draw
function draw() {
  if (g.state === "home") { drawHome(ctx, g); if (g.messageT > 0) drawToast(); return; }
  if (g.state === "career") { drawCareer(ctx, g); return; }
  if (g.state === "briefing") { drawBriefing(ctx, g); return; }

  const f = g.flight;
  const skyName = g.rain > 0.4 ? "storm" : g.timeOfDay;
  const sky = SKIES[skyName];
  g.camera.place(f, g.cameraMode, g.t);
  drawSky(ctx, sky, g.camera, g.t, skyName === "storm" ? "dusk" : g.timeOfDay);
  drawTerrain(ctx, g.camera, sky, g.t, g.timeOfDay);
  drawRunways(ctx, g.camera, sky, g.t, g.timeOfDay);
  drawDecor(ctx, g.camera, sky, g.decor, g.t, g.timeOfDay);
  // Upcoming objectives faint, active one bold.
  for (let i = g.objIndex + 1; i < Math.min(g.objectives.length, g.objIndex + 3); i++) {
    ctx.globalAlpha = 0.4;
    drawObjective(ctx, g.camera, g.objectives[i], g.t);
    ctx.globalAlpha = 1;
  }
  if (g.objective) drawObjective(ctx, g.camera, g.objective, g.t);
  if (g.leader) {
    const lp = leaderPos();
    drawTrafficPlane(ctx, g.camera, lp, lp.heading, "#e8eef2", g.t);
  }
  // Particles.
  for (const pt of g.particles) {
    const p = g.camera.project(pt.x, pt.y, pt.z);
    if (!p) continue;
    ctx.fillStyle = pt.color;
    ctx.globalAlpha = clamp(pt.life, 0, 1);
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 2.4, 1.5, 9), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (g.cameraMode === "chase") drawChasePlane(ctx, f, g.liveryAccent(f.plane), g.t);
  else { drawCockpit(ctx, f, g.t); drawPlacard(ctx, f.plane.name); }
  drawVignette(ctx);
  if (g.rain > 0) drawRain(ctx, g.t, g.rain);
  drawHud(ctx, g);
  if (g.state === "paused") drawPause(ctx, g);
  if (g.state === "results") drawResults(ctx, g);
  if (g.help) drawHelp(ctx);
}

function drawToast() {
  ctx.fillStyle = "rgba(40,8,8,0.9)";
  ctx.beginPath(); ctx.roundRect(390, 646, 500, 44, 12); ctx.fill();
  ctx.fillStyle = "#ffd9d9";
  ctx.font = `800 19px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(g.message, 640, 675);
}

// ------------------------------------------------------------- demo scenes
// Deterministic showcase poses for screenshots; career is seeded in-memory
// only (never saved) so the walls show their full density.
function setupDemo(name) {
  g.career = {
    ...g.career,
    totalStars: 27, aircraft: "kestrel", livery: 0,
    visited: [0, 1, 2, 3, 4, 5, 6, 8, 9],
    rings: 84, drops: 7, landings: 46, greased: 6,
    sGrades: 3, aGrades: 5, nightDone: 2, missionsDone: 19,
    flightSeconds: 5400,
    best: {
      m01: { stars: 3, grade: "S", score: 640 }, m02: { stars: 3, grade: "A", score: 420 },
      m03: { stars: 2, grade: "B", score: 380 }, m04: { stars: 3, grade: "S", score: 880 },
      m05: { stars: 2, grade: "B", score: 410 }, m06: { stars: 3, grade: "A", score: 760 },
      m07: { stars: 3, grade: "A", score: 520 }, m08: { stars: 2, grade: "B", score: 390 },
      m09: { stars: 3, grade: "A", score: 610 }, m10: { stars: 2, grade: "B", score: 300 },
      m11: { stars: 2, grade: "B", score: 450 },
    },
  };
  if (name === "career") { g.state = "career"; return; }
  if (name === "cover") {
    startMission(MISSIONS[3]); // Kestrel Ring Race, golden ring ahead
    g.objIndex = 3; g.objective = g.objectives[3];
    const f = g.flight, obj = g.objective;
    // Pose: 620 m short of the ring, banked, island filling the frame.
    const bearing = Math.atan2(obj.x - ISLANDS[1].x, obj.z - ISLANDS[1].z);
    f.x = obj.x - Math.sin(bearing + 2.4) * 450;
    f.z = obj.z - Math.cos(bearing + 2.4) * 450;
    f.y = obj.y - 34;
    f.heading = norm360(Math.atan2(obj.x - f.x, obj.z - f.z) * 57.2958);
    f.roll = -27; f.pitch = 3; f.speed = 86; f.throttle = 0.82; f.gearDown = false; f.vy = 4.5;
    g.score = 340; g.missionTime = 74;
    g.message = "◎ Ring! +112  →  Ring 4/9";
    g.messageT = 99;
  } else if (name === "cockpit") {
    g.career.aircraft = "condor";
    startMission(MISSIONS[7], { camera: "cockpit" }); // Night Mail Run approach
    const f = g.flight, isl = ISLANDS[8], r = isl.runway;
    // On final: 1500 m out along the runway axis, gear down, flaps 20.
    f.x = r.x - r.dx * 720; f.z = r.z - r.dz * 720;
    f.y = 96; f.heading = r.hdg; f.roll = 4; f.pitch = -2.5;
    f.speed = 58; f.throttle = 0.46; f.gearDown = true; f.flaps = 0.5; f.vy = -3.1;
    g.objIndex = 1; g.objective = g.objectives[1];
    g.score = 180; g.missionTime = 212;
    g.message = "PAPI: two white, two red — on glidepath";
    g.messageT = 99;
  } else if (name === "night") {
    g.career.aircraft = "condor";
    startMission(MISSIONS[11]); // Storm Delivery, night + rain
    const f = g.flight, obj = g.objective;
    f.x = obj.x - 2600; f.z = obj.z - 1800; f.y = 430;
    f.heading = norm360(Math.atan2(obj.x - f.x, obj.z - f.z) * 57.2958);
    f.roll = 19; f.pitch = 2; f.speed = 79; f.throttle = 0.88; f.gearDown = false; f.vy = 2.6;
    g.score = 150; g.missionTime = 268;
    g.message = "⚡ Storm cell ahead — hold heading for Northlight";
    g.messageT = 99;
  }
}

if (demo) setupDemo(demo);
requestAnimationFrame(frame);
