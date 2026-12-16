// Isolated Preview build: only known public runtime files reach the output.
const fs = require("node:fs");
const path = require("node:path");
const configureAddress = require("./configure-address.cjs");

if (process.env.VERCEL_ENV === "production") {
  throw new Error("The isolated address-pilot build is for Preview only.");
}

const root = path.join(__dirname, "..");
const output = path.join(root, "dist");
const runtime = [
  "index.html",
  "assets/app.js",
  "assets/apple-touch-icon.png",
  "assets/basemap-presets.js",
  "assets/icon.svg",
  "assets/metro-address-provider.js",
  "assets/metro-address-search.js",
  "assets/metro-nearby-model.js",
  "assets/metro-nearby.js",
  "assets/styles.css",
  "data/metro-network-bundle.geojson",
  "vendor/leaflet/LICENSE",
  "vendor/leaflet/images/layers-2x.png",
  "vendor/leaflet/images/layers.png",
  "vendor/leaflet/images/marker-icon-2x.png",
  "vendor/leaflet/images/marker-icon.png",
  "vendor/leaflet/images/marker-shadow.png",
  "vendor/leaflet/leaflet.css",
  "vendor/leaflet/leaflet.js",
];

fs.rmSync(output, { recursive: true, force: true });
for (const name of runtime) {
  const destination = path.join(output, name);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(root, name), destination);
}
configureAddress(path.join(output, "index.html"));
