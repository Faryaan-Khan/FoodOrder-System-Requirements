# ADR-0002: Static, in-browser architecture on GitHub Pages

- **Status:** Accepted; hosting part superseded by [ADR-0013](0013-static-hosting-on-vercel.md) (Vercel instead of GitHub Pages)
- **Date:** 2026-12-20
- **Requirements:** NFR09, NFR04, FR09

## Context

NFR09 requires deployment as static files to GitHub Pages with no server and no paid service. The project uses Rust for the engine and React for the client. NFR04 requires PBKDF2 password hashing with the Web Crypto API, no stored card data, and a Content Security Policy that blocks inline scripts. A first draft of this design assumed a Rust web service with an HTTP API; that cannot meet NFR09.

## Decision

- Run the whole system in the browser. The Rust code becomes the order engine core, compiled to WebAssembly (ADR-0005). Storage is IndexedDB (ADR-0007) and cross-tab messaging is BroadcastChannel (ADR-0008).
- Deploy the built files to GitHub Pages with a GitHub Actions workflow.
- Hash passwords in the engine host with Web Crypto PBKDF2-SHA-256, 16-byte salt, 310 000 iterations (above FR01's floor of 210 000).
- Card fields are validated in the view (`luhn_valid`, `card_expiry_valid`) and never sent to the engine, stored or logged; the engine only receives the payment method (FR09).
- Set the CSP with a meta tag, since GitHub Pages cannot send headers: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'`.

## Consequences

- Zero running cost and no server to operate.
- Data is per browser profile. Customer and kitchen views share data only on the same device (assumption AS-02).
- Passwords protect accounts against other users of the app, not against someone with access to the device's storage; this is acceptable for a demonstration system and is stated in the security notes.
- A server can be added later behind the same contract (architecture section 6.6), through a change request against NFR09.

## Alternatives considered

- Rust (Axum) service on a free tier with a free PostgreSQL: rejected; needs a server and free tiers sleep or expire, breaking NFR09's "no other service".
- Backend-as-a-service (Supabase, Firebase): rejected for the same reason, and it would replace the Rust engine.
- Hybrid with an optional server from release 1: rejected as unneeded cost; kept as a documented evolution path.
