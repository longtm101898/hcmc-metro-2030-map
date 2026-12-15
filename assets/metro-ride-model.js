/* Static, side-effect-free model for the four-stop Metro 1 illustration. */
(function exposeMetroRideModel(factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else if (typeof window === "object") window.MetroRideModel = api;
})(() => {
  "use strict";

  const STOPS = Object.freeze([
    Object.freeze({ code: "L101", name: "Bến Thành", level: "underground" }),
    Object.freeze({ code: "L102", name: "Nhà hát Thành phố", level: "underground" }),
    Object.freeze({ code: "L103", name: "Ba Son", level: "underground" }),
    Object.freeze({ code: "L104", name: "Văn Thánh", level: "elevated" }),
  ]);
  const STOP_INDEX = new Map(STOPS.map(({ code }, i) => [code, i]));
  const PROJECT_CODE = "H.1a";
  const LAST = STOPS.length - 1;
  const SEGMENT_MS = 4000;
  const ILLUSTRATED_PAUSE_MS = 700;
  // One nanosecond of tolerance keeps exact stops deterministic after
  // dozens of subpixel animation ticks, without visible motion changes.
  const CLOCK_EPSILON_MS = 1e-6;
  const SEAM_LIMIT_METERS = 5;
  const SNAP_LIMIT_METERS = 200;
  const MIN_STATION_SEPARATION_METERS = 40;
  const METERS_PER_LAT_DEGREE = 111195;
  const METERS_PER_LNG_DEGREE = METERS_PER_LAT_DEGREE * Math.cos(10.8 * Math.PI / 180);
  const clamp = (x, lower, upper) => Math.min(upper, Math.max(lower, x));

  function coordinate(raw) {
    if (!Array.isArray(raw) || raw.length < 2) return null;
    const [lng, lat] = raw;
    return Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90
      ? [lng, lat]
      : null;
  }

  function planarDelta(from, to) {
    return [(to[0] - from[0]) * METERS_PER_LNG_DEGREE, (to[1] - from[1]) * METERS_PER_LAT_DEGREE];
  }

  function distance(a, b) { return Math.hypot(...planarDelta(a, b)); }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function toLatLng([lng, lat]) { return [lat, lng]; }

  function unavailable(reason) { return { stops: STOPS, hasMapPath: false, path: [], reason }; }

  function indexParts(parts) {
    let along = 0;
    return parts.flatMap((part, partIndex) => part.slice(1).flatMap((to, i) => {
      const from = part[i];
      const meters = distance(from, to);
      if (meters === 0) return [];
      const segment = { from, to, partIndex, start: along, end: along + meters };
      along += meters;
      return [segment];
    }));
  }

  function nearestAlong(segments, pin) {
    let nearest = null;
    for (const segment of segments) {
      const { from, to, start, end } = segment;
      const [dx, dy] = planarDelta(from, to);
      const [px, py] = planarDelta(from, pin);
      const t = clamp((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1);
      const offset = distance(pin, mix(from, to, t));
      if (!nearest || offset < nearest.offset) nearest = { offset, along: start + (end - start) * t };
    }
    return nearest;
  }

  function sample(segment, along) {
    return mix(segment.from, segment.to, clamp((along - segment.start) / (segment.end - segment.start), 0, 1));
  }

  function trimSegments(segments, start, end) {
    let length = 0;
    return segments.flatMap((segment) => {
      const left = Math.max(start, segment.start);
      const right = Math.min(end, segment.end);
      if (left >= right) return [];
      const from = sample(segment, left);
      const to = sample(segment, right);
      const entry = { from, to, partIndex: segment.partIndex, start: length, end: length + right - left };
      length = entry.end;
      return [entry];
    });
  }

  function asLeafletParts(segments) {
    let lastPart = -1;
    const path = [];
    for (const { from, to, partIndex } of segments) {
      if (lastPart !== partIndex) path.push([toLatLng(from)]);
      path.at(-1).push(toLatLng(to));
      lastPart = partIndex;
    }
    return path;
  }

  function routeFromFeatures(input) {
    const features = Array.isArray(input) ? input : input?.features;
    if (!Array.isArray(features)) return unavailable("features");
    const operating = features.filter((feature) => feature?.properties?.project_code === PROJECT_CODE);
    const lines = operating.filter((feature) => ["LineString", "MultiLineString"].includes(feature.geometry?.type));
    if (lines.length !== 1) return unavailable("line");
    const geometry = lines[0].geometry;
    const coordinates = geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates;
    if (!Array.isArray(coordinates) || !coordinates.length) return unavailable("line");
    const parts = coordinates.map((part) => Array.isArray(part) ? part.map(coordinate) : []);
    if (parts.some((part) => part.length < 2 || part.some((point) => point == null))) return unavailable("coordinates");
    for (let i = 1; i < parts.length; i++) {
      if (distance(parts[i - 1].at(-1), parts[i][0]) > SEAM_LIMIT_METERS) return unavailable("line-gap");
    }

    const pins = [];
    for (const { code } of STOPS) {
      const matches = operating.filter((feature) => feature.properties.station_code === code && feature.geometry?.type === "Point");
      const pin = matches.length === 1 ? coordinate(matches[0].geometry.coordinates) : null;
      if (!pin) return unavailable("station");
      pins.push(pin);
    }

    let segments = indexParts(parts);
    if (!segments.length) return unavailable("line");
    let snaps = pins.map((pin) => nearestAlong(segments, pin));
    if (snaps.some(({ offset }) => offset > SNAP_LIMIT_METERS)) return unavailable("station-offset");
    // GeoJSON order is not used as passenger direction. Reverse the entire
    // chain if all four validated station projections run the other way.
    if (snaps[0].along > snaps.at(-1).along) {
      segments = indexParts(parts.slice().reverse().map((part) => part.slice().reverse()));
      snaps = pins.map((pin) => nearestAlong(segments, pin));
    }
    if (snaps.slice(1).some(({ along }, i) => along - snaps[i].along < MIN_STATION_SEPARATION_METERS)) {
      return unavailable("station-order");
    }

    const origin = snaps[0].along;
    const clipped = trimSegments(segments, origin, snaps.at(-1).along);
    if (!clipped.length) return unavailable("line");
    return {
      stops: STOPS,
      hasMapPath: true,
      path: asLeafletParts(clipped),
      // Distances only drive interpolation. Never surface them as measured
      // passenger distance, speed, or time; this is reference geometry.
      _segments: clipped,
      _stationAlong: snaps.map(({ along }) => along - origin),
    };
  }

  function createRideState(startCode = STOPS[0].code) {
    return { position: STOP_INDEX.get(startCode) ?? 0, playing: false, speed: 1, dwellMs: 0 };
  }

  function advance(state, elapsedMs) {
    if (!state.playing || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return state;
    let remainingMs = elapsedMs * state.speed;
    let position = state.position;
    let dwellMs = state.dwellMs;
    while (remainingMs > CLOCK_EPSILON_MS && position < LAST) {
      if (dwellMs > 0) {
        const used = Math.min(remainingMs, dwellMs);
        dwellMs -= used;
        remainingMs -= used;
        if (dwellMs <= CLOCK_EPSILON_MS) dwellMs = 0;
        if (remainingMs <= CLOCK_EPSILON_MS) break;
      }
      const next = Math.floor(position) + 1;
      const untilNext = (next - position) * SEGMENT_MS;
      if (untilNext - remainingMs > CLOCK_EPSILON_MS) {
        position = Math.min(next, position + remainingMs / SEGMENT_MS);
        remainingMs = 0;
      } else {
        position = next;
        remainingMs = Math.max(0, remainingMs - untilNext);
        dwellMs = position === LAST ? 0 : ILLUSTRATED_PAUSE_MS;
      }
    }
    return { ...state, position, playing: position < LAST, dwellMs };
  }

  function reduceRide(state, action) {
    switch (action?.type) {
      case "play":
        return state.playing ? state : { ...state, position: state.position === LAST ? 0 : state.position, playing: true };
      case "pause":
        return state.playing ? { ...state, playing: false } : state;
      case "restart":
        return { ...state, position: 0, playing: false, dwellMs: 0 };
      case "seek": {
        const position = STOP_INDEX.get(action.code);
        return position == null ? state : { ...state, position, playing: false, dwellMs: 0 };
      }
      case "step": {
        const { delta } = action;
        if (delta !== -1 && delta !== 1) return state;
        const anchor = delta === 1 ? Math.floor(state.position) : Math.ceil(state.position);
        return { ...state, position: clamp(anchor + delta, 0, LAST), playing: false, dwellMs: 0 };
      }
      case "speed":
        return action.value === 1 || action.value === 2 ? { ...state, speed: action.value } : state;
      case "tick":
        return advance(state, action.elapsedMs);
      default:
        return state;
    }
  }

  function rideFrame(route, state) {
    const stationIndex = Math.floor(state.position);
    const nextIndex = Math.min(LAST, stationIndex + 1);
    const t = state.position - stationIndex;
    const fromCode = STOPS[stationIndex].code;
    const nextStationCode = stationIndex === LAST ? null : STOPS[nextIndex].code;
    let latLng = null;
    if (route?.hasMapPath) {
      const a = route._stationAlong[stationIndex];
      const b = route._stationAlong[nextIndex];
      const along = a + (b - a) * t;
      const segment = route._segments.find(({ end }) => along <= end) || route._segments.at(-1);
      latLng = toLatLng(sample(segment, along));
    }
    return {
      fromCode, toCode: nextStationCode, t,
      atStationCode: t === 0 ? fromCode : null,
      nextStationCode,
      progress: state.position / LAST,
      latLng,
      playing: state.playing,
      speed: state.speed,
      ended: stationIndex === LAST,
    };
  }

  return Object.freeze({ STOPS, routeFromFeatures, createRideState, reduceRide, rideFrame });
});
