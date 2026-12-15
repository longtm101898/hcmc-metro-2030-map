/* Optional ride dock. The main map, its camera and filters remain independent. */
(() => {
  "use strict";

  const SOURCE = "https://hurc.metrohcm.ttgt.vn/xem-tin?id=362&lang=vi-vn&tenant=hurc";
  const sceneMarkup = `<svg viewBox="0 0 360 124" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="metro-ride-sky" x2="1" y2="1"><stop stop-color="#b9e8fb"/><stop offset="1" stop-color="#ebf8fc"/></linearGradient>
      <linearGradient id="metro-ride-earth" x2="0" y2="1"><stop stop-color="#243e59"/><stop offset="1" stop-color="#11243c"/></linearGradient>
    </defs>
    <rect width="360" height="72" fill="url(#metro-ride-sky)"/>
    <circle cx="312" cy="19" r="9" fill="#fff6c0"/>
    <path d="M0 60h11V39h21v21h7V19h27v41h10V36h26v24h9V25h18v35h9V44h21v16h10V30h24v30h10V43h28v17h10V30h31v30h12V43h19v17h10V35h27v25h20v12H0z" fill="#78b2ca" opacity=".63"/>
    <path d="M4 67c59-14 113-7 170-2 62 5 115 10 186-6v17H0z" fill="#bbdfcf"/>
    <path d="M0 74h360v50H0z" fill="url(#metro-ride-earth)"/>
    <path d="M0 82h360M0 116h360" stroke="#4b6480" stroke-width="1" stroke-dasharray="3 7" fill="none"/>
    <path d="M287 55v22m32-22v22" stroke="#415c68" stroke-width="4"/>
    <path d="M28 100H202" stroke="#536d8e" stroke-width="23" stroke-linecap="round"/>
    <path d="M28 100H202" stroke="#0b2038" stroke-width="18" stroke-linecap="round"/>
    <path d="M28 100H202M279 53h51" stroke="#d4f0ff" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M202 100h22m36-47h19" stroke="#9aaecc" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 5"/>
    <g fill="#ecfbff" stroke="#0073aa" stroke-width="2">
      <circle cx="41" cy="100" r="4"/><circle cx="110" cy="100" r="4"/><circle cx="179" cy="100" r="4"/><circle cx="303" cy="53" r="4"/>
    </g>
    <rect class="metro-ride__shade metro-ride__shade--surface" width="360" height="74" fill="#173b60" opacity="0"/>
    <rect class="metro-ride__shade metro-ride__shade--tunnel" y="74" width="360" height="50" fill="#070e1a" opacity="0"/>
    <path data-ride-shaft d="M303 28v13" stroke="#075481" stroke-width="2" stroke-linecap="round" opacity="0"/>
    <g data-metro-ride-scene-train aria-hidden="true">
      <rect x="-17" y="-10" width="34" height="14" rx="4" fill="#e5f7fe" stroke="#125285" stroke-width="1.5"/>
      <path d="M-13 0h26" stroke="#0077af" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M-11-5h4m4 0h5m4 0h5" stroke="#16537c" stroke-width="2" stroke-linecap="round"/>
      <circle cx="-9" cy="5" r="2" fill="#0c2c48"/><circle cx="9" cy="5" r="2" fill="#0c2c48"/>
    </g>
  </svg>`;

  const markup = `
    <header class="metro-ride__header">
      <div>
        <p class="metro-ride__eyebrow">Bến Thành → Văn Thánh · hướng Suối Tiên</p>
        <h2 id="metro-ride-heading" tabindex="-1">Mô phỏng Metro 1</h2>
      </div>
      <div class="metro-ride__header-actions">
        <button type="button" class="metro-ride__fold" data-ride-action="fold" aria-label="Thu gọn mô phỏng" aria-expanded="true" aria-controls="metro-ride-content" title="Thu gọn mô phỏng">−</button>
        <button type="button" class="metro-ride__close" data-ride-action="close" aria-label="Đóng mô phỏng">×</button>
      </div>
    </header>
    <p class="metro-ride__compact" data-ride-compact hidden></p>
    <div class="metro-ride__body" id="metro-ride-content">
      <p class="metro-ride__notice" id="metro-ride-notice">Minh họa, không phải vị trí tàu trực tiếp hay lịch chạy.</p>
      <figure class="metro-ride__figure" id="metro-ride-scene">
        ${sceneMarkup}
        <figcaption>Mặt cắt minh họa · không theo tỷ lệ</figcaption>
      </figure>
      <div class="metro-ride__readout">
        <p class="metro-ride__position" data-ride-position></p>
        <p class="metro-ride__next" data-ride-next></p>
        <p class="metro-ride__map-note" data-ride-map-note hidden></p>
      </div>
      <div class="metro-ride__controls" role="group" aria-label="Điều khiển mô phỏng">
        <button type="button" data-ride-action="previous">Ga trước</button>
        <button type="button" class="metro-ride__primary" data-ride-action="play">Chạy mô phỏng</button>
        <button type="button" data-ride-action="next">Ga sau</button>
      </div>
      <div class="metro-ride__map-tools" data-ride-map-tools hidden>
        <button type="button" class="metro-ride__show-map" data-ride-action="show-map" aria-describedby="metro-ride-pin-note metro-ride-map-feedback">Xem 4 ga trên bản đồ</button>
        <p class="metro-ride__map-note" id="metro-ride-pin-note">Dấu tàu có thể lệch ghim ga vì bám theo nét tuyến tham khảo.</p>
        <p class="metro-ride__map-note" id="metro-ride-map-feedback" hidden></p>
      </div>
      <ol class="metro-ride__stops" aria-label="Bốn ga của mô phỏng"></ol>
      <p class="metro-ride__source"><a href="${SOURCE}" target="_blank" rel="noreferrer">Nguồn phân loại ga: HURC</a></p>
    </div>
    <p class="visually-hidden" role="status" aria-atomic="true" data-ride-status></p>`;

  const schematicPoints = [[41, 100], [110, 100], [179, 100], [303, 53]];
  const stationKind = { underground: "Ga ngầm", elevated: "Ga trên cao" };
  let current = null;
  // Used only for the explicit "Xem 4 ga trên bản đồ" action. Reading and
  // reserving UI rectangles matters at tablet widths as well as on phones.
  function fitRidePath(map, dock, route, features, stops) {
    const size = map.getSize();
    const mapRect = map.getContainer().getBoundingClientRect();
    const sidebar = document.getElementById("sidebar");
    const obstructions = [dock];
    if (sidebar && !sidebar.classList.contains("is-collapsed")) obstructions.push(sidebar);
    const basemapNotice = document.getElementById("basemapNotice");
    if (basemapNotice && !basemapNotice.hidden) obstructions.push(basemapNotice);
    const padding = 18;
    const blocks = obstructions.map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left - mapRect.left - padding,
        right: rect.right - mapRect.left + padding,
        top: rect.top - mapRect.top - padding,
        bottom: rect.bottom - mapRect.top + padding,
      };
    });
    // Reserve space for the map's own controls and attribution.
    const edge = { left: 24, top: 56, right: size.x - 62, bottom: size.y - 54 };
    const axes = (start, end, edges) => [start, ...new Set(edges.filter((v) => v > start && v < end)), end];
    const xs = axes(edge.left, edge.right, blocks.flatMap(({ left, right }) => [left, right]));
    const ys = axes(edge.top, edge.bottom, blocks.flatMap(({ top, bottom }) => [top, bottom]));
    const bounds = L.latLngBounds(route.path.flat());
    for (const pin of features) {
      if (pin?.properties?.project_code !== "H.1a"
        || !stops.some(({ code }) => code === pin.properties.station_code)
        || pin.geometry?.type !== "Point") continue;
      const [lng, lat] = pin.geometry.coordinates;
      bounds.extend([lat, lng]);
    }
    if (!bounds.isValid()) return false;

    let best = null;
    for (const left of xs) for (const right of xs) for (const top of ys) for (const bottom of ys) {
      const width = right - left;
      const height = bottom - top;
      if (width < 70 || height < 70 || blocks.some((block) =>
        left < block.right && right > block.left && top < block.bottom && bottom > block.top)) continue;
      const zoom = Math.min(14, map.getBoundsZoom(bounds, false, [size.x - width, size.y - height]));
      const area = width * height;
      if (best && (best.zoom > zoom || (best.zoom === zoom && best.area >= area))) continue;
      best = { left, right, top, bottom, zoom, area };
    }
    if (!best) return false;
    map.fitBounds(bounds, {
      animate: false, maxZoom: 14,
      paddingTopLeft: [best.left, best.top],
      paddingBottomRight: [size.x - best.right, size.y - best.bottom],
    });
    return true;
  }
  function open({ map, features, trigger, showOnMap = () => true, onClose = () => {} }) {
    if (current) {
      current.focus();
      return current;
    }
    const M = window.MetroRideModel;
    if (!M || !window.L) throw new Error("Metro ride scripts unavailable");
    const route = M.routeFromFeatures(features);
    if (!route || !Array.isArray(M.STOPS) || M.STOPS.length !== 4) throw new Error("Metro ride data unavailable");
    const stops = M.STOPS;
    const dock = document.createElement("section");
    dock.id = "metro-ride";
    dock.className = "metro-ride";
    dock.setAttribute("aria-labelledby", "metro-ride-heading");
    dock.setAttribute("aria-describedby", "metro-ride-notice");
    dock.innerHTML = markup;
    const title = dock.querySelector("#metro-ride-heading");
    const scene = dock.querySelector("#metro-ride-scene");
    const train = dock.querySelector("[data-metro-ride-scene-train]");
    const shaft = dock.querySelector("[data-ride-shaft]");
    const position = dock.querySelector("[data-ride-position]");
    const nextLabel = dock.querySelector("[data-ride-next]");
    const notice = dock.querySelector("[data-ride-map-note]");
    const showMap = dock.querySelector('[data-ride-action="show-map"]');
    const mapTools = dock.querySelector("[data-ride-map-tools]");
    const mapFeedback = dock.querySelector("#metro-ride-map-feedback");
    const status = dock.querySelector("[data-ride-status]");
    const compactText = dock.querySelector("[data-ride-compact]");
    const detail = dock.querySelector("#metro-ride-content");
    const fold = dock.querySelector('[data-ride-action="fold"]');
    const play = dock.querySelector('[data-ride-action="play"]');
    const previous = dock.querySelector('[data-ride-action="previous"]');
    const next = dock.querySelector('[data-ride-action="next"]');
    const list = dock.querySelector(".metro-ride__stops");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const findStop = (code) => stops.find((stop) => stop.code === code);
    const findIndex = (code) => stops.findIndex((stop) => stop.code === code);
    let ride = M.createRideState();
    let cursor = null;
    let raf = null;
    let lastTick = null;
    let lastStop = "";
    let renderedStation = null;
    let sceneLevel = null;
    const setText = (element, value) => { if (element.textContent !== value) element.textContent = value; };
    const setAttribute = (element, key, value) => {
      if (element.getAttribute(key) !== value) element.setAttribute(key, value);
    };
    let closed = false;
    let compact = false;

    const stationButtons = stops.map((stop) => {
      const li = document.createElement("li");
      const button = document.createElement("button");
      const label = document.createElement("span");
      const kind = document.createElement("small");
      button.type = "button";
      button.dataset.rideStation = stop.code;
      label.textContent = `Ga ${stop.name}`;
      kind.textContent = stationKind[stop.level] || "";
      button.append(label, kind);
      li.append(button);
      list.append(li);
      return button;
    });

    function removeCursor() {
      if (cursor) {
        cursor.remove();
        cursor = null;
      }
    }

    function updateCursor(frame) {
      const visible = showOnMap();
      const hideAction = !route.hasMapPath || !visible;
      if (mapTools.hidden !== hideAction) {
        if (hideAction && mapTools.contains(document.activeElement)) fold.focus({ preventScroll: true });
        mapTools.hidden = hideAction;
      }
      const latLng = frame.latLng;
      const usable = route.hasMapPath && Array.isArray(latLng) && latLng.length === 2 && latLng.every(Number.isFinite);
      const message = !route.hasMapPath
        ? "Không có đường chạy trên bản đồ; vẫn xem được bốn ga."
        : !visible ? "Tuyến đang ẩn trên bản đồ." : "";
      setText(notice, message);
      if (notice.hidden !== !message) notice.hidden = !message;
      if (!usable || !visible) {
        removeCursor();
        return;
      }
      if (!cursor) {
        cursor = L.marker(latLng, {
          keyboard: false,
          interactive: false,
          zIndexOffset: 900,
          alt: "",
          icon: L.divIcon({
            className: "metro-ride-cursor",
            iconSize: [22, 22],
            iconAnchor: [11, 11],
            html: '<span data-metro-ride-map-train aria-hidden="true"></span>',
          }),
        }).addTo(map);
        cursor.getElement()?.setAttribute("aria-hidden", "true");
      } else {
        cursor.setLatLng(latLng);
      }
    }

    function render() {
      const frame = M.rideFrame(route, ride);
      const at = findStop(frame.atStationCode);
      const from = findStop(frame.fromCode) || stops[0];
      const to = findStop(frame.toCode) || from;
      const fromIndex = findIndex(from.code);
      const toIndex = findIndex(to.code);
      // The illustrative scenes separate the two environments. Do not draw a fictitious portal.
      const changesLevel = from.level !== to.level && !at;
      const t = Number.isFinite(frame.t) ? Math.max(0, Math.min(1, frame.t)) : 0;
      const a = schematicPoints[fromIndex];
      const b = schematicPoints[toIndex];
      let x = a[0] + (b[0] - a[0]) * t;
      let y = a[1] + (b[1] - a[1]) * t;
      let alpha = 1;
      if (at) {
        [x, y] = schematicPoints[findIndex(at.code)];
      } else if (changesLevel) {
        [x, y] = t < 0.5 ? a : b;
        const fade = Math.abs(2 * t - 1);
        alpha = ride.playing ? fade : Math.max(0.65, fade);
      }
      if (!compact) {
        setAttribute(train, "transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
        setAttribute(train, "opacity", alpha.toFixed(2));
      }
      const level = at?.level || (changesLevel && t >= 0.5 ? to.level : from.level);
      if (sceneLevel !== level) {
        sceneLevel = level;
        scene.dataset.level = level;
        shaft.setAttribute("opacity", level === "elevated" ? "1" : "0");
      }
      const text = at
        ? `Ga ${findIndex(at.code) + 1}/4 · ${at.name} · ${stationKind[at.level]}`
        : `${from.name} → ${to.name}`;
      const atStart = at?.code === stops[0].code;
      const atEnd = at?.code === stops[3].code;
      const nextStop = findStop(frame.nextStationCode);
      const nextText = atEnd ? "Kết thúc đoạn mô phỏng" : nextStop ? `Ga tiếp theo: ${nextStop.name}` : "";
      setText(position, text);
      setText(compactText, at ? `Ga ${findIndex(at.code) + 1}/4 · ${at.name}` : `${from.name} → ${to.name}`);
      setText(nextLabel, nextText);
      if (at && at.code !== lastStop) {
        lastStop = at.code;
        setText(status, nextText ? `${text}. ${nextText}.` : text);
      } else if (!at && lastStop) {
        lastStop = "";
        setText(status, "");
      }
      setAttribute(previous, "aria-disabled", String(atStart));
      setAttribute(next, "aria-disabled", String(atEnd));
      if (play.hidden !== motion.matches) play.hidden = motion.matches;
      setText(play, ride.playing ? "Tạm dừng" : atEnd ? "Chạy lại" : ride.position > 0 ? "Tiếp tục" : "Chạy mô phỏng");
      const activeCode = at?.code || null;
      if (renderedStation !== activeCode) {
        renderedStation = activeCode;
        stationButtons.forEach((button) => {
          if (button.dataset.rideStation === activeCode) button.setAttribute("aria-current", "step");
          else if (button.hasAttribute("aria-current")) button.removeAttribute("aria-current");
        });
      }
      updateCursor(frame);
    }
    function cancelFrame() {
      if (raf != null) cancelAnimationFrame(raf);
      raf = null;
      lastTick = null;
    }

    function animate(now) {
      raf = null;
      if (closed || !ride.playing || motion.matches || document.hidden) return;
      const elapsedMs = lastTick == null ? 0 : Math.min(80, Math.max(0, now - lastTick));
      lastTick = now;
      ride = M.reduceRide(ride, { type: "tick", elapsedMs });
      render();
      if (ride.playing) raf = requestAnimationFrame(animate);
      else lastTick = null;
    }

    function dispatch(action) {
      ride = M.reduceRide(ride, action);
      render();
      if (ride.playing && !motion.matches && !document.hidden && raf == null) {
        raf = requestAnimationFrame(animate);
      } else if (!ride.playing) {
        cancelFrame();
      }
    }

    function pauseWhenHidden() {
      if (document.hidden && ride.playing) dispatch({ type: "pause" });
    }

    function onPageHide() {
      if (ride.playing) dispatch({ type: "pause" });
    }

    function syncMotion() {
      const focusWasPlay = document.activeElement === play;
      if (motion.matches && (ride.playing || !Number.isInteger(ride.position))) {
        cancelFrame();
        const frame = M.rideFrame(route, ride);
        dispatch({ type: "seek", code: frame.atStationCode || (frame.t < 0.5 ? frame.fromCode : frame.toCode) });
      } else {
        render();
      }
      if (motion.matches && focusWasPlay) {
        const target = next.getAttribute("aria-disabled") === "true" ? previous : next;
        target.focus({ preventScroll: true });
      }
    }

    function setCompact(value) {
      if (value === compact) return;
      compact = value;
      dock.classList.toggle("is-compact", compact);
      detail.hidden = compact;
      compactText.hidden = !compact;
      const label = compact ? "Mở rộng mô phỏng" : "Thu gọn mô phỏng";
      fold.setAttribute("aria-expanded", String(!compact));
      fold.setAttribute("aria-label", label);
      fold.title = label;
      fold.textContent = compact ? "+" : "−";
      render();
    }

    function reportMap(message, showDetails = false) {
      setText(status, message);
      setText(mapFeedback, showDetails ? message : "");
      mapFeedback.hidden = !showDetails;
    }

    function focusMap() {
      if (!route.hasMapPath || !showOnMap()) return;
      let popupOpen = false;
      map.eachLayer((layer) => { if (layer instanceof L.Popup) popupOpen = true; });
      if (popupOpen) {
        reportMap("Bấm vào vùng trống trên bản đồ để đóng chi tiết ga, rồi thử lại.", true);
        return;
      }
      fold.focus({ preventScroll: true });
      setCompact(true);
      if (!fitRidePath(map, dock, route, features, stops)) {
        setCompact(false);
        showMap.focus();
        reportMap("Không đủ chỗ để định vị bốn ga. Bạn vẫn có thể di chuyển bản đồ bằng tay.", true);
        return;
      }
      reportMap("Đã định vị bốn ga trên bản đồ.");
    }

    function close({ restoreFocus = true } = {}) {
      if (closed) return;
      closed = true;
      cancelFrame();
      removeCursor();
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      window.removeEventListener("pagehide", onPageHide);
      motion.removeEventListener("change", syncMotion);
      dock.remove();
      document.body.classList.remove("metro-ride-open");
      current = null;
      onClose({ trigger, restoreFocus });
    }

    dock.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button || button.getAttribute("aria-disabled") === "true") return;
      const code = button.dataset.rideStation;
      if (code) {
        dispatch({ type: "seek", code });
        return;
      }
      switch (button.dataset.rideAction) {
        case "fold":
          setCompact(!compact);
          break;
        case "show-map":
          focusMap();
          break;
        case "close":
          close();
          break;
        case "previous":
          dispatch({ type: "step", delta: -1 });
          break;
        case "next":
          dispatch({ type: "step", delta: 1 });
          break;
        case "play":
          if (!motion.matches && !document.hidden) dispatch({ type: ride.playing ? "pause" : "play" });
          break;
      }
    });

    dock.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      event.preventDefault();
      close();
    });

    document.body.append(dock);
    try {
      render();
      document.body.classList.add("metro-ride-open");
      document.addEventListener("visibilitychange", pauseWhenHidden);
      window.addEventListener("pagehide", onPageHide);
      motion.addEventListener("change", syncMotion);
    } catch (error) {
      removeCursor();
      dock.remove();
      document.body.classList.remove("metro-ride-open");
      throw error;
    }
    const focus = () => title.focus({ preventScroll: true });
    current = { close, focus, syncMap: () => updateCursor(M.rideFrame(route, ride)) };
    focus();
    return current;
  }

  window.MetroRideUI = Object.freeze({ open });
})();
