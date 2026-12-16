const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { create } = require("../assets/metro-address-provider");

const key = "fixture-key-public";
const ok = (features) => ({ ok: true, json: async () => ({ type: "FeatureCollection", features }) });
const point = (label, lng = 106.7205, lat = 10.7949) => ({
  type: "Feature", properties: { country_code: "VN" },
  geometry: { type: "Point", coordinates: [lng, lat] }, place_name: label,
});

test("requires configured public browser key and one valid explicit forward query", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return ok([]); };
  for (const config of ["", null, "https://untrusted.example", "prefix\n<script>"]) {
    assert.equal(create(config, { fetchImpl }), null);
  }
  const provider = create(key, { fetchImpl });
  for (const query of ["", "Đ", "%!?%", "a".repeat(121), "\ud800abc", "106.7205, 10.7949", "a place;b place", null]) {
    await assert.rejects(provider.search(query), { code: "invalid-query" });
  }
  assert.equal(calls, 0);
  await provider.search("Dinh Độc Lập");
  assert.equal(calls, 1);
});

test("one fixed HTTPS request with region filters, forward-only and no GPS or share data", async () => {
  let received;
  await create(key, { fetchImpl: async (url, init) => { received = { url: new URL(url), init }; return ok([]); } })
    .search("  Landmark 81 / quận? # \n");
  const { url, init } = received;
  assert.equal(url.origin, "https://api.maptiler.com");
  assert.equal(decodeURIComponent(url.pathname), "/geocoding/Landmark 81 / quận? #.json");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    key, bbox: "106.3,10.35,107.1,11.2", country: "vn", language: "vi", limit: "5", autocomplete: "false",
  });
  assert.equal(url.hash, "");
  assert.equal(init.redirect, "error");
  assert.equal(init.referrerPolicy, "origin");
  assert.equal(init.cache, "no-store");
  assert.equal(init.credentials, "omit");
});

test("validate GeoJSON, country and bbox, tolerate legitimate centers and cap and dedupe safe result shapes", async () => {
  const precise = point("  Landmark 81  \u202e ", 106.7205, 10.7949);
  const center = { ...point("Dinh Độc Lập"), center: [106.6953, 10.777], properties: {} };
  const fixture = [
    { ...precise, center: ["106.7", 10.8] },
    point("Outside", 109, 10.77), point("Infinite", 106.7, Infinity),
    { ...point("Foreign"), properties: { country_code: "XX" } }, null, { type: "Feature" },
    precise, point("landmark 81", 106.720501, 10.794901), center,
    point("<b>Plain text</b>"), point("Another"), point("Result #5"), point("Not in first five"),
  ];
  const result = await create(key, { fetchImpl: async () => ok(fixture) }).search("fixture");
  assert.deepEqual(result.map(({ id, label }) => [id, label]), [
    ["address-1", "Landmark 81"], ["address-2", "Dinh Độc Lập"], ["address-3", "<b>Plain text</b>"],
    ["address-4", "Another"], ["address-5", "Result #5"],
  ]);
  assert.deepEqual(result[1], { id: "address-2", label: center.place_name, lat: 10.777, lng: 106.6953 });
});

test("maps offline, 429, unavailable/malformed response, and strips query URLs from failure text", async () => {
  const noNetwork = async () => { assert.fail("offline requested network"); };
  await assert.rejects(create(key, { fetchImpl: noNetwork, isOnline: () => false }).search("Landmark 81"), { code: "offline" });
  for (const [fetchImpl, code] of [
    [async () => ({ ok: false, status: 429 }), "rate-limit"],
    [async () => ({ ok: false, status: 403 }), "unavailable"],
    [async () => ({ ok: false, status: 503 }), "unavailable"],
    [async () => ({ ok: true, json: async () => ({ features: [] }) }), "unavailable"],
    [async () => { throw Error("query and key URL"); }, "unavailable"],
  ]) {
    await assert.rejects(create(key, { fetchImpl }).search("Landmark 81"), { message: code, code });
  }
  assert.deepEqual(await create(key, { fetchImpl: async () => ok([]) }).search("Landmark 81"), []);
});

test("caller cancellation and hard timeout stop requests even with a late provider mock", async () => {
  let actualSignal;
  const fetchImpl = async (_, { signal }) => {
    actualSignal = signal;
    return new Promise(() => {});
  };
  const client = create(key, { fetchImpl, timeoutMs: 15 });
  const ctl = new AbortController();
  const pending = client.search("Landmark 81", { signal: ctl.signal });
  ctl.abort();
  await assert.rejects(pending, { code: "aborted" });
  assert.equal(actualSignal.aborted, true);
  await assert.rejects(client.search("Landmark 81", { signal: ctl.signal }), { code: "aborted" });
  await assert.rejects(client.search("Landmark 81"), { code: "timeout" });
  assert.equal(actualSignal.aborted, true);
});

test("configured static build is opt-in, does not publish an env value without a valid meta tag, and can clear the key", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "metro-address-config-"));
  try {
    fs.mkdirSync(path.join(root, "scripts"));
    const script = path.join(root, "scripts", "configure-address.cjs");
    const index = path.join(root, "index.html");
    fs.copyFileSync(path.join(__dirname, "../scripts/configure-address.cjs"), script);
    const original = '<meta name="metro-address-maptiler-key" content="">\n<meta name="unrelated" content="preserve">';
    fs.writeFileSync(index, original);
    const run = (k) => execFileSync(process.execPath, [script], {
      env: { ...process.env, MAP_TILER_GEOCODING_PUBLIC_KEY: k }, stdio: "pipe",
    });
    run(key);
    assert.equal(fs.readFileSync(index, "utf8"), original.replace('content=""', `content="${key}"`));
    run("");
    assert.equal(fs.readFileSync(index, "utf8"), original);
    assert.throws(() => run("<secret>"), /URL-safe MapTiler browser key/);
    fs.writeFileSync(index, original + original);
    assert.throws(() => run(key), /Expected one address-provider meta tag/);
    assert.equal(fs.readFileSync(index, "utf8"), original + original);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
