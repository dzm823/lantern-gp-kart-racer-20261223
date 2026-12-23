"use strict";
/* Lantern GP — Paper Kart Grand Prix
   An original offline kart racer: 8 karts, 3 laps, item boxes, drift boost,
   boost pads, rival AI, live position/lap HUD and a minimap. No network. */
const cv = document.getElementById("game");
const ctx = cv.getContext("2d");
const W = 1280, H = 720;
const params = new URLSearchParams(location.search);
const SCENE = params.get("scene") || "";

/* ---------- deterministic rng for scenery ---------- */
let seed = 20261223;
function rnd(){ seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function rr(a,b){ return a + rnd() * (b - a); }
function clamp(v,a,b){ return v < a ? a : v > b ? b : v; }
function lerp(a,b,t){ return a + (b - a) * t; }
function angDiff(a,b){ let d = a - b; while(d > Math.PI) d -= Math.PI*2; while(d < -Math.PI) d += Math.PI*2; return d; }

/* ---------- track: closed Catmull-Rom spline ---------- */
const CTRL = [
  [420,1250],[420,760],[640,470],[1010,360],[1420,430],[1740,300],
  [2070,430],[2140,820],[1880,1050],[1930,1400],[1560,1560],[1120,1420],
  [820,1560],[560,1460]
];
const SAMPLES = [];
(function buildTrack(){
  const n = CTRL.length, per = 60;
  for(let i = 0; i < n; i++){
    const p0 = CTRL[(i - 1 + n) % n], p1 = CTRL[i], p2 = CTRL[(i + 1) % n], p3 = CTRL[(i + 2) % n];
    for(let j = 0; j < per; j++){
      const t = j / per, t2 = t*t, t3 = t2*t;
      const x = 0.5*((2*p1[0]) + (-p0[0]+p2[0])*t + (2*p0[0]-5*p1[0]+4*p2[0]-p3[0])*t2 + (-p0[0]+3*p1[0]-3*p2[0]+p3[0])*t3);
      const y = 0.5*((2*p1[1]) + (-p0[1]+p2[1])*t + (2*p0[1]-5*p1[1]+4*p2[1]-p3[1])*t2 + (-p0[1]+3*p1[1]-3*p2[1]+p3[1])*t3);
      SAMPLES.push({x, y});
    }
  }
  for(let i = 0; i < SAMPLES.length; i++){
    const a = SAMPLES[i], b = SAMPLES[(i + 1) % SAMPLES.length];
    a.ang = Math.atan2(b.y - a.y, b.x - a.x);
    a.nx = -Math.sin(a.ang); a.ny = Math.cos(a.ang);
  }
})();
const NS = SAMPLES.length;
const ROAD_HALF = 118;
function sampleAt(s){ // s in sample units, wraps
  const i = ((Math.floor(s) % NS) + NS) % NS, f = s - Math.floor(s);
  const a = SAMPLES[i], b = SAMPLES[(i + 1) % NS];
  return { x: lerp(a.x,b.x,f), y: lerp(a.y,b.y,f), ang: a.ang + angDiff(b.ang,a.ang)*f,
           nx: lerp(a.nx,b.nx,f), ny: lerp(a.ny,b.ny,f) };
}
function nearestSample(x, y, hint){
  let best = hint, bd = 1e18;
  for(let d = -90; d <= 90; d++){
    const i = ((hint + d) % NS + NS) % NS, p = SAMPLES[i];
    const dx = p.x - x, dy = p.y - y, q = dx*dx + dy*dy;
    if(q < bd){ bd = q; best = i; }
  }
  return { idx: best, dist: Math.sqrt(bd) };
}

/* ---------- scenery (kept off the road) ---------- */
const trees = [], lanterns = [], flowers = [];
(function scatter(){
  let guard = 0;
  while(trees.length < 150 && guard++ < 6000){
    const x = rr(60, 2480), y = rr(60, 1720);
    let ok = true;
    for(let i = 0; i < NS; i += 6){ const p = SAMPLES[i];
      if((p.x-x)*(p.x-x) + (p.y-y)*(p.y-y) < 210*210){ ok = false; break; } }
    if(ok) trees.push({x, y, r: rr(20, 44), hue: rr(0, 1), pine: rnd() < 0.35});
  }
  for(let i = 0; i < NS; i += 42){
    const p = SAMPLES[i], side = (i / 42) % 2 ? 1 : -1;
    lanterns.push({ x: p.x + p.nx * (ROAD_HALF + 34) * side,
                    y: p.y + p.ny * (ROAD_HALF + 34) * side, c: ["#ff5a4e","#ffb84e","#4ecbff","#ff8fd1"][(i/42|0) % 4] });
  }
  guard = 0;
  while(flowers.length < 260 && guard++ < 6000){
    const x = rr(40, 2500), y = rr(40, 1740);
    let ok = true;
    for(let i = 0; i < NS; i += 8){ const p = SAMPLES[i];
      if((p.x-x)*(p.x-x) + (p.y-y)*(p.y-y) < 150*150){ ok = false; break; } }
    if(ok) flowers.push({x, y, c: ["#ffd94e","#ff8fd1","#ffffff","#b48cff"][(rnd()*4)|0]});
  }
})();

/* ---------- racers ---------- */
const RIVALS = [
  { name:"Momo",  body:"#ff5a4e", helm:"#ffe3e0" },
  { name:"Kaito", body:"#3e8bff", helm:"#e0efff" },
  { name:"Pudding", body:"#ffb84e", helm:"#fff3dd" },
  { name:"Sora",  body:"#37c978", helm:"#e2ffe f".replace(" ","") },
  { name:"Yuki",  body:"#b48cff", helm:"#f1e8ff" },
  { name:"Bao",   body:"#ff8fd1", helm:"#ffe8f5" },
  { name:"Ren",   body:"#26c6c0", helm:"#e0fffd" }
];
const ITEMS = [
  { id:"mochi",  label:"Mochi Boost",  icon:"🍡" },
  { id:"plane",  label:"Paper Plane",  icon:"✈" },
  { id:"ink",    label:"Ink Star",     icon:"★" },
  { id:"peel",   label:"Banana Peel",  icon:"🍌" }
];
const boxes = [];
for(let i = 0; i < 10; i++) boxes.push({ s: 70 + i * 82, lat: (i % 3 - 1) * 52, taken: 0 });
const pads = [];
for(let i = 0; i < 6; i++) pads.push({ s: 130 + i * 138, lat: (i % 2 ? 44 : -44) });
const peels = [];

const player = { x:0, y:0, ang:0, speed:0, sIdx:0, lap:1, progress:0, item:null,
                 boost:0, star:0, spin:0, drift:0, finished:false, finishTime:0, isPlayer:true, name:"You", body:"#ffd94e", helm:"#ffffff" };
const ais = RIVALS.map((r, i) => ({ ...r, s: 0, lat: 0, speed: 0, base: 0, lap: 1,
  progress: 0, boost: 0, spin: 0, finished: false, finishTime: 0, wob: rr(0, 6.28), skill: rr(0.94, 1.02) }));

let state = "title";           // title | countdown | race | done
let stateT = 0, raceTime = 0, banner = "", bannerT = 0, confetti = [];
let cam = { x: 420, y: 1100, zoom: 0.92 };
const TOTAL_LAPS = 3;

function gridSlot(k){ // k = 0..7, two columns behind the start line (s=0)
  const row = Math.floor(k / 2), col = k % 2;
  return { s: -14 - row * 17, lat: col ? 46 : -46 };
}
function resetRace(){
  const g = gridSlot(6); // player starts 7th: something to chase
  const p = sampleAt(g.s);
  player.x = p.x + p.nx * g.lat; player.y = p.y + p.ny * g.lat;
  player.ang = p.ang; player.speed = 0; player.sIdx = ((Math.round(g.s) % NS) + NS) % NS;
  player.lap = 1; player.progress = g.s; player.item = null;
  player.boost = player.star = player.spin = 0; player.finished = false;
  let slot = 0;
  for(const ai of ais){
    if(slot === 6) slot++;
    const gg = gridSlot(slot++);
    ai.s = gg.s; ai.lat = gg.lat; ai.speed = 0; ai.lap = 1; ai.progress = gg.s;
    ai.boost = ai.spin = 0; ai.finished = false;
    ai.base = 408 * ai.skill;
  }
  peels.length = 0; confetti = [];
  for(const b of boxes) b.taken = 0;
  raceTime = 0; banner = ""; bannerT = 0;
}
resetRace();

/* ---------- input ---------- */
const keys = {};
addEventListener("keydown", e => {
  keys[e.key.toLowerCase()] = true;
  if(["arrowup","arrowdown","arrowleft","arrowright"," "].includes(e.key.toLowerCase())) e.preventDefault();
  if(e.key === " " && state === "race") useItem();
  if(e.key === "Enter" && (state === "title" || state === "done")) startCountdown();
});
addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; });
cv.addEventListener("pointerdown", () => {
  if(state === "title" || state === "done") startCountdown();
});
function startCountdown(){ resetRace(); state = "countdown"; stateT = 0; }
function say(msg){ banner = msg; bannerT = 2.4; }

