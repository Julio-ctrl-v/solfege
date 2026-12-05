/* Service worker : l'appli fonctionne hors connexion et se met à jour quand le réseau est disponible.
   Changer VERSION à chaque publication pour forcer le renouvellement du cache. */
const VERSION = "solfege-2026-12-05c";
const PIANO = ["A1","C2","Ds2","Fs2","A2","C3","Ds3","Fs3","A3","C4","Ds4","Fs4","A4","C5","Ds5","Fs5","A5","C6","Ds6","Fs6","A6","C7"]
  .map(n => `./audio/piano/${n}.mp3`);
const CORE = ["./", "./index.html", "./manifest.webmanifest",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-512.png", "./icons/apple-touch-icon.png"];
const FONT_CSS = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Music&display=swap";

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(CORE);
    const probe = await fetch("./audio/piano/C4.mp3").catch(() => null);                    // sons de piano, s'ils existent
    if (probe && probe.ok) await Promise.all(PIANO.map(u => fetch(u).then(r => r.ok && cache.put(u, r)).catch(() => {})));
    try {                                   // polices : mises en cache pour l'usage hors connexion
      const r = await fetch(FONT_CSS);
      if (r.ok) {
        const css = await r.clone().text();
        await cache.put(FONT_CSS, r);
        const urls = [...new Set([...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(m => m[1]))];
        await Promise.all(urls.map(u => fetch(u).then(res => res.ok && cache.put(u, res)).catch(() => {})));
      }
    } catch (err) {}
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (req.mode === "navigate") {              // page : réseau d'abord (mises à jour), cache si hors ligne
    e.respondWith((async () => {
      try {
        const fresh = await Promise.race([fetch(req), timeout(4000)]);
        if (fresh.ok) { const c = await caches.open(VERSION); c.put("./index.html", fresh.clone()).catch(() => {}); }   // échec de cache sans gravité
        return fresh;
      } catch (err) {
        return (await caches.match("./index.html")) || (await caches.match("./")) || Response.error();
      }
    })());
    return;
  }

  const sameOrigin = url.origin === self.location.origin;
  const isFont = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (!sameOrigin && !isFont) return;

  e.respondWith((async () => {                // fichiers : cache d'abord
    const hit = await caches.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) { const c = await caches.open(VERSION); c.put(req, res.clone()).catch(() => {}); }   // échec de cache sans gravité
      return res;
    } catch (err) {
      return Response.error();
    }
  })());
});
