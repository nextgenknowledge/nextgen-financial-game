// Fin City Competition Manager: lets the page be installed as an app. It caches nothing, so
// contact details are never stored on the device and the app always shows live data.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
