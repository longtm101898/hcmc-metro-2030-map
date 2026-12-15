/* Keep addresses and responses in this explicitly submitted, temporary form. */
(() => {
  const messages = Object.freeze({
    offline: "Bạn đang ngoại tuyến. Bạn vẫn có thể tìm ga hoặc ghim thủ công.",
    "rate-limit": "Dịch vụ đang giới hạn lượt tìm. Hãy thử lại sau hoặc ghim thủ công.",
    timeout: "Tìm địa chỉ quá lâu. Hãy thử lại hoặc ghim thủ công.",
    unavailable: "Chưa kết nối được dịch vụ tìm địa chỉ. Hãy thử lại hoặc ghim thủ công.",
    "invalid-query": "Nhập tên địa điểm hoặc địa chỉ từ 3 đến 120 ký tự, không nhập tọa độ.",
  });

  function create({ provider, onOpen, onChoose }) {
    const get = (id) => document.getElementById(id);
    const toggle = get("addressToggle");
    const panel = get("addressPanel");
    const form = get("addressForm");
    const input = get("addressQuery");
    const status = get("addressStatus");
    const list = get("addressResults");
    const submit = get("addressSubmit");
    let current = null;

    function stop() {
      current?.abort();
      current = null;
      submit.removeAttribute("aria-busy");
      list.hidden = true;
      list.replaceChildren();
      status.textContent = "";
    }

    function close({ returnFocus = false } = {}) {
      stop();
      input.value = "";
      panel.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      if (returnFocus) toggle.focus({ preventScroll: true });
    }

    function open() {
      stop();
      onOpen();
      panel.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
      panel.parentElement.scrollTop = 0;
      input.focus();
    }

    function showResults(results) {
      const rows = document.createDocumentFragment();
      for (const item of results) {
        const row = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "map-action";
        button.textContent = item.label;
        button.addEventListener("click", () => {
          if (!onChoose(item)) status.textContent = "Không ghim được địa chỉ này. Bạn có thể ghim thủ công.";
        });
        row.append(button);
        rows.append(row);
      }
      list.replaceChildren(rows);
      list.hidden = !results.length;
      status.textContent = results.length ? `Có ${results.length} kết quả. Chọn một địa chỉ để tìm ga gần đó.`
        : "Không tìm thấy địa chỉ trong vùng tìm kiếm TP.HCM. Hãy thử từ khóa khác hoặc ghim thủ công.";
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
      const request = new AbortController();
      current = request;
      submit.setAttribute("aria-busy", "true");
      status.textContent = "Đang tìm địa chỉ…";
      try {
        const results = await provider.search(query, { signal: request.signal });
        if (current !== request || panel.hidden) return;
        showResults(results);
      } catch (error) {
        if (current !== request || panel.hidden) return;
        if (error?.code !== "aborted") status.textContent = messages[error?.code] || messages.unavailable;
      } finally {
        if (current === request) {
          current = null;
          submit.removeAttribute("aria-busy");
        }
      }
    });

    toggle.hidden = false;
    toggle.addEventListener("click", () => panel.hidden ? open() : close({ returnFocus: true }));
    get("addressClose").addEventListener("click", () => close({ returnFocus: true }));
    input.addEventListener("input", stop);
    panel.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close({ returnFocus: true });
    });
    return { close };
  }

  window.MetroAddressSearch = Object.freeze({ create });
})();
