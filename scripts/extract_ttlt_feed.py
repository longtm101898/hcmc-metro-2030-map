#!/usr/bin/env python3
"""Extract the Thủ Thiêm–Long Thành FEED centerline and station reference points.

Input is a DXF converted from the public consultation DWG published by Đồng Nai.
The DWG uses the VN-2000 / TM-3 105-45 projected CRS (EPSG:9210).
"""

import argparse
import json
import math
import re
from collections import defaultdict
from pathlib import Path

import ezdxf
from pyproj import Transformer

SOURCE_URL = "https://longthanh.dongnai.gov.vn/vi/lay-y-kien-nhan-dan/detail/Thuc-hien-tham-van-cong-dong-doi-voi-ho-so-thiet-ke-FEED-ve-phuong-an-tuyen-cong-trinh-va-vi-tri-cong-trinh-tren-tuyen-cua-Du-an-tuyen-duong-sat-Thu-Thiem-Long-Thanh-13/"
SOURCE_NAME = "Tài liệu tham vấn cộng đồng của Đồng Nai — thiết kế FEED Thủ Thiêm–Long Thành, 04/2026"

STATION_NAMES = {
    "S01": "Ga Thủ Thiêm",
    "S02": "Ga Bình Trưng",
    "S03": "Ga Đỗ Xuân Hợp",
    "S04": "Ga Bà Hiện",
    "S05": "Ga Phú Hữu",
    "S06": "Ga Ông Nhiêu",
    "S07": "Ga Long Trường",
    "S08": "Ga Thiếc Dừa",
    "S09": "Ga Long Tân",
    "S10": "Ga Phú Thạnh",
    "S11": "Ga Tuy Hạ",
    "S12": "Ga Nhơn Trạch",
    "S13": "Ga Phú Hội",
    "S14": "Ga Phước Thiện",
    "S15": "Ga Hiệp Phước",
    "S16": "Ga S16",
    "S17": "Ga Xóm Gốc (S17)",
    "S18": "Ga Long Phước (S18)",
    "S19": "Ga Long Thành T1 (S19)",
    "S20": "Ga Long Thành T2 (S20)",
}


def distance(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def length_m(points):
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


def rounded_lonlat(transformer, x, y):
    lon, lat = transformer.transform(x, y)
    return [round(lon, 6), round(lat, 6)]


def track_centerlines(doc):
    entities = [
        entity
        for entity in doc.modelspace()
        if entity.dxf.layer == "C-ROAD-CNTR-N" and entity.dxftype() == "LWPOLYLINE"
    ]
    if len(entities) % 2:
        raise ValueError("Expected paired track centerlines")
    centerline = []
    segment_lengths = []
    for index in range(0, len(entities), 2):
        first = [tuple(map(float, point[:2])) for point in entities[index].get_points()]
        second = [tuple(map(float, point[:2])) for point in entities[index + 1].get_points()]
        if len(first) != len(second):
            raise ValueError(f"Paired centerline point count mismatch at entity pair {index // 2}")
        averaged = [((ax + bx) / 2, (ay + by) / 2) for (ax, ay), (bx, by) in zip(first, second)]
        segment_lengths.append(length_m(averaged))
        if centerline:
            centerline.extend(averaged[1:])
        else:
            centerline.extend(averaged)
    return centerline, segment_lengths


def project_point_to_line(point, line):
    best = None
    chainage = 0.0
    for index, (start, end) in enumerate(zip(line, line[1:])):
        px, py = point
        x1, y1 = start
        x2, y2 = end
        dx = x2 - x1
        dy = y2 - y1
        segment_length = math.hypot(dx, dy)
        ratio = 0.0 if segment_length == 0 else max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / (segment_length**2)))
        projected = (x1 + ratio * dx, y1 + ratio * dy)
        error = distance(point, projected)
        if best is None or error < best[0]:
            best = (error, index, chainage + ratio * segment_length, projected)
        chainage += segment_length
    if best is None:
        raise ValueError("Cannot project a point onto an empty line")
    return best


