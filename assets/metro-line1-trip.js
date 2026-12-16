(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MetroLine1Trip = api;
})(globalThis, function () {
  "use strict";

  const HURC_LOOKUP = "https://hurc.metrohcm.ttgt.vn/lich-chay-tau?lang=vi-vn&tenant=hurc";
  const VNEID_INFO = "https://tphcm.chinhphu.vn/nguoi-dan-mua-ve-xe-buyt-va-metro-tren-vneid-101261015230041126.htm";
  const FULL_LINE_SOURCE = "https://tphcm.baochinhphu.vn/nguoi-dan-tphcm-hao-huc-trai-nghiem-chuyen-metro-dau-tien-101241222154957649.htm";

  function isOrderedLine1(stops) {
    return Array.isArray(stops) && stops.length === 14 && Array.from({ length: 14 }, (_, i) => {
      const stop = stops[i];
      return stop?.code === "L" + (101 + i) && typeof stop.name === "string" && !!stop.name.trim();
    }).every(Boolean);
  }

  // An operating-line itinerary, not a timetable, fare engine or inter-line router.
  function describeTrip(stops, from, to) {
    if (!isOrderedLine1(stops)) return { state: "unavailable" };
    if (!from || !to) return { state: "empty" };
    const start = stops.findIndex(stop => stop.code === from);
    const end = stops.findIndex(stop => stop.code === to);
    if (start < 0 || end < 0) return { state: "unavailable" };
    if (start === end) return { state: "same" };
    const eastbound = end > start;
    const intermediate = stops.slice(Math.min(start, end) + 1, Math.max(start, end));
    if (!eastbound) intermediate.reverse();
    return {
      state: "ready",
      terminal: eastbound ? stops.at(-1) : stops[0],
      stationCount: Math.abs(end - start),
      intermediate,
    };
  }

  function create({ document, stops, reference }) {
    const get = id => document.getElementById(id);
    const root = get("line1Trip");
    const toggle = get("line1TripToggle");
    const panel = get("line1TripPanel");
    const from = get("line1TripFrom");
    const to = get("line1TripTo");
    const swap = get("line1TripSwap");
    const status = get("line1TripStatus");
    const answer = get("line1TripAnswer");
    const list = get("line1TripStops");
    const bands = get("line1TripFares");
    const bandSource = get("line1TripFareSource");
    const rateNote = get("line1TripFareNote");
    const links = get("line1TripLinks");
    const timing = get("line1TripTiming");
    if (![root, toggle, panel, from, to, swap, status, answer, list, bands, bandSource, rateNote, links, timing].every(Boolean) ||
        !isOrderedLine1(stops)) return null;
    const node = (tag, content) => {
      const item = document.createElement(tag);
      item.textContent = content;
      return item;
    };
    const link = (content, url) => {
      const item = node("a", content);
      item.href = url;
      item.target = "_blank";
      item.rel = "noopener noreferrer";
      item.setAttribute("aria-label", content + " (mở tab mới)");
      return item;
    };
    for (const { code, name } of stops) {
      for (const select of [from, to]) {
        const option = node("option", name);
        option.value = code;
        select.append(option);
      }
    }
    const rates = reference?.singleFareBands ?? [];
    bands.replaceChildren(...rates.flatMap(([label, amount]) => [node("dt", label), node("dd", amount)]));
    bands.hidden = !rates.length;
    rateNote.textContent = rates.length
      ? "Khung giá niêm yết cho cả tuyến, không phải giá của cặp ga đang chọn."
      : "Chưa có khung vé lượt được xác minh tại đây.";
    const source = reference?.fareSource;
    if (rates.length && source) bandSource.append(link(source[0], source[1]));
    else bandSource.hidden = true;
    links.append(link("Tra lịch và vé tại HURC", HURC_LOOKUP), " · ", link("Cách mua vé qua VNeID", VNEID_INFO));

    function paint() {
      const trip = describeTrip(stops, from.value, to.value);
      const ready = trip.state === "ready";
      answer.hidden = !ready;
      swap.disabled = !ready;
      list.replaceChildren();
      if (!ready) {
        status.textContent = trip.state === "same" ? "Ga đi và ga đến đang trùng nhau."
          : trip.state === "empty" ? "Chọn ga đi và ga đến trên Metro số 1."
          : "Chưa đủ dữ liệu cho chặng này.";
        return;
      }
      status.textContent = "Đi hướng " + trip.terminal.name + ". Tàu dừng ở " +
        trip.stationCount + " ga (tính cả ga đến). Không đổi tàu.";
      timing.replaceChildren();
      if (trip.stationCount === 13) {
        timing.append("Tham khảo toàn tuyến: khoảng 29 phút theo ",
          link("thông tin khai trương 22/12/2024", FULL_LINE_SOURCE),
          "; không gồm thời gian chờ tàu hay đi bộ, không phải giờ đến theo thời gian thực.");
      } else {
        timing.textContent = "Chưa có thời gian trên tàu đã xác minh cho cặp ga này. Tra lịch ở từng ga tại HURC.";
      }
      const hasIntermediate = trip.intermediate.length > 0;
      list.parentElement.hidden = !hasIntermediate;
      if (hasIntermediate) list.append(...trip.intermediate.map(stop => node("li", stop.name)));
    }
    function setExpanded(expanded) {
      panel.hidden = !expanded;
      toggle.setAttribute("aria-expanded", String(expanded));
    }
    function reset() {
      from.value = "";
      to.value = "";
      list.parentElement.open = false;
      setExpanded(false);
      paint();
    }

    toggle.addEventListener("click", () => setExpanded(panel.hidden));
    from.addEventListener("change", paint);
    to.addEventListener("change", paint);
    swap.addEventListener("click", () => {
      if (swap.disabled) return;
      [from.value, to.value] = [to.value, from.value];
      paint();
    });
    reset();
    root.hidden = false;
    return Object.freeze({ reset });
  }

  return Object.freeze({ create, describeTrip });
});
