// The fish of Dawnwater: seven species, each with its own depth, temper and
// price in the ledger. Behaviour kinds drive how a shadow moves and how hard
// it fights once hooked: cruiser, darter, sinker, circler, shy, golden.

export const BAITS = [
  { id: "worm", name: "Worm", price: 1, blurb: "Honest bait. Everything nibbles." },
  { id: "corn", name: "Corn", price: 1, blurb: "Sweet. The shy ones trust it." },
  { id: "minnow", name: "Minnow", price: 3, blurb: "For hunters with teeth." },
  { id: "glow", name: "Glow Grub", price: 5, blurb: "Shines where the sun gives up." },
];

export const SPECIES = [
  {
    id: "perch", name: "Ember Perch", kind: "cruiser", depth: [0.18, 0.42],
    size: [0.7, 1.15], weight: [0.3, 0.9], value: 6, fight: 0.55, speed: 34,
    body: "#e08a3c", belly: "#f6cf8f", fin: "#b85c1e", likes: ["worm", "corn"],
    note: "Striped like a struck match.",
  },
  {
    id: "dace", name: "Quick Dace", kind: "darter", depth: [0.1, 0.3],
    size: [0.55, 0.85], weight: [0.15, 0.4], value: 5, fight: 0.7, speed: 58,
    body: "#9fd4d8", belly: "#e8f6f2", fin: "#4d8f96", likes: ["worm"],
    note: "Gone before the ripple settles.",
  },
  {
    id: "carp", name: "Ledger Carp", kind: "cruiser", depth: [0.35, 0.6],
    size: [1.1, 1.7], weight: [1.2, 3.4], value: 14, fight: 0.85, speed: 26,
    body: "#b39a55", belly: "#e6d5a3", fin: "#7d6527", likes: ["corn", "worm"],
    note: "Old, round, and worth the ink.",
  },
  {
    id: "pike", name: "Bell Pike", kind: "darter", depth: [0.3, 0.55],
    size: [1.2, 1.9], weight: [1.0, 2.8], value: 22, fight: 1.25, speed: 46,
    body: "#5d7d4a", belly: "#cfd9a8", fin: "#3c5527", likes: ["minnow"],
    note: "Ambushes from the weed beds.",
  },
  {
    id: "catfish", name: "Mud Abbot", kind: "sinker", depth: [0.72, 0.92],
    size: [1.3, 2.1], weight: [2.0, 5.2], value: 30, fight: 1.45, speed: 18,
    body: "#5a5f73", belly: "#a9adc0", fin: "#383c4e", likes: ["glow", "minnow"],
    note: "Sleeps in the deep mud, whiskers first.",
  },
  {
    id: "koi", name: "Paper Koi", kind: "shy", depth: [0.22, 0.45],
    size: [0.9, 1.3], weight: [0.8, 1.6], value: 38, fight: 0.95, speed: 30,
    body: "#f2ede2", belly: "#ffffff", fin: "#d84f35", likes: ["corn"],
    note: "Flees a splash. Trusts only corn.",
  },
  {
    id: "golden", name: "Dawnwater Gold", kind: "golden", depth: [0.4, 0.7],
    size: [1.0, 1.4], weight: [1.5, 2.6], value: 90, fight: 1.7, speed: 64,
    body: "#ffd23e", belly: "#fff0a8", fin: "#e09a00", likes: ["glow"],
    note: "One per dawn, if the ledger is kind.",
  },
];

export function speciesById(id) {
  return SPECIES.find((s) => s.id === id);
}

