#!/usr/bin/env python3
"""Build the optimized, standardized runtime GeoJSON bundle for the static app.

Source GeoJSON files remain the audit trail. This bundle removes superseded source
features, applies December 2026 status corrections once, normalizes properties,
simplifies line geometry for web display, and reduces coordinate precision to a
documented visualization precision.
"""

import argparse
import copy
import hashlib
import json
import re
from pathlib import Path

from geo_utils import line_length, rdp, round_coordinates
from pyproj import Transformer

ORIGINAL_REVIEW_DATE = "2026-12-11"
SCHEMA_VERSION = "hcmc-metro-network/v1"
COORDINATE_PRECISION_DIGITS = 5
SIMPLIFY_TOLERANCE_M = 1.0

SUPERSEDED_LINE_PROJECTS = {"TT.LT", "H.2a", "H.2b", "B.1", "B.2"}
SUPERSEDED_STATION_PROJECTS = {"TT.LT", "H.1a", "H.2a", "H.2b", "B.1", "B.2"}

LINE_PROPERTIES = {
    "feature_type",
    "line_role",
    "project_code",
    "project_name",
    "line_code",
    "line_name",
    "stage",
    "color",
    "length_km_source",
    "geometry_length_km",
    "passenger_geometry_length_km",
    "depot_connection_length_km",
    "schedule",
    "status",
    "status_en",
    "progress_sources",
    "scope_note",
    "scope_note_en",
    "approval_decision",
    "source",
    "source_url",
    "source_quality",
    "latest_review_date",
}

STATION_PROPERTIES = {
    "feature_type",
    "project_code",
    "project_name",
    "stage",
    "color",
    "station_code",
    "project_station_code",
    "project_station_code_source_url",
    "station_name",
    "station_category",
    "station_structure",
    "station_structure_source_url",
    "route_operation_decision",
    "route_operation_decision_source_url",
    "station_order",
    "chainage",
    "location_note",
    "source",
    "source_url",
    "source_quality",
    "position_method",
    "latest_review_date",
    "approval_decision",
}

STATUS_OVERRIDES = {
    "H.1a": {
        "schedule": "Đã hoàn thành",
        "status": "Đang vận hành thương mại từ 22/12/2024",
    },
    "H.6a": {
        "schedule": "2026 - 2030",
    },
    "H.12": {
        "schedule": "2026 - 2030",
        "status": "Đã động thổ 19/12/2025; thi công đồng loạt các hạng mục trọng điểm từ 30/10/2026",
        "source_url": "https://tuoitre.vn/vinspeed-thong-bao-khoi-cong-duong-sat-ben-thanh-can-gio-ngay-30-10-100261024160139434.htm",
    },
}

# Local display code only. This segment has no confirmed planning phase.
H6_REFERENCE = {
    "code": "H.6-REF",
    "name": "Metro số 6 · Đoạn tham khảo phía tây nam",
    "stage": "reference",
    "color": "#b76619",
}


H6_TURN = {
    "code": "H.6-TURN",
    "name": "Metro số 6 · Đoạn rẽ GIS cũ tại Phú Hữu",
    "stage": "reference",
    "color": "#9962ae",
}