def station_area_centroids(doc):
    groups = defaultdict(list)
    for entity in doc.modelspace():
        if entity.dxftype() not in ("TEXT", "MTEXT") or entity.dxf.layer != "TOADO":
            continue
        text = entity.dxf.text if entity.dxftype() == "TEXT" else entity.text
        match = re.fullmatch(r"(S\d\d)/(\d\d)", text.strip())
        if match:
            groups[match.group(1)].append((float(entity.dxf.insert.x), float(entity.dxf.insert.y)))
    return {
        code: (
            sum(point[0] for point in points) / len(points),
            sum(point[1] for point in points) / len(points),
            len(points),
        )
        for code, points in groups.items()
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("dxf", type=Path, help="DXF converted from the public FEED DWG")
    parser.add_argument("output", type=Path, help="Output GeoJSON path")
    parser.add_argument("--simplify-tolerance-m", type=float, default=1.0)
    args = parser.parse_args()

    doc = ezdxf.readfile(args.dxf)
    transformer = Transformer.from_crs("EPSG:9210", "EPSG:4326", always_xy=True)

    centerline, segment_lengths = track_centerlines(doc)
    centroids = station_area_centroids(doc)
    if "S20" not in centroids:
        raise ValueError("S20 is required to split the passenger line from the depot connection")
    s20_error, s20_segment, s20_chainage_m, s20_projection = project_point_to_line(centroids["S20"][:2], centerline)
    if s20_error > 5:
        raise ValueError(f"S20 is {s20_error:.2f} m from the extracted centerline")
    passenger_unsimplified = [*centerline[: s20_segment + 1], s20_projection]
    depot_unsimplified = [s20_projection, *centerline[s20_segment + 1 :]]
    passenger_simplified = rdp(passenger_unsimplified, args.simplify_tolerance_m)
    depot_simplified = rdp(depot_unsimplified, args.simplify_tolerance_m)
    passenger_coordinates = [rounded_lonlat(transformer, x, y) for x, y in passenger_simplified]
    depot_coordinates = [rounded_lonlat(transformer, x, y) for x, y in depot_simplified]

    station_features = []
    for index in range(1, 21):
        code = f"S{index:02d}"
        if code in centroids:
            x, y, corner_count = centroids[code]
            method = f"tâm của {corner_count} nhãn tọa độ khu vực ga trong CAD"
        elif code == "S01":
            x, y = centerline[0]
            method = "điểm đầu tim tuyến; CAD không có nhãn footprint riêng cho S01"
        else:
            continue
        station_features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": rounded_lonlat(transformer, x, y)},
                "properties": {
                    "feature_type": "station",
                    "project_code": "TT.LT",
                    "project_name": "Tuyến đường sắt Thủ Thiêm-Long Thành",
                    "stage": "2030",
                    "color": "#ef6c00",
                    "station_code": code,
                    "station_name": STATION_NAMES[code],
                    "station_category": "Ga đường sắt Thủ Thiêm-Long Thành",
                    "station_structure": None,
                    "station_order": index,
                    "source": SOURCE_NAME,
                    "source_url": SOURCE_URL,
                    "source_quality": "public FEED consultation CAD; schematic reference",
                    "position_method": method,
                },
            }
        )

    passenger_length_km = length_m(passenger_simplified) / 1000
    depot_length_km = length_m(depot_simplified) / 1000
    geometry_length_km = passenger_length_km + depot_length_km
    line_features = [
        {
            "type": "Feature",
            "geometry": {"type": "LineString", "coordinates": passenger_coordinates},
            "properties": {
                "feature_type": "line",
                "line_role": "passenger_mainline",
                "project_code": "TT.LT",
                "project_name": "Tuyến đường sắt Thủ Thiêm-Long Thành",
                "stage": "2030",
                "color": "#ef6c00",
                "line_code": "TT.LT",
                "line_name": "Tuyến đường sắt Thủ Thiêm-Long Thành",
                "length_km_source": 47.7,
                "length_km_geometry_rounded": round(passenger_length_km, 2),
                "passenger_geometry_length_km": round(passenger_length_km, 2),
                "depot_connection_length_km": round(depot_length_km, 2),
                "schedule": "Thiết kế FEED, tham vấn công chúng 04/2026",
                "status": "Thiết kế FEED/tham vấn công chúng",
                "source": SOURCE_NAME,
                "source_url": SOURCE_URL,
                "source_quality": "mới và chi tiết hơn geometry tổng hợp trong GIS HCM/GTCC",
            },
        },
        {
            "type": "Feature",
            "geometry": {"type": "LineString", "coordinates": depot_coordinates},
            "properties": {
                "feature_type": "line",
                "line_role": "depot_connection",
                "project_code": "TT.LT",
                "project_name": "Tuyến đường sắt Thủ Thiêm-Long Thành",
                "stage": "2030",
                "color": "#8d6e63",
                "line_code": "TT.LT-depot",
                "line_name": "Nhánh nối depot Cẩm Đường",
                "length_km_source": None,
                "length_km_geometry_rounded": round(depot_length_km, 2),
                "schedule": "Thiết kế FEED, tham vấn công chúng 04/2026",
                "status": "Nhánh kỹ thuật/depot, không phải đoạn chở khách chính tuyến",
                "source": SOURCE_NAME,
                "source_url": SOURCE_URL,
                "source_quality": "tách từ cùng centerline FEED tại Ga Long Thành T2 (S20)",
            },
        },
    ]
    feature_collection = {
        "type": "FeatureCollection",
        "name": "Thủ Thiêm-Long Thành FEED reference geometry",
        "metadata": {
            "source": SOURCE_NAME,
            "source_url": SOURCE_URL,
            "coordinate_system_source": "VN-2000 / TM-3 105-45 (EPSG:9210)",
            "coordinate_system_output": "WGS84 / EPSG:4326",
            "track_method": "visual centerline derived by averaging paired track centerlines",
            "cad_variant": "2-track concept; 4-track reserve concept not used",
            "station_method": "station-area centroids extracted from CAD coordinate labels",
            "passenger_geometry_length_km_after_simplification": round(passenger_length_km, 2),
            "depot_connection_length_km_after_simplification": round(depot_length_km, 2),
            "geometry_length_km_after_simplification": round(geometry_length_km, 2),
            "official_report_length_km": 47.7,
            "official_report_station_count_note": "CAD/map labels S01-S20; report text variously counts 19 project stations because Ga Thủ Thiêm belongs to Metro line 2",
            "caveat": "Public consultation design geometry, not an approved construction centerline or land boundary.",
        },
        "features": [
            *line_features,
            *station_features,
        ],
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8") as output_file:
        json.dump(feature_collection, output_file, ensure_ascii=False, separators=(",", ":"))
    print(
        f"wrote {args.output}: {len(passenger_coordinates)} passenger + {len(depot_coordinates)} depot vertices, "
        f"{len(station_features)} stations, passenger {passenger_length_km:.2f} km, depot {depot_length_km:.2f} km"
    )
    print("segment lengths km:", [round(value / 1000, 3) for value in segment_lengths])


if __name__ == "__main__":
    main()
