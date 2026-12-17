/* Keep addresses and responses in this explicitly submitted, temporary form. */
(() => {
  const messages = Object.freeze({
    offline: "Bạn đang ngoại tuyến. Bạn vẫn có thể tìm ga hoặc ghim thủ công.",
    "rate-limit": "Dịch vụ đang giới hạn lượt tìm. Hãy thử lại sau hoặc ghim thủ công.",
    timeout: "Tìm địa chỉ quá lâu. Hãy thử lại hoặc ghim thủ công.",
    unavailable: "Chưa kết nối được dịch vụ tìm địa chỉ. Hãy thử lại hoặc ghim thủ công.",
    "invalid-query": "Nhập tên địa điểm hoặc địa chỉ từ 3 đến 120 ký tự, không nhập tọa độ.",
  });

  const normalize = (value) => value.normalize("NFD").replace(/\p{M}/gu, "")
    .toLowerCase().replace(/đ/g, "d").replace(/[^a-z0-9]+/g, " ").trim();
  const primary = (value) => normalize(value.split(",")[0]);
  const roadWord = /^(?:duong|street|road|hem|ngo|alley) /u;
  const houseWord = /^\d+[a-z]?$/u;

  function plausibleMatches(query, results) {
    const initial = primary(query);
    const civic = houseWord.test(initial.split(" ")[0]) || roadWord.test(initial);
    const phrase = civic
      ? normalize(query).replace(roadWord, "").split(/ (?:phuong|quan|thanh pho|tp|xa|huyen|tinh) /u)[0]
      : initial;
    if (!phrase) return [];
    const words = phrase.split(" ");
    return results.filter(({ label }) => {
      // Never match an address on just its number or administrative suffix.
      const name = primary(label).replace(roadWord, "");
      if (civic) {
        const labels = new Set(name.split(" "));
        return words.some(word => !houseWord.test(word)) && words.every(word => labels.has(word));
      }
      return (" " + name + " ").includes(" " + phrase + " ");
    });
  }

  function create({ provider, findCurated, landmark, showDrawer, onOpen, onChoose, onManual }) {
    const get = (id) => document.getElementById(id);
    const toggle = get("addressToggle");
    const entry = get("addressEntry");
    const panel = get("addressPanel");
    const form = get("addressForm");
    const input = get("addressQuery");
    const status = get("addressStatus");
    const list = get("addressResults");
    const submit = get("addressSubmit");
    const suggestions = get("addressSuggestions");
    const options = get("addressLocalOptions");
    let localOptions = [];
    let activeOption = -1;
    const landmarkButton = get("addressLandmark");
    landmarkButton.hidden = !landmark;
    const manual = get("addressManual");
    let current = null;

    get("addressDisclosure").hidden = !provider;
    if (provider) input.setAttribute("aria-describedby", "addressInputHint addressDisclosure");
    get("addressCredits").hidden = !provider;
    get("addressLocalHint").hidden = Boolean(provider);
    get("addressInputHint").textContent = provider
      ? "Không lưu nội dung tìm kiếm hay đưa điểm ghim vào liên kết chia sẻ."
      : "Chỉ có địa điểm được xác minh. Chưa hỗ trợ tìm địa chỉ bất kỳ.";

    function selectOption(index) {
      activeOption = index;
      for (const [i, option] of Array.from(options.children).entries()) {
        option.setAttribute("aria-selected", String(i === index));
        option.classList.toggle("is-active", i === index);
      }
      const selected = options.children[index];
      if (selected) {
        input.setAttribute("aria-activedescendant", selected.id);
        const row = selected.getBoundingClientRect();
        const listBox = options.getBoundingClientRect();
        if (row.top < listBox.top) options.scrollTop += row.top - listBox.top;
        if (row.bottom > listBox.bottom) options.scrollTop += row.bottom - listBox.bottom;
      } else input.removeAttribute("aria-activedescendant");
    }

    function dismissOptions() {
      localOptions = [];
      options.replaceChildren();
      options.hidden = true;
      input.setAttribute("aria-expanded", "false");
      selectOption(-1);
    }

    function offerOptions() {
      dismissOptions();
      const query = input.value.trim();
      if (panel.hidden || current || !list.hidden || query.length > 120) return;
      localOptions = findCurated(query, { partial: true, defaults: true }).slice(0, 8);
      if (!localOptions.length) return;
      for (const [i, item] of localOptions.entries()) {
        const row = document.createElement("li");
        row.id = `address-option-${i}`;
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", "false");
        row.className = "search-result address-local-option";
        const name = document.createElement("span");
        name.textContent = item.label;
        const detail = document.createElement("small");
        detail.textContent = item.stationLabel
          ? `Điểm đến · Xuống ${item.stationLabel}`
          : item.address || item.body;
        row.append(name, detail);
        row.addEventListener("mousedown", (event) => event.preventDefault());
        row.addEventListener("click", () => choose(item));
        options.append(row);
      }
      options.hidden = false;
      options.scrollTop = 0;
      input.setAttribute("aria-expanded", "true");
    }

    function stop() {
      dismissOptions();
      current?.abort();
      current = null;
      submit.removeAttribute("aria-busy");
      list.hidden = true;
      list.replaceChildren();
      status.textContent = "";
      suggestions.hidden = false;
    }

    function close({ returnFocus = false } = {}) {
      stop();
      input.value = "";
      panel.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      if (returnFocus) toggle.focus({ preventScroll: true });
    }

    function open({ focusInput = true } = {}) {
      stop();
      onOpen();
      panel.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
      panel.parentElement.scrollTop = 0;
      if (!focusInput && landmark) revealInsideDrawer(landmarkButton);
      (focusInput ? input : get("addressHeading")).focus({ preventScroll: true });
    }

    function revealInsideDrawer(element) {
      const scroller = panel.parentElement;
      const overflow = element.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom;
      if (overflow > 0) scroller.scrollTop += Math.ceil(overflow) + 4;
    }

    function showResults(results) {
      const rows = document.createDocumentFragment();
      for (const item of results) {
        const row = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "map-action";
        button.textContent = item.label;
        button.addEventListener("click", () => choose(item));
        row.append(button);
        const detail = document.createElement("p");
        detail.className = "nearby-note";
        if (item.source === "curated") {
          const source = document.createElement("a");
          source.href = item.sourceUrl;
          source.target = "_blank";
          source.rel = "noopener noreferrer";
          source.textContent = "Nguồn vị trí";
          detail.append((item.reference ? "Điểm tham chiếu · " : "Địa điểm xác minh · ") + item.address + " · ", source);
          if (item.venueUrl) {
            const venue = source.cloneNode();
            venue.href = item.venueUrl;
            venue.textContent = "Trang địa điểm";
            detail.append(" · ", venue);
          }
        } else if (item.sources) {
          detail.textContent = item.stationLabel
            ? [item.stationLabel, item.exitLabel].join(" · ")
            : item.body;
        } else {
          detail.textContent = "Kết quả từ MapTiler · kiểm tra đúng địa chỉ trước khi chọn";
        }
        row.append(detail);
        rows.append(row);
      }
      list.replaceChildren(rows);
      list.hidden = !results.length;
      suggestions.hidden = Boolean(results.length);
      if (results.length) status.textContent = `Có ${results.length} kết quả. Chọn một địa điểm để xem thông tin.`;
      else recover("Không thấy kết quả đủ khớp. Hãy thử địa chỉ cụ thể hoặc ghim trên bản đồ.");
    }

    function recover(message) {
      suggestions.hidden = true;
      status.textContent = message;
      // Keep the feedback and its next action together within the drawer.
      revealInsideDrawer(manual);
    }

    function choose(item) {
      dismissOptions();
      if (!onChoose(item)) {
        recover("Không mở được điểm này. Bạn có thể ghim trên bản đồ.");
        return;
      }
      if (!panel.hidden && item.sources) close();
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (panel.hidden || current) return;
      const query = input.value.trim().replace(/\s+/g, " ");
      stop();
      if (query.length < 3 || query.length > 120) {
        status.textContent = messages["invalid-query"];
        input.focus({ preventScroll: true });
        return;
      }
      const curated = findCurated(query, { partial: true });
      if (curated.length) {
        showResults(curated);
        return;
      }
      if (!provider) {
        recover("Chưa có địa điểm xác minh khớp tên này. Bạn có thể ghim trên bản đồ.");
        return;
      }
      const request = new AbortController();
      current = request;
      submit.setAttribute("aria-busy", "true");
      status.textContent = "Đang tìm địa chỉ…";
      try {
        const results = await provider.search(query, { signal: request.signal });
        if (current !== request || panel.hidden) return;
        showResults(plausibleMatches(query, results));
      } catch (error) {
        if (current !== request || panel.hidden) return;
        if (error?.code !== "aborted") recover(messages[error?.code] || messages.unavailable);
      } finally {
        if (current === request) {
          current = null;
          submit.removeAttribute("aria-busy");
        }
      }
    });

    toggle.textContent = provider ? "Điểm đến & địa chỉ" : "Điểm đến";
    toggle.hidden = false;
    if (entry) entry.hidden = false;
    entry?.addEventListener("click", () => {
      showDrawer();
      open({ focusInput: false });
    });
    toggle.addEventListener("click", event => panel.hidden
      ? open({ focusInput: event.detail === 0 || !window.matchMedia("(max-width: 760px)").matches })
      : close({ returnFocus: true }));
    get("addressClose").addEventListener("click", () => close({ returnFocus: true }));
    if (landmark) landmarkButton.addEventListener("click", () => choose(landmark));
    manual.addEventListener("click", () => {
      // Hold the text only while picking. No repeat request on Cancel or Escape.
      const retryText = input.value;
      onManual(() => {
        open({ focusInput: false });
        input.value = retryText;
        recover("Đã hủy đặt ghim. Bạn có thể sửa tìm kiếm hoặc ghim lại.");
        manual.focus({ preventScroll: true });
      });
    });
    input.addEventListener("focus", offerOptions);
    input.addEventListener("input", () => {
      stop();
      offerOptions();
    });
    input.addEventListener("keydown", (event) => {
      if (event.isComposing) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (options.hidden) offerOptions();
        if (!localOptions.length) return;
        event.preventDefault();
        const change = event.key === "ArrowDown" ? 1 : -1;
        const next = activeOption < 0 ? (change > 0 ? 0 : localOptions.length - 1)
          : (activeOption + change + localOptions.length) % localOptions.length;
        selectOption(next);
      } else if (event.key === "Enter" && activeOption >= 0) {
        event.preventDefault();
        choose(localOptions[activeOption]);
      } else if (event.key === "Tab" && !options.hidden) dismissOptions();
      else if (event.key === "Escape" && !options.hidden) {
        event.preventDefault();
        event.stopPropagation();
        dismissOptions();
      }
    });
    panel.addEventListener("focusout", (event) => {
      if (event.relatedTarget && event.relatedTarget !== input) dismissOptions();
    });
    document.addEventListener("pointerdown", (event) => {
      if (event.target !== input && !options.contains(event.target)) dismissOptions();
    });
    panel.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close({ returnFocus: true });
    });
    return { close, open };
  }

  window.MetroAddressSearch = Object.freeze({ create });
})();
