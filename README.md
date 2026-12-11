# HCMC Metro 2030 Map

Interactive reference map for Ho Chi Minh City urban rail/metro corridors, focused on the projects grouped by the official HCMC planning GIS as “Giai đoạn đến năm 2030”.

## Production

https://hcmc-metro-2030-map.vercel.app

## Live data source

Most GeoJSON files in `data/` were extracted on 2026-12-11 from the public planning GIS service:

- Source service: `https://api-gisxaydung.tphcm.gov.vn/arcgis/rest/services/HCM/GTCC`
- Source organization: Sở Quy hoạch - Kiến trúc TP.HCM
- Coordinate system: WGS84 / EPSG:4326
- Basemap: Esri World Light Gray Canvas, with OpenStreetMap contributor attribution

For Thủ Thiêm–Long Thành, the app replaces the generalized GIS geometry with the newer public FEED/consultation CAD data published by Đồng Nai in April 2026:

- Consultation page: https://longthanh.dongnai.gov.vn/vi/lay-y-kien-nhan-dan/detail/Thuc-hien-tham-van-cong-dong-doi-voi-ho-so-thiet-ke-FEED-ve-phuong-an-tuyen-cong-trinh-va-vi-tri-cong-trinh-tren-tuyen-cua-Du-an-tuyen-duong-sat-Thu-Thiem-Long-Thanh-13/
- Extracted reference length: 47.7 km in the report; simplified geometry is about 47.34 km total, split into about 41.45 km passenger mainline (S01-S20) plus 5.89 km depot connection
- Stations: CAD labels S01–S20, including Ga Thủ Thiêm; report text counts 19 project stations because Ga Thủ Thiêm belongs to Metro line 2
- Extraction method: paired track centerlines averaged for a visual centerline; station positions are centroids of CAD station coordinate labels
- Source CRS: VN-2000 / TM-3 105-45 (EPSG:9210), converted to WGS84 / EPSG:4326
- CAD variant used: the 2-track concept; the separate 4-track reserve concept was not used for the passenger map

## Important verification notes

The source was checked before publishing. Key findings:

1. The official GIS currently groups **6 projects** under “Giai đoạn đến năm 2030”:
   - H.1a — Metro số 1, Bến Thành – Suối Tiên
   - H.2a — Metro số 2, Tham Lương – Bến Thành – Thủ Thiêm
   - H.6a — Metro số 6, Tân Sơn Nhất – Phú Hữu
   - H.12 — Bến Thành – Cần Giờ
   - TT.LT — Thủ Thiêm – Long Thành
   - B.1 — TP mới Bình Dương – Suối Tiên
2. Some projects discussed in news coverage as 2030 aspirations — including Tham Lương – Củ Chi (`H.2b`) and Thủ Dầu Một – TP.HCM (`B.2`) — are grouped by this GIS under **2035**, so the app does not show them as official 2030 projects.
3. The GIS station layers do **not** include station names. They only include point locations and attributes such as station category/structure. Some projects have no station layer. For Thủ Thiêm–Long Thành, named station reference points come from the separate FEED CAD file; for operating Metro line 1, names/positions are supplemented from OpenStreetMap.
4. The original GIS version of Thủ Thiêm–Long Thành is incomplete/outdated for the current map: it has a 41.83 km generalized line and only 7 unnamed station points. The app therefore uses the newer FEED public consultation geometry instead.
5. Several corridor geometries are multi-part or generalized planning geometries. The geometric length can differ materially from the official length attribute, so the UI displays the source length (`ChieuDaiKm`) rather than recomputing length from geometry.
6. This is a planning/reference visualization. It must not be used as an approved construction centerline, land acquisition boundary, or legal planning certificate.

See `data/validation-report.json` for feature counts and geometry-length checks.

## Run locally

Any static file server works:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Rebuild the data

```bash
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python scripts/extract_official_gtcc.py --output-dir data
```

`extract_ttlt_feed.py` expects a DXF converted from the public consultation DWG (for example with ODA File Converter), then writes `data/ttlt-feed-2026.geojson`. The CAD/PDF source files are linked above rather than committed.

## Deploy to Vercel

This is a static site; no build step is required.

```bash
vercel --prod
```

## Repository contents

- `index.html` — application shell
- `assets/app.js` — map rendering and filtering logic
- `assets/styles.css` — responsive UI styling
- `vendor/leaflet/` — self-hosted Leaflet 1.9.4 assets for reproducible static deployment
- `data/metro-lines-official-gis.geojson` — official GIS line/corridor geometries
- `data/metro-stations-official-gis.geojson` — official GIS station/point geometries
- `data/ttlt-feed-2026.geojson` — newer Thủ Thiêm–Long Thành FEED reference line and named station points
- `data/h1a-stations-osm-supplement.geojson` — named operating Metro line 1 station positions from OpenStreetMap
- `data/validation-report.json` — extraction validation summary for the official GIS data
- `scripts/extract_official_gtcc.py` — reproducible extractor for the official GIS layers
- `scripts/extract_ttlt_feed.py` — extractor for the converted Thủ Thiêm–Long Thành FEED DXF
- `requirements.txt` — Python dependencies for the extraction scripts

## Attribution

When reusing the map, keep both attributions visible:

- Sở Quy hoạch - Kiến trúc TP.HCM / public GIS service `HCM/GTCC`
- Đồng Nai public consultation materials for the Thủ Thiêm–Long Thành FEED design
- Esri World Light Gray Canvas / © OpenStreetMap contributors
