const stageOrder = ["2030", "2035", "2045", "reference"];
const stageLabels = {
  "2030": "2030",
  "2035": "2035",
  "2045": "2045",
  reference: "Tham khảo",
};

const timelineStages = Object.freeze({
  "2030": Object.freeze(["2030"]),
  "2035": Object.freeze(["2030", "2035"]),
  "2045": Object.freeze(["2030", "2035", "2045"]),
});
const timelineCaptions = {
  current: ["Hiện tại: chỉ tuyến đang vận hành.", "Now: operating routes only."],
  "2030": ["Mốc 2030: lớp 2030.", "2030: the 2030 layer."],
  "2035": ["Mốc 2035: cộng dồn lớp 2030 và 2035.", "2035: the 2030 and 2035 layers."],
  "2045": ["Mốc 2045: cộng dồn lớp 2030, 2035 và 2045.", "2045: the 2030, 2035 and 2045 layers."],
  custom: ["Tùy chọn: theo các lớp đang bật.", "Custom: based on enabled layers."],
};

// Sourced status snapshot (see “Status and station evidence” in README).
const AUDITED_PROJECT_STATUS = new Map([
  ["H.1a", "Đang vận hành"],
  ["H.2a1", "Đang thi công"],
  ["H.2a2", "Đã khởi công"],
  ["H.12", "Đang thi công"],
  ["H.2b", "Đang chuẩn bị"],
  ["B.1", "Đang chuẩn bị"],
  ["B.2", "Đang chuẩn bị"],
  ["H.6a", "Đang chuẩn bị"],
  ["TT.LT", "Đang chuẩn bị"],
]);

const ROUTE_PROGRESS = new Map([
  ["Đang vận hành", "operating"],
  ["Đang thi công", "construction"],
  ["Đã khởi công", "started"],
  ["Đang chuẩn bị", "preparation"],
]);
const progressKeys = [...ROUTE_PROGRESS.values()];

const CAN_GIO_PROJECT = "H.12";
const CAN_GIO_PHASE_ONE = "Giai đoạn 1: ga Bến Thành và ga Cần Giờ.";
const CAN_GIO_TRANSFER = "Dự kiến kết nối Metro số 1 tại Bến Thành.";

function projectStatus(projectCode, stage) {
  if (stage === "reference") return "Lớp tham khảo";
  return AUDITED_PROJECT_STATUS.get(projectCode) ?? "Chưa xác minh vận hành";
}

const state = {
  stages: { "2030": true, "2035": false, "2045": false, reference: false },
  projects: {},
  progress: new Set(),
  showStations: true,
  autoFit: true,
  searchQuery: "",
  focusProject: null,
  mode: "planning",
  basemap: "gray",
};

const mapZoomLimits = { minZoom: 0, maxZoom: 20 };
const DOWNTOWN_BOUNDS = [[10.7672, 106.692], [10.7874, 106.7138]];
let map;
let StationMarker;
const stationMarkerDensity = new WeakMap();
const plannedInterchangeRings = new WeakMap();
const BENTHANH_INTERCHANGE_COLOR = "#0f766e";
const BENTHANH_INTERCHANGE_LABEL = "Trung chuyển dự kiến";
const BENTHANH_INTERCHANGE_SOURCE = "https://tphcm.chinhphu.vn/thong-nhat-lam-tuyen-metro-so-2-bang-von-ngan-sach-thanh-pho-101241126110803596.htm";
let benthanhInterchange = [];
const fittedStationPopups = new WeakSet();
const markerStationPopups = new WeakSet();
const minStationMarkerZoom = 11;
let lineCasingLayer;
let lineLayer;
let stationLayer;
let stationLabelLayer;
const routePopupRecords = new WeakMap();
const routeLayers = [];
let routeHover = null, routeDisclosure = null, routePopup = null;
let routeBadge, styledRoutePreview;
let routePreviewQueued = false;
let routePointerQueued = false, pendingRoutePointer = null;
const routeHoverTolerance = 8;
const routeTouchTolerance = 14;
const defaultBasemap = "gray";
const basemapIds = ["gray", "streets", "satellite", "none"];
let basemapPresets;
let activeBasemap = null;
let nearbyTool = null;
let addressTool = null;
let landmarkArt = null;
let journeyTool = null;
let routeFocusCamera = null;

function setupMap() {
  map = L.map("map", {
    ...mapZoomLimits,
    zoomControl: false,
    preferCanvas: true,
    zoomAnimation: !prefersReducedMotion(),
  });
  const FreeViewportZoom = L.Control.Zoom.extend({
    _zoomIn(event) { if (!this._disabled) changeButtonZoom(1, event); },
    _zoomOut(event) { if (!this._disabled) changeButtonZoom(-1, event); },
  });
  new FreeViewportZoom({ position: "bottomright" }).addTo(map);
  L.control.scale({ position: "bottomright", imperial: false }).addTo(map);
  routeBadge = document.createElement("div");
  routeBadge.className = "map-route-inspection";
  routeBadge.setAttribute("aria-hidden", "true");
  routeBadge.hidden = true;
  map.getContainer().append(routeBadge);
  setupBasemapControl();
  lineCasingLayer = L.layerGroup().addTo(map);
  lineLayer = L.layerGroup().addTo(map);
  // Register after the line renderer so overlapping markers win Canvas hits
  // even during Leaflet's first load. The overview detaches this group.
  stationLayer = L.layerGroup().addTo(map);
  stationLabelLayer = L.layerGroup().addTo(map);
  StationMarker = L.CircleMarker.extend({
    // Leaflet 1.9.4 Canvas hit testing uses radius + click tolerance. Only
    // shrink the painted dot at overview zooms, not its existing hit area.
    _clickTolerance() {
      const info = stationMarkerDensity.get(this);
      return L.CircleMarker.prototype._clickTolerance.call(this)
        + (info ? Math.max(0, info.baseRadius - this.getRadius()) : 0);
    },
  });
  map.on("zoomend", syncStationMarkerLayer);
  map.on("zoomend popupopen popupclose", refreshStationMarkerSizes);
}

function loadBasemapPresets() {
  let config;
  try {
    config = JSON.parse(document.getElementById("metro-basemap-config").textContent);
  } catch { /* The provider registry still offers its default presets. */ }
  return window.metroBasemapPresets?.create({ mapZoomLimits, config });
}

function setupBasemapControl() {
  try {
    basemapPresets = loadBasemapPresets();
  } catch { /* A missing optional registry must not block rail overlays. */ }
  if (!basemapPresets) {
    basemapPresets = { none: { id: "none", label: "Không nền", available: true, layers: [] } };
  }
  const attribution = window.metroBasemapPresets?.overlayAttribution ??
    '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>';
  map.attributionControl.addAttribution(attribution);
  const switcher = document.getElementById("basemapSwitcher");
  const toggle = document.getElementById("basemapToggle");
  for (const input of switcher.querySelectorAll('input[name="basemap"]')) {
    input.disabled = !basemapPresets[input.value]?.available;
  }
  document.getElementById("basemapSatelliteOption").hidden = !basemapPresets.satellite?.available;
  const availableOption = 'input[name="basemap"]:enabled';
  const close = () => {
    switcher.open = false;
    toggle.focus({ preventScroll: true });
  };
  switcher.addEventListener("change", (event) => {
    // Native arrow navigation updates the selection, but leaves the options open.
    if (event.target.matches(`${availableOption}:checked`)) chooseBasemap(event.target.value);
  });
  let navigatingByArrow = false;
  switcher.addEventListener("click", (event) => {
    // Browsers can synthesize a click during arrow navigation as well as on
    // activation. A user reselecting the checked radio has no change event.
    if (!navigatingByArrow && event.target.matches(availableOption)) {
      chooseBasemap(event.target.value);
      close();
    }
  });
  switcher.addEventListener("keydown", (event) => {
    if (!switcher.open) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      event.preventDefault();
      close();
    } else if (event.target.matches(availableOption)) {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
        navigatingByArrow = true;
        setTimeout(() => { navigatingByArrow = false; }, 0);
      } else if (["Enter", " "].includes(event.key)) {
        event.preventDefault();
        chooseBasemap(event.target.value);
        close();
      }
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (!switcher.contains(event.target)) switcher.open = false;
  });
  document.addEventListener("focusin", (event) => {
    if (!switcher.contains(event.target)) switcher.open = false;
  });
  document.getElementById("retryBasemap").addEventListener("click", retryBasemap);
  for (const [id, preset] of [["useGrayBasemap", "gray"], ["hideBasemap", "none"]]) {
    document.getElementById(id).addEventListener("click", () => {
      chooseBasemap(preset);
      toggle.focus({ preventScroll: true });
    });
  }
}

function basemapId(value) {
  if (basemapIds.includes(value) && basemapPresets[value]?.available) return value;
  return basemapPresets.gray ? defaultBasemap : "none";
}

function chooseBasemap(value) {
  const preset = basemapId(value);
  if (preset === state.basemap || !urlStateReady) return;
  // Commit the outgoing map view before creating one browser-history entry per choice.
  syncUrlState();
  mountBasemap(preset, { announce: true });
  syncUrlState({ push: true });
}

function unmountBasemap() {
  const former = activeBasemap;
  activeBasemap = null; // Ignore any late events from the outgoing provider.
  if (former) {
    map.removeLayer(former.group);
    for (const layer of former.layers) layer.off();
  }
}

function mountBasemap(value, { announce = false } = {}) {
  const id = basemapId(value);
  state.basemap = id;
  if (activeBasemap?.id === id) return;
  unmountBasemap();
  const context = { id, layers: [], status: new Map() };
  activeBasemap = context;
  const preset = basemapPresets[id];
  for (const { url, maxNativeZoom, attribution } of preset.layers) {
    const layer = L.tileLayer(url, { ...mapZoomLimits, maxNativeZoom, attribution });
    const status = { failed: false, errors: 0, successes: 0 };
    context.layers.push(layer);
    context.status.set(layer, status);
    layer.on("loading", () => {
      if (context !== activeBasemap) return;
      status.errors = 0;
      status.successes = 0;
      syncBasemapNotice();
    });
    layer.on("tileerror", () => {
      if (context !== activeBasemap) return;
      status.errors += 1;
      status.failed = true;
      syncBasemapNotice();
    });
    layer.on("tileload", () => {
      if (context === activeBasemap) status.successes += 1;
    });
    layer.on("load", () => {
      if (context !== activeBasemap) return;
      if (status.successes > 0 && status.errors === 0) status.failed = false;
      syncBasemapNotice();
    });
  }
  context.group = L.layerGroup(context.layers).addTo(map);
  document.getElementById("basemapToggle").setAttribute("aria-label", `Bản đồ nền: ${preset.label}`);
  document.getElementById("basemapToggleLabel").textContent = preset.label;
  for (const input of document.querySelectorAll('#basemapSwitcher input[name="basemap"]')) {
    input.checked = input.value === id;
  }
  if (announce) document.getElementById("basemapStatus").textContent = `Bản đồ nền: ${preset.label}.`;
  syncBasemapNotice();
}

function syncBasemapNotice() {
  const notice = document.getElementById("basemapNotice");
  const button = document.getElementById("retryBasemap");
  const unavailable = !basemapPresets.gray;
  const failed = activeBasemap && [...activeBasemap.status.values()].some((status) => status.failed);
  if (!failed && document.activeElement === button) map.getContainer().focus({ preventScroll: true });
  notice.hidden = !failed && !unavailable;
  button.hidden = unavailable;
  document.getElementById("useGrayBasemap").hidden = unavailable || state.basemap === defaultBasemap;
  document.getElementById("hideBasemap").hidden = unavailable;
  document.querySelector(".basemap-recovery").hidden = unavailable;
  const busy = activeBasemap?.layers.some((layer) => layer.isLoading());
  const message = unavailable ? "Không tải được phần chọn nền. Vẫn có thể xem các tuyến metro." :
    !failed ? "" : busy ? "Đang tải nền bản đồ…" :
      `Không tải được nền ${basemapPresets[state.basemap].label.toLocaleLowerCase("vi")}. Vẫn xem được các tuyến metro.`;
  const status = document.getElementById("basemapMessage");
  if (status.textContent !== message) status.textContent = message;
}

function retryBasemap() {
  if (!Number.isFinite(map.getZoom()) || !activeBasemap) return;
  for (const [layer, status] of activeBasemap.status) if (status.failed) layer.redraw();
  syncBasemapNotice();
}

let linesData;
let stationsData;
let projects = [];
const projectIndex = new Map();
const stationSearchCache = new WeakMap();
const projectSearchCache = new WeakMap();
const HURC_URL = "https://hurc.metrohcm.ttgt.vn/";
const MAUR_STATION_CODES_URL = "https://tphcm.chinhphu.vn/chuan-bi-khoi-cong-them-3-tuyen-metro-dai-gan-91-km-101261002170840728.htm";
const METRO_2_DOCUMENT_CODES = new Map([
  ["tao dan", "ST02"],
  ["pham van hai", "ST06"],
  ["bay hien", "ST07"],
  ["pham van bach", "ST10"],
]);
const METRO_1_SEARCH_ALIASES = new Map([
  // Operator shorthand and English landmarks, not replacements for display names.
  ["L101", ["Ben Thanh Market", "Chợ Bến Thành"]],
  ["L102", ["Opera House", "Saigon Opera House"]],
  ["L104", ["Ga Văn Thánh"]],
  ["L113", ["Suoi Tien Theme Park", "Công viên văn hóa Suối Tiên"]],
  ["L114", ["Ga Suối Tiên"]],
]);
const ROUTE_SEARCH_ALIASES = new Map([
  ["H.2b", ["Khu đô thị Tây Bắc"]],
  ["H.6a", ["Sân bay Tân Sơn Nhất", "Tan Son Nhat Airport"]],
  ["TT.LT", ["Sân bay Long Thành", "Long Thanh Airport"]],
  ["H.12", ["Bến Thành Cần Giờ", "Ga Cần Giờ"]],
]);
// Keep source names and aliases intact for search; use official project names in the UI.
const RAILWAY_PROJECT_NAMES = new Map([
  ["H.12", "Tuyến đường sắt Bến Thành–Cần Giờ"],
  ["TT.LT", "Tuyến đường sắt Thủ Thiêm–Long Thành"],
]);

function projectDisplayName(code, fallback) {
  return RAILWAY_PROJECT_NAMES.get(code) || fallback || code;
}

const PROGRESS_SOURCE_LABELS = new Map([
  ["H.12", "Tuổi Trẻ"],
]);

const fmtKm = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

const NETWORK_BUNDLE_URL = window.METRO_NETWORK_BUNDLE_URL || "./data/metro-network-bundle.geojson";

let useSmartInitialFit = true;
let activeSearchResults = [];
let activeSearchIndex = 0;
let activeDestination = null;
let ambiguousDestinationSearch = false;
let initialUrlView = null;
let urlStateReady = false;
let urlSyncTimer = null;
let renderedHash = "";
let activePopup = null;
const stationPopupKeys = new WeakMap();
const shareableStations = new Map();
let favoritesTool = null;
let focusSequence = 0;

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function stationDisplayName(props) {
  return props.station_name || `${props.project_code} · ${props.station_category || "Ga"}`;
}

function stationLabelText(props, { detailed = true } = {}) {
  return props.station_name
    ? `${detailed && props.station_code ? `${props.station_code} · ` : ""}${props.station_name}`
    : stationDisplayName(props);
}

function lengthLabel(props, includeGeometry = false) {
  if (props?.project_code === "H.6-TURN") return "≈447 m";
  if (props?.length_km_source) return fmtKm.format(props.length_km_source) + " km";
  if (props?.geometry_length_km && (includeGeometry || props.project_code === "H.6-REF")) {
    return "≈" + fmtKm.format(props.geometry_length_km) + " km";
  }
  return "";
}

function geometryToLatLngs(geometry) {
  const convertLine = (line) => line.map(([lon, lat]) => [lat, lon]);
  if (geometry.type === "LineString") return convertLine(geometry.coordinates);
  if (geometry.type === "MultiLineString") return geometry.coordinates.map(convertLine);
  return [];
}

function progressAllows(code, stage) {
  if (stage === "reference") return !state.progress.size;
  return !state.progress.size || state.progress.has(ROUTE_PROGRESS.get(AUDITED_PROJECT_STATUS.get(code)));
}

function visibleWithoutProgress(props) {
  const scopeVisible = state.mode === "service"
    ? projectStatus(props.project_code, props.stage) === "Đang vận hành"
    : state.stages[props.stage];
  return Boolean(scopeVisible && state.projects[props.project_code] !== false);
}

function featureVisible(props) {
  return visibleWithoutProgress(props) && progressAllows(props.project_code, props.stage);
}

function benthanhInterchangeActive() {
  return state.mode === "planning" && state.showStations && benthanhInterchange.length === 2 &&
    benthanhInterchange.every(({ properties }) => featureVisible(properties));
}

function isBenthanhInterchangeMember(feature) {
  return benthanhInterchange.includes(feature);
}

function plannedBenthanhNote() {
  return `<p class="popup-note" data-planned-interchange-note><strong>${BENTHANH_INTERCHANGE_LABEL}:</strong>
    Metro số 1 ↔ Metro số 2 (Bến Thành–Tham Lương). Hiện chưa thể đổi tàu giữa hai tuyến tại đây.
    <a href="${BENTHANH_INTERCHANGE_SOURCE}" target="_blank" rel="noreferrer">Nguồn kế hoạch</a>.</p>`;
}