function useItem(){
  if(!player.item || player.finished) return;
  const it = player.item; player.item = null;
  if(it.id === "mochi"){ player.boost = Math.max(player.boost, 1.6); say("🍡 Mochi Boost!"); }
  else if(it.id === "ink"){ player.star = 5; player.boost = Math.max(player.boost, 5); say("★ Ink Star — untouchable!"); }
  else if(it.id === "peel"){
    peels.push({ x: player.x - Math.cos(player.ang) * 44, y: player.y - Math.sin(player.ang) * 44, t: 25 });
    say("🍌 Peel dropped!");
  } else if(it.id === "plane"){
    let target = null, best = 1e9;
    for(const ai of ais){
      const d = ai.progress - player.progress;
      if(d > 0 && d < best){ best = d; target = ai; }
    }
    if(target){ target.spin = 2.2; say("✈ Paper Plane hits " + target.name + "!"); }
    else say("✈ Paper Plane flies off…");
  }
}

/* ---------- simulation ---------- */
function rankOf(){
  const all = [player, ...ais].slice().sort((a,b) => b.progress - a.progress);
  return all.indexOf(player) + 1;
}
function fmtTime(t){
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1);
}
function update(dt){
  stateT += dt;
  if(bannerT > 0) bannerT -= dt;
  if(state === "countdown" && stateT > 3.2){ state = "race"; stateT = 0; say("GO! 🏁"); }
  if(state !== "race" && state !== "done") return;
  if(state === "race") raceTime += dt;

  /* --- player --- */
  const up = keys["arrowup"] || keys["w"], down = keys["arrowdown"] || keys["s"];
  const left = keys["arrowleft"] || keys["a"], right = keys["arrowright"] || keys["d"];
  const drifting = (keys["shift"]) && Math.abs(player.speed) > 240 && (left || right);
  const near = nearestSample(player.x, player.y, player.sIdx);
  const offroad = near.dist > ROAD_HALF - 6;
  let top = offroad ? 215 : 430;
  if(player.boost > 0){ top = 585; player.boost -= dt; }
  if(player.star > 0) player.star -= dt;
  if(player.spin > 0){
    player.spin -= dt; player.ang += dt * 11; player.speed *= Math.pow(0.25, dt);
  } else if(!player.finished){
    if(up) player.speed += (player.boost > 0 ? 520 : 360) * dt;
    else if(down) player.speed -= 420 * dt;
    else player.speed -= player.speed * 0.55 * dt;
    const steer = (left ? -1 : 0) + (right ? 1 : 0);
    const grip = clamp(Math.abs(player.speed) / 200, 0, 1);
    player.ang += steer * (drifting ? 3.1 : 2.15) * grip * dt * (player.speed < 0 ? -1 : 1);
    if(drifting){ player.drift += dt; if(player.drift > 0.9){ player.boost = Math.max(player.boost, 0.8); } }
    else { if(player.drift > 0.9) say("Drift boost! 💨"); player.drift = 0; }
  }
  player.speed = clamp(player.speed, -150, top);
  player.x += Math.cos(player.ang) * player.speed * dt;
  player.y += Math.sin(player.ang) * player.speed * dt;
  player.x = clamp(player.x, 30, 2510); player.y = clamp(player.y, 30, 1730);

  const prevIdx = player.sIdx;
  player.sIdx = near.idx;
  let delta = player.sIdx - prevIdx;
  if(delta > NS / 2) delta -= NS; if(delta < -NS / 2) delta += NS;
  const prevProgress = player.progress;
  player.progress += delta;
  if(prevProgress < (player.lap) * NS && player.progress >= player.lap * NS && player.lap <= TOTAL_LAPS){
    player.lap++;
    if(player.lap > TOTAL_LAPS && !player.finished){
      player.finished = true; player.finishTime = raceTime;
      state = "done"; stateT = 0; spawnConfetti();
    } else if(player.lap === TOTAL_LAPS) say("Final lap! 🔔");
    else say("Lap " + player.lap + " / " + TOTAL_LAPS);
  }

  /* item boxes + boost pads + peels */
  for(const b of boxes){
    if(b.taken > 0){ b.taken -= dt; continue; }
    const p = sampleAt(b.s), bx = p.x + p.nx * b.lat, by = p.y + p.ny * b.lat;
    if(!player.item && (bx-player.x)**2 + (by-player.y)**2 < 46*46){
      b.taken = 6;
      player.item = ITEMS[(Math.random() * ITEMS.length) | 0];
      say("Got " + player.item.icon + " " + player.item.label + " — SPACE to use");
    }
  }
  for(const pad of pads){
    const p = sampleAt(pad.s), bx = p.x + p.nx * pad.lat, by = p.y + p.ny * pad.lat;
    if((bx-player.x)**2 + (by-player.y)**2 < 52*52 && player.boost < 0.9){
      player.boost = 0.9; say("Boost pad! ⚡");
    }
  }
  for(let i = peels.length - 1; i >= 0; i--){
    const peel = peels[i]; peel.t -= dt;
    if(peel.t <= 0){ peels.splice(i, 1); continue; }
    for(const ai of ais){
      const p = sampleAt(ai.s), ax = p.x + p.nx * ai.lat, ay = p.y + p.ny * ai.lat;
      if(ai.spin <= 0 && (ax-peel.x)**2 + (ay-peel.y)**2 < 40*40){
        ai.spin = 2.0; peels.splice(i, 1); say("🍌 " + ai.name + " slipped!"); break;
      }
    }
  }

  /* --- AI rivals follow the spline --- */
  for(const ai of ais){
    if(ai.boost > 0) ai.boost -= dt;
    if(ai.spin > 0){ ai.spin -= dt; ai.speed *= Math.pow(0.2, dt); }
    else {
      // gentle rubber-banding keeps the pack honest but beatable
      const gap = ai.progress - player.progress;
      let target = ai.base * (gap > 260 ? 0.94 : gap < -260 ? 1.045 : 1);
      if(ai.boost > 0) target = 560;
      ai.speed += clamp(target - ai.speed, -300 * dt, 190 * dt);
      ai.wob += dt * 0.7;
      const wantLat = Math.sin(ai.wob) * 58;
      ai.lat += clamp(wantLat - ai.lat, -70 * dt, 70 * dt);
      // rivals grab boost pads too
      for(const pad of pads){
        let ds = ((pad.s - ai.s) % NS + NS) % NS;
        if(ds < 2 && Math.abs(ai.lat - pad.lat) < 46) ai.boost = 0.9;
      }
    }
    const stepSamples = ai.speed * dt / 7.4; // ~7.4 world units per sample
    ai.s += stepSamples; ai.progress += stepSamples;
    if(ai.progress >= TOTAL_LAPS * NS && !ai.finished){
      ai.finished = true; ai.finishTime = raceTime;
    }
    ai.lap = clamp(Math.floor(ai.progress / NS) + 1, 1, TOTAL_LAPS);
  }
  // player bumps rivals (unless starring)
  for(const ai of ais){
    const p = sampleAt(ai.s), ax = p.x + p.nx * ai.lat, ay = p.y + p.ny * ai.lat;
    const dx = player.x - ax, dy = player.y - ay, d2 = dx*dx + dy*dy;
    if(d2 < 44*44 && d2 > 0.01){
      const d = Math.sqrt(d2);
      if(player.star > 0 && ai.spin <= 0){ ai.spin = 1.8; say("★ You bonked " + ai.name + "!"); }
      player.x = ax + dx / d * 44; player.y = ay + dy / d * 44;
      player.speed *= 0.82;
    }
  }
  updateConfetti(dt);
}
function spawnConfetti(){
  const cols = ["#ff5a4e","#ffd94e","#37c978","#3e8bff","#ff8fd1","#ffb84e"];
  for(let i = 0; i < 220; i++) confetti.push({
    x: player.x + rr(-420, 420), y: player.y + rr(-320, 60),
    vx: rr(-40, 40), vy: rr(40, 170), r: rr(3, 7), c: cols[i % cols.length], a: rr(0, 6.28)
  });
}
function updateConfetti(dt){
  for(const c of confetti){ c.x += c.vx * dt; c.y += c.vy * dt; c.a += dt * 4; }
}

