# ADR-0007: IndexedDB storage with optimistic concurrency by order version

- **Status:** Accepted
- **Date:** 2026-12-20
- **Requirements:** NFR06, NFR11, FR12, FR15

## Context

All data lives in the browser (ADR-0002). Several tabs may change the same order at nearly the same moment, for example a customer cancelling while the kitchen starts preparing (FR12, FR15). The cart must survive reloads and corrupted data (NFR06).

## Decision

- Use one IndexedDB database `fos` with the object stores and indexes in [07-data-model.md](../07-data-model.md).
- Every order has a `version` starting at 1. A change is written only if the stored version still equals the version the change was computed from, checked and written inside one read-write transaction. Otherwise the call fails with `version_conflict` and returns the current order.
- Placing an order, emptying the cart and recording the idempotency key happen in one transaction.
- Stored carts are parsed by `sanitize_cart`; invalid data becomes an empty cart.

## Consequences

- No lost updates between tabs: IndexedDB serialises read-write transactions on the same store.
- Views must handle `version_conflict` by refreshing, which the contract makes easy by returning the current order.

## Alternatives considered

- `localStorage`: rejected; synchronous, small, and has no transactions.
- Pessimistic locks with the Web Locks API: rejected; version checks are simpler and also detect stale views.
