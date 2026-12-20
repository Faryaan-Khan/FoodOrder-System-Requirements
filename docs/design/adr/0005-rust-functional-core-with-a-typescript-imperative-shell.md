# ADR-0005: Rust functional core with a TypeScript imperative shell

- **Status:** Accepted
- **Date:** 2026-12-20
- **Requirements:** NFR08, NFR10, NFR12, FR06

## Context

The business rules (pricing in sen, option rules, the order state machine, permissions, ETA, ranking) are the parts that must be right and are tested hardest. NFR08 sets 85 percent line coverage for the Rust engine. NFR12 requires the engine itself to refuse actions a role may not take. FR06 requires the delivery provider to be swappable without changing views.

## Decision

- `fos-core` is a pure Rust library: no I/O, no clock, no randomness, no browser APIs. Time arrives as an ISO 8601 `now` argument and new ids arrive as arguments.
- `fos-engine` wraps it with wasm-bindgen. Every export takes and returns JSON and every fallible export returns `{ ok: true, value } | { ok: false, error }`; nothing throws across the boundary.
- The TypeScript engine host is the imperative shell. It implements the ports (`Repository`, `OrderEventBus`, `DeliveryProvider`, `PasswordHasher`, `Clock`, `IdSource`), loads data, asks the core to decide, and commits the result.
- `authorize` runs inside the core for every action, using an actor built from the tab's session.
- Exact signatures are the `FosCore` interface in `docs/design/api/engine-api.ts`.

## Consequences

- Core tests run natively with `cargo test`, fast and deterministic, which makes the 85 percent target realistic.
- The same core can later run natively in a server (architecture section 6.6).
- The host must not grow business rules of its own; code review checks this.

## Alternatives considered

- Business rules in TypeScript: rejected; drops the Rust engine the project is built around and makes NFR12 enforcement easier to bypass.
- Rust doing I/O directly through `web-sys` (IndexedDB from Rust): rejected; makes the core hard to test natively and ties it to the browser.