def apply_metro6_alignment(lines, stations, alignment, review):
    """Keep the two legacy GIS references separate from the estimated ST01–ST17 line."""
    (route,) = [f for f in lines if f["properties"]["project_code"] == "H.6a"]
    parts = route["geometry"]["coordinates"]
    points = [f for f in stations if f["properties"]["project_code"] == "H.6a"]
    if (route["geometry"]["type"] != "MultiLineString" or len(parts) != 5
            or len(points) != 19 or any(f["properties"].get("station_name") for f in points)):
        raise ValueError("Metro 6 GIS scope changed. Review the reference sections and stations.")

    junction = [106.79253, 10.797684]
    for label, end in [(H6_REFERENCE, [106.727544, 10.752647]), (H6_TURN, [106.795115, 10.795017])]:
        # Orient each section toward the junction, including the southwest overlap at ST17.
        matches = [part if part[0] == end else part[::-1] for part in parts
                   if [part[0], part[-1]] in ([end, junction], [junction, end])]
        if len(matches) != 1:
            raise ValueError(f"Review changed GIS endpoints for {label['code']}")
        lines.append({
            "type": "Feature",
            "geometry": {"type": "LineString", "coordinates": matches[0]},
            "properties": {
                "feature_type": "line",
                "project_code": label["code"],
                "project_name": label["name"],
                "stage": label["stage"],
                "color": label["color"],
                "source": route["properties"]["source"],
            },
        })

    path = alignment["geometry"]["coordinates"]
    anchors = [row["coordinates"] for row in sorted(review["stations"], key=lambda row: row["code"])]
    if (alignment["geometry"]["type"] != "LineString" or alignment["properties"]["project_code"] != "H.6a"
            or path[0] != anchors[0] or path[-1] != anchors[-1]
            or [point for point in path if point in anchors] != anchors):
        raise ValueError("The Metro 6 estimate must visit ST01–ST17 in order at the reviewed coordinates.")
    route["geometry"] = alignment["geometry"]
    route["properties"].pop("approval_decision", None)
    route["properties"].update(alignment["properties"])
    stations[:] = [f for f in stations if f["properties"]["project_code"] != "H.6a"]


def apply_ttlt_references(stations, reviews):
    """Keep each station ID and order, replacing only the reviewed April CAD points."""
    expected = {"S04": "Ga Bà Hiện", "S05": "Ga Phú Hữu"}
    if reviews.keys() != expected.keys():
        raise ValueError("Expected exactly S04 and S05 in the TT.LT reference data.")
    for code, review in reviews.items():
        matches = [f for f in stations if f["properties"]["project_code"] == "TT.LT"
                   and f["properties"].get("station_code") == code]
        if len(matches) != 1 or matches[0]["properties"].get("station_name") != expected[code]:
            raise ValueError(f"The TT.LT source for {code} changed. Recheck the station reference point.")
        station = matches[0]
        station["geometry"] = {"type": "Point", "coordinates": review["coordinates"]}
        station["properties"].update(
            stage="reference", station_category="Tham khảo", source_quality="drawing",
            **{k: review[k] for k in ("station_name", "station_structure", "location_note",
                                      "source", "source_url", "position_method", "latest_review_date")},
        )


def metro6_station_estimates(review, lines):
    """Add independently reviewed estimates only after removing all legacy H.6a points."""
    project = next(f["properties"] for f in lines if f["properties"]["project_code"] == "H.6a")
    if sorted(row["code"] for row in review["stations"]) != [f"ST{i:02d}" for i in range(1, 18)]:
        raise ValueError("Unexpected Metro 6 station. Review the reference layer before publishing.")
    for row in review["stations"]:
        yield {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": row["coordinates"]},
            "properties": {
                "project_code": project["project_code"],
                "project_name": project["project_name"],
                "color": project["color"],
                "stage": "reference",
                "station_code": row["code"],
                "station_name": row["name"],
                "station_structure": row["structure"],
                "station_category": "Tham khảo",
                "source": f"ĐTM Metro 6 · Hình {row['figure']} · PDF {row['page']}",
                "source_url": review["source"],
                "source_quality": "estimated",
                "position_method": "Đối chiếu bản vẽ với OpenStreetMap",
                "latest_review_date": row.get("reviewed_at", review["reviewed_at"]),
            },
        }


PRIORITY_2030_ORDER = {
    "H.1a": 10,
    "H.2a1": 20,
    "H.2a2": 30,
    "H.2b": 40,
    "B.1": 50,
    "B.2": 60,
    "H.6a": 70,
    "H.12": 80,
    "TT.LT": 90,
}


def load_json(path):
    return json.loads(path.read_text())


def geometry_lines(geometry):
    if geometry["type"] == "LineString":
        return [geometry["coordinates"]]
    if geometry["type"] == "MultiLineString":
        return geometry["coordinates"]
    return []


