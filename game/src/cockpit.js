// cockpit.js — the instrument panel: six working steam gauges (airspeed,
// attitude, altimeter, turn coordinator, heading, vertical speed), warning
// annunciators, throttle quadrant, and a yoke that moves with your roll.

import { clamp, norm360 } from "./aircraft.js";
import { W, H } from "./render.js";

const D2R = Math.PI / 180;

function gaugeShell(ctx, x, y, r, label) {
  ctx.fillStyle = "#10161d";
  ctx.beginPath(); ctx.arc(x, y, r + 5, 0, 7); ctx.fill();
  ctx.strokeStyle = "#3d4c5a"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, r + 5, 0, 7); ctx.stroke();
  const face = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
  face.addColorStop(0, "#232f3b"); face.addColorStop(1, "#0d141c");
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.fillStyle = "#9fb6c6";
  ctx.font = `700 ${Math.max(9, r * 0.19)}px Arial`;
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + r * 0.62);
}

function ticks(ctx, x, y, r, count, a0, a1, majorEvery = 5) {
  ctx.strokeStyle = "#d7e6f0";
  for (let i = 0; i <= count; i++) {
    const a = (a0 + ((a1 - a0) * i) / count) * D2R;
    const major = i % majorEvery === 0;
    ctx.lineWidth = major ? 2.6 : 1.2;
    const r1 = r * (major ? 0.78 : 0.86);
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(a) * r1, y - Math.cos(a) * r1);
    ctx.lineTo(x + Math.sin(a) * r * 0.95, y - Math.cos(a) * r * 0.95);
    ctx.stroke();
  }
}

function needle(ctx, x, y, r, angleDeg, color = "#ffb020", len = 0.82) {
  const a = angleDeg * D2R;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - Math.sin(a) * r * 0.18, y + Math.cos(a) * r * 0.18);
  ctx.lineTo(x + Math.sin(a) * r * len, y - Math.cos(a) * r * len);
  ctx.stroke();
  ctx.fillStyle = "#e8f2f8";
  ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fill();
}

function arcBand(ctx, x, y, r, a0, a1, color, width = 6) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.88, (a0 - 90) * D2R, (a1 - 90) * D2R);
  ctx.stroke();
}

