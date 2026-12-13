// Dawnwater Ledger — one angler, one lake, one quota a day.
// Cast with a charged throw, watch the shadows choose your bait, strike on
// the bite, then play the tension: reel while the fish rests, give line
// while it surges. Sell nothing — every catch is inked into the ledger at
// its value, and the tackle shop turns coins into better gear and bait.

import { BAITS, SPECIES, makeFish, pickSpecies, speciesById, swimFish } from "./species.js";
import { VIEW, drawScene, rodTip } from "./render.js";

const WATER = { left: 210, right: VIEW.w - 16, top: VIEW.waterTop + 26, bottom: VIEW.waterBottom - 34 };
const DAY_SECONDS = 210; // 06:00 → 19:30 of lake time

// Deterministic rng so ?seed= and the screenshot scenes are reproducible.
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const params = new URLSearchParams(location.search);
const rng = mulberry(Number(params.get("seed") || 20261213));

const UPGRADES = [
  { id: "rod", name: "Willow Rod", max: 4, base: 40, desc: "Longer casts reach the deep, rich water. +reach, +reel speed." },
  { id: "line", name: "Braided Line", max: 4, base: 35, desc: "Holds more tension before it sings, then snaps. Forgiving fights." },
  { id: "lantern", name: "Dock Lantern", max: 3, base: 45, desc: "Light draws the deep ones up — and shows their true colours." },
  { id: "creel", name: "Deep Creel", max: 3, base: 30, desc: "A bigger basket: +4 counted fish a day before you must stop." },
];

const state = {
  mode: "aim", // aim | casting | waiting | bite | reeling | caught | dayover
  day: 1, dayT: 0, sunT: 0.04,
  coins: 25, quota: 120, earnedToday: 0, caughtToday: 0, caughtTotal: 0,
  fishes: [], hooked: null, bobber: null, rings: [],
  aimPower: 0.45, charging: false, chargeDir: 1, castAnim: 0,
  tension: 0, hookDist: 0, surgeT: 0, surging: false, holding: false,
  biteT: 0, biteFish: null, waitT: 0, caughtT: 0, lastCatch: null,
  bait: "worm", baitStock: { worm: 8, corn: 4, minnow: 2, glow: 1 },
  upgrades: { rod: 0, line: 0, lantern: 0, creel: 0 },
  log: Object.fromEntries(SPECIES.map((s) => [s.id, { count: 0, value: 0, best: 0 }])),
  banner: "", bannerT: 0,
};
const creelCap = () => 8 + state.upgrades.creel * 4;

// --- tiny WebAudio voice: plip, bite, reel clicks, catch chime -----------
let audio = null;
function tone(freq, dur, type = "sine", gain = 0.08, slide = 0) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audio.currentTime + dur);
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + dur);
  } catch { /* sound is a garnish, never a gate */ }
}
const sfx = {
  cast: () => tone(620, 0.22, "sine", 0.05, -380),
  plip: () => tone(340, 0.16, "sine", 0.09, -190),
  bite: () => { tone(880, 0.1, "triangle", 0.1); setTimeout(() => tone(1174, 0.14, "triangle", 0.1), 90); },
  snap: () => tone(1400, 0.2, "sawtooth", 0.05, -1200),
  catchIt: () => [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.24, "triangle", 0.09), i * 95)),
  coin: () => tone(1568, 0.12, "square", 0.035),
};

// --- fish population ------------------------------------------------------
function spawnFish(forceSpecies = null) {
  const species = forceSpecies || pickSpecies(rng, state.bait, state.upgrades.lantern, state.day);
  const fish = makeFish(rng, species, WATER);
  fish.x = WATER.left + rng() * (WATER.right - WATER.left);
  state.fishes.push(fish);
  return fish;
}
for (let i = 0; i < 9; i++) spawnFish();

// --- casting, biting, reeling ---------------------------------------------
function cast() {
  if (state.baitStock[state.bait] <= 0) {
    showBanner(`No ${BAITS.find((b) => b.id === state.bait).name} left — buy bait in the shop`);
    return;
  }
  if (state.caughtToday >= creelCap()) {
    showBanner("Creel is full for today — upgrade it, or wait for dawn");
    return;
  }
  state.baitStock[state.bait]--;
  state.mode = "casting";
  state.castAnim = 0;
  const tip = rodTip(state, perfT);
  const vx = 125 + state.aimPower * 345 + state.upgrades.rod * 22;
  const vy = -(330 + state.aimPower * 190);
  state.bobber = { x: tip.x, y: tip.y, vx, vy, flying: true };
  sfx.cast();
  refreshPanel();
}