def simplify_line_geometry(geometry, transformer, inverse_transformer, tolerance_m):
    def simplify_line(line):
        projected = [transformer.transform(lon, lat) for lon, lat in line]
        simplified = rdp(projected, tolerance_m)
        return [inverse_transformer.transform(x, y) for x, y in simplified]

    if geometry["type"] == "LineString":
        return {"type": "LineString", "coordinates": simplify_line(geometry["coordinates"])}
    if geometry["type"] == "MultiLineString":
        return {"type": "MultiLineString", "coordinates": [simplify_line(line) for line in geometry["coordinates"]]}
    return copy.deepcopy(geometry)


def prune_properties(properties, allowed):
    return {key: value for key, value in properties.items() if key in allowed and value not in (None, "")}


def update_index_bundle_url(index_path, digest):
    text = index_path.read_text()
    pattern = r'window\.METRO_NETWORK_BUNDLE_URL = "\./data/metro-network-bundle\.geojson(?:\?v=[a-f0-9]{12})?"'
    replacement = f'window.METRO_NETWORK_BUNDLE_URL = "./data/metro-network-bundle.geojson?v={digest}"'
    updated, count = re.subn(pattern, replacement, text, count=1)
    if count != 1:
        raise ValueError(f"Could not update bundle URL in {index_path}")
    if updated != text:
        index_path.write_text(updated)


def geometry_length_km(geometry, transformer):
    total = 0.0
    for line in geometry_lines(geometry):
        projected = [transformer.transform(lon, lat) for lon, lat in line]
        total += line_length(projected)
    return round(total / 1000, 2)


def normalize_feature(feature, feature_type, transformer, inverse_transformer, simplify_tolerance_m):
    normalized = {
        "type": "Feature",
        "geometry": copy.deepcopy(feature["geometry"]),
        "properties": prune_properties(feature.get("properties", {}), LINE_PROPERTIES if feature_type == "line" else STATION_PROPERTIES),
    }
    props = normalized["properties"]
    props["feature_type"] = feature_type
    if feature_type == "line":
        props["line_code"] = props.get("line_code") or props.get("project_code")
        props["line_name"] = props.get("line_name") or props.get("project_name")
        # Figure 1.1 was simplified per station pair. A second pass could drop station anchors.
        if props["project_code"] != "H.6a":
            normalized["geometry"] = simplify_line_geometry(normalized["geometry"], transformer, inverse_transformer, simplify_tolerance_m)
        # Measure the simplified geometry before reducing precision for display.
        normalized["properties"]["geometry_length_km"] = geometry_length_km(normalized["geometry"], transformer)
    normalized["geometry"]["coordinates"] = round_coordinates(normalized["geometry"]["coordinates"], COORDINATE_PRECISION_DIGITS)
    return normalized


def apply_status_overrides(features, progress):
    for feature in features:
        props = feature["properties"]
        code = props["project_code"]
        override = STATUS_OVERRIDES.get(code)
        if override:
            props.update(override)
            props["latest_review_date"] = ORIGINAL_REVIEW_DATE
        if code in progress["projects"]:
            # Keep geometry sources and historical schedules separate from the latest review.
            props.update(progress["projects"][code])
            props["latest_review_date"] = progress["reviewed_at"]


def feature_type_features(collection, feature_type):
    return [feature for feature in collection.get("features", []) if feature.get("properties", {}).get("feature_type") == feature_type]


