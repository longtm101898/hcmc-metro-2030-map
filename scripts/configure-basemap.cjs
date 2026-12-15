// Optional static build step. This key is for browsers and is never a server secret.
const fs = require("node:fs");
const path = require("node:path");

const indexPath = path.join(__dirname, "..", "index.html");
const key = process.env.MAP_TILER_PUBLIC_KEY || "";
const gray = process.env.METRO_GRAY_PROVIDER || "esri";
if (key && !/^[A-Za-z0-9_-]{8,128}$/.test(key)) {
  throw new Error("MAP_TILER_PUBLIC_KEY must be a URL-safe MapTiler browser key.");
}
if (gray !== "esri" && gray !== "maptiler") {
  throw new Error("METRO_GRAY_PROVIDER must be esri or maptiler.");
}

const config = key ? { mapTilerPublicKey: key } : {};
if (key && gray === "maptiler") config.grayProvider = "maptiler";
const html = fs.readFileSync(indexPath, "utf8");
const block = /(<script\b(?=[^>]*\bid=["']metro-basemap-config["'])(?=[^>]*\btype=["']application\/json["'])[^>]*>)[\s\S]*?(<\/script>)/gi;
const replacement = `${JSON.stringify(config).replace(/</g, "\\u003c")}`;
if (Array.from(html.matchAll(block)).length !== 1) {
  throw new Error("Expected one basemap config block in index.html.");
}
const next = html.replace(block, (_, start, end) => `${start}${replacement}${end}`);
if (next !== html) fs.writeFileSync(indexPath, next);
