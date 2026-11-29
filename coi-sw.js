// The old site's service worker, retired: it removes itself. Aztec SAF-T Vault moved to https://aztec-saft-vault.vercel.app.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.registration.unregister()));