def build_projects(lines_data, latest_data):
    projects = []
    seen = set()
    excluded = {"H.2a", "H.2b", "B.1", "B.2"}
    for project in lines_data.get("metadata", {}).get("projects", []):
        if project["code"] in excluded:
            continue
        item = {key: project[key] for key in ("code", "name", "stage", "color") if key in project}
        projects.append(item)
        seen.add(item["code"])
    for project in latest_data.get("metadata", {}).get("projects", []):
        item = {key: project[key] for key in ("code", "name", "stage", "color") if key in project}
        if item["code"] in seen:
            index = next(i for i, existing in enumerate(projects) if existing["code"] == item["code"])
            projects[index] = item
        else:
            projects.append(item)
            seen.add(item["code"])
    if "DSQG" not in seen:
        projects.append({"code": "DSQG", "name": "Đường sắt quốc gia/depot", "stage": "reference", "color": "#616161"})
    projects.append(H6_REFERENCE.copy())
    projects.append(H6_TURN.copy())
    for index, project in enumerate(projects, 1):
        project["display_order"] = PRIORITY_2030_ORDER.get(project["code"], 100 + index)
    return projects


def validate_bundle(features, projects):
    project_codes = {project["code"] for project in projects}
    missing_metadata = sorted({feature["properties"].get("project_code") for feature in features} - project_codes)
    if missing_metadata:
        raise ValueError(f"Missing project metadata for {missing_metadata}")
    required = {"feature_type", "project_code", "project_name", "stage", "color"}
    missing_required = []
    for feature in features:
        missing = sorted(key for key in required if not feature["properties"].get(key))
        if missing:
            missing_required.append((feature["properties"].get("project_code"), missing))
        if feature["geometry"]["type"] not in {"LineString", "MultiLineString", "Point"}:
            raise ValueError(f"Unsupported geometry type {feature['geometry']['type']}")
    if missing_required:
        raise ValueError(f"Features missing required properties: {missing_required[:5]}")



def enrich_metro1_stations(stations, reference):
    """Join official attributes by reviewed station code without changing geometry provenance."""
    structures = reference["station_structure_by_code"]
    expected_codes = {f"L{index}" for index in range(101, 115)}
    actual_codes = {feature["properties"].get("station_code") for feature in stations}
    if len(stations) != len(expected_codes) or actual_codes != expected_codes or set(structures) != expected_codes:
        raise ValueError("Metro 1 station references must match the 14 named stations L101–L114")
    for feature in stations:
        props = feature["properties"]
        if props.get("project_code") != "H.1a" or not props.get("station_name"):
            raise ValueError("Expected a named H.1a operating station")
        props.update({
            "station_structure": structures[props["station_code"]],
            "station_structure_source_url": reference["station_structure_source_url"],
            "route_operation_decision": reference["route_operation_decision"],
            "route_operation_decision_source_url": reference["route_operation_decision_source_url"],
        })
    return stations


