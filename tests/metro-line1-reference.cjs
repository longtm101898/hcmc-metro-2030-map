const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createServiceDetails, createStationAccess } = require("../assets/metro-line1-reference.js");

class StubElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.attributes = {};
  }

  append(...children) { this.children.push(...children); }
  setAttribute(name, value) { this.attributes[name] = value; }
  set textContent(value) { this.children = [value]; }
  get textContent() { return this.children.map(child => child.textContent ?? child).join(""); }
}

const document = { createElement: tag => new StubElement(tag) };
const lookup = (stationCode, projectCode = "H.1a") => createStationAccess(document, { projectCode, stationCode });

function elements(element, name) {
  if (typeof element === "string") return [];
  return [...(element.tagName === name ? [element] : []), ...element.children.flatMap(child => elements(child, name))];
}

test("service details keep line hours, publication and year-bound exceptions distinct from a station timetable", () => {
  const service = createServiceDetails(document, new Date("2026-12-16T03:00:00Z"));
  assert.equal(service.tagName, "details");
  assert.equal(service.children[0].tagName, "summary");
  assert.equal(service.children[0].textContent, "Giờ tàu & vé");
  assert.match(service.textContent, /Thứ Hai–Thứ Năm05:00–22:00/);
  assert.match(service.textContent, /Thứ Sáu–Chủ nhật05:00–23:00/);
  assert.match(service.textContent, /Riêng 24 và 31\/12\/202605:00–23:00/);
  assert.match(service.textContent, /6–7 phút\/chuyến.*8, 10, 12 hoặc 15/);
  assert.match(service.textContent, /không phải giờ chuyến đầu\/cuối/);
  assert.ok(elements(service, "a").some(a => new URL(a.href).pathname === "/tin-tuc"));
  assert.ok(elements(service, "a").every(a => new URL(a.href).pathname !== "/lich-chay-tau"));
  assert.ok(elements(service, "a").some(a => a.textContent.includes("02/12/2026")));
});

test("the December schedule is suppressed before its start and after it ends, in Vietnam time", () => {
  const at = stamp => createServiceDetails(document, new Date(stamp)).textContent;
  assert.doesNotMatch(at("2026-12-01T16:59:59Z"), /05:00/);
  assert.match(at("2026-12-01T17:00:00Z"), /02–31\/12\/2026.*05:00/);
  assert.match(at("2026-12-31T16:59:59Z"), /05:00/);
  const expired = at("2026-12-31T17:00:00Z");
  assert.doesNotMatch(expired, /05:00|31\/12\/2026/);
  assert.match(expired, /276 lượt tàu.*5 phút.*00:30.*02:00.*Bến Thành.*Nhà hát Thành phố.*Ba Son/);
  assert.match(expired, /Chưa xác minh được lịch cả ngày.*HURC/);
  assert.match(at("2027-01-01T16:59:59Z"), /276 lượt/);
  const after = at("2027-01-01T17:00:00Z");
  assert.doesNotMatch(after, /05:00|276 lượt|00:30|02:00/);
  assert.match(after, /Chưa có lịch đang áp dụng.*HURC/);
  assert.match(expired, /300\.000 ₫/);
});

test("fare modes and time passes stay distinct and no per-pair estimate is offered", () => {
  const service = createServiceDetails(document, new Date("2026-12-16T03:00:00Z"));
  assert.deepEqual(elements(service, "dd").slice(3).map(e => e.textContent), [
    "7.000–20.000 ₫", "6.000–19.000 ₫", "40.000 / 90.000 ₫", "300.000 ₫", "150.000 ₫",
  ]);
  assert.match(service.textContent, /Vé tháng học sinh, sinh viên/);
  assert.match(service.textContent, /không phải giá giữa hai ga cụ thể/);
  assert.match(service.textContent, /chọn ga trong ứng dụng HCMC Metro HURC hoặc hỏi tại ga/);
  for (const hostname of ["apps.apple.com", "play.google.com"]) {
    assert.ok(elements(service, "a").some(a => new URL(a.href).hostname === hostname));
  }
});

test("Tân Cảng identifies one lift, day parking and a sourced bus without promising live status", () => {
  const tc = lookup("L105");
  assert.match(tc.textContent, /Thang máy cầu vượt bộ hành.*Nguyễn Hữu Cảnh/);
  assert.match(tc.textContent, /Chưa có thông tin tình trạng hoạt động theo thời gian thực/);
  assert.match(tc.textContent, /06:00 đến trước 23:00.*không gửi qua đêm/);
  assert.match(tc.textContent, /Tuyến 158 .*Cư xá Thanh Đa/);
  assert.ok(elements(tc, "a").some(a => new URL(a.href).hostname === "multigo.golabs.vn"));
  assert.ok(elements(tc, "a").some(a => a.textContent.includes("17/11/2026")));
});

test("Bến Thành market exit and Thảo Điền's two parking lots apply only to exact operating IDs", () => {
  const bt = lookup("L101");
  const td = lookup("L106");
  assert.match(bt.textContent, /Lối 3, đường Phan Chu Trinh/);
  assert.match(bt.textContent, /Tuyến 155.*kết nối ga Bến Thành/);
  assert.doesNotMatch(bt.textContent, /Tuyến (?:156|M21|M22)/);
  assert.match(td.textContent, /đầu cầu bộ hành phía Võ Nguyên Giáp cho gửi qua đêm.*Bãi dưới ga chỉ giữ xe trong ngày/);
  assert.match(lookup("L107").textContent, /Chưa xác minh/);
  assert.equal(lookup("L101", "H.2a1"), null);
  assert.equal(lookup("L105", "H.2a2"), null);
  assert.equal(lookup("L115"), null);
  assert.equal(lookup("Ga Bến Thành"), null);
});

test("all shown sources are HTTPS links named in text and use safe new-tab behavior", () => {
  const nodes = [createServiceDetails(document), ...["L101", "L105", "L106", "L107"].map(code => lookup(code))];
  for (const node of nodes) for (const a of elements(node, "a")) {
    assert.equal(new URL(a.href).protocol, "https:");
    assert.equal(a.target, "_blank");
    assert.equal(a.rel, "noopener noreferrer");
    assert.match(a.attributes["aria-label"], /mở tab mới/);
  }
});

test("Vietnam midnight retires the old pass while keeping base prices and eligibility distinct", () => {
  const at = stamp => createServiceDetails(document, new Date(stamp));
  const before = at("2026-12-31T16:59:59Z");
  assert.match(before.textContent, /đến 31\/12\/2026.*150.000 ₫/);
  assert.match(before.textContent, /276 lượt tàu/);
  const after = at("2026-12-31T17:00:00Z");
  assert.doesNotMatch(after.textContent, /150.000|Vé tháng học sinh/);
  for (const el of [before, after]) {
    assert.match(el.textContent, /100% giá vé cho học sinh.*50% vé tháng cho sinh viên.*người lao động.*mức cao nhất/);
    assert.match(el.textContent, /7.000–20.000.*6.000–19.000.*300.000/);
    assert.ok(elements(el, "a").some(a => a.href.includes("141-2026-nq-hdnd")));
  }
});
