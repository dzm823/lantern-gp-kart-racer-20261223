# Dossier — Lantern GP: Paper Kart Grand Prix

**One line:** an original offline kart racer — 8 karts, 3 laps around a
lantern-lit island, item boxes, drift boost, and a finish you can cross first.

## How a race plays

1. **Grid start.** Eight karts line up two-by-two behind a chequered line
   under the Lantern GP gantry; the player starts 7th with a 3-2-1-GO
   countdown, so there is always a pack to chase.
2. **Driving.** Free 2D kart physics (acceleration, braking, reverse,
   speed-sensitive steering) on a closed Catmull-Rom spline circuit.
   Leaving the asphalt onto grass caps your speed; kerbs and centre dashes
   keep the racing line readable at a glance.
3. **Items.** Ten respawning `?` boxes grant one of four original items:
   Mochi Boost (burst of speed), Paper Plane (spins the nearest kart
   ahead), Ink Star (five seconds untouchable and fast — bumping a rival
   spins them), Banana Peel (dropped behind you; rivals who touch it slip).
4. **Speed craft.** Six orange boost pads reward the racing line, and
   holding SHIFT to drift through a corner charges a release boost.
5. **Rivals.** Seven named AI karts follow the spline with individual skill,
   lateral wandering, boost-pad use, spin-outs from items, and gentle
   rubber-banding so the pack stays honest but beatable.
6. **Race structure.** Live position/lap/clock HUD, item slot, speedometer
   and a minimap showing every kart; final-lap bell, then a chequered
   finish with confetti and a results panel (place + time).

## Screenshots

1. `1-grid.png` — the full grid under the gantry at the countdown.
2. `2-race.png` — lap 2 in the pack, boost flames lit, item in hand.
3. `3-item.png` — final lap, Ink Star active, Paper Plane ready.
4. `4-finish.png` — crossing the line first under confetti.

All four are real renders of the game's own canvas code (staged demo states
via `?scene=`), at 1280×720.

## Tech

Single-file canvas game (`game/game.js`, no external assets, no network),
deterministic seeded scenery, `main.ts` bundle check for Node 22.
