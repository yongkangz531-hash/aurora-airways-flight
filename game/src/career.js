// career.js — persistent pilot career: stars, best grades, logbook of
// islands visited, lifetime counters, unlocked liveries. localStorage only.

const KEY = "aurora-airways-career-v1";

export function freshCareer() {
  return {
    best: {},            // missionId -> { stars, grade, score }
    totalStars: 0,
    visited: [0],        // island ids overflown or landed on
    rings: 0, drops: 0, landings: 0, greased: 0,
    sGrades: 0, aGrades: 0, nightDone: 0, missionsDone: 0,
    flightSeconds: 0,
    aircraft: "sparrow", livery: 0,
    achievementsSeen: [],
  };
}

export function loadCareer() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshCareer();
    const parsed = JSON.parse(raw);
    return { ...freshCareer(), ...parsed };
  } catch {
    return freshCareer();
  }
}

export function saveCareer(c) {
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private mode */ }
}

// Record a finished mission; returns { newBest, starsGained }.
export function recordMission(c, mission, grade, stars, score) {
  const prev = c.best[mission.id];
  c.missionsDone += 1;
  if (mission.time === "night") c.nightDone += 1;
  if (grade === "S") c.sGrades += 1;
  if (grade === "A") c.aGrades += 1;
  let starsGained = 0, newBest = false;
  if (!prev || stars > prev.stars || (stars === prev.stars && score > prev.score)) {
    starsGained = Math.max(0, stars - (prev ? prev.stars : 0));
    c.best[mission.id] = { stars, grade, score };
    c.totalStars += starsGained;
    newBest = true;
  }
  saveCareer(c);
  return { newBest, starsGained };
}

export function visitIsland(c, islandId) {
  if (!c.visited.includes(islandId)) {
    c.visited.push(islandId);
    saveCareer(c);
    return true;
  }
  return false;
}

// Career rank ladder shown on the home wall and results screen.
export const RANKS = [
  [0, "Cadet"], [4, "First Officer"], [10, "Captain"],
  [18, "Senior Captain"], [27, "Chief Pilot"], [36, "Aurora Legend"],
];

export function rankFor(stars) {
  let rank = RANKS[0][1];
  for (const [need, name] of RANKS) if (stars >= need) rank = name;
  return rank;
}

// Fraction of the 42-star career completed, for progress bars.
export function careerFraction(c) { return Math.min(1, c.totalStars / 42); }

export function nextRank(stars) {
  for (const [need, name] of RANKS) if (stars < need) return { need, name };
  return null;
}