// state: flight f + env { windSpeed, objectiveDist } ; t seconds.
export function drawCockpit(ctx, f, t) {
  const p = f.plane;
  // Glareshield + panel body.
  const panelY = H - 218;
  const grad = ctx.createLinearGradient(0, panelY, 0, H);
  grad.addColorStop(0, "#2b3947"); grad.addColorStop(0.14, "#1a2531"); grad.addColorStop(1, "#0e1620");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, panelY + 46);
  ctx.quadraticCurveTo(W * 0.5, panelY - 34, W, panelY + 46);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(160,195,220,0.35)"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, panelY + 46);
  ctx.quadraticCurveTo(W * 0.5, panelY - 34, W, panelY + 46);
  ctx.stroke();
  // Windscreen pillars.
  ctx.fillStyle = "#141f2a";
  for (const side of [0, 1]) {
    ctx.beginPath();
    const x = side ? W : 0, dir = side ? -1 : 1;
    ctx.moveTo(x, 0); ctx.lineTo(x + dir * 54, 0);
    ctx.lineTo(x + dir * 150, panelY + 60); ctx.lineTo(x, panelY + 90);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillRect(0, 0, W, 16);

  const cy = panelY + 104, r = 62;
  const xs = [300, 452, 604, 756, 908, 1060].map((x) => x - 60);
  const knots = f.speed * 1.944;

  // 1 · Airspeed (knots) with white/green/yellow/red arcs.
  gaugeShell(ctx, xs[0], cy, r, "KNOTS");
  arcBand(ctx, xs[0], cy, r, -120 + (p.stall * 1.944 / 260) * 240, -120 + (110 / 260) * 240, "#37c978");
  arcBand(ctx, xs[0], cy, r, -120 + (110 / 260) * 240, -120 + (165 / 260) * 240, "#f5b301");
  arcBand(ctx, xs[0], cy, r, -120 + (165 / 260) * 240, 120, "#e5484d");
  ticks(ctx, xs[0], cy, r, 26, -120, 120, 2);
  needle(ctx, xs[0], cy, r, -120 + clamp(knots / 260, 0, 1) * 240);
  ctx.fillStyle = "#fff"; ctx.font = "800 19px Arial"; ctx.textAlign = "center";
  ctx.fillText(String(Math.round(knots)), xs[0], cy + 30);

  // 2 · Attitude indicator: sky/ground ball that rolls & pitches for real.
  gaugeShell(ctx, xs[1], cy, r, "ATTITUDE");
  ctx.save();
  ctx.beginPath(); ctx.arc(xs[1], cy, r - 2, 0, 7); ctx.clip();
  ctx.translate(xs[1], cy);
  ctx.rotate(-f.roll * D2R);
  const pitchPx = clamp(f.pitch, -30, 30) * 1.9;
  ctx.fillStyle = "#3d8fd1"; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = "#8a5a33"; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = "#fff"; ctx.fillRect(-r * 1.6, pitchPx - 1.6, r * 3.2, 3.2);
  ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 2;
  for (const d of [-20, -10, 10, 20]) {
    const w = d % 20 === 0 ? 30 : 18;
    ctx.beginPath();
    ctx.moveTo(-w / 2, pitchPx - d * 1.9); ctx.lineTo(w / 2, pitchPx - d * 1.9);
    ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol + bank pointer.
  ctx.strokeStyle = "#ffb020"; ctx.lineWidth = 4; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(xs[1] - 34, cy); ctx.lineTo(xs[1] - 10, cy); ctx.lineTo(xs[1], cy + 7);
  ctx.lineTo(xs[1] + 10, cy); ctx.lineTo(xs[1] + 34, cy);
  ctx.stroke();
  ctx.fillStyle = "#fff";
  const ba = -f.roll * D2R;
  ctx.beginPath();
  ctx.moveTo(xs[1] + Math.sin(ba) * (r - 8), cy - Math.cos(ba) * (r - 8));
  ctx.lineTo(xs[1] + Math.sin(ba - 0.09) * (r - 20), cy - Math.cos(ba - 0.09) * (r - 20));
  ctx.lineTo(xs[1] + Math.sin(ba + 0.09) * (r - 20), cy - Math.cos(ba + 0.09) * (r - 20));
  ctx.closePath(); ctx.fill();

  // 3 · Altimeter (feet, drum readout).
  const feet = Math.max(0, f.y * 3.281);
  gaugeShell(ctx, xs[2], cy, r, "ALT FT");
  ticks(ctx, xs[2], cy, r, 50, 0, 360, 5);
  needle(ctx, xs[2], cy, r, (feet % 1000) / 1000 * 360, "#ffffff", 0.86);
  needle(ctx, xs[2], cy, r, (feet % 10000) / 10000 * 360, "#ffb020", 0.55);
  ctx.fillStyle = "#0a0f14"; ctx.fillRect(xs[2] - 30, cy + 12, 60, 22);
  ctx.strokeStyle = "#3d4c5a"; ctx.strokeRect(xs[2] - 30, cy + 12, 60, 22);
  ctx.fillStyle = "#7ef0b2"; ctx.font = "800 17px 'Courier New', monospace";
  ctx.fillText(String(Math.round(feet)).padStart(5, "0"), xs[2], cy + 29);

  // 4 · Turn coordinator with inclinometer ball.
  gaugeShell(ctx, xs[3], cy, r, "TURN");
  ctx.save();
  ctx.translate(xs[3], cy - 8);
  ctx.rotate(clamp(f.roll, -40, 40) * D2R * 0.8);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-36, 8); ctx.lineTo(-8, 8); ctx.lineTo(0, -6); ctx.lineTo(8, 8); ctx.lineTo(36, 8);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "#9fb6c6"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(xs[3], cy + 18, 30, 0.25 * Math.PI, 0.75 * Math.PI); ctx.stroke();
  const ballX = xs[3] + clamp(f.roll * 0.55, -24, 24);
  ctx.fillStyle = "#ffb020";
  ctx.beginPath(); ctx.arc(ballX, cy + 40, 7, 0, 7); ctx.fill();

  // 5 · Heading gyro with compass card.
  gaugeShell(ctx, xs[4], cy, r, "HEADING");
  ctx.save();
  ctx.beginPath(); ctx.arc(xs[4], cy, r - 2, 0, 7); ctx.clip();
  ctx.translate(xs[4], cy);
  ctx.rotate(-f.heading * D2R);
  ctx.fillStyle = "#d7e6f0"; ctx.font = "800 16px Arial"; ctx.textAlign = "center";
  const cards = ["N", "3", "6", "E", "12", "15", "S", "21", "24", "W", "30", "33"];
  for (let i = 0; i < 36; i++) {
    const a = i * 10 * D2R;
    ctx.save();
    ctx.rotate(a);
    ctx.fillRect(-1, -r + 4, 2, i % 3 === 0 ? 12 : 7);
    if (i % 3 === 0) ctx.fillText(cards[i / 3], 0, -r + 30);
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = "#ffb020";
  ctx.beginPath();
  ctx.moveTo(xs[4], cy - r + 2); ctx.lineTo(xs[4] - 8, cy - r + 16); ctx.lineTo(xs[4] + 8, cy - r + 16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "800 18px Arial";
  ctx.fillText(String(Math.round(norm360(f.heading))).padStart(3, "0") + "°", xs[4], cy + 30);

  // 6 · Vertical speed (ft/min).
  const fpm = f.vy * 196.85;
  gaugeShell(ctx, xs[5], cy, r, "VERT FT/M");
  ticks(ctx, xs[5], cy, r, 20, -150, 150, 5);
  needle(ctx, xs[5], cy, r, clamp(fpm / 2000, -1, 1) * 150, fpm < -900 ? "#e5484d" : "#ffffff");
  ctx.fillStyle = "#fff"; ctx.font = "800 16px Arial";
  ctx.fillText((fpm >= 0 ? "+" : "") + String(Math.round(fpm / 50) * 50), xs[5], cy + 30);

  drawAnnunciators(ctx, f, panelY, t);
  drawThrottleQuadrant(ctx, f, panelY);
  drawYoke(ctx, f, panelY);
}

// Warning / status lights across the glareshield.
function drawAnnunciators(ctx, f, panelY, t) {
  const blink = Math.sin(t * 7) > 0;
  const lights = [
    ["STALL", f.stalled, "#e5484d", true],
    ["GEAR", f.gearDown, "#37c978", false],
    ["FLAPS " + Math.round(f.flaps * 40) + "°", f.flaps > 0, "#f5b301", false],
    ["FUEL LOW", f.fuel < f.plane.fuel * 0.18, "#e5484d", true],
    ["DAMAGE", f.damage > 25, "#e5484d", f.damage > 60],
    ["BRAKE", f.brakes, "#f5b301", false],
  ];
  ctx.font = "800 13px Arial"; ctx.textAlign = "center";
  lights.forEach(([label, on, color, flash], i) => {
    const x = W / 2 - 300 + i * 120, y = panelY + 8;
    const lit = on && (!flash || blink);
    ctx.fillStyle = lit ? color : "rgba(40,56,72,0.9)";
    roundRect(ctx, x - 54, y - 13, 108, 26, 6); ctx.fill();
    ctx.fillStyle = lit ? "#10161d" : "#6d8496";
    ctx.fillText(label, x, y + 5);
  });
}

function drawThrottleQuadrant(ctx, f, panelY) {
  const x = 96, y = panelY + 52, h = 132;
  ctx.fillStyle = "#141f2a";
  roundRect(ctx, x - 44, y - 18, 92, h + 52, 10); ctx.fill();
  ctx.strokeStyle = "#3d4c5a"; ctx.strokeRect(x - 44, y - 18, 92, h + 52);
  ctx.fillStyle = "#9fb6c6"; ctx.font = "800 12px Arial"; ctx.textAlign = "center";
  ctx.fillText("THROTTLE", x + 2, y - 2);
  ctx.fillStyle = "#0a0f14"; ctx.fillRect(x - 7, y + 8, 14, h);
  const ty = y + 8 + h * (1 - f.throttle);
  ctx.fillStyle = "#e5484d";
  roundRect(ctx, x - 26, ty - 11, 52, 22, 8); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "900 13px Arial";
  ctx.fillText(Math.round(f.throttle * 100) + "%", x, ty + 5);
  // Fuel gauge beside it.
  const fx = x + 30;
  ctx.fillStyle = "#0a0f14"; ctx.fillRect(fx, y + 8, 9, h);
  const frac = clamp(f.fuel / f.plane.fuel, 0, 1);
  ctx.fillStyle = frac < 0.18 ? "#e5484d" : "#37c978";
  ctx.fillRect(fx, y + 8 + h * (1 - frac), 9, h * frac);
  ctx.fillStyle = "#9fb6c6"; ctx.font = "700 10px Arial";
  ctx.fillText("FUEL", fx + 4, y + h + 26);
}

// Yoke that rolls with the aircraft and pushes/pulls with pitch.
function drawYoke(ctx, f, panelY) {
  const cx = W / 2 - 430, cy = panelY + 168;
  ctx.save();
  ctx.translate(cx, cy + clamp(f.pitch, -20, 20) * -0.9);
  ctx.rotate(f.roll * D2R * 0.85);
  ctx.strokeStyle = "#0d141c"; ctx.lineWidth = 17; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-88, -34); ctx.quadraticCurveTo(0, 26, 88, -34); ctx.stroke();
  ctx.strokeStyle = "#2b3947"; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(-88, -34); ctx.quadraticCurveTo(0, 26, 88, -34); ctx.stroke();
  ctx.fillStyle = "#1a2531";
  roundRect(ctx, -34, -22, 68, 42, 10); ctx.fill();
  ctx.strokeStyle = "#3d4c5a"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#f5b301"; ctx.font = "900 19px Arial"; ctx.textAlign = "center";
  ctx.fillText("A", 0, 6);
  ctx.restore();
  ctx.fillStyle = "#54687a";
  ctx.fillRect(cx - 9, cy + 8, 18, 60);
}

// Small placard naming the aircraft on the panel, like a real registration.
export function drawPlacard(ctx, name) {
  ctx.fillStyle = "#0d141c";
  roundRect(ctx, W - 232, H - 52, 196, 34, 7); ctx.fill();
  ctx.strokeStyle = "#3d4c5a"; ctx.stroke();
  ctx.fillStyle = "#cfe6f5";
  ctx.font = "800 15px Arial"; ctx.textAlign = "center";
  ctx.fillText(name.toUpperCase(), W - 134, H - 30);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
