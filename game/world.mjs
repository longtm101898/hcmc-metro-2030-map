// An original, schematic board in unit-square coordinates, not a geographic basemap.
// Visible contours and tunnel accounting share the same Saigon River polygon.
const points = entries => Object.freeze(entries.map(point => Object.freeze(point)));
export const RIVER = points([
  [.55, 0], [.51, .13], [.51, .23], [.54, .35], [.58, .43], [.54, .52],
  [.47, .60], [.45, .69], [.54, .77], [.60, .85], [.64, .94], [.67, 1],
  [.75, 1], [.72, .92], [.67, .82], [.61, .74], [.52, .68], [.54, .62],
  [.60, .55], [.65, .46], [.64, .40], [.60, .33], [.57, .22], [.58, .13], [.62, 0],
]);
export const CANAL = points([
  [.10, .39], [.17, .38], [.24, .42], [.32, .44], [.39, .40], [.46, .38], [.56, .41],
  [.56, .425], [.46, .397], [.39, .416], [.32, .456], [.24, .438], [.17, .397], [.10, .405],
]);
export const THU_THIEM = points([
  [.66, .47], [.73, .47], [.76, .58], [.68, .66], [.56, .68], [.57, .62], [.63, .54],
]);
export const MIN_STATION_SPACING = .125;
export const STAGE_BOUNDS = Object.freeze({
  2026: Object.freeze([.185, .055, .96, .76]),
  2030: Object.freeze([.035, .03, .995, .86]),
  2035: Object.freeze([.018, .018, .995, .92]),
  2045: Object.freeze([.008, .008, 1, 1]),
});

const station = (id, name, shortName, shape, x, y, appears, status = "operating") =>
  Object.freeze({ id, name, shortName, shape, x, y, appears, status });

export const STATIONS = Object.freeze([
  station("ben-thanh", "Bến Thành", "Bến Thành", "triangle", .32, .61, 0),
  station("thao-dien", "Thảo Điền", "Thảo Điền", "circle", .68, .30, 0),
  station("ben-xe-suoi-tien", "Suối Tiên", "Suối Tiên", "square", .90, .18, 0),
  station("ba-son", "Ba Son", "Ba Son", "circle", .43, .52, 16),
  station("tan-cang", "Tân Cảng", "Tân Cảng", "triangle", .46, .19, 31),
  station("tan-son-nhat", "Tân Sơn Nhất", "TSN", "diamond", .23, .24, 42, "schematic"),
  station("dai-hoc-quoc-gia", "Đại học Quốc gia", "ĐHQG", "square", .76, .08, 54),
  station("thu-thiem", "Thủ Thiêm", "Thủ Thiêm", "triangle", .70, .61, 67, "schematic"),
  station("tham-luong", "Tham Lương", "Tham Lương", "circle", .09, .24, 83, "schematic"),
  station("rach-chiec", "Rạch Chiếc", "Rạch Chiếc", "circle", .85, .45, 96),
  station("quan-7", "Quận 7", "Q.7", "star", .36, .80, 126, "schematic"),
  station("binh-thai", "Bình Thái", "Bình Thái", "square", .89, .68, 148),
  station("can-gio", "Cần Giờ", "Cần Giờ", "star", .83, .93, 210, "schematic"),
]);
export const LINE_STYLES = Object.freeze([
  { id: "m1", name: "M1", color: "#0079b8" },
  { id: "m2", name: "M2", color: "#2e7d32" },
  { id: "m3", name: "M3", color: "#00897b" },
  { id: "m4", name: "M4", color: "#8e24aa" },
  { id: "m5", name: "M5", color: "#fb8c00" },
  { id: "m6", name: "M6", color: "#f9a825" },
].map(style => Object.freeze(style)));

export function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > point.y) !== (yj > point.y) &&
        point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const cross = (ax, ay, bx, by) => ax * by - ay * bx;

// Count positive-length wet portions; a tangent or mere touch at a bank is free.
export function riverCrossings(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (!dx && !dy) return 0;
  const cuts = [0, 1];
  for (let i = 0; i < RIVER.length; i++) {
    const [ax, ay] = RIVER[i];
    const [bx, by] = RIVER[(i + 1) % RIVER.length];
    const ux = bx - ax, uy = by - ay;
    const divisor = cross(dx, dy, ux, uy);
    if (Math.abs(divisor) < 1e-10) continue;
    const t = cross(ax - from.x, ay - from.y, ux, uy) / divisor;
    const u = cross(ax - from.x, ay - from.y, dx, dy) / divisor;
    if (t > 0 && t < 1 && u >= -1e-10 && u <= 1 + 1e-10) cuts.push(t);
  }
  cuts.sort((a, b) => a - b);
  let count = 0, wasWet = false;
  for (let i = 1; i < cuts.length; i++) {
    if (cuts[i] - cuts[i - 1] < 1e-9) continue;
    const t = (cuts[i] + cuts[i - 1]) / 2;
    const wet = pointInPolygon({ x: from.x + dx * t, y: from.y + dy * t }, RIVER);
    if (wet && !wasWet) count++;
    wasWet = wet;
  }
  return count;
}

export function validateWorld(stations = STATIONS) {
  const errors = [];
  for (let i = 0; i < stations.length; i++) {
    const a = stations[i];
    if (![a.x, a.y].every(Number.isFinite) || a.x < .055 || a.x > .945 || a.y < .055 || a.y > .945) errors.push(a.id + ":bounds");
    if (pointInPolygon(a, RIVER) || pointInPolygon(a, CANAL)) errors.push(a.id + ":water");
    if (["diamond", "star"].includes(a.shape) && a.appears < 42) errors.push(a.id + ":time");
    for (let j = 0; j < i; j++) {
      const b = stations[j];
      if (a.id === b.id || Math.hypot(a.x - b.x, a.y - b.y) < MIN_STATION_SPACING) errors.push(a.id + ":" + b.id);
    }
  }
  return errors;
}
