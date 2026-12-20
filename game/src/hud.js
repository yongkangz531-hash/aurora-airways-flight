// hud.js — flight HUD (tapes, compass ribbon, minimap, mission card) and
// every menu wall: home (14 missions + 4 aircraft + career), career wall
// (24 achievements + 12-island logbook), briefing, results, help, pause.

import { ISLANDS } from "./world.js";
import { AIRCRAFT, LIVERIES, clamp, norm360 } from "./aircraft.js";
import { MISSIONS, ACHIEVEMENTS } from "./missions.js";
import { rankFor, nextRank } from "./career.js";
import { W, H } from "./render.js";
import { roundRect } from "./cockpit.js";

export const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
export function text(ctx, s, x, y, size, color = "#fff", weight = 700, align = "left") {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
export function panel(ctx, x, y, w, h, fill = "rgba(10,24,40,0.78)", stroke = "rgba(140,190,225,0.45)") {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke();
}
export function stars(ctx, x, y, n, size = 17, align = "left") {
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = align;
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < n ? "#f5b301" : "rgba(255,255,255,0.28)";
    const sx = align === "center" ? x + (i - 1) * (size + 3) : x + i * (size + 3);
    ctx.fillText("★", sx, y);
  }
}

// ---------------------------------------------------------------- flight HUD
export function drawHud(ctx, g) {
  const f = g.flight;
  // Compass ribbon across the top.
  panel(ctx, W / 2 - 270, 14, 540, 46, "rgba(8,22,38,0.66)");
  ctx.save();
  ctx.beginPath(); roundRect(ctx, W / 2 - 270, 14, 540, 46, 14); ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const hdg = norm360(Math.round((f.heading + d) / 5) * 5);
    const x = W / 2 + (hdg - f.heading > 180 ? hdg - f.heading - 360
      : hdg - f.heading < -180 ? hdg - f.heading + 360 : hdg - f.heading) * 7.5;
    if (x < W / 2 - 262 || x > W / 2 + 262) continue;
    const major = hdg % 30 === 0;
    ctx.fillStyle = major ? "#fff" : "rgba(255,255,255,0.55)";
    ctx.fillRect(x - 1, 20, 2, major ? 14 : 8);
    if (major) {
      const label = hdg === 0 ? "N" : hdg === 90 ? "E" : hdg === 180 ? "S" : hdg === 270 ? "W" : String(hdg / 10);
      text(ctx, label, x, 52, 16, hdg === 0 ? "#f5b301" : "#eaf6ff", 800, "center");
    }
  }
  ctx.restore();
  ctx.fillStyle = "#f5b301";
  ctx.beginPath();
  ctx.moveTo(W / 2, 62); ctx.lineTo(W / 2 - 8, 50); ctx.lineTo(W / 2 + 8, 50);
  ctx.closePath(); ctx.fill();
  text(ctx, String(Math.round(norm360(f.heading))).padStart(3, "0") + "°", W / 2, 86, 19, "#fff", 900, "center");

  // Speed tape (left) and altitude tape (right), below minimap/mission card.
  drawTape(ctx, 26, 308, 96, 232, f.speed * 1.944, "KT", 10, "#37c978");
  drawTape(ctx, W - 122, 308, 96, 232, Math.max(0, f.y * 3.281), "FT", 100, "#4db8e8");
  // Vertical-speed + throttle + fuel cluster under the altitude tape.
  panel(ctx, W - 122, 548, 96, 86, "rgba(8,22,38,0.66)");
  const fpm = Math.round(f.vy * 196.85 / 50) * 50;
  text(ctx, "V/S", W - 74, 572, 13, "#9fc6de", 800, "center");
  text(ctx, (fpm >= 0 ? "+" : "") + fpm, W - 74, 598, 21, fpm < -900 ? "#ff6b6b" : "#fff", 900, "center");
  bar(ctx, W - 108, 610, 68, 9, f.throttle, "#f5b301");
  bar(ctx, W - 108, 623, 68, 7, clamp(f.fuel / f.plane.fuel, 0, 1),
      f.fuel < f.plane.fuel * 0.18 ? "#e5484d" : "#37c978");

  drawMinimap(ctx, g);
  drawMissionCard(ctx, g);

  // Centre reticle + flight-path marker.
  ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 17, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 42, H / 2); ctx.lineTo(W / 2 - 24, H / 2);
  ctx.moveTo(W / 2 + 24, H / 2); ctx.lineTo(W / 2 + 42, H / 2);
  ctx.moveTo(W / 2, H / 2 - 42); ctx.lineTo(W / 2, H / 2 - 24);
  ctx.stroke();
  // Objective direction arrow at screen edge of the reticle.
  if (g.objective) {
    const dx = g.objective.x - f.x, dz = g.objective.z - f.z;
    const bearing = norm360(Math.atan2(dx, dz) * 57.2958);
    let rel = bearing - f.heading;
    if (rel > 180) rel -= 360; if (rel < -180) rel += 360;
    const a = (rel - 90) * Math.PI / 180;
    const ax = W / 2 + Math.cos(a) * 86, ay = H / 2 + Math.sin(a) * 86;
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = "#f5b301";
    ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(10, 10); ctx.lineTo(0, 4); ctx.lineTo(-10, 10);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    const dist = Math.hypot(dx, dz, (g.objective.y || 0) - f.y);
    text(ctx, dist > 1000 ? (dist / 1000).toFixed(1) + " km" : Math.round(dist) + " m",
         W / 2, H / 2 + 122, 18, "#ffe9a8", 900, "center");
  }
  // Warnings.
  if (f.stalled) banner(ctx, "⚠ STALL — nose down, add power", "#e5484d");
  else if (f.damage > 60) banner(ctx, "⚠ AIRFRAME CRITICAL — land now", "#e5484d");
  else if (f.fuel < f.plane.fuel * 0.12) banner(ctx, "⚠ FUEL CRITICAL", "#f5b301");
  if (g.message && g.messageT > 0) {
    // In cockpit view the banner sits under the compass, clear of the gauges.
    const my = g.cameraMode === "cockpit" ? 432 : H - 132;
    ctx.globalAlpha = clamp(g.messageT, 0, 1);
    panel(ctx, W / 2 - 330, my, 660, 54, "rgba(8,30,20,0.82)", "rgba(55,201,120,0.7)");
    text(ctx, g.message, W / 2, my + 35, 23, "#b9f4d2", 900, "center");
    ctx.globalAlpha = 1;
  }
  text(ctx, `${f.plane.name} · ${g.cameraMode === "cockpit" ? "COCKPIT" : "CHASE"} · C camera · P pause · H help`,
       26, H - 20, 15, "rgba(234,246,255,0.85)", 700);
}

