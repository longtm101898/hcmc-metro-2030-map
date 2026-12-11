const stageOrder = ["2030", "2035", "2045", "reference"];
const stageLabels = {
  "2030": "2030",
  "2035": "2035",
  "2045": "2045",
  reference: "Tham khảo",
};

const state = {
  stages: { "2030": true, "2035": false, "2045": false, reference: false },
  projects: {},
  showStations: true,
  autoFit: true,
};

const map = L.map("map", {
  zoomControl: false,
  preferCanvas: true,
});

L.control.zoom({ position: "bottomright" }).addTo(map);
L.control.scale({ position: "bottomright", imperial: false }).addTo(map);

const esriAttribution =
  'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
L.layerGroup([
  L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    { maxZoom: 20, attribution: esriAttribution },
  ),
  L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
    { maxZoom: 20 },
  ),
]).addTo(map);

const lineLayer = L.layerGroup().addTo(map);
const stationLayer = L.layerGroup().addTo(map);

let linesData;
let stationsData;
let projects = [];

const fmtKm = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function projectLength(code) {
  const feature = linesData.features.find((item) => item.properties.project_code === code);
  return feature?.properties?.length_km_source;
}

function featureVisible(props) {
  return Boolean(state.stages[props.stage] && state.projects[props.project_code] !== false);
}

function lineStyle(props, casing = false) {
  const active = props.stage === "2030";
  const weight = active ? 5 : 4;
  const depotConnection = props.line_role === "depot_connection";
  return {
    color: casing ? "rgba(255,255,255,.86)" : props.color || "#607d8b",
    weight: casing ? weight + 4 : depotConnection ? Math.max(2, weight - 1.5) : weight,
    opacity: casing ? 0.75 : depotConnection ? 0.62 : props.stage === "reference" ? 0.55 : 0.9,
    dashArray: casing ? null : depotConnection ? "5 7" : props.stage === "2030" ? null : props.stage === "reference" ? "3 8" : "9 7",
    lineCap: "round",
    lineJoin: "round",
    interactive: !casing,
  };
}

function linePopup(props) {
  const rows = [
    ["Mã tuyến", props.project_code],
    ["Giai đoạn", props.stage === "reference" ? "Tham khảo" : `Đến ${props.stage}`],
    ["Chiều dài", props.length_km_source ? `${fmtKm.format(props.length_km_source)} km` : props.length_km_geometry_rounded ? `≈${fmtKm.format(props.length_km_geometry_rounded)} km` : "—"],
    ["Tiến độ", props.schedule || "—"],
    ["Trạng thái", props.status || "—"],
    ["Quyết định", props.approval_decision || "—"],
  ];
  if (props.passenger_geometry_length_km) {
    rows.splice(3, 0, ["Geometry đoạn chở khách", `≈${fmtKm.format(props.passenger_geometry_length_km)} km`]);
    rows.splice(4, 0, ["Nhánh depot", `≈${fmtKm.format(props.depot_connection_length_km)} km`]);
  }
  const sourceLink = props.source_url?.startsWith("https://")
    ? `<p class="popup-note">Nguồn chi tiết: <a href="${escapeHtml(props.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(props.source || "tài liệu nguồn")}</a>.</p>`
    : "";
  return `
    <h3 class="popup-title">${escapeHtml(props.line_name || props.project_name)}</h3>
    <dl class="popup-grid">
      ${rows.map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}
    </dl>
    ${sourceLink}
    <p class="popup-note">Geometry là lớp quy hoạch/thiết kế tham khảo; không dùng như tim tuyến thi công hoặc ranh thu hồi.</p>
  `;
}

function stationPopup(props) {
  const rows = [
    ["Tên ga", props.station_name || "—"],
    ["Mã ga", props.station_code || "—"],
    ["Tuyến", `${props.project_code} · ${props.project_name}`],
    ["Loại", props.station_category || "—"],
    ["Kết cấu", props.station_structure?.trim() || "—"],
    ["Giai đoạn", props.stage === "reference" ? "Tham khảo" : `Đến ${props.stage}`],
    ["Quyết định", props.approval_decision || "—"],
  ];
  const note = props.station_name
    ? `${props.source || "Nguồn bổ sung"}; ${props.position_method || "vị trí tham khảo"}.`
    : "Lớp GIS không cung cấp tên ga cho điểm này.";
  return `
    <h3 class="popup-title">${escapeHtml(props.station_name || "Điểm ga/stop")}</h3>
    <dl class="popup-grid">
      ${rows.map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}
    </dl>
    <p class="popup-note">${escapeHtml(note)}</p>
  `;
}

