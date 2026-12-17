(function exposeLandmarks(factory) {
  const overlay = factory();
  if (typeof module === "object" && module.exports) module.exports = overlay;
  else if (typeof window === "object") window.MetroLandmarkArt = overlay;
})(() => {
  "use strict";

  const MIN_ZOOM = 15;
  const ZOOM_HINT = `Hình địa danh có thể hiện từ mức zoom ${MIN_ZOOM}. Bật lớp rồi chọn Xem thử để đi tới một địa danh.`;
  const MIN_SIZE = 44;
  const NARROW_VIEW = 760;
  const ART_GAP = 3;
  const ROUTE_GAP = 6;

  function preferredSizes(zoom, width) {
    const depth = Math.min(2, Math.max(0, Math.floor(zoom) - MIN_ZOOM));
    const target = (width <= NARROW_VIEW ? [52, 58, 64] : [56, 64, 72])[depth];
    const choices = [];
    for (let size = target; size > MIN_SIZE; size -= 4) choices.push(size);
    return [...choices, MIN_SIZE];
  }

  const anchorY = (size) => Math.round(size * 0.875);
  function artBounds(point, size) {
    const x = point.x - size / 2;
    const y = point.y - anchorY(size);
    return { left: x - ART_GAP, right: x + size + ART_GAP,
      top: y - ART_GAP, bottom: y + size + ART_GAP };
  }
  const ART_FILES = Object.freeze({
    "landmark-81": "landmark-81.svg?v=aaed32ac9f37",
    "independence-palace": "dinh-doc-lap.svg?v=9f86d0dbc3bb",
    "opera-house": "opera-house.svg?v=2d3e582fdba9",
    "central-post-office": "central-post-office.svg?v=4712e857b674",
  });
  const intersects = (a, b) => a.left < b.right && a.right > b.left
    && a.top < b.bottom && a.bottom > b.top;

  function layoutArt(items, sizes, fits) {
    const reserved = [];
    // Reserve 44px footprints first so one enlarged sticker never replaces a second
    // sticker that could have fit at the original minimum.
    for (const item of items) {
      const box = artBounds(item.point, MIN_SIZE);
      if (fits(box) && !reserved.some(other => intersects(box, other.box))) {
        reserved.push({ ...item, size: MIN_SIZE, box });
      }
    }
    return reserved.map((item, index) => {
      for (const size of sizes) {
        if (size === MIN_SIZE) break;
        const box = artBounds(item.point, size);
        if (reserved.some((other, i) => i !== index && intersects(box, other.box)) || !fits(box)) continue;
        const enlarged = { ...item, size, box };
        reserved[index] = enlarged;
        return enlarged;
      }
      return item;
    });
  }

  function segmentIntersects(box, a, b) {
    let first = 0;
    let last = 1;
    for (const [start, end, min, max] of [
      [a.x, b.x, box.left, box.right], [a.y, b.y, box.top, box.bottom],
    ]) {
      const delta = end - start;
      if (!delta) {
        if (start < min || start > max) return false;
        continue;
      }
      const low = (min - start) / delta;
      const high = (max - start) / delta;
      first = Math.max(first, Math.min(low, high));
      last = Math.min(last, Math.max(low, high));
      if (first > last) return false;
    }
    return true;
  }

  function hitsRoute(box, layer, map) {
    const bounds = layer.getBounds();
    const upper = map.latLngToContainerPoint(bounds.getNorthWest());
    const lower = map.latLngToContainerPoint(bounds.getSouthEast());
    if (!intersects(box, { left: upper.x - 1, top: upper.y - 1, right: lower.x + 1, bottom: lower.y + 1 })) return false;
    const hits = (coordinates) => {
      if (!coordinates.length) return false;
      if (Array.isArray(coordinates[0])) return coordinates.some(hits);
      let prev = map.latLngToContainerPoint(coordinates[0]);
      for (let index = 1; index < coordinates.length; index++) {
        const point = map.latLngToContainerPoint(coordinates[index]);
        if (segmentIntersects(box, prev, point)) return true;
        prev = point;
      }
      return false;
    };
    return hits(layer.getLatLngs());
  }

  function create({ map, leaflet, document, points, stationLayer, lineLayer, onChoose, onExample }) {
    const toggle = document.getElementById("landmarkArtToggle");
    const section = document.getElementById("landmarkArtOption");
    const status = document.getElementById("landmarkArtStatus");
    const summary = document.getElementById("basemapToggle");
    if (!toggle || !section || !status || !summary) return null;
    const places = points.filter((point) => Object.hasOwn(ART_FILES, point.id));
    if (!places.length) return null;

    const element = map.getContainer();
    const view = document.defaultView;
    const reducedColors = view.matchMedia("(forced-colors: active)");
    const example = document.getElementById("landmarkArtExample");
    const sample = places.find(({ id }) => id === "landmark-81");
    const nearbyPanel = document.getElementById("nearbyPanel");
    const sidebar = document.getElementById("sidebar");
    const options = document.getElementById("basemapSwitcher");
    const guide = document.getElementById("line1Guide");
    const pane = map.createPane("landmark-art");
    pane.style.zIndex = "540";
    pane.classList.add("landmark-art-pane");
    const markers = new Map();
    const unavailable = new Set();
    const uiSelector = ".leaflet-control, .leaflet-tooltip, #sidebar, #panelToggle, #basemapSwitcher, #basemapSwitcher[open] .basemap-options, .map-task-actions, #line1GuideOpen, #addressEntry, #fitAllNetwork, .map-quick-actions, #basemapNotice, #destinationCard, #startupNotice, #mapEmpty";
    let enabled = false;
    let moving = false;
    let pending = false;
    let sampleRetry = null;

    function remove(id) {
      const marker = markers.get(id)?.marker;
      if (!marker) return;
      const markerElement = marker.getElement();
      if (markerElement?.contains(document.activeElement)) summary.focus({ preventScroll: true });
      marker.remove();
      markers.delete(id);
    }

    function makeIcon(place, size) {
      return leaflet.icon({
        iconUrl: "./assets/landmark-art/" + ART_FILES[place.id],
        iconSize: [size, size],
        iconAnchor: [size / 2, anchorY(size)],
        className: "landmark-art-marker",
      });
    }

    function decorateMarker(place, img) {
      img.dataset.landmarkArt = place.id;
      img.setAttribute("aria-label", place.label + " – Xem ga gần đây");
      // Leaflet gives the IMG a button role. Handle both keys here
      // rather than relying on keypress, and prevent the map from scrolling.
      img.addEventListener("keydown", (event) => {
        if (!["Enter", " ", "Spacebar"].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) img.click();
      });
      img.addEventListener("error", () => {
        unavailable.add(place.id);
        remove(place.id);
        queueRefresh();
      }, { once: true });
    }

    function makeMarker(place, size) {
      const marker = leaflet.marker([place.lat, place.lng], {
        pane: "landmark-art",
        icon: makeIcon(place, size),
        alt: place.label,
        autoPanOnFocus: false,
        bubblingMouseEvents: false,
        keyboard: true,
      });
      marker.on("click", () => {
        if (moving || !enabled || document.body.classList.contains("nearby-picking")) return;
        const returnFocus = () => {
          refresh();
          const target = markers.get(place.id)?.marker.getElement();
          if (target?.isConnected && target.getClientRects().length &&
              view.getComputedStyle(target).visibility === "visible") {
            target.focus({ preventScroll: true });
            return true;
          }
          summary.focus({ preventScroll: true });
          return true;
        };
        if (onChoose(place, returnFocus)) queueRefresh();
      });
      marker.addTo(map);
      decorateMarker(place, marker.getElement());
      return { marker, size };
    }

    function setMarkerSize(placed, place, size) {
      if (placed.size === size) return;
      const old = placed.marker.getElement();
      const focused = old === document.activeElement;
      placed.marker.setIcon(makeIcon(place, size));
      placed.size = size;
      const next = placed.marker.getElement();
      if (next !== old) {
        decorateMarker(place, next);
        if (focused) next.focus({ preventScroll: true });
      }
    }

    function refresh() {
      const closeZoom = map.getZoom() >= MIN_ZOOM;
      const picking = document.body.classList.contains("nearby-picking");
      const activeDetail = (nearbyPanel && !nearbyPanel.hidden) || guide?.open ||
        element.querySelector(".leaflet-popup");
      if (example) {
        example.hidden = !enabled || reducedColors.matches || !sample ||
          typeof onExample !== "function" || unavailable.has(sample.id);
        example.disabled = !!(activeDetail || picking);
      }
      const hint = (message) => {
        if (enabled && message !== status.textContent) status.textContent = message;
      };
      if (!closeZoom) hint(ZOOM_HINT);
      if (activeDetail || picking) hint("Hình tạm ẩn khi xem chi tiết hoặc ghim điểm.");
      if (reducedColors.matches) hint("Hình được ẩn ở chế độ tương phản cao. Vẫn có thể tìm địa danh.");
      if (!enabled || moving || !closeZoom || reducedColors.matches || activeDetail || picking) {
        for (const id of markers.keys()) remove(id);
        return;
      }
      const mapRect = element.getBoundingClientRect();
      const viewport = { left: 4, top: 4, right: mapRect.width - 4, bottom: mapRect.height - 4 };
      const ui = Array.from(document.querySelectorAll(uiSelector)).flatMap((node) => {
        const r = node.getBoundingClientRect();
        if (!r.width || !r.height || view.getComputedStyle(node).visibility === "hidden") return [];
        return [{ left: r.left - mapRect.left, top: r.top - mapRect.top,
          right: r.right - mapRect.left, bottom: r.bottom - mapRect.top }];
      });
      const sizes = preferredSizes(map.getZoom(), mapRect.width);
      const stationBoxes = [];
      if (map.hasLayer(stationLayer)) stationLayer.eachLayer((layer) => {
        const center = map.latLngToContainerPoint(layer.getLatLng());
        const radius = Math.max(layer.getRadius(), 11) + 3;
        stationBoxes.push({ left: center.x - radius, top: center.y - radius,
          right: center.x + radius, bottom: center.y + radius });
      });
      const routes = lineLayer.getLayers();
      const fits = (box) => {
        if (box.left < viewport.left || box.right > viewport.right || box.top < viewport.top || box.bottom > viewport.bottom) return false;
        if ([ui, stationBoxes].some(group => group.some(obstacle => intersects(box, obstacle)))) return false;
        const railBox = { left: box.left - ROUTE_GAP, top: box.top - ROUTE_GAP,
          right: box.right + ROUTE_GAP, bottom: box.bottom + ROUTE_GAP };
        return !routes.some(layer => hitsRoute(railBox, layer, map));
      };
      const positions = places.filter(place => !unavailable.has(place.id)).map(place => ({
        place, point: map.latLngToContainerPoint([place.lat, place.lng]),
      }));
      const keep = new Set();
      for (const { place, size } of layoutArt(positions, sizes, fits)) {
        keep.add(place.id);
        const existing = markers.get(place.id);
        if (existing) setMarkerSize(existing, place, size);
        else markers.set(place.id, makeMarker(place, size));
      }
      for (const id of markers.keys()) if (!keep.has(id)) remove(id);
      if (options.open) {
        hint("Đóng menu để xem. Nếu chưa thấy hình, kéo bản đồ hoặc phóng gần thêm. Hình tự ẩn để không che ga và tuyến.");
      } else if (keep.size) {
        hint("Chạm hình để xem ga gần đây. Hình không chỉ lối vào.");
      } else {
        hint("Chưa có hình trong khung này. Thử kéo bản đồ hoặc phóng gần thêm.");
      }
    }

    function queueRefresh() {
      if (!enabled && !markers.size) return;
      if (pending) return;
      pending = true;
      view.requestAnimationFrame(() => {
        pending = false;
        refresh();
      });
    }

    toggle.checked = false;
    section.hidden = false;
    toggle.addEventListener("change", () => {
      enabled = toggle.checked;
      if (!enabled) status.textContent = ZOOM_HINT;
      refresh();
    });
    const startMove = () => {
      moving = true;
      pane.classList.add("landmark-art-moving");
    };
    const endMove = () => {
      moving = false;
      queueRefresh();
      pane.classList.remove("landmark-art-moving");
    };
    map.on("movestart zoomstart", startMove);
    map.on("moveend", endMove);
    map.on("resize popupopen popupclose", queueRefresh);
    options.addEventListener("toggle", queueRefresh);
    // During the explicit sample transition, an old Canvas-adjacent label can
    // overlap the sample before the browser finishes updating map chrome.
    // Re-check after the drawer's 240ms transition, but never move the map or
    // override real collision checks.
    function recheckSample() {
      if (!sampleRetry || !enabled || options.open || markers.has(sample.id) ||
          map.getZoom() !== sampleRetry.zoom || !map.getCenter().equals(sampleRetry.center)) return;
      queueRefresh();
    }
    map.on("tooltipclose", recheckSample);
    example?.addEventListener("click", () => {
      if (!enabled || !sample || example.hidden || example.disabled ||
          reducedColors.matches || document.body.classList.contains("nearby-picking")) return;
      options.open = false;
      summary.focus({ preventScroll: true });
      onExample(sample);
      if (sampleRetry) view.clearTimeout(sampleRetry.timer);
      sampleRetry = { zoom: map.getZoom(), center: map.getCenter(), timer: view.setTimeout(() => {
        recheckSample();
        sampleRetry = null;
      }, 300) };
    });
    // The class observer runs at the START of the slide, when the drawer may
    // still cover a safe marker. Re-evaluate its actual rectangle at settlement.
    // Reduced motion skips the transition; the class observer covers that case.
    const refreshAfterDrawerMotion = (event) => {
      if (event.target === sidebar && event.propertyName === "transform") queueRefresh();
    };
    sidebar?.addEventListener("transitionend", refreshAfterDrawerMotion);
    sidebar?.addEventListener("transitioncancel", refreshAfterDrawerMotion);
    reducedColors.addEventListener?.("change", queueRefresh);
    const uiChanges = new view.MutationObserver(queueRefresh);
    uiChanges.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    for (const node of [nearbyPanel, sidebar, guide, document.getElementById("basemapNotice"), document.getElementById("mapEmpty")]) {
      if (node) uiChanges.observe(node, { attributes: true, attributeFilter: ["hidden", "class", "open"] });
    }
    return { refresh: queueRefresh };
  }

  return Object.freeze({ create, intersects, segmentIntersects, preferredSizes, artBounds, layoutArt });
});
