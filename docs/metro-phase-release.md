# HCMC Metro map update

This update separates what riders can use today from what the map can only illustrate about future lines. It does not turn planned stations, geometric overlaps or planning years into confirmed service.

| Phase | What changed | Main files |
| --- | --- | --- |
| 1 · Core map UX | Search suggests stations and known places in one place without guessing ambiguous matches. Station popups stay clear of map controls; the Line 1 guide links to exact stops; closing station focus restores the previous view when appropriate. Landmark zoom and route names match the data. | `assets/app.js`, `assets/styles.css`, `assets/metro-address-search.js`, `assets/metro-landmark-art.js`, `index.html` |
| 2 · What is near a station | Inspect lines directly on the map. Search 53 local reference places. The Line 1 guide shows station order, fare bands and sourced last-mile information with separate notes for exits, parking and buses. | `assets/metro-destination-reference.js`, `assets/metro-line1-guide.js`, `assets/metro-line1-trip.js`, `assets/metro-line1-last-mile.js`, `assets/metro-line1-reference.js` |
| 3 · Today versus planning | Compare timeline layers or keep a custom selection. Try Line 1 trips or the limited 2030 Bến Thành–Tham Lương simulation. Choose Vietnamese or English and optionally show a clearly labeled walking-time equivalent for nearby operating stations. | `assets/app.js`, `assets/metro-journey.js`, `assets/metro-i18n.js`, `assets/metro-nearby*.js`, `assets/styles.css`, `index.html` |
| 4 · Filter and return | Filter by audited project progress, [save stations or lines locally](favorites.md) and [save the Metro 1 guide for offline use](metro1-offline.md). | `assets/app.js`, `assets/styles.css`, `index.html`, `assets/metro-favorites.js`, `metro1-offline/`, `vercel.json` |

## Data limits

- [Reference destinations](destination-reference-points.md) use approximate points, not guaranteed entrances. The Suối Tiên park bridge and the bus terminal are separate destinations. The airport does not have direct operating Metro service in this map.
- [Last-mile notes](line1-last-mile.md) cover all 14 Line 1 stations, but categories may be partial or unverified. Places, bus routes and operating information can change. The [fare guide](metro1-trip.md) shows published fare bands and points to the operator for an exact price; it does not invent fares or times between station pairs.
- The [journey simulator](metro-journey.md) covers operating Line 1 and a sourced part of planned Line 2. Bến Thành is a **planned** transfer in the simulation. Other 2030 lines and the 2035/2045 networks do not yet have enough verified data for routing. There are no live train times or turn-by-turn directions.
- [Walking equivalents](nearby-walking-reference.md) use straight-line distance at an assumed 60 m/min, not a walking route. Street and river crossings can make real trips longer or impossible. Device location and manual pins stay out of links and are not sent to search providers.
- Open the offline guide and select Save while online. It keeps the 14-stop schematic and dated fare/hour references, not basemap tiles, live information or location. Site settings or the browser can remove saved data. See [language behavior](language.md) for link compatibility and what keeps its original Vietnamese name.

## Verification

The integrated candidate passed **234/234 Node/Chromium tests and 2/2 Python checks**, including seven progress-filter tests, five favorites tests and eight offline-guide tests. A separate Chromium walkthrough at 1440×900 and 390×844 covered a legacy station link, status and browser history, local saves, simulated GPS isolation, and cold versus saved offline use. With the basemap disabled, those runs reported no console errors, failed local requests, external requests or horizontal overflow. This is not a live tile-provider or physical-phone test.

Run the Node/Chromium tests with `node --test --test-concurrency=1 tests/*.cjs` and the data checks with `python3 -m unittest discover -s scripts`. Set `CHROMIUM_BIN` if needed to point to a compatible Chromium binary. This static project has no separate build or lint script; the checks also include JavaScript syntax and the asset references in the entry page.
