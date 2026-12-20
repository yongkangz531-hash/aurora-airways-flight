[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/yongkangz531-hash/aurora-airways-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/yongkangz531-hash/aurora-airways-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

# ✈ AURORA AIRWAYS — 14 Missions · 12 Islands · 4 Aircraft · Cockpit+Chase · Career, Logbook & 24 Achievements

A complete offline browser flight game over the Aurora Archipelago: twelve
named islands with towns, lighthouses and lit runways (edge lights, threshold
bars, working PAPI glidepath boxes), flown in chase view or from a full
six-gauge cockpit with a moving yoke and warning annunciators.

## What's inside

- **14 career missions** — ring races, cargo drops, canyon gates, a crosswind
  short-field trial, sea rescue, night mail run, formation flying, storm
  delivery, dusk photo survey, firefighting water drops, a grand island tour
  and the 14-ring Aurora Crown championship. Each has a briefing, a HUD
  objective chain, par time and S/A/B/C star grading.
- **12 islands / airports** — Aurora Cay, Kestrel Rock, Brine Harbor, Lantern
  Isle, Saffron Shoal, Vesper Peak, Mermaid Atoll, Cinder Cove, Juniper Holm,
  Stormwatch, Emberfall, Northlight — each with its own heightfield terrain,
  town, harbour boats, pine forests and rotating lighthouse beam.
- **4 aircraft** unlocked by career stars — Sparrow STOL bush trainer,
  Albatross seaplane (floats), Kestrel ring racer, Condor twin freighter —
  plus 6 liveries. Every hangar stat (cruise, stall, climb) drives the model.
- **Real flight model** — throttle, pitch, roll, rudder, flaps, gear, brakes,
  stall with nose-drop, gusts and crosswind drift, fuel burn, airframe damage
  and touchdown grading (GREASED / SMOOTH / FIRM / HARD / CRASH).
- **Career progression** — 42 stars, rank ladder Cadet → Aurora Legend,
  aircraft and livery unlocks, a 12-island logbook, lifetime counters and a
  24-achievement wall, all saved in `localStorage`.
- **Day / dusk / night / storm** skies with sun, moon, stars, drifting clouds,
  lit town windows, nav lights and rain; synthesized WebAudio engine, wind,
  stall horn, chimes and fanfares — no audio or image files at all.
- **HUD** — compass ribbon, speed/altitude tapes, vertical speed, throttle and
  fuel bars, 12-island minimap with wind readout, and a mission card with
  objective pips, timer, par and score.

## How to play

Serve the `game/` folder with any static server and open it in desktop Chrome:

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

Pick a mission on the mission wall (click, or arrow keys + Enter), choose your
aircraft in the hangar, read the briefing and take off. You start airborne,
pointed at the first objective.

| Key | Action |
| --- | --- |
| ↑ / W, ↓ / S | push / pull (nose down / up) |
| ← → / A D | bank (mouse drag also steers) |
| Q / E | rudder yaw / ground steering |
| Shift / Ctrl | throttle up / down (mouse wheel too) |
| G | landing gear |
| F | flaps 0° / 20° / 40° |
| SPACE | mission action (drop, photo) · B = brakes |
| C | cockpit ⇄ chase camera |
| T | time of day (free flight) |
| P / Esc | pause · H help · R restart |

Screenshot demo scenes (deterministic, autopilot-flown):
`?demo=cover`, `?demo=cockpit`, `?demo=career`, `?demo=night`.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` — or `MAKEFUN_OUTPUT_DIR` outside the grader — and writes
`dossier.json` via the vendored `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Everything is original: the archipelago, aircraft, missions, art and sounds
were created for this entry, drawn and synthesized in code at runtime.

Entered in the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261220-1200).
MIT licensed — see `LICENSE`.
