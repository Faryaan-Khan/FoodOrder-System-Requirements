# ADR-0011: Offline start with a service worker

- **Status:** Accepted
- **Date:** 2026-12-20
- **Requirements:** NFR13, NFR06

## Context

NFR13 requires the client, after a first visit, to start and show the cached stall list and menus with no network, and to say clearly that ordering needs a connection. The hosted site may rely only on GitHub Pages.

## Decision

- A service worker precaches the app shell, JavaScript chunks, `fos_engine_bg.wasm` and `seed.json`, and serves them cache-first.
- The engine host checks `navigator.onLine` before `placeOrder` and fails with `offline`; the view shows the `OfflineBanner` and keeps the cart (NFR06).
- New releases install a new worker with a versioned cache; the view offers a reload when it is waiting.

## Consequences

- Browsing works offline because the data is already local.
- Placing orders is blocked offline even though the engine could do it locally, so behaviour stays the same if a server is added later (architecture section 6.6).

## Alternatives considered

- No service worker: fails NFR13.
- Allow offline ordering: rejected; it would mislead customers once a real kitchen or server is involved.