function syncPlannedInterchangeLegend() {
  const active = benthanhInterchangeActive();
  document.getElementById("plannedInterchangeLegend").hidden = !active || !(map.getZoom() >= minStationMarkerZoom);
  for (const element of document.querySelectorAll("[data-planned-interchange-result]")) element.hidden = !active;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isMobileLayout() {
  return window.matchMedia("(max-width: 760px)").matches;
}

function popupPadding(station = false) {
  const { paddingTopLeft, paddingBottomRight } = fitPadding();
  if (station && isMobileLayout()) {
    const view = map.getContainer().getBoundingClientRect();
    // Toolbar and collapsed sheet occupy opposite edges; a bottom dock
    // must never become the top inset for a station or route popup.
    for (const id of ["basemapToggle", "panelToggle"]) {
      const control = document.getElementById(id);
      const rect = control?.getBoundingClientRect();
      if (!rect?.width || !rect.height || getComputedStyle(control).visibility === "hidden") continue;
      if (rect.top < view.top + view.height / 2) {
        paddingTopLeft[1] = Math.max(paddingTopLeft[1], Math.ceil(rect.bottom - view.top + 4));
      } else {
        paddingBottomRight[1] = Math.max(paddingBottomRight[1], Math.ceil(view.bottom - rect.top + 4));
      }
    }
  }
  return { paddingTopLeft, paddingBottomRight };
}

function popupOptions(station = false) {
  const { paddingTopLeft, paddingBottomRight } = popupPadding(station);
  const size = map.getSize();
  const maxWidth = Math.max(90, Math.min(340, size.x - paddingTopLeft[0] - paddingBottomRight[0] - 40));
  const maxHeight = Math.max(52, Math.min(420, size.y - paddingTopLeft[1] - paddingBottomRight[1] - 52));
  return {
    maxWidth,
    minWidth: Math.min(230, maxWidth),
    maxHeight,
    autoPanPaddingTopLeft: L.point(...paddingTopLeft),
    autoPanPaddingBottomRight: L.point(...paddingBottomRight),
  };
}

function stationPopupNeedsFit(popup) {
  return fittedStationPopups.has(popup) || (isMobileLayout() && markerStationPopups.has(popup));
}

function refreshPopupOptions(popup) {
  if (!popup) return;
  const station = fittedStationPopups.has(popup) || markerStationPopups.has(popup);
  const route = routePopupRecords.has(popup);
  Object.assign(popup.options, route ? routePopupOptions() : popupOptions(station));
  if (markerStationPopups.has(popup)) popup.options.autoPan = !isMobileLayout();
  const element = popup.getElement();
  const content = (station || route) && element?.querySelector(route ? ".route-popup-details" : ".leaflet-popup-content");
  const scroll = content?.scrollTop;
  if (route && element) {
    const { top, bottom } = routeSafeBox();
    element.style.setProperty("--route-popup-height", `${Math.max(90, Math.min(420, bottom - top - 52))}px`);
  }
  popup.update();
  if (stationPopupNeedsFit(popup)) keepStationPopupVisible(popup);
  if (route) keepRoutePopupVisible(popup);
  if (content) content.scrollTop = scroll;
}

function lineStroke(props) {
  const muted = props.stage === "2045" || props.stage === "reference";
  return {
    color: muted ? "#56616d" : props.color || "#607d8b",
    dashArray: props.line_role === "depot_connection" ? "5 7" :
      props.stage === "2030" ? null : props.stage === "reference" ? "3 8" : props.stage === "2045" ? "6 6" : "9 7",
  };
}

function strokeSwatch(props) {
  const { color, dashArray } = lineStroke(props);
  return { color, pattern: dashArray ? (props.stage === "reference" ? " dotted" : " dashed") : "" };
}

function lineStyle(props, casing = false) {
  const active = props.stage === "2030";
  const focused = !state.focusProject || props.project_code === state.focusProject;
  const emphasized = state.focusProject === props.project_code;
  const weight = (active ? 5 : 4) + (emphasized ? 1.2 : 0);
  const depotConnection = props.line_role === "depot_connection";
  const baseOpacity = depotConnection ? 0.62 : props.stage === "reference" ? 0.55 : 0.9;
  const stroke = lineStroke(props);
  return {
    color: casing ? "rgba(255,255,255,.86)" : stroke.color,
    weight: casing ? weight + 4 : depotConnection ? Math.max(2, weight - 1.5) : focused ? weight : Math.max(2, weight - 1.2),
    opacity: casing ? (focused ? 0.78 : 0.14) : focused ? baseOpacity : 0.16,
    dashArray: casing ? null : stroke.dashArray,
    lineCap: "round",
    lineJoin: "round",
    interactive: !casing,
  };
}

function routeInspectionBlocked() {
  return document.body.classList.contains("nearby-picking") ||
    Boolean(document.getElementById("line1Guide")?.open);
}

function routeSafeBox() {
  const view = map.getContainer().getBoundingClientRect();
  const { paddingTopLeft: [left, top], paddingBottomRight: [right, bottom] } = popupPadding(true);
  const topBand = Math.min(view.height * .45, 128);
  let safeTop = top;
  for (const id of ["basemapToggle", "fitAllNetwork", "line1GuideOpen", "panelToggle"]) {
    const control = document.getElementById(id);
    const rect = control?.getBoundingClientRect();
    if (!rect?.width || !rect.height || rect.top > view.top + topBand ||
        getComputedStyle(control).visibility === "hidden") continue;
    safeTop = Math.max(safeTop, Math.ceil(rect.bottom - view.top + 5));
  }
  return { left, top: safeTop, right: view.width - right, bottom: view.height - bottom };
}

function routePopupOptions() {
  return {
    ...popupOptions(true),
    // The route's scrollable details leave its action outside the scrollport.
    maxHeight: null,
    autoPan: false,
    className: "map-route-popup",
  };
}

function keepRoutePopupVisible(popup) {
  const record = routePopupRecords.get(popup);
  const element = popup.getElement();
  if (!record?.origin || !element) return;
  const view = map.getContainer().getBoundingClientRect();
  const box = routeSafeBox();
  popup.setLatLng(record.origin);
  element.classList.remove("map-route-popup--relocated");
  const rect = element.getBoundingClientRect();
  const dx = Math.max(view.left + box.left - rect.left, Math.min(0, view.left + box.right - rect.right));
  const dy = Math.max(view.top + box.top - rect.top, Math.min(0, view.top + box.bottom - rect.bottom));
  // Keep the existing Leaflet popup, but do not move the camera to make room.
  // A relocated card has no arrow, which would otherwise point at the wrong place.
  if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
    const point = map.latLngToContainerPoint(record.origin).add([dx, dy]);
    popup.setLatLng(map.containerPointToLatLng(point));
    element.classList.add("map-route-popup--relocated");
  }
}

function routeBadgePoint(code) {
  const view = routeSafeBox();
  if (view.right <= view.left || view.bottom <= view.top) return null;
  const center = L.point((view.left + view.right) / 2, (view.top + view.bottom) / 2);
  let best = null;
  function walk(points) {
    if (Array.isArray(points[0])) {
      points.forEach(walk);
      return;
    }
    for (let index = 1; index < points.length; index++) {
      const point = map.latLngToContainerPoint(points[index - 1])
        .add(map.latLngToContainerPoint(points[index])).divideBy(2);
      if (point.x <= view.left || point.x >= view.right || point.y <= view.top || point.y >= view.bottom) continue;
      const distance = point.distanceTo(center);
      if (!best || distance < best.distance) best = { point, distance };
    }
  }
  for (const { props, layer } of routeLayers) {
    if (props.project_code === code && props.line_role !== "depot_connection") walk(layer.getLatLngs());
  }
  return best?.point ?? null;
}

function placeRouteBadge(preview) {
  if (!preview) {
    routeBadge.hidden = true;
    return;
  }
  const { props, point } = preview;
  const anchor = point ? map.latLngToContainerPoint(point) : routeBadgePoint(props.project_code);
  const safe = routeSafeBox();
  if (!anchor || safe.right - safe.left < 80 || safe.bottom - safe.top < 48) {
    routeBadge.hidden = true;
    return;
  }
  const name = projectDisplayName(props.project_code, props.project_name || props.line_name);
  if (routeBadge.dataset.project !== props.project_code) {
    routeBadge.dataset.project = props.project_code;
    const code = document.createElement("strong");
    code.textContent = props.project_code;
    const label = document.createElement("span");
    label.textContent = name;
    const status = document.createElement("small");
    status.textContent = projectStatus(props.project_code, props.stage);
    routeBadge.replaceChildren(code, label, status);
  }
  routeBadge.style.maxWidth = `${Math.min(240, safe.right - safe.left - 8)}px`;
  routeBadge.hidden = false;

  const mapRect = map.getContainer().getBoundingClientRect();
  const { width, height } = routeBadge.getBoundingClientRect();
  const obstacles = [...document.querySelectorAll(".station-label, .landmark-art-marker, .map-quick-actions, .map-control-row, #fitAllNetwork")]
    .map(el => el.getBoundingClientRect())
    .filter(rect => rect.width && rect.height);
  const clamp = (n, low, high) => Math.min(Math.max(n, low), high);
  for (const [left, top] of [
    [anchor.x - width / 2, anchor.y - height - 12],
    [anchor.x - width / 2, anchor.y + 12],
    [anchor.x - width - 12, anchor.y - height / 2],
    [anchor.x + 12, anchor.y - height / 2],
    [safe.right - width - 4, safe.top + 4],
    [safe.left + 4, safe.top + 4],
    [safe.right - width - 4, safe.bottom - height - 4],
    [safe.left + 4, safe.bottom - height - 4],
  ]) {
    const x = clamp(left, safe.left + 4, safe.right - width - 4);
    const y = clamp(top, safe.top + 4, safe.bottom - height - 4);
    const px = mapRect.left + x, py = mapRect.top + y;
    if (obstacles.some(rect => px < rect.right + 3 && px + width > rect.left - 3 &&
      py < rect.bottom + 3 && py + height > rect.top - 3)) continue;
    routeBadge.style.left = `${Math.round(x)}px`;
    routeBadge.style.top = `${Math.round(y)}px`;
    return;
  }
  routeBadge.hidden = true;
}

function refreshRouteInspection() {
  if (!routeBadge) return;
  const blocked = routeInspectionBlocked() || (activePopup && !routePopupRecords.has(activePopup));
  const preview = blocked ? null : routePopup || routeHover || routeDisclosure;
  const code = preview?.props.project_code ?? null;
  if (styledRoutePreview !== code) {
    styledRoutePreview = code;
    for (const { props, layer, casing, line, outline } of routeLayers) {
      const marked = code === props.project_code;
      // Change only paint (and the noninteractive casing). Raising paths or
      // increasing the hit stroke would break station and overlapping-line priority.
      const dim = opacity => Math.min(opacity, Math.max(.25, opacity * .46));
      layer.setStyle({ opacity: marked ? 1 : code ? dim(line.opacity) : line.opacity });
      casing.setStyle({
        opacity: marked ? .95 : code ? dim(outline.opacity) : outline.opacity,
        weight: outline.weight + (marked ? 2 : 0),
      });
    }
  }
  // The popup already identifies an inspected route; never draw a second badge over it.
  placeRouteBadge(routePopup ? null : preview);
}

function scheduleRouteInspection() {
  if (routePreviewQueued) return;
  routePreviewQueued = true;
  requestAnimationFrame(() => {
    routePreviewQueued = false;
    refreshRouteInspection();
  });
}

function registerRouteInspection(props, layer, casing, line, outline) {
  const record = { props, layer, casing, line, outline, origin: null };
  routeLayers.push(record);
  routePopupRecords.set(layer.getPopup(), record);
}

// Use the same clipped geometry as Leaflet's Canvas. On the painted stroke,
// hover follows exact click paint order; its wider ring uses nearest distance.
function nearestVisibleRoute(layerPoint, tolerance, preferPainted = false) {
  let best = null, painted = null;
  for (const record of routeLayers) {
    const point = record.layer.closestLayerPoint(layerPoint);
    if (!point || point.distance > tolerance) continue;
    if (preferPainted && point.distance <= record.line.weight / 2) painted = { record, point };
    if (!best || point.distance <= best.point.distance) best = { record, point };
  }
  return painted || best;
}

function clearRoutePointer() {
  pendingRoutePointer = null;
  if (!routeHover) return;
  routeHover = null;
  scheduleRouteInspection();
}

function inspectRoutePointer(event) {
  if (!window.matchMedia("(any-hover: hover)").matches || event.pointerType === "touch" || event.buttons ||
      routeInspectionBlocked() || activePopup ||
      event.target.closest(".leaflet-control, .leaflet-popup, .leaflet-marker-icon")) {
    clearRoutePointer();
    return;
  }
  pendingRoutePointer = map.mouseEventToContainerPoint(event);
  if (routePointerQueued) return;
  routePointerQueued = true;
  requestAnimationFrame(() => {
    routePointerQueued = false;
    const pointer = pendingRoutePointer;
    pendingRoutePointer = null;
    if (!pointer || routeInspectionBlocked() || activePopup) return;
    const layerPoint = map.containerPointToLayerPoint(pointer);
    // Preserve the station Canvas hit area, including its larger target at low zoom.
    if (map.hasLayer(stationLayer) && stationLayer.getLayers().some(marker => {
      const info = stationMarkerDensity.get(marker);
      if (!info) return false; // The proposed-interchange ring is decorative.
      const radius = Math.max(marker.getRadius(), info.baseRadius) +
        (marker.options.stroke ? marker.options.weight / 2 : 0);
      return map.latLngToLayerPoint(marker.getLatLng()).distanceTo(layerPoint) <= radius;
    })) {
      clearRoutePointer();
      return;
    }
    const best = nearestVisibleRoute(layerPoint, routeHoverTolerance, true);
    if (!best) {
      clearRoutePointer();
      return;
    }
    const { props } = best.record;
    if (routeHover?.props === props && routeHover.pointer.distanceTo(pointer) < 12) return;
    routeHover = { props, pointer, point: map.containerPointToLatLng(pointer) };
    scheduleRouteInspection();
  });
}

// Canvas already resolves exact intersections (including station priority).
// Only a touch on otherwise-empty map gets a second chance, to the closest
// displayed track in CSS pixels. No invisible stroke covers other features.
function openNearbyRouteOnTouch(event) {
  const native = event.originalEvent;
  if (event.sourceTarget !== map || !event.layerPoint || routeInspectionBlocked() ||
      (native?.pointerType !== "touch" && !native?.sourceCapabilities?.firesTouchEvents) ||
      native.target.closest?.(".leaflet-control, .leaflet-popup, .leaflet-marker-icon")) return;
  const best = nearestVisibleRoute(event.layerPoint, routeTouchTolerance);
  if (best) best.record.layer.openPopup(map.layerPointToLatLng(best.point));
}

function projectUpdate(props) {
  if (!props.status_en || !props.progress_sources?.length) return "";
  const date = props.latest_review_date.split("-").reverse().join("/");
  const text = (vi, en) => `<p class="popup-note" data-i18n="${escapeHtml(en)}">${escapeHtml(vi)}</p>`;
  const links = props.progress_sources
    .filter(([, url]) => url.startsWith("https://"))
    .map(([name, url]) => `<a href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${escapeHtml(name)}</a>`);
  return `<section class="project-update">
    <strong data-i18n="Reviewed ${escapeHtml(date)}">Đối chiếu ${escapeHtml(date)}</strong>
    ${text(props.status, props.status_en)}
    ${props.scope_note ? text(props.scope_note, props.scope_note_en) : ""}
    <p class="popup-note"><span data-i18n="Sources">Nguồn</span> · ${links.join(" · ")}</p>
  </section>`;
}

function lineDetails(props) {
  const rows = [
    ["Mã tuyến", props.project_code],
    ["Mốc quy hoạch", props.stage === "reference" ? "Tham khảo" : `Đến ${props.stage}`],
    ["Chiều dài", lengthLabel(props, true) || "—"],
    ["Tiến độ trong hồ sơ", props.schedule || "—"],
    ["Trạng thái tuyến", projectStatus(props.project_code, props.stage)],
    ["Quyết định", props.approval_decision || "—"],
  ];
  if (props.passenger_geometry_length_km) {
    rows.splice(3, 0, ["Chiều dài vẽ đoạn chở khách", `≈${fmtKm.format(props.passenger_geometry_length_km)} km`]);
    rows.splice(4, 0, ["Nhánh depot", `≈${fmtKm.format(props.depot_connection_length_km)} km`]);
  }
  const referenceNote = props.project_code === "H.6-TURN"
    ? `<p class="popup-note" data-i18n="This 447 m turn is from the older GIS route. Its connection to the Thủ Thiêm–Long Thành railway is unconfirmed.">Đoạn rẽ 447 m thuộc nét GIS cũ. Chưa xác minh đây là nhánh nối đường sắt Thủ Thiêm–Long Thành.</p>`
    : props.project_code === "H.6-REF"
    ? `<p class="popup-note" data-i18n="This GIS segment is shown separately from phase 1. Its planning phase is unconfirmed. H.6-REF is a map label only.">Đoạn GIS này được tách khỏi giai đoạn 1. Chưa xác minh phân kỳ đầu tư. H.6-REF chỉ là mã trên bản đồ.</p>`
    : "";
  const phaseNote = props.project_code === CAN_GIO_PROJECT
    ? `<p class="popup-note">${CAN_GIO_PHASE_ONE} ${CAN_GIO_TRANSFER} Bốn điểm GIS không tên chưa đối chiếu được với hồ sơ dự án nên không hiển thị. <a href="https://tphcm.baochinhphu.vn/tphcm-chap-thuan-nha-dau-tu-tuyen-metro-ben-thanh-can-gio-101251208152338709.htm" target="_blank" rel="noreferrer">Phạm vi đầu tư</a> · <a href="https://tphcm.baochinhphu.vn/tang-toc-thi-cong-tuyen-duong-sat-ben-thanh-can-gio-101261030163133862.htm" target="_blank" rel="noreferrer">Kết nối Bến Thành</a>.</p>`
    : "";
  const attributedSource = props.source ? `<p class="popup-note">Nguồn hình học: ${escapeHtml(props.source)}.</p>` : "";
  const progressSource = PROGRESS_SOURCE_LABELS.get(props.project_code);
  const sourceLink = props.source_url?.startsWith("https://")
    ? `<p class="popup-note">${progressSource ? "Tin tiến độ" : "Tài liệu đối chiếu"}: <a href="${escapeHtml(props.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(progressSource || "Xem tài liệu")}</a>.</p>`
    : "";
  const interchange = ["H.6a", "TT.LT"].includes(props.project_code)
    ? `<p class="popup-note">Dự kiến kết nối Metro số 6 với tuyến Thủ Thiêm–Long Thành tại Phú Hữu. <a href="${MAUR_STATION_CODES_URL}" target="_blank" rel="noreferrer">Nguồn kế hoạch</a>.</p>`
    : "";
  const operatingStops = props.project_code === "H.1a" ? metro1StopList() : "";
  return `
    <dl class="popup-grid">
      ${rows.map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}
    </dl>
    ${referenceNote}
    ${projectUpdate(props)}
    ${attributedSource}
    ${sourceLink}
    ${phaseNote}
    ${interchange}
    ${operatingStops}
    ${favoriteControl("route:" + props.project_code)}
    <p class="popup-note">Hình học để tham khảo, không phải tim tuyến thi công hay ranh thu hồi.</p>
  `;
}

