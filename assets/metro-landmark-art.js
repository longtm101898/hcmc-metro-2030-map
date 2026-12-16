(function exposeLandmarks(factory) {
  const overlay = factory();
  if (typeof module === "object" && module.exports) module.exports = overlay;
  else if (typeof window === "object") window.MetroLandmarkArt = overlay;
})(() => {
  "use strict";

  const MIN_ZOOM = 15;
  const SIZE = 44;
  const ART_FILES = Object.freeze({
    "landmark-81": "landmark-81.svg?v=91f9cf47cba2",
    "independence-palace": "dinh-doc-lap.svg?v=5b79f8e6804f",
    "opera-house": "opera-house.svg?v=002574336fce",
    "central-post-office": "central-post-office.svg?v=79a7a10b3199",
  });
  const intersects = (a, b) => a.left < b.right && a.right > b.left
    && a.top < b.bottom && a.bottom > b.top;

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

  function create({ map, leaflet, document, points, stationLayer, lineLayer, onChoose }) {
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

    function remove(id) {
      const marker = markers.get(id);
      if (!marker) return;
      const markerElement = marker.getElement();
      if (markerElement?.contains(document.activeElement)) summary.focus({ preventScroll: true });
      marker.remove();
      markers.delete(id);
    }

    function makeMarker(place) {
      const marker = leaflet.marker([place.lat, place.lng], {
        pane: "landmark-art",
        icon: leaflet.icon({
          iconUrl: "./assets/landmark-art/" + ART_FILES[place.id],
          iconSize: [SIZE, SIZE],
          iconAnchor: [SIZE / 2, Math.round(SIZE * 0.875)],
          className: "landmark-art-marker",
        }),
        alt: place.label,
        autoPanOnFocus: false,
        bubblingMouseEvents: false,
        keyboard: true,
      });
      marker.on("click", () => {
        if (moving || !enabled || document.body.classList.contains("nearby-picking")) return;
        const returnFocus = () => {
          refresh();
          const target = markers.get(place.id)?.getElement();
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
      const img = marker.getElement();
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
      }, { once: true });
      return marker;
    }

    function refresh() {
      const closeZoom = map.getZoom() >= MIN_ZOOM;
      if (enabled) {
        const hint = reducedColors.matches ? "Hình được ẩn ở chế độ tương phản cao. Vẫn có thể tìm địa danh." :
          closeZoom ? "Bản vẽ minh họa, không phải vị trí lối vào." : "Phóng to bản đồ để xem hình địa danh.";
        if (hint !== status.textContent) status.textContent = hint;
      }
      const blocked = !enabled || moving || !closeZoom || (nearbyPanel && !nearbyPanel.hidden) || reducedColors.matches || guide?.open
        || document.body.classList.contains("nearby-picking") || element.querySelector(".leaflet-popup");
      if (blocked) {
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
      const placed = [];
      const keep = new Set();
      for (const place of places) {
        if (unavailable.has(place.id)) continue;
        const point = map.latLngToContainerPoint([place.lat, place.lng]);
        const left = point.x - SIZE / 2;
        const top = point.y - Math.round(SIZE * 0.875);
        const box = { left: left - 3, right: left + SIZE + 3, top: top - 3, bottom: top + SIZE + 3 };
        if (box.left < viewport.left || box.right > viewport.right || box.top < viewport.top || box.bottom > viewport.bottom) continue;
        if (ui.some((obstacle) => intersects(box, obstacle)) || placed.some((other) => intersects(box, other))) continue;
        let stationCollision = false;
        if (map.hasLayer(stationLayer)) stationLayer.eachLayer((layer) => {
          if (stationCollision) return;
          const center = map.latLngToContainerPoint(layer.getLatLng());
          const radius = Math.max(layer.getRadius(), 11) + 3;
          stationCollision = intersects(box, { left: center.x - radius, top: center.y - radius,
            right: center.x + radius, bottom: center.y + radius });
        });
        if (stationCollision) continue;
        const railBox = { left: box.left - 6, top: box.top - 6, right: box.right + 6, bottom: box.bottom + 6 };
        let routeCollision = false;
        lineLayer.eachLayer((layer) => {
          if (!routeCollision) routeCollision = hitsRoute(railBox, layer, map);
        });
        if (routeCollision) continue;

        placed.push(box);
        keep.add(place.id);
        if (!markers.has(place.id)) markers.set(place.id, makeMarker(place));
      }
      for (const id of markers.keys()) if (!keep.has(id)) remove(id);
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
      if (!enabled) status.textContent = "Phóng to bản đồ để xem hình địa danh.";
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
    reducedColors.addEventListener?.("change", queueRefresh);
    const uiChanges = new view.MutationObserver(queueRefresh);
    uiChanges.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    for (const node of [nearbyPanel, sidebar, guide, document.getElementById("basemapNotice"), document.getElementById("mapEmpty")]) {
      if (node) uiChanges.observe(node, { attributes: true, attributeFilter: ["hidden", "class", "open"] });
    }
    return { refresh: queueRefresh };
  }

  return Object.freeze({ create, intersects, segmentIntersects });
});