function banner(ctx, s, color) {
  panel(ctx, W / 2 - 300, 104, 600, 48, "rgba(40,8,8,0.82)", color);
  text(ctx, s, W / 2, 136, 23, "#ffd9d9", 900, "center");
}

function drawTape(ctx, x, y, w, h, value, unit, step, accent) {
  panel(ctx, x, y, w, h, "rgba(8,22,38,0.62)");
  ctx.save();
  ctx.beginPath(); roundRect(ctx, x, y, w, h, 14); ctx.clip();
  const pxPer = h / (step * 8);
  const base = Math.floor(value / step) * step;
  for (let v = base - step * 5; v <= base + step * 5; v += step) {
    if (v < 0) continue;
    const yy = y + h / 2 - (v - value) * pxPer;
    if (yy < y + 30 || yy > y + h - 6) continue;
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillRect(x + w - 26, yy - 1, 18, 2);
    text(ctx, String(v), x + w - 32, yy + 6, 15, "#d7e9f5", 700, "right");
  }
  ctx.restore();
  text(ctx, unit, x + w / 2, y + 20, 13, accent, 900, "center");
  ctx.fillStyle = accent;
  roundRect(ctx, x + 6, y + h / 2 - 19, w - 12, 38, 8); ctx.fill();
  text(ctx, String(Math.round(value)), x + w / 2, y + h / 2 + 9, 25, "#0a1a28", 900, "center");
}

