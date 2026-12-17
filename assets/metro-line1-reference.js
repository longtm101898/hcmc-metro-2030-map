(function (root, factory) {
  const reference = factory(typeof module === "object" && module.exports
    ? require("./metro-line1-last-mile.js") : root.MetroLine1LastMile);
  if (typeof module === "object" && module.exports) module.exports = reference;
  else root.MetroLine1Reference = reference;
})(globalThis, function (lastMile) {
  "use strict";

  const HURC_HOME = "https://hurc.metrohcm.ttgt.vn/trang-chu?lang=vi-vn&tenant=hurc";
  const HURC_UPDATES = "https://hurc.metrohcm.ttgt.vn/tin-tuc?lang=vi-vn&tenant=hurc";
  const officialFareLinks = Object.freeze([
    Object.freeze(["HCMC Metro HURC trên iPhone", "https://apps.apple.com/vn/app/hcmc-metro-hurc/id6449395180"]),
    Object.freeze(["HCMC Metro HURC trên Android", "https://play.google.com/store/apps/details?id=com.fts.metro"]),
  ]);
  const MULTIGO = "https://multigo.golabs.vn/huong-dan-su-dung/tra-cuu-thong-tin-tuyen-xe/";
  const sources = {
    hours: ["Lịch tuyến công bố 02/12/2026", "https://tphcm.chinhphu.vn/metro-so-1-keo-dai-thoi-gian-hoat-dong-den-23h-vao-cuoi-tuan-101261201214943929.htm"],
    fares: ["Bảng giá công bố 21/11/2024", "https://tphcm.chinhphu.vn/chot-gia-ve-di-tau-dien-metro-so-1-101241121125611214.htm"],
    operator: ["HURC", HURC_HOME],
    busLookup: ["Tra điểm đón và chiều trên MultiGo", MULTIGO],
  };

  const hours = [
    ["Thứ Hai–Thứ Năm", "05:00–22:00"],
    ["Thứ Sáu–Chủ nhật", "05:00–23:00"],
    ["Riêng 24 và 31/12/2026", "05:00–23:00"],
  ];
  const frequency = "Giờ cao điểm: 6–7 phút/chuyến. Các khung khác: 8, 10, 12 hoặc 15 phút/chuyến tùy lịch.";
  const singleFareBands = Object.freeze([
    Object.freeze(["Vé lượt · tiền mặt", "7.000–20.000 ₫"]),
    Object.freeze(["Vé lượt · không tiền mặt", "6.000–19.000 ₫"]),
  ]);
  const fares = [
    ...singleFareBands,
    ["Vé ngày / vé 3 ngày", "40.000 / 90.000 ₫"],
    ["Vé tháng phổ thông", "300.000 ₫"],
    ["Vé tháng học sinh, sinh viên", "150.000 ₫"],
  ];

  function node(document, tag, value) {
    const element = document.createElement(tag);
    if (value) element.textContent = value;
    return element;
  }

  function link(document, title, href) {
    const element = node(document, "a", title);
    element.href = href;
    element.target = "_blank";
    element.rel = "noopener noreferrer";
    element.setAttribute("aria-label", title + " (mở tab mới)");
    return element;
  }

  function citation(document, ids) {
    const p = node(document, "p");
    p.className = "line1-reference__source";
    for (const [i, id] of ids.entries()) {
      if (i) p.append(" · ");
      p.append(link(document, ...sources[id]));
    }
    return p;
  }

  function pairs(document, entries) {
    const list = node(document, "dl");
    list.className = "line1-reference__list";
    for (const [label, value] of entries) {
      list.append(node(document, "dt", label), node(document, "dd", value));
    }
    return list;
  }

  const vietnamDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
  });

  function hasDecemberSchedule(date) {
    const parts = Object.fromEntries(vietnamDate.formatToParts(date).map(({ type, value }) => [type, value]));
    return parts.year === "2026" && parts.month === "12" && Number(parts.day) >= 2;
  }

  function createServiceDetails(document, date = new Date()) {
    const details = node(document, "details");
    details.className = "line1-reference line1-reference--service";
    details.append(
      node(document, "summary", "Giờ tàu & vé"),
      node(document, "h3", "Giờ hoạt động của tuyến"),
    );
    if (hasDecemberSchedule(date)) {
      details.append(
        node(document, "p", "Lịch áp dụng 02–31/12/2026 (giờ Việt Nam)."),
        pairs(document, hours),
        node(document, "p", frequency),
        node(document, "p", "Đây là khung chạy cả tuyến, không phải giờ chuyến đầu/cuối tại từng ga. Lịch dịp lễ có thể thay đổi."),
        citation(document, ["hours"]),
      );
    } else {
      details.append(node(document, "p", "Chưa có lịch đang áp dụng được xác minh tại đây. Tra giờ theo ga và ngày đi tại HURC."));
    }
    details.append(
      node(document, "h3", "Giá vé niêm yết"),
      pairs(document, fares),
      node(document, "p", "Vé lượt thay đổi theo chặng; mức trên không phải giá giữa hai ga cụ thể."),
      citation(document, ["fares"]),
      link(document, "Xem thông báo Metro 1 tại HURC", HURC_UPDATES),
      node(document, "p", "Để biết giá theo cặp ga, chọn ga trong ứng dụng HCMC Metro HURC hoặc hỏi tại ga."),
      ...officialFareLinks.map(([label, href]) => {
        const p = node(document, "p");
        p.append(link(document, label, href));
        return p;
      }),
    );
    return details;
  }

  function createStationAccess(document, { projectCode, stationCode, coordinates } = {}) {
    const record = lastMile?.forStation({ projectCode, stationCode });
    if (!record) return null;
    const section = node(document, "section");
    section.className = "line1-reference line1-reference--access";
    section.append(node(document, "h3", "Tiếp cận ga"));
    const walkLinks = lastMile.walkingLinks(coordinates);
    if (walkLinks.length) {
      section.append(node(document, "p", "Chỉ đường đi bộ đến điểm ga trên bản đồ, không phải một lối ra cụ thể. Chọn điểm xuất phát trong ứng dụng bản đồ."));
      const actions = node(document, "p");
      actions.className = "line1-walking-actions";
      for (const [name, href] of walkLinks) {
        actions.append(link(document, name, href));
      }
      section.append(actions);
    }
    const unver = {
      exits: "Chưa xác minh vị trí lối ra cho ga này. Xem sơ đồ ga HURC.",
      parking: "Chưa xác minh bãi gửi xe tại ga này.",
      bus: "Chưa xác minh tuyến buýt hoặc điểm đón cụ thể tại ga này.",
    };
    const list = node(document, "ul");
    list.className = "line1-reference__list";
    for (const [key, title] of Object.entries(lastMile.categories)) {
      const row = node(document, "li");
      const entry = record[key];
      const text = node(document, "p");
      text.append(node(document, "strong", title + ": "), entry.text || unver[key]);
      if (entry.status === "partial") text.append(" Thông tin chưa đầy đủ.");
      row.append(text);
      if (entry.sourceIds.length) {
        const citations = node(document, "p");
        citations.className = "line1-reference__source";
        entry.sourceIds.forEach((id, i) => {
          if (i) citations.append(" · ");
          const source = lastMile.sources[id];
          citations.append(link(document, source.title, source.url));
        });
        row.append(citations);
      }
      if (key === "bus") row.append(citation(document, ["busLookup"]));
      list.append(row);
    }
    section.append(list, link(document, "Xem thông tin ga tại HURC", HURC_HOME));
    return section;
  }

  return Object.freeze({ createServiceDetails, createStationAccess, singleFareBands, officialFareLinks, fareSource: Object.freeze([...sources.fares]) });
});
