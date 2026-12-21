# Order engine (Rust)

The business rules of the food ordering system, written once in Rust and run in
the browser as WebAssembly. There is no server: the React app's engine host
(a Web Worker) calls these functions and keeps the data in IndexedDB
([ADR-0002](../docs/design/adr/0002-static-in-browser-architecture-on-github-pages.md),
[ADR-0005](../docs/design/adr/0005-rust-functional-core-with-a-typescript-imperative-shell.md)).

| Crate | What it is |
| --- | --- |
| `crates/fos-core` | The rules: money in sen, time, errors, and each requirement's logic. Pure: no I/O, no clock, no randomness. The host passes in `now` and any new ids. |
| `crates/fos-engine` | The `wasm-bindgen` wrapper that exports `fos-core` as the npm package `fos-engine`, matching the `FosCore` interface in [`engine-api.ts`](../docs/design/api/engine-api.ts). |

Every type serialises to the shapes in the engine contract, so the front end
and the engine share one definition of an order, a cart or an error.

## Commands

Run from `backend/`.

```bash
cargo fmt --all -- --check                     # formatting
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace                         # unit and integration tests
cargo llvm-cov -p fos-core --fail-under-lines 85 --summary-only   # NFR08 coverage gate
```

Build the WebAssembly package for the front end:

```bash
wasm-pack build crates/fos-engine --release --target web --out-dir pkg
```

The front end imports `backend/crates/fos-engine/pkg/fos_engine.js` and calls
`await init()` once before using the exports.

Check the exports from JavaScript against the real `.wasm`:

```bash
wasm-pack build crates/fos-engine --target nodejs --out-dir pkg-node
node crates/fos-engine/tests/smoke.mjs crates/fos-engine/pkg-node
```

## Conventions

- **Money** is an integer number of sen (`Sen`); there is no floating point
  anywhere near a price ([ADR-0009](../docs/design/adr/0009-money-as-integer-sen.md)).
- **Time** comes in as an ISO 8601 UTC string. Opening hours are read in
  Malaysian time (UTC+08:00).
- **Results**: a function that can fail returns `{ ok: true, value }` or
  `{ ok: false, error }` across the WASM boundary and never throws. Error codes
  are the ones in section 7 of [`engine-api.md`](../docs/design/api/engine-api.md).
- **Traceability**: tests are named after the requirement or test case they
  check, for example `ut_core_05_customer_cancels_only_before_preparing`.
