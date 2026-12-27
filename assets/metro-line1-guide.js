(function (root) {
  "use strict";

  const operator = "https://hurc.metrohcm.ttgt.vn/trang-chu?lang=vi-vn&tenant=hurc";
  const names = Object.freeze({ L104: "Ga Văn Thánh", L114: "Ga Suối Tiên" });
  const expectedCodes = Array.from({ length: 14 }, (_, i) => `L${101 + i}`);

  function orderedStops(features) {
    if (!Array.isArray(features)) return [];
    const stops = new Map();
    for (const [index, feature] of features.entries()) {
      const props = feature?.properties;
      if (props?.feature_type !== "station" || props.project_code !== "H.1a") continue;
      const { station_code: code, station_order: order, station_name: original } = props;
      if (!expectedCodes.includes(code) || order !== Number(code.slice(1)) || stops.has(code) ||
          typeof original !== "string" || !original.trim() ||
          feature.geometry?.type !== "Point" || !Array.isArray(feature.geometry.coordinates) || feature.geometry.coordinates.length !== 2 ||
          !feature.geometry.coordinates.every(Number.isFinite)) return [];
      stops.set(code, { code, name: names[code] || original.trim(), index, coordinates: [...feature.geometry.coordinates] });
    }
    return stops.size === expectedCodes.length ? expectedCodes.map(code => stops.get(code)) : [];
  }

  function create({ document, features, reference, onMap, canShowOnMap = () => true }) {
    const get = id => document.getElementById(id);
    const dialog = get("line1Guide");
    const launcher = get("line1GuideOpen");
    if (!dialog?.showModal || !launcher) return null;
    const title = get("line1GuideTitle");
    const scroller = get("line1GuideBody");
    const list = get("line1GuideStops");
    const directions = get("line1GuideDirections");
    const noData = get("line1GuideUnavailable");
    const station = get("line1GuideStation");
    const stationTitle = get("line1GuideStationTitle");
    const next = get("line1GuideNext");
    const access = get("line1GuideAccess");
    const mapButton = get("line1GuideShowStop");
    const progressNotice = get("line1GuideProgressNotice");
    const service = get("line1GuideService");
    const stops = orderedStops(features);
    const trip = root.MetroLine1Trip?.create({ document, stops, reference });
    let toward = "east";
    let current = null;

    const sequence = () => toward === "east" ? stops : [...stops].reverse();

    function render() {
      const rows = sequence();
      directions.hidden = !rows.length;
      noData.hidden = !!rows.length;
      list.closest("section").hidden = !rows.length;
      directions.querySelectorAll("button").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.toward === toward));
      });
      const existing = new Map([...list.querySelectorAll("button[data-stop]")].map(button => [button.dataset.stop, button]));
      list.replaceChildren(...rows.map(({ code, name }) => {
        const li = document.createElement("li");
        const button = existing.get(code) || document.createElement("button");
        button.className = "line1-guide__stop";
        button.type = "button";
        button.dataset.stop = code;
        button.textContent = name;
        button.setAttribute("aria-pressed", String(current?.code === code));
        li.append(button);
        return li;
      }));
      station.hidden = !current;
      if (!current) return;
      const blocked = !canShowOnMap(current.index);
      mapButton.disabled = blocked;
      if (progressNotice) {
        progressNotice.hidden = !blocked;
        if (blocked) mapButton.setAttribute("aria-describedby", progressNotice.id);
        else mapButton.removeAttribute("aria-describedby");
      }
      const following = rows[rows.findIndex(stop => stop === current) + 1];
      stationTitle.textContent = current.name;
      next.textContent = following ? `Ga kế tiếp: ${following.name}` : "Đây là ga cuối theo hướng đã chọn.";
    }

    directions.addEventListener("click", event => {
      const button = event.target.closest("button[data-toward]");
      if (!button || toward === button.dataset.toward) return;
      toward = button.dataset.toward;
      render();
    });
    list.addEventListener("click", event => {
      const button = event.target.closest("button[data-stop]");
      if (!button) return;
      current = stops.find(stop => stop.code === button.dataset.stop);
      render();
      const details = reference?.createStationAccess(document, {
        projectCode: "H.1a", stationCode: current.code, coordinates: current.coordinates,
      });
      access.replaceChildren();
      if (details) access.append(details);
      else {
        const link = document.createElement("a");
        link.href = operator;
        link.textContent = "Tra thông tin ga tại HURC";
        access.append(link);
      }
      stationTitle.focus();
    });
    let serviceTimer;
    function refreshService() {
      clearTimeout(serviceTimer);
      const info = reference?.createServiceDetails(document);
      if (!info) return;
      const previous = service.querySelector("details");
      const focused = previous?.contains(document.activeElement);
      info.open = !!previous?.open && dialog.open;
      service.replaceChildren(info);
      if (focused) info.querySelector("summary").focus({ preventScroll: true });
      // Refresh even when the guide stays open across midnight in Vietnam.
      const now = Date.now();
      const change = ["2027-01-01", "2027-01-02"]
        .map(day => Date.parse(day + "T00:00:00+07:00")).find(time => time > now);
      if (change && change - now < 2 ** 31) serviceTimer = setTimeout(refreshService, change - now);
    }

    launcher.addEventListener("click", () => {
      toward = "east";
      current = null;
      trip?.reset();
      access.replaceChildren();
      refreshService();
      render();
      dialog.showModal();
      scroller.scrollTop = 0;
      title.focus({ preventScroll: true });
    });
    get("line1GuideClose").addEventListener("click", () => dialog.close());
    mapButton.addEventListener("click", () => {
      if (!current || !canShowOnMap(current.index)) return;
      dialog.close("map");
      onMap(current.index);
    });
    dialog.addEventListener("close", () => {
      clearTimeout(serviceTimer);
      if (dialog.returnValue !== "map") launcher.focus({ preventScroll: true });
      dialog.returnValue = "";
    });

    // Install before Nearby's capture listener. Keep Escape's native dialog
    // dismissal (no preventDefault), but don't let it also cancel map pinning.
    document.addEventListener("keydown", event => {
      if (dialog.open && (event.key === "Escape" || event.key === "/")) event.stopImmediatePropagation();
    }, true);
    launcher.hidden = false;
    return { dialog };
  }

  const api = Object.freeze({ orderedStops, create });
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MetroLine1Guide = api;
})(globalThis);
