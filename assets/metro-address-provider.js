(function(root, factory) {
  "use strict";

  const provider = factory();
  if (typeof module === "object" && module.exports) module.exports = provider;
  else root.MetroAddressProvider = provider;
})(globalThis, function() {
  "use strict";

  // Approximate rectangular coverage around the HCMC Metro study area, not an administrative boundary.
  const bounds = Object.freeze([106.30, 10.35, 107.10, 11.20]);
  const resultLimit = 5;
  const coordinatePair = /^[+-]?\d+(?:\.\d+)?\s*,\s*[+-]?\d+(?:\.\d+)?$/u;
  const publicKeyPattern = /^[A-Za-z0-9_-]{8,128}$/;
  const clean = (value) => typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, " ").replace(/\s+/gu, " ").trim()
    : "";

  function problem(code) {
    // Do not retain the incoming exception: provider/network errors may contain query and key URLs.
    return Object.assign(new Error(code), { code });
  }

  function results(data) {
    if (data?.type !== "FeatureCollection" || !Array.isArray(data.features)) throw problem("unavailable");
    const seen = new Set();
    const output = [];
    const [west, south, east, north] = bounds;

    for (const feature of data.features) {
      if (!feature || feature.type !== "Feature") continue;
      const country = feature.properties?.country_code;
      if (country != null && (typeof country !== "string" || country.toLowerCase() !== "vn")) continue;
      const coords = feature.center ?? (feature.geometry?.type === "Point" ? feature.geometry.coordinates : null);
      if (!Array.isArray(coords) || coords.length !== 2 || !coords.every(Number.isFinite)) continue;
      const [lng, lat] = coords;
      if (lng < west || lng > east || lat < south || lat > north) continue;
      const label = (clean(feature.place_name) || clean(feature.text)).slice(0, 180);
      if (!label) continue;
      const identity = JSON.stringify([label.normalize("NFC").toLocaleLowerCase("vi"), lat.toFixed(5), lng.toFixed(5)]);
      if (seen.has(identity)) continue;
      seen.add(identity);
      output.push({ id: `address-${output.length + 1}`, label, lat, lng });
      if (output.length === resultLimit) break;
    }

    return output;
  }

  function create(configKey, {
    fetchImpl = globalThis.fetch?.bind(globalThis),
    isOnline = () => globalThis.navigator?.onLine !== false,
    timeoutMs = 8000,
  } = {}) {
    if (typeof configKey !== "string" || !publicKeyPattern.test(configKey) || typeof fetchImpl !== "function") return null;

    async function search(rawQuery, { signal } = {}) {
      const query = clean(rawQuery).normalize("NFC");
      if ([...query].length < 3 || [...query].length > 120 || !/[\p{L}\p{N}]/u.test(query) ||
          coordinatePair.test(query) || query.includes(";")) {
        throw problem("invalid-query");
      }
      if (signal?.aborted) throw problem("aborted");
      if (!isOnline()) throw problem("offline");

      let url;
      try {
        url = new URL(`https://api.maptiler.com/geocoding/${encodeURIComponent(query)}.json`);
      } catch {
        throw problem("invalid-query");
      }
      url.search = new URLSearchParams({
        key: configKey, bbox: bounds.join(","), country: "vn", language: "vi",
        limit: String(resultLimit), autocomplete: "false",
      }).toString();

      const controller = new AbortController();
      let handle;
      let abortRequest;
      const cancellation = new Promise((_, reject) => {
        const cancel = (code) => {
          reject(problem(code));
          controller.abort();
        };
        abortRequest = () => cancel("aborted");
        signal?.addEventListener("abort", abortRequest, { once: true });
        handle = setTimeout(() => cancel("timeout"), timeoutMs);
      });

      const request = async () => {
        let response;
        try {
          response = await fetchImpl(url.href, {
            signal: controller.signal, credentials: "omit", cache: "no-store",
            redirect: "error", referrerPolicy: "origin",
          });
        } catch {
          throw problem(isOnline() ? "unavailable" : "offline");
        }
        if (response.status === 429) throw problem("rate-limit");
        if (!response.ok) throw problem("unavailable");
        try {
          return results(await response.json());
        } catch {
          throw problem("unavailable");
        }
      };

      try {
        return await Promise.race([cancellation, request()]);
      } finally {
        clearTimeout(handle);
        signal?.removeEventListener("abort", abortRequest);
      }
    }

    return Object.freeze({ search });
  }

  return Object.freeze({ create });
});