export function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { roundRect(ctx, x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2); ctx.fill(); }
}

// Minimap: all 12 islands, runways, objective, wind arrow, own ship.
export function drawMinimap(ctx, g) {
  const x = 26, y = 96, s = 164;
  panel(ctx, x, y, s, s + 34, "rgba(6,26,44,0.78)");
  text(ctx, "ARCHIPELAGO · 12 ISLANDS", x + s / 2, y + 21, 11.5, "#9fc6de", 900, "center");
  const map = (wx, wz) => [x + s / 2 + (wx / 26000) * s, y + 30 + s / 2 - (wz / 26000) * s];
  ctx.save();
  ctx.beginPath(); roundRect(ctx, x + 4, y + 26, s - 8, s - 4, 10); ctx.clip();
  ctx.fillStyle = "#0d3a5c"; ctx.fillRect(x, y + 26, s, s);
  for (const isl of ISLANDS) {
    const [ix, iy] = map(isl.x, isl.z);
    const r = (isl.radius / 26000) * s;
    ctx.fillStyle = g.career.visited.includes(isl.id) ? "#4d9e63" : "#6d7f6a";
    ctx.beginPath(); ctx.arc(ix, iy, Math.max(3, r), 0, 7); ctx.fill();
    ctx.fillStyle = "#e8d9a8";
    ctx.beginPath(); ctx.arc(ix, iy, Math.max(1.6, r * 0.45), 0, 7); ctx.fill();
    const [rx, ry] = map(isl.runway.x, isl.runway.z);
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
    const a = isl.runway.hdg * Math.PI / 180;
    ctx.beginPath();
    ctx.moveTo(rx - Math.sin(a) * 6, ry + Math.cos(a) * 6);
    ctx.lineTo(rx + Math.sin(a) * 6, ry - Math.cos(a) * 6);
    ctx.stroke();
  }
  if (g.objective) {
    const [ox, oy] = map(g.objective.x, g.objective.z);
    ctx.strokeStyle = "#f5b301"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(ox, oy, 7 + Math.sin(g.t * 4) * 2, 0, 7); ctx.stroke();
    ctx.fillStyle = "#f5b301";
    ctx.beginPath(); ctx.arc(ox, oy, 2.6, 0, 7); ctx.fill();
  }
  const [px, py] = map(g.flight.x, g.flight.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(g.flight.heading * Math.PI / 180);
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  // Wind readout.
  text(ctx, `WIND ${String(Math.round(g.windDir)).padStart(3, "0")}°/${Math.round(g.windSpeed * 1.944)}kt`,
       x + s / 2, y + s + 26, 13, "#cfe6f5", 800, "center");
}

// Mission card, top-right: objective, progress, score, timer, par.
export function drawMissionCard(ctx, g) {
  const x = W - 386, y = 96, w = 360, h = 150;
  panel(ctx, x, y, w, h, "rgba(10,24,40,0.8)", "rgba(245,179,1,0.55)");
  text(ctx, g.mission ? g.mission.name.toUpperCase() : "FREE FLIGHT", x + 18, y + 30, 19, "#f5b301", 900);
  text(ctx, g.mission ? g.mission.kind : "Explore the archipelago", x + w - 18, y + 30, 14, "#9fc6de", 700, "right");
  const obj = g.objective;
  text(ctx, obj ? "▸ " + obj.label : "▸ Mission complete", x + 18, y + 62, 18, "#fff", 800);
  // Progress pips for the objective chain.
  const total = g.objectives.length || 1;
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < g.objIndex ? "#37c978" : i === g.objIndex ? "#f5b301" : "rgba(255,255,255,0.25)";
    ctx.beginPath(); ctx.arc(x + 24 + i * 22, y + 86, 7, 0, 7); ctx.fill();
    if (i < g.objIndex) text(ctx, "✓", x + 24 + i * 22, y + 91, 11, "#06280f", 900, "center");
  }
  const mm = String(Math.floor(g.missionTime / 60)).padStart(2, "0");
  const ss = String(Math.floor(g.missionTime % 60)).padStart(2, "0");
  text(ctx, `⏱ ${mm}:${ss}`, x + 18, y + 128, 19, "#fff", 900);
  if (g.mission) text(ctx, `par ${Math.floor(g.mission.par / 60)}:${String(g.mission.par % 60).padStart(2, "0")}`,
       x + 118, y + 128, 15, "#9fc6de", 700);
  text(ctx, `SCORE ${g.score}`, x + w - 18, y + 128, 21, "#7ef0b2", 900, "right");
  if (g.formationHold > 0) {
    bar(ctx, x + 18, y + h + 8, w - 36, 12, g.formationHold / (g.mission.hold || 45), "#f5b301");
  }
}

