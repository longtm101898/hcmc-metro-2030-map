/* Store only explicit stable station/route identifiers on this device. */
(function (factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.MetroFavorites = api;
})(() => {
  "use strict";
  const storageKey = "metro-favorites";
  const maxEntries = 64;
  const validId = (value) => typeof value === "string" && value.length <= 80 &&
    /^(?:route:[a-z0-9.-]+|station:[a-z0-9.-]+:[a-z0-9-]+)$/i.test(value);

  function readIds(raw) {
    if (typeof raw !== "string" || raw.length > 12000) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? [...new Set(parsed.filter(validId))].slice(0, maxEntries) : [];
    } catch { return []; }
  }

  const messages = {
    vi: {
      heading: "Ga & tuyến đã lưu", empty: "Chưa lưu ga hoặc tuyến nào.", normal: "Chỉ lưu trên trình duyệt này. Không đồng bộ tài khoản.",
      temporary: "Không lưu được trên trình duyệt. Danh sách chỉ giữ đến khi tải lại trang.",
      operating: "Đang vận hành", planning: "Quy hoạch / chưa vận hành", missing: "Không còn trong dữ liệu",
      unavailable: "Mục không còn có trong dữ liệu bản đồ.", hidden: "Không hiện với bộ lọc hiện tại.",
      save: "Lưu", saved: "Đã lưu", route: "tuyến", station: "ga", revisit: "Mở", remove: "Bỏ lưu",
      added: "Đã thêm vào danh sách.", removed: "Đã bỏ khỏi danh sách.", max: "Danh sách đã đủ 64 mục. Hãy bỏ lưu một mục trước.",
    },
    en: {
      heading: "Saved stations & routes", empty: "No saved stations or routes yet.", normal: "Saved on this browser only. No account sync.",
      temporary: "This browser could not store the list. It will reset when the page is reloaded.",
      operating: "Operating", planning: "Planned / not operating", missing: "No longer in the data",
      unavailable: "This item is no longer in the map data.", hidden: "Not visible with the current filters.",
      save: "Save", saved: "Saved", route: "route", station: "station", revisit: "Open", remove: "Remove",
      added: "Added to saved items.", removed: "Removed from saved items.", max: "64 items saved. Remove one before saving another.",
    },
  };

  function create({ document, lookup, onOpen }) {
    const section = document.getElementById("metroFavorites");
    if (!section) return null;
    const view = document.defaultView;
    const summary = section.querySelector("summary");
    const title = document.getElementById("metroFavoritesTitle");
    const count = document.getElementById("metroFavoritesCount");
    const info = document.getElementById("metroFavoritesInfo");
    const entries = document.getElementById("metroFavoritesEntries");
    const announcement = document.getElementById("metroFavoritesAnnouncement");
    const copy = () => messages[view.MetroI18n?.language() === "en" ? "en" : "vi"];
    let persistent = true;
    let ids = [];
    try { ids = readIds(view.localStorage.getItem(storageKey)); }
    catch { persistent = false; }
    let lastMessage = "";

    function setText(node, value) {
      if (node.textContent !== value) node.textContent = value;
    }
    function node(tag, value, className) {
      const element = document.createElement(tag);
      if (value) element.textContent = value;
      if (className) element.className = className;
      return element;
    }
    function button(value, attrs, title) {
      const element = node("button", value, "map-action favorite-action");
      element.type = "button";
      for (const [key, val] of Object.entries(attrs)) element.dataset[key] = val;
      element.setAttribute("aria-label", title);
      return element;
    }
    function syncToggles(root = document) {
      const wording = copy();
      for (const target of root.querySelectorAll("[data-favorite-toggle]")) {
        const key = target.dataset.favoriteToggle;
        const item = lookup(key);
        if (!item) { target.hidden = true; continue; }
        const saved = ids.includes(key);
        target.hidden = false;
        target.setAttribute("aria-pressed", String(saved));
        target.setAttribute("aria-label", wording.save + " " + wording[item.kind] + ": " + item.label);
        setText(target, saved ? wording.saved : wording.save);
      }
    }

    function refresh() {
      const wording = copy();
      const previous = document.activeElement;
      const before = previous?.dataset?.favoriteOpen || previous?.dataset?.favoriteRemove;
      const action = previous?.dataset?.favoriteOpen !== undefined ? "favoriteOpen" : "favoriteRemove";
      setText(title, wording.heading);
      setText(count, ids.length ? "(" + ids.length + ")" : "");
      setText(info, persistent ? wording.normal : wording.temporary);
      setText(announcement, lastMessage ? wording[lastMessage] + (persistent ? "" : " " + wording.temporary) : "");
      const groups = { operating: [], planning: [], missing: [] };
      for (const id of ids) {
        const item = lookup(id);
        groups[item ? (item.operating ? "operating" : "planning") : "missing"].push({ id, item });
      }
      const content = document.createDocumentFragment();
      if (!ids.length) content.append(node("p", wording.empty, "nearby-note"));
      for (const [group, records] of Object.entries(groups)) {
        if (!records.length) continue;
        content.append(node("h3", wording[group]));
        const list = node("ul", null, "favorites-list");
        for (const { id, item } of records) {
          const row = node("li", null, "favorite-row");
          row.dataset.favoriteRow = id;
          const label = item?.label || id;
          row.append(node("strong", label), node("small", item?.context || wording.unavailable));
          if (item && !item.visible) row.append(node("p", wording.hidden, "nearby-note"));
          const actions = node("div", null, "favorite-actions");
          if (item?.visible) actions.append(button(wording.revisit, { favoriteOpen: id }, wording.revisit + ": " + label));
          actions.append(button(wording.remove, { favoriteRemove: id }, wording.remove + ": " + label));
          row.append(actions);
          list.append(row);
        }
        content.append(list);
      }
      entries.replaceChildren(content);
      if (before) {
        const same = Array.from(entries.querySelectorAll("button")).find(el => el.dataset[action] === before);
        (same || summary).focus({ preventScroll: true });
      }
      syncToggles();
    }
    function toggle(id, removeOnly) {
      if (!validId(id)) return;
      if (ids.includes(id)) {
        ids = ids.filter(key => key !== id);
        lastMessage = "removed";
      } else if (removeOnly || !lookup(id)) return;
      else if (ids.length >= maxEntries) {
        lastMessage = "max";
        refresh();
        return;
      } else {
        ids.push(id);
        lastMessage = "added";
      }
      if (persistent) {
        try { view.localStorage.setItem(storageKey, JSON.stringify(ids)); }
        catch { persistent = false; }
      }
      refresh();
    }

    document.addEventListener("click", event => {
      const target = event.target.closest?.("[data-favorite-toggle], [data-favorite-open], [data-favorite-remove]");
      if (!target) return;
      if (target.dataset.favoriteToggle) toggle(target.dataset.favoriteToggle, false);
      else if (target.dataset.favoriteRemove) toggle(target.dataset.favoriteRemove, true);
      else if (target.dataset.favoriteOpen && ids.includes(target.dataset.favoriteOpen) && lookup(target.dataset.favoriteOpen)?.visible) {
        onOpen(target.dataset.favoriteOpen, event.detail === 0 ? summary : null);
      }
    });
    document.addEventListener("metro-language-change", refresh);
    view.addEventListener("storage", event => {
      if (persistent && (event.key === storageKey || event.key === null)) {
        ids = readIds(event.newValue);
        lastMessage = "";
        refresh();
      }
    });
    section.hidden = false;
    refresh();
    return Object.freeze({ refresh, syncToggles });
  }

  return Object.freeze({ create, readIds, maxEntries, storageKey });
});
