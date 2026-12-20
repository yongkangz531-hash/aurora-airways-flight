// render.js — pseudo-3D canvas renderer: heightfield archipelago, lit
// runways with PAPI, towns, lighthouses, golden rings, chase-view aircraft.
// A pinhole camera built from heading/pitch/roll projects the whole world.

import { ISLANDS, terrainHeight, terrainColor, runwayElevation } from "./world.js";
import { clamp } from "./aircraft.js";

export const W = 1280, H = 720;
const D2R = Math.PI / 180;

export const SKIES = {
  day:   { top: "#2f7fc4", mid: "#79b5d8", low: "#cfe8f2", sun: "#fff3c4", fog: [150, 195, 220], light: 1.0, sea: "#1d6f9e", seaHi: "#3d97c4" },
  dusk:  { top: "#2c3a6e", mid: "#b45a7a", low: "#f7b267", sun: "#ffd98a", fog: [205, 150, 140], light: 0.78, sea: "#2a5d84", seaHi: "#c97b5a" },
  night: { top: "#050d1f", mid: "#0d2140", low: "#1d3a5f", sun: "#e8f0ff", fog: [26, 48, 80], light: 0.42, sea: "#0a2c47", seaHi: "#1d4d73" },
  storm: { top: "#232c38", mid: "#45525f", low: "#7d8b96", sun: "#cfd8de", fog: [110, 124, 134], light: 0.6, sea: "#274b5e", seaHi: "#4d7387" },
};

export class Camera {
  constructor() { this.f = 620; }
  // Place camera behind (chase) or inside (cockpit) the aircraft.
  place(f, mode, t) {
    const h = f.heading * D2R, p = f.pitch * D2R, r = f.roll * D2R;
    const fwd = { x: Math.sin(h) * Math.cos(p), y: Math.sin(p), z: Math.cos(h) * Math.cos(p) };
    const right0 = { x: Math.cos(h), y: 0, z: -Math.sin(h) };
    const up0 = cross(fwd, right0); // fwd x right = up (right-handed, y-up)
    const right = add(scale(right0, Math.cos(r)), scale(up0, Math.sin(r)));
    const up = add(scale(up0, Math.cos(r)), scale(right0, -Math.sin(r)));
    this.fwd = fwd; this.right = right; this.up = up;
    if (mode === "cockpit") {
      this.pos = { x: f.x + fwd.x * 3, y: f.y + 2.6, z: f.z + fwd.z * 3 };
      this.f = 560;
    } else {
      const back = 34, lift = 9.5;
      this.pos = {
        x: f.x - fwd.x * back + Math.sin(t * 0.7) * 0.4,
        y: f.y - fwd.y * back * 0.55 + lift,
        z: f.z - fwd.z * back,
      };
      this.f = 620;
    }
  }
  project(x, y, z) {
    const dx = x - this.pos.x, dy = y - this.pos.y, dz = z - this.pos.z;
    const cx = dx * this.right.x + dy * this.right.y + dz * this.right.z;
    const cy = dx * this.up.x + dy * this.up.y + dz * this.up.z;
    const cz = dx * this.fwd.x + dy * this.fwd.y + dz * this.fwd.z;
    if (cz < 2) return null;
    return { x: W / 2 + (this.f * cx) / cz, y: H / 2 - (this.f * cy) / cz, z: cz, s: this.f / cz };
  }
}

function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}
function scale(v, s) { return { x: v.x * s, y: v.y * s, z: v.z * s }; }
function add(a, b) { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; }

function shade(rgb, light, fog, fogAmt) {
  const r = Math.round((rgb[0] * light) * (1 - fogAmt) + fog[0] * fogAmt);
  const g = Math.round((rgb[1] * light) * (1 - fogAmt) + fog[1] * fogAmt);
  const b = Math.round((rgb[2] * light) * (1 - fogAmt) + fog[2] * fogAmt);
  return `rgb(${r},${g},${b})`;
}

// Deterministic pseudo-random for stars/clouds.
function hash(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }

