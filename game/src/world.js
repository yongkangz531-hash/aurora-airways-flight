// world.js — the Aurora Archipelago: 12 named islands, each with a town, a
// lighthouse and a lit runway, laid out over a heightfield sea. Everything is
// deterministic (seeded), so the map, the minimap and the logbook always agree.

export const WORLD = { size: 26000, seaLevel: 0 };

// Small seeded PRNG so towns/trees are identical on every load.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// name, x, z (metres, x east / z north), radius, peak height, runway heading
// (degrees), town size, palette seed. Runways sit on the flattest shore.
const ISLAND_DEFS = [
  ["Aurora Cay",      0,      0, 2100, 190,  90, 46, 11],
  ["Kestrel Rock",   -5200,  3400, 1500, 330,  40, 26, 23],
  ["Brine Harbor",    4800,  3000, 1800, 150, 130, 38, 37],
  ["Lantern Isle",   -3400, -4200, 1350, 240,  75, 22, 41],
  ["Saffron Shoal",   3900, -4600, 1650, 120, 170, 30, 53],
  ["Vesper Peak",    -8600,  -600, 1900, 520,  20, 18, 67],
  ["Mermaid Atoll",   8600,   600, 2200,  90, 105, 34, 71],
  ["Cinder Cove",    -7200,  7600, 1450, 380, 155, 20, 83],
  ["Juniper Holm",    7000,  8200, 1750, 210,  60, 32, 97],
  ["Stormwatch",      -900,  9800, 1600, 300, 115, 24, 103],
  ["Emberfall",       1200, -9600, 1850, 440,  85, 28, 109],
  ["Northlight",     -9800, -8200, 1550, 260, 145, 16, 127],
];

export const ISLANDS = ISLAND_DEFS.map((d, i) => {
  const [name, x, z, radius, peak, rwyHdg, town, seed] = d;
  const rad = (rwyHdg * Math.PI) / 180;
  // Runway centre offset toward the shore so the strip is near-flat.
  const rx = x + Math.cos(rad + Math.PI / 2) * radius * 0.34;
  const rz = z + Math.sin(rad + Math.PI / 2) * radius * 0.34;
  return {
    id: i, name, x, z, radius, peak, seed,
    code: name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 3),
    runway: {
      x: rx, z: rz, hdg: rwyHdg, length: 620 + (i % 4) * 90, width: 34,
      dx: Math.sin(rad), dz: Math.cos(rad), // unit vector along the strip
    },
    townSize: town,
    lighthouse: {
      x: x + Math.cos(seed) * radius * 0.82,
      z: z + Math.sin(seed) * radius * 0.82,
      phase: seed * 0.37,
    },
  };
});

// Height of one island's dome at distance d from its centre.
function dome(isl, d) {
  if (d >= isl.radius) return 0;
  const t = 1 - d / isl.radius;
  return isl.peak * Math.pow(t, 1.65);
}

// Terrain height (metres above sea) at world x,z. Runway pads are flattened.
export function terrainHeight(x, z) {
  let h = -14; // seabed
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > isl.radius * isl.radius * 1.44) continue;
    const d = Math.sqrt(d2);
    // Gentle ridging so islands are not perfect cones.
    const ridge = 1 + 0.16 * Math.sin(Math.atan2(dz, dx) * 3 + isl.seed)
                    + 0.09 * Math.sin(x * 0.004 + isl.seed) * Math.cos(z * 0.0035);
    h = Math.max(h, dome(isl, d) * ridge - 6);
  }
  // Flatten an apron around every runway so landings are fair.
  for (const isl of ISLANDS) {
    const r = isl.runway;
    const px = x - r.x, pz = z - r.z;
    const along = px * r.dx + pz * r.dz;
    const across = -px * r.dz + pz * r.dx;
    const la = Math.abs(along) / (r.length * 0.72);
    const lc = Math.abs(across) / 130;
    const m = Math.max(la, lc);
    if (m < 1) {
      const pad = runwayElevation(isl);
      const blend = m < 0.55 ? 1 : 1 - (m - 0.55) / 0.45;
      h = h * (1 - blend) + pad * blend;
    }
  }
  return h;
}

