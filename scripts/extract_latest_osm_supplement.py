#!/usr/bin/env python3
"""Build latest 2026 supplemental line/station geometry from OSM and public reports.

The input OSM GeoJSON is the working extract used during data review. OSM data is
community-maintained; this script averages paired track ways into a visual
centerline and tags every output feature with source-quality caveats.
"""

import argparse
import collections
import json
import math
import re
from pathlib import Path

from pyproj import Transformer

OSM_SOURCE = "OpenStreetMap contributors (ODbL); geometry do cộng đồng số hóa, đối chiếu hồ sơ/báo cáo công bố 2026"
REVIEW_DATE = "2026-12-11"

SOURCES = {
    "h2_bt_tl": "https://dantri.com.vn/thoi-su/lo-dien-11-vi-tri-nha-ga-tuyen-metro-so-2-tu-ben-thanh-den-tham-luong-20260124230140908.htm",
    "h2_bt_tt": "https://vietnamnet.vn/vi-tri-6-nha-ga-cua-tuyen-metro-ben-thanh-thu-thiem-2509879.html",
    "h2_tl_ah": "https://tuoitre.vn/ngam-toan-canh-huong-tuyen-metro-dai-34km-noi-tham-luong-den-giap-ranh-tay-ninh-100261205114612312.htm",
    "h2_ext_dtm": "https://sonnmt.hochiminhcity.gov.vn/draftdocument?item=b2bfa53f6b49a7531b94c40405080025",
    "b1": "https://sonnmt.hochiminhcity.gov.vn/draftdocument?item=97fdd61d87022d448645ce3d766ba02a",
    "b2": "https://sonnmt.hochiminhcity.gov.vn/draftdocument?item=066ef649dd49df4e2c3a2c4d019416b8",
    "network": "https://dantri.com.vn/thoi-su/tphcm-hoan-thien-mang-luoi-metro-huong-tam-xuyen-tam-va-vanh-dai-nam-2030-20261119183010533.htm",
}

PROJECTS = {
    "H.2a1": {
        "osm_project": "Metro 2: Bến Thành – Tham Lương",
        "start_hint": [106.629, 10.823],
        "name": "Metro số 2: Bến Thành - Tham Lương",
        "color": "#2e7d32",
        "length": 11.3,
        "schedule": "2026 - 2030",
        "status": "Đã khởi công 15/01/2026; 11 ga (10 ngầm, 1 trên cao)",
        "source_url": SOURCES["h2_bt_tl"],
        "source_note": "Dân trí 25/01/2026 về 11 vị trí ga; geometry OSM",
    },
    "H.2a2": {
        "osm_project": "Metro 2: Bến Thành – Thủ Thiêm",
        "start_hint": [106.697, 10.771],
        "name": "Metro số 2: Bến Thành - Thủ Thiêm",
        "color": "#43a047",
        "length": 6.2,
        "schedule": "2026 - 2030",
        "status": "Đã khởi công 29/04/2026; 6 ga",
        "source_url": SOURCES["h2_bt_tt"],
        "source_note": "VietnamNet 25/04/2026 về 6 vị trí ga; geometry OSM",
    },
    "B.1": {
        "osm_project": "Metro 1 kéo dài: Suối Tiên – TP mới Bình Dương",
        "start_hint": [106.712, 11.068],
        "name": "Metro số 1: TP mới Bình Dương - Suối Tiên",
        "color": "#d81b60",
        "length": 30.66,
        "schedule": "2026 - 2030",
        "status": "Hồ sơ ĐTM/FEED tham vấn 10/2026; 19 ga trên cao; dự kiến khởi công cuối 2026",
        "source_url": SOURCES["b1"],
        "source_note": "Sở NN&MT TP.HCM, hồ sơ tham vấn ĐTM tuyến 1 Bình Dương-Suối Tiên; geometry OSM",
    },
    "B.2": {
        "osm_project": "Thủ Dầu Một – Tao Đàn",
        "start_hint": [106.677, 11.023],
        "name": "Metro số 2: Thủ Dầu Một - TP.HCM",
        "color": "#7b1fa2",
        "length": 33.2,
        "schedule": "2026 - 2030",
        "status": "Đã duyệt hướng tuyến 10/2026; 24 ga (C0-C23); dự kiến khởi công 12/2026",
        "source_url": SOURCES["b2"],
        "source_note": "Sở NN&MT TP.HCM, hồ sơ tham vấn ĐTM tuyến 2 Thủ Dầu Một-TP.HCM; geometry OSM",
    },
}