export function drawSky(ctx, sky, cam, t, timeOfDay) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, sky.top); grad.addColorStop(0.55, sky.mid); grad.addColorStop(1, sky.low);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Sun / moon positioned in world space so it swings as you turn.
  const sunAz = timeOfDay === "night" ? 210 : timeOfDay === "dusk" ? 262 : 135;
  const sunEl = timeOfDay === "night" ? 38 : timeOfDay === "dusk" ? 6 : 42;
  const sa = sunAz * D2R, se = sunEl * D2R, R = 20000;
  const sp = cam.project(
    cam.pos.x + Math.sin(sa) * Math.cos(se) * R,
    cam.pos.y + Math.sin(se) * R,
    cam.pos.z + Math.cos(sa) * Math.cos(se) * R);
  if (sp) {
    const glow = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, timeOfDay === "day" ? 190 : 120);
    glow.addColorStop(0, sky.sun); glow.addColorStop(0.18, sky.sun + "cc"); glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.fillRect(sp.x - 200, sp.y - 200, 400, 400);
    ctx.fillStyle = sky.sun;
    ctx.beginPath(); ctx.arc(sp.x, sp.y, timeOfDay === "night" ? 26 : 34, 0, 7); ctx.fill();
    if (timeOfDay === "night") { // crescent shadow
      ctx.fillStyle = sky.top;
      ctx.beginPath(); ctx.arc(sp.x + 13, sp.y - 6, 22, 0, 7); ctx.fill();
    }
  }
  if (timeOfDay === "night" || timeOfDay === "dusk") {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 130; i++) {
      const x = hash(i * 3 + 1) * W, y = hash(i * 7 + 2) * H * 0.55;
      const tw = 0.5 + 0.5 * Math.sin(t * 2 + i);
      ctx.globalAlpha = (timeOfDay === "night" ? 0.9 : 0.35) * tw;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // Drifting cloud puffs, projected so they parallax past the wings.
  for (let i = 0; i < 26; i++) {
    const cx = ((hash(i * 13) * 24000 - 12000 + t * 14) % 24000 + 24000) % 24000 - 12000;
    const cz = hash(i * 29) * 24000 - 12000;
    const cy = 620 + hash(i * 7) * 420;
    const p = cam.project(cx, cy, cz);
    if (!p || p.z > 15000) continue;
    const s = clamp(p.s * 260, 8, 300);
    ctx.fillStyle = timeOfDay === "night" ? "rgba(30,48,78,0.75)"
      : timeOfDay === "dusk" ? "rgba(250,190,160,0.8)" : "rgba(255,255,255,0.88)";
    for (const [ox, oy, rr] of [[0, 0, 1], [-0.7, 0.14, 0.66], [0.72, 0.1, 0.72], [0.2, -0.24, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.4, s * rr, s * rr * 0.36, 0, 0, 7);
      ctx.fill();
    }
  }
}

// Terrain + sea as a projected heightfield grid around the camera, painter
// sorted far-to-near. Cell size grows with altitude so the horizon fills.
export function drawTerrain(ctx, cam, sky, t, timeOfDay) {
  // Sea base below the horizon line so grid holes near the camera never
  // show sky under the aircraft.
  const fh = Math.hypot(cam.fwd.x, cam.fwd.z) || 1;
  const hx = cam.fwd.x / fh, hz = cam.fwd.z / fh;
  const rx = -hz, rz = hx;
  const far = 30000;
  const hl = cam.project(cam.pos.x + hx * far - rx * far, 0, cam.pos.z + hz * far - rz * far);
  const hr = cam.project(cam.pos.x + hx * far + rx * far, 0, cam.pos.z + hz * far + rz * far);
  ctx.fillStyle = sky.sea;
  ctx.beginPath();
  if (hl && hr) {
    ctx.moveTo(hl.x, hl.y); ctx.lineTo(hr.x, hr.y);
    ctx.lineTo(W + 400, H + 400); ctx.lineTo(-400, H + 400);
  } else {
    ctx.rect(0, H * 0.45, W, H * 0.55);
  }
  ctx.closePath(); ctx.fill();
  const alt = Math.max(60, cam.pos.y);
  const cell = clamp(alt * 0.55, 90, 420);
  const N = 30; // 30x30 cells
  const half = (N * cell) / 2;
  const baseX = Math.round(cam.pos.x / cell) * cell;
  const baseZ = Math.round(cam.pos.z / cell) * cell;
  const quads = [];
  // Sample heights once into a grid.
  const hs = [];
  for (let i = 0; i <= N; i++) {
    hs.push([]);
    for (let j = 0; j <= N; j++) {
      hs[i].push(terrainHeight(baseX - half + i * cell, baseZ - half + j * cell));
    }
  }
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const x0 = baseX - half + i * cell, z0 = baseZ - half + j * cell;
      const h00 = hs[i][j], h10 = hs[i + 1][j], h11 = hs[i + 1][j + 1], h01 = hs[i][j + 1];
      const hAvg = (h00 + h10 + h11 + h01) / 4;
      const cx = x0 + cell / 2, cz = z0 + cell / 2;
      const dist = Math.hypot(cx - cam.pos.x, cz - cam.pos.z);
      quads.push({ x0, z0, h00, h10, h11, h01, hAvg, dist });
    }
  }
  quads.sort((a, b) => b.dist - a.dist);
  for (const q of quads) {
    const sea = q.hAvg < 0.8;
    const y = sea ? 0 : null;
    const pts = [
      cam.project(q.x0, y ?? Math.max(q.h00, 0), q.z0),
      cam.project(q.x0 + cell, y ?? Math.max(q.h10, 0), q.z0),
      cam.project(q.x0 + cell, y ?? Math.max(q.h11, 0), q.z0 + cell),
      cam.project(q.x0, y ?? Math.max(q.h01, 0), q.z0 + cell),
    ];
    if (pts.some((p) => !p)) continue;
    const fogAmt = clamp(q.dist / 13500, 0, 0.92);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < 4; k++) ctx.lineTo(pts[k].x, pts[k].y);
    ctx.closePath();
    if (sea) {
      // Animated sparkle: checker of two sea tones drifting with time.
      const wave = Math.sin(q.x0 * 0.01 + q.z0 * 0.013 + t * 1.6) > 0.55;
      ctx.fillStyle = shade(hexRgb(wave ? sky.seaHi : sky.sea), 1, sky.fog, fogAmt);
    } else {
      const slope = Math.abs(q.h10 - q.h01) / cell;
      const rgb = terrainColor(q.hAvg, slope);
      // Per-cell tonal variation breaks up the flat-shaded look.
      const vary = 0.92 + hash(q.x0 * 0.37 + q.z0 * 0.73) * 0.16;
      const lit = sky.light * vary * (1 - clamp(slope * 0.55, 0, 0.4));
      ctx.fillStyle = shade(rgb, lit, sky.fog, fogAmt);
    }
    ctx.fill();
  }
  // Distant island silhouettes beyond the grid so the horizon is never empty.
  for (const isl of ISLANDS) {
    const d = Math.hypot(isl.x - cam.pos.x, isl.z - cam.pos.z);
    if (d < half * 0.92) continue;
    const base = cam.project(isl.x, 0, isl.z);
    const top = cam.project(isl.x, isl.peak, isl.z);
    if (!base || !top) continue;
    const wHalf = clamp((isl.radius * cam.f) / base.z, 4, 900);
    ctx.fillStyle = shade(terrainColor(isl.peak * 0.5, 0), sky.light, sky.fog, clamp(d / 15000, 0.25, 0.9));
    ctx.beginPath();
    ctx.moveTo(base.x - wHalf, base.y);
    ctx.quadraticCurveTo(base.x - wHalf * 0.35, top.y, base.x, top.y);
    ctx.quadraticCurveTo(base.x + wHalf * 0.35, top.y, base.x + wHalf, base.y);
    ctx.closePath(); ctx.fill();
  }
}

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

