# Mini Metro TP.HCM

Open **Map utilities → Play the metro game**. The game is a standalone page at `/game/play.html` (Vercel's clean URL is `/game/play`). The map adds one ordinary link and does not fetch the game's assets, even after the utilities section opens. The game does not expand the offline Metro 1 guide's service-worker scope.

## How to play

Choose Classic or Zen, select a line, and connect two stations with a swipe, drag, or by activating one station and then another. The station shape describes the type of destination, not a particular real stop. Add more trains with **+ Train**, or use a second line through a shared station to transfer passengers. A river crossing consumes tunnel capacity; removing that segment frees the capacity. Pause and 2× are available independently.

In Classic, a sustained queue beyond the capacity limit ends the run. Zen keeps running and still shows the pressure on stations. At the end of each simulated week, choose one of the offered upgrades. The Classic record stays in browser storage; the share action copies a text summary only. Audio is synthesized locally and starts only if the player turns it on.

## Design and data boundary

The board uses original vectors and normalized station positions inspired by the Saigon River, the Nhiêu Lộc–Thị Nghè canal and Thủ Thiêm. Some names come from [HURC's Line 1 station list](https://hurc.metrohcm.ttgt.vn/trang-chu?lang=vi-vn&tenant=hurc); other names represent illustrative places. Line colors reuse the corresponding planning-map palette from this repository. The geometry, routes, passenger counts, costs, and 2026–2045 milestones are game rules, not transport advice, official route or opening-year commitments, or measured demand. Inspired by [Mini Metro](https://dinopoloclub.com/games/mini-metro/); no third-party game assets are included.

`game/engine.mjs` keeps simulation and resource accounting separate from `game/ui.mjs`. The seeded model advances on fixed steps with capped frame deltas. Routing allows one transfer through an actual station shared by two player-built routes. Track edits are validated before mutation; cancelled or rejected edits do not spend resources. Deployed builds can use clean URLs without changing the game asset directory.

## Reproduction

```sh
CHROMIUM_BIN=/path/to/chromium node --test --test-concurrency=1 tests/*.cjs
python3 -m unittest discover -s scripts
```

The interaction checks use desktop Chromium and simulated touch. They do not imply testing on a physical phone or on every browser.
