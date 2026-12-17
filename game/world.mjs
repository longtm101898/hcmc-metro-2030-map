// An original, schematic board in unit-square coordinates, not a geographic basemap.
// Visible contours and tunnel accounting share the same Saigon River polygon.
const points = entries => Object.freeze(entries.map(point => Object.freeze(point)));
// The bulbous inner bank is the Thủ Thiêm peninsula. The far endpoints
// extend past the playable area, so resizing cannot expose flat river ends.
export const RIVER_PATH = points([
  ["M", .56, -.43],
  ["C", .56, -.17, .507, .03, .515, .19],
  ["C", .519, .289, .526, .333, .559, .387],
  ["C", .608, .459, .528, .516, .482, .565],
  ["C", .440, .604, .412, .662, .452, .713],
  ["C", .484, .753, .553, .777, .593, .854],
  ["C", .635, .932, .666, 1.134, .66, 1.47],
  ["C", .683, 1.44, .726, 1.45, .761, 1.47],
  ["C", .769, 1.164, .733, .957, .667, .821],
  ["C", .622, .735, .558, .713, .529, .687],
  ["C", .495, .655, .543, .604, .590, .553],
  ["C", .647, .495, .673, .443, .625, .368],
  ["C", .594, .32, .584, .281, .577, .193],
  ["C", .564, .02, .631, -.18, .633, -.43],
  ["Z"],
]);
export const CANAL_PATHS = Object.freeze([
  // Nhiêu Lộc–Thị Nghè, to the north of the city centre.
  points([
    ["M", -.16, .364],
    ["C", .009, .361, .116, .360, .197, .383],
    ["C", .258, .403, .309, .439, .361, .418],
    ["C", .409, .398, .450, .358, .513, .395],
    ["C", .541, .411, .562, .421, .604, .410],
    ["C", .585, .432, .538, .425, .507, .410],
    ["C", .449, .375, .415, .412, .368, .436],
    ["C", .312, .457, .255, .420, .192, .399],
    ["C", .115, .375, .008, .378, -.16, .383],
    ["Z"],
  ]),
  // Tàu Hủ–Bến Nghé, approaching the river below Bến Thành.
  points([
    ["M", -.19, .761],
    ["C", -.017, .756, .088, .717, .176, .727],
    ["C", .252, .74, .274, .699, .346, .696],
    ["C", .405, .692, .441, .677, .492, .68],
    ["C", .532, .68, .525, .703, .489, .700],
    ["C", .447, .694, .409, .710, .348, .714],
    ["C", .283, .718, .255, .758, .175, .746],
    ["C", .081, .733, -.012, .777, -.19, .782],
    ["Z"],
  ]),
]);

function sampledOutline(path) {
  const outline = [];
  let x, y;
  for (const [kind, a, b, c, d, e, f] of path) {
    if (kind === "M") { x = a; y = b; outline.push([x, y]); continue; }
    if (kind !== "C") continue;
    for (let i = 1; i <= 18; i++) {
      const t = i / 18, u = 1 - t;
      outline.push([
        u * u * u * x + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * e,
        u * u * u * y + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * f,
      ]);
    }
    x = e; y = f;
  }
  return points(outline);
}
export const RIVER = sampledOutline(RIVER_PATH);
export const CANALS = Object.freeze(CANAL_PATHS.map(sampledOutline));
export const CANAL = CANALS[0];
// Kept as an empty compatibility export; Thủ Thiêm is now the actual dry land
// within the meander and has no overlaid shape.
export const THU_THIEM = Object.freeze([]);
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
  { id: "m1", name: "M1", color: "#007AFF" },
  { id: "m2", name: "M2", color: "#FF3B30" },
  { id: "m3", name: "M3", color: "#FF9500" },
  { id: "m4", name: "M4", color: "#AF52DE" },
  { id: "m5", name: "M5", color: "#34C759" },
  { id: "m6", name: "M6", color: "#FF2D55" },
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
    if (pointInPolygon(a, RIVER) || CANALS.some(canal => pointInPolygon(a, canal))) errors.push(a.id + ":water");
    if (["diamond", "star"].includes(a.shape) && a.appears < 42) errors.push(a.id + ":time");
    for (let j = 0; j < i; j++) {
      const b = stations[j];
      if (a.id === b.id || Math.hypot(a.x - b.x, a.y - b.y) < MIN_STATION_SPACING) errors.push(a.id + ":" + b.id);
    }
  }
  return errors;
}