function linePopup(props) {
  const name = projectDisplayName(props.project_code, props.line_name || props.project_name);
  const title = props.line_role === "depot_connection" && props.line_name && RAILWAY_PROJECT_NAMES.has(props.project_code)
    ? `${name} · ${props.line_name}` : name;
  return `
    <div class="route-popup-shell">
      <div class="route-popup-details" tabindex="0" role="region" aria-label="Chi tiết tuyến">
        <h3 class="popup-title">${escapeHtml(title)}</h3>
        ${lineDetails(props)}
      </div>
      <div class="popup-actions"><button class="popup-action" type="button" data-focus-project="${escapeHtml(props.project_code)}">${state.focusProject === props.project_code ? "Bỏ zoom tuyến" : "Zoom tuyến"}</button></div>
    </div>
  `;
}

function metro1StopList() {
  const stops = stationsData.features.filter(({ properties }) =>
    properties.project_code === "H.1a" && properties.station_name && properties.station_order != null,
  ).sort((a, b) => a.properties.station_order - b.properties.station_order);
  return `
    <details class="metro-1-stops">
      <summary>Danh sách ${stops.length} ga Metro 1</summary>
      <ol aria-label="Ga Metro 1 theo chiều Bến Thành đến Suối Tiên">
        ${stops.map((feature) => {
          const { properties } = feature;
          const label = `${escapeHtml(properties.station_name)} <small>${escapeHtml(properties.station_code)}</small>`;
          const key = shareableStationKey(feature);
          return `<li>${key ? `<button type="button" class="metro-1-stops__action" data-metro1-stop="${escapeHtml(key)}">${label}</button>` : label}</li>`;
        }).join("")}
      </ol>
      <p class="popup-note"><a href="${HURC_URL}" target="_blank" rel="noreferrer">Xem lịch tàu, giá vé và thông tin ga tại HURC</a></p>
    </details>
  `;
}

function projectStationCode(props) {
  return props.project_station_code || (props.project_code === "H.2a1"
    ? METRO_2_DOCUMENT_CODES.get(normalizeText(props.station_name).replace(/^ga /, ""))
    : null);
}

function isReferenceStation(props) {
  return props.stage === "reference" && ["estimated", "drawing"].includes(props.source_quality);
}

function stationDetails(props, { share = false, favorite = null } = {}) {
  const code = projectStationCode(props);
  const rows = [
    ["Tên ga", props.station_name || "—"],
    code
      ? ["Mã trong hồ sơ dự án", code]
      : ["Mã ga", props.station_code || "—"],
    ["Tuyến", `${props.project_code} · ${projectDisplayName(props.project_code, props.project_name)}`],
    ["Trạng thái tuyến", projectStatus(props.project_code, props.stage)],
    ["Loại", props.station_category || "—"],
    ["Kết cấu", props.station_structure?.trim() || "—"],
    ["Mốc quy hoạch", props.stage === "reference" ? "Tham khảo" : `Đến ${props.stage}`],
    props.route_operation_decision
      ? ["Quy trình vận hành tuyến", props.route_operation_decision, props.route_operation_decision_source_url]
      : ["Quyết định", props.approval_decision || "—"],
  ];
  if (props.chainage) {
    rows.splice(2, 0, ["Lý trình", props.chainage]);
  }
  if (props.location_note) {
    rows.splice(3, 0, ["Vị trí mô tả", props.location_note]);
  }
  const codeSource = props.project_station_code_source_url || (code ? MAUR_STATION_CODES_URL : "");
  const codeNote = codeSource.startsWith("https://")
    ? `<p class="popup-note"><a href="${escapeHtml(codeSource)}" target="_blank" rel="noreferrer">Nguồn mã dự án</a>. Mã này không xác nhận ký hiệu trên biển ga khi khai thác.</p>`
    : "";
  const plannedConnection = props.project_code === "H.2a1" && code === "ST09"
    ? "Dự kiến kết nối Metro số 6 tại Bà Quẹo."
    : props.project_code === "H.2a1" && code === "ST02"
      ? "Dự kiến kết nối tuyến Metro 2 đoạn Thủ Dầu Một–TP.HCM tại Tao Đàn."
      : props.project_code === "H.1a" && props.station_code === "L101"
        ? "Dự kiến kết nối tuyến Bến Thành–Cần Giờ tại Bến Thành."
        : "";
  const connectionSource = props.project_code === "H.1a"
    ? "https://tphcm.baochinhphu.vn/tang-toc-thi-cong-tuyen-duong-sat-ben-thanh-can-gio-101261030163133862.htm"
    : MAUR_STATION_CODES_URL;
  const connectionNote = plannedConnection
    ? `<p class="popup-note">${plannedConnection} <a href="${connectionSource}" target="_blank" rel="noreferrer">Nguồn kế hoạch</a>.</p>`
    : "";
  const referenceNote = isReferenceStation(props) && props.source_url?.startsWith("https://")
    ? `<p class="popup-note">${props.source_quality === "drawing"
          ? `<strong data-i18n="For reference only.">Chỉ dùng để tham khảo.</strong> <span>${escapeHtml(props.position_method)}</span>`
          : `<strong data-i18n="Estimated location for reference only.">Vị trí ước tính, chỉ dùng để tham khảo.</strong>
             <span data-i18n="Based on the consultation drawings and OpenStreetMap.">Đối chiếu bản vẽ tham vấn với OpenStreetMap.</span>`}
        <a href="${escapeHtml(props.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(props.source)}</a></p>`
    : "";
  const note = props.station_name
    ? `${props.source || "Nguồn bổ sung"}; ${props.position_method || "vị trí tham khảo"}.`
    : "Lớp GIS không cung cấp tên ga cho điểm này.";
  return `
    ${referenceNote}
    <dl class="popup-grid">
      ${rows.map(([key, value, source]) => {
        const text = escapeHtml(value);
        const linkedValue = key === "Kết cấu" && value !== "—"
          ? `<span class="pill pill--muted">${text}</span>`
          : source?.startsWith("https://")
            ? `<a href="${escapeHtml(source)}" target="_blank" rel="noreferrer">${text}</a>`
            : text;
        return `<dt>${escapeHtml(key)}</dt><dd>${linkedValue}</dd>`;
      }).join("")}
    </dl>
    <div class="popup-actions"><button class="popup-action" type="button" data-focus-project="${escapeHtml(props.project_code)}">${state.focusProject === props.project_code ? "Bỏ zoom tuyến" : "Zoom tuyến"}</button>${share ? '<button class="popup-action" type="button" data-share-station>Chia sẻ ga</button>' : ""}${favoriteControl(favorite)}</div>
    ${share ? '<p class="visually-hidden" role="status" data-station-share-status></p>' : ""}
    ${codeNote}
    ${connectionNote}
    ${referenceNote ? "" : `<p class="popup-note">${escapeHtml(note)}</p>`}
  `;
}

function stationKey(feature) {
  const props = feature.properties;
  const code = props.station_code || projectStationCode(props);
  if (!/^[a-z0-9.-]+$/i.test(props.project_code ?? "") || !/^[a-z0-9-]+$/i.test(code ?? "")) return null;
  if (!props.station_name || feature.geometry.type !== "Point" || feature.geometry.coordinates.length !== 2 ||
      !feature.geometry.coordinates.every(Number.isFinite)) return null;
  return `station:${props.project_code}:${code}`;
}

function shareableStationKey(feature) {
  const key = stationKey(feature);
  return key && shareableStations.get(key) === feature ? key : null;
}

function favoriteControl(key) {
  return key && favoritesTool ? `<button type="button" class="map-action favorite-action" data-metro-i18n="off" data-favorite-toggle="${escapeHtml(key)}" aria-pressed="false">Lưu</button>` : "";
}

function favoriteRecord(key) {
  if (key.startsWith("route:")) {
    const project = projectByCode(key.slice(6));
    if (!project) return null;
    const operating = projectStatus(project.code, project.stage) === "Đang vận hành";
    return { kind: "route", label: projectDisplayName(project.code, project.name), context: project.code,
      operating, visible: featureVisible({ project_code: project.code, stage: project.stage }) };
  }
  const feature = shareableStations.get(key);
  if (!feature) return null;
  const props = feature.properties;
  return { kind: "station", label: stationDisplayName(props), context: [props.project_code, projectStationCode(props) || props.station_code].join(" · "),
    operating: projectStatus(props.project_code, props.stage) === "Đang vận hành",
    visible: state.showStations && featureVisible(props) };
}

function openFavorite(key, keyboardOrigin) {
  if (!favoriteRecord(key)?.visible) return;
  addressTool?.close();
  nearbyTool?.close();
  clearSearchResults();
  if (key.startsWith("route:")) focusProject(key.slice(6), { keyboardOrigin, reveal: false });
  else {
    const index = stationsData.features.indexOf(shareableStations.get(key));
    if (index >= 0) focusStation(index, { keyboardOrigin, reveal: false });
  }
}

function normalizedStationName(props) {
  return normalizeText(props.station_name).replace(/^ga /, "");
}

function stationPopup(feature) {
  const { properties: props } = feature;
  return `<h3 class="popup-title">${escapeHtml(props.station_name || "Điểm ga/stop")}</h3>${benthanhInterchangeActive() && isBenthanhInterchangeMember(feature) ? plannedBenthanhNote() : ""}${stationDetails(props, { share: Boolean(shareableStationKey(feature)), favorite: shareableStationKey(feature) })}`;
}

function stationMapPopup(feature, options = popupOptions()) {
  const [lon, lat] = feature.geometry.coordinates;
  const popup = L.popup(options).setLatLng([lat, lon]).setContent(popupContent(() => stationPopup(feature)));
  const key = shareableStationKey(feature);
  if (key) stationPopupKeys.set(popup, key);
  return popup;
}

function groupedStationPopup(features) {
  const entries = [...features].sort((a, b) =>
    Number(b.properties.project_code === "H.1a") - Number(a.properties.project_code === "H.1a"),
  );
  const name = normalizedStationName(entries[0].properties);
  const sameName = name && entries.every(({ properties }) => normalizedStationName(properties) === name);
  const title = sameName ? entries[0].properties.station_name : "Các ga tại điểm hiển thị này";
  const plannedConnection = benthanhInterchangeActive() && benthanhInterchange.every((feature) => entries.includes(feature));
  return `
    <h3 class="popup-title">${escapeHtml(title)}</h3>
    <p class="popup-note">Chọn tuyến để xem chi tiết. Các điểm trùng trên bản đồ không xác nhận kết nối giữa các ga.</p>
    ${plannedConnection ? plannedBenthanhNote() : ""}
    <div class="station-choices">
      ${entries.map((feature) => {
        const props = feature.properties;
        return `
        <details>
          <summary>
            <strong>${escapeHtml(projectDisplayName(props.project_code, props.project_name))}</strong>
            <span>${sameName ? "" : `${escapeHtml(stationDisplayName(props))} · `}${escapeHtml(projectStatus(props.project_code, props.stage))} · ${escapeHtml(projectStationCode(props) || props.station_code || props.project_code)}</span>
          </summary>
          ${stationDetails(props, { favorite: shareableStationKey(feature) })}
        </details>
      `;
      }).join("")}
    </div>
  `;
}

function popupContent(render) {
  // Reuse this node when Leaflet recalculates popup bounds after a disclosure toggles.
  let node;
  return () => {
    if (!node) {
      node = document.createElement("div");
      node.innerHTML = render();
    }
    return node;
  };
}

document.getElementById("map").addEventListener("toggle", (event) => {
  const popup = activePopup?.getElement();
  if (!event.target.matches("details") || !popup?.contains(event.target)) return;
  const origin = document.activeElement;
  refreshPopupOptions(activePopup);
  if (document.activeElement === document.body && popup.contains(origin)) origin.focus({ preventScroll: true });
}, true);

function freeViewportCenter() {
  const size = map.getSize();
  const sidebar = document.getElementById("sidebar");
  if (!sidebar || sidebar.classList.contains("is-collapsed")) return size.divideBy(2);
  if (isMobileLayout()) {
    // offsetTop is the laid-out position, independent of the sheet transition.
    return L.point(size.x / 2, Math.max(0, Math.min(size.y, sidebar.offsetTop)) / 2);
  }
  const left = Math.max(0, Math.min(size.x, sidebar.offsetLeft + sidebar.offsetWidth));
  return L.point((left + size.x) / 2, size.y / 2);
}

function changeButtonZoom(delta, event) {
  if (!Number.isFinite(map.getZoom())) return;
  const target = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(),
    map.getZoom() + delta * map.options.zoomDelta * (event?.shiftKey ? 3 : 1)));
  if (target === map.getZoom()) return;
  const viewportCenter = map.getSize().divideBy(2);
  const offset = freeViewportCenter().subtract(viewportCenter)
    .multiplyBy(1 - 1 / map.getZoomScale(target));
  // Same geometry as Leaflet's setZoomAround, but keep the button-derived
  // longitude canonical if a lowest-zoom move crosses the wrapped world.
  // Otherwise its share hash would be rejected as an invalid legacy view.
  const center = map.wrapLatLng(map.containerPointToLatLng(viewportCenter.add(offset)));
  map.setView(center, target, { zoom: { animate: !prefersReducedMotion() } });
}

function fitDowntown() {
  const { x, y } = map.getSize();
  const maxZoom = isMobileLayout() && y > x ? 13 : 12;
  map.fitBounds(DOWNTOWN_BOUNDS, { animate: false, maxZoom, ...fitPadding() });
}

function fitAllVisibleNetwork() {
  const bounds = L.latLngBounds();
  lineLayer.eachLayer((line) => bounds.extend(line.getBounds()));
  stationLayer.eachLayer((station) => bounds.extend(station.getLatLng()));
  if (bounds.isValid()) map.fitBounds(bounds.pad(0.08), { animate: false, ...fitPadding() });
}

function currentCamera() {
  if (Number.isFinite(map.getZoom())) return { center: map.getCenter(), zoom: map.getZoom() };
  return null;
}

function sameCamera(a, b) {
  return a && b && a.zoom === b.zoom && a.center.equals(b.center, 1e-7);
}

function rememberCameraBeforeFocus() {
  const current = currentCamera();
  if (!state.focusProject || !routeFocusCamera) {
    routeFocusCamera = { before: current, owned: null };
  } else if (routeFocusCamera.owned && !sameCamera(current, routeFocusCamera.owned)) {
    // A manual navigation after focusing becomes the return view if another
    // explicit focus action takes ownership of the camera.
    routeFocusCamera.before = current;
  }
}

function rememberFocusedCamera() {
  if (routeFocusCamera) routeFocusCamera.owned = currentCamera();
}

function renderAfterLeavingFocus() {
  const camera = routeFocusCamera;
  routeFocusCamera = null;
  useSmartInitialFit = false;
  const preserveView = !state.autoFit || (camera?.owned && !sameCamera(camera.owned, currentCamera()));
  renderMap({ skipFit: true });
  if (preserveView) return;
  if (camera?.before) {
    map.setView(camera.before.center, camera.before.zoom, { animate: false });
    return;
  }
  // A focused deep-link does not contain a previous camera. Use a downtown
  // overview only when several currently visible routes have stops there.
  // Outer-area (or single-route) selections instead fit their enabled lines.
  const downtown = L.latLngBounds(DOWNTOWN_BOUNDS);
  const downtownProjects = new Set();
  for (const feature of stationsData.features) {
    const [lng, lat] = feature.geometry.coordinates;
    if (featureVisible(feature.properties) && downtown.contains([lat, lng])) {
      downtownProjects.add(feature.properties.project_code);
    }
  }
  if (downtownProjects.size > 1) fitDowntown();
  else fitAllVisibleNetwork();
}