def main():
    repo_root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", type=Path, default=repo_root / "data")
    parser.add_argument("--output", type=Path, default=repo_root / "data/metro-network-bundle.geojson")
    parser.add_argument("--progress-only", action="store_true",
                        help="Reuse the existing bundle's geometry and stations for a status-only review")
    parser.add_argument("--simplify-tolerance-m", type=float, default=SIMPLIFY_TOLERANCE_M)
    args = parser.parse_args()

    lines_data = load_json(args.data_dir / "metro-lines-official-gis.geojson")
    stations_data = load_json(args.data_dir / "metro-stations-official-gis.geojson")
    ttlt_data = load_json(args.data_dir / "ttlt-feed-2026.geojson")
    h1a_data = load_json(args.data_dir / "h1a-stations-osm-supplement.geojson")
    h1a_reference = load_json(args.data_dir / "h1a-station-reference.json")
    latest_data = load_json(args.data_dir / "latest-osm-supplement.geojson")

    raw_lines = [
        *[feature for feature in lines_data["features"] if feature["properties"].get("project_code") not in SUPERSEDED_LINE_PROJECTS],
        *feature_type_features(ttlt_data, "line"),
        *feature_type_features(latest_data, "line"),
    ]
    raw_stations = [
        *[feature for feature in stations_data["features"] if feature["properties"].get("project_code") not in SUPERSEDED_STATION_PROJECTS],
        *feature_type_features(ttlt_data, "station"),
        *enrich_metro1_stations(feature_type_features(h1a_data, "station"), h1a_reference),
        *feature_type_features(latest_data, "station"),
    ]
    apply_ttlt_references(raw_stations, load_json(args.data_dir / "ttlt-reference-stations.json"))
    review = load_json(args.data_dir / "metro6-reference-stations.json")
    apply_metro6_alignment(raw_lines, raw_stations, load_json(args.data_dir / "metro6-figure-1-1.geojson"), review)
    raw_stations.extend(metro6_station_estimates(review, raw_lines))
    progress = load_json(args.data_dir / "project-progress.json")
    apply_status_overrides(raw_lines, progress)

    if args.progress_only:
        collection = load_json(args.output)
        lines = feature_type_features(collection, "line")
        if [f["properties"].get("project_code") for f in lines] != [f["properties"]["project_code"] for f in raw_lines]:
            raise ValueError("Project list changed. Review geometry before a full rebuild.")
        for line, source in zip(lines, raw_lines):
            props = line["properties"]
            if props["project_code"] not in progress["projects"]:
                continue
            # Restore the original reference link when it used to point at a progress report.
            for key in ("status", "status_en", "scope_note", "scope_note_en", "progress_sources",
                        "latest_review_date", "source_url"):
                props.pop(key, None)
                if source["properties"].get(key):
                    props[key] = source["properties"][key]
        collection["metadata"]["generated_at"] = max(collection["metadata"]["generated_at"], progress["reviewed_at"])
        validate_bundle(collection["features"], collection["metadata"]["projects"])
        write_bundle(collection, args.output, repo_root)
        return

    transformer = Transformer.from_crs("EPSG:4326", "EPSG:32648", always_xy=True)
    inverse_transformer = Transformer.from_crs("EPSG:32648", "EPSG:4326", always_xy=True)
    line_features = [normalize_feature(feature, "line", transformer, inverse_transformer, args.simplify_tolerance_m) for feature in raw_lines]
    station_features = [normalize_feature(feature, "station", transformer, inverse_transformer, args.simplify_tolerance_m) for feature in raw_stations]
    features = [*line_features, *station_features]
    projects = build_projects(lines_data, latest_data)
    validate_bundle(features, projects)

    vertex_count = 0
    for feature in line_features:
        vertex_count += sum(len(line) for line in geometry_lines(feature["geometry"]))
    collection = {
        "type": "FeatureCollection",
        "metadata": {
            "schema_version": SCHEMA_VERSION,
            "generated_at": max(
                progress["reviewed_at"],
                max((f["properties"].get("latest_review_date") or "" for f in station_features), default=""),
            ),
            "coordinate_precision_digits": COORDINATE_PRECISION_DIGITS,
            "simplify_tolerance_m": args.simplify_tolerance_m,
            "feature_counts": {
                "lines": len(line_features),
                "stations": len(station_features),
                "line_vertices": vertex_count,
                "stations_2030": sum(1 for feature in station_features if feature["properties"].get("stage") == "2030"),
            },
            "projects": projects,
            "attributions": [
                "Sở Quy hoạch - Kiến trúc TP.HCM / HCM-GTCC",
                "Đồng Nai public consultation materials for Thủ Thiêm-Long Thành FEED",
                "© OpenStreetMap contributors, ODbL",
                "Esri World Light Gray Canvas",
            ],
            "caveat": "Optimized visualization bundle; use the original source files and official project documents for audit, legal boundaries, or construction design.",
        },
        "features": features,
    }
    write_bundle(collection, args.output, repo_root)


def write_bundle(collection, output, repo_root):
    output.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(collection, ensure_ascii=False, separators=(",", ":"))
    output.write_text(text)
    digest = hashlib.sha256(text.encode("utf-8")).hexdigest()[:12]
    update_index_bundle_url(repo_root / "index.html", digest)
    counts = collection["metadata"]["feature_counts"]
    print(f"bundle={output} bytes={len(text.encode('utf-8'))} counts={counts} digest={digest}")


if __name__ == "__main__":
    main()
