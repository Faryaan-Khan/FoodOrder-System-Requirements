# ADR-0008: Cross-tab order events over BroadcastChannel, ordered by version

- **Status:** Accepted
- **Date:** 2026-12-20
- **Requirements:** NFR11, FR14, FR15

## Context

NFR11 requires every order event to appear in every open customer and kitchen view on the same device within 1 s, in the order it happened. FR14 requires new orders to appear in the kitchen queue without refresh.

## Decision

- The `OrderEventBus` port is implemented with a BroadcastChannel named `fos-events`. The host publishes only after the IndexedDB transaction commits, and also delivers to listeners in its own tab (BroadcastChannel does not echo to the sender).
- Order events carry the full order including `version`. Each listener keeps the highest version seen per order and drops anything not newer.
- A listener that sees a version gap, or becomes visible after being hidden, re-reads the order from IndexedDB.

## Consequences

- Delivery on one device is typically milliseconds, well inside 1 s.
- Out-of-order or duplicate messages cannot move a view backwards.
- Events do not cross devices; that is the stated assumption AS-02.

## Alternatives considered

- Polling IndexedDB: rejected; wasteful and slower.
- `storage` events on `localStorage`: rejected; string-only and awkward for structured events.
