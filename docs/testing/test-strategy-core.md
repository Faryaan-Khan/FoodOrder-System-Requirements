# Order Engine Test Strategy (Rust `fos-core`)

Part of the [Master Test Plan](test-plan.md). Applies to the Rust order engine `fos-core` and its WebAssembly package `fos-engine`, and to the TypeScript engine host that runs it in a Web Worker.

The system has no server (NFR09). Every business rule lives in `fos-core`: pricing, cart rules, option rules, the order state machine, permissions, estimated delivery time, ranking, search and rating. The core does no I/O, never reads the clock and never generates randomness; the host passes in the current time and generated IDs. That makes the core deterministic, so almost all of it can be tested natively with `cargo test`, fast and without a browser.

## 1. Goals

- Prove every business rule in isolation, including every rejected input and every forbidden transition.
- Prove the WebAssembly build behaves exactly like the native build.
- Prove the engine host (IndexedDB, Web Crypto, BroadcastChannel, sessions, simulated delivery) applies the core's decisions faithfully and keeps the `OrderEngine` contract in `engine-api.ts`.
- Keep order engine line coverage at or above 85 percent (NFR08).

## 2. Test pyramid

| Layer | Share | Location | Tool | Runs |
|---|---|---|---|---|
| Core unit | ~70% | `#[cfg(test)] mod tests` beside the code | `cargo test`, `proptest` | Every push |
| Core benchmarks | a few | `benches/` | `criterion` | Release candidates |
| WebAssembly parity | ~5% | `tests/wasm.rs` | `wasm-bindgen-test` in headless Chromium | Every push |
| Engine host component | ~20% | `frontend/src/engine/*.test.ts` | Vitest with `fake-indexeddb` | Every push |
| Engine contract | shared suite | `frontend/src/engine/contract.test.ts` | Vitest | Every push |

## 3. Core unit tests

### 3.1 Money and pricing (FR05, FR13, NFR10)

- Money is unsigned integer sen (`Sen(u64)`) everywhere; there is no floating-point type in the money API, and a negative amount cannot be built (UT-CORE-09).
- Line price = base price + sum of chosen option price changes, times quantity (UT-CORE-10).
- Order total = subtotal + the stall's delivery fee + the centre's flat service fee from `PlatformSettings` (default 50 sen), with no rounding step (UT-CORE-04).
- Property tests: for any generated cart, the total equals the sum of its parts; removing and re-adding a line leaves the total unchanged; reordering lines never changes the total.
- Guideline tests: largest quantity times the most expensive item with every option; overflow is reported, never wrapped.

### 3.2 Order state machine (FR06, FR12, FR14, FR15)

The state model is defined in `docs/design/` and summarised here so the test table is easy to read:

```mermaid
stateDiagram-v2
  [*] --> placed
  placed --> accepted: accept (kitchen, owner)
  placed --> rejected: reject + reason (kitchen, owner)
  placed --> cancelled: cancel (owning customer)
  accepted --> cancelled: cancel (owning customer)
  accepted --> preparing: start_preparing
  preparing --> ready: mark_ready
  ready --> picked_up: delivery provider
  picked_up --> on_the_way: delivery provider
  on_the_way --> delivered: delivery provider
  delivered --> [*]
  rejected --> [*]
  cancelled --> [*]
```

UT-CORE-05 is a generated table of every (status, action, actor) triple:

- every transition in the model succeeds, bumps `version` by one, appends one `StatusEvent` and recalculates the estimate;
- every other triple fails with `invalid_transition` or `forbidden` and returns the order unchanged;
- a stale `expectedVersion` fails with `version_conflict`;
- `delivered`, `rejected` and `cancelled` accept nothing.

Sommerville's rule for object classes applies: put the object through every state, test every operation, and set and read every attribute (§8.1.1).

### 3.3 Permissions (NFR12)

`authorize(actor, action, resource)` is tested against the full permission matrix in the engine contract (UT-AUTH-03): every operation group for anonymous, customer, kitchen, stall owner and administrator, plus "own" versus "other" customer and "own" versus "other" stall. The table in the test is written independently from the matrix in the code, so a change to one without the other fails.

