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
  return {
    color: casing ? "rgba(255,255,255,.86)" : props.color || "#607d8b",
    weight: casing ? weight + 4 : weight,
    opacity: casing ? 0.75 : props.stage === "reference" ? 0.55 : 0.9,
    dashArray: casing ? null : props.stage === "2030" ? null : props.stage === "reference" ? "3 8" : "9 7",
    lineCap: "round",
    lineJoin: "round",
    interactive: !casing,
  };
}

function linePopup(props) {
  const rows = [
    ["Mã tuyến", props.project_code],
    ["Giai đoạn", props.stage === "reference" ? "Tham khảo" : `Đến ${props.stage}`],
    ["Chiều dài", props.length_km_source ? `${fmtKm.format(props.length_km_source)} km` : "—"],
    ["Tiến độ", props.schedule || "—"],
    ["Trạng thái", props.status || "—"],
    ["Quyết định", props.approval_decision || "—"],
  ];
  return `
    <h3 class="popup-title">${escapeHtml(props.project_name || props.line_name)}</h3>
    <dl class="popup-grid">
      ${rows.map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}
    </dl>
    <p class="popup-note">Geometry là lớp quy hoạch tham khảo; không dùng như tim tuyến thi công hoặc ranh thu hồi.</p>
  `;
}

function stationPopup(props) {
  const rows = [
    ["Tuyến", `${props.project_code} · ${props.project_name}`],
    ["Loại", props.station_category || "—"],
    ["Kết cấu", props.station_structure?.trim() || "—"],
    ["Giai đoạn", props.stage === "reference" ? "Tham khảo" : `Đến ${props.stage}`],
    ["Quyết định", props.approval_decision || "—"],
  ];
  return `
    <h3 class="popup-title">Điểm ga/stop</h3>
    <dl class="popup-grid">
      ${rows.map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}
    </dl>
    <p class="popup-note">Lớp GIS không cung cấp tên ga cho điểm này.</p>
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
      marker.bindTooltip(`${props.project_code} · ${props.station_category || "Ga"}`, {
        direction: "top",
        offset: [0, -5],
      });
      marker.bindPopup(stationPopup(props), { maxWidth: 340 });
      marker.addTo(stationLayer);
      bounds.extend([lat, lon]);
    }
  }

  if (state.autoFit && bounds.isValid()) {
    map.fitBounds(bounds.pad(0.08), { animate: false, ...fitPadding() });
  }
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

  const sorted = [...projects].sort((a, b) => {
    const stageDelta = stageOrder.indexOf(a.stage) - stageOrder.indexOf(b.stage);
    return stageDelta || a.code.localeCompare(b.code, "vi");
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
  };
  toggle.addEventListener("click", () => {
    sidebar.classList.remove("is-collapsed");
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
  const [lineResponse, stationResponse] = await Promise.all([
    fetch("./data/metro-lines-official-gis.geojson"),
    fetch("./data/metro-stations-official-gis.geojson"),
  ]);
  if (!lineResponse.ok || !stationResponse.ok) {
    throw new Error("Không tải được dữ liệu GeoJSON");
  }
  linesData = await lineResponse.json();
  stationsData = await stationResponse.json();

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