// ------------------------------------------------------------------ home wall
export function drawHome(ctx, g) {
  drawBackdrop(ctx, g);
  // Title block.
  text(ctx, "✈ AURORA AIRWAYS", 44, 74, 54, "#ffffff", 900);
  text(ctx, "14 Missions · 12 Islands · 4 Aircraft · Cockpit + Chase · Career, Logbook & 24 Achievements",
       46, 106, 19.5, "#ffe9a8", 800);
  // Career strip.
  const c = g.career;
  panel(ctx, 44, 122, 560, 58);
  text(ctx, `★ ${c.totalStars}/42`, 64, 160, 27, "#f5b301", 900);
  text(ctx, rankFor(c.totalStars), 176, 160, 22, "#fff", 900);
  const nx = nextRank(c.totalStars);
  text(ctx, nx ? `next: ${nx.name} at ${nx.need}★` : "top rank held", 400, 160, 16, "#9fc6de", 700);
  bar(ctx, 64, 168, 520, 7, c.totalStars / 42, "#f5b301");
  text(ctx, `Islands ${c.visited.length}/12 · Landings ${c.landings}`,
       624, 160, 16, "#d7e9f5", 800);

  // Mission wall: 14 cards in two columns of seven.
  text(ctx, "MISSION WALL — click a card, or ↑↓ + Enter", 44, 214, 17, "#9fc6de", 900);
  g.ui.missionCards = [];
  MISSIONS.forEach((m, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 44 + col * 402, y = 228 + row * 62, w = 390, h = 54;
    const best = c.best[m.id];
    const selected = g.ui.missionIndex === i;
    panel(ctx, x, y, w, h, selected ? "rgba(64,44,4,0.92)" : "rgba(10,24,40,0.82)",
          selected ? "#f5b301" : "rgba(140,190,225,0.4)");
    text(ctx, `${String(i + 1).padStart(2, "0")}`, x + 14, y + 35, 20, "#f5b301", 900);
    text(ctx, m.name, x + 52, y + 26, 19, "#fff", 900);
    text(ctx, `${m.kind} · ${ISLANDS[m.from].name}${m.to !== m.from ? " → " + ISLANDS[m.to].name : ""} · ${m.time}`,
         x + 52, y + 46, 13.5, "#a9c8dd", 700);
    if (best) {
      stars(ctx, x + w - 86, y + 27, best.stars, 16);
      text(ctx, best.grade, x + w - 24, y + 29, 20, "#7ef0b2", 900, "center");
    } else {
      text(ctx, "NEW", x + w - 40, y + 35, 15, "#7ef0b2", 900, "center");
    }
    g.ui.missionCards.push({ x, y, w, h, index: i });
  });

  drawHangar(ctx, g, 876, 122);
  // Footer buttons.
  g.ui.buttons = [];
  const btn = (x, label, action, accent = "#f5b301") => {
    panel(ctx, x, H - 64, 210, 46, "rgba(10,24,40,0.9)", accent);
    text(ctx, label, x + 105, H - 35, 18, "#fff", 900, "center");
    g.ui.buttons.push({ x, y: H - 64, w: 210, h: 46, action });
  };
  btn(44, "▶  FLY MISSION", "fly");
  btn(268, "🛩  FREE FLIGHT", "free", "#4db8e8");
  btn(492, "🏆  CAREER WALL", "career", "#37c978");
  text(ctx, "Arrows/WASD fly · Shift throttle · C camera · G gear · F flaps · H help",
       1236, H - 35, 15, "#cfe6f5", 700, "right");
}