/* ---------- rendering ---------- */
function roundRect(x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawWorld(){
  // grass + pond
  const g = ctx.createLinearGradient(0, 0, 0, 1800);
  g.addColorStop(0, "#5dbb63"); g.addColorStop(0.55, "#46a854"); g.addColorStop(1, "#35884a");
  ctx.fillStyle = g; ctx.fillRect(-900, -700, 4340, 3200);
  ctx.fillStyle = "#3fa7d6";
  ctx.beginPath(); ctx.ellipse(1280, 930, 300, 210, 0.2, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#6fc7e8";
  ctx.beginPath(); ctx.ellipse(1220, 880, 190, 110, 0.2, 0, 6.29); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.75)";
  for(const [x,y] of [[1120,860],[1300,940],[1420,880],[1200,1010]]){
    ctx.beginPath(); ctx.ellipse(x, y, 42, 9, 0, 0, 6.29); ctx.fill();
  }
  for(const f of flowers){ ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(f.x, f.y, 3.2, 0, 6.29); ctx.fill(); }

  // kerbs then asphalt (segment strokes)
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for(let i = 0; i < NS; i += 3){
    const a = SAMPLES[i], b = SAMPLES[(i + 3) % NS];
    ctx.strokeStyle = (i / 3) % 2 ? "#e8453c" : "#f6f2e8";
    ctx.lineWidth = ROAD_HALF * 2 + 26;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.strokeStyle = "#3c414d"; ctx.lineWidth = ROAD_HALF * 2;
  ctx.beginPath();
  SAMPLES.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.10)"; ctx.lineWidth = ROAD_HALF * 2 - 46;
  ctx.beginPath();
  SAMPLES.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.stroke();
  // centre dashes
  ctx.strokeStyle = "rgba(255,240,190,.85)"; ctx.lineWidth = 5; ctx.setLineDash([26, 30]);
  ctx.beginPath();
  SAMPLES.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);

  // start / finish chequers
  const sp = sampleAt(0);
  ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.ang);
  for(let rI = 0; rI < 3; rI++) for(let cI = 0; cI < 12; cI++){
    ctx.fillStyle = (rI + cI) % 2 ? "#17191f" : "#ffffff";
    ctx.fillRect(-14 + rI * 14, -ROAD_HALF + cI * (ROAD_HALF * 2 / 12), 14, ROAD_HALF * 2 / 12);
  }
  ctx.restore();
  // start gantry + grandstand
  ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.ang);
  ctx.fillStyle = "#274b73";
  ctx.fillRect(-16, -ROAD_HALF - 66, 32, 40); ctx.fillRect(-16, ROAD_HALF + 26, 32, 40);
  ctx.fillStyle = "#ffd94e"; roundRect(-22, -ROAD_HALF - 58, 44, (ROAD_HALF + 58) * 2, 10); ctx.fill();
  ctx.fillStyle = "#17324f"; ctx.font = "bold 30px sans-serif"; ctx.textAlign = "center";
  ctx.save(); ctx.rotate(Math.PI / 2); ctx.fillText("🏮 LANTERN GP 🏮", 0, 10); ctx.restore();
  ctx.restore();

  // boost pads
  for(const pad of pads){
    const p = sampleAt(pad.s);
    ctx.save(); ctx.translate(p.x + p.nx * pad.lat, p.y + p.ny * pad.lat); ctx.rotate(p.ang);
    ctx.fillStyle = "#ff8a3c"; roundRect(-34, -30, 68, 60, 10); ctx.fill();
    ctx.fillStyle = "#ffe9b0";
    for(const off of [-18, 2, 22]){
      ctx.beginPath(); ctx.moveTo(off - 10, -20); ctx.lineTo(off + 8, 0); ctx.lineTo(off - 10, 20);
      ctx.lineTo(off - 2, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // item boxes
  const bob = Math.sin(performance.now() / 280) * 4;
  for(const b of boxes){
    if(b.taken > 0) continue;
    const p = sampleAt(b.s), x = p.x + p.nx * b.lat, y = p.y + p.ny * b.lat + bob;
    ctx.save(); ctx.translate(x, y); ctx.rotate(performance.now() / 900);
    const bg = ctx.createLinearGradient(-24, -24, 24, 24);
    bg.addColorStop(0, "#7ee0ff"); bg.addColorStop(0.5, "#b48cff"); bg.addColorStop(1, "#ff8fd1");
    ctx.fillStyle = bg; roundRect(-24, -24, 48, 48, 10); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 3; ctx.stroke();
    ctx.rotate(-performance.now() / 900);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 34px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("?", 0, 12);
    ctx.restore();
  }
  for(const peel of peels){
    ctx.font = "30px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("🍌", peel.x, peel.y + 10);
  }
  // lanterns + trees (sorted-ish: lanterns under karts, trees over grass)
  for(const l of lanterns){
    ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(l.x + 4, l.y + 8, 13, 5, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = l.c; ctx.beginPath(); ctx.ellipse(l.x, l.y, 13, 16, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.ellipse(l.x - 4, l.y - 5, 5, 7, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#5a3a1a"; ctx.fillRect(l.x - 5, l.y - 19, 10, 5); ctx.fillRect(l.x - 5, l.y + 14, 10, 5);
  }
  for(const t of trees){
    ctx.fillStyle = "rgba(0,0,0,.20)"; ctx.beginPath(); ctx.ellipse(t.x + 8, t.y + 12, t.r, t.r * 0.4, 0, 0, 6.29); ctx.fill();
    if(t.pine){
      ctx.fillStyle = "#1f6b3a";
      for(let k = 0; k < 3; k++){
        ctx.beginPath();
        ctx.moveTo(t.x, t.y - t.r * (1.5 - k * 0.42));
        ctx.lineTo(t.x - t.r * (0.95 - k * 0.22), t.y + t.r * 0.5 - k * t.r * 0.42);
        ctx.lineTo(t.x + t.r * (0.95 - k * 0.22), t.y + t.r * 0.5 - k * t.r * 0.42);
        ctx.closePath(); ctx.fill();
      }
    } else {
      const cols = t.hue < 0.3 ? ["#ff9ec7","#ffc2da"] : t.hue < 0.55 ? ["#ffb84e","#ffd08a"] : ["#2e8b47","#4cb96a"];
      ctx.fillStyle = cols[0]; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 6.29); ctx.fill();
      ctx.fillStyle = cols[1]; ctx.beginPath(); ctx.arc(t.x - t.r*0.35, t.y - t.r*0.35, t.r*0.62, 0, 6.29); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.arc(t.x - t.r*0.45, t.y - t.r*0.5, t.r*0.28, 0, 6.29); ctx.fill();
    }
  }
}
function drawKart(x, y, ang, body, helm, name, opts){
  opts = opts || {};
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  if(opts.boost){
    const fl = 34 + Math.random() * 26;
    const fg = ctx.createLinearGradient(-30, 0, -30 - fl, 0);
    fg.addColorStop(0, "#fff3b0"); fg.addColorStop(0.45, "#ff9a3c"); fg.addColorStop(1, "rgba(255,80,40,0)");
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(-28, -11); ctx.lineTo(-30 - fl, 0); ctx.lineTo(-28, 11); ctx.closePath(); ctx.fill();
  }
  if(opts.star){
    ctx.strokeStyle = "rgba(255,217,78,.95)"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 46 + Math.sin(performance.now()/90)*4, 0, 6.29); ctx.stroke();
  }
  ctx.fillStyle = "rgba(0,0,0,.30)"; ctx.beginPath(); ctx.ellipse(4, 9, 36, 22, 0, 0, 6.29); ctx.fill();
  // wheels
  ctx.fillStyle = "#17191f";
  for(const [wx, wy] of [[18,-21],[18,21],[-19,-22],[-19,22]]){
    roundRect(wx - 10, wy - 7, 20, 14, 5); ctx.fill();
    ctx.fillStyle = "#8b93a5"; ctx.beginPath(); ctx.arc(wx, wy, 4, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#17191f";
  }
  // body + nose + spoiler
  ctx.fillStyle = body; roundRect(-30, -19, 62, 38, 14); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.85)"; roundRect(8, -8, 26, 16, 7); ctx.fill();
  ctx.fillStyle = body; roundRect(-36, -24, 12, 48, 5); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.22)"; roundRect(-30, -13, 34, 26, 10); ctx.fill();
  // driver
  ctx.fillStyle = helm; ctx.beginPath(); ctx.arc(-6, 0, 14, 0, 6.29); ctx.fill();
  ctx.fillStyle = body; ctx.beginPath(); ctx.arc(-6, 0, 14, Math.PI * 0.95, Math.PI * 1.95); ctx.fill();
  ctx.fillStyle = "#22304a"; roundRect(2, -9, 9, 18, 4); ctx.fill();
  ctx.restore();
  if(name){
    ctx.font = "bold 15px sans-serif"; ctx.textAlign = "center";
    const wdt = ctx.measureText(name).width + 16;
    ctx.fillStyle = opts.isPlayer ? "rgba(255,217,78,.95)" : "rgba(10,25,40,.72)";
    roundRect(x - wdt/2, y - 58, wdt, 22, 11); ctx.fill();
    ctx.fillStyle = opts.isPlayer ? "#5a4300" : "#ffffff";
    ctx.fillText(name, x, y - 42);
  }
}

function drawHUD(){
  const rank = rankOf();
  const ord = ["1st","2nd","3rd","4th","5th","6th","7th","8th"][rank - 1];
  // position + lap (top-left)
  ctx.fillStyle = "rgba(8,26,40,.78)"; roundRect(18, 16, 218, 104, 16); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = rank === 1 ? "#ffd94e" : "#ffffff";
  ctx.font = "900 58px sans-serif"; ctx.textAlign = "left";
  ctx.fillText(ord, 36, 82);
  ctx.fillStyle = "#cfe8ff"; ctx.font = "bold 21px sans-serif";
  ctx.fillText("LAP " + clamp(player.lap,1,TOTAL_LAPS) + " / " + TOTAL_LAPS, 140, 52);
  ctx.font = "19px sans-serif"; ctx.fillText("⏱ " + fmtTime(raceTime), 140, 82);
  // item slot (top-right)
  ctx.fillStyle = "rgba(8,26,40,.78)"; roundRect(W - 150, 16, 132, 104, 16); ctx.fill();
  ctx.strokeStyle = player.item ? "#ffd94e" : "rgba(255,255,255,.25)"; ctx.stroke();
  ctx.textAlign = "center";
  if(player.item){
    ctx.font = "52px sans-serif"; ctx.fillText(player.item.icon, W - 84, 76);
    ctx.fillStyle = "#ffd94e"; ctx.font = "bold 15px sans-serif";
    ctx.fillText(player.item.label, W - 84, 102);
  } else {
    ctx.fillStyle = "rgba(255,255,255,.45)"; ctx.font = "bold 30px sans-serif";
    ctx.fillText("?", W - 84, 66);
    ctx.font = "14px sans-serif"; ctx.fillText("grab a ? box", W - 84, 96);
  }
  // speed (bottom-right)
  const kmh = Math.round(Math.abs(player.speed) * 0.36);
  ctx.fillStyle = "rgba(8,26,40,.78)"; roundRect(W - 196, H - 96, 178, 80, 16); ctx.fill();
  ctx.fillStyle = player.boost > 0 ? "#ffb84e" : "#ffffff";
  ctx.font = "900 46px sans-serif"; ctx.textAlign = "right";
  ctx.fillText(kmh, W - 96, H - 42);
  ctx.font = "bold 18px sans-serif"; ctx.fillStyle = "#cfe8ff";
  ctx.fillText("km/h", W - 34, H - 42);
  // controls hint (bottom-left)
  ctx.fillStyle = "rgba(8,26,40,.62)"; roundRect(18, H - 58, 430, 42, 12); ctx.fill();
  ctx.fillStyle = "#e8f4ff"; ctx.font = "16px sans-serif"; ctx.textAlign = "left";
  ctx.fillText("↑ drive · ←→ steer · ↓ brake · SHIFT drift · SPACE item", 34, H - 31);
  // minimap (bottom centre-right)
  const mx = W - 300, my = H - 300, mw = 260, mh = 180;
  ctx.fillStyle = "rgba(8,26,40,.66)"; roundRect(mx - 12, my - 12, mw + 24, mh + 24, 16); ctx.fill();
  const sx = v => mx + v / 2540 * mw, sy = v => my + v / 1760 * mh;
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 7; ctx.lineJoin = "round";
  ctx.beginPath();
  SAMPLES.forEach((p, i) => i ? ctx.lineTo(sx(p.x), sy(p.y)) : ctx.moveTo(sx(p.x), sy(p.y)));
  ctx.closePath(); ctx.stroke();
  for(const ai of ais){
    const p = sampleAt(ai.s);
    ctx.fillStyle = ai.body; ctx.beginPath();
    ctx.arc(sx(p.x + p.nx * ai.lat), sy(p.y + p.ny * ai.lat), 5.5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.fillStyle = "#ffd94e"; ctx.beginPath(); ctx.arc(sx(player.x), sy(player.y), 8, 0, 6.29); ctx.fill();
  ctx.strokeStyle = "#5a4300"; ctx.lineWidth = 2.4; ctx.stroke();
  // banner
  if(bannerT > 0 && banner){
    ctx.font = "900 40px sans-serif"; ctx.textAlign = "center";
    const wdt = ctx.measureText(banner).width + 64;
    ctx.fillStyle = "rgba(8,26,40,.82)"; roundRect(W/2 - wdt/2, 34, wdt, 64, 18); ctx.fill();
    ctx.strokeStyle = "#ffd94e"; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = "#ffffff"; ctx.fillText(banner, W/2, 79);
  }
}
function drawPanel(title, lines, foot, compact){
  ctx.fillStyle = "rgba(5,18,30,.45)"; ctx.fillRect(0, 0, W, H);
  const top = compact ? 64 : 128, height = compact ? 330 : 440;
  ctx.fillStyle = "rgba(10,34,54,.94)"; roundRect(W/2 - 380, top, 760, height, 26); ctx.fill();
  ctx.strokeStyle = "#ffd94e"; ctx.lineWidth = 4; ctx.stroke();
  ctx.textAlign = "center"; ctx.fillStyle = "#ffd94e";
  ctx.font = "900 62px sans-serif"; ctx.fillText(title, W/2, top + 100);
  ctx.fillStyle = "#e8f4ff"; ctx.font = "26px sans-serif";
  lines.forEach((ln, i) => ctx.fillText(ln, W/2, top + 164 + i * 42));
  ctx.fillStyle = "#7ee0ff"; ctx.font = "bold 26px sans-serif";
  ctx.fillText(foot, W/2, top + height - 36);
}
function render(){
  // camera eases toward the player (or the grid on the title screen)
  if(!SCENE){
    const focus = state === "title" ? { x: 430, y: 1120 } : player;
    cam.x = lerp(cam.x, focus.x, 0.14); cam.y = lerp(cam.y, focus.y, 0.14);
    cam.zoom = lerp(cam.zoom, 0.94, 0.08);
  }
  ctx.fillStyle = "#2c7a3f"; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W/2, H/2); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.x, -cam.y);
  drawWorld();
  // rivals, then player on top
  for(const ai of ais){
    const p = sampleAt(ai.s);
    drawKart(p.x + p.nx * ai.lat, p.y + p.ny * ai.lat,
             p.ang + (ai.spin > 0 ? performance.now() / 60 : 0),
             ai.body, ai.helm, ai.name, { boost: ai.boost > 0 });
  }
  drawKart(player.x, player.y, player.ang, player.body, player.helm, "YOU ▼",
           { boost: player.boost > 0, star: player.star > 0, isPlayer: true });
  for(const c of confetti){
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
    ctx.fillStyle = c.c; ctx.fillRect(-c.r, -c.r/2, c.r*2, c.r); ctx.restore();
  }
  ctx.restore();

  if(state === "title"){
    drawPanel("🏮 LANTERN GP 🏮", [
      "Paper Kart Grand Prix — 8 karts · 3 laps · one lantern-lit island",
      "Grab ? boxes: 🍡 Mochi Boost · ✈ Paper Plane · ★ Ink Star · 🍌 Peel",
      "Orange pads and drift charge give you speed. Grass slows you down.",
      "↑ drive · ←→ steer · ↓ brake · SHIFT drift · SPACE use item"
    ], "Click or press ENTER to start");
  } else if(state === "countdown"){
    drawHUD();
    const n = 3 - Math.floor(stateT);
    ctx.textAlign = "center";
    ctx.font = "900 150px sans-serif";
    ctx.fillStyle = "rgba(8,26,40,.75)";
    ctx.beginPath(); ctx.arc(W/2, H/2 - 40, 112, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#ffd94e"; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = n > 0 ? "#ffffff" : "#37c978";
    ctx.fillText(n > 0 ? String(n) : "GO!", W/2, H/2 + 14);
    ctx.font = "bold 30px sans-serif"; ctx.fillStyle = "#ffffff";
    ctx.fillText("You start 7th — chase the pack!", W/2, H/2 + 128);
  } else {
    drawHUD();
    if(state === "done"){
      const rank = rankOf();
      const ord = ["1st","2nd","3rd","4th","5th","6th","7th","8th"][rank - 1];
      drawPanel(rank === 1 ? "🏆 YOU WIN!" : "🏁 FINISH — " + ord, [
        "You crossed the line " + ord + " of 8 in " + fmtTime(player.finishTime) + ".",
        rank === 1 ? "The lanterns are lit for the champion of Paper Kart Island!"
                   : "Tip: drift through corners and save the Paper Plane for the leader.",
        "3 laps · item boxes · boost pads · 7 rival karts"
      ], "Click or press ENTER to race again", true);
    }
  }
}

/* ---------- staged scenes for screenshots (real renders, demo state) ---------- */
function stageScene(name){
  resetRace();
  if(name === "grid"){
    state = "race"; raceTime = 0; cam.x = 455; cam.y = 1145; cam.zoom = 0.8;
    say("On the grid — 8 karts, 3 laps, GO! 🏁");
  } else if(name === "race"){
    state = "race"; raceTime = 74.6;
    const p = sampleAt(330);
    player.x = p.x + p.nx * 18; player.y = p.y + p.ny * 18; player.ang = p.ang;
    player.sIdx = 330; player.progress = NS + 330; player.lap = 2;
    player.speed = 512; player.boost = 1.2; player.item = ITEMS[0];
    ais.forEach((ai, i) => {
      ai.s = 330 + [46, 30, 16, -22, -44, -70, -96][i];
      ai.lat = [-42, 38, -8, 44, -38, 20, -16][i];
      ai.progress = NS + ai.s; ai.speed = 430; ai.boost = i === 1 ? 1 : 0;
    });
    cam.x = player.x; cam.y = player.y; cam.zoom = 0.94;
    say("Lap 2 / 3 — 4th place, pack in sight!");
  } else if(name === "item"){
    state = "race"; raceTime = 128.3;
    const p = sampleAt(585);
    player.x = p.x + p.nx * -14; player.y = p.y + p.ny * -14; player.ang = p.ang;
    player.sIdx = 585; player.progress = NS * 2 + 585; player.lap = 3;
    player.speed = 468; player.item = ITEMS[1]; player.star = 3; player.boost = 2;
    ais.forEach((ai, i) => {
      ai.s = 585 + [58, 34, -30, -58, -88, -120, -150][i];
      ai.lat = [6, -44, 40, -20, 30, -34, 12][i];
      ai.progress = NS * 2 + ai.s; ai.speed = 425;
    });
    cam.x = player.x; cam.y = player.y; cam.zoom = 0.94;
    say("Final lap! ✈ Paper Plane ready!");
  } else if(name === "finish"){
    state = "done"; raceTime = 186.4;
    const p = sampleAt(6);
    player.x = p.x; player.y = p.y; player.ang = p.ang;
    player.sIdx = 6; player.progress = NS * 3 + 6; player.lap = 4;
    player.speed = 440; player.boost = 1; player.finished = true; player.finishTime = 186.4;
    ais.forEach((ai, i) => {
      ai.s = -34 - i * 30; ai.lat = (i % 2 ? 44 : -44);
      ai.progress = NS * 3 + ai.s; ai.speed = 410;
    });
    cam.x = player.x; cam.y = player.y; cam.zoom = 0.94;
    spawnConfetti();
  }
}
if(SCENE) stageScene(SCENE);

let last = performance.now();
function frame(now){
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if(!SCENE) update(dt);
  else if(bannerT > 0) bannerT -= dt / 60;
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