// Runways: asphalt strip, threshold bars, centreline, edge lights, PAPI.
export function drawRunways(ctx, cam, sky, t, timeOfDay) {
  for (const isl of ISLANDS) {
    const r = isl.runway;
    const d = Math.hypot(r.x - cam.pos.x, r.z - cam.pos.z);
    if (d > 9000) continue;
    const elev = runwayElevation(isl) + 0.6;
    const px = -r.dz, pz = r.dx; // across vector
    const corner = (along, across) => cam.project(
      r.x + r.dx * along + px * across, elev, r.z + r.dz * along + pz * across);
    const c = [corner(-r.length / 2, -r.width / 2), corner(r.length / 2, -r.width / 2),
               corner(r.length / 2, r.width / 2), corner(-r.length / 2, r.width / 2)];
    if (c.some((p) => !p)) continue;
    const fogAmt = clamp(d / 12000, 0, 0.85);
    ctx.beginPath();
    ctx.moveTo(c[0].x, c[0].y);
    for (let k = 1; k < 4; k++) ctx.lineTo(c[k].x, c[k].y);
    ctx.closePath();
    ctx.fillStyle = shade([52, 56, 62], sky.light, sky.fog, fogAmt);
    ctx.fill();
    ctx.strokeStyle = shade([240, 244, 248], sky.light, sky.fog, fogAmt);
    ctx.lineWidth = Math.max(1, 260 / d * 4);
    ctx.stroke();
    // Centreline dashes + threshold piano keys.
    ctx.fillStyle = shade([245, 248, 250], sky.light, sky.fog, fogAmt);
    for (let a = -r.length / 2 + 40; a < r.length / 2 - 30; a += 64) {
      const p1 = corner(a, -1.4), p2 = corner(a + 34, -1.4), p3 = corner(a + 34, 1.4), p4 = corner(a, 1.4);
      if (!p1 || !p2 || !p3 || !p4) continue;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
      ctx.closePath(); ctx.fill();
    }
    // Edge lights (always on, glorious at night) + green threshold / red end.
    const nightBoost = timeOfDay === "day" ? 0.55 : 1;
    for (let a = -r.length / 2; a <= r.length / 2; a += r.length / 12) {
      for (const side of [-1, 1]) {
        const p = corner(a, side * (r.width / 2 + 3));
        if (!p) continue;
        const s = clamp(900 / p.z, 1.2, 7) * nightBoost;
        ctx.fillStyle = "#ffe9a8";
        ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, 7); ctx.fill();
      }
    }
    // PAPI: four boxes beside the near threshold, white/red by glide angle.
    const glide = Math.atan2(Math.max(0, cam.pos.y - elev), Math.max(60, d)) * 57.3;
    for (let i = 0; i < 4; i++) {
      const p = corner(-r.length / 2 + 90, -(r.width / 2 + 14 + i * 9));
      if (!p) continue;
      const white = glide > 2.2 + i * 0.55;
      const s = clamp(1400 / p.z, 2, 11);
      ctx.fillStyle = white ? "#ffffff" : "#ff3b30";
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    // Airport label when close enough to matter.
    if (d < 5200) {
      const p = cam.project(r.x, elev + 46, r.z);
      if (p) {
        ctx.font = `700 ${clamp(9000 / d, 11, 20)}px "Segoe UI", Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(8,24,40,0.55)";
        const label = `${isl.name} · ${isl.code}`;
        const w = ctx.measureText(label).width + 16;
        ctx.fillRect(p.x - w / 2, p.y - 15, w, 22);
        ctx.fillStyle = "#eaf6ff";
        ctx.fillText(label, p.x, p.y + 1);
      }
    }
  }
}

// Towns, trees, boats, lighthouses as depth-sorted billboards.
export function drawDecor(ctx, cam, sky, decor, t, timeOfDay) {
  const items = [];
  const push = (x, y, z, kind, obj) => {
    const d = Math.hypot(x - cam.pos.x, z - cam.pos.z);
    if (d < 6500) items.push({ x, y, z, kind, obj, d });
  };
  for (const hse of decor.houses) push(hse.x, hse.h, hse.z, "house", hse);
  for (const tr of decor.trees) push(tr.x, tr.h, tr.z, "tree", tr);
  for (const b of decor.boats) push(b.x, 0, b.z, "boat", b);
  for (const isl of ISLANDS) {
    const lh = isl.lighthouse;
    push(lh.x, Math.max(2, terrainHeight(lh.x, lh.z)), lh.z, "lighthouse", isl);
  }
  items.sort((a, b) => b.d - a.d);
  const houseColors = ["#e8dcc8", "#d9a679", "#b8c9d9", "#e5b8a2", "#cfe0c3", "#f0e6d2"];
  for (const it of items) {
    const p = cam.project(it.x, it.y, it.z);
    if (!p) continue;
    const fogAmt = clamp(it.d / 11000, 0, 0.85);
    if (it.kind === "tree") {
      const s = clamp(p.s * it.obj.s, 1, 46);
      ctx.fillStyle = shade([38, 96, 52], sky.light, sky.fog, fogAmt);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s * 1.9);
      ctx.lineTo(p.x - s * 0.55, p.y);
      ctx.lineTo(p.x + s * 0.55, p.y);
      ctx.closePath(); ctx.fill();
    } else if (it.kind === "house") {
      const w = clamp(p.s * it.obj.w, 1.5, 90);
      const hgt = clamp(p.s * it.obj.tall, 1.5, 110);
      ctx.fillStyle = shade(hexRgb(houseColors[it.obj.hue]), sky.light, sky.fog, fogAmt);
      ctx.fillRect(p.x - w / 2, p.y - hgt, w, hgt);
      ctx.fillStyle = shade([150, 74, 54], sky.light, sky.fog, fogAmt);
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.62, p.y - hgt);
      ctx.lineTo(p.x, p.y - hgt - w * 0.34);
      ctx.lineTo(p.x + w * 0.62, p.y - hgt);
      ctx.closePath(); ctx.fill();
      if (timeOfDay !== "day" && w > 7) { // lit windows
        ctx.fillStyle = "#ffd98a";
        for (let wy = 0; wy < 3; wy++) for (let wx = 0; wx < 3; wx++) {
          if (hash(it.obj.x + wx * 9 + wy * 31) > 0.45) {
            ctx.fillRect(p.x - w / 2 + 3 + wx * (w / 3), p.y - hgt + 4 + wy * (hgt / 3.4), 3.4, 4.4);
          }
        }
      }
    } else if (it.kind === "boat") {
      const s = clamp(p.s * it.obj.s, 2, 70);
      ctx.fillStyle = shade([240, 244, 246], sky.light, sky.fog, fogAmt);
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y); ctx.lineTo(p.x + s, p.y);
      ctx.lineTo(p.x + s * 0.7, p.y + s * 0.22); ctx.lineTo(p.x - s * 0.7, p.y + s * 0.22);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade([200, 60, 50], sky.light, sky.fog, fogAmt);
      ctx.fillRect(p.x - s * 0.25, p.y - s * 0.4, s * 0.5, s * 0.4);
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(p.x - s * 1.7, p.y + s * 0.3); ctx.lineTo(p.x - s, p.y + s * 0.22); ctx.stroke();
    } else if (it.kind === "lighthouse") {
      const isl = it.obj;
      const s = clamp(p.s * 44, 3, 150);
      const wdt = s * 0.16;
      for (let band = 0; band < 5; band++) {
        ctx.fillStyle = shade(band % 2 ? [214, 48, 49] : [245, 246, 248], sky.light, sky.fog, fogAmt);
        const y0 = p.y - (s / 5) * (band + 1), y1 = p.y - (s / 5) * band;
        const taper = 1 - band * 0.07;
        ctx.fillRect(p.x - wdt * taper, y0, wdt * 2 * taper, y1 - y0 + 1);
      }
      ctx.fillStyle = "#22303c";
      ctx.fillRect(p.x - wdt * 0.8, p.y - s - s * 0.09, wdt * 1.6, s * 0.09);
      // Rotating beam, strongest at dusk/night.
      const beamA = t * 0.55 + isl.lighthouse.phase;
      const lampY = p.y - s - s * 0.04;
      const beamLen = clamp(p.s * 520, 20, 460);
      const alpha = timeOfDay === "day" ? 0.10 : 0.34;
      const grad = ctx.createLinearGradient(p.x, lampY, p.x + Math.cos(beamA) * beamLen, lampY + Math.sin(beamA) * beamLen * 0.16);
      grad.addColorStop(0, `rgba(255,240,180,${alpha})`);
      grad.addColorStop(1, "rgba(255,240,180,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(p.x, lampY);
      ctx.lineTo(p.x + Math.cos(beamA) * beamLen, lampY + Math.sin(beamA) * beamLen * 0.16 - beamLen * 0.05);
      ctx.lineTo(p.x + Math.cos(beamA) * beamLen, lampY + Math.sin(beamA) * beamLen * 0.16 + beamLen * 0.05);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#fff2b0";
      ctx.beginPath(); ctx.arc(p.x, lampY, Math.max(2, s * 0.055), 0, 7); ctx.fill();
    }
  }
}

// Objective markers: golden rings, drop targets, rescue raft, fire, leader.
export function drawObjective(ctx, cam, obj, t, opts = {}) {
  if (!obj) return;
  const p = cam.project(obj.x, obj.y, obj.z);
  if (!p) return;
  const pulse = 1 + Math.sin(t * 3.2) * 0.05;
  if (obj.kind === "ring" || obj.kind === "photo" || obj.kind === "formation") {
    const r = clamp(p.s * (obj.r || 60) * pulse, 8, 560);
    ctx.save();
    ctx.strokeStyle = "rgba(245,179,1,0.35)";
    ctx.lineWidth = clamp(r * 0.16, 3, 26);
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = "#f5b301";
    ctx.lineWidth = clamp(r * 0.07, 2, 12);
    ctx.setLineDash([r * 0.35, r * 0.14]);
    ctx.lineDashOffset = -t * 60;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    // Corner chevrons point the way in.
    ctx.fillStyle = "#ffe9a8";
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + t * 0.8;
      const cx = p.x + Math.cos(a) * r * 1.18, cy = p.y + Math.sin(a) * r * 1.18;
      ctx.beginPath(); ctx.arc(cx, cy, clamp(r * 0.05, 2, 9), 0, 7); ctx.fill();
    }
    ctx.restore();
  } else if (obj.kind === "drop" || obj.kind === "fire" || obj.kind === "rescue") {
    const groundY = obj.kind === "rescue" ? 0 : Math.max(0, terrainHeight(obj.x, obj.z));
    const g = cam.project(obj.x, groundY, obj.z);
    if (g) {
      const r = clamp(g.s * (obj.r || 120) * pulse, 10, 520);
      ctx.strokeStyle = obj.kind === "fire" ? "#ff7b33" : obj.kind === "rescue" ? "#ff5252" : "#39d98a";
      ctx.lineWidth = clamp(r * 0.05, 2, 9);
      ctx.beginPath(); ctx.ellipse(g.x, g.y, r, r * 0.34, 0, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(g.x, g.y, r * 0.55, r * 0.19, 0, 0, 7); ctx.stroke();
      // Smoke / flame column so the target reads from kilometres away.
      for (let i = 0; i < 7; i++) {
        const fy = g.y - i * clamp(g.s * 26, 3, 42) - Math.sin(t * 2 + i) * 4;
        const fr = clamp(g.s * (20 + i * 7), 3, 70);
        ctx.fillStyle = obj.kind === "fire"
          ? `rgba(255,${120 - i * 12},40,${0.55 - i * 0.06})`
          : `rgba(240,240,240,${0.4 - i * 0.045})`;
        ctx.beginPath(); ctx.arc(g.x + Math.sin(t + i * 1.3) * fr * 0.3, fy, fr, 0, 7); ctx.fill();
      }
      if (obj.kind === "rescue") { // orange raft + flare
        const s = clamp(g.s * 22, 4, 60);
        ctx.fillStyle = "#ff7b1c";
        ctx.beginPath(); ctx.ellipse(g.x, g.y, s, s * 0.32, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.arc(g.x, g.y - s * 0.5, s * 0.16, 0, 7); ctx.fill();
      }
    }
  }
  // Vertical light pillar + label for the active objective.
  const top = cam.project(obj.x, obj.y + 240, obj.z);
  if (top && p) {
    const grad = ctx.createLinearGradient(0, top.y, 0, p.y);
    grad.addColorStop(0, "rgba(245,179,1,0)");
    grad.addColorStop(1, "rgba(245,179,1,0.5)");
    ctx.fillStyle = grad;
    ctx.fillRect(p.x - 3, top.y, 6, Math.max(0, p.y - top.y));
  }
}

// The player's aircraft in chase view, drawn from behind-below, banked.
export function drawChasePlane(ctx, f, accent, t) {
  const p = f.plane;
  ctx.save();
  ctx.translate(W / 2, H * 0.62);
  ctx.rotate(-f.roll * D2R * 0.82);
  const bob = Math.sin(t * 2.1) * 2;
  ctx.translate(0, bob);
  const body = p.body, acc = accent || p.accent;
  const span = p.id === "condor" ? 470 : p.id === "kestrel" ? 380 : 430;

  // Wings (with flap deflection + aileron hints).
  const flapDrop = f.flaps * 7;
  for (const side of [-1, 1]) {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(side * 26, -6);
    ctx.lineTo(side * span / 2, 16 + flapDrop);
    ctx.lineTo(side * span / 2, 34 + flapDrop);
    ctx.lineTo(side * 30, 26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = acc;
    ctx.beginPath();
    ctx.moveTo(side * span * 0.36, 10 + flapDrop * 0.8);
    ctx.lineTo(side * span / 2, 16 + flapDrop);
    ctx.lineTo(side * span / 2, 34 + flapDrop);
    ctx.lineTo(side * span * 0.36, 26 + flapDrop * 0.8);
    ctx.closePath(); ctx.fill();
    // Nav light: red left, green right.
    ctx.fillStyle = side < 0 ? "#ff3b30" : "#2ee66b";
    ctx.beginPath(); ctx.arc(side * span / 2, 25 + flapDrop, 5, 0, 7); ctx.fill();
    ctx.fillStyle = side < 0 ? "rgba(255,59,48,0.3)" : "rgba(46,230,107,0.3)";
    ctx.beginPath(); ctx.arc(side * span / 2, 25 + flapDrop, 13, 0, 7); ctx.fill();
  }
  if (p.id === "albatross") { // floats
    for (const side of [-1, 1]) {
      ctx.fillStyle = acc;
      ctx.beginPath();
      ctx.ellipse(side * 74, 74, 17, 44, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = "#5a6b76"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(side * 40, 34); ctx.lineTo(side * 74, 52); ctx.stroke();
    }
  }
  // Fuselage.
  const fus = ctx.createLinearGradient(-44, 0, 44, 0);
  fus.addColorStop(0, shadeHex(body, 0.72)); fus.addColorStop(0.5, body); fus.addColorStop(1, shadeHex(body, 0.8));
  ctx.fillStyle = fus;
  ctx.beginPath();
  ctx.ellipse(0, 6, 44, 74, 0, 0, 7); ctx.fill();
  ctx.fillStyle = acc;
  ctx.beginPath(); ctx.ellipse(0, 52, 40, 20, 0, 0, Math.PI); ctx.fill();
  // Canopy glass with a sky reflection streak.
  const can = ctx.createLinearGradient(0, -58, 0, -6);
  can.addColorStop(0, "#bfe6f7"); can.addColorStop(0.45, p.canopy); can.addColorStop(1, "#12242f");
  ctx.fillStyle = can;
  ctx.beginPath(); ctx.ellipse(0, -30, 27, 34, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath(); ctx.ellipse(-9, -44, 7, 16, -0.4, 0, 7); ctx.fill();
  // Tailplane + fin with accent flash.
  for (const side of [-1, 1]) {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(side * 10, 66);
    ctx.lineTo(side * 118, 84);
    ctx.lineTo(side * 118, 96);
    ctx.lineTo(side * 12, 84);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = acc;
  ctx.beginPath();
  ctx.moveTo(-7, 44); ctx.lineTo(0, -6); ctx.lineTo(9, 44); ctx.lineTo(9, 78); ctx.lineTo(-7, 78);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "900 17px Arial"; ctx.textAlign = "center";
  ctx.fillText("A", 1, 52);
  // Gear legs + wheels when down.
  if (f.gearDown && p.gear !== "floats") {
    ctx.strokeStyle = "#3c4852"; ctx.lineWidth = 6;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 30, 44); ctx.lineTo(side * 52, 88); ctx.stroke();
      ctx.fillStyle = "#1c2228";
      ctx.beginPath(); ctx.ellipse(side * 54, 96, 11, 15, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#9fb2bf";
      ctx.beginPath(); ctx.arc(side * 54, 96, 4.5, 0, 7); ctx.fill();
    }
  }
  // Prop blur disc (twin for the Condor, none for the Kestrel jet).
  if (p.id !== "kestrel") {
    const props = p.id === "condor" ? [-118, 118] : [0];
    for (const px of props) {
      const py = p.id === "condor" ? 8 : -66;
      ctx.fillStyle = "rgba(30,38,46,0.20)";
      ctx.beginPath(); ctx.ellipse(px, py, 56, 15, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(30,38,46,0.5)"; ctx.lineWidth = 4;
      const a = f.propAngle;
      ctx.beginPath();
      ctx.moveTo(px - Math.cos(a) * 54, py - Math.sin(a) * 13);
      ctx.lineTo(px + Math.cos(a) * 54, py + Math.sin(a) * 13);
      ctx.stroke();
    }
  } else { // jet exhaust shimmer
    const grad = ctx.createRadialGradient(0, 78, 2, 0, 78, 34 + f.throttle * 40);
    grad.addColorStop(0, "rgba(140,210,255,0.75)");
    grad.addColorStop(1, "rgba(140,210,255,0)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(0, 84, 20, 30 + f.throttle * 34, 0, 0, 7); ctx.fill();
  }
  // Strobe.
  if (Math.sin(t * 6) > 0.92) {
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath(); ctx.arc(0, 80, 6, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// Another aircraft in the world (formation leader), simple billboard.
export function drawTrafficPlane(ctx, cam, pos, heading, color, t) {
  const p = cam.project(pos.x, pos.y, pos.z);
  if (!p) return;
  const s = clamp(p.s * 26, 4, 190);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.sin(t * 0.5) * 0.18);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.16, s * 0.5, 0, 0, 7); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-s, s * 0.08); ctx.lineTo(s, s * 0.08); ctx.lineTo(s * 0.82, s * 0.3); ctx.lineTo(-s * 0.82, s * 0.3);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#f5b301";
  ctx.beginPath(); ctx.moveTo(-s * 0.45, s * 0.52); ctx.lineTo(s * 0.45, s * 0.52); ctx.lineTo(s * 0.3, s * 0.68); ctx.lineTo(-s * 0.3, s * 0.68);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ff3b30";
  ctx.beginPath(); ctx.arc(-s, s * 0.16, Math.max(2, s * 0.05), 0, 7); ctx.fill();
  ctx.fillStyle = "#2ee66b";
  ctx.beginPath(); ctx.arc(s, s * 0.16, Math.max(2, s * 0.05), 0, 7); ctx.fill();
  ctx.restore();
}

// Rain streaks for storm missions.
export function drawRain(ctx, t, intensity) {
  ctx.strokeStyle = "rgba(200,220,235,0.45)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const n = Math.floor(240 * intensity);
  for (let i = 0; i < n; i++) {
    const x = ((hash(i * 3) * W + t * 260) % W + W) % W;
    const y = ((hash(i * 11) * H + t * 980) % H + H) % H;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
}

// Vignette to seat the HUD over the scene without dimming the centre.
export function drawVignette(ctx) {
  const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(4,12,22,0.34)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}

function shadeHex(hex, f) {
  const [r, g, b] = hexRgb(hex);
  return `rgb(${Math.round(r * f)},${Math.round(g * f)},${Math.round(b * f)})`;
}
