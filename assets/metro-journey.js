(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MetroJourney = api;
})(globalThis, function () {
  "use strict";

  const plannedNames = ["Bến Thành", "Tao Đàn", "Dân Chủ", "Hòa Hưng", "Lê Thị Riêng",
    "Phạm Văn Hai", "Bảy Hiền", "Nguyễn Hồng Đào", "Bà Quẹo", "Phạm Văn Bạch", "Tân Bình"];
  const definitions = [
    { code: "H.1a", order: 101, count: 14, planned: false },
    { code: "H.2a1", order: 1, count: 11, planned: true },
  ];
  const source = {
    service: "https://tphcm.baochinhphu.vn/nguoi-dan-tphcm-hao-huc-trai-nghiem-chuyen-metro-dau-tien-101241222154957649.htm",
    order: "https://lethycorp.com/wp-content/uploads/elementor/forms/69d45bd7072cb.pdf#page=7",
    progress: "https://tphcm.chinhphu.vn/chuan-bi-khoi-cong-them-3-tuyen-metro-dai-gan-91-km-101261002170840728.htm",
    transfer: "https://tphcm.chinhphu.vn/thong-nhat-lam-tuyen-metro-so-2-bang-von-ngan-sach-thanh-pho-101241126110803596.htm",
  };
  const transferIds = ["H.1a:L101", "H.2a1:ST01"];
  const sample = ["H.1a:L106", "H.2a1:ST03"];
  const normalize = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/đ/g, "d").replace(/^ga\s+/, "").trim();
  const validPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
    Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;

  function makeRoutes(stations, lines) {
    if (!Array.isArray(stations) || !Array.isArray(lines)) return [];
    return definitions.flatMap(def => {
      const candidates = stations.filter(f => f.properties?.project_code === def.code);
      if (candidates.length !== def.count) return [];
      const routeLines = lines.filter(({ properties: p }) => p?.project_code === def.code &&
        p.stage === "2030" && (!def.planned || p.line_role === "passenger_mainline"));
      if (routeLines.length !== 1) return [];
      const ordered = new Map();
      for (const feature of candidates) {
        const p = feature.properties;
        const order = p.station_order - def.order;
        const code = def.planned ? "ST" + String(order + 1).padStart(2, "0") : "L" + p.station_order;
        if (p.stage !== "2030" || !Number.isInteger(order) || order < 0 || order >= def.count ||
            ordered.has(order) || feature.geometry?.type !== "Point" || !validPoint(feature.geometry.coordinates) ||
            !normalize(p.station_name) || (def.planned
              ? normalize(p.station_name) !== normalize(plannedNames[order]) ||
                (p.project_station_code && p.project_station_code !== code)
              : p.station_code !== code || (!order && normalize(p.station_name) !== "ben thanh"))) return [];
        const name = def.planned ? "Ga " + plannedNames[order] :
          (code === "L104" ? "Ga Văn Thánh" : code === "L114" ? "Ga Suối Tiên" : p.station_name);
        ordered.set(order, { id: def.code + ":" + code, code, order, name,
          point: feature.geometry.coordinates, feature });
      }
      const nodes = Array.from({ length: def.count }, (_, i) => ordered.get(i));
      return [{ ...def, line: routeLines[0], nodes }];
    });
  }

  function makeGraph(routes, { planning = false, visible = () => true } = {}) {
    const corridors = routes.filter(route => (!route.planned || planning) &&
      visible(route.line.properties) && route.nodes.every(node => visible(node.feature.properties)));
    const groups = new Map(corridors.map(route => [route.code, route]));
    const nodes = new Map();
    const edges = new Map();
    for (const route of corridors) {
      route.nodes.forEach(node => {
        nodes.set(node.id, node);
        edges.set(node.id, []);
      });
      for (let i = 1; i < route.nodes.length; i++) {
        const a = route.nodes[i - 1].id, b = route.nodes[i].id;
        edges.get(a).push({ to: b, route });
        edges.get(b).push({ to: a, route });
      }
    }
    // The approved planned connection is an explicit pair of records, not a
    // geometry intersection. Do not extend it to H.2a2, H.12 or other tuples.
    const [a, b] = transferIds;
    if (planning && edges.has(a) && edges.has(b)) {
      edges.get(a).push({ to: b, transfer: true });
      edges.get(b).push({ to: a, transfer: true });
    }
    return { corridors, groups, nodes, edges };
  }

  function planJourney(graph, from, to) {
    if (!from || !to) return { state: "empty" };
    if (!graph.nodes.has(from) || !graph.nodes.has(to)) return { state: "unsupported" };
    if (from === to) return { state: "same" };
    // The supported corridors currently have at most one path. Keep the
    // ordering explicit if other validated alternatives are added later.
    const compare = (a, b) => a.transfers - b.transfers || a.stops - b.stops;
    const start = { id: from, transfers: 0, stops: 0, path: [] };
    const best = new Map([[from, start]]);
    const queue = [start];
    while (queue.length) {
      queue.sort(compare);
      const step = queue.shift();
      if (best.get(step.id) !== step) continue;
      if (step.id === to) {
        const legs = [], transfers = [];
        for (const edge of step.path) {
          const a = graph.nodes.get(edge.from), b = graph.nodes.get(edge.to);
          if (edge.transfer) {
            transfers.push({ after: legs.length, from: a, to: b });
          } else {
            const previous = legs.at(-1);
            if (previous?.route === edge.route) previous.stations.push(b);
            else legs.push({ route: edge.route, stations: [a, b],
              direction: b.order > a.order ? edge.route.nodes.at(-1) : edge.route.nodes[0] });
          }
        }
        return { state: "ready", planned: !!transfers.length || legs.some(leg => leg.route.planned),
          stopCount: step.stops, legs, transfers, from: graph.nodes.get(from), to: graph.nodes.get(to) };
      }
      for (const edge of graph.edges.get(step.id) || []) {
        const candidate = { id: edge.to, transfers: step.transfers + Number(!!edge.transfer),
          stops: step.stops + Number(!edge.transfer), path: [...step.path, { ...edge, from: step.id }] };
        if (!best.has(edge.to) || compare(candidate, best.get(edge.to)) < 0) {
          best.set(edge.to, candidate);
          queue.push(candidate);
        }
      }
    }
    return { state: "unsupported" };
  }

  // Slice the displayed map geometry for presentation only. Its proximity and
  // order checks can suppress a visual highlight, but never create rail edges.
  function clipLeg(leg) {
    const g = leg.route.line.geometry;
    const parts = g?.type === "LineString" ? [g.coordinates] : g?.type === "MultiLineString" ? g.coordinates : [];
    if (!parts.length || parts.some(part => !Array.isArray(part) || part.length < 2 || !part.every(validPoint))) return null;
    const pts = [...parts[0]];
    for (const part of parts.slice(1)) {
      const end = pts.at(-1);
      if (Math.hypot(end[0] - part[0][0], end[1] - part[0][1]) > 0.0002) return null;
      pts.push(...part);
    }
    function project([x, y]) {
      let best = null;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        const dx = bx - ax, dy = by - ay, denom = dx * dx + dy * dy;
        if (!denom) continue;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / denom));
        const point = [ax + dx * t, ay + dy * t];
        const distance = Math.hypot(point[0] - x, point[1] - y);
        if (!best || distance < best.distance) best = { index: i, t, point, distance };
      }
      return best?.distance <= 0.003 ? best : null;
    }
    const positions = leg.stations.map(station => project(station.point));
    if (positions.some(position => !position)) return null;
    const order = p => p.index + p.t;
    const reverse = order(positions[0]) > order(positions.at(-1));
    if (reverse) positions.reverse();
    if (positions.some((p, i) => i > 0 && order(p) <= order(positions[i - 1]))) return null;
    const first = positions[0], last = positions.at(-1);
    const line = [first.point, ...pts.slice(first.index + 1, last.index + 1), last.point];
    return reverse ? line.reverse() : line;
  }

  const copy = {
    vi: {
      title: "Mô phỏng lộ trình", close: "Đóng", area: "Tìm đường theo các tuyến đang hiện trên bản đồ.",
      scope: "Phạm vi: Metro 1 và đoạn Metro 2 Bến Thành – Tham Lương. Chưa đủ dữ liệu cho các tuyến khác, kể cả lớp 2035 và 2045.",
      from: "Ga đi", to: "Ga đến", pick: "Chọn ga", example: "Thử Thảo Điền → Dân Chủ",
      show: "Tô lộ trình trên bản đồ", clear: "Xóa nét lộ trình", sources: "Nguồn & giới hạn",
      noEta: "Không tính thời gian, giờ khởi hành hay đường đi bộ chuyển tuyến.",
      ready: (n, m, p) => (p ? "Mô phỏng quy hoạch, không đi được như vậy hôm nay. " : "Hành trình trên tuyến đang chạy. ") +
        n + " chặng giữa các ga · " + m + " lần đổi tuyến" + (m ? " dự kiến." : "."),
      missing: "Chưa đủ dữ liệu lộ trình trong phạm vi đang xem.",
      empty: "Chọn hai ga có trong phạm vi đang xem.",
      same: "Ga đi và ga đến trùng nhau.",
      planning: "Quy hoạch · chưa vận hành", running: "Đang vận hành",
      transfer: "Trung chuyển dự kiến tại Bến Thành. Hiện chưa thể đổi tàu tại đây.",
      toward: "Hướng", solid: "Nét liền: đang chạy · nét đứt: quy hoạch. Hình học tham khảo.",
      shown: "Đã tô lộ trình tham khảo trên bản đồ.",
      notMapped: "Chưa có hình học phù hợp để tô đủ lộ trình này.",
      citations: ["Vận hành Metro 1", "Bản vẽ thứ tự ga Metro 2", "Tiến độ Metro 2", "Nguồn kết nối Bến Thành"],
    },
    en: {
      title: "Journey simulator", close: "Close", area: "Use the lines currently visible on the map.",
      scope: "Coverage: Metro 1 and the Bến Thành–Tham Lương section of Metro 2. Data is incomplete for other lines, including the 2035 and 2045 layers.",
      from: "From station", to: "To station", pick: "Choose station", example: "Try Thảo Điền → Dân Chủ",
      show: "Highlight on the map", clear: "Clear route highlight", sources: "Sources & limits",
      noEta: "No travel time, departure time or walking transfer is calculated.",
      ready: (n, m, p) => (p ? "Planning scenario. Not available to ride today. " : "Journey on an operating line. ") +
        n + " rail stops after boarding · " + m + (m === 1 ? " planned transfer." : " transfers."),
      missing: "Not enough journey data in the current map scope.",
      empty: "Choose two stations in the current map scope.",
      same: "Origin and destination are the same.",
      planning: "Planned · not in service", running: "In service",
      transfer: "Planned interchange at Bến Thành. You cannot transfer here today.",
      toward: "Toward", solid: "Solid: in service · dashed: planned. Geometry is approximate.",
      shown: "Reference route highlighted on the map.",
      notMapped: "There is not enough mapped geometry to highlight this journey.",
      citations: ["Metro 1 opening", "Metro 2 station-order drawing", "Metro 2 progress", "Bến Thành interchange"],
    },
  };

  function create({ document, stations, lines, getScope, showOnMap, clearMap, orderMap, focusMap }) {
    const routes = makeRoutes(stations, lines);
    const get = id => document.getElementById(id);
    const ids = ["JourneyLaunch", "JourneyDialog", "JourneyTitle", "JourneyClose", "JourneyArea",
      "JourneyScope", "JourneyFromLabel", "JourneyFrom", "JourneyToLabel", "JourneyTo",
      "JourneyExample", "JourneyResult", "JourneyLegs", "JourneyMap", "JourneyClear",
      "JourneyMapNote", "JourneySources", "JourneySourceLinks", "JourneyTiming", "JourneyAnnouncement"];
    const ui = Object.fromEntries(ids.map(id => [id.slice(7).toLowerCase(), get(id)]));
    if (Object.values(ui).some(node => !node) || !ui.dialog.showModal) return null;
    let graph, selected, mapped = null;
    const t = () => copy[globalThis.MetroI18n?.language() === "en" ? "en" : "vi"];
    const make = (tag, value) => {
      const node = document.createElement(tag);
      node.textContent = value;
      return node;
    };
    const routeName = (route) => route.planned ? "Metro 2 · Bến Thành – Tham Lương" : "Metro 1";
    function translate() {
      const locale = t();
      for (const [key, value] of Object.entries({
        launch: locale.title, title: locale.title, close: locale.close, area: locale.area, scope: locale.scope,
        fromlabel: locale.from, tolabel: locale.to, example: locale.example, map: locale.show,
        clear: locale.clear, sources: locale.sources, timing: locale.noEta,
      })) ui[key].textContent = value;
      ui.sourcelinks.replaceChildren(...Object.values(source).map((url, index) => {
        const li = document.createElement("li");
        const link = make("a", locale.citations[index]);
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        li.append(link);
        return li;
      }));
    }
    function choices(select, old) {
      const locale = t();
      const empty = make("option", locale.pick);
      empty.value = "";
      select.replaceChildren(empty, ...graph.corridors.map(route => {
        const group = document.createElement("optgroup");
        group.label = routeName(route) + " · " + (route.planned ? locale.planning : locale.running);
        group.append(...route.nodes.map(node => {
          const option = make("option", node.name);
          option.value = node.id;
          return option;
        }));
        return group;
      }));
      select.value = graph.nodes.has(old) ? old : "";
      select.disabled = !graph.nodes.size;
    }
    function clear() {
      mapped = null;
      clearMap();
      ui.clear.hidden = true;
      ui.announcement.textContent = "";
    }
    function render(didLoseSelection = false) {
      const locale = t();
      selected = planJourney(graph, ui.from.value, ui.to.value);
      const ready = selected.state === "ready";
      ui.result.textContent = ready ? locale.ready(selected.stopCount, selected.transfers.length, selected.planned)
        : selected.state === "same" ? locale.same
        : didLoseSelection || !graph.nodes.size || selected.state === "unsupported" ? locale.missing : locale.empty;
      ui.legs.replaceChildren();
      if (ready) {
        if (selected.transfers.some(item => item.after === 0)) {
          const row = make("li", locale.transfer);
          row.className = "journey-dialog__transfer";
          ui.legs.append(row);
        }
        selected.legs.forEach((leg, i) => {
          const li = document.createElement("li");
          const status = leg.route.planned ? locale.planning : locale.running;
          li.append(make("strong", routeName(leg.route) + " · " + status),
            make("p", locale.toward + " " + leg.direction.name),
            make("p", leg.stations.map(stop => stop.name).join(" → ")));
          ui.legs.append(li);
          const transfer = selected.transfers.find(item => item.after === i + 1);
          if (transfer) {
            const row = make("li", locale.transfer);
            row.className = "journey-dialog__transfer";
            ui.legs.append(row);
          }
        });
      }
      const segments = ready ? selected.legs.map(leg => ({ leg, points: clipLeg(leg) })) : [];
      const canDraw = segments.length > 0 && segments.every(item => item.points?.length > 1);
      ui.map.hidden = !canDraw;
      ui.mapnote.textContent = ready && selected.legs.length ? (canDraw ? locale.solid : locale.notMapped) : "";
      if (canDraw) selected.segments = segments;
    }
    function refresh() {
      const from = ui.from.value, to = ui.to.value;
      graph = makeGraph(routes, getScope());
      if (mapped) {
        if (planJourney(graph, mapped.from, mapped.to).state !== "ready") clear();
        else orderMap();
      }
      choices(ui.from, from);
      choices(ui.to, to);
      ui.example.hidden = !sample.every(id => graph.nodes.has(id));
      render(Boolean((from && !graph.nodes.has(from)) || (to && !graph.nodes.has(to))));
    }
    ui.launch.addEventListener("click", () => {
      refresh();
      ui.dialog.showModal();
      ui.title.focus({ preventScroll: true });
      ui.dialog.querySelector(".journey-dialog__body").scrollTop = 0;
    });
    ui.close.addEventListener("click", () => ui.dialog.close());
    ui.dialog.addEventListener("close", () => {
      const onMap = ui.dialog.returnValue === "map";
      ui.dialog.returnValue = "";
      if (onMap) focusMap();
      else ui.launch.focus({ preventScroll: true });
    });
    document.addEventListener("keydown", event => {
      if (ui.dialog.open && (event.key === "Escape" || event.key === "/")) event.stopImmediatePropagation();
    }, true);
    ui.from.addEventListener("change", () => render());
    ui.to.addEventListener("change", () => render());
    ui.example.addEventListener("click", () => {
      if (!sample.every(id => graph.nodes.has(id))) return;
      [ui.from.value, ui.to.value] = sample;
      render();
      ui.result.focus({ preventScroll: true });
    });
    ui.map.addEventListener("click", () => {
      if (!selected?.segments?.length) return;
      const plan = selected;
      mapped = { from: ui.from.value, to: ui.to.value };
      ui.clear.hidden = false;
      ui.announcement.textContent = t().shown;
      ui.dialog.close("map");
      showOnMap(plan);
    });
    ui.clear.addEventListener("click", () => {
      clear();
      ui.launch.focus({ preventScroll: true });
    });
    document.addEventListener("metro-language-change", () => {
      translate();
      if (mapped) ui.announcement.textContent = t().shown;
      refresh();
    });
    translate();
    refresh();
    ui.launch.hidden = false;
    return Object.freeze({ refresh, clear });
  }

  return Object.freeze({ makeRoutes, makeGraph, planJourney, clipLeg, create });
});
