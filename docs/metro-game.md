# Mini Metro TP.HCM

Open **Map utilities → Play the metro game**. The game is a standalone page at `/game/play.html` (Vercel's clean URL is `/game/play`). The map adds one ordinary link and does not fetch the game's assets, even after the utilities section opens. The game does not expand the offline Metro 1 guide's service-worker scope.

## How to play

Choose Classic or Zen, select a line, and connect two stations with a swipe, drag, or by activating one station and then another. The station shape describes the type of destination, not a particular real stop. Add more trains with **+ Train**, or use a second line through a shared station to transfer passengers. A river crossing consumes tunnel capacity; removing that segment frees the capacity. Pause and 2× are available independently.

In Classic, a sustained queue beyond the capacity limit ends the run. Zen keeps running and still shows the pressure on stations. Each simulated week has an 18-second Saigon Rush; the airport and fireworks events join the rotation once their game locations unlock. At the end of the week, choose one of the offered upgrades. The Classic record stays in browser storage; the share action copies a text summary only. Toggle the warm Day or neon Midnight theme from the overlay. Short pentatonic audio cues are synthesized locally only after the player turns sound on.

## Design and data boundary

The full-screen board uses original vectors and normalized station positions inspired by the Saigon River, Thủ Thiêm, and the [connected Nhiêu Lộc–Thị Nghè and Tàu Hủ–Bến Nghé waterways](https://congbao.hochiminhcity.gov.vn/cong-bao/van-ban/quyet-dinh/so/993-qd-ubnd/ngay/14-03-2025/tai-ve/47820#page=6). Fixed overlay controls leave a safe playable area for the stations. Some names come from [HURC's Line 1 station list](https://hurc.metrohcm.ttgt.vn/trang-chu?lang=vi-vn&tenant=hurc); other names represent illustrative places. The six game colors are a contrasting palette for player-built tracks and are independent of the planning map. The geometry, routes, passenger counts, costs, and 2026–2045 milestones are game rules, not transport advice, official route or opening-year commitments, or measured demand. Inspired by [Mini Metro](https://dinopoloclub.com/games/mini-metro/); no third-party game assets are included.

`game/engine.mjs` keeps simulation and resource accounting separate from `game/ui.mjs`. The seeded model advances on fixed steps with capped frame deltas. Routing allows one transfer through a station shared by two player-built routes. The renderer rounds octilinear bends and separates parallel lanes; train placement and pointer hit testing use the rendered path. Track edits are validated before mutation; cancelled or rejected edits do not spend resources. Deployed builds can use clean URLs without changing the game asset directory.

## Reproduction

```sh
CHROMIUM_BIN=/path/to/chromium node --test --test-concurrency=1 tests/*.cjs
python3 -m unittest discover -s scripts
```

The interaction checks use desktop Chromium and simulated touch. They do not imply testing on a physical phone or on every browser.