function frameCuratedNearby(bounds) {
  if (!state.autoFit || isMobileLayout() || !bounds.isValid()) return;
  const sidebar = document.getElementById("sidebar");
  const left = sidebar.classList.contains("is-collapsed") ? 24 : sidebar.offsetLeft + sidebar.offsetWidth + 24;
  const controls = document.querySelectorAll("#fitAllNetwork, .map-control-row, .map-quick-actions");
  const top = Math.max(24, ...Array.from(controls, (control) => control.getBoundingClientRect().bottom + 16));
  const { x: width, y: height } = map.getSize();
  const right = 32;
  const bottom = 80;
  if (left + right >= width || top + bottom >= height) return;
  const nw = map.latLngToContainerPoint(bounds.getNorthWest());
  const se = map.latLngToContainerPoint(bounds.getSouthEast());
  if (map.getZoom() >= 15 && nw.x >= left && nw.y >= top && se.x <= width - right && se.y <= height - bottom) return;
  map.fitBounds(bounds, {
    animate: false,
    maxZoom: Math.min(17, Math.max(15, map.getZoom())),
    paddingTopLeft: [left, top],
    paddingBottomRight: [right, bottom],
  });
}

function stationRadius({ baseRadius, operating, grouped, selected }, zoom) {
  if (selected || zoom >= 13) return baseRadius;
  const overview = grouped ? 3.75 : operating ? 3.25 : 2.25;
  return zoom <= 10 ? overview : overview + (baseRadius - overview) * (zoom - 10) / 3;
}

function syncStationMarkerLayer() {
  syncPlannedInterchangeLegend();
  const showMarkers = state.showStations && map.getZoom() >= minStationMarkerZoom;
  if (showMarkers === map.hasLayer(stationLayer)) return;
  if (showMarkers) {
    stationLayer.addTo(map);
  } else {
    // A marker popup loses its anchor when its group goes away. Search and
    // explicitly shared station details are standalone and are not dismissed.
    if (markerStationPopups.has(activePopup)) map.closePopup(activePopup);
    stationLayer.removeFrom(map);
  }
}

function refreshStationMarkerSizes() {
  const zoom = map.getZoom();
  stationLayer.eachLayer((marker) => {
    const info = stationMarkerDensity.get(marker);
    if (!info) return;
    const radius = marker.isPopupOpen() ? info.baseRadius : stationRadius(info, zoom);
    if (radius !== marker.getRadius()) marker.setRadius(radius);
    const ring = plannedInterchangeRings.get(marker);
    if (ring && ring.getRadius() !== radius + 3.5) ring.setRadius(radius + 3.5);
  });
}

function renderMap({ skipFit = false, forceFit = false } = {}) {
  favoritesTool?.refresh();
  focusSequence += 1; // A filter change cancels a station popup waiting for map movement.
  map.closePopup();
  clearRoutePointer();
  routePopup = null;
  routeLayers.length = 0;
  styledRoutePreview = undefined;
  lineCasingLayer.clearLayers();
  lineLayer.clearLayers();
  stationLayer.clearLayers();
  stationLabelLayer.clearLayers();

  const bounds = L.latLngBounds();
  const smartInitialFit =
    useSmartInitialFit &&
    state.mode === "planning" &&
    !state.focusProject &&
    !state.progress.size &&
    projects.every(({ code }) => state.projects[code] !== false) &&
    state.stages["2030"] &&
    !state.stages["2035"] &&
    !state.stages["2045"] &&
    !state.stages.reference;

  const shouldFit = !skipFit && (forceFit || state.autoFit || smartInitialFit);
  const stationLayerOptions = { ...popupOptions(true), autoPan: !isMobileLayout() };
  const routeOptions = routePopupOptions();
  const visibleLineFeatures = linesData.features.filter((feature) => featureVisible(feature.properties));
  if (state.focusProject) {
    visibleLineFeatures.sort((a, b) => Number(a.properties.project_code === state.focusProject) - Number(b.properties.project_code === state.focusProject));
  }

  for (const feature of visibleLineFeatures) {
    const props = feature.properties;

    const latLngs = geometryToLatLngs(feature.geometry);
    if (props.project_code === "H.6-REF") {
      // The final GIS edge runs alongside phase 1 for 313 m north of ST17.
      // Trim only the rendered copy when both layers are visible.
      const phaseOne = visibleLineFeatures.find(f => f.properties.project_code === "H.6a");
      if (phaseOne) {
        const [lon, lat] = phaseOne.geometry.coordinates.at(-1);
        latLngs[latLngs.length - 1] = [lat, lon];
      }
    }
    const outline = lineStyle(props, true);
    const line = lineStyle(props);
    const casing = L.polyline(latLngs, outline);
    const layer = L.polyline(latLngs, line);
    layer.bindPopup(popupContent(() => linePopup(props)), routeOptions);
    casing.addTo(lineCasingLayer);
    layer.addTo(lineLayer);
    registerRouteInspection(props, layer, casing, line, outline);

    const includeInFit = !state.focusProject || props.project_code === state.focusProject;
    if (shouldFit && includeInFit) {
      bounds.extend(layer.getBounds());
    }
  }

  if (state.showStations) {
    const visibleStationFeatures = stationsData.features.filter(({ properties }) =>
      featureVisible(properties) && (properties.project_code !== CAN_GIO_PROJECT || properties.station_name),
    );
    if (state.focusProject) {
      visibleStationFeatures.sort((a, b) => Number(a.properties.project_code === state.focusProject) - Number(b.properties.project_code === state.focusProject));
    }

    // Different source records can share an exact displayed position. Keep the geometry
    // and route visibility intact while giving all visible records one explicit hit target.
    const groups = new Map();
    for (const feature of visibleStationFeatures) {
      const key = feature.geometry.coordinates.join(",");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(feature);
    }
    for (const features of groups.values()) {
      const representative = features.find(({ properties }) => properties.project_code === state.focusProject)
        || features.find(({ properties }) => properties.project_code === "H.1a") || features[0];
      const props = representative.properties;
      const [lon, lat] = representative.geometry.coordinates;
      const focused = !state.focusProject || features.some(({ properties }) => properties.project_code === state.focusProject);
      const density = {
        baseRadius: features.length > 1 ? 6 : props.stage === "2030" ? 5 : 4,
        operating: features.some(({ properties }) => projectStatus(properties.project_code, properties.stage) === "Đang vận hành"),
        grouped: features.length > 1,
        selected: Boolean(state.focusProject && focused),
      };
      const marker = new StationMarker([lat, lon], {
        radius: stationRadius(density, Number.isFinite(map.getZoom()) ? map.getZoom() : 13),
        color: "#1f2937",
        weight: 1.4,
        opacity: focused ? 1 : 0.22,
        fillColor: lineStroke(props).color,
        fillOpacity: focused ? 0.95 : 0.24,
      });
      const plannedConnection = benthanhInterchangeActive() && benthanhInterchange.every((feature) => features.includes(feature));
      if (plannedConnection) {
        // The outer ring is decorative and shares the station layer's visibility,
        // but only the original marker participates in hit testing and popups.
        const ring = L.circleMarker([lat, lon], {
          className: "planned-interchange-ring",
          radius: marker.getRadius() + 3.5,
          color: BENTHANH_INTERCHANGE_COLOR,
          weight: 2,
          opacity: focused ? 1 : 0.35,
          fill: false,
          interactive: false,
        }).addTo(stationLayer);
        plannedInterchangeRings.set(marker, ring);
      }
      const tooltip = [
        stationLabelText(props),
        isReferenceStation(props) ? "Tham khảo" : "",
        plannedConnection ? BENTHANH_INTERCHANGE_LABEL : "",
      ].filter(Boolean).join(" · ");
      marker.bindTooltip(escapeHtml(tooltip), {
        direction: "top",
        offset: [0, -5],
        permanent: false,
        className: props.station_name ? "station-label station-hover-label" : undefined,
      });
      marker.bindPopup(
        popupContent(() => features.length > 1 ? groupedStationPopup(features) : stationPopup(representative)),
        stationLayerOptions,
      );
      markerStationPopups.add(marker.getPopup());
      const key = features.length === 1 && shareableStationKey(representative);
      if (key) stationPopupKeys.set(marker.getPopup(), key);
      stationMarkerDensity.set(marker, density);
      marker.addTo(stationLayer);
      if (shouldFit && (!state.focusProject || focused)) {
        bounds.extend([lat, lon]);
      }
    }
  }

  if (shouldFit && smartInitialFit && bounds.isValid()) {
    fitDowntown();
  } else if (shouldFit && bounds.isValid()) {
    map.fitBounds(bounds.pad(0.08), { animate: false, ...fitPadding() });
  }
  if (smartInitialFit) useSmartInitialFit = false;
  const fitNetwork = document.getElementById("fitAllNetwork");
  if (fitNetwork) fitNetwork.disabled = !visibleLineFeatures.length;
  if (Number.isFinite(map.getZoom())) {
    syncStationMarkerLayer();
    refreshStationMarkerSizes();
  }
  syncStationLabelVisibility();
  syncVisibilityControls();
  nearbyTool?.refresh();
  journeyTool?.refresh();
  scheduleRouteInspection();
  scheduleUrlSync();
}

function syncStationLabelVisibility() {
  landmarkArt?.refresh(); // Recheck both newly placed labels and station/route visibility.
  stationLabelLayer.clearLayers();
  const visible = map.getZoom() >= 13 && state.showStations;
  if (!visible) return;

  const viewport = map.getBounds().pad(0.25);
  const mapSize = map.getSize();
  const placedBoxes = [];
  const candidates = stationsData.features
    .filter((feature) => {
      const props = feature.properties;
      if (!props.station_name || !featureVisible(props)) return false;
      return !state.focusProject || props.project_code === state.focusProject;
    })
    .sort((a, b) => {
      const aProject = projectByCode(a.properties.project_code);
      const bProject = projectByCode(b.properties.project_code);
      const stageDelta = stageOrder.indexOf(a.properties.stage) - stageOrder.indexOf(b.properties.stage);
      if (stageDelta) return stageDelta;
      const orderDelta = (aProject?.display_order ?? 999) - (bProject?.display_order ?? 999);
      if (orderDelta) return orderDelta;
      return (a.properties.station_order ?? 999) - (b.properties.station_order ?? 999);
    });

  for (const feature of candidates) {
    const props = feature.properties;
    const [lon, lat] = feature.geometry.coordinates;
    const latLng = L.latLng(lat, lon);
    if (!viewport.contains(latLng)) continue;

    const content = stationLabelText(props, { detailed: map.getZoom() >= 15 });
    const point = map.latLngToContainerPoint(latLng);
    const width = Math.min(190, Math.max(58, content.length * 5.8 + 16));
    const direction = point.x + width + 24 > mapSize.x ? "left" : "right";
    const x1 = direction === "right" ? point.x + 8 : point.x - width - 8;
    const box = { x1, y1: point.y - 10, x2: x1 + width, y2: point.y + 10 };
    const overlaps = placedBoxes.some((placed) => box.x1 < placed.x2 && box.x2 > placed.x1 && box.y1 < placed.y2 && box.y2 > placed.y1);
    if (overlaps) continue;
    placedBoxes.push(box);

    L.tooltip({
      permanent: true,
      direction,
      offset: [direction === "right" ? 8 : -8, 0],
      className: "station-label",
      interactive: false,
    })
      .setLatLng(latLng)
      .setContent(escapeHtml(content))
      .addTo(stationLabelLayer);
  }
}

function fitPadding() {
  const sidebar = document.getElementById("sidebar");
  const open = sidebar && !sidebar.classList.contains("is-collapsed");
  if (isMobileLayout()) {
    const panelHeight = open ? sidebar.getBoundingClientRect().height + 20 : 0;
    return { paddingTopLeft: [12, 64], paddingBottomRight: [12, Math.max(70, Math.ceil(panelHeight))] };
  }
  return {
    paddingTopLeft: [open ? sidebar.offsetLeft + sidebar.offsetWidth + 2 : 24, 24],
    paddingBottomRight: [30, 70],
  };
}

function restoreViewDefaults() {
  clearDestinationCard();
  state.stages = { "2030": true, "2035": false, "2045": false, reference: false };
  state.projects = Object.fromEntries(projects.map((project) => [project.code, true]));
  state.progress = new Set();
  state.showStations = true;
  state.autoFit = true;
  state.searchQuery = "";
  state.focusProject = null;
  routeFocusCamera = null;
  state.mode = "planning";
  useSmartInitialFit = true;
  initialUrlView = null;
}

function applyInitialUrlState() {
  restoreViewDefaults();
  const params = new URLSearchParams(window.location.hash.slice(1));
  const rawStages = params.get("stages");
  const selectedStages = (rawStages || "").split(",").filter((stage) => stageOrder.includes(stage));
  // Preserve deliberately empty layers, but ignore unknown stages in malformed links.
  if (rawStages === "" || selectedStages.length) {
    for (const stage of stageOrder) state.stages[stage] = selectedStages.includes(stage);
  }
  const rawProgress = params.getAll("progress");
  const requestedProgress = rawProgress.length === 1 ? rawProgress[0].split(",") : [];
  state.progress = new Set(progressKeys.filter(value => requestedProgress.includes(value)));
  const hiddenProjects = new Set((params.get("hide") || "").split(","));
  for (const project of projects) state.projects[project.code] = !hiddenProjects.has(project.code);
  state.showStations = params.get("stations") !== "0";
  state.autoFit = params.get("fit") !== "0";
  state.searchQuery = params.get("q") || "";
  state.mode = params.get("mode") === "service" ? "service" : "planning";
  const focus = params.get("focus");
  if (focus && projectByCode(focus) && progressAllows(focus)) {
    revealProject(focus);
    state.focusProject = focus;
    useSmartInitialFit = false;
  }

  const latParam = params.get("lat");
  const lngParam = params.get("lng");
  const zoomParam = params.get("z");
  if ([latParam, lngParam, zoomParam].every((value) => value?.trim())) {
    const lat = Number(latParam);
    const lng = Number(lngParam);
    const zoom = Number(zoomParam);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Number.isInteger(zoom) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180 &&
      zoom >= map.getMinZoom() &&
      zoom <= map.getMaxZoom()
    ) {
      initialUrlView = { lat, lng, zoom };
      useSmartInitialFit = false;
    }
  }
  return basemapId(params.get("base"));
}

function openFittedStationPopup(feature, colocated = []) {
  const options = { ...popupOptions(true), autoPan: false };
  const [lon, lat] = feature.geometry.coordinates;
  const popup = colocated.length > 1
    ? L.popup(options).setLatLng([lat, lon]).setContent(popupContent(() => groupedStationPopup(colocated)))
    : stationMapPopup(feature, options);
  fittedStationPopups.add(popup);
  popup.openOn(map);
  keepStationPopupVisible(popup);
  return popup;
}

function keepStationPopupVisible(popup) {
  const node = popup.getElement();
  if (!node) return;
  let rect = node.getBoundingClientRect();
  const view = map.getContainer().getBoundingClientRect();
  const { paddingTopLeft, paddingBottomRight } = popupPadding(true);
  const left = view.left + paddingTopLeft[0];
  let top = view.top + paddingTopLeft[1];
  const right = view.right - paddingBottomRight[0];
  const bottom = view.bottom - paddingBottomRight[1];
  const xOffset = () => rect.left < left ? Math.floor(rect.left - left) : Math.max(0, Math.ceil(rect.right - right));
  // Test the popup's final horizontal footprint, after moving it out of the
  // sidebar. The top-corner basemap control sits above the Leaflet popup pane.
  const basemap = document.getElementById("basemapToggle").getBoundingClientRect();
  const dx = xOffset();
  if (basemap.width && rect.left - dx < basemap.right + 4 && rect.right - dx > basemap.left - 4 &&
      rect.top < basemap.bottom + 4) {
    top = Math.max(top, basemap.bottom + 4);
    const maxHeight = Math.max(52, Math.floor(bottom - top - 52));
    if (maxHeight < popup.options.maxHeight) {
      popup.options.maxHeight = maxHeight;
      popup.update();
      rect = node.getBoundingClientRect();
    }
  }
  const panX = xOffset();
  const panY = rect.top < top ? Math.floor(rect.top - top) : Math.max(0, Math.ceil(rect.bottom - bottom));
  // A shared camera may round to a pixel outside its safety margin without
  // actually clipping the popup. Leave it unchanged in that case.
  const safeX = Math.abs(panX) > 2 ? panX : 0;
  const safeY = Math.abs(panY) > 2 ? panY : 0;
  if (safeX || safeY) map.panBy([safeX, safeY], { animate: false });
}

function restoreSharedDetail(params, hasSharedCamera) {
  const details = params.getAll("detail");
  if (details.length !== 1) return;
  const [detail] = details;
  const station = shareableStations.get(detail);
  if (station && state.showStations && featureVisible(station.properties)) {
    clearSearchResults();
    if (isMobileLayout()) setPanelCollapsed(true);
    if (!hasSharedCamera) {
      const [lon, lat] = station.geometry.coordinates;
      map.setView([lat, lon], Math.max(map.getZoom() || 0, 15), { animate: false });
    }
    openFittedStationPopup(station);
  } else if (detail.startsWith("destination:")) {
    const card = destinationPilot.cards.find(({ id }) => `destination:${id}` === detail);
    if (!card) return;
    clearSearchResults();
    setPanelCollapsed(false);
    openDestinationCard(card, { moveFocus: false });
    if (isMobileLayout()) {
      const scroll = document.getElementById("destinationCard").parentElement;
      const answer = document.getElementById(card.exitLabel ? "destinationExit" : "destinationHeadline");
      scroll.scrollTop += Math.max(0, Math.ceil(answer.getBoundingClientRect().bottom - scroll.getBoundingClientRect().bottom));
    }
  }
}