function landBobber() {
  const b = state.bobber;
  b.flying = false;
  b.y = VIEW.waterTop + 4;
  b.x = Math.min(b.x, VIEW.w - 24);
  state.mode = "waiting";
  state.waitT = 0;
  state.rings.push({ x: b.x, age: 0 });
  sfx.plip();
  // A fresh cast stirs the water: one or two new shadows slide in.
  if (rng() < 0.75) spawnFish();
}

function startBite(fish) {
  state.mode = "bite";
  state.biteFish = fish;
  state.biteT = fish.species.kind === "shy" ? 0.55 : 0.85;
  sfx.bite();
}

function strike() {
  const fish = state.biteFish;
  if (!fish) return;
  fish.state = "hooked";
  state.hooked = fish;
  state.bobber = null;
  state.mode = "reeling";
  state.tension = 0.34;
  state.hookDist = Math.max(4, (fish.x - VIEW.dockX) / 52);
  state.surgeT = 0.7;
  state.surging = false;
  state.holding = !!state.pressHeld;
  showBanner(`${fish.species.name} hooked!`);
}

function loseFish(reason) {
  if (state.hooked) {
    state.hooked.state = "swim";
    state.hooked.interest = 0;
    state.hooked.homeY = Math.min(WATER.bottom, state.hooked.y + 60);
  }
  state.hooked = null;
  state.bobber = null;
  state.biteFish = null;
  state.mode = "aim";
  showBanner(reason);
  if (reason.includes("snapped")) sfx.snap();
}

function landCatch() {
  const fish = state.hooked;
  const s = fish.species;
  const value = Math.round(s.value * (0.7 + fish.size * 0.45));
  state.coins += value;
  state.earnedToday += value;
  state.caughtToday++;
  state.caughtTotal++;
  const entry = state.log[s.id];
  entry.count++; entry.value += value;
  entry.best = Math.max(entry.best, fish.weightKg);
  state.lastCatch = { species: s, weightKg: fish.weightKg, value };
  state.fishes = state.fishes.filter((f) => f !== fish);
  state.hooked = null;
  state.mode = "caught";
  state.caughtT = 2.6;
  sfx.catchIt(); setTimeout(sfx.coin, 320);
  showCatchCard();
  refreshPanel();
  if (state.earnedToday >= state.quota && !state.quotaMet) {
    state.quotaMet = true;
    setTimeout(() => showBanner("Quota inked in full — the rest of the day is gravy"), 1400);
  }
}

function updateReeling(dt) {
  const fish = state.hooked;
  const s = fish.species;
  state.surgeT -= dt;
  if (state.surgeT <= 0) {
    state.surging = !state.surging;
    state.surgeT = state.surging ? 0.7 + rng() * 0.9 : 0.9 + rng() * 1.3;
  }
  const lineBonus = state.upgrades.line * 0.14;
  const pull = s.fight * fish.size * (state.surging ? 0.62 : 0.2);
  if (state.holding) {
    state.tension += dt * (0.34 + pull - lineBonus * 0.4);
    state.hookDist -= dt * (3.6 + state.upgrades.rod * 0.6) * (state.surging ? 0.4 : 1);
  } else {
    state.tension -= dt * 0.55;
    state.hookDist += dt * (state.surging ? 1.05 * s.fight : 0.2);
  }
  state.tension = Math.max(0.04, state.tension);
  // The fish thrashes toward the dock as the line shortens.
  const targetX = VIEW.dockX + 90 + state.hookDist * 52;
  fish.x += (targetX - fish.x) * Math.min(1, dt * 2.2);
  fish.dir = state.surging ? 1 : -1;
  fish.phase += dt * (state.surging ? 16 : 8);
  const depthPull = WATER.top + (s.depth[0] + s.depth[1]) / 2 * (WATER.bottom - WATER.top);
  const targetY = state.hookDist < 4 ? VIEW.waterTop + 16
    : depthPull - (1 - state.hookDist / 30) * 90;
  fish.y += (targetY - fish.y) * Math.min(1, dt * 1.6);
  if (state.tension >= 1 + lineBonus) return loseFish("The line snapped — it got away with the bait");
  if (state.hookDist > 20) return loseFish("It ran for the deep water and shook the hook");
  if (state.hookDist <= 0.4) landCatch();
}

