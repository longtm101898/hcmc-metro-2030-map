/* Fixed provider endpoints. Hash values choose IDs, not arbitrary tile URLs. */
(() => {
  const overlayAttribution =
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
  const esriAttribution = 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ';
  const mapTilerAttribution =
    '<a href="https://www.maptiler.com/" target="_blank" rel="noreferrer">' +
    '<img src="https://api.maptiler.com/resources/logo.svg" alt="MapTiler" height="11" style="vertical-align: middle"></a> ' +
    '&copy; <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noreferrer">MapTiler</a>';

  function create({ mapZoomLimits, config } = {}) {
    const mapMaxZoom = Number.isInteger(mapZoomLimits?.maxZoom) ? mapZoomLimits.maxZoom : 20;
    const rawKey = config?.mapTilerPublicKey;
    const key = typeof rawKey === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(rawKey) ? rawKey : "";

    const layer = (url, nativeZoom, attribution = "") =>
      Object.freeze({ url, maxNativeZoom: Math.min(nativeZoom, mapMaxZoom), attribution });
    const preset = (id, label, layers, available = true) =>
      Object.freeze({ id, label, available, layers: Object.freeze(layers) });
    const mapTilerLayer = (style, extension) => layer(
      `https://api.maptiler.com/maps/${style}/256/{z}/{x}/{y}.${extension}?key=${encodeURIComponent(key)}`,
      19,
      mapTilerAttribution,
    );

    // Keep the existing canvas until a site operator explicitly opts into its replacement.
    // Esri has scheduled both legacy gray endpoints for retirement in December 2029.
    const grayLayers = key && config?.grayProvider === "maptiler"
      ? [mapTilerLayer("dataviz-v4-light", "png")]
      : ["Base", "Reference"].map((name) => layer(
        `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_${name}/MapServer/tile/{z}/{y}/{x}`,
        16,
        name === "Base" ? esriAttribution : "",
      ));

    return Object.freeze({
      gray: preset("gray", "Xám", grayLayers),
      streets: preset("streets", "Đường phố", [layer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", 19, overlayAttribution)]),
      satellite: preset("satellite", "Vệ tinh", key ? [mapTilerLayer("satellite-v4", "jpg")] : [], Boolean(key)),
      none: preset("none", "Không nền", []),
    });
  }

  window.metroBasemapPresets = Object.freeze({ create, overlayAttribution });
})();
