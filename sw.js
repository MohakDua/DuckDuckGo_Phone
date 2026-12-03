// DuckGoDo phone - service worker. Keeps the app itself (not your data) so it opens with no signal.
// Your data lives in this browser's storage, not here. Bump CACHE when you change any app file so phones pick the new version up.
const CACHE = "duck-phone-b30-1";
const SHELL = ["./", "./index.html", "./app.js", "./style.css", "./config.js", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png",
    "./fonts/Inter-400.woff2", "./fonts/Inter-500.woff2", "./fonts/Inter-600.woff2", "./fonts/Inter-700.woff2"];   // Build 27: Inter lives here, so the phone never asks Google Fonts

self.addEventListener("install", (e) => {
    // Build 30: every file is fetched straight from the network (cache: "reload"), never from the browser's own 10-minute cache, so the saved
    // copy can never be a mix of a new index.html and an old app.js.
    // The first four files ARE the app, so if one is missing the install fails and the old copy stays. Icons, fonts and the manifest are
    // saved when they are there and skipped when they are not, so one missing picture can never stop the app from updating.
    e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u, i) =>
        fetch(new Request(u, { cache: "reload" })).then((r) => { if (!r.ok) throw new Error("fetch failed: " + u); return c.put(u, r); })
            .catch((err) => { if (i < 4) throw err; })
    ))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
    e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
    const req = e.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);
    const key = new Request(url.origin + url.pathname);   // Build 30: saved by file name only, so style.css?v=.. and app.js?v=.. never pile up as copies
    if (url.origin !== location.origin) return;   // Google (sign-in, Drive) always goes straight to the network
    // config.js: network first, so a fixed Client ID arrives at once; the saved copy is used offline
    if (url.pathname.endsWith("/config.js")) {
        e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); return r; }).catch(() => caches.match(key)));
        return;
    }
    // pictures and fonts never change under the same name, so the saved copy is used first (and fetched once if it is missing)
    if (/\.(png|woff2)$/.test(url.pathname)) {
        e.respondWith(caches.match(key).then((hit) => hit || fetch(req).then((r) => { if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); } return r; })));
        return;
    }
    // everything else, i.e. the app itself (Build 30): the network first, bypassing the browser's own 10-minute copy (cache: "reload"), and index.html names its files with ?v=<build>, so a new version is on the phone at the very next open. With no signal (or an answer
    // slower than 3 seconds) the saved copy is used, so the app still opens offline.
    e.respondWith(new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error("slow")), 3000);
        fetch(req.url, { cache: "reload" }).then((r) => { clearTimeout(t); resolve(r); }, (err) => { clearTimeout(t); reject(err); });
    }).then((r) => { if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); } return r; })
      .catch(() => caches.match(key).then((hit) => hit || caches.match("./index.html"))));
});
