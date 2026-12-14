const stageOrder = ["2030", "2035", "2045", "reference"];
const stageLabels = {
  "2030": "2030",
  "2035": "2035",
  "2045": "2045",
  reference: "Tham khảo",
};

// Sourced status snapshot (see “Status and station evidence” in README).
const AUDITED_PROJECT_STATUS = new Map([
  ["H.1a", "Đang vận hành"],
  ["H.2a1", "Đang thi công"],
  ["H.2a2", "Đã khởi công"],
  ["H.12", "Đang thi công"],
  ["H.2b", "Chuẩn bị khởi công"],
  ["B.1", "Chuẩn bị khởi công"],
  ["B.2", "Chuẩn bị khởi công"],
  ["H.6a", "Chuẩn bị khởi công"],
  ["TT.LT", "Chuẩn bị khởi công"],
]);

const CAN_GIO_PROJECT = "H.12";
const CAN_GIO_PHASE_ONE = "Giai đoạn 1: ga Bến Thành và ga Cần Giờ.";
const CAN_GIO_TRANSFER = "Dự kiến kết nối Metro số 1 tại Bến Thành.";

function projectStatus(projectCode, stage) {
  return AUDITED_PROJECT_STATUS.get(projectCode) ?? (stage === "reference" ? "Lớp tham khảo" : "Chưa xác minh vận hành");
}

const state = {
  stages: { "2030": true, "2035": false, "2045": false, reference: false },
  projects: {},
  showStations: true,
  autoFit: true,
  searchQuery: "",
  focusProject: null,
};

const mapZoomLimits = { minZoom: 0, maxZoom: 20 };
const map = L.map("map", {
  ...mapZoomLimits,
  zoomControl: false,
  preferCanvas: true,
  zoomAnimation: !prefersReducedMotion(),
});

L.control.zoom({ position: "bottomright" }).addTo(map);
L.control.scale({ position: "bottomright", imperial: false }).addTo(map);

const esriAttribution =
  'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
L.layerGroup([
  L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    { ...mapZoomLimits, attribution: esriAttribution },
  ),
  L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
    mapZoomLimits,
  ),
]).addTo(map);

const lineCasingLayer = L.layerGroup().addTo(map);
const lineLayer = L.layerGroup().addTo(map);
const stationLayer = L.layerGroup().addTo(map);
const stationLabelLayer = L.layerGroup().addTo(map);

let linesData;
let stationsData;
let projects = [];
const projectIndex = new Map();
const stationSearchTextCache = new WeakMap();

const fmtKm = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

const NETWORK_BUNDLE_URL = window.METRO_NETWORK_BUNDLE_URL || "./data/metro-network-bundle.geojson";
const INITIAL_VIEW_EXCLUDED_PROJECTS = new Set(["H.12"]);
const INITIAL_MOBILE_VIEW_PROJECTS = new Set(["H.1a", "H.2a1", "H.2a2", "H.6a"]);

let useSmartInitialFit = true;
let activeSearchResults = [];
let activeSearchIndex = 0;
let initialUrlView = null;
let urlStateReady = false;
let urlSyncTimer = null;
let activePopup = null;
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
    .replace(/\s+/g, " ");
}

function stationDisplayName(props) {
  return props.station_name || `${props.project_code} · ${props.station_category || "Ga"}`;
}

function stationLabelText(props, { detailed = true } = {}) {
  return props.station_name
    ? `${detailed && props.station_code ? `${props.station_code} · ` : ""}${props.station_name}`
    : stationDisplayName(props);
}

function projectLength(code) {
  const feature = linesData.features.find((item) => item.properties.project_code === code);
  return feature?.properties?.length_km_source;
}

function geometryToLatLngs(geometry) {
  const convertLine = (line) => line.map(([lon, lat]) => [lat, lon]);
  if (geometry.type === "LineString") return convertLine(geometry.coordinates);
  if (geometry.type === "MultiLineString") return geometry.coordinates.map(convertLine);
  return [];
}