// --- day cycle --------------------------------------------------------------
function endDay() {
  state.mode = "dayover";
  const met = state.earnedToday >= state.quota;
  showBanner(met
    ? `Dusk. Quota met: ${state.earnedToday}c of ${state.quota}c — Day ${state.day + 1} asks more`
    : `Dusk. ${state.earnedToday}c of ${state.quota}c — the ledger keeps the debt`);
  setTimeout(() => {
    state.day++;
    state.dayT = 0;
    state.quota = Math.round(state.quota * 1.35);
    state.earnedToday = 0;
    state.caughtToday = 0;
    state.quotaMet = false;
    state.baitStock.worm += 4;
    state.mode = "aim";
    showBanner(`Day ${state.day} — quota ${state.quota}c. Four worms on the house.`);
    refreshPanel();
  }, 4200);
}

// --- input ------------------------------------------------------------------
const canvas = document.getElementById("pond");
function pressDown() {
  state.pressHeld = true;
  if (state.mode === "aim") { state.charging = true; state.chargeDir = 1; }
  else if (state.mode === "bite") strike();
  else if (state.mode === "reeling") state.holding = true;
}
function pressUp() {
  state.pressHeld = false;
  if (state.mode === "aim" && state.charging) { state.charging = false; cast(); }
  state.holding = false;
}
canvas.addEventListener("mousedown", pressDown);
window.addEventListener("mouseup", pressUp);
canvas.addEventListener("mousemove", (e) => {
  if (state.mode === "aim" && !state.charging) {
    const r = canvas.getBoundingClientRect();
    state.aimPower = Math.max(0.08, Math.min(1, (e.clientX - r.left - 260) / 560));
  }
});
window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (e.code === "Space") { e.preventDefault(); pressDown(); }
  const idx = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(e.code);
  if (idx >= 0) selectBait(BAITS[idx].id);
  if (e.code === "KeyB") showTab("shop");
  if (e.code === "KeyL") showTab("log");
});
window.addEventListener("keyup", (e) => { if (e.code === "Space") pressUp(); });