### 3.4 Validation (FR01, FR04, FR08, FR11, FR13, FR16, FR19)

Each rule gets partition and boundary tests from the partition table in [test-cases.md](test-cases.md#equivalence-partitions): quantity, note length (counted in characters, including multi-byte), password length, postcode, option group minimum and maximum, item price, stars and rating age.

### 3.5 Time-dependent rules (FR06, FR17, FR19)

Because the core takes `now` as an argument, time tests are exact:

- `open_state` at one minute before opening, at opening, one minute before closing and at closing; overnight hours across midnight; paused inside open hours; a UTC instant that is a different day in Asia/Kuala_Lumpur (UT-CORE-12).
- `eta_minutes` for every status with several preparation and travel times and demo speeds (UT-CORE-06).
- `due_delivery_steps` at each boundary of the delivery plan, and after a long gap where several steps are due at once (they come back in order).
- Rating at exactly 604 800 seconds and at 604 801 seconds after the Delivered event (UT-CORE-13).

### 3.6 Ranking and search (FR02, FR07)

Property tests check that `rank_stalls` returns a permutation of its input in the required order, and that `search_catalogue` returns a subsequence of the ranked list. A `criterion` benchmark checks a search over 200 stalls stays under 100 ms at the 95th percentile on the CI runner (UT-CORE-07).

## 4. WebAssembly parity

The same core runs natively in tests and as WebAssembly in the browser. A parity suite built with `wasm-bindgen-test` replays a fixed set of inputs (one per exported function in the engine contract §6) through the WASM exports and compares the JSON output with a snapshot produced by the native build in the same CI run. Any difference fails the build. This catches serialisation mismatches, integer limits across the JavaScript boundary (sen values stay below 2^53) and time zone handling in the WASM build.

## 5. Engine host tests

The host is TypeScript, so these run in Vitest with `fake-indexeddb` and a stub `BroadcastChannel`.

| Area | What is checked | Test case |
|---|---|---|
| Contract | One shared suite runs against the Web Worker host and an in-memory host; same results and error codes for generated command sequences | CT-ENG-01 |
| Authorisation | Every command with no session, the wrong customer, the wrong stall's staff and the right one; refused calls write nothing | CT-ENG-02 |
| Credentials | PBKDF2-SHA-256, 16-byte random salt, iterations at least 210 000 | UT-AUTH-02 |
| Transactions | Placing an order writes the order and empties the cart in one IndexedDB transaction; a forced failure mid-way leaves both unchanged | CT-ENG-01 |
| Idempotency | A repeated idempotency key within 24 hours returns the first order | CT-ENG-01 |
| Events | Published only after commit; listeners drop versions that are not higher; a gap triggers a re-read | UT-CORE-14 |
| Corrupt storage | A cart that fails schema validation is replaced with an empty one and nothing personal is logged | UT-WEB-01 |
| Storage failure | Quota exceeded or IndexedDB unavailable gives `storage_failure`, not a crash | CT-ENG-01 |
| Simulated delivery | Two tabs ticking at once: one wins, the other gets `version_conflict` and ignores it | ST-09 |

## 6. Security checks

| Check | Method |
|---|---|
| Vulnerable dependencies | `cargo audit` and `npm audit --audit-level=high` in CI |
| No secrets at rest | ST-06 dumps every storage area after registration and a card payment |
| Card data never reaches the engine | CT-CHECKOUT-02 asserts the engine input and the stored order hold no card fields |
| Role checks in the engine, not only the view | UT-AUTH-03, CT-ENG-02, ST-06 |
| Content Security Policy | ST-06 reads the policy the host sends as a response header (ADR-0013): no `unsafe-inline` for scripts, `wasm-unsafe-eval` only for the engine, no third-party script origins, `frame-ancestors 'none'` |

## 7. Quality gates in CI

```text
cargo fmt --all -- --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo llvm-cov --fail-under-lines 85        (fos-core, NFR08)
wasm-pack test --headless --chrome           (parity suite)
cargo audit
```

## 8. Test naming

Each test carries its test case ID in a doc comment, so a search for the ID finds the code:

```rust
/// UT-CORE-05
#[test]
fn cancel_from_preparing_is_an_invalid_transition() { /* ... */ }
```