function renderMap() {
  lineLayer.clearLayers();
  stationLayer.clearLayers();

  const bounds = L.latLngBounds();

  for (const feature of linesData.features) {
    const props = feature.properties;
    if (!featureVisible(props)) continue;

    const casing = L.geoJSON(feature, { style: lineStyle(props, true), interactive: false });
    const layer = L.geoJSON(feature, { style: lineStyle(props) });
    layer.bindPopup(linePopup(props), { maxWidth: 340 });
    casing.addTo(lineLayer);
    layer.addTo(lineLayer);
    bounds.extend(layer.getBounds());
  }

  if (state.showStations) {
    for (const feature of stationsData.features) {
      const props = feature.properties;
      if (!featureVisible(props)) continue;
      const [lon, lat] = feature.geometry.coordinates;
      const active = props.stage === "2030";
      const marker = L.circleMarker([lat, lon], {
        radius: active ? 5 : 4,
        color: "#1f2937",
        weight: 1.4,
        fillColor: props.color || "#ffffff",
        fillOpacity: 0.95,
      });
      const tooltip = props.station_name
        ? `${props.station_code ? `${props.station_code} · ` : ""}${props.station_name}`
        : `${props.project_code} · ${props.station_category || "Ga"}`;
      marker.bindTooltip(tooltip, {
        direction: props.station_name ? "right" : "top",
        offset: props.station_name ? [8, 0] : [0, -5],
        permanent: Boolean(props.station_name),
        className: props.station_name ? "station-label" : undefined,
      });
      marker.bindPopup(stationPopup(props), { maxWidth: 340 });
      marker.addTo(stationLayer);
      bounds.extend([lat, lon]);
    }
  }

  if (state.autoFit && bounds.isValid()) {
    map.fitBounds(bounds.pad(0.08), { animate: false, ...fitPadding() });
  }
  syncStationLabelVisibility();
}

function syncStationLabelVisibility() {
  document.getElementById("map").classList.toggle("station-labels-hidden", map.getZoom() < 14);
}

function fitPadding() {
  const sidebar = document.getElementById("sidebar");
  const collapsed = sidebar?.classList.contains("is-collapsed");
  if (window.innerWidth < 760) {
    const bottomPanel = collapsed ? 70 : Math.round(window.innerHeight * 0.58) + 20;
    return { paddingTopLeft: [12, 12], paddingBottomRight: [12, bottomPanel] };
  }
  return {
    paddingTopLeft: [collapsed ? 24 : 430, 24],
    paddingBottomRight: [30, 70],
  };
}

function renderStageControls() {
  const container = document.getElementById("stageControls");
  container.innerHTML = "";
  for (const stage of stageOrder) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "stage-button";
    button.textContent = stageLabels[stage];
    button.setAttribute("aria-pressed", String(state.stages[stage]));
    button.addEventListener("click", () => {
      state.stages[stage] = !state.stages[stage];
      renderStageControls();
      renderMap();
    });
    container.appendChild(button);
  }
}

function renderProjectList() {
  const container = document.getElementById("projectList");
  container.innerHTML = "";

  const preferred2030Order = ["H.1a", "H.2a", "H.12", "TT.LT", "H.6a", "B.1"];
  const sorted = [...projects].sort((a, b) => {
    const stageDelta = stageOrder.indexOf(a.stage) - stageOrder.indexOf(b.stage);
    if (stageDelta) return stageDelta;
    const aPreferred = preferred2030Order.indexOf(a.code);
    const bPreferred = preferred2030Order.indexOf(b.code);
    if (aPreferred !== -1 || bPreferred !== -1) {
      return (aPreferred === -1 ? 999 : aPreferred) - (bPreferred === -1 ? 999 : bPreferred);
    }
    return a.code.localeCompare(b.code, "vi", { numeric: true });
  });

  for (const project of sorted) {
    const label = document.createElement("label");
    label.className = "project-item";
    label.style.setProperty("--project-color", project.color);

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = state.projects[project.code] !== false;
    checkbox.addEventListener("change", () => {
      state.projects[project.code] = checkbox.checked;
      renderMap();
    });

    const swatch = document.createElement("span");
    swatch.className = "project-color";
    swatch.setAttribute("aria-hidden", "true");

    const content = document.createElement("span");
    const length = projectLength(project.code);
    const stageText = project.stage === "reference" ? "tham khảo" : `đến ${project.stage}`;
    content.innerHTML = `
      <span class="project-title">${escapeHtml(project.name)}</span>
      <span class="project-meta">
        <span class="pill">${escapeHtml(project.code)}</span>
        <span class="pill pill--muted">${escapeHtml(stageText)}</span>
        ${length ? `<span class="pill pill--muted">${fmtKm.format(length)} km</span>` : ""}
      </span>
    `;

    label.append(checkbox, swatch, content);
    container.appendChild(label);
  }
}

