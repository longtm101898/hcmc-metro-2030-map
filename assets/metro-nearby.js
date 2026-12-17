/* A local-only distance tool; points never leave this controller or its map overlay. */
(() => {
  const addressOrigin = "Điểm địa chỉ đã chọn";
  const landmarkOrigin = "Địa điểm đã chọn";
  const deviceOrigin = "Vị trí của tôi";
  const addressAttribution = '<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener noreferrer">© MapTiler</a>';
  const distanceFormatter = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

  function create({ map, features, isVisible, isProgressFiltered = () => false, isOperating, stationName, stationMeta, isMobile, centerPoint, onFrame, showDrawer, hideDrawer, onOpen, onChangeAddress }) {
    const model = window.MetroNearbyModel;
    if (!model) return null;

    const get = (id) => document.getElementById(id);
    const toggle = get("nearbyToggle");
    const panel = get("nearbyPanel");
    const heading = get("nearbyHeading");
    const placement = get("nearbyPlacement");
    const cancel = get("nearbyCancel");
    const locate = get("nearbyLocate");
    const clear = get("nearbyClear");
    const status = get("nearbyStatus");
    const results = get("nearbyResults");
    const addressContext = get("nearbyAddressContext");
    const placeName = get("nearbyPlaceName");
    const placeSource = get("nearbyPlaceSource");
    const placeDetails = get("nearbyPlaceDetails");
    const referenceContext = get("nearbyReference");
    const referencePosition = get("nearbyReferencePosition");
    const referenceVenue = get("nearbyReferenceVenue");
    const fullPlaceName = get("nearbyFullPlaceName");
    const closest = get("nearbyClosestOperating");
    const changeAddress = get("nearbyChangeAddress");
    const actions = get("nearbyActions");
    const privacy = get("nearbyPrivacy");
    const walkingToggle = get("nearbyWalkingToggle");
    const walkingNote = get("nearbyWalkingNote");
    const setText = (element, text) => {
      if (element.textContent !== text) element.textContent = text;
    };
    const highlight = L.layerGroup().addTo(map);
    let point = null;
    let radius = 500;
    let pin = null;
    let circle = null;
    let markerName = "";
    let selectedPlace = "";
    let selectedReference = null;
    // Undefined for non-device points, null if reported accuracy is unusable.
    let deviceAccuracy;
    let armed = false;
    let addressReturnFocus = null;
    let reopenAfterPick = false;
    let resumeAddressSearch = null;
    let requestPending = false;
    let requestSequence = 0;
    let outcome = "";

    function say(text) {
      if (status.textContent !== text) status.textContent = text;
    }

    function abortLocation() {
      requestSequence += 1;
      requestPending = false;
      locate.removeAttribute("aria-busy");
      locate.textContent = deviceOrigin;
    }

    function clearPoint() {
      addressReturnFocus = null;
      point = null;
      markerName = "";
      selectedPlace = "";
      selectedReference = null;
      deviceAccuracy = undefined;
      highlight.clearLayers();
      pin = null;
      circle = null;
    }

    function showPanel() {
      onOpen();
      panel.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
      panel.parentElement.scrollTop = 0;
      refresh();
      heading.focus({ preventScroll: true });
    }

    function stopPlacement({ reopen = false, resumeSearch = false, message = "" } = {}) {
      if (!armed) return;
      const restoreDrawer = reopenAfterPick;
      const resume = resumeAddressSearch;
      armed = false;
      reopenAfterPick = false;
      resumeAddressSearch = null;
      placement.hidden = true;
      document.body.classList.remove("nearby-picking");
      get("nearbyArm").setAttribute("aria-pressed", "false");
      if (message) {
        outcome = message;
        refresh();
      }
      if (reopen) {
        if (restoreDrawer) showDrawer();
        if (resumeSearch && resume) {
          resume();
          return;
        }
        if (!panel.hidden) heading.focus({ preventScroll: true });
      }
    }

    function close({ returnFocus = false } = {}) {
      const restoreAddressFocus = addressReturnFocus;
      abortLocation();
      stopPlacement();
      clearPoint();
      outcome = "";
      radius = 500;
      if (walkingToggle) walkingToggle.checked = false;
      get("nearbyRadius").querySelector('[value="500"]').checked = true;
      panel.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      if (returnFocus && !restoreAddressFocus?.()) toggle.focus({ preventScroll: true });
      refresh();
    }

    function drawerClosed() {
      if (armed) stopPlacement({ message: "Đã hủy đặt ghim." });
      if (requestPending) {
        abortLocation();
        outcome = "Đã hủy lấy vị trí. Bạn có thể dùng ghim thủ công.";
        refresh();
      }
    }

    function mark(nextPoint, origin, { label = "", accuracy } = {}) {
      const validPoint = model.normalizePoint(nextPoint);
      if (!validPoint) return false;
      if ((markerName === addressOrigin) !== (origin === addressOrigin)) clearPoint();
      point = validPoint;
      markerName = origin;
      selectedPlace = label;
      deviceAccuracy = origin === deviceOrigin
        ? (Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null)
        : undefined;
      outcome = "";
      const latLng = [point[1], point[0]];
      if (!pin) {
        circle = L.circle(latLng, {
          radius, interactive: false, className: "nearby-radius",
          color: "#6b38a8", weight: 2, dashArray: "4 5", fillOpacity: 0.11,
        }).addTo(highlight);
        pin = L.circleMarker(latLng, {
          radius: 7, interactive: false, className: "nearby-pin",
          attribution: origin === addressOrigin ? addressAttribution : undefined,
          color: "#ffffff", weight: 2.5, fillColor: "#6b38a8", fillOpacity: 1,
        }).addTo(highlight);
      } else {
        circle.setLatLng(latLng).setRadius(radius);
        pin.setLatLng(latLng);
      }
      refresh();
      return true;
    }

    function formatDistance(meters) {
      return meters >= 995 ? distanceFormatter.format(meters / 1000) + " km"
        : distanceFormatter.format(Math.round(meters / 10) * 10) + " m";
    }

    function renderList(id, stations, { walking = false } = {}) {
      const group = get(id);
      const list = group.querySelector("ol");
      const rows = document.createDocumentFragment();
      for (const { id: key, feature, members = [feature], distanceMeters } of stations) {
        const props = feature.properties;
        const row = document.createElement("li");
        row.dataset.nearbyStation = key;
        const name = document.createElement("strong");
        name.textContent = stationName(props);
        const context = document.createElement("span");
        context.className = "nearby-station-meta";
        context.textContent = members.map(({ properties }) => stationMeta(properties)).join("; ");
        const distance = document.createElement("span");
        distance.className = "nearby-distance";
        distance.textContent = formatDistance(distanceMeters);
        row.append(name, context, distance);
        if (walking) {
          const minutes = model.walkingReferenceMinutes(distanceMeters);
          if (minutes !== null) {
            const walk = document.createElement("small");
            walk.className = "nearby-walking-reference";
            walk.textContent = `≈ ${minutes} phút quy đổi đường chim bay`;
            row.append(walk);
          }
        }
        rows.append(row);
      }
      list.replaceChildren(rows);
      list.hidden = !stations.length;
      group.querySelector(".nearby-empty").hidden = Boolean(stations.length);
    }

    function refresh() {
      clear.hidden = !point && !requestPending;
      clear.textContent = point ? "Xóa ghim" : "Hủy lấy vị trí";
      results.hidden = !point || panel.hidden;
      const showAddress = !results.hidden && Boolean(selectedPlace);
      addressContext.hidden = !showAddress;
      actions.hidden = showAddress;
      privacy.hidden = showAddress;
      changeAddress.hidden = !showAddress;
      const known = markerName === landmarkOrigin;
      // Prioritize the civic line above the radius. Preserve all the returned
      // address text below the controls (and in the focused heading's description).
      const civicLine = selectedPlace.split(",")[0].trim();
      const compactName = known ? selectedPlace : civicLine.length <= 40 && civicLine
        ? civicLine : "Địa chỉ đã chọn";
      const hasFullAddress = showAddress && compactName !== selectedPlace;
      setText(placeName, showAddress ? compactName : "");
      setText(placeSource, !showAddress ? "" : selectedReference ? "Tham chiếu" : known ? "Xác minh" : "MapTiler");
      referenceContext.hidden = !showAddress || !selectedReference;
      if (referenceContext.hidden) {
        referencePosition.removeAttribute("href");
        referenceVenue.removeAttribute("href");
      } else {
        referencePosition.href = selectedReference.sourceUrl;
        referenceVenue.href = selectedReference.venueUrl;
      }
      placeDetails.hidden = !hasFullAddress;
      setText(fullPlaceName, hasFullAddress ? selectedPlace : "");
      if (showAddress) heading.setAttribute("aria-describedby", hasFullAddress ? "nearbyFullPlaceName" : "nearbyPlaceName");
      else heading.removeAttribute("aria-describedby");
      if (results.hidden) {
        setText(closest, "");
        get("nearbyOperating").querySelector("ol").replaceChildren();
        get("nearbyPlanning").querySelector("ol").replaceChildren();
        say(panel.hidden ? "" : outcome || "Hãy ghim một điểm hoặc dùng vị trí của bạn.");
        return;
      }
      if (circle.getRadius() !== radius) circle.setRadius(radius);
      circle.bringToFront();
      pin.bringToFront();
      const nearby = model.findNearby(features, { point, radius, isVisible, isOperating });
      const first = nearby.operating[0];
      const scoped = isProgressFiltered();
      const qualify = (element, unfiltered, english) => {
        if (scoped) element.dataset.i18n = english;
        else delete element.dataset.i18n;
        const message = scoped ? unfiltered.slice(0, -1) + " trên các tuyến đang hiện." : unfiltered;
        setText(element, message);
      };
      qualify(get("nearbyOperating").querySelector(".nearby-empty"),
        "Không có ga đang vận hành trong bán kính đã chọn.",
        "No operating stations within the selected radius on visible routes.");
      qualify(get("nearbyPlanning").querySelector(".nearby-empty"),
        "Không có ga quy hoạch hoặc chưa vận hành trong bán kính đã chọn.",
        "No planned or unopened stations within the selected radius on visible routes.");
      if (showAddress && !first) {
        qualify(closest, "Không có ga đang chạy trong bán kính này.", "No operating station within this radius on visible routes.");
      } else {
        delete closest.dataset.i18n;
        setText(closest, showAddress
          ? `${stationName(first.feature.properties)} · ${formatDistance(first.distanceMeters)} đường chim bay`
          : "");
      }
      const walking = Boolean(walkingToggle?.checked);
      if (walkingNote) walkingNote.hidden = !walking;
      renderList("nearbyOperating", nearby.operating, { walking });
      renderList("nearbyPlanning", nearby.planning);
      const inView = map.getBounds().contains([point[1], point[0]]);
      const range = radius === 500 ? "500 m" : "1 km";
      const summary = outcome || `${markerName} · ${range}. ${nearby.operating.length} ga đang vận hành, ${nearby.planning.length} ga quy hoạch hoặc chưa vận hành hiển thị.${inView ? "" : " Điểm nằm ngoài khung bản đồ hiện tại."}`;
      const caution = accuracyCaution();
      say(caution ? `${summary} ${caution}` : summary);
    }

    function accuracyCaution() {
      return deviceAccuracy === null
        ? "Thiết bị không báo độ chính xác. Kết quả có thể thay đổi; hãy ghim trên bản đồ nếu biết vị trí."
        : deviceAccuracy >= radius
          ? "Sai số vị trí có thể bằng hoặc lớn hơn bán kính đã chọn. Kết quả có thể thay đổi; hãy ghim trên bản đồ nếu biết vị trí."
          : "";
    }

    function revealAccuracyCaution() {
      if (!isMobile() || results.hidden || !accuracyCaution()) return;
      // A slow callback should not move the drawer if the visitor has left it.
      const focus = document.activeElement;
      if (focus !== document.body && !panel.contains(focus)) return;
      const drawer = panel.parentElement;
      const overflow = status.getBoundingClientRect().bottom - drawer.getBoundingClientRect().bottom;
      if (overflow > 0) drawer.scrollTop += Math.ceil(overflow) + 4;
    }

    function armPlacement(onCancel = null) {
      if (armed) {
        stopPlacement({ reopen: true, resumeSearch: true, message: "Đã hủy đặt ghim." });
        return;
      }
      abortLocation();
      outcome = "Chọn một điểm trên bản đồ để ghim.";
      armed = true;
      reopenAfterPick = isMobile();
      resumeAddressSearch = onCancel;
      placement.hidden = false;
      get("nearbyArm").setAttribute("aria-pressed", "true");
      document.body.classList.add("nearby-picking");
      if (reopenAfterPick) hideDrawer();
      cancel.focus({ preventScroll: true });
      refresh();
    }

    function chooseMapCenter() {
      abortLocation();
      stopPlacement();
      const center = map.containerPointToLatLng(centerPoint()).wrap();
      mark([center.lng, center.lat], "Ghim giữa khung bản đồ");
    }

    function requestLocation() {
      if (requestPending) return;
      abortLocation();
      stopPlacement();
      const request = requestSequence;
      requestPending = true;
      locate.setAttribute("aria-busy", "true");
      locate.textContent = "Đang lấy vị trí…";
      outcome = "Đang lấy vị trí từ thiết bị…";
      refresh();
      const current = () => request === requestSequence && requestPending && !panel.hidden;
      const fail = (code) => {
        if (!current()) return;
        abortLocation();
        const message = code === 1 ? "Bạn chưa cấp quyền vị trí." :
          code === 3 ? "Đã hết thời gian lấy vị trí." : "Không lấy được vị trí trên thiết bị này.";
        outcome = message + " Hãy ghim thủ công hoặc ghim giữa khung bản đồ.";
        refresh();
      };
      try {
        if (!navigator.geolocation?.getCurrentPosition) {
          fail(2);
          return;
        }
        navigator.geolocation.getCurrentPosition((position) => {
          if (!current()) return;
          const coords = position?.coords;
          if (!model.normalizePoint([coords?.longitude, coords?.latitude])) {
            fail(2);
            return;
          }
          abortLocation();
          mark([coords.longitude, coords.latitude], deviceOrigin, { accuracy: coords.accuracy });
          revealAccuracyCaution();
        }, (error) => fail(error?.code), { enableHighAccuracy: false, timeout: 8000, maximumAge: 0 });
      } catch {
        fail(2);
      }
    }

    toggle.hidden = false;
    toggle.addEventListener("click", () => {
      if (panel.hidden) showPanel();
      else close({ returnFocus: true });
    });
    get("nearbyClose").addEventListener("click", () => close({ returnFocus: true }));
    changeAddress.addEventListener("click", onChangeAddress);
    get("nearbyArm").setAttribute("aria-pressed", "false");
    get("nearbyArm").addEventListener("click", () => armPlacement());
    get("nearbyCenter").addEventListener("click", chooseMapCenter);
    locate.addEventListener("click", requestLocation);
    cancel.addEventListener("click", () => stopPlacement({ reopen: true, resumeSearch: true, message: "Đã hủy đặt ghim." }));
    clear.addEventListener("click", () => {
      abortLocation();
      stopPlacement();
      clearPoint();
      outcome = "Đã xóa ghim. Bạn có thể chọn điểm khác.";
      heading.focus({ preventScroll: true });
      refresh();
    });
    get("nearbyRadius").addEventListener("change", (event) => {
      if (!event.target.matches('[name="nearbyRadius"]:checked')) return;
      radius = Number(event.target.value);
      if (!requestPending && !armed) outcome = "";
      refresh();
      revealAccuracyCaution();
    });
    walkingToggle?.addEventListener("change", refresh);
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (armed || (!panel.hidden && panel.contains(event.target))) {
        event.preventDefault();
        event.stopPropagation();
        if (armed) stopPlacement({ reopen: true, resumeSearch: true, message: "Đã hủy đặt ghim." });
        else close({ returnFocus: true });
      }
    }, true);
    map.getContainer().addEventListener("click", (event) => {
      if (!armed || event.target.closest(".leaflet-control, .leaflet-popup") ||
          map.dragging?.moved() || map.boxZoom?.moved()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const latLng = map.mouseEventToLatLng(event).wrap();
      stopPlacement({ reopen: true });
      mark([latLng.lng, latLng.lat], "Điểm đã ghim");
    }, true);

    function dropAddressPin({ lat, lng, source, label, reference, sourceUrl, venueUrl }, { returnFocus = null, frameNearby = false } = {}) {
      if (!model.normalizePoint([lng, lat])) return false;
      abortLocation();
      stopPlacement();
      clearPoint();
      showDrawer();
      if (source === "curated" && reference) selectedReference = { sourceUrl, venueUrl };
      const name = typeof label === "string" ? label.trim().slice(0, 180) : "";
      mark([lng, lat], source === "curated" ? landmarkOrigin : addressOrigin, { label: name });
      addressReturnFocus = returnFocus;
      showPanel();
      if (frameNearby && source === "curated" && !isMobile() && circle) onFrame?.(circle.getBounds());
      return true;
    }

    function clearAddressPoint() {
      if (markerName === addressOrigin || markerName === landmarkOrigin) close();
    }

    const cancelPlacement = () => stopPlacement({ message: "Đã hủy đặt ghim." });
    function pickOnMap(onCancel) {
      showDrawer();
      showPanel();
      armPlacement(onCancel);
    }

    return { close, drawerClosed, cancelPlacement, dropAddressPin, clearAddressPoint, pickOnMap, refresh };
  }

  window.MetroNearby = Object.freeze({ create });
})();
