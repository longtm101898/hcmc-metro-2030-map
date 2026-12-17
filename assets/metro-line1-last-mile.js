(function (root, factory) {
  const model = factory();
  if (typeof module === "object" && module.exports) module.exports = model;
  else root.MetroLine1LastMile = model;
})(globalThis, function () {
  "use strict";

  const checkedAt = "2026-12-16";
  const categories = Object.freeze({ exits: "Lối ra", parking: "Gửi xe", bus: "Đi buýt" });
  const sources = Object.freeze({
    hurc: Object.freeze({ title: "Sơ đồ ga · HURC", url: "https://hurc.metrohcm.ttgt.vn/trang-chu?lang=vi-vn&tenant=hurc", published: null }),
    access: Object.freeze({ title: "Vị trí thang máy và quy định giữ xe · 05/01/2026", url: "https://tphcm.chinhphu.vn/lap-dat-thang-may-tai-cac-cau-vuot-bo-hanh-tuyen-metro-1-101260105155500013.htm", published: "2026-01-05" }),
    lift: Object.freeze({ title: "Khánh thành thang máy · 17/11/2026", url: "https://tphcm.chinhphu.vn/khanh-thanh-he-thong-thang-may-tai-cau-vuot-bo-hanh-cac-nha-ga-tren-cao-tuyen-metro-so-1-101261117141252306.htm", published: "2026-11-17" }),
    thuDucExit: Object.freeze({ title: "HURC · Cầu bộ hành phía đường Song Hành · 13/10/2026", url: "https://hurc.metrohcm.ttgt.vn/xem-tin?id=792&lang=vi-vn&tenant=hurc", published: "2026-10-13" }),
    union: Object.freeze({ title: "Union Square · Lối số 4 · 14/07/2025", url: "https://unionsquare.vn/vi/tieng-viet-ket-noi-truc-tiep-voi-metro-so-1-buoc-chuyen-moi-giua-long-sai-gon/", published: "2025-07-14" }),
    park: Object.freeze({ title: "Hướng dẫn của Khu du lịch Suối Tiên", url: "https://suoitien.vn/metro-ben-thanh-suoi-tien", published: null }),
    terminal: Object.freeze({ title: "Hành lang đi bộ · Bến xe Miền Đông mới · 02/2025", url: "https://benxemiendongmoi.com.vn/Post/Detail/s/thue-quay-ban-ve-xe-khach-thang-02-2025", published: "2025-02" }),
    bus2026: Object.freeze({ title: "Điều chỉnh lộ trình áp dụng từ 01/01/2026", url: "https://ttbc-hcm.gov.vn/tphcm-thay-doi-lo-trinh-hang-loat-tuyen-xe-buyt-tu-ngay-1-1-2026-1020287.html", effectiveFrom: "2026-01-01", published: null }),
    bus158: Object.freeze({ title: "Nguồn kết nối tuyến 158 · 18/12/2024", url: "https://tphcm.chinhphu.vn/150-xe-buyt-dien-ket-noi-metro-so-1-san-sang-cho-khach-101241218142514531.htm", published: "2024-12-18" }),
    busRoute: Object.freeze({ title: "Danh mục tuyến buýt · Công báo 2026", url: "https://congbao.hochiminhcity.gov.vn/cong-bao/van-ban/nghi-quyet/so/09-2026-nq-hdnd/ngay/19-06-2026/tai-ve/49494?cbid=49646", published: "2026-06-19" }),
  });
  const codes = Object.freeze(Array.from({ length: 14 }, (_, i) => "L" + (101 + i)));
  const unknown = Object.freeze({ status: "unknown", text: "", sourceIds: Object.freeze([]) });
  const sourced = (text, ...sourceIds) => Object.freeze({ status: "partial", text, sourceIds: Object.freeze(sourceIds) });
  const day = sourced("Gửi trong ngày, từ 06:00 đến trước 23:00 theo thông báo; không gửi qua đêm. Chưa xác minh cổng bãi.", "access");
  const night = sourced("Thông báo có điểm gửi xe qua đêm tại ga; chưa xác minh cổng bãi.", "access");
  const twoLots = sourced("Bãi ở đầu cầu bộ hành phía Võ Nguyên Giáp cho gửi qua đêm. Bãi dưới ga chỉ giữ xe trong ngày, từ 06:00 đến trước 23:00.", "access");
  const lift = location => sourced(location + " Chưa có thông tin tình trạng hoạt động theo thời gian thực.", "access", "lift");
  const route159 = sourced("Tuyến 159 được công bố kết nối trực tiếp Văn Thánh và Tân Cảng. Kiểm tra trạm và chiều trước khi đi.", "bus2026");
  const entries = {
    L101: { exits: sourced("Đi chợ Bến Thành: Lối 3, đường Phan Chu Trinh, cạnh chợ.", "hurc"), parking: night,
      bus: sourced("Tuyến 155 được công bố có kết nối ga Bến Thành. Kiểm tra trạm và chiều trước khi đi.", "bus2026") },
    L102: { exits: sourced("Lối 4 nối thẳng tới tầng hầm Union Square.", "union") },
    L104: { parking: night, bus: route159 },
    L105: { exits: lift("Thang máy cầu vượt bộ hành nằm trên vỉa hè Nguyễn Hữu Cảnh."), parking: day,
      bus: sourced("Tuyến 158 (Bến xe buýt Văn Thánh–Cư xá Thanh Đa) và tuyến 159 được công bố kết nối ga. Kiểm tra trạm và chiều trước khi đi.", "bus158", "busRoute", "bus2026") },
    L106: { parking: twoLots },
    L107: { exits: lift("Hai thang máy cầu bộ hành: một ở dải phân cách Võ Nguyên Giáp, một bên đường song hành."), parking: day },
    L108: { exits: lift("Thang máy cầu bộ hành phía vỉa hè đường song hành Võ Nguyên Giáp."), parking: twoLots },
    L109: { exits: lift("Thang máy cầu bộ hành phía vỉa hè đường song hành."), parking: twoLots },
    L110: { exits: lift("Thang máy cầu bộ hành phía vỉa hè đường song hành."), parking: twoLots },
    L111: { exits: sourced("Có lối lên xuống cầu bộ hành phía đường Song Hành.", "thuDucExit"), parking: day },
    L112: { exits: lift("Thang máy cầu bộ hành phía vỉa hè đường song hành.") },
    L113: { exits: sourced("Theo cầu bộ hành để đến cổng Khu du lịch Suối Tiên. Thang máy bố trí ở dải phân cách đường song hành; chưa có trạng thái hoạt động theo thời gian thực.", "park", "access", "lift"), parking: day },
    L114: { exits: sourced("Đi theo hành lang bộ hành sang Bến xe Miền Đông mới. Nếu đi Khu du lịch Suối Tiên, xuống ở ga Đại học Quốc gia (L113).", "terminal", "park") },
  };
  const records = Object.freeze(Object.fromEntries(codes.map(code => [code,
    Object.freeze(Object.fromEntries(Object.keys(categories).map(key => [key, entries[code]?.[key] ?? unknown]))),
  ])));

  function forStation({ projectCode, stationCode } = {}) {
    return projectCode === "H.1a" && Object.hasOwn(records, stationCode) ? records[stationCode] : null;
  }

  function walkingLinks(coordinates) {
    if (!Array.isArray(coordinates) || coordinates.length !== 2 || !coordinates.every(Number.isFinite)) return [];
    const [lon, lat] = coordinates;
    if (Math.abs(lon) > 180 || Math.abs(lat) > 90) return [];
    const destination = lat + "," + lon;
    const google = new URL("https://www.google.com/maps/dir/");
    google.search = new URLSearchParams({ api: "1", destination, travelmode: "walking" });
    const apple = new URL("https://maps.apple.com/directions");
    apple.search = new URLSearchParams({ destination, mode: "walking" });
    return [["Google Maps", google.href], ["Apple Maps", apple.href]];
  }

  return Object.freeze({ checkedAt, categories, sources, codes, forStation, walkingLinks });
});
