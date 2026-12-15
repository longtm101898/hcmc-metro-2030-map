# HCMC Metro 2030 Map

Interactive reference map of Ho Chi Minh City's priority urban-rail/metro network toward 2030, reviewed against public information available on 2026-12-11.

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

Status labels describe the December 11, 2026 snapshot, separately from the planning horizons. Labels are shown in project cards, search results and station popups:

- **Operating (H.1a):** [HURC operator site and December 2026 timetable notice](https://hurc.metrohcm.ttgt.vn/trang-chu?lang=vi-vn&tenant=hurc).
- **Under construction (H.2a1, H.12):** [HCMC Council site visit to Bến Thành–Tham Lương, April 3, 2026](https://hdnd.hochiminhcity.gov.vn/tin-tuc/ban-kinh-te-ngan-sach/khao-sat-tuyen-metro-so-2-day-nhanh-tien-do-bao-dam-tinh-dong-bo-he-thong); [Government Portal account of construction works for Bến Thành–Cần Giờ, October 30, 2026](https://tphcm.baochinhphu.vn/tang-toc-thi-cong-tuyen-duong-sat-ben-thanh-can-gio-101261030163133862.htm).
- **Groundbreaking held (H.2a2):** [HCMC Investment Hub, April 29, 2026 milestone](https://investhub.hochiminhcity.gov.vn/vi/projects/9fd91bfc-3562-447c-99d9-91c1dad0ff66). This does not imply all works have begun.
- **Preparing to break ground (H.2b, B.1, B.2, H.6a, TT.LT):** [December 10, 2026 update on the HCMC Council portal](https://hdnd.hochiminhcity.gov.vn/tin-tuc/tin-tong-hop/ky-luc-chua-tung-co-tp-hcm-du-kien-khoi-cong-5-tuyen-metro-trong-thang-nay). Planning horizons and targets are not passenger opening guarantees.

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

The bundle currently contains 69 line features, 496 station features and about 5,700 line vertices across all stages. Source GeoJSON files remain in `data/` as the auditable, less-compressed inputs.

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

## Metro 1 ride prototype

Open **Đi thử Metro 1** on the operating H.1a route card. The prototype covers Bến Thành, Nhà hát Thành phố, Ba Son and Văn Thánh only. It does not show actual service times, train positions, speeds or construction geometry. Use the HURC link in **Chi tiết tuyến** for operating information.

- The moving symbol follows a clipped copy of the existing map geometry. The simulation projects stops onto that copy for interpolation, without moving existing station markers or changing the source bundle. If the geometry cannot be validated, the manual station sequence remains usable.
- The Ba Son–Văn Thánh cutaway is a schematic comparison of underground and elevated stations, not a survey of the portal, track gradient, height or depth. Station types: [Ho Chi Minh City Government Portal](https://tphcm.chinhphu.vn/hoan-thanh-2-cau-bo-hanh-ket-noi-tuyen-metro-so-1-ben-thanh-suoi-tien-101240429105823721.htm).
- The assets load only when opened. No automatic playback, camera movement, new tile sources, or browser storage. **Xem 4 ga trên bản đồ** is an explicit action that adjusts the camera without changing filters. Reduced motion uses manual station steps.
- When changing these assets, update the version query on `assets/app.js` in `index.html`. The optional JS/CSS uses that same version to keep a release consistent with the app.

## Rebuild the data

```bash
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python scripts/extract_official_gtcc.py --output-dir data
python scripts/extract_latest_osm_supplement.py
python scripts/build_network_bundle.py
```

`extract_ttlt_feed.py` expects a DXF converted from the public consultation DWG (for example with ODA File Converter), then writes `data/ttlt-feed-2026.geojson`. The CAD/PDF source files are linked above rather than committed.

## Regression checks

- Data helper: `python3 -m unittest discover -s scripts`.
- Browser: with Node 20+, Playwright and Chromium available, run `node --test --test-concurrency=1 tests/*.cjs`. Set `CHROMIUM_BIN` to use an existing executable. The suites use a local server and controlled basemap responses. With WebKit installed, `METRO_ENGINE=webkit node --test --test-concurrency=1 tests/enduser-*.cjs` runs applicable discovery and resilience checks there.
- With the same Python/pyproj/PROJ toolchain and source snapshots, a second bundle build should produce identical bytes and the same URL hash. Tiny rounding differences across toolchain versions are possible.

## Deploy to Vercel

This is a static site; no build step is required.

```bash
vercel --prod
```

## Repository contents

- `index.html` — application shell
- `assets/app.js` — map rendering and filtering
- `assets/styles.css` — responsive UI styling
- `vendor/leaflet/` — self-hosted Leaflet 1.9.4 assets for reproducible static deployment
- `data/metro-lines-official-gis.geojson` — official GIS line/corridor geometries
- `data/metro-stations-official-gis.geojson` — official GIS station/point geometries
- `data/ttlt-feed-2026.geojson` — Thủ Thiêm–Long Thành FEED reference line and named station points
- `data/h1a-stations-osm-supplement.geojson` — named operating Metro line 1 station positions from OpenStreetMap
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
- When visible station records share an exact display position, the map offers their separate route/status entries rather than silently choosing whichever is painted last. This is not a statement about a physical transfer. In the route card, **Chi tiết tuyến** also exposes route details and the ordered Metro 1 station roster without relying on map clicks.
