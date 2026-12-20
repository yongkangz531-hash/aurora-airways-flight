// missions.js — 14 career missions across the 12-island archipelago, plus
// the 24-achievement wall. Every mission is a chain of real objectives the
// flight model can actually complete: rings, drops, photos, rescues, landings.

import { ISLANDS } from "./world.js";

// type: rings | drop | photo | rescue | formation | fire | land | mixed
// Objectives are built by buildObjectives() from these compact specs.
export const MISSIONS = [
  { id: "m01", name: "First Wings", kind: "Training circuit", from: 0, to: 0,
    type: "rings", rings: 5, time: "day", wind: 2, gust: 0.1, par: 150,
    brief: "Five golden rings over Aurora Cay. Learn the bank, feel the stall horn, come home smiling." },
  { id: "m02", name: "Harbour Mail", kind: "Cargo hop", from: 0, to: 2,
    type: "land", time: "day", wind: 4, gust: 0.2, par: 300,
    brief: "Sacks of mail for Brine Harbor. Fly the strait, grease the landing, mind the crosswind off the water." },
  { id: "m03", name: "Lantern Survey", kind: "Photo survey", from: 3, to: 3,
    type: "photo", shots: 4, time: "dusk", wind: 3, gust: 0.15, par: 240,
    brief: "The chart office wants four dusk photographs: lighthouse, harbour, peak and town. Press SPACE in each frame." },
  { id: "m04", name: "Kestrel Ring Race", kind: "Ring race", from: 1, to: 1,
    type: "rings", rings: 9, time: "day", wind: 5, gust: 0.3, par: 210,
    brief: "Nine rings slalom around Kestrel Rock. Fast is good; fast and centred is a career." },
  { id: "m05", name: "Medicine Drop", kind: "Cargo drop", from: 0, to: 5,
    type: "drop", drops: 3, time: "day", wind: 6, gust: 0.35, par: 330,
    brief: "Vesper Peak's clinic is cut off by scree. Drop three medicine crates into the marked clearings — SPACE to release." },
  { id: "m06", name: "Canyon Gates", kind: "Canyon gates", from: 10, to: 10,
    type: "rings", rings: 8, time: "dusk", wind: 4, gust: 0.4, par: 200,
    brief: "Emberfall's gorge, eight low gates between the walls. Slow hands, brave heart." },
  { id: "m07", name: "Mayday at Mermaid", kind: "Sea rescue", from: 6, to: 6,
    type: "rescue", time: "day", wind: 7, gust: 0.4, par: 300,
    brief: "A fishing boat is taking water off Mermaid Atoll. Swoop low and slow over the raft, then bring them home." },
  { id: "m08", name: "Night Mail Run", kind: "Night landing", from: 2, to: 8,
    type: "land", time: "night", wind: 5, gust: 0.25, par: 360,
    brief: "Follow the lighthouse chain to Juniper Holm. PAPI lights tell the truth: two white, two red, you are golden." },
  { id: "m09", name: "Formation Flight", kind: "Formation follow", from: 0, to: 0,
    type: "formation", hold: 45, time: "day", wind: 3, gust: 0.15, par: 240,
    brief: "Slot in behind Captain Aurora's Sparrow and hold formation for 45 seconds. Smooth is fast." },
  { id: "m10", name: "Crosswind Trial", kind: "Short-field landing", from: 4, to: 4,
    type: "land", time: "dusk", wind: 11, gust: 0.7, par: 240,
    brief: "Saffron Shoal, a short strip and a rude crosswind. Crab, kick, plant it on the numbers." },
  { id: "m11", name: "Fireline", kind: "Firefighting", from: 7, to: 7,
    type: "fire", drops: 4, time: "day", wind: 8, gust: 0.5, par: 300,
    brief: "Pine fire above Cinder Cove. Scoop runs over the bay, four water drops on the flame front — SPACE to dump." },
  { id: "m12", name: "Storm Delivery", kind: "Storm cargo", from: 9, to: 11,
    type: "land", time: "night", wind: 14, gust: 1.0, par: 420,
    brief: "Generator parts for Northlight, through the teeth of the gale. The Condor earns its keep tonight." },
  { id: "m13", name: "Grand Tour", kind: "Island tour", from: 0, to: 0,
    type: "tour", stops: [2, 6, 8, 9], time: "day", wind: 5, gust: 0.3, par: 600,
    brief: "The full Aurora loop: Brine Harbor, Mermaid Atoll, Juniper Holm, Stormwatch — then home to Aurora Cay." },
  { id: "m14", name: "Aurora Crown", kind: "Championship", from: 0, to: 0,
    type: "rings", rings: 14, time: "dusk", wind: 8, gust: 0.6, par: 330,
    brief: "Fourteen rings, dusk light, every trick you own. The Crown is not given. It is flown." },
];