function resetFilters() {
  state.stages = { "2030": true, "2035": false, "2045": false, reference: false };
  state.projects = Object.fromEntries(projects.map((project) => [project.code, true]));
  state.showStations = true;
  state.autoFit = true;
  document.getElementById("stationToggle").checked = true;
  document.getElementById("fitToggle").checked = true;
  renderStageControls();
  renderProjectList();
  renderMap();
}

function setupPanel() {
  const sidebar = document.getElementById("sidebar");
  const toggle = document.getElementById("panelToggle");
  const sync = () => {
    const collapsed = sidebar.classList.contains("is-collapsed");
    toggle.classList.toggle("is-visible", collapsed);
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggle.setAttribute("aria-label", collapsed ? "Mở bảng điều khiển" : "Đóng bảng điều khiển");
  };
  toggle.addEventListener("click", () => {
    if (window.innerWidth < 760) {
      sidebar.classList.toggle("is-collapsed");
    } else {
      sidebar.classList.remove("is-collapsed");
    }
    sync();
  });

  if (window.innerWidth < 760) {
    sidebar.classList.add("is-collapsed");
  }

  const closeOnMapClick = () => {
    if (window.innerWidth < 760) {
      sidebar.classList.add("is-collapsed");
      sync();
    }
  };
  map.on("movestart", closeOnMapClick);

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      sidebar.classList.toggle("is-collapsed");
      sync();
    }
  });
  sync();
}

async function loadData() {
  const [lineResponse, stationResponse, ttltResponse, h1aResponse] = await Promise.all([
    fetch("./data/metro-lines-official-gis.geojson"),
    fetch("./data/metro-stations-official-gis.geojson"),
    fetch("./data/ttlt-feed-2026.geojson"),
    fetch("./data/h1a-stations-osm-supplement.geojson"),
  ]);
  if (!lineResponse.ok || !stationResponse.ok || !ttltResponse.ok || !h1aResponse.ok) {
    throw new Error("Không tải được dữ liệu GeoJSON");
  }
  linesData = await lineResponse.json();
  stationsData = await stationResponse.json();
  const ttltData = await ttltResponse.json();
  const h1aData = await h1aResponse.json();

  const ttltFeatures = ttltData.features || [];
  const ttltLine = ttltFeatures.filter((feature) => feature.properties.feature_type === "line");
  const ttltStations = ttltFeatures.filter((feature) => feature.properties.feature_type === "station");
  linesData.features = [
    ...linesData.features.filter((feature) => feature.properties.project_code !== "TT.LT"),
    ...ttltLine,
  ];
  stationsData.features = [
    ...stationsData.features.filter((feature) => !["TT.LT", "H.1a"].includes(feature.properties.project_code)),
    ...ttltStations,
    ...(h1aData.features || []),
  ];

  projects = [...(linesData.metadata.projects || [])];
  if (!projects.some((project) => project.code === "DSQG")) {
    projects.push({
      code: "DSQG",
      name: "Đường sắt quốc gia/depot",
      stage: "reference",
      color: "#616161",
    });
  }
  state.projects = Object.fromEntries(projects.map((project) => [project.code, true]));
}

async function init() {
  try {
    await loadData();
    renderStageControls();
    renderProjectList();
    renderMap();
    setupPanel();
    syncStationLabelVisibility();
    map.on("zoomend", syncStationLabelVisibility);

    document.getElementById("stationToggle").addEventListener("change", (event) => {
      state.showStations = event.target.checked;
      renderMap();
    });
    document.getElementById("fitToggle").addEventListener("change", (event) => {
      state.autoFit = event.target.checked;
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
