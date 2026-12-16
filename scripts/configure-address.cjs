// Optional static build step. A separate origin-restricted public browser key, never a secret.
const fs = require("node:fs");
const path = require("node:path");

function configureAddress(indexPath = path.join(__dirname, "..", "index.html")) {
  const key = process.env.MAP_TILER_GEOCODING_PUBLIC_KEY || "";
  if (key && !/^[A-Za-z0-9_-]{8,128}$/.test(key)) {
    throw new Error("MAP_TILER_GEOCODING_PUBLIC_KEY must be a URL-safe MapTiler browser key.");
  }

  const html = fs.readFileSync(indexPath, "utf8");
  const meta = /(<meta\s+name="metro-address-maptiler-key"\s+content=")[^"]*("[^>]*>)/gi;
  const matches = [...html.matchAll(meta)];
  if (matches.length !== 1) throw new Error("Expected one address-provider meta tag in index.html.");
  const next = html.replace(meta, (_, before, after) => before + key + after);
  if (next !== html) fs.writeFileSync(indexPath, next);
}

if (require.main === module) configureAddress();
module.exports = configureAddress;
