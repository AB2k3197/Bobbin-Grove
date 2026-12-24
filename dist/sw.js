const version = "grove-v14";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) =>
        c.addAll(
          "./ index.html manifest.webmanifest 192.png 512.png garden.png app.js photo.js dmc.js shades.js PALETTE.txt stitch.js journal.js special.js supplies.js scan.js pdf.min.mjs pdf.worker.min.mjs guide.txt start.txt LICENSE".split(
            " ",
          ).map(path => new Request(path, {cache:"reload"})),
        ),
      )
      .then(() => self.skipWaiting()),
  );
self.onactivate = (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("grove-") && k !== version)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => clients.claim()),
  );
self.onfetch = (e) => {
  if (e.request.method === "GET")
    e.respondWith(
      caches
        .open(version)
        .then((c) => c.match(e.request, { ignoreSearch: true }))
        .then((r) => r || fetch(e.request)),
    );
};