// Build the concrete objective chain for a mission. Objectives:
// { kind:'ring'|'drop'|'photo'|'rescue'|'land'|'formation'|'fire', x,y,z,r,label }
export function buildObjectives(m) {
  const from = ISLANDS[m.from], to = ISLANDS[m.to];
  const out = [];
  const ringAt = (isl, i, n, radius, alt, phase = 0) => {
    const a = phase + (i / n) * Math.PI * 2;
    return { kind: "ring", x: isl.x + Math.cos(a) * radius, z: isl.z + Math.sin(a) * radius,
             y: alt + Math.sin(i * 1.7) * 55, r: 62, label: `Ring ${i + 1}/${n}` };
  };
  if (m.type === "rings") {
    const n = m.rings;
    for (let i = 0; i < n; i++) out.push(ringAt(from, i, n, from.radius * 0.95, 260 + (i % 3) * 70, 0.6));
    out.push(landObjective(from, "Land back home"));
  } else if (m.type === "land") {
    out.push({ kind: "ring", x: (from.x + to.x) / 2, z: (from.z + to.z) / 2, y: 420, r: 260, label: "Mid-strait checkpoint" });
    out.push(landObjective(to, `Land at ${to.name}`));
  } else if (m.type === "drop" || m.type === "fire") {
    const n = m.drops;
    for (let i = 0; i < n; i++) {
      const a = 0.8 + i * 1.9;
      out.push({ kind: m.type, x: to.x + Math.cos(a) * to.radius * 0.45,
                 z: to.z + Math.sin(a) * to.radius * 0.45,
                 y: to.peak * 0.45 + 60, r: 150,
                 label: m.type === "fire" ? `Water drop ${i + 1}/${n}` : `Crate drop ${i + 1}/${n}` });
    }
    out.push(landObjective(from, "Return and land"));
  } else if (m.type === "photo") {
    const spots = [
      [from.lighthouse.x, from.lighthouse.z, "Photograph the lighthouse"],
      [from.x + from.radius * 0.5, from.z, "Photograph the harbour"],
      [from.x, from.z, "Photograph the peak"],
      [from.runway.x, from.runway.z, "Photograph the airfield"],
    ];
    for (const [x, z, label] of spots) out.push({ kind: "photo", x, z, y: 300, r: 420, label });
    out.push(landObjective(from, "Land and deliver the film"));
  } else if (m.type === "rescue") {
    out.push({ kind: "rescue", x: from.x + from.radius * 1.35, z: from.z + 500, y: 45, r: 170,
               label: "Swoop low over the life raft" });
    out.push(landObjective(from, "Bring them home — land gently"));
  } else if (m.type === "formation") {
    out.push({ kind: "formation", x: from.x, z: from.z, y: 340, r: 130, label: "Hold formation behind the leader" });
    out.push(landObjective(from, "Break away and land"));
  } else if (m.type === "tour") {
    for (const idx of m.stops) {
      const isl = ISLANDS[idx];
      out.push({ kind: "ring", x: isl.x, z: isl.z, y: 380, r: 300, label: `Overfly ${isl.name}` });
    }
    out.push(landObjective(from, "Home to Aurora Cay"));
  }
  return out;
}

function landObjective(isl, label) {
  return { kind: "land", x: isl.runway.x, z: isl.runway.z, y: 0, r: 0, isl: isl.id, label };
}

// Star rating from score fraction: S is the crown, C still counts.
export function starGrade(frac) {
  if (frac >= 0.88) return { grade: "S", stars: 3 };
  if (frac >= 0.68) return { grade: "A", stars: 3 };
  if (frac >= 0.45) return { grade: "B", stars: 2 };
  if (frac >= 0.2) return { grade: "C", stars: 1 };
  return { grade: "—", stars: 0 };
}

// Total stars available across the mission wall (14 missions x 3).
export const MAX_STARS = MISSIONS.length * 3;

// The 24-achievement wall. `test` reads the career record.
export const ACHIEVEMENTS = [
  ["First Flight", "Complete any mission", (c) => c.missionsDone >= 1],
  ["Ring Runner", "Pass 25 rings", (c) => c.rings >= 25],
  ["Ring Royalty", "Pass 100 rings", (c) => c.rings >= 100],
  ["Greased It", "Land with a GREASED touchdown", (c) => c.greased >= 1],
  ["Butter Pilot", "5 GREASED landings", (c) => c.greased >= 5],
  ["Island Hopper", "Visit 4 islands", (c) => c.visited.length >= 4],
  ["Archipelago Ace", "Visit all 12 islands", (c) => c.visited.length >= 12],
  ["Night Owl", "Finish a night mission", (c) => c.nightDone >= 1],
  ["Storm Rider", "Finish the Storm Delivery", (c) => !!c.best.m12],
  ["Rescue Angel", "Complete the sea rescue", (c) => !!c.best.m07],
  ["Firefighter", "Complete Fireline", (c) => !!c.best.m11],
  ["Wingman", "Complete Formation Flight", (c) => !!c.best.m09],
  ["Shutterbug", "Complete the photo survey", (c) => !!c.best.m03],
  ["Mail Carrier", "Complete the Night Mail Run", (c) => !!c.best.m08],
  ["Crown Holder", "Complete the Aurora Crown", (c) => !!c.best.m14],
  ["Star Collector", "Earn 15 career stars", (c) => c.totalStars >= 15],
  ["Constellation", "Earn 30 career stars", (c) => c.totalStars >= 30],
  ["Full Hangar", "Unlock all 4 aircraft", (c) => c.totalStars >= 24],
  ["S Student", "Earn an S grade", (c) => c.sGrades >= 1],
  ["Straight A's", "Earn 5 S/A grades", (c) => c.sGrades + c.aGrades >= 5],
  ["Marathon", "Fly 60 minutes total", (c) => c.flightSeconds >= 3600],
  ["Centurion", "Log 100 landings", (c) => c.landings >= 100],
  ["Crate Master", "Hit 10 drop targets", (c) => c.drops >= 10],
  ["Aurora Legend", "3 stars on every mission", (c) => c.totalStars >= 42],
];
