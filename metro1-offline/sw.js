"use strict";

// Bump this on any package change. Scope stays /metro1-offline/; never serve the map root.
const CACHE_PREFIX = "hcmc-metro1-offline-v";
const CACHE = CACHE_PREFIX + "1";
const scope = new URL(self.registration.scope);
const local = path => new URL(path, scope).href;
const page = local("guide");
const pageAlias = local("guide.html");
const files = new Map([
  [local("guide.css?v=1"), "text/css"],
  [local("guide.js?v=1"), "javascript"],
  [local("manifest.webmanifest"), "json"],
  [local("icon.svg"), "image/svg+xml"],
  [local("icon-192.png"), "image/png"],
  [local("icon-512.png"), "image/png"],
]);
const reads = { credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", cache: "no-store" };
const hasType = (response, type) => response.ok && (response.headers.get("Content-Type") || "").includes(type);

async function writePackage() {
  const cache = await caches.open(CACHE);
  if (await cache.match(page)) return;
  try {
    let html = await fetch(page, reads);
    // The .html alias remains useful on plain static servers without Vercel clean URLs.
    if (html.status === 404) html = await fetch(pageAlias, reads);
    if (!hasType(html, "text/html")) throw new Error("Metro 1 guide unavailable");
    const template = await html.text();
    if (!template.includes('data-metro-saved-at=""')) throw new Error("Invalid Metro 1 guide");
    const packageFiles = await Promise.all([...files].map(async ([url, type]) => {
      const response = await fetch(url, reads);
      if (!hasType(response, type)) throw new Error("Invalid Metro 1 static asset");
      return [url, response];
    }));
    await Promise.all(packageFiles.map(([url, response]) => cache.put(url, response)));
    const savedAt = new Date().toISOString();
    const snapshot = template.replace('data-metro-saved-at=""', 'data-metro-saved-at="' + savedAt + '"');
    // Write the HTML last: it is the commit marker for the complete package.
    await cache.put(page, new Response(snapshot, {
      headers: { "Content-Type": "text/html; charset=utf-8", "X-Metro-Saved-At": savedAt, "Cache-Control": "no-store" },
    }));
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
}

let pendingSave;
function save() {
  pendingSave ||= writePackage().finally(() => { pendingSave = null; });
  return pendingSave;
}

self.addEventListener("install", event => event.waitUntil(save()));
self.addEventListener("activate", event => event.waitUntil((async () => {
  // Automatic waiting avoids replacing assets underneath a currently open older guide.
  const names = await caches.keys();
  await Promise.all(names.filter(name => name !== CACHE && /^hcmc-metro1-offline-v[0-9]+$/.test(name))
    .map(name => caches.delete(name)));
  await self.clients.claim();
})()));

async function savedDocument() {
  return (await caches.open(CACHE)).match(page);
}

self.addEventListener("message", event => {
  const type = event.data?.type;
  const clientUrl = new URL(event.source?.url ?? scope);
  clientUrl.hash = "";
  if ((clientUrl.href !== page && clientUrl.href !== pageAlias)
    || !event.ports[0] || !["metro1-offline-status", "metro1-offline-save"].includes(type)) return;
  event.waitUntil((async () => {
    try {
      // An explicit save can restore independently evicted package data while the worker remains active.
      if (type === "metro1-offline-save") await save();
      const snapshot = await savedDocument();
      event.ports[0].postMessage({ savedAt: snapshot?.headers.get("X-Metro-Saved-At") ?? null });
    } catch {
      event.ports[0].postMessage({ savedAt: null });
    }
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const isLanguageFragment = !url.hash || url.hash === "#en" || url.hash === "#vi";
  url.hash = "";
  if (isLanguageFragment && (url.href === page || url.href === pageAlias) && request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const live = await fetch(request, { cache: "no-store" });
        // Never substitute a snapshot for auth challenges, redirects or intentional removals.
        if (live.status < 500) return live;
        return (await savedDocument()) || live;
      } catch {
        return (await savedDocument()) || Response.error();
      }
    })());
  } else if (files.has(request.url)) {
    // User-specific navigation and all dynamic or cross-origin requests are never cached.
    event.respondWith((async () => {
      const cached = await (await caches.open(CACHE)).match(request.url);
      return cached || fetch(request);
    })());
  }
});