function drawHangar(ctx, g, x, y) {
  panel(ctx, x, y, 360, 470);
  text(ctx, "HANGAR — 4 AIRCRAFT", x + 20, y + 34, 18, "#9fc6de", 900);
  g.ui.planeCards = [];
  AIRCRAFT.forEach((p, i) => {
    const cy = y + 48 + i * 92;
    const unlocked = g.career.totalStars >= p.unlockStars;
    const selected = g.career.aircraft === p.id;
    panel(ctx, x + 14, cy, 332, 84, selected ? "rgba(64,44,4,0.92)" : "rgba(16,36,56,0.9)",
          selected ? "#f5b301" : "rgba(140,190,225,0.35)");
    drawPlaneIcon(ctx, x + 66, cy + 44, p, g.liveryAccent(p), 0.82);
    text(ctx, p.name, x + 126, cy + 28, 16.5, unlocked ? "#fff" : "#7d94a8", 900);
    text(ctx, p.role, x + 126, cy + 48, 13, "#a9c8dd", 700);
    text(ctx, `${Math.round(p.cruise * 1.944)}kt cruise · ${Math.round(p.stall * 1.944)}kt stall`,
         x + 126, cy + 68, 13, "#cfe6f5", 700);
    if (!unlocked) text(ctx, `🔒 ${p.unlockStars}★`, x + 322, cy + 30, 16, "#f5b301", 900, "right");
    else if (selected) text(ctx, "✓", x + 322, cy + 30, 20, "#37c978", 900, "right");
    g.ui.planeCards.push({ x: x + 14, y: cy, w: 332, h: 84, index: i });
  });
  const sel = AIRCRAFT.find((p) => p.id === g.career.aircraft) || AIRCRAFT[0];
  wrapText(ctx, sel.blurb, x + 180, y + 426, 322, 13.5, "#d7e9f5", 17);
  text(ctx, `Livery: ${LIVERIES[g.career.livery].name}  (L to change · ${LIVERIES.length} liveries)`,
       x + 20, y + 462, 14.5, "#ffe9a8", 800);
}