function renderLocationView() {
  addressTool?.close();
  nearbyTool?.close();
  clearTimeout(urlSyncTimer);
  renderedHash = window.location.hash;
  urlStateReady = false;
  focusSequence += 1;
  if (Number.isFinite(map.getZoom())) map.stop();
  const requestedBase = applyInitialUrlState();
  const hasSharedCamera = Boolean(initialUrlView);
  // Frame the restored view before starting its new provider's tile requests.
  if (activeBasemap?.id !== requestedBase) unmountBasemap();
  document.getElementById("stationToggle").checked = state.showStations;
  document.getElementById("fitToggle").checked = state.autoFit;
  const search = document.getElementById("projectSearch");
  search.value = state.searchQuery;
  renderStageControls();
  renderProjectList();
  // A shared/restored query filters routes, but must not obscure the rider tools
  // if the person is interacting outside the search field.
  if (document.activeElement === search) renderSearchResults();
  else clearSearchResults();
  renderMap({ forceFit: Boolean(state.focusProject), skipFit: Boolean(initialUrlView) });
  if (initialUrlView) {
    map.setView([initialUrlView.lat, initialUrlView.lng], initialUrlView.zoom, { animate: false });
    initialUrlView = null;
  } else if (!Number.isFinite(map.getZoom())) {
    fitDowntown();
  }
  mountBasemap(requestedBase);
  syncStationLabelVisibility();
  restoreSharedDetail(new URLSearchParams(renderedHash.slice(1)), hasSharedCamera);
  urlStateReady = true;
}

function mapViewKey(params) {
  const view = new URLSearchParams(params);
  view.delete("base");
  view.delete("lang");
  view.sort();
  return view.toString();
}

function applyExternalHash() {
  if (!urlStateReady || window.location.hash === renderedHash) return;
  const withoutLanguage = (hash) => {
    const params = new URLSearchParams(hash.slice(1));
    params.delete("lang");
    params.sort();
    return params.toString();
  };
  if (withoutLanguage(window.location.hash) === withoutLanguage(renderedHash)) {
    renderedHash = window.location.hash;
    return;
  }
  addressTool?.close();
  nearbyTool?.clearAddressPoint();
  clearTimeout(urlSyncTimer);
  const hash = window.location.hash;
  const params = new URLSearchParams(hash.slice(1));
  // A just-panned camera can differ from the outgoing hash during URL debounce.
  if (mapViewKey(params) === mapViewKey(mapViewParams())) {
    mountBasemap(params.get("base"), { announce: true });
    renderedHash = hash;
  } else {
    renderLocationView();
  }
  const chosen = state.basemap === defaultBasemap || !basemapPresets.gray ? null : state.basemap;
  const detail = currentSharedDetail();
  const progress = progressParam();
  if (params.get("base") !== chosen || params.getAll("base").length > 1 ||
      params.get("detail") !== detail || params.getAll("detail").length > 1 ||
      params.get("progress") !== progress || params.getAll("progress").length > 1 ||
      params.has("focus") && !progressAllows(params.get("focus"))) {
    params.delete("base");
    if (chosen) params.set("base", chosen);
    params.delete("detail");
    if (detail) params.set("detail", detail);
    params.delete("progress");
    if (progress) params.set("progress", progress);
    if (params.has("focus") && !progressAllows(params.get("focus"))) params.delete("focus");
    renderedHash = params.toString() ? `#${params.toString()}` : "";
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}${renderedHash}`);
  }
}

function scheduleUrlSync() {
  if (!urlStateReady) return;
  clearTimeout(urlSyncTimer);
  urlSyncTimer = setTimeout(() => {
    if (window.location.hash === renderedHash) syncUrlState();
  }, 140);
}

function currentSharedDetail() {
  if (activeDestination) return `destination:${activeDestination.id}`;
  return stationPopupKeys.get(activePopup) ?? null;
}

function progressParam() {
  return progressKeys.filter(value => state.progress.has(value)).join(",") || null;
}

function mapViewParams() {
  const params = new URLSearchParams();
  const center = map.getCenter();
  params.set("z", String(Math.round(map.getZoom())));
  params.set("lat", center.lat.toFixed(5));
  params.set("lng", center.lng.toFixed(5));
  params.set("stages", stageOrder.filter((stage) => state.stages[stage]).join(","));
  const hidden = projects.filter((project) => state.projects[project.code] === false).map((project) => project.code);
  if (hidden.length) params.set("hide", hidden.join(","));
  const progress = progressParam();
  if (progress) params.set("progress", progress);
  if (state.focusProject) params.set("focus", state.focusProject);
  if (state.searchQuery.trim()) params.set("q", state.searchQuery.trim());
  if (!state.showStations) params.set("stations", "0");
  if (!state.autoFit) params.set("fit", "0");
  if (state.mode === "service") params.set("mode", "service");
  const detail = currentSharedDetail();
  if (detail) params.set("detail", detail);
  return params;
}

function syncUrlState({ push = false } = {}) {
  if (!urlStateReady) return;
  applyExternalHash();
  const params = mapViewParams();
  const language = window.MetroI18n?.explicitLanguage();
  if (language) params.set("lang", language);
  else if (push && window.MetroI18n?.language() === "en") params.set("lang", "en");
  if (basemapPresets.gray && state.basemap !== defaultBasemap) params.set("base", state.basemap);
  const nextHash = `#${params.toString()}`;
  if (window.location.hash !== nextHash) {
    const method = push ? "pushState" : "replaceState";
    window.history[method](window.history.state, "", `${window.location.pathname}${window.location.search}${nextHash}`);
  }
  renderedHash = window.location.hash;
}

function activeTimelinePreset() {
  if (state.mode === "service") return "current";
  return Object.keys(timelineStages).find(preset =>
    stageOrder.every(stage => Boolean(state.stages[stage]) === timelineStages[preset].includes(stage)),
  ) ?? "custom";
}

function syncNetworkTimeline() {
  const preset = activeTimelinePreset();
  const timeline = document.getElementById("networkTimeline");
  const status = document.getElementById("networkTimelineStatus");
  if (!timeline || !status) return;
  for (const button of timeline.querySelectorAll("[data-network-year]")) {
    button.setAttribute("aria-pressed", String(button.dataset.networkYear === preset));
  }
  const [vi, en] = timelineCaptions[preset];
  // Keep the pair on the actual text leaf for the optional language toggle.
  if (status.dataset.i18n !== en) status.dataset.i18n = en;
  const caption = window.MetroI18n?.language?.() === "en" ? en : vi;
  if (status.textContent !== caption) status.textContent = caption;
}

function selectTimelinePreset(preset) {
  if (preset !== "current" && !Object.hasOwn(timelineStages, preset)) return;
  if (activeTimelinePreset() === preset) return;
  // Save the outgoing filters/camera even if an earlier map movement is
  // still waiting for its normal URL debounce. Only deliberate presets push.
  syncUrlState();
  state.mode = preset === "current" ? "service" : "planning";
  if (preset !== "current") {
    state.stages = Object.fromEntries(stageOrder.map(stage => [stage, timelineStages[preset].includes(stage)]));
  }
  const focus = projectByCode(state.focusProject);
  const leavingFocus = Boolean(focus && !featureVisible({ project_code: focus.code, stage: focus.stage }));
  if (leavingFocus) state.focusProject = null;
  useSmartInitialFit = false;
  if (!document.getElementById("searchResults").hidden) renderSearchResults();
  renderStageControls();
  renderProjectList();
  if (leavingFocus) renderAfterLeavingFocus();
  else renderMap({ skipFit: Boolean(focus) });
  syncUrlState({ push: true });
}

function setupNetworkTimeline() {
  const timeline = document.getElementById("networkTimeline");
  if (!timeline) return;
  timeline.addEventListener("click", event => {
    const button = event.target.closest("button[data-network-year]");
    if (button && timeline.contains(button)) selectTimelinePreset(button.dataset.networkYear);
  });
  for (const button of timeline.querySelectorAll("button")) button.disabled = false;
  document.addEventListener("metro-language-change", syncNetworkTimeline);
}

function syncAdvancedFilters() {
  const badge = document.getElementById("advancedFilterCount");
  const custom = activeTimelinePreset() === "custom" ? 1 : 0;
  const count = custom + state.progress.size + Number(!state.showStations) + Number(!state.autoFit);
  badge.hidden = !count;
  if (badge.textContent !== String(count)) badge.textContent = String(count);
}

function syncProgressControls() {
  const group = document.getElementById("progressOptions");
  if (!group) return;
  for (const button of group.querySelectorAll("button[data-progress]")) {
    button.setAttribute("aria-pressed", String(state.progress.has(button.dataset.progress)));
  }
  const count = document.getElementById("progressCount");
  count.hidden = !state.progress.size;
  const value = `${state.progress.size}/${progressKeys.length}`;
  if (count.textContent !== value) count.textContent = value;
  document.getElementById("progressClear").hidden = !state.progress.size;
}

function changeProgressFilter(next) {
  const keys = progressKeys.filter(value => next.has(value));
  if ((keys.join(",") || null) === progressParam()) return;
  syncUrlState();
  state.progress = new Set(keys);
  if (state.focusProject && !progressAllows(state.focusProject)) {
    state.focusProject = null;
    routeFocusCamera = null;
  }
  useSmartInitialFit = false;
  renderProjectList();
  if (!document.getElementById("searchResults").hidden) renderSearchResults();
  renderMap({ skipFit: true });
  syncUrlState({ push: true });
}

function setupProgressControls() {
  const group = document.getElementById("progressOptions");
  if (!group) return;
  group.addEventListener("click", event => {
    const button = event.target.closest("button[data-progress]");
    if (!button || !group.contains(button) || !progressKeys.includes(button.dataset.progress)) return;
    const next = new Set(state.progress);
    if (!next.delete(button.dataset.progress)) next.add(button.dataset.progress);
    changeProgressFilter(next);
  });
  for (const button of group.querySelectorAll("button")) button.disabled = false;
  const clear = (fromMap) => {
    changeProgressFilter(new Set());
    const sidebar = document.getElementById("sidebar");
    if (fromMap && sidebar.classList.contains("is-collapsed")) document.getElementById("panelToggle").focus({ preventScroll: true });
    else if (fromMap) document.getElementById("metroTitle").focus({ preventScroll: true });
    else group.querySelector("button[data-progress]").focus();
  };
  document.getElementById("progressClear").addEventListener("click", () => clear(false));
  document.getElementById("clearMapProgress").addEventListener("click", () => clear(true));
}

function syncVisibilityControls() {
  const service = state.mode === "service";
  document.getElementById("planningLayers").hidden = service;
  document.getElementById("serviceCaption").hidden = !service;
  syncNetworkTimeline();
  syncProgressControls();
  syncAdvancedFilters();
  syncDestinationMapControl(activeDestination);
  const anyVisible = projects.some(({ code, stage }) => featureVisible({ project_code: code, stage }));
  const progressEmpty = !anyVisible && state.progress.size > 0 &&
    projects.some(({ code, stage }) => visibleWithoutProgress({ project_code: code, stage }));
  document.getElementById("mapEmpty").hidden = anyVisible;
  const message = document.getElementById("mapEmptyMessage");
  const [vi, en] = progressEmpty
    ? ["Không có tuyến khớp tiến độ trong chế độ và lớp đang bật.", "No routes match this progress filter in the selected mode and layers."]
    : ["Không có tuyến đang hiển thị.", "No routes are visible."];
  message.dataset.i18n = en;
  const caption = anyVisible ? "" : window.MetroI18n?.language?.() === "en" ? en : vi;
  if (message.textContent !== caption) message.textContent = caption;
  document.getElementById("clearMapProgress").hidden = !progressEmpty;
  document.getElementById("restoreLayers").hidden = progressEmpty;
}

function restoreVisibleLayers() {
  focusSequence += 1;
  state.stages = { "2030": true, "2035": false, "2045": false, reference: false };
  state.projects = Object.fromEntries(projects.map((project) => [project.code, true]));
  state.progress = new Set();
  state.focusProject = null;
  routeFocusCamera = null;
  renderStageControls();
  renderProjectList();
  renderMap();
  const focusTarget = document.getElementById("sidebar").classList.contains("is-collapsed")
    ? document.getElementById("panelToggle")
    : document.querySelector("[data-network-year][aria-pressed=true]");
  focusTarget?.focus();
}

function renderStageControls() {
  const container = document.getElementById("stageControls");
  container.innerHTML = "";
  for (const stage of stageOrder) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "stage-button";
    button.dataset.stage = stage;
    button.textContent = stageLabels[stage];
    button.setAttribute("aria-pressed", String(state.stages[stage]));
    button.addEventListener("click", (event) => {
      state.stages[stage] = !state.stages[stage];
      const focusedProject = projectByCode(state.focusProject);
      const leavingFocus = !state.stages[stage] && focusedProject?.stage === stage;
      if (leavingFocus) state.focusProject = null;
      renderStageControls();
      if (event.detail === 0) {
        document.querySelector(`.stage-button[data-stage="${stage}"]`)?.focus();
      }
      renderProjectList();
      if (leavingFocus) renderAfterLeavingFocus();
      else renderMap();
    });
    container.appendChild(button);
  }
}

function sortedProjects() {
  return [...projects].sort((a, b) => {
    const stageDelta = stageOrder.indexOf(a.stage) - stageOrder.indexOf(b.stage);
    if (stageDelta) return stageDelta;
    const orderDelta = (a.display_order ?? 999) - (b.display_order ?? 999);
    if (orderDelta) return orderDelta;
    return a.code.localeCompare(b.code, "vi", { numeric: true });
  });
}

function projectByCode(code) {
  return projectIndex.get(code);
}

const NUMBERED_ROUTE_QUERY = /^(?:(?:tuyen )?(?:metro|dsdt)(?: (?:line|so))?|(?:tuyen|line)(?: so)?) (\d+)(?: (.+))?$/;

function searchQuery(value) {
  const text = normalizeText(value);
  const route = NUMBERED_ROUTE_QUERY.exec(text);
  return { text, routeNumber: route?.[1], detail: route?.[2] || "", compact: text.replaceAll(" ", "") };
}

function searchFieldScore(value, query) {
  if (!value || !query) return Infinity;
  if (value === query) return 0;
  const parts = query.split(" ");
  const words = value.split(" ");
  for (let i = 0; i + parts.length <= words.length; i += 1) {
    const match = parts.every((part, index) => {
      const word = words[i + index];
      // Preserve useful autocomplete prefixes, but 1 should never match 10 or 12.
      return word === part || (index === parts.length - 1 && !/^\d+$/.test(part) && word.startsWith(part));
    });
    if (match) return i === 0 ? 2 : 4;
  }
  return Infinity;
}

function projectSearchFields(project) {
  if (!projectSearchCache.has(project)) {
    const name = normalizeText(project.name);
    projectSearchCache.set(project, {
      name,
      compactCode: normalizeText(project.code).replaceAll(" ", ""),
      number: /\b(?:metro|dsdt) so (\d+)\b/.exec(name)?.[1],
      aliases: (ROUTE_SEARCH_ALIASES.get(project.code) || []).map(normalizeText),
    });
  }
  return projectSearchCache.get(project);
}

function projectSearchScore(project, query) {
  const info = projectSearchFields(project);
  if (info.compactCode === query.compact) return -5;
  if (query.routeNumber) {
    if (info.number !== query.routeNumber) return Infinity;
    return query.detail ? searchFieldScore(info.name, query.detail) : 0;
  }
  return Math.min(searchFieldScore(info.name, query.text), ...info.aliases.map((alias) => searchFieldScore(alias, query.text)));
}

function stationSearchFields(feature) {
  if (!stationSearchCache.has(feature)) {
    const props = feature.properties;
    const name = normalizeText(props.station_name);
    const aliases = (props.project_code === "H.1a" ? METRO_1_SEARCH_ALIASES.get(props.station_code) || [] : []).map(normalizeText);
    stationSearchCache.set(feature, {
      codes: [props.station_code, projectStationCode(props)].filter(Boolean).map((code) => normalizeText(code).replaceAll(" ", "")),
      names: [name, name.replace(/^ga /, ""), ...aliases, ...aliases.map((alias) => alias.replace(/^ga /, ""))],
      details: [normalizeText(props.chainage), normalizeText(props.location_note)],
    });
  }
  return stationSearchCache.get(feature);
}

function stationSearchScore(feature, query) {
  const props = feature.properties;
  if (!props.station_name) return Infinity;
  if (query.routeNumber) {
    const project = projectByCode(props.project_code);
    if (!query.detail || !project || projectSearchFields(project).number !== query.routeNumber) return Infinity;
  }
  const fields = stationSearchFields(feature);
  if (fields.codes.includes(query.compact)) return -4;
  if (/^[a-z]+\d+$/.test(query.compact) && fields.codes.some((code) => code.startsWith(query.compact))) return 5;
  const value = (query.routeNumber ? query.detail : query.text).replace(/^ga /, "");
  const rank = Math.min(...fields.names.map((name) => searchFieldScore(name, value)));
  if (Number.isFinite(rank)) return rank;
  return 6 + Math.min(...fields.details.map((detail) => searchFieldScore(detail, value)));
}

function projectMatches(project, query) {
  if (!query.text || Number.isFinite(projectSearchScore(project, query))) return true;
  return stationsData.features.some((feature) => feature.properties.project_code === project.code &&
    Number.isFinite(stationSearchScore(feature, query)));
}

// Discard incomplete guidance without disabling ordinary search or other cards.
function destinationTerms(values) {
  return Array.isArray(values)
    ? [...new Set(values.filter((value) => typeof value === "string").map(normalizeText).filter(Boolean))]
    : [];
}

function isDestinationText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isDestinationSourceUrl(value) {
  if (!isDestinationText(value) || !value.startsWith("https://") || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname && !url.username && !url.password);
  } catch {
    return false;
  }
}

function isDestinationDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const destinationPilot = (() => {
  const cards = [];
  const points = [];
  try {
    const data = JSON.parse(document.getElementById("metro-destination-data").textContent);
    const ids = new Set();
    for (const card of Array.isArray(data?.cards) ? data.cards : []) {
      if (!card || !isDestinationText(card.id) || ids.has(card.id) ||
          !isDestinationText(card.label) || !isDestinationText(card.body) || !isDestinationDate(card.checkedAt)) continue;
      const aliases = destinationTerms(card.aliases);
      if (!aliases.length) continue;
      const hasStation = card.projectCode === "H.1a" && typeof card.stationCode === "string" &&
        /^L1\d{2}$/.test(card.stationCode) && isDestinationText(card.stationLabel) && isDestinationText(card.exitLabel);
      const hasNoStation = [card.projectCode, card.stationCode, card.stationLabel, card.exitLabel].every((part) => part === null);
      if (!hasStation && !hasNoStation) continue;
      if (!Array.isArray(card.sources) || !card.sources.length ||
          card.sources.some((source) => !source || !isDestinationText(source.label) || !isDestinationSourceUrl(source.url)) ||
          card.sourceLabel !== card.sources[0].label || card.sourceUrl !== card.sources[0].url) continue;
      cards.push({ ...card, aliases });
      ids.add(card.id);
    }
    const originalPoints = Array.isArray(data?.points) ? data.points : [];
    const references = Array.isArray(window.MetroDestinationReferences) ? window.MetroDestinationReferences : [];
    for (const point of [...originalPoints, ...references]) {
      if (!point || !isDestinationText(point.id) || ids.has(point.id) ||
          !isDestinationText(point.label) || !isDestinationText(point.address) ||
          !isDestinationSourceUrl(point.sourceUrl) ||
          (point.venueUrl && !isDestinationSourceUrl(point.venueUrl)) ||
          !Number.isFinite(point.lat) || Math.abs(point.lat) > 90 ||
          !Number.isFinite(point.lng) || Math.abs(point.lng) > 180) continue;
      const aliases = destinationTerms(point.aliases);
      if (!aliases.length) continue;
      if (point.reference && (!point.venueUrl || !isDestinationDate(point.checkedAt) ||
          !/^https:\/\/www\.openstreetmap\.org\/(?:node|way|relation)\/\d+$/.test(point.sourceUrl))) continue;
      points.push({ ...point, aliases, source: "curated" });
      ids.add(point.id);
    }
    return { cards, points, ambiguousQueries: destinationTerms(data?.ambiguousQueries) };
  } catch {
    return { cards, points, ambiguousQueries: [] };
  }
})();

function findCuratedDestinations(query, { partial = false, defaults = false } = {}) {
  const key = normalizeText(query);
  const places = [...destinationPilot.cards, ...destinationPilot.points];
  if (!key) return defaults ? places.slice(0, 3) : [];
  const partialAllowed = partial && key.length >= 3 && /[a-z]/.test(key);
  // Start only at a token boundary; arbitrary substrings and numbers are poor place hints.
  return places.map((item) => {
    const terms = [normalizeText(item.label), ...item.aliases];
    const rank = terms.includes(key) ? 0 : partialAllowed &&
      terms.some(term => (" " + term).includes(" " + key)) ? 1 : 2;
    return { item, rank };
  }).filter(({ rank }) => rank < 2)
    .sort((a, b) => a.rank - b.rank).map(({ item }) => item);
}

function chooseCuratedDestination(item, options) {
  if (item.source === "curated") {
    clearDestinationCard();
    map.closePopup();
    focusSequence += 1;
    return nearbyTool?.dropAddressPin(item, options) ?? false;
  }
  nearbyTool?.close();
  openDestinationCard(item);
  return true;
}

function destinationSearchDetail(item) {
  if (item.source === "curated") return "Xem ga gần điểm này · " + item.address;
  return item.stationLabel ? item.stationLabel + " · " + item.stationCode
    : "Chưa có ga metro đang vận hành phục vụ sân bay";
}

function destinationStationIndex(card) {
  const project = card?.projectCode && projectByCode(card.projectCode);
  if (!card?.stationCode || !project || projectStatus(project.code, project.stage) !== "Đang vận hành") return -1;
  return stationsData.features.findIndex(({ properties, geometry }) =>
    properties.project_code === card.projectCode && properties.station_code === card.stationCode &&
    geometry.type === "Point" && geometry.coordinates.length === 2 && geometry.coordinates.every(Number.isFinite));
}

function syncDestinationMapControl(card) {
  const action = document.getElementById("destinationShowStation");
  const reason = document.getElementById("destinationProgressNotice");
  if (!card || !action || !reason) return;
  const index = destinationStationIndex(card);
  const blocked = index >= 0 && !progressAllows(stationsData.features[index].properties.project_code);
  action.hidden = index < 0;
  action.disabled = blocked;
  reason.hidden = !blocked;
  if (blocked) action.setAttribute("aria-describedby", reason.id);
  else action.removeAttribute("aria-describedby");
}

function clearDestinationCard() {
  if (!activeDestination) return;
  activeDestination = null;
  document.getElementById("destinationCard").hidden = true;
  document.getElementById("destinationArtwork").removeAttribute("src");
  syncPanelState();
  scheduleUrlSync();
}

function openDestinationCard(card, { moveFocus = true } = {}) {
  map.closePopup();
  focusSequence += 1; // Do not let a previous, still-panning selection open over the card.
  activeDestination = card;
  const panel = document.getElementById("destinationCard");
  const title = document.getElementById("destinationTitle");
  const headline = document.getElementById("destinationHeadline");
  const exit = document.getElementById("destinationExit");
  const body = document.getElementById("destinationBody");
  const sources = document.getElementById("destinationSources");
  const artwork = document.getElementById("destinationArtwork");
  const artworkUrl = card.id === "ben-thanh-market" ? "./assets/landmark-art/ben-thanh-market.svg?v=213a2b38f589" :
    card.id === "suoi-tien-park" ? "./assets/landmark-art/suoi-tien-gate.svg?v=2863a500cdad" : null;
  artwork.hidden = !artworkUrl;
  if (artworkUrl) artwork.src = artworkUrl;
  else artwork.removeAttribute("src");
  title.textContent = card.label;
  headline.textContent = card.stationLabel ? "Xuống " + card.stationLabel.replace(/^Ga /, "ga ") : card.body;
  exit.textContent = card.exitLabel || "";
  exit.hidden = !card.exitLabel;
  body.textContent = card.stationLabel && card.body ? card.body : "";
  body.hidden = !body.textContent;
  sources.replaceChildren();
  const checked = document.createElement("span");
  checked.textContent = "Nguồn · đối chiếu " + card.checkedAt.split("-").reverse().join("/");
  sources.append(checked);
  for (const source of card.sources) {
    const link = document.createElement("a");
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = source.label;
    sources.append(link);
  }
  syncDestinationMapControl(card);
  panel.hidden = false;
  panel.parentElement.scrollTop = 0;
  syncPanelState();
  if (moveFocus) title.focus({ preventScroll: true });
  scheduleUrlSync();
}

function isOperatingResult(result) {
  const code = result.type === "destination" ? result.card.projectCode
    : result.type === "project" ? result.project.code : result.feature.properties.project_code;
  return code === "H.1a";
}

