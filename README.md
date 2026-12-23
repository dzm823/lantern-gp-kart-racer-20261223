# Lantern GP — Paper Kart Grand Prix

An original, complete kart racer that plays offline in a desktop browser
from its own files. Open `game/index.html` — no network, no build step.

You start 7th on a lantern-lit island circuit against 7 named rival karts
(Momo, Kaito, Pudding, Sora, Yuki, Bao, Ren) over 3 laps.

## What's in the race

- **Track**: a closed spline circuit with red/white kerbs, centre dashes, a
  chequered start/finish line under a Lantern GP gantry, a pond, lanterns,
  cherry/pine/autumn trees and flowers. Grass slows you down.
- **Karts on a grid**: 8 karts line up two-by-two behind the line for a
  3-2-1-GO countdown.
- **Items you pick up**: glowing `?` boxes give a Mochi Boost, a Paper Plane
  that spins the kart ahead, an Ink Star (briefly untouchable + fast), or a
  Banana Peel to drop behind you.
- **Speed tools**: orange boost pads, and drift charging (hold SHIFT through
  a corner, release for a boost).
- **HUD**: live position (1st–8th), lap counter, race clock, item slot,
  speedometer and a minimap with every kart.
- **Finish you can cross first**: final-lap bell, confetti and a results
  panel with your place and time; rivals keep racing behind you.

## Controls

- ↑ / W drive · ↓ / S brake & reverse · ←→ / A D steer
- SHIFT drift · SPACE use item · ENTER start / race again

## Files

- `game/index.html`, `game/game.js` — the whole game (canvas, no assets)
- `main.ts` — Node 22 entry that verifies the bundle and prints a summary
- `screenshots/` — real renders: grid start, mid-race pack, final-lap item
  moment, and crossing the finish first
- `dossier.md` — design notes

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/dzm823/lantern-gp-kart-racer-20261223/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/dzm823/lantern-gp-kart-racer-20261223/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
