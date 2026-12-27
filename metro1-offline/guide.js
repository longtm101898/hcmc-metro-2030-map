(() => {
  "use strict";
  const root = document.documentElement;
  const $ = id => document.getElementById(id);
  const localeParam = location.hash.slice(1);
  let preference;
  try { preference = localStorage.getItem("metro-language"); } catch { /* Storage may be blocked. */ }
  const en = (localeParam === "en" || localeParam === "vi" ? localeParam : preference) === "en";
  const copy = {
    badge: "Line 1 · 14 stations",
    title: "Offline Metro 1 guide",
    saveTitle: "Save for a trip without internet",
    intro: "This compact guide has the Metro Line 1 diagram and reference information. It has no map, location tracking or live data.",
    unsaved: "Not yet saved in this browser.",
    save: "Save offline guide",
    schematic: "14 stations in order",
    notScale: "Diagram not to scale.",
    east: "Toward Bến xe Suối Tiên",
    west: "Toward Bến Thành",
    reference: "Hours and fares for reference",
    referenceDate: "Sources checked on 27 December 2026. Information may change; check before traveling.",
    fare: "Published single-ride fare ranges",
    cash: "Cash",
    cashless: "Cashless",
    fareCaution: "Decision dated 21 November 2024. This guide does not show station-pair fares.",
    holiday: "New Year’s Day · 1 January 2027",
    holidayPlan: "276 train trips are planned, with 5-minute peak intervals. Trains are expected to wait at Bến Thành, Nhà hát Thành phố and Ba Son between 00:30 and 02:00.",
    holidaySource: "HURC1 service plan via HTV",
    checkHours: "Check HURC for your station and travel date when online.",
    policy: "Fare support from 1 January 2027",
    free: "Full fare support for school pupils, continuing education learners and vocational secondary students studying in HCMC.",
    freeOther: "Full support also covers people with meritorious service to the revolution, people with disabilities, older adults, children under 6 and members of households classified as poor by the city.",
    half: "University and college students studying in HCMC and workers at the zones and ports listed in Article 3(3) receive 50% off monthly passes.",
    conditions: "If you qualify for several benefits, the highest one applies. Check with HURC about required documents.",
    resolution: "Resolution 141/2026/NQ-HĐND · Articles 3 and 8",
    timetable: "December 2026 schedule (reference)",
    oldSchedule: "Whole-line hours for 2–31 December 2026, Vietnam time. This is not the first or last train at each station or a live schedule for your travel date.",
    early: "Monday–Thursday",
    late: "Friday–Sunday",
    holidays: "24 and 31 December 2026 only",
    onlineOnly: "Go online to open official sources or the full map.",
    operator: "See Metro Line 1 updates from HURC",
    fareSource: "Fare source · Government portal",
    timeSource: "December 2026 hours · Government portal",
    fullMap: "Back to the HCMC Metro map",
  };
  const words = (vi, eng) => en ? eng : vi;
  if (en) {
    root.lang = "en";
    document.title = copy.title;
    document.querySelectorAll("[data-copy]").forEach(el => { el.textContent = copy[el.dataset.copy]; });
    document.querySelector(".directions").setAttribute("aria-label", "Direction");
    $("fullMap").hash = "lang=en";
  }

  let expiryTimer;
  function refreshDates() {
    clearTimeout(expiryTimer);
    const date = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
    });
    const parts = Object.fromEntries(date.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    const day = [parts.year, parts.month, parts.day].join("-");
    const holiday = day >= "2026-12-27" && day <= "2027-01-01";
    $("newYear").hidden = !holiday;
    document.querySelector('[data-copy="holidaySource"]').closest("li").hidden = !holiday;
    $("decemberHours").hidden = day < "2026-12-02" || day > "2026-12-31";
    $("checkHours").hidden = $("decemberHours").hidden;
    if (holiday) {
      const next = day === "2027-01-01" ? "2027-01-02" : "2027-01-01";
      expiryTimer = setTimeout(refreshDates, Date.parse(next + "T00:00:00+07:00") - Date.now());
    }
  }
  refreshDates();
  window.addEventListener("pageshow", refreshDates);
  document.addEventListener("visibilitychange", refreshDates);

  const stations = [...$("stops").children];
  for (const id of ["east", "west"]) {
    $(id).hidden = false;
    $(id).addEventListener("click", () => {
      $("east").setAttribute("aria-pressed", String(id === "east"));
      $("west").setAttribute("aria-pressed", String(id === "west"));
      $("stops").append(...(id === "east" ? stations : [...stations].reverse()));
    });
  }

  const button = $("save");
  const status = $("saveStatus");
  const supported = !!navigator.serviceWorker;
  const storedSnapshot = root.dataset.metroSavedAt;
  let savedAt = storedSnapshot;
  let state = "idle";
  function refresh() {
    const online = navigator.onLine && !storedSnapshot;
    $("onlineSources").hidden = !online;
    $("offlineSources").hidden = online;
    button.hidden = !supported || (!online && !storedSnapshot) || (!!savedAt && !storedSnapshot);
    button.disabled = !!storedSnapshot && !navigator.onLine;
    if (state === "working") button.setAttribute("aria-disabled", "true");
    else button.removeAttribute("aria-disabled");
    if (storedSnapshot) button.textContent = words("Tải lại khi có mạng", "Reload when connected");
    else if (state === "failed") button.textContent = words("Thử lưu lại", "Try saving again");
    else button.textContent = words("Lưu bản ngoại tuyến", copy.save);
    if (savedAt) {
      const date = new Date(savedAt);
      const label = new Intl.DateTimeFormat(en ? "en-GB" : "vi-VN", { dateStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" }).format(date);
      status.textContent = storedSnapshot
        ? words("Đang xem bản lưu ngày ", "Viewing the copy saved on ") + label
        : words("Đã lưu trên trình duyệt này ngày ", "Saved in this browser on ") + label;
    } else if (!supported) {
      status.textContent = words("Trình duyệt này không hỗ trợ lưu ngoại tuyến. Bạn vẫn có thể đọc bản này khi có mạng.", "This browser cannot save an offline copy. You can still read the guide online.");
    } else if (state === "working") status.textContent = words("Đang lưu…", "Saving…");
    else if (state === "failed") status.textContent = words("Chưa lưu được bản ngoại tuyến. Thử lại khi có mạng.", "Could not save the offline guide. Try again when connected.");
    else status.textContent = words("Chưa lưu trên trình duyệt này.", copy.unsaved);
  }
  refresh();
  addEventListener("online", refresh);
  addEventListener("offline", refresh);
  if (!supported || storedSnapshot) {
    if (storedSnapshot) button.addEventListener("click", () => location.reload());
    return;
  }

  function inspect(type = "metro1-offline-status") {
    const worker = navigator.serviceWorker.controller;
    if (!worker) return Promise.resolve(false);
    return new Promise(resolve => {
      const channel = new MessageChannel();
      const done = ok => { clearTimeout(timer); channel.port1.close(); resolve(ok); };
      const timer = setTimeout(() => done(false), type === "metro1-offline-save" ? 12000 : 1500);
      channel.port1.onmessage = ({ data }) => {
        if (worker !== navigator.serviceWorker.controller || !data?.savedAt || !Number.isFinite(Date.parse(data.savedAt))) return done(false);
        const hadFocus = document.activeElement === button;
        savedAt = data.savedAt;
        state = "idle";
        refresh();
        if (hadFocus) status.focus({ preventScroll: true });
        done(true);
      };
      worker.postMessage({ type }, [channel.port2]);
    });
  }
  navigator.serviceWorker.addEventListener("controllerchange", () => inspect());
  inspect();

  button.addEventListener("click", async () => {
    if (state === "working") return;
    state = "working";
    refresh();
    let timeout;
    try {
      if (navigator.serviceWorker.controller) {
        if (!await inspect("metro1-offline-save")) throw new Error("Cannot restore offline package");
        return;
      }
      await Promise.race([
        (async () => {
          const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" });
          if (navigator.serviceWorker.controller) {
            if (!await inspect("metro1-offline-save")) throw new Error("Cannot restore offline package");
            return;
          }
          const installing = registration.installing;
          await new Promise((resolve, reject) => {
            if (!installing) {
              if (registration.active) resolve();
              else reject(new Error("No offline package"));
              return;
            }
            const stateChanged = () => {
              if (installing.state === "activated") { clear(); resolve(); }
              else if (installing.state === "redundant") { clear(); reject(new Error("Incomplete offline package")); }
            };
            const clear = () => installing.removeEventListener("statechange", stateChanged);
            installing.addEventListener("statechange", stateChanged);
            stateChanged();
          });
          await navigator.serviceWorker.ready;
          if (navigator.serviceWorker.controller && !await inspect()) throw new Error("Missing offline package");
        })(),
        new Promise((resolve, reject) => { timeout = setTimeout(() => reject(new Error("Save timed out")), 15000); }),
      ]);
    } catch {
      if (!savedAt) state = "failed";
      refresh();
    } finally {
      clearTimeout(timeout);
    }
  });
})();
