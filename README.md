# HCMC Metro 2030 Map

Interactive reference map of Ho Chi Minh City's priority urban-rail/metro network toward 2030, with project progress and Metro 1 rider information reviewed on 2026-12-27. The 2026-12-11 source geometry is preserved with the Metro 6 display adjustments below.

## Production

https://hcmc-metro-2030-map.vercel.app

## What is shown in the 2030 layer

The December 2026 review follows the city's stated target of about **255 km of metro by 2030**: operating Metro line 1 plus eight priority lines/sections. The app currently shows:

1. H.1a — Metro số 1, Bến Thành – Suối Tiên
2. H.2a1 — Metro số 2, Bến Thành – Tham Lương
3. H.2a2 — Metro số 2, Bến Thành – Thủ Thiêm
4. H.2b — Metro số 2, Tham Lương – An Hạ/2S
5. B.1 — Metro số 1 extension, TP mới Bình Dương – Suối Tiên
6. B.2 — Metro số 2, Thủ Dầu Một – TP.HCM
7. H.6a — Metro số 6 phase 1, Tân Sơn Nhất – Phú Hữu
8. H.12 — Bến Thành – Cần Giờ
9. TT.LT — Thủ Thiêm – Long Thành

Network review reference: [Dân trí, 19/11/2026](https://dantri.com.vn/thoi-su/tphcm-hoan-thien-mang-luoi-metro-huong-tam-xuyen-tam-va-vanh-dai-nam-2030-20261119183010533.htm).

The app still retains 2035/2045/reference GIS layers behind the stage filter so users can compare the wider planning network.

## Data sources

### Official HCMC planning GIS

Most baseline corridors and future-stage layers were extracted from the public planning GIS service:

- Service: `https://api-gisxaydung.tphcm.gov.vn/arcgis/rest/services/HCM/GTCC`
- Organization: Sở Quy hoạch - Kiến trúc TP.HCM
- Coordinate system: WGS84 / EPSG:4326
- Extractor: `scripts/extract_official_gtcc.py`

### Thủ Thiêm–Long Thành FEED geometry

The generalized GIS geometry for Thủ Thiêm–Long Thành is replaced by the newer public FEED/consultation CAD data published by Đồng Nai in April 2026:

- [Public consultation page](https://longthanh.dongnai.gov.vn/vi/lay-y-kien-nhan-dan/detail/Thuc-hien-tham-van-cong-dong-doi-voi-ho-so-thiet-ke-FEED-ve-phuong-an-tuyen-cong-trinh-va-vi-tri-cong-trinh-tren-tuyen-cua-Du-an-tuyen-duong-sat-Thu-Thiem-Long-Thanh-13/)
- Reported length: 47.7 km; simplified extracted geometry is about 47.34 km, split into about 41.45 km passenger mainline (S01–S20) plus 5.89 km depot connection
- Stations: CAD labels S01–S20; report text counts 19 project stations because Ga Thủ Thiêm belongs to Metro line 2
- Source CRS: VN-2000 / TM-3 105-45 (EPSG:9210), converted to WGS84 / EPSG:4326
- Extractor: `scripts/extract_ttlt_feed.py`

The bundle replaces TT.LT S04 and S05 with the estimates in `data/ttlt-reference-stations.json`. For S04 Vành đai 2 (28 December 2026), the Reference layer uses the midpoint of the station symbol in [Metro 6 Figure 1.51](https://static1.cafeland.vn/cafelandnew/hinh-anh/2026/12/11/191/Bao-cao-DTM-tuyen-6-day-du.pdf#page=130), checked against Figure 1.53 and the [consultant overview published by Tuổi Trẻ](https://tuoitre.vn/quy-mo-tong-the-duong-sat-thu-thiem-long-thanh-14-nha-ga-se-xay-dung-truoc-100260820150836314.htm). S04 remains distinct from Metro 6 ST17. The original CAD extract retains Bà Hiện for auditing. The railway alignment still follows the April files.

S05 Phú Hữu (29 December 2026) is a reference estimate west of Nguyễn Duy Trinh. Project the reviewed S04 position onto the April CAD centreline and follow it 1,650 m towards Long Thành, using the difference between Km4+719.652 and Km6+369.653 in the [station table published by Tuổi Trẻ](https://cdn2.tuoitre.vn/471584752817336320/2026/8/20/base64-1787213904011255979045.png). The current design centreline and the turnout positions remain unverified. Metro 6 ST17 is a separate station.

### OSM-derived supplement for the newest 2030 projects

Open, detailed design geometry is not yet published for every priority project. For Bến Thành–Tham Lương, Bến Thành–Thủ Thiêm, B.1 and B.2, the app uses community-maintained OpenStreetMap track/station geometry cross-checked against the newest public reports and environmental consultation documents. For Tham Lương–An Hạ/2S, it uses a routed OSM road reference along Trường Chinh–QL22 fitted to the station chainages published in the November 2026 environmental consultation dossier.

- Input snapshots: `sources/osm-lines-2026-12-11.geojson`, `sources/osm-stations-2026-12-11.geojson`, `sources/ql22-osrm-reference-2026-12-11.geojson`
- Output: `data/latest-osm-supplement.geojson`
- Extractor: `scripts/extract_latest_osm_supplement.py`
- License: OSM-derived geometry is subject to the [Open Database License](https://opendatacommons.org/licenses/odbl/); keep © OpenStreetMap contributors attribution
- Method: paired OSM track ways are assembled and averaged into visual centerlines; the H.2 extension is routed along the OSM road network and trimmed/interpolated using chainage AK17+250–AK50+114, then lightly simplified in EPSG:32648 meters

Additional project references:

- B.1: [HCMC environmental consultation dossier](https://sonnmt.hochiminhcity.gov.vn/draftdocument?item=97fdd61d87022d448645ce3d766ba02a)
- B.2: [HCMC environmental consultation dossier](https://sonnmt.hochiminhcity.gov.vn/draftdocument?item=066ef649dd49df4e2c3a2c4d019416b8)
- H.2 Bến Thành–Tham Lương: [Dân trí station-location report](https://dantri.com.vn/thoi-su/lo-dien-11-vi-tri-nha-ga-tuyen-metro-so-2-tu-ben-thanh-den-tham-luong-20260124230140908.htm)
- H.2 Bến Thành–Thủ Thiêm: [VietnamNet station-location report](https://vietnamnet.vn/vi-tri-6-nha-ga-cua-tuyen-metro-ben-thanh-thu-thiem-2509879.html)
- H.2 Tham Lương–An Hạ/2S: [HCMC environmental consultation dossier](https://sonnmt.hochiminhcity.gov.vn/draftdocument?item=b2bfa53f6b49a7531b94c40405080025) and [Tuổi Trẻ alignment report](https://tuoitre.vn/ngam-toan-canh-huong-tuyen-metro-dai-34km-noi-tham-luong-den-giap-ranh-tay-ninh-100261205114612312.htm)

## Status and station evidence

Status labels describe the December 27, 2026 review, separately from the planning horizons. Labels are shown in project cards, search results and station popups:

- **Operating (H.1a):** [HURC operator site and December 2026 timetable notice](https://hurc.metrohcm.ttgt.vn/trang-chu?lang=vi-vn&tenant=hurc).
- **Under construction (H.2a1, H.12):** [HCMC Council site visit to Bến Thành–Tham Lương, April 3, 2026](https://hdnd.hochiminhcity.gov.vn/tin-tuc/ban-kinh-te-ngan-sach/khao-sat-tuyen-metro-so-2-day-nhanh-tien-do-bao-dam-tinh-dong-bo-he-thong); [Government Portal account of construction works for Bến Thành–Cần Giờ, October 30, 2026](https://tphcm.baochinhphu.vn/tang-toc-thi-cong-tuyen-duong-sat-ben-thanh-can-gio-101261030163133862.htm).
- **Groundbreaking held (H.2a2):** [HCMC Investment Hub, April 29, 2026 milestone](https://investhub.hochiminhcity.gov.vn/vi/projects/9fd91bfc-3562-447c-99d9-91c1dad0ff66). This does not imply all works have begun.
- **In preparation (H.2b, B.1, B.2, H.6a, TT.LT)** retains the shared filter value `preparation`. [MAUR via the city council, 26 December](https://hdnd.hochiminhcity.gov.vn/tin-tuc/tin-tong-hop/tp-hcm-du-kien-khoi-cong-cung-luc-3-tuyen-metro-vao-ngay-4-1-2027) describes a proposed ceremony on 4 January 2027 for B.1, B.2 and H.6a, with works targeted for Q3 subject to readiness. The airport alignment remains under review. [Dân trí reporting the construction department’s assessment, 26 December](https://dantri.com.vn/thoi-su/tphcm-lui-moc-khoi-cong-loat-du-an-metro-sang-2027-20261226080226684.htm) separately gives Q2 as the latest target for H.6a groundbreaking and Q1 for TT.LT. H.2b targets submission for approval in Q1 without a confirmed groundbreaking date. Review actual events before updating status labels.

`data/project-progress.json` holds bilingual milestone text and dated review sources for the route cards and popups. The historical schedule and geometry sources remain separate. The notes flag 19 hidden H.6a points versus 17 proposed stations, H.4's 2035 planning layer versus the investor proposal, and the different scopes still to verify for H.2a2. Raw OSM supplements retain their snapshot dates and historical status text.

### Metro 6 display scope

H.6a uses the estimated Bà Quẹo–Phú Hữu alignment in `data/metro6-figure-1-1.geojson`. The source is [Figure 1.1, PDF page 75](https://static1.cafeland.vn/cafelandnew/hinh-anh/2026/12/11/191/Bao-cao-DTM-tuyen-6-day-du.pdf#page=75) of the consultation report. Figure 1.2 on the same page splits ST11 and ST13 into additional symbols. Figure 1.1 follows the 17 stations in Table 1.6. The map shows the project length of about 22.9 km. The line drawn between station centres measures about 22.2 km.

The 28 December 2026 review registered Figure 1.1 to Esri World Imagery, traced the main line and interpolated across covered sections. The trace was adjusted to the reviewed station centres and simplified separately between each pair. The builder checks their order and preserves these anchors. The alignment is indicative and the airport section may change. The old GIS approach before ST01 and the proposed link to the Thủ Thiêm–Long Thành railway are outside the drawn alignment.

The Reference layer keeps the southwest GIS section (about 10.07 km, `H.6-REF`) and the old southeast turn at Phú Hữu (about 447 m, `H.6-TURN`) separate. Both codes are local map labels. Neither segment inherits phase 1 scheduling or approval. When H.6a is also visible the southwest stroke ends at ST17 to avoid drawing the last 313 m over the main line. Reference alone shows the full southwest section.

The GIS source retains all five parts and 19 unnamed stations. The builder excludes those station records from the runtime bundle, including search and nearby results. The [consultation report, printed page 88](https://static1.cafeland.vn/cafelandnew/hinh-anh/2026/12/11/191/Bao-cao-DTM-tuyen-6-day-du.pdf#page=105) lists 17 planned stations from Bà Quẹo to Phú Hữu. Chainage alone cannot locate them on the older GIS geometry. Recheck the split and station identities if the source snapshot changes.

Seventeen estimates in `data/metro6-reference-stations.json` belong to H.6a but use the Reference layer. ST05 uses the chainage mark in Figure 1.16 and nearby intersections west of the railway crossing. ST06 uses the chainage mark in Figure 1.19 at the Phạm Văn Đồng / Phan Văn Trị junction. ST07 uses the midpoint of the two track centres at Km9+100 in [Figure 1.22](https://static1.cafeland.vn/cafelandnew/hinh-anh/2026/12/11/191/Bao-cao-DTM-tuyen-6-day-du.pdf#page=115). ST10 (Figure 1.31, underground) and ST15 (Figure 1.46, elevated) also use track-centre midpoints at their station chainages, converted via EPSG:6960. For all three the conversion assumes VN-2000 / TM-3 105-45 (EPSG:9210), with X north and Y east. The drawing does not specify its coordinate reference system. ST09 uses the separation between footbridge 5 and Km12+226 in Figure 1.28, cross-checked against Đường số 26. ST12 uses the platform axis in Figure 1.37 relative to the existing Metro 1 footbridge. The estimates were measured from the [consultation drawings](https://sonnmt.hochiminhcity.gov.vn/draftdocument?item=78eeb187a9e568790f5b3847cbee6946) against OpenStreetMap on 27–28 December 2026. They are approximate and remain offset from the older GIS route.

ST04 uses the platform centre in Gia Định Park relative to the Nguyễn Thái Sơn roundabout (Figures 1.12–1.13). ST08 uses Km10+493 near Quốc lộ 13 (Figure 1.25). ST16 and ST17 use the Võ Chí Công median south of the Liên Phường roundabout and expressway respectively (Figures 1.48, 1.50 and 1.53). ST16 has an unresolved 90 m chainage discrepancy. ST17 Phú Hữu is distinct from ST15 Cầu Phú Hữu and lies about 140 m off the legacy GIS alignment. ST02 T3 uses the platform centre from the consultation proposal (Figures 1.6–1.7). ST03 Tân Sơn Nhất uses the island platform centre in Figure 1.10 at Km4+575, cross-checked against the cross-section in Figure 1.11 and the parking area east of T1 and south of T2. The airport alignment is under review.

ST01, ST11, ST13 and ST14 use the station plans and existing-site figures (1.3–1.4, 1.33–1.34, 1.39–1.40 and 1.42–1.43) registered to Esri World Imagery and checked against OSM. ST01 follows Table 1.6 and the caption of Figure 1.3. The label inside that image conflicts with the caption. The Metro 2 interchange retains its own record. ST11 differs by about 80 m from the midpoint of the two community stop positions. ST13 and ST14 are about 1,495 m apart in a straight line, close to the 1,500 m along the route. All remain estimates.

### Metro 1 rider information

The [December hours](https://htv.vn/chi-tiet-lich-chay-tau-metro-so-1-tp-ho-chi-minh-dip-giang-sinh-va-tet-duong-lich-2027-222261224103035775.htm) expire at midnight in Vietnam on 1 January 2027. The separate [New Year's Day plan](https://htv.vn/metro-so-1-tang-chuyen-giam-thoi-gian-cho-dip-tet-duong-lich-2027-222261207103152794.htm) is visible 27 December through 1 January. Trains waiting at three stations do not establish continuous overnight service. After the holiday, check HURC for current times.

[Resolution 141/2026/NQ-HĐND, Articles 3 and 8](https://luatvietnam.vn/chinh-sach/nghi-quyet-141-2026-nq-hdnd-tp-hcm-phat-trien-van-tai-hanh-khach-cong-cong-461843-d2.html) takes effect on 1 January 2027. The guide separates full fare support for eligible groups from half-price monthly passes for qualifying students and workers. Base fare bands remain unchanged. The December school and university pass row expires at the effective date.

**Bến Thành–Cần Giờ (H.12):** The phase-one passenger endpoints are Bến Thành and Cần Giờ. The four named intermediate stations in phase two are conditional. Sources: [government report of the investment approval, December 8, 2025](https://tphcm.baochinhphu.vn/tphcm-chap-thuan-nha-dau-tu-tuyen-metro-ben-thanh-can-gio-101251208152338709.htm), [VinSpeed public EIA consultation, November 2025, §5.1.2](https://thamvan.mae.gov.vn/Uploads/07112025/C87.11.2025.%C4%90TM%20%C4%90%C6%B0%E1%BB%9Dng%20s%E1%BA%AFt%20HCM-C%E1%BA%A7n%20Gi%E1%BB%9D%20V3.pdf#page=42), and [HCMC media center report on the May 2026 alignment approval](https://ttbc-hcm.gov.vn/tphcm-phe-duyet-huong-tuyen-metro-ben-thanh-can-gio-1021372.html). The [October government update](https://tphcm.baochinhphu.vn/tang-toc-thi-cong-tuyen-duong-sat-ben-thanh-can-gio-101261030163133862.htm) identifies the planned connection to Metro 1 at Bến Thành. The map retains the generalized GIS corridor rather than substituting unverified design geometry. It does not plot the four anonymous GIS points as stations or infer their identities or endpoint coordinates.

**Bến Thành–Tham Lương (H.2a1) search aliases:** ST08 is Nguyễn Hồng Đào ([HTV, November 26, 2026, including a city Department of Construction diagram](https://htv.vn/thi-cong-metro-mot-doan-truong-chinh-chi-con-mot-chieu-222261126090108953.htm)); ST09 is Bà Quẹo ([HCMC Council, October 4, 2026](https://hdnd.hochiminhcity.gov.vn/tin-tuc/tin-tong-hop/loat-tuyen-metro-o-tp-ho-chi-minh-khoi-cong-cuoi-nam-2026)). These are published project codes, not verified passenger signage.

## Optimized runtime bundle

The browser loads one standardized bundle, `data/metro-network-bundle.geojson`, instead of merging five source files at runtime. `scripts/build_network_bundle.py`:

- removes superseded planning features once, rather than in browser code;
- applies the December 2026 project-status corrections in the data pipeline;
- normalizes line/station properties and project display ordering;
- simplifies line geometry with a 1 m visual tolerance in EPSG:32648;
- rounds runtime coordinates to 5 decimal places (about 1 m at this latitude);
- refreshes the content-hash query string in `index.html` so the browser can cache the immutable bundle safely.

The bundle currently contains 71 line features, 494 station features and about 6,200 line vertices across all stages. Source GeoJSON files remain in `data/` as the auditable, less-compressed inputs.

## Important caveats

1. This is a planning/reference visualization, not an approved construction centerline, land-acquisition boundary, or legal planning certificate.
2. OSM-derived geometry is community-maintained and approximate where public CAD/GIS design data is unavailable.
3. The H.2 Bến Thành–Tham Lương OSM visual centerline is about 10.2 km while project reporting gives 11.3 km; the difference may reflect depot/ramp scope, design chainage, or incomplete community geometry. Bến Thành–Thủ Thiêm similarly measures about 5.78 km versus a reported 6.2 km.
4. B.1/B.2 lengths vary slightly across public documents and press reports depending on whether depot/access sections are included. The app uses 30.66 km for B.1 and 33.2 km for B.2 from the environmental consultation documents.
5. Tham Lương–An Hạ/2S station points S01–S26 are reference positions interpolated from the published station-center chainages in the 2026 dossier onto the OSM/OSRM road reference. They are not authoritative CAD coordinates, and the road carriageway may differ slightly from the final median-viaduct centerline.
6. Station positions for B.1/B.2 use station codes S0A/S0B/S1–S17 and C0–C23 from the public reports. For the Bến Thành–Tham Lương and Bến Thành–Thủ Thiêm OSM supplements, codes are left blank unless individually sourced as a project-code alias.
7. Several GIS corridors are multi-part or generalized planning geometries. The UI displays source/project lengths rather than treating simplified geometry as legally exact.
8. The runtime bundle is a visualization layer: line geometry is simplified within a 1 m tolerance and coordinates are rounded to about 1 m. Use the unoptimized source files and original project documents for detailed review.

See `data/validation-report.json` for extraction counts and geometry-length checks of the official GIS baseline.

## Run locally

Any static file server works:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Basemap providers

- **Xám** defaults to the current Esri Light Gray Canvas raster Base and Reference. Native tiles stop at zoom 16; the map still zooms farther using overzoomed tiles. Esri [plans to retire these exact endpoints in December 2029](https://www.esri.com/arcgis-blog/products/arcgis-living-atlas/announcements/sunsetting-legacy-basemaps). Use the maintained gray alternative below before then, after checking its appearance and coverage in HCMC.
- **Đường phố** uses [OSM Standard](https://operations.osmfoundation.org/policies/tiles/), with no key. It is an opt-in background and uses local OSM labels where available; Vietnamese coverage or availability is not guaranteed. Keep visible attribution and a valid browser `Referer`, honor provider/browser caching, and do not proxy, preload, bulk download or offer offline tiles. Use a self-hosted or contracted provider if usage outgrows the public service.
- **Vệ tinh** uses the [MapTiler Satellite raster map](https://docs.maptiler.com/leaflet/examples/detect-retina/) only when a site operator has configured a domain-restricted public browser key. Preserve the attribution and MapTiler logo and follow [provider terms](https://www.maptiler.com/terms/cloud/). MapTiler receives requests directly from browsers; no server cache or proxy is used.
- **Không nền** makes no raster requests; the metro network, filters, and their attribution still work. This does not create an offline download.

The optional `base` value in a shared map hash is one of `gray`, `streets`, `satellite`, or `none`. Old links without `base` keep the gray default. A missing or invalid deployment key cannot activate satellite, including when opening a shared link. Endpoint and key values are never written into the share URL.

### Optional MapTiler setup

The source tree ships an empty basemap configuration. For a static deployment from a clean build checkout, set `MAP_TILER_PUBLIC_KEY` to a **browser key** restricted to that site's host using the [MapTiler allowed-origin settings](https://docs.maptiler.com/guides/developer/credentials/api-key/). Use separate restricted keys for development, preview and production and a plan that permits the intended usage. The key is visible in the generated HTML and tile requests by design; **never** use an administrative token, a service-account credential or an unrestricted default key.

Run `node scripts/configure-basemap.cjs` as an optional build command before serving the static checkout (for Vercel, set the env variable for the appropriate environment and add this Build Command in project settings). Setting a hosting env variable alone does not configure browser JavaScript. To opt into the maintained [MapTiler Dataviz Light](https://docs.maptiler.com/sdk-js/api-reference/variables/Externals.MAP_STYLE_CONFIG/) raster map for **Nền xám**, set `METRO_GRAY_PROVIDER=maptiler` alongside the browser key. With no key, gray remains Esri and satellite is unavailable. The script changes only the inline JSON in `index.html` and logs no configuration values. Run it with both variables unset to restore the empty JSON block in a local checkout, and do not commit the generated key-bearing HTML. Serving the default build needs no Node step or account setup.

## Nearby stations

Open **Ga gần đây** in the filter drawer. Pick a point on the map, use the center of the visible map, or explicitly request one position from the device. If enabled, the optional [address search](docs/address-search.md) can also supply a temporary pin; route planning is not included. The app keeps the chosen point in memory only and does not send, store, or add it to shared links. Manual, device and typed-address pins do not move the camera. On desktop, explicitly selecting a public local destination can frame its nearby radius when auto-fit is enabled; only the ordinary visible camera is reflected in shared links.

Choose 500 m or 1 km. Results use the active route and stage filters, and show at most three operating and three planned or not-yet-operating stops. Distances are straight lines to mapped station points, not walking distances or station entrances; planned locations are approximate. If the device reports an accuracy radius at least as large as the selected search radius, or does not provide a usable accuracy radius, the app cautions that the nearby results may change. Manual and address pins are not labeled as device fixes.

## Rebuild the data

For progress edits only, update `data/project-progress.json` and run `python scripts/build_network_bundle.py --progress-only` in the environment below. This preserves the existing bundle coordinates, station records and historical geometry metadata. Verify that a second run is byte-identical. Use the full sequence below only for a reviewed geometry refresh.

```bash
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python scripts/extract_official_gtcc.py --output-dir data
python scripts/extract_latest_osm_supplement.py
python scripts/build_network_bundle.py
```

`extract_ttlt_feed.py` expects a DXF converted from the public consultation DWG (for example with ODA File Converter), then writes `data/ttlt-feed-2026.geojson`. The CAD/PDF source files are linked above rather than committed.

### Hình địa danh
Use **Bản đồ nền → Hình địa danh** to opt into decorative, locally hosted isometric artwork at zoom 15 and above. Map artwork uses destination reference coordinates, not station or entrance coordinates. The two downtown additions, Nhà hát Thành phố and Bưu điện Trung tâm Sài Gòn, use midpoints from their attributed OpenStreetMap building footprints. The map still prioritizes transit lines, stations, labels, the map controls, and manual pinning. Opening an illustration finds nearby stations without adding a location to the share link. Chợ Bến Thành and Khu du lịch Suối Tiên artwork appears only in their existing destination cards.

## Regression checks

- Data helper: `python3 -m unittest discover -s scripts`.
- Browser: with Node 20+, Playwright and Chromium available, run `node --test --test-concurrency=1 tests/*.cjs`. Set `CHROMIUM_BIN` to use an existing executable. The suites use a local server and controlled basemap responses. With WebKit installed, `BROWSER_ENGINE=webkit METRO_ENGINE=webkit node --test --test-concurrency=1 tests/enduser-*.cjs tests/ux-pr1.cjs tests/basemap-browser.cjs tests/nearby-browser.cjs` runs the applicable browser workflows there.
- With the same Python/pyproj/PROJ toolchain and source snapshots, a second bundle build should produce identical bytes and the same URL hash. Tiny rounding differences across toolchain versions are possible.

## Deploy to Vercel

This is a static site; no build step is required.

```bash
vercel --prod
```

## Repository contents

- `index.html` — application shell
- `assets/app.js` — map rendering and filtering
- `assets/basemap-presets.js` — fixed basemap provider definitions
- `assets/styles.css` — responsive UI styling
- `vendor/leaflet/` — self-hosted Leaflet 1.9.4 assets for reproducible static deployment
- `data/metro-lines-official-gis.geojson` — official GIS line/corridor geometries
- `data/metro-stations-official-gis.geojson` — official GIS station/point geometries
- `data/ttlt-feed-2026.geojson` — Thủ Thiêm–Long Thành FEED reference line and named station points
- `data/h1a-stations-osm-supplement.geojson` — named operating Metro line 1 station positions from OpenStreetMap
- `data/h1a-station-reference.json` — official Metro 1 station structures and route-operation reference, joined by station code when building the runtime bundle
- `data/latest-osm-supplement.geojson` — latest reviewed OSM-derived 2030-project lines/stations
- `data/metro-network-bundle.geojson` — optimized normalized runtime bundle loaded by the app
- `sources/` — immutable OSM input snapshots used for the latest supplement
- `scripts/` — reproducible extraction scripts

## Attribution

When reusing the map, keep these attributions visible:

- Sở Quy hoạch - Kiến trúc TP.HCM / public GIS service `HCM/GTCC`
- Đồng Nai public consultation materials for the Thủ Thiêm–Long Thành FEED design
- © OpenStreetMap contributors, ODbL, for OSM-derived line/station geometry and basemap attribution
- Esri World Light Gray Canvas

### Route and station discovery

- Numbered route searches match the full number, not a digit prefix. A general Metro 1 search leads with the operating Bến Thành–Suối Tiên segment while results for the Bình Dương segment remain available.
- Search accepts the [operator's shorter station names](https://hurc.metrohcm.ttgt.vn/) Ga Văn Thánh (L104) and Ga Suối Tiên (L114), city visitor terms [Opera House](https://hello.hochiminhcity.gov.vn/en/discover/nha-hat-lon-thanh-pho) (L102) and [Ben Thanh Market](https://hello.hochiminhcity.gov.vn/en/discover/cho-ben-thanh) (L101), and Suoi Tien Theme Park ([the park recommends Đại học Quốc gia](https://suoitien.vn/suoi-tien-o-dau-huong-dan-lo-trinh-di-chuyen-nhanh-chong), L113, not L114). Airport terms refer to planned routes; the [City Press Center](https://ttbc-hcm.gov.vn/bi-thu-thanh-uy-tphcm-nam-2026-khoi-cong-tuyen-metro-ket-noi-san-bay-tan-son-nhat-va-san-bay-long-thanh-1020819.html) distinguishes the Tân Sơn Nhất–Phú Hữu and Thủ Thiêm–Long Thành projects. Cần Giờ station is listed as planned without an invented marker.
- The [October 2026 MAUR briefing](https://tphcm.chinhphu.vn/chuan-bi-khoi-cong-them-3-tuyen-metro-dai-gan-91-km-101261002170840728.htm) identifies ST02 Tao Đàn, ST06 Phạm Văn Hai, ST07 Bảy Hiền and ST10 Phạm Văn Bạch. These aliases apply to the existing H.2a1 records, not to published passenger signage. The same briefing describes planned connections at Bà Quẹo, Tao Đàn and Phú Hữu.
- The overview hides station markers and their hit targets at zoom 10 and below. Enabled markers return at zoom 11; search, nearby results and explicitly shared station details remain available.
- When visible station records share an exact display position, the map offers their separate route/status entries rather than silently choosing whichever is painted last. This is not a statement about a physical transfer. In the route card, **Chi tiết tuyến** also exposes route details and the ordered Metro 1 station roster without relying on map clicks.
- A double ring marks one **planned** connection: Metro 1 with Metro 2 (Bến Thành–Tham Lương) at Bến Thành, as described by the [city government portal](https://tphcm.chinhphu.vn/thong-nhat-lam-tuyen-metro-so-2-bang-von-ngan-sach-thanh-pho-101241126110803596.htm). It only displays with both matching records visible in planning mode. It does not identify an available transfer, an entrance, a walking path or a timetable; other co-located records are not inferred to connect.

### Sharing a station or destination

The existing Share action preserves an open destination card or a uniquely coded station in the view URL. On a phone, use the station popup’s **Chia sẻ ga** button without closing the popup. The optional `detail` fragment is validated against the bundled data; legacy links still restore the map and search query without selecting a result. Sharing does not add the nearby pin or GPS fix.

### Offline Metro 1 guide

In **Đi Metro 1**, open **Bản Metro 1 ngoại tuyến** and choose **Lưu bản ngoại tuyến** while online. It saves a compact 14-stop schematic and dated fare/service references, not the live map. See [scope, limitations and versioning](docs/metro1-offline.md).