// Weighted spawn table; rarer fish need the right bait in the water and a
// lantern bright enough to be worth their while.
export function pickSpecies(rng, baitId, lanternLevel, day) {
  const weights = SPECIES.map((s) => {
    let w = { perch: 30, dace: 26, carp: 18, pike: 10, catfish: 7, koi: 5, golden: 1.2 }[s.id];
    if (s.likes.includes(baitId)) w *= 2.6;
    if (s.id === "catfish" || s.id === "golden") w *= 0.55 + lanternLevel * 0.45;
    if (s.id === "golden" && baitId !== "glow") w *= 0.15;
    if (s.id === "koi" && baitId !== "corn") w *= 0.25;
    return w * (1 + (day - 1) * 0.06);
  });
  let total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

let nextFishId = 1;

// A living shadow in the water column. x/y are canvas pixels; depthFrac is
// 0 at the surface, 1 at the lake bed.
export function makeFish(rng, species, water) {
  const depthFrac = species.depth[0] + rng() * (species.depth[1] - species.depth[0]);
  const size = species.size[0] + rng() * (species.size[1] - species.size[0]);
  const fromLeft = rng() < 0.5;
  return {
    id: nextFishId++,
    species,
    size,
    weightKg: species.weight[0] + (size - species.size[0]) /
      Math.max(0.01, species.size[1] - species.size[0]) * (species.weight[1] - species.weight[0]),
    x: fromLeft ? water.left - 60 : water.right + 60,
    y: water.top + depthFrac * (water.bottom - water.top),
    homeY: water.top + depthFrac * (water.bottom - water.top),
    dir: fromLeft ? 1 : -1,
    vx: 0, vy: 0,
    phase: rng() * Math.PI * 2,
    burstT: rng() * 2,
    state: "swim", // swim | approach | hooked | flee
    interest: 0,
  };
}

// One tick of free-swimming behaviour. `bobber` may be null; a fish that
// likes the bait drifts toward it and circles before biting.
export function swimFish(fish, dt, t, water, bobber, baitId) {
  const s = fish.species;
  fish.phase += dt * (4 + s.speed * 0.05);
  fish.burstT -= dt;

  let targetVx = fish.dir * s.speed;
  let targetY = fish.homeY + Math.sin(t * 0.7 + fish.phase) * 10;

  if (s.kind === "darter") {
    // Long stillness, then a silver dash.
    const cycle = (t + fish.phase) % 3.2;
    targetVx = fish.dir * s.speed * (cycle < 0.55 ? 3.1 : 0.25);
  } else if (s.kind === "sinker") {
    targetY = fish.homeY + Math.sin(t * 0.35 + fish.phase) * 5;
  } else if (s.kind === "golden") {
    targetY = fish.homeY + Math.sin(t * 1.6 + fish.phase) * 26;
  }

  if (bobber && fish.state === "swim") {
    const dx = bobber.x - fish.x;
    const dy = bobber.y - fish.y;
    const dist = Math.hypot(dx, dy);
    const likes = s.likes.includes(baitId);
    if (s.kind === "shy" && !likes && dist < 190) {
      targetVx = (dx > 0 ? -1 : 1) * s.speed * 2.2; // spooked by the splash
    } else if (likes && dist < 330) {
      fish.state = "approach";
    }
  }

  if (fish.state === "approach" && bobber) {
    const dx = bobber.x - fish.x;
    const dy = (bobber.y + 14) - fish.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const orbit = 46 + Math.sin(t * 2.2 + fish.phase) * 16;
    if (dist > orbit) {
      targetVx = (dx / dist) * s.speed * 1.5;
      targetY = fish.y + (dy / dist) * 60;
    } else {
      // Circle the bait, closer each pass, until interest tips into a bite.
      targetVx = Math.cos(t * 2.2 + fish.phase) * s.speed * 1.1;
      targetY = bobber.y + 14 + Math.sin(t * 2.2 + fish.phase) * 12;
      fish.interest += dt * (s.kind === "shy" ? 0.34 : 0.55);
    }
  } else if (fish.state === "approach" && !bobber) {
    fish.state = "swim";
    fish.interest = 0;
  }

  fish.vx += (targetVx - fish.vx) * Math.min(1, dt * 2.4);
  fish.x += fish.vx * dt;
  fish.y += (targetY - fish.y) * Math.min(1, dt * 1.8);
  if (Math.abs(fish.vx) > 4) fish.dir = fish.vx > 0 ? 1 : -1;

  // Turn at the edges of the fishing ground instead of leaving forever.
  if (fish.x < water.left - 90) fish.dir = 1;
  if (fish.x > water.right + 90) fish.dir = -1;
  return fish.x > water.left - 260 && fish.x < water.right + 260;
}