H2_EXTENSION_START_CHAINAGE_M = 17250.0
H2_EXTENSION_END_CHAINAGE_M = 50114.0
H2_EXTENSION_STATIONS = [
    (1, 17863.0, "phía Bắc nút giao QL22 - Phan Văn Hớn"),
    (2, 18968.1, "phía Bắc nút giao QL22 - hẻm 4 nhựa/đường quy hoạch"),
    (3, 20079.2, "phía Bắc nút giao QL22 - Vành đai 2"),
    (4, 21249.3, "dọc theo QL22"),
    (5, 22344.4, "phía Bắc nút giao QL22 - Nguyễn Thị Sóc"),
    (6, 24239.5, "phía Nam nút giao QL22 - Trần Văn Mười"),
    (7, 25384.6, "phía Bắc nút giao QL22 - Nguyễn Văn Bứa"),
    (8, 26639.7, "phía Bắc nút giao QL22 - đường quy hoạch"),
    (9, 27794.8, "phía Bắc nút giao QL22 - đường đất trồng"),
    (10, 29054.8, "phía Tây Bắc nút giao QL22 - Vành đai 3"),
    (11, 30239.5, "nút giao QL22 - đường quy hoạch, khu đất bên đường phía Đông"),
    (12, 31429.6, "phía Tây nút giao QL22 - đường quy hoạch"),
    (13, 32324.7, "phía Tây nút giao QL22 - Hương lộ 2"),
    (14, 34089.8, "dọc theo QL22"),
    (15, 35519.9, "dọc theo QL22"),
    (16, 36570.0, "phía Tây nút giao QL22 - đường cây ăn trái"),
    (17, 37570.1, "dọc theo QL22"),
    (18, 38600.2, "phía Tây nút giao QL22 - đường quy hoạch"),
    (19, 39870.3, "gần cầu vượt Củ Chi"),
    (20, 41100.4, "dọc theo QL22"),
    (21, 42330.5, "phía Tây nút giao QL22 - Nguyễn Thị Rành"),
    (22, 43765.6, "phía Đông nút giao QL22 - đường quy hoạch"),
    (23, 44790.7, "phía Tây Nam nút giao QL22 - đường quy hoạch"),
    (24, 46320.7, "phía Tây Bắc nút giao QL22 - đường quy hoạch"),
    (25, 47745.9, "phía Tây nút giao QL22 - đường quy hoạch"),
    (26, 49190.9, "phía Đông Nam nút giao QL22 - đường quy hoạch"),
]


