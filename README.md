# HCMC Metro 2030 Map

Interactive reference map for Ho Chi Minh City urban rail/metro corridors, focused on the projects grouped by the official HCMC planning GIS as “Giai đoạn đến năm 2030”.

## Production

https://hcmc-metro-2030-map.vercel.app

## Live data source

The GeoJSON files in `data/` were extracted on 2026-12-11 from the public planning GIS service:

- Source service: `https://api-gisxaydung.tphcm.gov.vn/arcgis/rest/services/HCM/GTCC`
- Source organization: Sở Quy hoạch - Kiến trúc TP.HCM
- Coordinate system: WGS84 / EPSG:4326
- Basemap: Esri World Light Gray Canvas, with OpenStreetMap contributor attribution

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
3. The GIS station layers do **not** include station names. They only include point locations and attributes such as station category/structure. Some projects have no station layer.
4. Several corridor geometries are multi-part or generalized planning geometries. The geometric length can differ materially from the official length attribute, so the UI displays the source length (`ChieuDaiKm`) rather than recomputing length from geometry.
5. This is a planning/reference visualization. It must not be used as an approved construction centerline, land acquisition boundary, or legal planning certificate.

See `data/validation-report.json` for feature counts and geometry-length checks.

## Run locally

Any static file server works:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Deploy to Vercel

This is a static site; no build step is required.

```bash
vercel --prod
```

## Repository contents

- `index.html` — application shell
- `assets/app.js` — map rendering and filtering logic
- `assets/styles.css` — responsive UI styling
- `data/metro-lines-official-gis.geojson` — line/corridor geometries
- `data/metro-stations-official-gis.geojson` — station/point geometries
- `data/validation-report.json` — extraction validation summary

## Attribution

When reusing the map, keep both attributions visible:

- Sở Quy hoạch - Kiến trúc TP.HCM / public GIS service `HCM/GTCC`
- Esri World Light Gray Canvas / © OpenStreetMap contributors
