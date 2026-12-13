# Dawnwater Ledger

[![make.fun competition](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/tukangfitnah/dawnwater-ledger/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/tukangfitnah/dawnwater-ledger/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)

A fishing game about keeping the books. You are the keeper of Dawnwater, a
mountain lake that opens at first light and closes at dusk. Every day the
ledger sets a coin quota; every catch is weighed, valued and inked in beside
its species. Meet the quota before the sun goes down, spend the surplus at
the tackle shop, and come back tomorrow to a harder page.

## How it plays

- **Aim and cast** — move the mouse to set the throw, hold Space (or the
  mouse) to charge power, release to cast. The dotted arc shows where the
  bobber will land; farther water is deeper and richer.
- **Choose your bait** (keys 1–4): worm for honest fish, corn for the shy
  Paper Koi, minnow for the Bell Pike, glow grub for what sleeps in the mud.
  Bait is consumed per cast and restocked at the shop.
- **Watch the shadows** — seven species swim at their own depths with their
  own tempers: darting Quick Dace, cruising Ember Perch and Ledger Carp,
  ambush Bell Pike, the deep Mud Abbot, the splash-shy Paper Koi, and one
  golden Dawnwater Gold. Fish that like your bait circle it, closer each
  pass, until one commits.
- **Strike on the bite** — when the bobber plunges and the "!" flies, press
  fast. Too slow and it spits the bait.
- **Play the tension** — hold to reel while the fish rests; release and give
  line while it surges. The tension meter runs green to red: pin it in the
  red and the line snaps; let it run too far and it shakes the hook.
- **The ledger** — the catch log counts every species, its best weight and
  its total value, beside today's worth and the quota bar. The creel basket
  on the dock counts today's fish.
- **The tackle shop** — coins buy a longer Willow Rod, stronger Braided
  Line, a brighter Dock Lantern that draws deep fish up and reveals their
  colours, a Deep Creel for more counted fish a day, and more bait.
- **The day** — the sun crosses the sky from 06:00 to 19:30 in about three
  and a half minutes. Quota grows 35% a day; unmet quotas stay in the book.

## Run it

Open `game/index.html` in a desktop browser — it plays offline from static
files, no network, no build step. Or serve it:

```
node serve.ts        # http://localhost:8080
```

Entry program (Node 22), as the grader runs it:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` + `game/style.css` — the stage and the ledger panel
- `game/src/main.js` — game state, casting, the bite, the tension fight,
  the day cycle, shop and log
- `game/src/species.js` — the seven species, baits, and swimming behaviour
- `game/src/render.js` — dawn-to-dusk sky, layered water, dock, angler,
  fish, line and tension meter, all painted on canvas
- `vendor/makefun-game.ts` — the kit library, copied unchanged
- `screenshots/` — four real renders of the game mid-moment

Original idea, art, names and sounds. MIT licensed.