// --- ledger panel -------------------------------------------------------------
const $ = (id) => document.getElementById(id);
function clockText() {
  const mins = 360 + state.sunT * 810; // 06:00 → 19:30
  const hh = Math.floor(mins / 60), mm = Math.floor(mins % 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
function refreshPanel() {
  $("hud-day").textContent = state.day;
  $("hud-sun").textContent = clockText();
  $("hud-coins").textContent = state.coins;
  $("hud-caught").textContent = `${state.caughtToday}/${creelCap()}`;
  $("quota-label").textContent = `Quota ${state.quota}c`;
  $("quota-num").textContent = `${state.earnedToday} / ${state.quota}`;
  $("quota-fill").style.width = `${Math.min(100, state.earnedToday / state.quota * 100)}%`;

  const rows = SPECIES.map((s) => {
    const e = state.log[s.id];
    if (!e.count) {
      return `<div class="log-row undiscovered"><span class="swatch" style="background:#3a4a52"></span>
        <span class="nm">? ? ? — ${s.note}</span><span class="ct">—</span><span class="vl">—</span></div>`;
    }
    return `<div class="log-row"><span class="swatch" style="background:${s.body}"></span>
      <span class="nm">${s.name}</span><span class="ct">×${e.count} · best ${e.best.toFixed(1)}kg</span>
      <span class="vl">${e.value}c</span></div>`;
  }).join("");
  $("panel-log").innerHTML = rows +
    `<div class="log-total"><span>Today's worth</span><span>${state.earnedToday}c · ${state.caughtToday} fish</span></div>
     <div class="log-total"><span>Ledger, all days</span><span>${state.caughtTotal} fish inked</span></div>`;

  const shopRows = UPGRADES.map((u) => {
    const lvl = state.upgrades[u.id];
    const price = Math.round(u.base * Math.pow(1.8, lvl));
    const maxed = lvl >= u.max;
    return `<div class="shop-row"><div class="top"><span class="nm">${u.name}</span>
      <span class="lvl">${"●".repeat(lvl)}${"○".repeat(u.max - lvl)}</span></div>
      <div class="desc">${u.desc}</div>
      <button data-upgrade="${u.id}" ${maxed || state.coins < price ? "disabled" : ""}>
      ${maxed ? "Finest made" : `Buy — ${price}c`}</button></div>`;
  }).join("");
  const baitRows = BAITS.map((b) => `
    <div class="shop-row"><div class="top"><span class="nm">${b.name} ×5</span>
    <span class="lvl">have ${state.baitStock[b.id]}</span></div>
    <div class="desc">${b.blurb}</div>
    <button data-baitbuy="${b.id}" ${state.coins < b.price * 5 ? "disabled" : ""}>Buy — ${b.price * 5}c</button></div>`).join("");
  $("panel-shop").innerHTML = shopRows + baitRows;
  for (const btn of $("panel-shop").querySelectorAll("button")) {
    btn.addEventListener("click", () => {
      if (btn.dataset.upgrade) buyUpgrade(btn.dataset.upgrade);
      if (btn.dataset.baitbuy) buyBait(btn.dataset.baitbuy);
    });
  }

  $("baits").innerHTML = BAITS.map((b, i) => `
    <button class="bait ${state.bait === b.id ? "sel" : ""} ${state.baitStock[b.id] ? "" : "empty"}"
      data-bait="${b.id}" type="button">
      <span class="bn">${i + 1} ${b.name}</span><span class="bc">× ${state.baitStock[b.id]}</span>
    </button>`).join("");
  for (const btn of $("baits").querySelectorAll("button")) {
    btn.addEventListener("click", () => selectBait(btn.dataset.bait));
  }
}
function buyUpgrade(id) {
  const u = UPGRADES.find((x) => x.id === id);
  const price = Math.round(u.base * Math.pow(1.8, state.upgrades[id]));
  if (state.coins < price || state.upgrades[id] >= u.max) return;
  state.coins -= price;
  state.upgrades[id]++;
  sfx.coin();
  showBanner(`${u.name} improved — level ${state.upgrades[id]}`);
  refreshPanel();
}
function buyBait(id) {
  const b = BAITS.find((x) => x.id === id);
  if (state.coins < b.price * 5) return;
  state.coins -= b.price * 5;
  state.baitStock[id] += 5;
  sfx.coin();
  refreshPanel();
}
function selectBait(id) {
  if (state.mode !== "aim") return;
  state.bait = id;
  refreshPanel();
}
function showTab(which) {
  $("tab-log").classList.toggle("active", which === "log");
  $("tab-shop").classList.toggle("active", which === "shop");
  $("panel-log").classList.toggle("hidden", which !== "log");
  $("panel-shop").classList.toggle("hidden", which !== "shop");
}
$("tab-log").addEventListener("click", () => showTab("log"));
$("tab-shop").addEventListener("click", () => showTab("shop"));

let bannerTimer = null;
function showBanner(text) {
  const el = $("banner");
  el.textContent = text;
  el.classList.remove("hidden");
  clearTimeout(bannerTimer);
  if (!params.get("shot")) {
    bannerTimer = setTimeout(() => el.classList.add("hidden"), 2600);
  }
}
function showCatchCard() {
  const c = state.lastCatch;
  const el = $("catch-card");
  el.innerHTML = `<div class="cc-kicker">Inked into the ledger</div>
    <div class="cc-name">${c.species.name}</div>
    <div class="cc-line">${c.weightKg.toFixed(2)} kg · ${c.species.note}</div>
    <div class="cc-value">+${c.value} coins · catch #${state.caughtToday} today</div>`;
  el.classList.remove("hidden");
  if (!params.get("shot")) setTimeout(() => el.classList.add("hidden"), 2500);
}

// --- main loop ----------------------------------------------------------------
let perfT = 0, lastMs = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastMs) / 1000);
  lastMs = nowMs;
  perfT += dt;
  tick(dt);
  drawScene(canvas.getContext("2d"), state, perfT);
  requestAnimationFrame(frame);
}

function tick(dt) {
  if (state.mode !== "dayover") {
    state.dayT += dt;
    state.sunT = Math.min(1, 0.04 + (state.dayT / DAY_SECONDS) * 0.94);
    if (state.dayT >= DAY_SECONDS && state.mode !== "reeling") endDay();
    if (Math.floor(perfT * 2) !== Math.floor((perfT - dt) * 2)) refreshPanel();
  }
  for (const ring of state.rings) ring.age += dt;
  state.rings = state.rings.filter((r) => r.age < 1.1);

  if (state.mode === "aim" && state.charging) {
    state.aimPower += state.chargeDir * dt * 0.85;
    if (state.aimPower > 1) { state.aimPower = 1; state.chargeDir = -1; }
    if (state.aimPower < 0.08) { state.aimPower = 0.08; state.chargeDir = 1; }
  }
  if (state.mode === "casting" && state.bobber) {
    state.castAnim += dt * 2.4;
    const b = state.bobber;
    b.vy += 620 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y >= VIEW.waterTop + 4 && b.vy > 0) landBobber();
  }
  if (state.mode === "waiting") {
    state.waitT += dt;
    const eager = state.fishes
      .filter((f) => f.state === "approach" && f.interest > 1)
      .sort((a, b) => b.interest - a.interest)[0];
    if (eager) startBite(eager);
    else if (state.waitT > 26) loseFish("Nothing biting out there — reel in and cast again");
  }
  if (state.mode === "bite") {
    state.biteT -= dt;
    if (state.biteT <= 0) {
      state.biteFish.interest = 0;
      state.biteFish.state = "swim";
      loseFish("Too slow — it spat the bait and vanished");
    }
  }
  if (state.mode === "reeling") updateReeling(dt);
  if (state.mode === "caught") {
    state.caughtT -= dt;
    if (state.caughtT <= 0) state.mode = "aim";
  }

  const bobberPos = state.bobber && !state.bobber.flying ? state.bobber : null;
  state.fishes = state.fishes.filter((f) =>
    f === state.hooked || swimFish(f, dt, perfT, WATER, bobberPos, state.bait));
  while (state.fishes.length < 8) spawnFish();
}

