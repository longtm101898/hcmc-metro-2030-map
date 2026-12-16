/* Stateless distance to station pins, not walking or service directions. */
(function exposeNearby(factory) {
  const model = factory();
  if (typeof module === "object" && module.exports) module.exports = model;
  else if (typeof window === "object") window.MetroNearbyModel = model;
})(() => {
  "use strict";

  const EARTH_RADIUS_METERS = 6371008.8;
  const MAX_PER_GROUP = 3;
  const radians = Math.PI / 180;

  function normalizePoint(point) {
    if (!Array.isArray(point) || point.length !== 2) return null;
    const [lon, lat] = point;
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) return null;
    return [lon, lat];
  }

  function measure(a, b) {
    const lonDelta = (b[0] - a[0]) * radians;
    const latDelta = (b[1] - a[1]) * radians;
    const h = Math.sin(latDelta / 2) ** 2
      + Math.cos(a[1] * radians) * Math.cos(b[1] * radians) * Math.sin(lonDelta / 2) ** 2;
    const clamped = Math.max(0, Math.min(1, h));
    return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(clamped), Math.sqrt(1 - clamped));
  }

  function distanceMeters(from, to) {
    const a = normalizePoint(from);
    const b = normalizePoint(to);
    if (!a || !b) throw new TypeError("Expected two valid [longitude, latitude] points");
    return measure(a, b);
  }

  const clean = (value) => typeof value === "string" ? value.trim() : "";

  function stationId(props) {
    const project = clean(props?.project_code);
    if (!project || props.feature_type !== "station") return null;
    const station = clean(props.station_code);
    if (station) return JSON.stringify([project, "station", station]);
    const code = clean(props.project_station_code);
    if (code) return JSON.stringify([project, "project-station", code]);
    if (Number.isSafeInteger(props.station_order) && props.station_order >= 0) {
      return JSON.stringify([project, "order", props.station_order]);
    }
    return null;
  }

  function compare(a, b) {
    return a.distanceMeters - b.distanceMeters || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  }

  function groupPlannedBenthanh(results) {
    // This is one display location, not evidence of a passenger interchange.
    // Other same-name records (including Tao Đàn and Thủ Thiêm) stay separate.
    const member = (project) => results.find(({ feature: { properties: props } }) =>
      props.project_code === project && props.station_order === 1
        && clean(props.station_name).normalize("NFC").toLowerCase() === "ga bến thành");
    const west = member("H.2a1");
    const east = member("H.2a2");
    if (!west || !east || !west.feature.geometry.coordinates.every((coord, index) =>
      coord === east.feature.geometry.coordinates[index])) return results;
    return results.filter((row) => row !== east).map((row) => row === west
      ? { ...row, members: [west.feature, east.feature] } : row);
  }

  function findNearby(features, { point, radius, isVisible, isOperating } = {}) {
    const origin = normalizePoint(point);
    if (!origin || (radius !== 500 && radius !== 1000)
      || !Array.isArray(features) || typeof isVisible !== "function" || typeof isOperating !== "function") {
      throw new TypeError("Expected features, a valid [longitude, latitude] point, a 500/1000 m radius, and station filters");
    }

    const byId = new Map();
    for (const feature of features) {
      const id = stationId(feature?.properties);
      if (!id) continue;
      // A reused identity is ambiguous even if one of its shapes is invalid
      // or hidden by a filter. Never choose one based on input order.
      byId.set(id, byId.has(id) ? null : feature);
    }

    const operating = [];
    const planning = [];
    for (const [id, feature] of byId) {
      if (!feature || feature.type !== "Feature" || feature.geometry?.type !== "Point"
        || !clean(feature.properties.station_name)) continue;
      const coords = normalizePoint(feature.geometry.coordinates);
      const props = feature.properties;
      if (!coords || !isVisible(props)) continue;
      const distance = measure(origin, coords);
      if (distance > radius) continue;
      (isOperating(props) ? operating : planning).push({ id, feature, distanceMeters: distance });
    }
    return {
      operating: operating.sort(compare).slice(0, MAX_PER_GROUP),
      planning: groupPlannedBenthanh(planning).sort(compare).slice(0, MAX_PER_GROUP),
    };
  }

  const walkingMetersPerMinute = 60; // 3.6 km/h, a fixed illustration, not the person's pace.
  function walkingReferenceMinutes(meters) {
    return Number.isFinite(meters) && meters >= 0
      ? Math.max(1, Math.ceil(meters / walkingMetersPerMinute)) : null;
  }

  return Object.freeze({ normalizePoint, distanceMeters, findNearby, walkingReferenceMinutes });
});