function featureVisible(props) {
  return Boolean(state.stages[props.stage] && state.projects[props.project_code] !== false);
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isMobileLayout() {
  return window.matchMedia("(max-width: 760px)").matches;
}

function popupMaxWidth() {
  return Math.min(340, Math.max(230, window.innerWidth - 84));
}

function popupOptions() {
  const padding = fitPadding();
  return {
    maxWidth: popupMaxWidth(),
    autoPanPaddingTopLeft: L.point(...padding.paddingTopLeft),
    autoPanPaddingBottomRight: L.point(...padding.paddingBottomRight),
  };
}

function refreshPopupOptions(popup) {
  if (!popup) return;
  Object.assign(popup.options, popupOptions());
  popup.update();
}

function lineStyle(props, casing = false) {
  const active = props.stage === "2030";
  const focused = !state.focusProject || props.project_code === state.focusProject;
  const emphasized = state.focusProject === props.project_code;
  const weight = (active ? 5 : 4) + (emphasized ? 1.2 : 0);
  const depotConnection = props.line_role === "depot_connection";
  const baseOpacity = depotConnection ? 0.62 : props.stage === "reference" ? 0.55 : 0.9;
  return {
    color: casing ? "rgba(255,255,255,.86)" : props.color || "#607d8b",
    weight: casing ? weight + 4 : depotConnection ? Math.max(2, weight - 1.5) : focused ? weight : Math.max(2, weight - 1.2),
    opacity: casing ? (focused ? 0.78 : 0.14) : focused ? baseOpacity : 0.16,
    dashArray: casing ? null : depotConnection ? "5 7" : props.stage === "2030" ? null : props.stage === "reference" ? "3 8" : "9 7",
    lineCap: "round",
    lineJoin: "round",
    interactive: !casing,
  };
}

function linePopup(props) {
  const rows = [
    ["Mã tuyến", props.project_code],
    ["Mốc quy hoạch", props.stage === "reference" ? "Tham khảo" : `Đến ${props.stage}`],
    ["Chiều dài", props.length_km_source ? `${fmtKm.format(props.length_km_source)} km` : props.geometry_length_km ? `≈${fmtKm.format(props.geometry_length_km)} km` : "—"],
    ["Tiến độ", props.schedule || "—"],
    ["Trạng thái", props.status || "—"],
    ["Quyết định", props.approval_decision || "—"],
  ];
  if (props.passenger_geometry_length_km) {
    rows.splice(3, 0, ["Geometry đoạn chở khách", `≈${fmtKm.format(props.passenger_geometry_length_km)} km`]);
    rows.splice(4, 0, ["Nhánh depot", `≈${fmtKm.format(props.depot_connection_length_km)} km`]);
  }
  const phaseNote = props.project_code === CAN_GIO_PROJECT
    ? `<p class="popup-note">${CAN_GIO_PHASE_ONE} ${CAN_GIO_TRANSFER} Bốn điểm GIS không tên chưa đối chiếu được với hồ sơ dự án nên không hiển thị. <a href="https://tphcm.baochinhphu.vn/tphcm-chap-thuan-nha-dau-tu-tuyen-metro-ben-thanh-can-gio-101251208152338709.htm" target="_blank" rel="noreferrer">Phạm vi đầu tư</a> · <a href="https://tphcm.baochinhphu.vn/tang-toc-thi-cong-tuyen-duong-sat-ben-thanh-can-gio-101261030163133862.htm" target="_blank" rel="noreferrer">Kết nối Bến Thành</a>.</p>`
    : "";
  const sourceLink = props.source_url?.startsWith("https://")
    ? `<p class="popup-note">Nguồn chi tiết: <a href="${escapeHtml(props.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(props.source || "tài liệu nguồn")}</a>.</p>`
    : "";
  return `
    <h3 class="popup-title">${escapeHtml(props.line_name || props.project_name)}</h3>
    <dl class="popup-grid">
      ${rows.map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}
    </dl>
    ${sourceLink}
    ${phaseNote}
    <div class="popup-actions"><button class="popup-action" type="button" data-focus-project="${escapeHtml(props.project_code)}">${state.focusProject === props.project_code ? "Bỏ zoom tuyến" : "Zoom tuyến"}</button></div>
    <p class="popup-note">Geometry là lớp quy hoạch/thiết kế tham khảo; không dùng như tim tuyến thi công hoặc ranh thu hồi.</p>
  `;
}

function stationPopup(props) {
  const rows = [
    ["Tên ga", props.station_name || "—"],
    props.project_station_code
      ? ["Mã trong hồ sơ dự án", props.project_station_code]
      : ["Mã ga", props.station_code || "—"],
    ["Tuyến", `${props.project_code} · ${props.project_name}`],
    ["Trạng thái tuyến", projectStatus(props.project_code, props.stage)],
    ["Loại", props.station_category || "—"],
    ["Kết cấu", props.station_structure?.trim() || "—"],
    ["Mốc quy hoạch", props.stage === "reference" ? "Tham khảo" : `Đến ${props.stage}`],
    ["Quyết định", props.approval_decision || "—"],
  ];
  if (props.chainage) {
    rows.splice(2, 0, ["Lý trình", props.chainage]);
  }
  if (props.location_note) {
    rows.splice(3, 0, ["Vị trí mô tả", props.location_note]);
  }
  const codeNote = props.project_station_code_source_url?.startsWith("https://")
    ? `<p class="popup-note"><a href="${escapeHtml(props.project_station_code_source_url)}" target="_blank" rel="noreferrer">Nguồn mã dự án</a>. Mã này không xác nhận ký hiệu trên biển ga khi khai thác.</p>`
    : "";
  const note = props.station_name
    ? `${props.source || "Nguồn bổ sung"}; ${props.position_method || "vị trí tham khảo"}.`
    : "Lớp GIS không cung cấp tên ga cho điểm này.";
  return `
    <h3 class="popup-title">${escapeHtml(props.station_name || "Điểm ga/stop")}</h3>
    <dl class="popup-grid">
      ${rows.map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}
    </dl>
    <div class="popup-actions"><button class="popup-action" type="button" data-focus-project="${escapeHtml(props.project_code)}">${state.focusProject === props.project_code ? "Bỏ zoom tuyến" : "Zoom tuyến"}</button></div>
    ${codeNote}
    <p class="popup-note">${escapeHtml(note)}</p>
  `;
}

function includeInSmartInitialView(projectCode) {
  if (isMobileLayout()) {
    return INITIAL_MOBILE_VIEW_PROJECTS.has(projectCode);
  }
  return !INITIAL_VIEW_EXCLUDED_PROJECTS.has(projectCode);
}

function renderMap({ skipFit = false, forceFit = false } = {}) {
  map.closePopup();
  lineCasingLayer.clearLayers();
  lineLayer.clearLayers();
  stationLayer.clearLayers();
  stationLabelLayer.clearLayers();

  const bounds = L.latLngBounds();
  const smartInitialFit =
    useSmartInitialFit &&
    !state.focusProject &&
    state.stages["2030"] &&
    !state.stages["2035"] &&
    !state.stages["2045"] &&
    !state.stages.reference;

  const shouldFit = !skipFit && (forceFit || state.autoFit || smartInitialFit);
  const popupLayerOptions = popupOptions();
  const visibleLineFeatures = linesData.features.filter((feature) => featureVisible(feature.properties));
  if (state.focusProject) {
    visibleLineFeatures.sort((a, b) => Number(a.properties.project_code === state.focusProject) - Number(b.properties.project_code === state.focusProject));
  }

  for (const feature of visibleLineFeatures) {
    const props = feature.properties;

    const latLngs = geometryToLatLngs(feature.geometry);
    const casing = L.polyline(latLngs, { ...lineStyle(props, true), interactive: false });
    const layer = L.polyline(latLngs, lineStyle(props));
    layer.bindPopup(() => linePopup(props), popupLayerOptions);
    casing.addTo(lineCasingLayer);
    layer.addTo(lineLayer);

    const includeInFit =
      (!state.focusProject || props.project_code === state.focusProject) &&
      (!smartInitialFit || includeInSmartInitialView(props.project_code));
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

    for (const feature of visibleStationFeatures) {
      const props = feature.properties;
      const [lon, lat] = feature.geometry.coordinates;
      const active = props.stage === "2030";
      const focused = !state.focusProject || props.project_code === state.focusProject;
      const marker = L.circleMarker([lat, lon], {
        radius: active ? 5 : 4,
        color: "#1f2937",
        weight: 1.4,
        opacity: focused ? 1 : 0.22,
        fillColor: props.color || "#ffffff",
        fillOpacity: focused ? 0.95 : 0.24,
      });
      marker.bindTooltip(escapeHtml(stationLabelText(props)), {
        direction: "top",
        offset: [0, -5],
        permanent: false,
        className: props.station_name ? "station-label station-hover-label" : undefined,
      });
      marker.bindPopup(() => stationPopup(props), popupLayerOptions);
      marker.addTo(stationLayer);

      const includeInFit =
        (!state.focusProject || props.project_code === state.focusProject) &&
        (!smartInitialFit || includeInSmartInitialView(props.project_code));
      if (shouldFit && includeInFit) {
        bounds.extend([lat, lon]);
      }
    }
  }

  if (shouldFit && bounds.isValid()) {
    map.fitBounds(bounds.pad(0.08), { animate: false, ...fitPadding() });
  }
  if (smartInitialFit) {
    useSmartInitialFit = false;
  }
  syncStationLabelVisibility();
  scheduleUrlSync();
}

function syncStationLabelVisibility() {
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
  const collapsed = sidebar?.classList.contains("is-collapsed");
  if (isMobileLayout()) {
    const bottomPanel = collapsed ? 70 : Math.round(window.innerHeight * 0.64) + 28;
    return { paddingTopLeft: [12, 64], paddingBottomRight: [12, bottomPanel] };
  }
  return {
    paddingTopLeft: [collapsed ? 24 : 430, 24],
    paddingBottomRight: [30, 70],
  };
}

function applyInitialUrlState() {
  const hash = window.location.hash.replace(/^#/, "");
  if (!hash) return;
  const params = new URLSearchParams(hash);

  const selectedStages = (params.get("stages") || "").split(",").filter((stage) => stageOrder.includes(stage));
  if (params.has("stages")) {
    for (const stage of stageOrder) {
      state.stages[stage] = selectedStages.includes(stage);
    }
  }

  const hiddenProjects = new Set((params.get("hide") || "").split(",").filter(Boolean));
  if (hiddenProjects.size) {
    for (const project of projects) {
      state.projects[project.code] = !hiddenProjects.has(project.code);
    }
  }

  if (params.get("stations") === "0") {
    state.showStations = false;
    document.getElementById("stationToggle").checked = false;
  }
  if (params.get("fit") === "0") {
    state.autoFit = false;
    document.getElementById("fitToggle").checked = false;
  }

  const query = params.get("q");
  if (query) {
    state.searchQuery = query;
    document.getElementById("projectSearch").value = query;
  }

  const focus = params.get("focus");
  if (focus && projectByCode(focus)) {
    revealProject(focus);
    state.focusProject = focus;
    useSmartInitialFit = false;
  }

  const latParam = params.get("lat");
  const lngParam = params.get("lng");
  const zoomParam = params.get("z");
  if (latParam && lngParam && zoomParam) {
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
}

function scheduleUrlSync() {
  if (!urlStateReady) return;
  clearTimeout(urlSyncTimer);
  urlSyncTimer = setTimeout(syncUrlState, 140);
}

function syncUrlState() {
  if (!urlStateReady) return;
  const params = new URLSearchParams();
  const center = map.getCenter();
  params.set("z", String(Math.round(map.getZoom())));
  params.set("lat", center.lat.toFixed(5));
  params.set("lng", center.lng.toFixed(5));
  params.set("stages", stageOrder.filter((stage) => state.stages[stage]).join(","));
  const hidden = projects.filter((project) => state.projects[project.code] === false).map((project) => project.code);
  if (hidden.length) params.set("hide", hidden.join(","));
  if (state.focusProject) params.set("focus", state.focusProject);
  if (state.searchQuery.trim()) params.set("q", state.searchQuery.trim());
  if (!state.showStations) params.set("stations", "0");
  if (!state.autoFit) params.set("fit", "0");
  window.history.replaceState(null, "", `${window.location.pathname}#${params.toString()}`);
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
      if (!state.stages[stage] && focusedProject?.stage === stage) {
        state.focusProject = null;
      }
      renderStageControls();
      if (event.detail === 0) {
        document.querySelector(`.stage-button[data-stage="${stage}"]`)?.focus();
      }
      renderProjectList();
      renderMap();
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

function stationSearchText(feature) {
  if (stationSearchTextCache.has(feature)) {
    return stationSearchTextCache.get(feature);
  }
  const props = feature.properties;
  const project = projectByCode(props.project_code);
  const text = normalizeText([
    props.station_name,
    props.station_code,
    props.project_station_code,
    props.chainage,
    props.location_note,
    props.project_code,
    props.project_name,
    project?.name,
  ].filter(Boolean).join(" "));
  stationSearchTextCache.set(feature, text);
  return text;
}

function projectMatches(project, query) {
  if (!query) return true;
  if (normalizeText(`${project.code} ${project.name}`).includes(query)) return true;
  return stationsData.features.some((feature) => feature.properties.project_code === project.code && stationSearchText(feature).includes(query));
}

function matchingStations(query) {
  return stationsData.features
    .map((feature, index) => ({ feature, index }))
    .filter(({ feature }) => {
      const props = feature.properties;
      return props.station_name && stationSearchText(feature).includes(query);
    });
}

function textMatchScore(text, query) {
  const value = normalizeText(text);
  if (!value.includes(query)) return 99;
  if (value === query) return 0;
  if (value.startsWith(query)) return 1;
  if (value.split(/[^a-z0-9]+/).some((word) => word.startsWith(query))) return 2;
  return 3;
}

function projectSearchScore(project, query) {
  const direct = Math.min(textMatchScore(project.code, query), textMatchScore(project.name, query));
  if (direct < 99) return direct;
  return stationsData.features.some((feature) => feature.properties.project_code === project.code && stationSearchText(feature).includes(query)) ? 4 : 99;
}

function stationSearchScore(feature, query) {
  const props = feature.properties;
  return Math.min(
    textMatchScore(props.station_code, query),
    textMatchScore(props.project_station_code, query),
    textMatchScore(props.station_name, query),
    textMatchScore(props.chainage, query),
    textMatchScore(props.location_note, query),
    textMatchScore(props.project_name, query) + 1,
  );
}

function renderSearchResults() {
  const container = document.getElementById("searchResults");
  const query = normalizeText(state.searchQuery.trim());
  container.innerHTML = "";
  activeSearchResults = [];
  activeSearchIndex = 0;
  if (!query) {
    container.hidden = true;
    updateSearchAria();
    return;
  }

  const projectResults = sortedProjects()
    .filter((project) => projectMatches(project, query))
    .map((project) => ({ type: "project", project, score: projectSearchScore(project, query) }));
  const stationResults = matchingStations(query).map(({ feature, index }) => ({
    type: "station",
    feature,
    index,
    score: stationSearchScore(feature, query),
  }));
  activeSearchResults = [...projectResults, ...stationResults]
    .sort((a, b) => a.score - b.score || (a.type === b.type ? 0 : a.type === "project" ? -1 : 1))
    .slice(0, 8);

  if (!activeSearchResults.length) {
    container.innerHTML = '<p class="search-empty">Không tìm thấy tuyến hoặc ga phù hợp.</p>';
    container.hidden = false;
    updateSearchAria();
    return;
  }

  activeSearchResults.forEach((result, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "search-result";
    button.classList.toggle("is-active", index === activeSearchIndex);
    button.dataset.resultIndex = index;
    button.id = `search-result-${index}`;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", String(index === activeSearchIndex));
    if (result.type === "project") {
      const project = result.project;
      button.innerHTML = `
        <span class="result-swatch" style="--result-color:${escapeHtml(project.color)}"></span>
        <span class="result-main"><strong>${escapeHtml(project.name)}</strong><small>${escapeHtml(projectStatus(project.code, project.stage))} · ${escapeHtml(project.code)}${project.stage === "reference" ? "" : ` · mục tiêu ${escapeHtml(project.stage)}`}</small></span>
      `;
    } else {
      const props = result.feature.properties;
      button.innerHTML = `
        <span class="result-swatch result-swatch--station" style="--result-color:${escapeHtml(props.color || "#007aff")}"></span>
        <span class="result-main"><strong>${escapeHtml(props.station_name)}</strong><small>${escapeHtml(projectStatus(props.project_code, props.stage))} · ${escapeHtml(props.project_station_code || props.station_code || props.project_code)} · ${escapeHtml(props.project_name)}</small></span>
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
  input.setAttribute("aria-expanded", String(!container.hidden));
  if (!container.hidden && activeSearchResults.length) {
    input.setAttribute("aria-activedescendant", `search-result-${activeSearchIndex}`);
  } else {
    input.removeAttribute("aria-activedescendant");
  }
}

function clearSearchResults() {
  const container = document.getElementById("searchResults");
  activeSearchResults = [];
  activeSearchIndex = 0;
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
      button.scrollIntoView({ block: "nearest" });
    }
  });
  updateSearchAria();
}

function revealProject(code) {
  const project = projectByCode(code);
  if (!project) return;
  state.stages[project.stage] = true;
  state.projects[code] = true;
}

function focusProject(code, { toggle = false } = {}) {
  focusSequence += 1;
  const nextFocus = toggle && state.focusProject === code ? null : code;
  if (nextFocus) {
    revealProject(nextFocus);
  }
  state.focusProject = nextFocus;
  if (nextFocus && isMobileLayout()) {
    setPanelCollapsed(true);
  }
  useSmartInitialFit = false;
  renderStageControls();
  renderProjectList();
  renderMap({ forceFit: Boolean(nextFocus) });
}

function focusStation(index, { keyboardOrigin = null } = {}) {
  focusSequence += 1;
  const sequence = focusSequence;
  const feature = stationsData.features[index];
  if (!feature) return;
  const props = feature.properties;
  revealProject(props.project_code);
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
  const [lon, lat] = feature.geometry.coordinates;
  const latLng = L.latLng(lat, lon);
  const targetZoom = Math.max(map.getZoom(), 15);
  const shouldMove = !map.getCenter().equals(latLng) || map.getZoom() !== targetZoom;
  const openPopup = () => {
    const returnTarget = () => keyboardOrigin?.closest("[inert]")
      ? document.getElementById("panelToggle")
      : keyboardOrigin;
    const originHadFocus = keyboardOrigin && document.activeElement === returnTarget();
    const popup = L.popup(popupOptions()).setLatLng(latLng).setContent(stationPopup(props)).openOn(map);
    if (!originHadFocus) return;

    // Leaflet can hide the popup while laying it out. Do not focus a hidden heading.
    const focusDeadline = performance.now() + 500;
    const focusHeading = () => {
      if (!map.hasLayer(popup) || document.activeElement !== returnTarget()) return;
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
      if (sequence === focusSequence && state.focusProject === props.project_code) {
        openPopup();
      }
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
  const input = document.getElementById("projectSearch");
  if (keyboard && result.type === "station") {
    input.focus();
    clearSearchResults();
    focusStation(result.index, { keyboardOrigin: input });
    return;
  }
  if (result.type === "project") {
    focusProject(result.project.code);
  } else {
    focusStation(result.index);
  }
  clearSearchResults();
  input.blur();
}

function renderProjectList() {
  const container = document.getElementById("projectList");
  container.innerHTML = "";

  const query = normalizeText(state.searchQuery.trim());
  const sorted = sortedProjects().filter((project) => projectMatches(project, query));

  if (!sorted.length) {
    container.innerHTML = '<p class="empty-state">Không có tuyến nào khớp với tìm kiếm.</p>';
    return;
  }

  for (const project of sorted) {
    const item = document.createElement("div");
    item.className = "project-item";
    item.classList.toggle("is-focused", state.focusProject === project.code);
    item.dataset.project = project.code;
    item.style.setProperty("--project-color", project.color);

    const select = document.createElement("label");
    select.className = "project-select";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "project-checkbox";
    checkbox.setAttribute("aria-label", `Hiển thị ${project.name}`);
    checkbox.setAttribute("aria-describedby", `project-status-${project.code}`);
    checkbox.checked = state.projects[project.code] !== false;
    checkbox.addEventListener("change", () => {
      state.projects[project.code] = checkbox.checked;
      if (!checkbox.checked && state.focusProject === project.code) {
        state.focusProject = null;
      }
      renderProjectList();
      document.querySelector(`.project-item[data-project="${project.code}"] .project-checkbox`)?.focus();
      renderMap();
    });

    const swatch = document.createElement("span");
    swatch.className = "project-color";
    swatch.setAttribute("aria-hidden", "true");

    const content = document.createElement("span");
    const length = projectLength(project.code);
    const statusText = projectStatus(project.code, project.stage);
    content.innerHTML = `
      <span class="project-title">${escapeHtml(project.name)}</span>
      <span class="project-meta">
        <span class="pill">${escapeHtml(project.code)}</span>
        <span class="pill pill--muted" id="project-status-${escapeHtml(project.code)}">${escapeHtml(statusText)}</span>
        ${project.stage !== "reference" ? `<span class="pill pill--muted">mục tiêu ${escapeHtml(project.stage)}</span>` : ""}
        ${length ? `<span class="pill pill--muted">${fmtKm.format(length)} km</span>` : ""}
      </span>
      ${project.code === CAN_GIO_PROJECT ? `<small class="project-meta">${CAN_GIO_PHASE_ONE} ${CAN_GIO_TRANSFER}</small>` : ""}
    `;

    const focusButton = document.createElement("button");
    focusButton.type = "button";
    focusButton.className = "project-focus";
    focusButton.textContent = state.focusProject === project.code ? "Bỏ zoom" : "Zoom";
    focusButton.setAttribute("aria-pressed", String(state.focusProject === project.code));
    focusButton.setAttribute("aria-label", `${state.focusProject === project.code ? "Bỏ định vị" : "Định vị"} tuyến ${project.name}`);
    focusButton.addEventListener("click", () => {
      focusProject(project.code, { toggle: true });
      if (!document.getElementById("sidebar").classList.contains("is-collapsed")) {
        document.querySelector(`.project-item[data-project="${project.code}"] .project-focus`)?.focus();
      }
    });

    select.append(checkbox, swatch, content);
    item.append(select, focusButton);
    container.appendChild(item);
  }
}

function resetFilters() {
  state.stages = { "2030": true, "2035": false, "2045": false, reference: false };
  state.projects = Object.fromEntries(projects.map((project) => [project.code, true]));
  state.showStations = true;
  state.autoFit = true;
  state.searchQuery = "";
  state.focusProject = null;
  useSmartInitialFit = true;
  document.getElementById("stationToggle").checked = true;
  document.getElementById("fitToggle").checked = true;
  document.getElementById("projectSearch").value = "";
  clearSearchResults();
  renderStageControls();
  renderProjectList();
  renderMap();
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
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) {
    throw new Error("Clipboard unavailable");
  }
}

function setupShareButton() {
  const button = document.getElementById("shareMap");
  const originalText = button.textContent;
  button.addEventListener("click", async () => {
    syncUrlState();
    button.textContent = "Đang chép…";
    try {
      await copyText(window.location.href);
      button.textContent = "Đã chép";
    } catch {
      button.textContent = "Không chép được";
    }
    setTimeout(() => {
      button.textContent = originalText;
    }, 1600);
  });
}

function setupSearch() {
  const input = document.getElementById("projectSearch");
  const results = document.getElementById("searchResults");

  input.addEventListener("input", () => {
    state.searchQuery = input.value;
    renderProjectList();
    renderSearchResults();
    scheduleUrlSync();
  });
  input.addEventListener("focus", () => {
    if (input.value.trim()) {
      renderSearchResults();
    }
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!input.value && results.hidden) return;
      event.stopPropagation();
      input.value = "";
      state.searchQuery = "";
      renderProjectList();
      renderSearchResults();
      scheduleUrlSync();
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !results.hidden && activeSearchResults.length) {
      event.preventDefault();
      updateActiveSearchResult(activeSearchIndex + (event.key === "ArrowDown" ? 1 : -1));
      return;
    }
    if (event.key === "Enter" && !results.hidden && activeSearchResults.length) {
      event.preventDefault();
      chooseSearchResult(activeSearchIndex, { keyboard: true });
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

function syncPanelState() {
  const sidebar = document.getElementById("sidebar");
  const toggle = document.getElementById("panelToggle");
  const collapsed = sidebar.classList.contains("is-collapsed");
  sidebar.toggleAttribute("inert", collapsed);
  sidebar.setAttribute("aria-hidden", String(collapsed));
  toggle.classList.toggle("is-visible", collapsed);
  toggle.setAttribute("aria-expanded", String(!collapsed));
  toggle.setAttribute("aria-label", collapsed ? "Mở bảng điều khiển" : "Đóng bảng điều khiển");
  const mobileOpen = isMobileLayout() && !collapsed;
  document.body.classList.toggle("panel-open-mobile", mobileOpen);
  document.documentElement.style.setProperty("--mobile-panel-offset", mobileOpen ? `${Math.ceil(sidebar.getBoundingClientRect().height + 20)}px` : "0px");
  refreshPopupOptions(activePopup);
}

function setPanelCollapsed(collapsed, { moveFocus = false } = {}) {
  const sidebar = document.getElementById("sidebar");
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
    if (isMobileLayout()) {
      map.closePopup();
    }
    setPanelCollapsed(false);
    if (event.detail === 0) {
      close.focus();
    }
  });
  close.addEventListener("click", () => {
    setPanelCollapsed(true, { moveFocus: true });
  });

  const handle = sidebar.querySelector(".sheet-handle");
  let dragStartY = null;
  let dragDelta = 0;
  const endDrag = () => {
    if (dragStartY === null) return;
    dragStartY = null;
    sidebar.classList.remove("is-dragging");
    sidebar.style.transform = "";
    if (dragDelta > 72) {
      setPanelCollapsed(true);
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
    if (event.key === "/" && !typing) {
      event.preventDefault();
      setPanelCollapsed(false);
      document.getElementById("projectSearch").focus();
      return;
    }
    if (event.key === "Escape") {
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
  const bundle = await (window.metroBundlePromise || fetchNetworkBundle());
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

async function init() {
  try {
    await loadData();
    applyInitialUrlState();
    setupPanel();
    renderStageControls();
    renderProjectList();
    renderSearchResults();
    setupSearch();
    setupShareButton();
    renderMap({ forceFit: Boolean(state.focusProject), skipFit: Boolean(initialUrlView) });
    if (initialUrlView) {
      map.setView([initialUrlView.lat, initialUrlView.lng], initialUrlView.zoom, { animate: false });
      initialUrlView = null;
    }
    if (!Number.isFinite(map.getZoom())) {
      map.setView([10.7769, 106.7009], 11, { animate: false });
    }
    urlStateReady = true;
    syncUrlState();
    syncStationLabelVisibility();
    map.on("moveend", () => {
      syncStationLabelVisibility();
      scheduleUrlSync();
    });
    map.on("popupopen", (event) => {
      activePopup = event.popup;
      refreshPopupOptions(activePopup);
    });
    map.on("popupclose", (event) => {
      if (activePopup === event.popup) {
        activePopup = null;
      }
    });
    window.addEventListener("resize", () => {
      syncPanelState();
      refreshPopupOptions(activePopup);
    });
    map.getContainer().addEventListener("click", (event) => {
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
      if (state.autoFit) {
        renderMap();
      } else {
        scheduleUrlSync();
      }
    });
    document.getElementById("resetFilters").addEventListener("click", resetFilters);
  } catch (error) {
    console.error(error);
    document.getElementById("loading").textContent = "Không tải được dữ liệu. Vui lòng thử lại.";
    return;
  }
  document.getElementById("loading").classList.add("is-hidden");
}

init();
