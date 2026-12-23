// Lantern GP — Paper Kart Grand Prix
// Entry point for Node 22: verifies the static game bundle is complete and
// prints a short dossier summary. The game itself lives in game/ and plays
// offline in a desktop browser from game/index.html.
import { existsSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const required = [
  "game/index.html",
  "game/game.js",
  "screenshots/1-grid.png",
  "screenshots/2-race.png",
  "screenshots/3-item.png",
  "screenshots/4-finish.png",
  "README.md",
  "LICENSE",
];

let ok = true;
for (const rel of required) {
  const p = join(root, rel);
  const present = existsSync(p) && statSync(p).size > 0;
  console.log(`${present ? "ok  " : "MISS"} ${rel}`);
  if (!present) ok = false;
}

console.log("");
console.log("Lantern GP — Paper Kart Grand Prix");
console.log("8 karts, 3 laps, item boxes (Mochi Boost / Paper Plane / Ink Star /");
console.log("Banana Peel), drift boost, boost pads, rival AI, position + lap HUD,");
console.log("minimap, countdown grid start and a finish celebration.");
console.log("Play: open game/index.html in a desktop browser. No network needed.");
console.log("Controls: arrows/WASD drive, SHIFT drift, SPACE use item.");

if (!ok) process.exit(1);