// Side-profile aircraft icon for hangar/briefing cards.
export function drawPlaneIcon(ctx, x, y, p, accent, s = 1) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  const acc = accent || p.accent;
  ctx.fillStyle = p.body;
  ctx.beginPath(); // fuselage
  ctx.moveTo(-52, 4); ctx.quadraticCurveTo(-56, -8, -38, -10);
  ctx.lineTo(18, -12); ctx.quadraticCurveTo(52, -10, 58, -2);
  ctx.quadraticCurveTo(52, 6, 20, 8); ctx.lineTo(-40, 10);
  ctx.quadraticCurveTo(-52, 10, -52, 4); ctx.fill();
  ctx.fillStyle = acc; // cheatline + tail
  ctx.fillRect(-50, 2, 104, 4.5);
  ctx.beginPath();
  ctx.moveTo(-52, -6); ctx.lineTo(-44, -30); ctx.lineTo(-32, -30); ctx.lineTo(-30, -8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = p.canopy; // canopy
  ctx.beginPath(); ctx.ellipse(16, -13, 17, 7, -0.12, 0, 7); ctx.fill();
  ctx.fillStyle = shade(p.body, 0.82); // wing
  const wingY = p.wings === "low" ? 6 : -13;
  ctx.beginPath();
  ctx.moveTo(-2, wingY); ctx.lineTo(14, wingY); ctx.lineTo(4, wingY + 30); ctx.lineTo(-12, wingY + 30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = acc;
  ctx.fillRect(-12, wingY + 24, 16, 6);
  if (p.gear === "floats") {
    ctx.fillStyle = acc;
    ctx.beginPath(); ctx.ellipse(2, 24, 40, 6, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = "#5a6b76"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(-10, 20); ctx.moveTo(20, 8); ctx.lineTo(16, 20); ctx.stroke();
  } else {
    ctx.fillStyle = "#1c2228";
    ctx.beginPath(); ctx.arc(2, 20, 6.5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(-42, 15, 4.5, 0, 7); ctx.fill();
  }
  if (p.id !== "kestrel") { // prop
    ctx.strokeStyle = "rgba(30,38,46,0.75)"; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(60, -20); ctx.lineTo(60, 14); ctx.stroke();
  }
  ctx.restore();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
  return `rgb(${r},${g},${b})`;
}

// Animated backdrop for menus: the archipelago from high above, drifting.
export function drawBackdrop(ctx, g) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#174a75"); grad.addColorStop(0.6, "#1d6f9e"); grad.addColorStop(1, "#0d3a5c");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Stylised top-down islands (same layout as the real map).
  for (const isl of ISLANDS) {
    const x = W / 2 + (isl.x / 26000) * 1180 + Math.sin(g.t * 0.05 + isl.id) * 6;
    const y = H / 2 - (isl.z / 26000) * 660;
    const r = (isl.radius / 26000) * 1180;
    ctx.fillStyle = "rgba(232,217,168,0.9)";
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(77,158,99,0.95)";
    ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(46,110,66,0.95)";
    ctx.beginPath(); ctx.arc(x - r * 0.12, y - r * 0.1, r * 0.42, 0, 7); ctx.fill();
  }
  ctx.fillStyle = "rgba(6,20,36,0.66)";
  ctx.fillRect(0, 0, W, H);
}

// --------------------------------------------------------------- career wall
export function drawCareer(ctx, g) {
  drawBackdrop(ctx, g);
  const c = g.career;
  text(ctx, "🏆 CAREER WALL", 44, 66, 44, "#fff", 900);
  text(ctx, `${rankFor(c.totalStars)} · ★ ${c.totalStars}/42 · ${c.missionsDone} missions flown · ` +
            `${Math.floor(c.flightSeconds / 60)} min in the air · ${c.landings} landings · ${c.greased} greased`,
       46, 98, 18, "#ffe9a8", 800);
  const unlocked = ACHIEVEMENTS.filter(([, , test]) => test(c)).length;
  text(ctx, `ACHIEVEMENTS ${unlocked}/24`, 44, 140, 18, "#9fc6de", 900);
  ACHIEVEMENTS.forEach(([name, desc, test], i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 44 + col * 308, y = 154 + row * 62, w = 296, h = 54;
    const got = test(c);
    panel(ctx, x, y, w, h, got ? "rgba(46,36,4,0.92)" : "rgba(10,24,40,0.82)",
          got ? "#f5b301" : "rgba(140,190,225,0.35)");
    text(ctx, got ? "🏅" : "🔒", x + 16, y + 36, 21, "#fff", 700);
    text(ctx, name, x + 50, y + 25, 16.5, got ? "#fff" : "#8fa9bc", 900);
    text(ctx, desc, x + 50, y + 44, 13, "#a9c8dd", 700);
  });
  // Logbook: 12 islands with visited stamps.
  const ly = 154 + 6 * 62 + 16;
  text(ctx, `LOGBOOK — ISLANDS VISITED ${c.visited.length}/12`, 44, ly, 18, "#9fc6de", 900);
  ISLANDS.forEach((isl, i) => {
    const x = 44 + i * 100, y = ly + 14;
    const seen = c.visited.includes(isl.id);
    panel(ctx, x, y, 92, 66, seen ? "rgba(10,44,28,0.92)" : "rgba(10,24,40,0.82)",
          seen ? "#37c978" : "rgba(140,190,225,0.35)");
    text(ctx, seen ? "✓" : "·", x + 46, y + 30, 22, seen ? "#37c978" : "#5d7488", 900, "center");
    text(ctx, isl.code, x + 46, y + 52, 15, "#fff", 900, "center");
  });
  text(ctx, "Esc / click anywhere to return", 44, H - 26, 16, "#cfe6f5", 700);
}

// ------------------------------------------------------------------ briefing
export function drawBriefing(ctx, g) {
  drawBackdrop(ctx, g);
  const m = g.mission, p = g.selectedPlane();
  panel(ctx, 240, 84, 800, 520, "rgba(8,22,38,0.94)", "#f5b301");
  text(ctx, `MISSION ${String(MISSIONS.indexOf(m) + 1).padStart(2, "0")} · ${m.kind.toUpperCase()}`, 640, 136, 17, "#f5b301", 900, "center");
  text(ctx, m.name, 640, 188, 46, "#fff", 900, "center");
  text(ctx, `${ISLANDS[m.from].name}${m.to !== m.from ? "  →  " + ISLANDS[m.to].name : ""} · ${m.time} · wind ${Math.round(m.wind * 1.944)} kt`,
       640, 224, 19, "#a9c8dd", 800, "center");
  wrapText(ctx, m.brief, 640, 272, 680, 21, "#eaf6ff", 30);
  drawPlaneIcon(ctx, 420, 420, p, g.liveryAccent(p), 1.7);
  text(ctx, p.name, 420, 486, 22, "#fff", 900, "center");
  text(ctx, p.role, 420, 512, 15, "#a9c8dd", 700, "center");
  const objs = g.objectives;
  text(ctx, `OBJECTIVES (${objs.length})`, 600, 382, 16, "#9fc6de", 900);
  objs.slice(0, 6).forEach((o, i) => text(ctx, `${i + 1}. ${o.label}`, 600, 410 + i * 27, 17, "#eaf6ff", 700));
  if (objs.length > 6) text(ctx, `…and ${objs.length - 6} more`, 600, 410 + 6 * 27, 16, "#a9c8dd", 700);
  text(ctx, `Par time ${Math.floor(m.par / 60)}:${String(m.par % 60).padStart(2, "0")} · S/A/B/C grades · up to ★★★`,
       640, 556, 17, "#ffe9a8", 800, "center");
  g.ui.buttons = [{ x: 490, y: 616, w: 300, h: 52, action: "launch" }];
  panel(ctx, 490, 616, 300, 52, "rgba(64,44,4,0.95)", "#f5b301");
  text(ctx, "▶  TAKE OFF (Enter)", 640, 650, 21, "#fff", 900, "center");
  text(ctx, "Esc back · you start airborne on final approach heading", 640, 692, 15, "#a9c8dd", 700, "center");
}

export function wrapText(ctx, s, cx, y, maxW, size, color, lineH) {
  ctx.font = `700 ${size}px ${FONT}`;
  const words = s.split(" ");
  let line = "", yy = y;
  for (const w of words) {
    if (ctx.measureText(line + " " + w).width > maxW && line) {
      text(ctx, line, cx, yy, size, color, 700, "center");
      line = w; yy += lineH;
    } else line = line ? line + " " + w : w;
  }
  if (line) text(ctx, line, cx, yy, size, color, 700, "center");
  return yy;
}

// ------------------------------------------------------------------- results
export function drawResults(ctx, g) {
  ctx.fillStyle = "rgba(4,14,26,0.55)";
  ctx.fillRect(0, 0, W, H);
  const r = g.result;
  panel(ctx, 340, 110, 600, 470, "rgba(8,22,38,0.96)", "#f5b301");
  text(ctx, r.title, 640, 172, 40, "#fff", 900, "center");
  text(ctx, r.grade, 640, 292, 118, r.grade === "S" ? "#f5b301" : "#7ef0b2", 900, "center");
  stars(ctx, 640, 336, r.stars, 34, "center");
  r.lines.forEach((line, i) => text(ctx, line, 640, 386 + i * 32, 20, "#eaf6ff", 800, "center"));
  if (r.newAchievements.length) {
    text(ctx, "🏅 " + r.newAchievements.join(" · "), 640, 386 + r.lines.length * 32 + 6, 17, "#ffe9a8", 900, "center");
  }
  g.ui.buttons = [
    { x: 420, y: 600, w: 200, h: 50, action: "again" },
    { x: 660, y: 600, w: 200, h: 50, action: "home" },
  ];
  panel(ctx, 420, 600, 200, 50, "rgba(16,36,56,0.95)", "#4db8e8");
  text(ctx, "↻ FLY AGAIN", 520, 633, 19, "#fff", 900, "center");
  panel(ctx, 660, 600, 200, 50, "rgba(64,44,4,0.95)", "#f5b301");
  text(ctx, "MISSION WALL", 760, 633, 19, "#fff", 900, "center");
}

// ------------------------------------------------------------------ help etc
export function drawHelp(ctx) {
  ctx.fillStyle = "rgba(4,14,26,0.72)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 300, 70, 680, 580, "rgba(8,22,38,0.97)", "#4db8e8");
  text(ctx, "HOW TO FLY", 640, 124, 36, "#fff", 900, "center");
  const rows = [
    ["↑ / W", "push — nose down"], ["↓ / S", "pull — nose up"],
    ["← → / A D", "bank left / right (mouse drag also steers)"],
    ["Q / E", "rudder yaw (ground steering)"],
    ["Shift / Ctrl", "throttle up / down (mouse wheel too)"],
    ["G", "landing gear"], ["F", "flaps (0 / 20° / 40°)"],
    ["SPACE / B", "mission action / wheel brakes"],
    ["C", "cockpit ⇄ chase camera"], ["T", "time of day (free flight)"],
    ["P / Esc", "pause"], ["H", "this help"], ["R", "restart mission"],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, 560, 172 + i * 34, 19, "#f5b301", 900, "right");
    text(ctx, v, 584, 172 + i * 34, 19, "#eaf6ff", 700);
  });
  text(ctx, "Fly through golden rings · land gently on lit runways · watch fuel, stall & PAPI lights.",
       640, 628, 16.5, "#a9c8dd", 800, "center");
}

