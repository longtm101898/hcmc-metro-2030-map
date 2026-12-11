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
  searchQuery: "",
  focusProject: null,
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
const stationLabelLayer = L.layerGroup().addTo(map);

let linesData;
let stationsData;
let projects = [];

const fmtKm = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

const NETWORK_BUNDLE_URL = "./data/metro-network-bundle.geojson";
const INITIAL_VIEW_EXCLUDED_PROJECTS = new Set(["H.12"]);
const INITIAL_MOBILE_VIEW_PROJECTS = new Set(["H.1a", "H.2a1", "H.2a2", "H.6a"]);

let useSmartInitialFit = true;
let activeSearchResults = [];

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
    .toLowerCase();
}

function stationDisplayName(props) {
  return props.station_name || `${props.project_code} · ${props.station_category || "Ga"}`;
}

function stationLabelText(props) {
  return props.station_name
    ? `${props.station_code ? `${props.station_code} · ` : ""}${props.station_name}`
    : stationDisplayName(props);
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
    ["Giai đoạn", props.stage === "reference" ? "Tham khảo" : `Đến ${props.stage}`],
    ["Chiều dài", props.length_km_source ? `${fmtKm.format(props.length_km_source)} km` : props.geometry_length_km ? `≈${fmtKm.format(props.geometry_length_km)} km` : "—"],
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
  if (props.chainage) {
    rows.splice(2, 0, ["Lý trình", props.chainage]);
  }
  if (props.location_note) {
    rows.splice(3, 0, ["Vị trí mô tả", props.location_note]);
  }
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

function includeInSmartInitialView(projectCode) {
  if (window.innerWidth < 760) {
    return INITIAL_MOBILE_VIEW_PROJECTS.has(projectCode);
  }
  return !INITIAL_VIEW_EXCLUDED_PROJECTS.has(projectCode);
}

function renderMap() {
  map.closePopup();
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

  for (const feature of linesData.features) {
    const props = feature.properties;
    if (!featureVisible(props)) continue;

    const casing = L.geoJSON(feature, { style: lineStyle(props, true), interactive: false });
    const layer = L.geoJSON(feature, { style: lineStyle(props) });
    layer.bindPopup(linePopup(props), { maxWidth: 340 });
    casing.addTo(lineLayer);
    layer.addTo(lineLayer);

    const includeInFit =
      (!state.focusProject || props.project_code === state.focusProject) &&
      (!smartInitialFit || includeInSmartInitialView(props.project_code));
    if (includeInFit) {
      bounds.extend(layer.getBounds());
    }
  }

  if (state.showStations) {
    for (const feature of stationsData.features) {
      const props = feature.properties;
      if (!featureVisible(props)) continue;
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
      marker.bindTooltip(stationLabelText(props), {
        direction: "top",
        offset: [0, -5],
        permanent: false,
        className: props.station_name ? "station-label station-hover-label" : undefined,
      });
      marker.bindPopup(stationPopup(props), { maxWidth: 340 });
      marker.addTo(stationLayer);

      const includeInFit =
        (!state.focusProject || props.project_code === state.focusProject) &&
        (!smartInitialFit || includeInSmartInitialView(props.project_code));
      if (includeInFit) {
        bounds.extend([lat, lon]);
      }
    }
  }

  if ((state.autoFit || state.focusProject || smartInitialFit) && bounds.isValid()) {
    map.fitBounds(bounds.pad(0.08), { animate: false, ...fitPadding() });
  }
  if (smartInitialFit) {
    useSmartInitialFit = false;
  }
  syncStationLabelVisibility();
}

function syncStationLabelVisibility() {
  stationLabelLayer.clearLayers();
  const visible = map.getZoom() >= 13 && state.showStations;
  if (!visible) return;

  const viewport = map.getBounds().pad(0.25);
  for (const feature of stationsData.features) {
    const props = feature.properties;
    if (!props.station_name || !featureVisible(props)) continue;
    if (state.focusProject && props.project_code !== state.focusProject) continue;
    const [lon, lat] = feature.geometry.coordinates;
    const latLng = L.latLng(lat, lon);
    if (!viewport.contains(latLng)) continue;
    L.tooltip({
      permanent: true,
      direction: "right",
      offset: [8, 0],
      className: "station-label",
      interactive: false,
    })
      .setLatLng(latLng)
      .setContent(stationLabelText(props))
      .addTo(stationLabelLayer);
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
    button.dataset.stage = stage;
    button.textContent = stageLabels[stage];
    button.setAttribute("aria-pressed", String(state.stages[stage]));
    button.addEventListener("click", () => {
      state.stages[stage] = !state.stages[stage];
      const focusedProject = projectByCode(state.focusProject);
      if (!state.stages[stage] && focusedProject?.stage === stage) {
        state.focusProject = null;
      }
      renderStageControls();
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
  return projects.find((project) => project.code === code);
}

function stationSearchText(feature) {
  const props = feature.properties;
  const project = projectByCode(props.project_code);
  return normalizeText([
    props.station_name,
    props.station_code,
    props.chainage,
    props.location_note,
    props.project_code,
    props.project_name,
    project?.name,
  ].filter(Boolean).join(" "));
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
  if (!query) {
    container.hidden = true;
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
    return;
  }

  activeSearchResults.forEach((result, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "search-result";
    button.dataset.resultIndex = index;
    if (result.type === "project") {
      const project = result.project;
      button.innerHTML = `
        <span class="result-swatch" style="--result-color:${escapeHtml(project.color)}"></span>
        <span class="result-main"><strong>${escapeHtml(project.name)}</strong><small>${escapeHtml(project.code)} · tuyến ${escapeHtml(project.stage)}</small></span>
      `;
    } else {
      const props = result.feature.properties;
      button.innerHTML = `
        <span class="result-swatch result-swatch--station" style="--result-color:${escapeHtml(props.color || "#007aff")}"></span>
        <span class="result-main"><strong>${escapeHtml(props.station_name)}</strong><small>${escapeHtml(props.station_code || props.project_code)} · ${escapeHtml(props.project_name)}</small></span>
      `;
    }
    container.appendChild(button);
  });
  container.hidden = false;
}

function revealProject(code) {
  const project = projectByCode(code);
  if (!project) return;
  state.stages[project.stage] = true;
  state.projects[code] = true;
}

function focusProject(code, { toggle = false } = {}) {
  const nextFocus = toggle && state.focusProject === code ? null : code;
  if (nextFocus) {
    revealProject(nextFocus);
  }
  state.focusProject = nextFocus;
  useSmartInitialFit = false;
  renderStageControls();
  renderProjectList();
  renderMap();
}

function focusStation(index) {
  const feature = stationsData.features[index];
  if (!feature) return;
  const props = feature.properties;
  revealProject(props.project_code);
  state.focusProject = props.project_code;
  useSmartInitialFit = false;
  renderStageControls();
  renderProjectList();
  renderMap();
  const [lon, lat] = feature.geometry.coordinates;
  const latLng = L.latLng(lat, lon);
  map.setView(latLng, Math.max(map.getZoom(), 15), { animate: true });
  L.popup({ maxWidth: 340 }).setLatLng(latLng).setContent(stationPopup(props)).openOn(map);
}

function chooseSearchResult(index) {
  const result = activeSearchResults[index];
  if (!result) return;
  if (result.type === "project") {
    focusProject(result.project.code);
  } else {
    focusStation(result.index);
  }
  document.getElementById("searchResults").hidden = true;
  document.getElementById("projectSearch").blur();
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
    checkbox.checked = state.projects[project.code] !== false;
    checkbox.addEventListener("change", () => {
      state.projects[project.code] = checkbox.checked;
      if (!checkbox.checked && state.focusProject === project.code) {
        state.focusProject = null;
      }
      renderProjectList();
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

    const focusButton = document.createElement("button");
    focusButton.type = "button";
    focusButton.className = "project-focus";
    focusButton.textContent = state.focusProject === project.code ? "Bỏ zoom" : "Zoom";
    focusButton.setAttribute("aria-pressed", String(state.focusProject === project.code));
    focusButton.setAttribute("aria-label", `${state.focusProject === project.code ? "Bỏ định vị" : "Định vị"} tuyến ${project.name}`);
    focusButton.addEventListener("click", () => focusProject(project.code, { toggle: true }));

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
  document.getElementById("searchResults").hidden = true;
  renderStageControls();
  renderProjectList();
  renderMap();
}

function setupSearch() {
  const input = document.getElementById("projectSearch");
  const results = document.getElementById("searchResults");

  input.addEventListener("input", () => {
    state.searchQuery = input.value;
    renderProjectList();
    renderSearchResults();
  });
  input.addEventListener("focus", () => {
    if (input.value.trim()) {
      renderSearchResults();
    }
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      input.value = "";
      state.searchQuery = "";
      renderProjectList();
      renderSearchResults();
    }
    if (event.key === "Enter" && activeSearchResults.length) {
      event.preventDefault();
      chooseSearchResult(0);
    }
  });
  results.addEventListener("click", (event) => {
    const button = event.target.closest("[data-result-index]");
    if (!button) return;
    chooseSearchResult(Number(button.dataset.resultIndex));
  });
}

function setupPanel() {
  const sidebar = document.getElementById("sidebar");
  const toggle = document.getElementById("panelToggle");
  const close = document.getElementById("panelClose");
  const sync = () => {
    const collapsed = sidebar.classList.contains("is-collapsed");
    sidebar.toggleAttribute("inert", collapsed);
    sidebar.setAttribute("aria-hidden", String(collapsed));
    toggle.classList.toggle("is-visible", collapsed);
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggle.setAttribute("aria-label", collapsed ? "Mở bảng điều khiển" : "Đóng bảng điều khiển");
  };
  toggle.addEventListener("click", () => {
    sidebar.classList.remove("is-collapsed");
    sync();
  });
  close.addEventListener("click", () => {
    sidebar.classList.add("is-collapsed");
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
    if (event.key === "Escape" && !sidebar.classList.contains("is-collapsed")) {
      sidebar.classList.add("is-collapsed");
      sync();
    }
  });
  sync();
}

async function loadData() {
  const response = await fetch(NETWORK_BUNDLE_URL);
  if (!response.ok) {
    throw new Error("Không tải được dữ liệu GeoJSON");
  }
  const bundle = await response.json();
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
  if (!linesData.features.length || !projects.length) {
    throw new Error("Dữ liệu bản đồ không hợp lệ");
  }
  state.projects = Object.fromEntries(projects.map((project) => [project.code, true]));
}

async function init() {
  try {
    await loadData();
    setupPanel();
    renderStageControls();
    renderProjectList();
    renderSearchResults();
    setupSearch();
    renderMap();
    syncStationLabelVisibility();
    map.on("zoomend", syncStationLabelVisibility);
    map.on("moveend", syncStationLabelVisibility);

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