function groupStationNameResults(results, query) {
  // Code lookups and route-qualified searches must keep their exact records.
  if (query.routeNumber || /^[a-z]+\d+$/.test(query.compact)) return results;
  const nameQuery = query.text.replace(/^ga /, "");
  const groups = new Map();
  for (const result of results) {
    const { properties, geometry } = result.feature;
    const name = normalizedStationName(properties);
    if (!Number.isFinite(searchFieldScore(name, nameQuery)) || geometry.type !== "Point" ||
        geometry.coordinates.length !== 2 || !geometry.coordinates.every(Number.isFinite)) continue;
    const key = JSON.stringify([name, ...geometry.coordinates]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(result);
  }
  const replacements = new Map();
  for (const matches of groups.values()) {
    if (matches.length < 2) continue;
    const visible = matches.filter(({ feature }) => featureVisible(feature.properties));
    // When all are filtered out, retain existing individual search/discovery
    // (e.g. the user may explicitly pick a disabled project's station).
    if (!visible.length) continue;
    const preferred = visible.find(isOperatingResult) || visible[0];
    for (const match of matches) replacements.set(match, null);
    replacements.set(preferred, { ...preferred, colocated: visible.map(({ feature }) => feature) });
  }
  return results.flatMap((result) => replacements.has(result)
    ? (replacements.get(result) ? [replacements.get(result)] : [])
    : [result]);
}

function searchAllowsProject(code, stage) {
  // Places are still searchable in either mode; only route/station matches
  // must respect the rider's explicit choice to see operating service.
  return progressAllows(code, stage) &&
    (state.mode !== "service" || projectStatus(code, stage) === "Đang vận hành");
}

function searchNoResultsMessage() {
  if (state.progress.size) return "Không có kết quả khớp bộ lọc tiến độ. Thử bỏ lọc rồi tìm lại.";
  if (state.mode === "service") return "Không tìm thấy kết quả. Chọn mốc quy hoạch (2030, 2035 hoặc 2045) để tìm tuyến chưa vận hành, hoặc mở Điểm đến để tìm ga gần nơi bạn muốn đến.";
  const alternate = document.getElementById("addressToggle");
  return alternate && !alternate.hidden
    ? `Không tìm thấy kết quả phù hợp. Tìm một nơi để xem ga gần đó? Mở mục “${alternate.textContent}”.`
    : "Không tìm thấy kết quả phù hợp.";
}

function renderSearchResults() {
  const container = document.getElementById("searchResults");
  const query = searchQuery(state.searchQuery);
  container.innerHTML = "";
  container.scrollTop = 0;
  activeSearchResults = [];
  activeSearchIndex = 0;
  ambiguousDestinationSearch = false;
  if (!query.text) {
    container.hidden = true;
    updateSearchAria();
    return;
  }

  const projectResults = sortedProjects()
    .filter(project => searchAllowsProject(project.code, project.stage))
    .map((project) => ({ type: "project", project, score: projectSearchScore(project, query) }))
    .filter(({ score }) => Number.isFinite(score));
  const stationResults = stationsData.features
    .map((feature, index) => ({ type: "station", feature, index, score: stationSearchScore(feature, query) }))
    .filter(({ feature: { properties }, score }) => Number.isFinite(score) && searchAllowsProject(properties.project_code, properties.stage));
  const exactPlaces = new Set(findCuratedDestinations(query.text));
  // Without the explicit disambiguation rule, preserve the ordinary terminal results.
  const destinations = findCuratedDestinations(query.text, { partial: true })
    .filter(({ id }) => id !== "suoi-tien-park" || query.text !== "suoi tien" ||
      destinationPilot.ambiguousQueries.includes(query.text))
    .map((card) => ({ type: "destination", card, score: exactPlaces.has(card) ? -10 : 2 }));
  const ranked = [...destinations, ...projectResults, ...groupStationNameResults(stationResults, query)]
    .sort((a, b) => a.score - b.score ||
      Number(isOperatingResult(b)) - Number(isOperatingResult(a)) ||
      (a.type === b.type ? 0 : a.type === "station" ? -1 : 1))
    .slice(0, 8);
  const park = destinationPilot.cards.find((card) => card.id === "suoi-tien-park");
  const terminal = stationResults.find(({ feature }) =>
    feature.properties.project_code === "H.1a" && feature.properties.station_code === "L114");
  const ambiguousSuoiTien = Boolean(park && destinationPilot.ambiguousQueries.includes(query.text));
  ambiguousDestinationSearch = Boolean(ambiguousSuoiTien && terminal);
  if (ambiguousDestinationSearch) {
    activeSearchResults = [
      { type: "destination", card: park },
      { ...terminal, label: "Ga Suối Tiên" },
      ...ranked.filter((result) => result !== terminal && result.card !== park),
    ];
    activeSearchIndex = -1;
  } else {
    activeSearchResults = ranked;
    if (ambiguousSuoiTien || exactPlaces.size > 1 || (ranked[0]?.type === "destination" && !exactPlaces.has(ranked[0].card))) {
      activeSearchIndex = -1;
    }
  }

  container.classList.toggle("search-results--destinations", activeSearchResults.some((result) => result.type === "destination"));
  if (!activeSearchResults.length) {
    const empty = document.createElement("p");
    empty.className = "search-empty";
    empty.setAttribute("aria-hidden", "true");
    empty.textContent = searchNoResultsMessage();
    if (state.progress.size) empty.dataset.i18n = "No results match the progress filter. Clear it and try again.";
    container.append(empty);
    container.hidden = false;
    updateSearchAria();
    return;
  }

  activeSearchResults.forEach((result, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "search-result";
    button.tabIndex = -1;
    button.classList.toggle("is-active", index === activeSearchIndex);
    button.dataset.resultIndex = index;
    button.id = `search-result-${index}`;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", String(index === activeSearchIndex));
    if (result.type === "destination") {
      const card = result.card;
      const main = document.createElement("span");
      const name = document.createElement("strong");
      const detail = document.createElement("small");
      const swatch = document.createElement("span");
      swatch.className = "result-swatch result-swatch--destination";
      swatch.setAttribute("aria-hidden", "true");
      main.className = "result-main";
      name.textContent = card.label;
      detail.textContent = "Điểm đến · " + destinationSearchDetail(card);
      main.append(name, detail);
      button.append(swatch, main);
    } else if (result.type === "project") {
      const project = result.project;
      const isCanGioStation = project.code === CAN_GIO_PROJECT && query.text === "ga can gio";
      const swatch = strokeSwatch(project);
      button.innerHTML = `
        <span class="result-swatch${swatch.pattern}" style="--result-color:${escapeHtml(swatch.color)}"></span>
        <span class="result-main"><strong>${escapeHtml(isCanGioStation ? "Ga Cần Giờ (dự kiến)" : projectDisplayName(project.code, project.name))}</strong><small>${isCanGioStation ? "H.12 · Chưa hiển thị vị trí ga; xem tuyến" : `${escapeHtml(projectStatus(project.code, project.stage))} · ${escapeHtml(project.code)}${project.stage === "reference" ? "" : ` · mục tiêu ${escapeHtml(project.stage)}`}`}</small></span>
      `;
    } else {
      const props = result.feature.properties;
      const sectionCount = new Set(result.colocated?.map(({ properties }) => properties.project_code)).size;
      const details = result.label ? "Metro 1 · Đang vận hành · L114" :
        [projectStatus(props.project_code, props.stage), projectStationCode(props) || props.station_code || props.project_code,
          sectionCount > 1 ? `${sectionCount} đoạn tuyến tại cùng điểm hiển thị` : projectDisplayName(props.project_code, props.project_name)].join(" · ");
      const interchangeLabel = isBenthanhInterchangeMember(result.feature)
        ? `<small data-planned-interchange-result${benthanhInterchangeActive() ? "" : " hidden"}>${BENTHANH_INTERCHANGE_LABEL}</small>`
        : "";
      button.innerHTML = `
        <span class="result-swatch result-swatch--station" style="--result-color:${escapeHtml(lineStroke(props).color)}"></span>
        <span class="result-main"><strong>${escapeHtml(result.label || props.station_name)}</strong><small>${escapeHtml(details)}</small>${interchangeLabel}</span>
      `;
    }
    container.appendChild(button);
  });
  container.hidden = false;
  updateSearchAria();
}

function updateSearchAria() {
  const input = document.getElementById("projectSearch");
  const container = document.getElementById("searchResults");
  if (!input || !container) return;
  document.getElementById("clearProjectSearch").hidden = input.value.length === 0;
  input.setAttribute("aria-expanded", String(!container.hidden));
  if (!container.hidden && activeSearchIndex >= 0 && activeSearchResults[activeSearchIndex]) {
    input.setAttribute("aria-activedescendant", `search-result-${activeSearchIndex}`);
  } else {
    input.removeAttribute("aria-activedescendant");
  }
  const status = document.getElementById("searchStatus");
  const message = container.hidden ? "" : ambiguousDestinationSearch
    ? "Chọn khu du lịch, ga Suối Tiên hoặc một gợi ý khác."
    : activeSearchResults.length ? activeSearchResults.length + " gợi ý." : searchNoResultsMessage();
  if (status && status.textContent !== message) status.textContent = message;
}

function clearSearchResults() {
  const container = document.getElementById("searchResults");
  activeSearchResults = [];
  activeSearchIndex = 0;
  ambiguousDestinationSearch = false;
  container.innerHTML = "";
  container.hidden = true;
  updateSearchAria();
}

function updateActiveSearchResult(nextIndex) {
  if (!activeSearchResults.length) return;
  activeSearchIndex = (nextIndex + activeSearchResults.length) % activeSearchResults.length;
  document.querySelectorAll(".search-result").forEach((button, index) => {
    const active = index === activeSearchIndex;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
    if (active) {
      const container = button.parentElement;
      const field = container.getBoundingClientRect();
      const item = button.getBoundingClientRect();
      if (item.top < field.top) container.scrollTop -= field.top - item.top;
      else if (item.bottom > field.bottom) container.scrollTop += item.bottom - field.bottom;
    }
  });
  updateSearchAria();
}

function revealProject(code) {
  const project = projectByCode(code);
  if (!project) return;
  if (state.mode === "service" && projectStatus(project.code, project.stage) !== "Đang vận hành") state.mode = "planning";
  state.stages[project.stage] = true;
  state.projects[code] = true;
}

function focusProject(code, { toggle = false, keyboardOrigin = null, reveal = true } = {}) {
  if (!progressAllows(code)) return;
  clearDestinationCard();
  focusSequence += 1;
  const nextFocus = toggle && state.focusProject === code ? null : code;
  if (nextFocus) {
    rememberCameraBeforeFocus();
    if (reveal) revealProject(nextFocus);
  }
  state.focusProject = nextFocus;
  if (nextFocus && isMobileLayout()) {
    setPanelCollapsed(true, { moveFocus: Boolean(keyboardOrigin) });
  }
  useSmartInitialFit = false;
  renderStageControls();
  renderProjectList();
  if (nextFocus) {
    renderMap({ forceFit: true });
    rememberFocusedCamera();
  } else renderAfterLeavingFocus();
}

function focusStation(index, { keyboardOrigin = null, reveal = true } = {}) {
  const feature = stationsData.features[index];
  if (!feature || !progressAllows(feature.properties.project_code, feature.properties.stage)) return;
  clearDestinationCard();
  const props = feature.properties;
  rememberCameraBeforeFocus();
  if (reveal) {
    revealProject(props.project_code);
    // A reference station can belong to a route in another layer.
    state.stages[props.stage] = true;
  }
  if (!state.showStations) {
    state.showStations = true;
    document.getElementById("stationToggle").checked = true;
  }
  state.focusProject = props.project_code;
  if (isMobileLayout()) {
    setPanelCollapsed(true, { moveFocus: Boolean(keyboardOrigin) });
  }
  useSmartInitialFit = false;
  renderStageControls();
  renderProjectList();
  renderMap({ skipFit: true });
  centerStationPopup(feature, keyboardOrigin, [], { ownCamera: true });
}

function activateMetro1Stop(event, button) {
  const station = shareableStations.get(button.dataset.metro1Stop);
  if (station?.properties.project_code !== "H.1a") return;
  const index = stationsData.features.indexOf(station);
  if (index < 0) return;
  addressTool?.close();
  nearbyTool?.close();
  // Route list buttons are rebuilt when the map scope updates. Use the map
  // region as the persistent keyboard origin for the new station popup.
  const keyboardOrigin = event.detail === 0 ? map.getContainer() : null;
  keyboardOrigin?.focus({ preventScroll: true });
  focusStation(index, { keyboardOrigin });
}

function centerStationPopup(feature, keyboardOrigin, colocated = [], { ownCamera = false } = {}) {
  const sequence = focusSequence;
  const [lon, lat] = feature.geometry.coordinates;
  const latLng = L.latLng(lat, lon);
  const targetZoom = Math.max(map.getZoom(), 15);
  const shouldMove = !map.getCenter().equals(latLng) || map.getZoom() !== targetZoom;
  const openPopup = () => {
    const returnTarget = () => keyboardOrigin?.closest("[inert]")
      ? document.getElementById("panelToggle")
      : keyboardOrigin;
    const originHadFocus = keyboardOrigin && document.activeElement === returnTarget();
    const popup = openFittedStationPopup(feature, colocated);
    if (ownCamera) rememberFocusedCamera();
    if (!originHadFocus) return;

    // Leaflet can hide the popup while laying it out. Do not focus a hidden heading.
    const focusDeadline = performance.now() + 500;
    const focusHeading = () => {
      if (sequence !== focusSequence || !map.hasLayer(popup) || document.activeElement !== returnTarget()) return;
      const heading = popup.getElement()?.querySelector(".popup-title");
      if (!heading) return;
      if (getComputedStyle(heading).visibility !== "visible") {
        if (performance.now() < focusDeadline) requestAnimationFrame(focusHeading);
        return;
      }
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      if (document.activeElement !== heading) return;
      popup.once("remove", () => {
        const active = document.activeElement;
        if (active !== document.body && !popup.getElement()?.contains(active)) return;
        const target = returnTarget();
        target.focus();
        if (target === keyboardOrigin) clearSearchResults();
      });
    };
    requestAnimationFrame(focusHeading);
  };
  if (shouldMove && !prefersReducedMotion()) {
    map.once("moveend", () => {
      if (sequence === focusSequence) openPopup();
    });
    map.setView(latLng, targetZoom, { animate: true });
  } else {
    map.setView(latLng, targetZoom, { animate: false });
    openPopup();
  }
}

function chooseSearchResult(index, { keyboard = false } = {}) {
  const result = activeSearchResults[index];
  if (!result) return;
  const route = result.type === "project" ? result.project : result.feature?.properties;
  if (route && !searchAllowsProject(route.code ?? route.project_code, route.stage)) {
    renderSearchResults();
    return;
  }
  addressTool?.close();
  nearbyTool?.close();
  const input = document.getElementById("projectSearch");
  if (keyboard) input.focus();
  clearSearchResults();
  if (result.type === "destination") {
    chooseCuratedDestination(result.card, { frameNearby: true });
    return;
  }
  if (result.type === "project") {
    focusProject(result.project.code, { keyboardOrigin: keyboard ? input : null });
  } else if (result.colocated) {
    const visible = result.colocated.filter(({ properties }) => featureVisible(properties));
    if (!visible.length) return;
    clearDestinationCard();
    focusSequence += 1;
    useSmartInitialFit = false;
    if (isMobileLayout()) setPanelCollapsed(true, { moveFocus: keyboard });
    centerStationPopup(visible[0], keyboard ? input : null, visible);
  } else {
    focusStation(result.index, { keyboardOrigin: keyboard ? input : null });
  }
  if (!keyboard) input.blur();
}

function renderProjectList() {
  if (routeDisclosure) {
    routeDisclosure = null;
    scheduleRouteInspection();
  }
  const current = document.getElementById("currentStageProjects");
  const offstage = document.getElementById("offstageProjects");
  const offstageList = document.getElementById("offstageProjectList");
  current.replaceChildren();
  offstageList.replaceChildren();

  const query = searchQuery(state.searchQuery);
  const sorted = sortedProjects().filter((project) =>
    progressAllows(project.code) &&
    (state.mode !== "service" || projectStatus(project.code, project.stage) === "Đang vận hành") &&
    projectMatches(project, query),
  );

  const stageOff = (project) => state.mode === "planning" && !state.stages[project.stage];
  const hiddenCount = sorted.filter(stageOff).length;
  offstage.hidden = hiddenCount === 0;
  if (!hiddenCount) offstage.open = false;
  document.getElementById("offstageCount").textContent = `(${hiddenCount})`;
  if (!sorted.length) {
    current.innerHTML = state.progress.size
      ? '<p class="empty-state" data-i18n="No routes match the current filters.">Không có tuyến khớp bộ lọc hiện tại.</p>'
      : '<p class="empty-state">Không có tuyến nào khớp với tìm kiếm.</p>';
    return;
  }

  for (const project of sorted) {
    const item = document.createElement("div");
    item.className = "project-item";
    item.classList.toggle("is-focused", state.focusProject === project.code);
    item.dataset.project = project.code;
    const swatchStyle = strokeSwatch(project);
    item.style.setProperty("--project-color", swatchStyle.color);

    const select = document.createElement("label");
    select.className = "project-select";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "project-checkbox";
    const isOffstage = stageOff(project);
    const displayName = projectDisplayName(project.code, project.name);
    checkbox.setAttribute("aria-label", isOffstage
      ? `Bật lớp ${stageLabels[project.stage]} và hiển thị ${displayName}`
      : `Hiển thị ${displayName}`);
    checkbox.setAttribute("aria-describedby", `project-status-${project.code}`);
    checkbox.checked = featureVisible({ project_code: project.code, stage: project.stage });
    checkbox.addEventListener("change", () => {
      if (checkbox.checked && isOffstage) {
        state.stages[project.stage] = true;
        renderStageControls();
      }
      state.projects[project.code] = checkbox.checked;
      const leavingFocus = !checkbox.checked && state.focusProject === project.code;
      if (leavingFocus) state.focusProject = null;
      renderProjectList();
      document.querySelector(`.project-item[data-project="${project.code}"] .project-checkbox`)?.focus();
      if (leavingFocus) renderAfterLeavingFocus();
      else renderMap();
    });

    const swatch = document.createElement("span");
    swatch.className = "project-color" + swatchStyle.pattern;
    swatch.setAttribute("aria-hidden", "true");

    const content = document.createElement("span");
    const length = lengthLabel(linesData.features.find(f => f.properties.project_code === project.code)?.properties);
    const statusText = projectStatus(project.code, project.stage);
    content.innerHTML = `
      <span class="project-title">${escapeHtml(displayName)}</span>
      <span class="project-meta">
        <span class="pill">${escapeHtml(project.code)}</span>
        <span class="pill pill--muted" id="project-status-${escapeHtml(project.code)}">${escapeHtml(statusText)}</span>
        ${project.stage !== "reference" ? `<span class="pill pill--muted">lớp ${escapeHtml(project.stage)}</span>` : ""}
        ${isOffstage ? `<span class="pill pill--muted">Lớp đang tắt</span>` : ""}
        ${length ? `<span class="pill pill--muted">${length}</span>` : ""}
      </span>
      ${project.code === "H.6a" ? `<small class="project-meta" data-i18n="Estimated alignment from the consultation report · Figure 1.1">Hướng tuyến ước tính theo hồ sơ tham vấn · Hình 1.1</small>` : ""}
      ${project.code === CAN_GIO_PROJECT ? `<small class="project-meta">${CAN_GIO_PHASE_ONE} ${CAN_GIO_TRANSFER}</small>` : ""}
    `;

    const focusButton = document.createElement("button");
    focusButton.type = "button";
    focusButton.className = "project-focus";
    focusButton.textContent = state.focusProject === project.code ? "Bỏ zoom" : "Zoom";
    focusButton.setAttribute("aria-pressed", String(state.focusProject === project.code));
    focusButton.setAttribute("aria-label", `${state.focusProject === project.code ? "Bỏ định vị" : "Định vị"}: ${displayName}`);
    focusButton.addEventListener("click", (event) => {
      focusProject(project.code, { toggle: true, keyboardOrigin: event.detail === 0 ? focusButton : null });
      if (!document.getElementById("sidebar").classList.contains("is-collapsed")) {
        document.querySelector(`.project-item[data-project="${project.code}"] .project-focus`)?.focus();
      }
    });

    select.append(checkbox, swatch, content);
    item.append(select, focusButton);

    const line = linesData.features.find(({ properties }) => properties.project_code === project.code);
    if (line) {
      const details = document.createElement("details");
      details.className = "project-details";
      const summary = document.createElement("summary");
      summary.textContent = "Chi tiết tuyến";
      summary.setAttribute("aria-label", `Chi tiết tuyến: ${displayName}`);
      details.append(summary);
      // Native disclosure works with keyboard without interacting with map graphics.
      summary.addEventListener("click", () => {
        if (!details.open && !details.querySelector(".project-details__body")) {
          const body = document.createElement("div");
          body.className = "project-details__body";
          body.innerHTML = lineDetails(line.properties);
          favoritesTool?.syncToggles(body);
          body.addEventListener("click", (event) => {
            const stop = event.target.closest("[data-metro1-stop]");
            if (stop) activateMetro1Stop(event, stop);
          });
          details.append(body);
        }
      });
      details.addEventListener("toggle", () => {
        if (details.open && details.isConnected && featureVisible(line.properties)) routeDisclosure = { props: line.properties };
        else if (routeDisclosure?.props === line.properties) routeDisclosure = null;
        scheduleRouteInspection();
      });
      item.append(details);
    }
    (isOffstage ? offstageList : current).append(item);
  }
}

function resetFilters() {
  journeyTool?.clear();
  addressTool?.close();
  nearbyTool?.close();
  focusSequence += 1;
  restoreViewDefaults();
  if (activeBasemap?.id !== basemapId(defaultBasemap)) unmountBasemap();
  document.getElementById("stationToggle").checked = true;
  document.getElementById("fitToggle").checked = true;
  document.getElementById("projectSearch").value = "";
  clearSearchResults();
  document.getElementById("offstageProjects").open = false;
  if (isMobileLayout()) setPanelCollapsed(true, { moveFocus: true });
  else document.getElementById("metroTitle").focus({ preventScroll: true });
  renderStageControls();
  renderProjectList();
  document.querySelector(".sidebar-scroll").scrollTop = 0;
  renderMap();
  mountBasemap(defaultBasemap);
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    const copied = await Promise.race([
      navigator.clipboard.writeText(text).then(
        () => true,
        () => false,
      ),
      new Promise((resolve) => setTimeout(() => resolve(false), 700)),
    ]);
    if (copied) return;
  }
  const before = document.activeElement;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.tabIndex = -1;
  document.body.appendChild(textarea);
  let copied = false;
  try {
    textarea.select();
    copied = document.execCommand("copy");
  } finally {
    textarea.remove();
    if (document.activeElement === document.body) before?.focus({ preventScroll: true });
  }
  if (!copied) throw new Error("Clipboard unavailable");
}

const shareTextTimers = new WeakMap();

async function shareCurrentView(button, status) {
  if (button.getAttribute("aria-busy") === "true") return;
  clearTimeout(shareTextTimers.get(button));
  const originalText = button.hasAttribute("data-share-station") ? "Chia sẻ ga" : "Chia sẻ";
  syncUrlState();
  button.setAttribute("aria-busy", "true");
  button.textContent = "Đang chép…";
  status.textContent = "";
  try {
    const shareUrl = new URL(window.location.href);
    // A stored EN preference should travel in a deliberately copied link,
    // without editing the visitor's original legacy URL.
    if (window.MetroI18n?.language() === "en" && !window.MetroI18n.explicitLanguage(shareUrl.hash)) {
      const shared = new URLSearchParams(shareUrl.hash.slice(1));
      shared.set("lang", "en");
      shareUrl.hash = shared.toString();
    }
    await copyText(shareUrl.href);
    button.textContent = "Đã chép";
    status.textContent = "Đã chép liên kết bản đồ.";
  } catch {
    button.textContent = "Không chép được";
    status.textContent = "Không chép được. Bạn có thể sao chép địa chỉ từ thanh trình duyệt.";
  } finally {
    button.removeAttribute("aria-busy");
  }
  shareTextTimers.set(button, setTimeout(() => { button.textContent = originalText; }, 1600));
}

function setupShareButton() {
  const button = document.getElementById("shareMap");
  const status = document.getElementById("shareMessage");
  button.addEventListener("click", () => shareCurrentView(button, status));
}

function setupSearch() {
  const input = document.getElementById("projectSearch");
  const results = document.getElementById("searchResults");
  // Some browsers make an overflowing listbox tabbable automatically.
  // Keep the active option in the combobox and let Tab leave the popup.
  results.tabIndex = -1;
  const status = document.createElement("span");
  status.id = "searchStatus";
  status.className = "search-status";
  status.setAttribute("role", "status");
  results.before(status);
  updateSearchAria();

  const closeCard = () => {
    clearDestinationCard();
    input.focus({ preventScroll: true });
    clearSearchResults();
  };
  document.getElementById("destinationClose").addEventListener("click", closeCard);
  document.getElementById("destinationCard").addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    closeCard();
  });
  document.getElementById("destinationShowStation").addEventListener("click", (event) => {
    const index = destinationStationIndex(activeDestination);
    if (index < 0) return;
    const keyboardOrigin = event.detail === 0 ? input : null;
    if (keyboardOrigin) input.focus({ preventScroll: true });
    clearSearchResults();
    focusStation(index, { keyboardOrigin });
  });

  const updateQuery = () => {
    addressTool?.close();
    focusSequence += 1; // A new query supersedes delayed popup movement or focus.
    clearDestinationCard();
    state.searchQuery = input.value;
    renderProjectList();
    renderSearchResults();
    scheduleUrlSync();
  };
  const clearQuery = () => {
    input.value = "";
    updateQuery();
    input.focus({ preventScroll: true });
  };
  input.addEventListener("input", updateQuery);
  document.getElementById("clearProjectSearch").addEventListener("click", clearQuery);
  input.addEventListener("focus", () => {
    if (input.value.trim()) {
      renderSearchResults();
    }
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Tab" && !results.hidden) {
      clearSearchResults();
      return;
    }
    if (event.key === "Escape") {
      if (!input.value && results.hidden) return;
      event.preventDefault();
      event.stopPropagation();
      clearQuery();
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && results.hidden && input.value.trim()) renderSearchResults();
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !results.hidden && activeSearchResults.length) {
      event.preventDefault();
      const down = event.key === "ArrowDown";
      const nextIndex = activeSearchIndex < 0 ? (down ? 0 : activeSearchResults.length - 1)
        : activeSearchIndex + (down ? 1 : -1);
      updateActiveSearchResult(nextIndex);
      return;
    }
    if (event.key === "Enter" && !results.hidden && activeSearchResults.length) {
      event.preventDefault();
      if (activeSearchIndex >= 0) chooseSearchResult(activeSearchIndex, { keyboard: true });
    }
  });
  results.addEventListener("click", (event) => {
    const button = event.target.closest("[data-result-index]");
    if (!button) return;
    chooseSearchResult(Number(button.dataset.resultIndex), { keyboard: event.detail === 0 });
  });
  document.addEventListener("pointerdown", (event) => {
    if (results.hidden || event.target.closest(".search-field") || event.target.closest("#searchResults")) return;
    clearSearchResults();
  });
  document.addEventListener("focusin", (event) => {
    if (results.hidden || event.target.closest(".search-field") || event.target.closest("#searchResults")) return;
    clearSearchResults();
  });
}

function syncPanelState({ deferPopupFit = false } = {}) {
  const sidebar = document.getElementById("sidebar");
  const toggle = document.getElementById("panelToggle");
  const collapsed = sidebar.classList.contains("is-collapsed");
  sidebar.toggleAttribute("inert", collapsed);
  sidebar.setAttribute("aria-hidden", String(collapsed));
  toggle.classList.toggle("is-visible", collapsed);
  toggle.setAttribute("aria-expanded", String(!collapsed));
  toggle.setAttribute("aria-label", collapsed ? "Mở bảng điều khiển: Tìm ga, tuyến hoặc điểm đến" : "Đóng bảng điều khiển");
  document.body.classList.toggle("sidebar-collapsed", collapsed);
  const mobileOpen = isMobileLayout() && !collapsed;
  document.body.classList.toggle("panel-open-mobile", mobileOpen);
  document.documentElement.style.setProperty("--mobile-panel-offset", mobileOpen ? `${Math.ceil(sidebar.getBoundingClientRect().height + 20)}px` : "0px");
  if (!deferPopupFit) refreshPopupOptions(activePopup);
}