// One-line controls strip reused under menu walls.
export function drawControlsStrip(ctx, y) {
  text(ctx, "Arrows/WASD fly · Shift/Ctrl throttle · C cockpit/chase · G gear · F flaps · SPACE action · H help",
       W / 2, y, 15.5, "#cfe6f5", 700, "center");
}

export function drawPause(ctx, g) {
  ctx.fillStyle = "rgba(4,14,26,0.62)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 440, 220, 400, 280, "rgba(8,22,38,0.97)", "#4db8e8");
  text(ctx, "⏸ PAUSED", 640, 292, 40, "#fff", 900, "center");
  text(ctx, g.mission ? g.mission.name : "Free flight", 640, 332, 20, "#a9c8dd", 800, "center");
  g.ui.buttons = [
    { x: 520, y: 364, w: 240, h: 48, action: "resume" },
    { x: 520, y: 424, w: 240, h: 48, action: "quit" },
  ];
  panel(ctx, 520, 364, 240, 48, "rgba(64,44,4,0.95)", "#f5b301");
  text(ctx, "▶ RESUME (P)", 640, 396, 19, "#fff", 900, "center");
  panel(ctx, 520, 424, 240, 48, "rgba(16,36,56,0.95)", "#4db8e8");
  text(ctx, "MISSION WALL", 640, 456, 19, "#fff", 900, "center");
}
