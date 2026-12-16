const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");

test("isolated address Preview serves only runtime files and configures the copied index", t => {
  const repo = path.join(__dirname, "..");
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "metro-pilot-build-"));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  for (const dir of ["assets", "data", "vendor", "scripts"]) {
    fs.cpSync(path.join(repo, dir), path.join(scratch, dir), { recursive: true });
  }
  const sourceIndex = fs.readFileSync(path.join(repo, "index.html"), "utf8");
  fs.writeFileSync(path.join(scratch, "index.html"), sourceIndex);
  fs.writeFileSync(path.join(scratch, ".env"), "PILOT_ONLY_UNPUBLISHED=true");
  fs.writeFileSync(path.join(scratch, "assets", "private.txt"), "not public");

  const config = JSON.parse(fs.readFileSync(path.join(repo, "vercel.json"), "utf8"));
  assert.equal(config.buildCommand, "node scripts/build-address-pilot.cjs");
  assert.equal(config.outputDirectory, "dist");
  const index = path.join(scratch, config.outputDirectory, "index.html");
  const env = { ...process.env, VERCEL_ENV: "preview" };
  delete env.MAP_TILER_GEOCODING_PUBLIC_KEY;
  const run = options => execFileSync(process.execPath, ["scripts/build-address-pilot.cjs"], {
    cwd: scratch,
    env: { ...env, ...options },
  });
  const fixtureKey = "synthetic_fixture_never_publish";
  run({ MAP_TILER_GEOCODING_PUBLIC_KEY: fixtureKey });
  assert.equal(fs.readFileSync(path.join(scratch, "index.html"), "utf8"), sourceIndex);
  assert.equal(fs.readFileSync(index, "utf8"), sourceIndex.replace(
    'name="metro-address-maptiler-key" content=""',
    'name="metro-address-maptiler-key" content="' + fixtureKey + '"',
  ));

  const output = path.dirname(index);
  const references = [...sourceIndex.matchAll(/(?:href|src)="\.\/([^"?]+)|METRO_NETWORK_BUNDLE_URL = "\.\/([^"?]+)/g)]
    .map(match => match[1] || match[2]);
  const leafletCss = fs.readFileSync(path.join(repo, "vendor/leaflet/leaflet.css"), "utf8");
  references.push(...[...leafletCss.matchAll(/url\((images\/[^)]+)\)/g)]
    .map(match => path.posix.join("vendor/leaflet", match[1])));
  assert(references.length >= 15);
  for (const file of references) {
    assert.deepEqual(fs.readFileSync(path.join(output, file)), fs.readFileSync(path.join(repo, file)), file);
  }
  for (const file of [".env", "docs", "scripts", "tests", "assets/private.txt", "data/validation-report.json"]) {
    assert.equal(fs.existsSync(path.join(output, file)), false, file);
  }
  fs.writeFileSync(path.join(output, "stale.txt"), "stale");
  run();
  assert.equal(fs.readFileSync(index, "utf8"), sourceIndex);
  assert.equal(fs.existsSync(path.join(output, "stale.txt")), false);
  assert.equal(fs.readFileSync(path.join(scratch, "index.html"), "utf8"), sourceIndex);
  assert.notEqual(spawnSync(process.execPath, ["scripts/build-address-pilot.cjs"], {
    cwd: scratch, env: { ...env, VERCEL_ENV: "production" },
  }).status, 0);
});
