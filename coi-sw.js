// Cross-origin isolation for hosts that cannot send headers (GitHub Pages): this service worker adds them to the
// site's own responses, so bb.js can prove on several threads (SharedArrayBuffer). The page installs it only when it is
// not isolated already (app/web/client.ts), and reloads once so it takes effect. Requests to other sites (the Aztec
// node, an L1 RPC) pass through untouched. The dApp relay pages keep their own rules: /connect stays
// embeddable by any dApp, and bridge.html keeps the window that opened it.
//
// Desktop Chromium (137 and later) isolates a page with one header, Document-Isolation-Policy, which keeps what
// Ethereum wallets need: their pop-ups keep the window that opened them (Trezor Connect, Coinbase Smart Wallet),
// iframes from other sites load (WalletConnect's verify frame), and so do images from other sites (wallet icons),
// while the wallet's workers and bb.js's threads still get SharedArrayBuffer (checked in headless Chrome 145). COOP and
// COEP, which other browsers need, cut a pop-up off from its opener and block those iframes and images.
const chromium = (self.navigator.userAgentData?.brands ?? []).find(b => b.brand === 'Chromium');
const DOCUMENT_ISOLATION = !!chromium && Number(chromium.version) >= 137 && self.navigator.userAgentData?.mobile === false;

// A new version of this worker waits until no page of the site is open: it neither skips waiting nor claims pages. A
// page keeps the headers it was served with, and so do the workers it starts later (the wallet's database, bb.js's
// threads): Chrome refuses to start a worker whose headers its page's policy does not allow, so a version that took
// over an open page with other headers (Document-Isolation-Policy after COOP and COEP, say) would break it. The first
// visit needs no claim either: the page reloads once this worker is active (app/web/client.ts).

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope).pathname;
  const path = '/' + url.pathname.slice(scope.length);
  const connect = path === '/connect' || path.startsWith('/connect/') || path === '/connect.html';
  const bridge = path === '/bridge.html';
  event.respondWith(
    fetch(request).then(response => {
      if (response.status === 0 || response.type === 'opaque') return response;
      const headers = new Headers(response.headers);
      if (connect) {
        headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
        headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
      } else if (!bridge && DOCUMENT_ISOLATION) {
        headers.set('Document-Isolation-Policy', 'isolate-and-credentialless');
        headers.delete('Cross-Origin-Opener-Policy');
        headers.delete('Cross-Origin-Embedder-Policy');
        headers.set('Cross-Origin-Resource-Policy', 'same-origin');
      } else if (!bridge) {
        headers.set('Cross-Origin-Opener-Policy', 'same-origin');
        headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
        headers.set('Cross-Origin-Resource-Policy', 'same-origin');
      }
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }),
  );
});