// --- screenshot scenes: real game states, staged deterministically -----------
// ?shot=reel|catch|shop|dusk renders the actual game mid-moment so the
// maker's screenshots show water, line, fish, counted catch and ledger.
function stageShot(name) {
  state.coins = 186;
  state.earnedToday = 96;
  state.caughtToday = 6;
  state.caughtTotal = 23;
  state.day = 2;
  state.quota = 160;
  state.baitStock = { worm: 11, corn: 6, minnow: 4, glow: 3 };
  const seedLog = { perch: [7, 48, 0.8], dace: [5, 27, 0.4], carp: [4, 61, 3.1], pike: [3, 74, 2.4], catfish: [2, 71, 4.6], koi: [1, 42, 1.3], golden: [0, 0, 0] };
  for (const [id, [count, value, best]] of Object.entries(seedLog)) {
    state.log[id] = { count, value, best };
  }
  state.fishes = [];
  const place = (id, x, y, size, dir = 1) => {
    const f = makeFish(rng, speciesById(id), WATER);
    f.x = x; f.y = y; f.homeY = y; f.size = size; f.dir = dir; f.vx = dir * 20;
    state.fishes.push(f);
    return f;
  };
  place("perch", 430, 420, 1.0);
  place("dace", 640, 380, 0.75, -1);
  place("carp", 760, 500, 1.45, -1);
  place("catfish", 560, 618, 1.8);
  place("koi", 830, 440, 1.1, -1);

  if (name === "reel") {
    state.sunT = 0.3; state.dayT = DAY_SECONDS * 0.28;
    const pike = place("pike", 585, 452, 1.65, 1);
    pike.state = "hooked";
    state.hooked = pike;
    state.mode = "reeling";
    state.tension = 0.68;
    state.hookDist = 13.2;
    state.surging = true;
    showBanner("Bell Pike hooked!");
  } else if (name === "catch") {
    state.sunT = 0.46; state.dayT = DAY_SECONDS * 0.44;
    state.mode = "caught";
    state.caughtT = 99;
    state.lastCatch = { species: speciesById("carp"), weightKg: 3.08, value: 21 };
    state.bobber = { x: 618, y: VIEW.waterTop + 4, flying: false };
    state.rings.push({ x: 618, age: 0.35 }, { x: 618, age: 0.7 });
    showCatchCard();
  } else if (name === "shop") {
    state.sunT = 0.58; state.dayT = DAY_SECONDS * 0.56;
    state.upgrades = { rod: 2, line: 1, lantern: 1, creel: 0 };
    state.mode = "aim";
    state.aimPower = 0.62;
    showTab("shop");
    showBanner("Tackle shop — spend the day's worth wisely");
  } else if (name === "dusk") {
    state.sunT = 0.9; state.dayT = DAY_SECONDS * 0.9;
    state.earnedToday = 151;
    state.upgrades.lantern = 2;
    state.bait = "glow";
    const gold = place("golden", 672, 486, 1.25, -1);
    gold.state = "approach";
    state.bobber = { x: 612, y: VIEW.waterTop + 4, flying: false };
    state.mode = "waiting";
    state.rings.push({ x: 612, age: 0.4 });
    showBanner("Something golden is circling the glow grub…");
  }
  refreshPanel();
}

refreshPanel();
if (params.get("shot")) stageShot(params.get("shot"));
else showBanner("Day 1 — quota 120c before dusk. Cast away, keeper.");
requestAnimationFrame(frame);