def distance(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def line_length(points):
    return sum(distance(a, b) for a, b in zip(points, points[1:]))


def perpendicular_distance(point, start, end):
    x, y = point
    x1, y1 = start
    x2, y2 = end
    dx = x2 - x1
    dy = y2 - y1
    if dx == 0 and dy == 0:
        return distance(point, start)
    return abs(dy * x - dx * y + x2 * y1 - y2 * x1) / math.hypot(dx, dy)


def rdp(points, tolerance):
    if len(points) <= 2:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        max_distance = -1
        split = None
        for index in range(first + 1, last):
            d = perpendicular_distance(points[index], points[first], points[last])
            if d > max_distance:
                max_distance = d
                split = index
        if split is not None and max_distance > tolerance:
            keep[split] = True
            stack.append((first, split))
            stack.append((split, last))
    return [point for point, selected in zip(points, keep) if selected]


def components(features):
    parent = list(range(len(features)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    by_endpoint = collections.defaultdict(list)
    for index, feature in enumerate(features):
        coords = feature["geometry"]["coordinates"]
        by_endpoint[tuple(coords[0])].append(index)
        by_endpoint[tuple(coords[-1])].append(index)
    for ids in by_endpoint.values():
        for other in ids[1:]:
            union(ids[0], other)
    grouped = collections.defaultdict(list)
    for index in range(len(features)):
        grouped[find(index)].append(index)
    return list(grouped.values())


def assemble_component(features, indices):
    endpoint_to_ids = collections.defaultdict(list)
    endpoint_degrees = collections.Counter()
    for index in indices:
        coords = features[index]["geometry"]["coordinates"]
        for point in (tuple(coords[0]), tuple(coords[-1])):
            endpoint_to_ids[point].append(index)
            endpoint_degrees[point] += 1
    terminals = [point for point, count in endpoint_degrees.items() if count == 1]
    if len(terminals) != 2:
        raise ValueError(f"Expected 2 terminals, got {len(terminals)}")
    current = terminals[0]
    unused = set(indices)
    line = []
    while unused:
        candidates = [index for index in endpoint_to_ids.get(current, []) if index in unused]
        if not candidates:
            raise ValueError("Disconnected OSM way component")
        index = candidates[0]
        unused.remove(index)
        coords = features[index]["geometry"]["coordinates"]
        if tuple(coords[-1]) == current:
            coords = list(reversed(coords))
        elif tuple(coords[0]) != current:
            raise ValueError("OSM way endpoint orientation mismatch")
        line.extend(coords if not line else coords[1:])
        current = tuple(line[-1])
    return line


def orient(line, start_hint):
    def squared_distance(a, b):
        return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2

    if squared_distance(line[0], start_hint) <= squared_distance(line[-1], start_hint):
        return line
    return list(reversed(line))


def interpolate(points, target):
    total = line_length(points)
    target = max(0.0, min(target, total))
    accumulated = 0.0
    for start, end in zip(points, points[1:]):
        segment = distance(start, end)
        if target <= accumulated + segment:
            ratio = 0.0 if segment == 0 else (target - accumulated) / segment
            return (start[0] + (end[0] - start[0]) * ratio, start[1] + (end[1] - start[1]) * ratio)
        accumulated += segment
    return points[-1]


def average_tracks(lines, transformer, spacing_m=10.0):
    if len(lines) != 2:
        raise ValueError(f"Expected two OSM track centerlines, got {len(lines)}")
    projected = [[transformer.transform(lon, lat) for lon, lat in line] for line in lines]
    lengths = [line_length(line) for line in projected]
    steps = max(2, int(max(lengths) / spacing_m) + 1)
    averaged = []
    for step in range(steps + 1):
        ratio = step / steps
        first = interpolate(projected[0], lengths[0] * ratio)
        second = interpolate(projected[1], lengths[1] * ratio)
        averaged.append(((first[0] + second[0]) / 2, (first[1] + second[1]) / 2))
    return averaged


def extract_centerline(lines_data, project_key, transformer, inverse_transformer, simplify_tolerance_m):
    config = PROJECTS[project_key]
    features = [feature for feature in lines_data["features"] if feature["properties"].get("project") == config["osm_project"]]
    if not features:
        raise ValueError(f"Missing OSM project {config['osm_project']}")
    grouped = components(features)
    tracks = []
    for indices in grouped:
        assembled = assemble_component(features, indices)
        tracks.append(orient(assembled, config["start_hint"]))
    averaged = average_tracks(tracks, transformer)
    simplified = rdp(averaged, simplify_tolerance_m)
    coordinates = [[round(x, 6), round(y, 6)] for x, y in (inverse_transformer.transform(x, y) for x, y in simplified)]
    return coordinates, line_length(simplified) / 1000, len(features)


def station_lookup(stations_data):
    return {feature["properties"].get("name"): feature for feature in stations_data["features"]}


def make_station(feature, project_code, project_name, color, order, code, name, structure, source_url, method=None):
    props = feature["properties"] if feature else {}
    return {
        "type": "Feature",
        "geometry": feature["geometry"] if feature else None,
        "properties": {
            "feature_type": "station",
            "project_code": project_code,
            "project_name": project_name,
            "stage": "2030",
            "color": color,
            "station_code": code,
            "station_name": name,
            "station_category": "Ga metro tham khảo",
            "station_structure": structure,
            "station_order": order,
            "source": OSM_SOURCE,
            "source_url": source_url,
            "source_quality": "community-maintained OSM station positions cross-checked with 2026 public reports; not an approved construction survey",
            "position_method": method or props.get("data_quality", "OSM station/stop position"),
            "latest_review_date": REVIEW_DATE,
        },
    }


def find_station(lookup, name):
    feature = lookup.get(name) or lookup.get(name.replace("Ga ", ""))
    if not feature:
        raise ValueError(f"Missing station {name}")
    return feature


def h2_bt_tl_stations(lookup, config):
    names = [
        "Bến Thành",
        "Ga Tao Đàn",
        "Ga Dân Chủ",
        "Ga Hoà Hưng",
        "Ga Lê Thị Riêng",
        "Ga Phạm Văn Hai",
        "Ga Bảy Hiền",
        "Ga Nguyễn Hồng Đào",
        "Ga Bà Quẹo",
        "Ga Phạm Văn Bạch",
        "Ga Tân Bình",
    ]
    output = []
    for index, name in enumerate(names, 1):
        feature = find_station(lookup, name)
        display = name if name.startswith("Ga ") else f"Ga {name}"
        structure = "trên cao" if name == "Ga Tân Bình" else "ngầm"
        output.append(make_station(feature, "H.2a1", config["name"], config["color"], index, None, display, structure, config["source_url"], "OSM station/stop position; không gán mã ga vì chưa có mã chính thức công bố"))
    return output


def h2_bt_tt_stations(lookup, config):
    names = ["Bến Thành", "Ga Hàm Nghi", "Ga Cung Thiếu Nhi", "Ga Bệnh Viện Quốc Tế", "Ga Bình Khánh", "Ga Thủ Thiêm"]
    output = []
    for index, name in enumerate(names, 1):
        feature = find_station(lookup, name)
        display = name if name.startswith("Ga ") else f"Ga {name}"
        output.append(make_station(feature, "H.2a2", config["name"], config["color"], index, None, display, "tham khảo", config["source_url"], "OSM station/stop position; không gán mã ga vì chưa có mã chính thức công bố"))
    return output


def b1_stations(lookup, config):
    codes = ["S0B", "S0A", *[f"S{index}" for index in range(1, 18)]]
    output = []
    for order, code in enumerate(codes, 1):
        feature = find_station(lookup, f"Ga {code}")
        structure = "trên cao; dự kiến đầu tư giai đoạn sau" if code in {"S0A", "S0B"} else "trên cao"
        output.append(make_station(feature, "B.1", config["name"], config["color"], order, code, f"Ga {code}", structure, config["source_url"]))
    return output


def b2_stations(stations_data, config):
    output = []
    for index in range(24):
        code = f"C{index}"
        matches = [feature for feature in stations_data["features"] if code in (feature["properties"].get("refs") or [])]
        if len(matches) != 1:
            raise ValueError(f"Expected one OSM station for {code}, got {len(matches)}")
        feature = matches[0]
        name = feature["properties"]["name"]
        if not name.startswith("Ga "):
            name = f"Ga {name}"
        structure = "trên cao" if index <= 10 else "ngầm"
        station = make_station(feature, "B.2", config["name"], config["color"], index + 1, code, name, structure, config["source_url"])
        if code == "C16":
            station["geometry"] = {"type": "Point", "coordinates": [106.71808, 10.839017]}
            station["properties"]["position_method"] = (
                "hiệu chỉnh theo lý trình tim ga RKM24+832,421 trong ĐTM 10/2026 và centerline OSM; "
                "điểm OSM cũ lệch khoảng 0,5 km khỏi centerline"
            )
        output.append(station)
    return output


def trim_line(points, target):
    output = [points[0]]
    accumulated = 0.0
    for start, end in zip(points, points[1:]):
        segment = distance(start, end)
        if accumulated + segment >= target:
            ratio = 0.0 if segment == 0 else (target - accumulated) / segment
            output.append((start[0] + (end[0] - start[0]) * ratio, start[1] + (end[1] - start[1]) * ratio))
            return output
        output.append(end)
        accumulated += segment
    return output


def chainage_label(chainage_m):
    km = int(chainage_m // 1000)
    remainder = chainage_m - km * 1000
    remainder_text = f"{remainder:05.1f}".rstrip("0").rstrip(".")
    return f"AK{km}+{remainder_text}".replace(".", ",")


def h2_extension_features(road_reference_data, transformer, inverse_transformer, simplify_tolerance_m):
    road_line = road_reference_data["features"][0]["geometry"]["coordinates"]
    projected = [transformer.transform(lon, lat) for lon, lat in road_line]
    mainline_length_m = H2_EXTENSION_END_CHAINAGE_M - H2_EXTENSION_START_CHAINAGE_M
    if line_length(projected) < mainline_length_m:
        raise ValueError("QL22 road reference is shorter than the H2 extension mainline")
    trimmed = trim_line(projected, mainline_length_m)
    simplified = rdp(trimmed, simplify_tolerance_m)
    coordinates = [[round(x, 6), round(y, 6)] for x, y in (inverse_transformer.transform(x, y) for x, y in simplified)]
    project_name = "Metro số 2: Tham Lương - An Hạ và tuyến 2S"
    color = "#66bb6a"
    line_feature = {
        "type": "Feature",
        "geometry": {"type": "LineString", "coordinates": coordinates},
        "properties": {
            "feature_type": "line",
            "line_role": "passenger_mainline",
            "project_code": "H.2b",
            "project_name": project_name,
            "line_code": "H.2b",
            "line_name": "Metro số 2: Tham Lương - An Hạ/2S",
            "stage": "2030",
            "color": color,
            "length_km_source": round(mainline_length_m / 1000, 3),
            "length_km_geometry_rounded": round(line_length(simplified) / 1000, 2),
            "schedule": "2026 - 2030",
            "status": "Hồ sơ ĐTM/FEED tham vấn 11/2026; 26 ga trên cao; dự kiến khai thác 2030",
            "source": "Sở NN&MT TP.HCM, hồ sơ tham vấn ĐTM 11/2026; geometry đường OSM/OSRM",
            "source_url": SOURCES["h2_ext_dtm"],
            "source_quality": "visual reference fitted to chainage AK17+250-AK50+114 in the 2026 ĐTM and routed along Trường Chinh-QL22 in OSM; not an approved construction survey or exact median-viaduct centerline",
            "latest_review_date": REVIEW_DATE,
        },
    }

    station_features = []
    for order, chainage, location_note in H2_EXTENSION_STATIONS:
        distance_from_start = chainage - H2_EXTENSION_START_CHAINAGE_M
        x, y = interpolate(trimmed, distance_from_start)
        lon, lat = inverse_transformer.transform(x, y)
        code = f"S{order:02d}"
        feature = {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]},
            "properties": {},
        }
        station = make_station(
            feature,
            "H.2b",
            project_name,
            color,
            order,
            code,
            f"Ga {code}",
            "trên cao",
            SOURCES["h2_ext_dtm"],
            f"nội suy theo lý trình tim ga {chainage_label(chainage)} trong bảng đặc trưng các ga của ĐTM 11/2026; {location_note}",
        )
        station["properties"].update(
            {
                "source": "Sở NN&MT TP.HCM, hồ sơ tham vấn ĐTM 11/2026; nội suy trên geometry đường OSM/OSRM",
                "source_quality": "vị trí tham khảo từ lý trình tim ga công bố, nội suy dọc hành lang Trường Chinh-QL22; chưa phải tọa độ tim ga trong hồ sơ CAD được duyệt",
                "chainage": chainage_label(chainage),
                "location_note": location_note,
            }
        )
        station_features.append(station)
    return line_feature, station_features, {"geometry_length_km": round(line_length(simplified) / 1000, 2), "vertex_count": len(coordinates), "station_count": len(station_features)}


def main():
    repo_root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser()
    parser.add_argument("osm_lines", type=Path, nargs="?", default=repo_root / "sources/osm-lines-2026-12-11.geojson")
    parser.add_argument("osm_stations", type=Path, nargs="?", default=repo_root / "sources/osm-stations-2026-12-11.geojson")
    parser.add_argument("road_reference", type=Path, nargs="?", default=repo_root / "sources/ql22-osrm-reference-2026-12-11.geojson")
    parser.add_argument("output", type=Path, nargs="?", default=repo_root / "data/latest-osm-supplement.geojson")
    parser.add_argument("--simplify-tolerance-m", type=float, default=1.0)
    args = parser.parse_args()

    lines_data = json.loads(args.osm_lines.read_text())
    stations_data = json.loads(args.osm_stations.read_text())
    road_reference_data = json.loads(args.road_reference.read_text())
    transformer = Transformer.from_crs("EPSG:4326", "EPSG:32648", always_xy=True)
    inverse_transformer = Transformer.from_crs("EPSG:32648", "EPSG:4326", always_xy=True)

    line_features = []
    extraction = {}
    for project_key in ["H.2a1", "H.2a2", "B.1", "B.2"]:
        config = PROJECTS[project_key]
        coordinates, geometry_length_km, source_way_count = extract_centerline(lines_data, project_key, transformer, inverse_transformer, args.simplify_tolerance_m)
        extraction[project_key] = {"osm_way_count": source_way_count, "geometry_length_km": round(geometry_length_km, 2), "vertex_count": len(coordinates)}
        line_features.append(
            {
                "type": "Feature",
                "geometry": {"type": "LineString", "coordinates": coordinates},
                "properties": {
                    "feature_type": "line",
                    "line_role": "passenger_mainline",
                    "project_code": project_key,
                    "project_name": config["name"],
                    "line_code": project_key,
                    "line_name": config["name"],
                    "stage": "2030",
                    "color": config["color"],
                    "length_km_source": config["length"],
                    "length_km_geometry_rounded": round(geometry_length_km, 2),
                    "schedule": config["schedule"],
                    "status": config["status"],
                    "source": config["source_note"] + "; " + OSM_SOURCE,
                    "source_url": config["source_url"],
                    "source_quality": "visual centerline averaged from paired OSM track ways; community-maintained and approximate where design data is not published as open CAD/GIS",
                    "latest_review_date": REVIEW_DATE,
                },
            }
        )
    h2_line, h2_stations, h2_extraction = h2_extension_features(road_reference_data, transformer, inverse_transformer, args.simplify_tolerance_m)
    line_features.append(h2_line)
    extraction["H.2b"] = h2_extraction

    lookup = station_lookup(stations_data)
    station_features = [
        *h2_bt_tl_stations(lookup, PROJECTS["H.2a1"]),
        *h2_bt_tt_stations(lookup, PROJECTS["H.2a2"]),
        *b1_stations(lookup, PROJECTS["B.1"]),
        *b2_stations(stations_data, PROJECTS["B.2"]),
        *h2_stations,
    ]

    collection = {
        "type": "FeatureCollection",
        "name": "Latest 2026 priority metro network supplement",
        "metadata": {
            "generated_at": REVIEW_DATE,
            "source": OSM_SOURCE,
            "license": "Open Database License (ODbL) for OSM-derived geometry; keep OpenStreetMap attribution",
            "method": "paired OSM track ways merged and averaged into visual centerlines; H.2b is an OSM/OSRM road reference fitted to chainages in the 2026 ĐTM; simplified in EPSG:32648 meters",
            "simplify_tolerance_m": args.simplify_tolerance_m,
            "network_review_source": SOURCES["network"],
            "latest_network_target": "TP.HCM công bố mục tiêu 255 km metro đến 2030: Metro số 1 đã vận hành + 8 tuyến/đoạn ưu tiên",
            "extraction": extraction,
            "caveat": "OSM geometry is community-maintained and approximate; use official project documents for legal boundaries or construction design.",
            "projects": [
                {"code": "H.2a1", "name": PROJECTS["H.2a1"]["name"], "stage": "2030", "color": PROJECTS["H.2a1"]["color"]},
                {"code": "H.2a2", "name": PROJECTS["H.2a2"]["name"], "stage": "2030", "color": PROJECTS["H.2a2"]["color"]},
                {"code": "B.1", "name": PROJECTS["B.1"]["name"], "stage": "2030", "color": PROJECTS["B.1"]["color"]},
                {"code": "B.2", "name": PROJECTS["B.2"]["name"], "stage": "2030", "color": PROJECTS["B.2"]["color"]},
                {"code": "H.2b", "name": "Metro số 2: Tham Lương - An Hạ/2S", "stage": "2030", "color": "#66bb6a"},
            ],
        },
        "features": [*line_features, *station_features],
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(collection, ensure_ascii=False, separators=(",", ":")))
    print(f"lines={len(line_features)} stations={len(station_features)}")
    for key, value in extraction.items():
        print(key, value)


if __name__ == "__main__":
    main()