function setPanelCollapsed(collapsed, { moveFocus = false, preserveNearbyPicking = false } = {}) {
  const sidebar = document.getElementById("sidebar");
  // On mobile a map drag may request collapse even when picking already closed it.
  if (collapsed && !preserveNearbyPicking && !sidebar.classList.contains("is-collapsed")) {
    addressTool?.close();
    nearbyTool?.drawerClosed();
  }
  const toggle = document.getElementById("panelToggle");
  const hadFocus = sidebar.contains(document.activeElement);
  sidebar.classList.toggle("is-collapsed", collapsed);
  syncPanelState();
  if (collapsed && moveFocus && hadFocus) {
    toggle.focus();
  }
}

function setupPanel() {
  const sidebar = document.getElementById("sidebar");
  const toggle = document.getElementById("panelToggle");
  const close = document.getElementById("panelClose");
  toggle.addEventListener("click", (event) => {
    nearbyTool?.cancelPlacement();
    if (isMobileLayout()) {
      map.closePopup();
    }
    setPanelCollapsed(false);
    const input = document.getElementById("projectSearch");
    // Reopening a sheet with a retained query must not reopen its dropdown
    // on top of the rider tools. A tap can focus the real field explicitly.
    if (!input.disabled && (event.detail === 0 || !input.value.trim())) input.focus({ preventScroll: true });
    else close.focus({ preventScroll: true });
  });
  close.addEventListener("click", () => {
    setPanelCollapsed(true, { moveFocus: true });
  });

  const handle = sidebar.querySelector(".sheet-handle");
  let dragStartY = null;
  let dragDelta = 0;
  const endDrag = (event) => {
    if (dragStartY === null) return;
    dragStartY = null;
    sidebar.classList.remove("is-dragging");
    sidebar.style.transform = "";
    if (event.type === "pointerup" && dragDelta > 72) {
      setPanelCollapsed(true, { moveFocus: true });
    }
    dragDelta = 0;
  };
  handle.addEventListener("pointerdown", (event) => {
    if (!isMobileLayout()) return;
    dragStartY = event.clientY;
    dragDelta = 0;
    sidebar.classList.add("is-dragging");
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener("pointermove", (event) => {
    if (dragStartY === null) return;
    dragDelta = Math.max(0, event.clientY - dragStartY);
    sidebar.style.transform = `translateY(${dragDelta}px)`;
  });
  handle.addEventListener("pointerup", endDrag);
  handle.addEventListener("pointercancel", endDrag);

  if (isMobileLayout()) {
    sidebar.classList.add("is-collapsed");
  }

  const closeOnMapClick = () => {
    if (isMobileLayout()) {
      setPanelCollapsed(true);
    }
  };
  map.on("dragstart", closeOnMapClick);
  map.on("click", closeOnMapClick);

  window.addEventListener("keydown", (event) => {
    const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
    if (event.key === "/" && !typing && !document.getElementById("projectSearch").disabled) {
      event.preventDefault();
      nearbyTool?.cancelPlacement();
      setPanelCollapsed(false);
      document.getElementById("projectSearch").focus();
      return;
    }
    if (event.key === "Escape" && !event.defaultPrevented) {
      const focusedDisclosure = document.activeElement?.closest("details[open]");
      const expanded = focusedDisclosure?.closest("#advancedFilters, #sidebarUtilities")
        ? focusedDisclosure : null;
      if (expanded) {
        event.preventDefault();
        expanded.open = false;
        expanded.querySelector("summary")?.focus();
        return;
      }
      if (document.querySelector(".leaflet-popup")) {
        map.closePopup();
        return;
      }
      if (!sidebar.classList.contains("is-collapsed")) {
        setPanelCollapsed(true, { moveFocus: true });
      }
    }
  });
  syncPanelState();
}

async function fetchNetworkBundle() {
  const response = await fetch(NETWORK_BUNDLE_URL);
  if (!response.ok) {
    throw new Error("Không tải được dữ liệu GeoJSON");
  }
  return response.json();
}

async function loadData() {
  const pending = window.metroBundlePromise;
  window.metroBundlePromise = null;
  const bundle = await (pending || fetchNetworkBundle());
  const features = bundle.features || [];
  linesData = {
    type: "FeatureCollection",
    metadata: bundle.metadata || {},
    features: features.filter((feature) => feature.properties?.feature_type === "line"),
  };
  stationsData = {
    type: "FeatureCollection",
    metadata: bundle.metadata || {},
    features: features.filter((feature) => feature.properties?.feature_type === "station"),
  };
  // Explicit source-backed membership. Co-located H.2a2 and other station pairs
  // are not granted interchange status; an ambiguous/moved fixture fails closed.
  const operating = stationsData.features.filter(({ properties }) =>
    properties.project_code === "H.1a" && properties.station_code === "L101" && normalizedStationName(properties) === "ben thanh",
  );
  const planned = stationsData.features.filter(({ properties }) =>
    properties.project_code === "H.2a1" && properties.station_order === 1 && normalizedStationName(properties) === "ben thanh",
  );
  benthanhInterchange = operating.length === 1 && planned.length === 1 &&
    operating[0].geometry.type === "Point" && planned[0].geometry.type === "Point" &&
    operating[0].geometry.coordinates.length === 2 && planned[0].geometry.coordinates.length === 2 &&
    operating[0].geometry.coordinates.every((coordinate, index) =>
      Number.isFinite(coordinate) && coordinate === planned[0].geometry.coordinates[index])
    ? [operating[0], planned[0]]
    : [];
  shareableStations.clear();
  for (const feature of stationsData.features) {
    const key = stationKey(feature);
    if (key) shareableStations.set(key, shareableStations.has(key) ? null : feature);
  }
  projects = bundle.metadata?.projects || [];
  projectIndex.clear();
  for (const project of projects) {
    projectIndex.set(project.code, project);
  }
  if (!linesData.features.length || !projects.length) {
    throw new Error("Dữ liệu bản đồ không hợp lệ");
  }
  state.projects = Object.fromEntries(projects.map((project) => [project.code, true]));
}

function setupJourneyPlanner() {
  if (!window.MetroJourney) return;
  const highlight = L.layerGroup().addTo(map);
  const orderHighlight = () => {
    highlight.eachLayer(path => path.bringToFront());
    // The routes and stations use Leaflet's shared Canvas. Keep station dots
    // and their hit targets above the noninteractive highlight strokes.
    if (map.hasLayer(stationLayer)) stationLayer.eachLayer(station => station.bringToFront());
  };
  journeyTool = window.MetroJourney.create({
    document,
    stations: stationsData.features,
    lines: linesData.features,
    getScope: () => ({ planning: state.mode === "planning", visible: featureVisible }),
    focusMap: () => map.getContainer().focus({ preventScroll: true }),
    clearMap: () => highlight.clearLayers(),
    orderMap: orderHighlight,
    showOnMap: (journey) => {
      focusSequence += 1;
      clearSearchResults();
      addressTool?.close();
      nearbyTool?.close();
      clearDestinationCard();
      map.closePopup();
      if (isMobileLayout()) setPanelCollapsed(true);
      highlight.clearLayers();
      const bounds = L.latLngBounds();
      journey.segments.forEach(({ leg, points }) => {
        const positions = points.map(([lon, lat]) => [lat, lon]);
        const options = { journeyOverlay: true, interactive: false,
          dashArray: leg.route.planned ? "8 8" : null };
        L.polyline(positions, { ...options, color: "#fff", weight: 9, opacity: .95 }).addTo(highlight);
        L.polyline(positions, { ...options, color: "#9a1568", weight: 5 }).addTo(highlight);
        positions.forEach(position => bounds.extend(position));
        leg.stations.forEach(({ point: [lon, lat] }) => bounds.extend([lat, lon]));
      });
      orderHighlight();
      if (bounds.isValid()) {
        const padding = popupPadding(true);
        const top = map.getContainer().getBoundingClientRect().top;
        for (const id of ["basemapToggle", "fitAllNetwork"]) {
          const control = document.getElementById(id);
          const rect = control.getBoundingClientRect();
          if (rect.height && getComputedStyle(control).visibility !== "hidden") {
            padding.paddingTopLeft[1] = Math.max(padding.paddingTopLeft[1], Math.ceil(rect.bottom - top + 6));
          }
        }
        map.fitBounds(bounds.pad(.08), { animate: false, maxZoom: 16, ...padding });
      }
    },
  });
}

function setupLoadedControls() {
  favoritesTool = window.MetroFavorites?.create({ document, lookup: favoriteRecord, onOpen: openFavorite });
  setupSearch();
  setupShareButton();
  setupJourneyPlanner();
  window.MetroLine1Guide?.create({
    document,
    features: stationsData.features,
    reference: window.MetroLine1Reference,
    canShowOnMap: index => progressAllows(stationsData.features[index]?.properties.project_code),
    onMap: (index) => {
      const mapRegion = map.getContainer();
      mapRegion.focus({ preventScroll: true });
      focusStation(index, { keyboardOrigin: mapRegion });
    },
  });
  nearbyTool = window.MetroNearby?.create({
    map,
    features: stationsData.features,
    isVisible: featureVisible,
    isProgressFiltered: () => state.progress.size > 0,
    isOperating: (props) => projectStatus(props.project_code, props.stage) === "Đang vận hành",
    stationName: stationDisplayName,
    stationMeta: (props) => [props.project_code, projectStationCode(props) || props.station_code,
      projectStatus(props.project_code, props.stage)].filter(Boolean).join(" · "),
    isMobile: isMobileLayout,
    centerPoint: freeViewportCenter,
    onFrame: frameCuratedNearby,
    showDrawer: () => setPanelCollapsed(false),
    hideDrawer: () => setPanelCollapsed(true, { preserveNearbyPicking: true }),
    onChangeAddress: () => addressTool?.open(),
    onOpen: () => {
      addressTool?.close();
      clearDestinationCard();
    },
  });
  const addressKey = document.querySelector('meta[name="metro-address-maptiler-key"]')?.content;
  const addressProvider = window.MetroAddressProvider?.create(addressKey);
  if (nearbyTool && window.MetroAddressSearch) {
    addressTool = window.MetroAddressSearch.create({
      provider: addressProvider,
      showDrawer: () => setPanelCollapsed(false),
      onOpen: () => {
        nearbyTool.close();
        clearDestinationCard();
        clearSearchResults();
      },
      findCurated: findCuratedDestinations,
      landmark: destinationPilot.points.find(({ id }) => id === "landmark-81"),
      onChoose: (result) => result.source === "curated" || result.sources
        ? chooseCuratedDestination(result, { frameNearby: true }) : nearbyTool.dropAddressPin(result),
      onManual: (onCancel) => nearbyTool.pickOnMap(onCancel),
    });
    window.addEventListener("pagehide", () => {
      addressTool.close();
      nearbyTool.cancelPlacement();
      nearbyTool.clearAddressPoint();
    });
  }
  if (nearbyTool) {
    landmarkArt = window.MetroLandmarkArt?.create({
      map, leaflet: L, document, points: destinationPilot.points, stationLayer, lineLayer,
      onExample: ({ lat, lng }) => {
        if (isMobileLayout()) setPanelCollapsed(true, { preserveNearbyPicking: true });
        const zoom = Math.min(18, map.getMaxZoom());
        const offset = freeViewportCenter().subtract(map.getSize().divideBy(2));
        const center = map.unproject(map.project([lat, lng], zoom).subtract(offset), zoom);
        map.setView(center, zoom, { animate: false });
      },
      onChoose: (place, returnFocus) => {
        if (document.body.classList.contains("nearby-picking")) return false;
        addressTool?.close();
        return chooseCuratedDestination(place, { returnFocus });
      },
    });
  }
  map.on("click", openNearbyRouteOnTouch);
  map.getContainer().addEventListener("pointermove", inspectRoutePointer, { passive: true });
  map.getContainer().addEventListener("pointerleave", clearRoutePointer);
  map.getContainer().addEventListener("pointerdown", clearRoutePointer, { passive: true });
  map.on("movestart", clearRoutePointer);
  map.on("moveend", () => {
    syncStationLabelVisibility();
    nearbyTool?.refresh();
    if (routePopup && activePopup) keepRoutePopupVisible(activePopup);
    scheduleRouteInspection();
    scheduleUrlSync();
  });
  map.on("popupopen", (event) => {
    favoritesTool?.syncToggles(event.popup.getElement());
    clearDestinationCard();
    activePopup = event.popup;
    routePopup = routePopupRecords.get(activePopup) || null;
    if (routePopup) routePopup.origin = activePopup.getLatLng();
    clearRoutePointer();
    // A tapped feature lives above the drawer; clear the drawer before positioning its details.
    if (isMobileLayout() && !document.getElementById("sidebar").classList.contains("is-collapsed")) {
      setPanelCollapsed(true);
    } else {
      refreshPopupOptions(activePopup);
    }
    scheduleRouteInspection();
    scheduleUrlSync();
  });
  map.on("popupclose", (event) => {
    if (activePopup === event.popup) {
      activePopup = null;
      routePopup = null;
      routeHover = null;
      scheduleRouteInspection();
      scheduleUrlSync();
    }
  });
  const routeInspectionObserver = new MutationObserver(() => {
    if (routeInspectionBlocked()) clearRoutePointer();
    scheduleRouteInspection();
  });
  routeInspectionObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  const line1Guide = document.getElementById("line1Guide");
  if (line1Guide) routeInspectionObserver.observe(line1Guide, { attributes: true, attributeFilter: ["open"] });
  window.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.defaultPrevented || !routeHover && !routeDisclosure) return;
    clearRoutePointer();
    routeDisclosure = null;
    scheduleRouteInspection();
  });
  // Leaflet invalidates the map dimensions after the window event. Size the
  // popup only when Leaflet has the new viewport, not with its old cached size.
  window.addEventListener("resize", () => syncPanelState({ deferPopupFit: true }));
  map.on("resize", () => {
    refreshPopupOptions(activePopup);
    scheduleRouteInspection();
  });
  document.addEventListener("metro-language-choice", () => { renderedHash = window.location.hash; });
  window.addEventListener("hashchange", applyExternalHash);
  window.addEventListener("popstate", applyExternalHash);
  map.getContainer().addEventListener("click", (event) => {
    const share = event.target.closest("[data-share-station]");
    const popup = activePopup?.getElement();
    const stop = event.target.closest("[data-metro1-stop]");
    if (stop && popup?.contains(stop)) {
      activateMetro1Stop(event, stop);
      return;
    }
    if (share && popup?.contains(share) && stationPopupKeys.has(activePopup)) {
      shareCurrentView(share, popup.querySelector("[data-station-share-status]"));
      return;
    }
    const button = event.target.closest("[data-focus-project]");
    if (!button) return;
    event.preventDefault();
    focusProject(button.dataset.focusProject, { toggle: true });
  });

  document.getElementById("stationToggle").addEventListener("change", (event) => {
    state.showStations = event.target.checked;
    renderMap();
  });
  document.getElementById("fitToggle").addEventListener("change", (event) => {
    state.autoFit = event.target.checked;
    syncAdvancedFilters();
    if (state.autoFit) renderMap();
    else scheduleUrlSync();
  });
  setupNetworkTimeline();
  setupProgressControls();
  document.getElementById("fitAllNetwork")?.addEventListener("click", fitAllVisibleNetwork);
  document.getElementById("restoreLayers").addEventListener("click", restoreVisibleLayers);
  document.getElementById("resetFilters").addEventListener("click", resetFilters);
  for (const id of ["projectSearch", "stationToggle", "fitToggle", "planningMode", "serviceMode", "shareMap", "resetFilters"]) {
    document.getElementById(id).disabled = false;
  }
  document.getElementById("fitAllNetwork").hidden = false;
  document.getElementById("basemapSwitcher").hidden = !basemapPresets.gray;
}

function init() {
  if (!window.L || window.metroStartupFailed) {
    window.showMetroStartupFailure();
    return;
  }
  setupMap();
  setupPanel();
  const loading = document.getElementById("loading");
  const message = document.getElementById("loadingMessage");
  const spinner = document.getElementById("loadingSpinner");
  const retry = document.getElementById("retryLoad");

  async function loadAndStart() {
    const focusWasRetry = document.activeElement === retry;
    retry.disabled = true;
    spinner.hidden = false;
    message.textContent = "Đang tải dữ liệu bản đồ…";
    try {
      await loadData();
    } catch (error) {
      console.warn("Metro bundle unavailable:", error.message);
      if (window.metroStartupFailed) return;
      spinner.hidden = true;
      message.textContent = "Không tải được dữ liệu bản đồ.";
      retry.disabled = false;
      retry.hidden = false;
      if (focusWasRetry && document.activeElement === document.body) retry.focus();
      return;
    }
    if (window.metroStartupFailed) return;
    try {
      setupLoadedControls();
      renderLocationView();
      syncUrlState();
      loading.classList.add("is-hidden");
      if (focusWasRetry && (document.activeElement === document.body || document.activeElement === retry)) {
        const focusTarget = document.getElementById("sidebar").classList.contains("is-collapsed")
          ? document.getElementById("panelToggle")
          : document.getElementById("projectSearch");
        focusTarget.focus({ preventScroll: true });
      }
    } catch (error) {
      console.error(error);
      window.showMetroStartupFailure();
    }
  }

  retry.addEventListener("click", loadAndStart);
  loadAndStart();
}

init();