// The flat elevation of an island's runway pad (sampled once, cached).
const padCache = new Map();
export function runwayElevation(isl) {
  if (!padCache.has(isl.id)) {
    const r = isl.runway;
    const dx = r.x - isl.x, dz = r.z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    padCache.set(isl.id, Math.max(4, dome(isl, d) - 6));
  }
  return padCache.get(isl.id);
}

// Is (x,z) on a runway strip? Returns { isl, along, across } or null.
export function onRunway(x, z) {
  for (const isl of ISLANDS) {
    const r = isl.runway;
    const px = x - r.x, pz = z - r.z;
    const along = px * r.dx + pz * r.dz;
    const across = -px * r.dz + pz * r.dx;
    if (Math.abs(along) <= r.length / 2 && Math.abs(across) <= r.width / 2) {
      return { isl, along, across };
    }
  }
  return null;
}

export function nearestIsland(x, z) {
  let best = ISLANDS[0], bd = Infinity;
  for (const isl of ISLANDS) {
    const d = (x - isl.x) ** 2 + (z - isl.z) ** 2;
    if (d < bd) { bd = d; best = isl; }
  }
  return best;
}

// Pre-scattered decoration: town houses, harbour boats, pine trees, rocks.
// Built once with per-island seeds; render.js projects them as billboards.
export function buildDecor() {
  const houses = [], trees = [], boats = [], rocks = [];
  for (const isl of ISLANDS) {
    const rand = rng(isl.seed * 7919);
    for (let i = 0; i < isl.townSize; i++) {
      const a = rand() * Math.PI * 2;
      const d = isl.radius * (0.30 + rand() * 0.42);
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h < 3 || onRunway(x, z)) continue;
      houses.push({ x, z, h, w: 14 + rand() * 16, tall: 10 + rand() * 22,
                    hue: Math.floor(rand() * 6), isl: isl.id });
    }
    for (let i = 0; i < 90; i++) {
      const a = rand() * Math.PI * 2;
      const d = isl.radius * (0.15 + rand() * 0.75);
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h < 6 || h > isl.peak * 0.72 || onRunway(x, z)) continue;
      trees.push({ x, z, h, s: 9 + rand() * 13, isl: isl.id });
    }
    for (let i = 0; i < 7; i++) {
      const a = rand() * Math.PI * 2;
      const d = isl.radius * (1.04 + rand() * 0.35);
      boats.push({ x: isl.x + Math.cos(a) * d, z: isl.z + Math.sin(a) * d,
                   hdg: rand() * 360, s: 16 + rand() * 22, isl: isl.id });
    }
    for (let i = 0; i < 14; i++) {
      const a = rand() * Math.PI * 2;
      const d = isl.radius * (0.9 + rand() * 0.25);
      rocks.push({ x: isl.x + Math.cos(a) * d, z: isl.z + Math.sin(a) * d,
                   s: 8 + rand() * 20, isl: isl.id });
    }
  }
  return { houses, trees, boats, rocks };
}

// Compass bearing (degrees) from one point to another, for HUD/objectives.
export function bearingTo(x0, z0, x1, z1) {
  return ((Math.atan2(x1 - x0, z1 - z0) * 180) / Math.PI + 360) % 360;
}

// Colour ramp for terrain by height, tinted by time of day in render.js.
export function terrainColor(h, slope) {
  if (h < 1.5) return [232, 214, 160];        // wet sand
  if (h < 26) return [96, 168, 92];           // meadow
  if (h < 95) return [62, 138, 78];           // pine green
  if (h < 190) return [104, 122, 84];         // scrub
  if (h < 320) return [128, 116, 104];        // rock
  return [238, 242, 246];                     // snow cap
}
