(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MetroLine1Trip = api;
})(globalThis, function () {
  "use strict";

  const VNEID_INFO = "https://tphcm.chinhphu.vn/nguoi-dan-mua-ve-xe-buyt-va-metro-tren-vneid-101261015230041126.htm";
  const TRIAL_SOURCE = "https://www.qdnd.vn/kinh-te/tin-tuc/metro-ben-thanh-suoi-tien-van-hanh-thu-dot-cuoi-truoc-khi-chay-chinh-thuc-806658";
  const CHAINAGE_SOURCE = "https://thamvan.mae.gov.vn/Uploads/16122024/1I%28Scan%29%20B%C3%A1o%20c%C3%A1o%20%C4%91%E1%BB%81%20xu%E1%BA%A5t%20c%E1%BA%A5p%20GPMT_B%E1%BA%BFn%20Th%C3%A0nh%20Su%E1%BB%91i%20Ti%C3%AAn.pdf#page=19";
  // MAUR public permit dossier, Table 2. Distances are from track chainage,
  // not straight-line coordinates or the full 19.7 km including depot approach.
  const CHAINAGE_METRES = Object.freeze([4, 624, 1587, 3520, 4438, 5596, 6553, 8207, 9673, 11066, 12810, 15190, 16765, 18821]);
  // Dec 2024 HURC final trial reference: 29m30s end-to-end including
  // 30s at each intermediate stop, as reported by QDND. This is a model,
  // not a present-day timetable, live ETA or an assumption of even stop spacing.
  const END_TO_END_SECONDS = 29 * 60 + 30;
  const INTERMEDIATE_STOP_SECONDS = 30;
  const LINE_METRES = CHAINAGE_METRES.at(-1) - CHAINAGE_METRES[0];
  const RUNNING_SECONDS = END_TO_END_SECONDS - (CHAINAGE_METRES.length - 2) * INTERMEDIATE_STOP_SECONDS;

  function estimatedTrainMinutes(start, end) {
    if (![start, end].every(index => Number.isInteger(index) && index >= 0 && index < CHAINAGE_METRES.length)
        || start === end) return null;
    const running = RUNNING_SECONDS * Math.abs(CHAINAGE_METRES[end] - CHAINAGE_METRES[start]) / LINE_METRES;
    const dwell = (Math.abs(end - start) - 1) * INTERMEDIATE_STOP_SECONDS;
    return Math.max(1, Math.round((running + dwell) / 60));
  }

  function isOrderedLine1(stops) {
    return Array.isArray(stops) && stops.length === 14 && Array.from({ length: 14 }, (_, i) => {
      const stop = stops[i];
      return stop?.code === "L" + (101 + i) && typeof stop.name === "string" && !!stop.name.trim();
    }).every(Boolean);
  }

  // An operating-line itinerary and rough onboard estimate, not a timetable or fare engine.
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
      estimatedMinutes: estimatedTrainMinutes(start, end),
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
      ? "Khung giá niêm yết cho cả tuyến, không phải giá của cặp ga đang chọn. Tra giá chính xác trong ứng dụng HURC hoặc tại ga."
      : "Chưa có khung vé lượt được xác minh tại đây.";
    const source = reference?.fareSource;
    if (rates.length && source) bandSource.append(link(source[0], source[1]));
    else bandSource.hidden = true;
    const officialLookup = reference?.officialFareLinks ?? [];
    [...officialLookup, ["Cách mua vé qua VNeID", VNEID_INFO]].forEach(([label, href], index) => {
      if (index) links.append(" · ");
      links.append(link(label, href));
    });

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
      timing.replaceChildren(
        node("strong", "Ước tính trên tàu: khoảng " + trip.estimatedMinutes + " phút."),
        " Tính theo ",
        link("cự ly đường ray", CHAINAGE_SOURCE),
        " và ",
        link("mốc chạy thử HURC tháng 12/2024", TRIAL_SOURCE),
        ". Không phải giờ đến theo thời gian thực, không gồm chờ tàu hoặc đi bộ.",
      );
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

  return Object.freeze({ create, describeTrip, estimatedTrainMinutes });
});
