(function (root, factory) {
  const reference = factory();
  if (typeof module === "object" && module.exports) module.exports = reference;
  else root.MetroLine1Reference = reference;
})(globalThis, function () {
  "use strict";

  const HURC_HOME = "https://hurc.metrohcm.ttgt.vn/trang-chu?lang=vi-vn&tenant=hurc";
  const HURC_LOOKUP = "https://hurc.metrohcm.ttgt.vn/lich-chay-tau?lang=vi-vn&tenant=hurc";
  const MULTIGO = "https://multigo.golabs.vn/huong-dan-su-dung/tra-cuu-thong-tin-tuyen-xe/";
  const sources = {
    hours: ["Lịch tuyến công bố 02/12/2026", "https://tphcm.chinhphu.vn/metro-so-1-keo-dai-thoi-gian-hoat-dong-den-23h-vao-cuoi-tuan-101261201214943929.htm"],
    fares: ["Bảng giá công bố 21/11/2024", "https://tphcm.chinhphu.vn/chot-gia-ve-di-tau-dien-metro-so-1-101241121125611214.htm"],
    operator: ["HURC", HURC_HOME],
    access: ["Vị trí thang máy và quy định giữ xe · 05/01/2026", "https://tphcm.chinhphu.vn/lap-dat-thang-may-tai-cac-cau-vuot-bo-hanh-tuyen-metro-1-101260105155500013.htm"],
    lift: ["Khánh thành thang máy · 17/11/2026", "https://tphcm.chinhphu.vn/khanh-thanh-he-thong-thang-may-tai-cau-vuot-bo-hanh-cac-nha-ga-tren-cao-tuyen-metro-so-1-101261117141252306.htm"],
    busConnection: ["Nguồn kết nối tuyến 158 · 18/12/2024", "https://tphcm.chinhphu.vn/150-xe-buyt-dien-ket-noi-metro-so-1-san-sang-cho-khach-101241218142514531.htm"],
    busRoute: ["Danh mục tuyến buýt · Công báo 2026", "https://congbao.hochiminhcity.gov.vn/cong-bao/van-ban/nghi-quyet/so/09-2026-nq-hdnd/ngay/19-06-2026/tai-ve/49494?cbid=49646"],
    busLookup: ["Tra điểm đón và chiều trên MultiGo", MULTIGO],
  };

  const hours = [
    ["Thứ Hai–Thứ Năm", "05:00–22:00"],
    ["Thứ Sáu–Chủ nhật", "05:00–23:00"],
    ["Riêng 24 và 31/12/2026", "05:00–23:00"],
  ];
  const frequency = "Giờ cao điểm: 6–7 phút/chuyến. Các khung khác: 8, 10, 12 hoặc 15 phút/chuyến tùy lịch.";
  const fares = [
    ["Vé lượt · tiền mặt", "7.000–20.000 ₫"],
    ["Vé lượt · không tiền mặt", "6.000–19.000 ₫"],
    ["Vé ngày / vé 3 ngày", "40.000 / 90.000 ₫"],
    ["Vé tháng phổ thông", "300.000 ₫"],
    ["Vé tháng học sinh, sinh viên", "150.000 ₫"],
  ];

  const pilot = new Map([
    ["L101", [
      ["Ra khỏi ga", "Đi chợ Bến Thành: Lối 3, đường Phan Chu Trinh, cạnh chợ.", ["operator"]],
      ["Gửi xe", "Thông báo có điểm gửi xe qua đêm tại ga; chưa xác minh cổng bãi.", ["access"]],
      ["Đi buýt", "Tra trạm và chiều xe buýt quanh ga trước khi đi.", ["busLookup"]],
    ]],
    ["L105", [
      ["Thang máy", "Thang máy cầu vượt bộ hành nằm trên vỉa hè Nguyễn Hữu Cảnh. Chưa có thông tin tình trạng hoạt động theo thời gian thực.", ["access", "lift"]],
      ["Gửi xe", "Gửi trong ngày, từ 06:00 đến trước 23:00 theo thông báo; không gửi qua đêm.", ["access"]],
      ["Đi buýt", "Tuyến 158 (Bến xe buýt Văn Thánh–Cư xá Thanh Đa) được công bố kết nối ga. Kiểm tra trạm và chiều trước khi đi.", ["busLookup", "busConnection", "busRoute"]],
    ]],
    ["L106", [
      ["Gửi xe", "Bãi ở đầu cầu bộ hành phía Võ Nguyên Giáp cho gửi qua đêm. Bãi dưới ga chỉ giữ xe trong ngày, từ 06:00 đến trước 23:00.", ["access"]],
      ["Đi buýt", "Tra trạm và chiều xe buýt quanh ga trước khi đi.", ["busLookup"]],
    ]],
  ]);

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
      link(document, "Tra lịch theo ga và bảng giá tại HURC", HURC_LOOKUP),
    );
    return details;
  }

  function createStationAccess(document, { projectCode, stationCode } = {}) {
    if (projectCode !== "H.1a" || !/^L10[1-9]$|^L11[0-4]$/.test(stationCode || "")) return null;
    const section = node(document, "section");
    section.className = "line1-reference line1-reference--access";
    section.append(node(document, "h3", "Tiếp cận ga"));
    const rows = pilot.get(stationCode);
    if (!rows) {
      section.append(node(document, "p", "Chưa xác minh thông tin chặng cuối cho ga này."),
        link(document, "Xem thông tin ga tại HURC", HURC_HOME));
      return section;
    }
    const list = node(document, "ul");
    list.className = "line1-reference__list";
    for (const [label, value, ids] of rows) {
      const row = node(document, "li");
      const text = node(document, "p");
      text.append(node(document, "strong", label + ": "), value);
      row.append(text, citation(document, ids));
      list.append(row);
    }
    section.append(list);
    return section;
  }

  return Object.freeze({ createServiceDetails, createStationAccess });
});
